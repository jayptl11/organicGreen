import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { cookies } from "next/headers";
import { requireAdmin, adminSession } from "./auth";
import { partnerSession } from "./community-auth";
import { localDemo } from "./config";
import { authenticatedDatabase, publicDatabase, serviceDatabase } from "./supabase";
import {
  demoIllustration, localAddComment, localComments, localCommunityImage, localFeed, localLiked, localLike,
  localModerate, localModerateComment, localPost, localPosts, localPublicComments, localSubmit,
} from "./community-local";
import {
  communityPageSize, type CommentDecision, type CommentStatus, type CommunityComment, type CommunityPost,
  type Partner, type PostContent, type PostDecision, type PublicComment, type PublicPost, type Topic,
} from "./community";
import { imageFile } from "./validation";

const bucket = "community-images";
const visitor = "og_community_visitor";
const visitorToken = /^([a-f0-9-]{36})\.([A-Za-z0-9_-]{43})$/;
export const communityFilename = /^[a-f0-9-]{36}\.(png|jpg|webp)$/;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

function visitorSecret() {
  return (localDemo() ? process.env.OG_DEMO_SESSION_SECRET : process.env.SUPABASE_SECRET_KEY) || "";
}

function signVisitorToken(token: string) {
  const secret = visitorSecret();
  if (!secret) return "";
  return createHmac("sha256", secret).update("og-community-visitor-v1\0" + token).digest("base64url");
}

function verifyVisitorCookie(raw?: string) {
  const match = raw?.match(visitorToken);
  if (!match) return null;
  const [, token, sig] = match;
  const expected = signVisitorToken(token);
  if (!expected || expected.length !== sig.length) return null;
  return timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? token : null;
}

export async function communityFeed({ slug, topic, author, offset = 0, limit = communityPageSize }: {
  slug?: string; topic?: Topic; author?: string; offset?: number; limit?: number;
} = {}) {
  if (localDemo()) return localFeed({ slug, topic, author, offset, limit });
  const db = publicDatabase();
  if (!db) return [];
  const args = { p_slug: slug || null, p_topic: topic || null, p_offset: offset, p_limit: limit };
  let { data, error } = await db.rpc("og_community_feed_v2", { ...args, p_author: author || null });
  if (error?.code === "PGRST202" && !author) ({ data, error } = await db.rpc("og_community_feed", args));
  if (error) throw error;
  return data as PublicPost[];
}

export async function communityPost(slug: string) {
  return (await communityFeed({ slug, limit: 1 }))[0] || null;
}

export async function partnerPosts(author: string) {
  if (localDemo()) return localPosts(author);
  const db = await authenticatedDatabase();
  if (!db) return [];
  const { data, error } = await db.from("community_posts").select("*")
    .eq("author_id", author).neq("review_state", "deleted").order("updated_at", { ascending: false });
  if (error) throw error;
  return data as CommunityPost[];
}

export async function partnerPost(author: string, id: string) {
  if (localDemo()) {
    const post = localPost(id);
    return post?.author_id === author && post.review_state !== "deleted" ? post : null;
  }
  const db = await authenticatedDatabase();
  if (!db) return null;
  const { data, error } = await db.from("community_posts").select("*").eq("id", id)
    .eq("author_id", author).neq("review_state", "deleted").maybeSingle();
  if (error) throw error;
  return data as CommunityPost | null;
}

async function uploadImage(id: string, file: Awaited<ReturnType<typeof imageFile>>) {
  const filename = randomUUID() + "." + file.ext;
  if (localDemo()) {
    const path = localCommunityImage(id, filename);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, file.data, { flag: "wx" });
  } else {
    const { error } = await serviceDatabase().storage.from(bucket).upload(id + "/" + filename, file.data, { contentType: file.mime });
    if (error) throw error;
  }
  return filename;
}

async function removeUploads(id: string, files: string[]) {
  if (!files.length) return;
  if (localDemo()) await Promise.allSettled(files.map((file) => unlink(localCommunityImage(id, file))));
  else await serviceDatabase().storage.from(bucket).remove(files.map((file) => id + "/" + file)).catch(() => {});
}

export async function uploadGeneratedCommunityImage(id: string, file: File) {
  const image = await imageFile(file);
  return { filename: await uploadImage(id, image), size: image.data.length };
}

export async function discardGeneratedCommunityImage(id: string, filename: string) {
  await removeUploads(id, [filename]);
}

export async function savePost(
  partner: Partner, id: string, slug: string, revision: number, content: PostContent,
  uploads: Awaited<ReturnType<typeof imageFile>>[],
) {
  const uploaded: string[] = [];
  try {
    for (const file of uploads) uploaded.push(await uploadImage(id, file));
  } catch (error) {
    await removeUploads(id, uploaded);
    throw error;
  }
  const snapshot = {
    ...content, images: [...content.images, ...uploaded],
    image_sizes: { ...content.image_sizes, ...Object.fromEntries(uploaded.map((file, index) => [file, uploads[index].data.length])) },
  };
  if (localDemo()) {
    try {
      localSubmit(id, partner.user_id, slug, snapshot, revision);
    } catch (error) {
      await removeUploads(id, uploaded);
      throw error;
    }
    return;
  }
  const { error } = await serviceDatabase().rpc("og_submit_post", {
    p_id: id, p_author: partner.user_id, p_slug: slug, p_content: snapshot, p_revision: revision,
  });
  if (error) {
    // A database rejection establishes that none of these uploads was attached.
    // A network failure may arrive after a commit, so retain those private files.
    if (["P0001", "23505", "23514"].includes(error.code)) await removeUploads(id, uploaded);
    throw error;
  }
}

export async function communityPostsForAdmin(queue: "pending" | "all", offset: number, limit: number) {
  const admin = await requireAdmin();
  if (admin.demo) return localPosts().filter((post) => queue === "all" || post.review_state === "pending").slice(offset, offset + limit);
  let query = admin.db.from("community_posts").select("*").neq("review_state", "deleted")
    .order("updated_at", { ascending: false }).order("id");
  if (queue === "pending") query = query.eq("review_state", "pending");
  const { data, error } = await query.range(offset, offset + limit - 1);
  if (error) throw error;
  return data as CommunityPost[];
}

export async function communityPostForAdmin(id: string) {
  const admin = await requireAdmin();
  if (admin.demo) return localPost(id);
  const { data, error } = await admin.db.from("community_posts").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as CommunityPost | null;
}

export async function moderatePost(id: string, revision: number, decision: PostDecision, reason: string) {
  const admin = await requireAdmin();
  if (admin.demo) return localModerate(id, revision, admin.userId, decision, reason);
  const { error } = await serviceDatabase().rpc("og_moderate_post", {
    p_id: id, p_revision: revision, p_admin: admin.userId, p_decision: decision, p_reason: reason,
  });
  if (error) throw error;
}

async function communityPostForMedia(id: string) {
  let post: CommunityPost | null;
  if (localDemo()) post = localPost(id);
  else {
    if (!publicDatabase()) return null;
    const { data, error } = await serviceDatabase().from("community_posts")
      .select("id,author_id,approved,pending,review_state,hidden").eq("id", id).maybeSingle();
    if (error) throw error;
    post = data as CommunityPost | null;
  }
  return post?.review_state !== "deleted" ? post : null;
}

export async function communityMediaAuthor(id: string, file: string, kind: "image" | "video") {
  const post = await communityPostForMedia(id);
  if (!post) return null;
  const includes = (content: CommunityPost["pending"]) => kind === "image" ? content?.images.includes(file) : content?.video_file === file;
  const isApproved = includes(post.approved);
  const isPending = includes(post.pending);
  if (!isApproved || post.hidden) {
    if (!isApproved && !isPending) return null;
    const partner = await partnerSession();
    if (partner?.user_id !== post.author_id && !await adminSession()) return null;
  }
  return post.author_id ?? (kind === "image" ? "organic-green-ai" : null);
}

export async function readCommunityImage(id: string, file: string) {
  if (!await communityMediaAuthor(id, file, "image")) return null;
  if (localDemo()) return new Blob([await readFile(localCommunityImage(id, file))], {
    type: file.endsWith(".jpg") ? "image/jpeg" : file.endsWith(".png") ? "image/png" : "image/webp",
  });
  if (file === demoIllustration) return null;
  const { data, error } = await serviceDatabase().storage.from(bucket).download(id + "/" + file);
  if (error) return null;
  return data;
}

async function guestKey(create: boolean) {
  const jar = await cookies();
  const verified = verifyVisitorCookie(jar.get(visitor)?.value);
  if (verified) return digest(verified);
  if (!create) return null;
  const token = randomUUID();
  const sig = signVisitorToken(token);
  if (sig) {
    jar.set(visitor, `${token}.${sig}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/cong-dong", maxAge: 365 * 24 * 60 * 60 });
  }
  return digest(token);
}

export async function likedByVisitor(id: string) {
  return (await likesByVisitor([id])).has(id);
}

export async function likesByVisitor(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const key = await guestKey(false);
  if (!key) return new Set<string>();
  if (localDemo()) return new Set(ids.filter((id) => localLiked(id, key)));
  if (!publicDatabase() || !process.env.SUPABASE_SECRET_KEY) return new Set<string>();
  const { data, error } = await serviceDatabase().from("community_likes").select("post_id").in("post_id", ids).eq("guest_key", key);
  if (error) throw error;
  return new Set(data.map(({ post_id }) => String(post_id)));
}

export async function setCommunityLike(id: string, on: boolean) {
  const key = (await guestKey(true))!;
  if (localDemo()) return localLike(id, key, on);
  const { error } = await serviceDatabase().rpc("og_set_like", { p_post_id: id, p_guest: key, p_liked: on });
  if (error) throw error;
}

export async function publishedComments(id: string, offset: number, limit: number) {
  if (localDemo()) return localPublicComments(id, offset, limit);
  const db = publicDatabase();
  if (!db) return [];
  const { data, error } = await db.rpc("og_community_comments", { p_post_id: id, p_offset: offset, p_limit: limit });
  if (error) throw error;
  return data as PublicComment[];
}

export async function addCommunityComment(id: string, name: string, body: string) {
  const key = (await guestKey(true))!;
  if (localDemo()) return localAddComment(id, key, name, body);
  const db = serviceDatabase();
  const args = { p_post_id: id, p_guest: key, p_name: name, p_body: body };
  const { data, error } = await db.rpc("og_submit_comment_v2", args);
  if (error?.code === "PGRST202") {
    const legacy = await db.rpc("og_submit_comment", args);
    if (legacy.error) throw legacy.error;
    return null;
  }
  if (error) throw error;
  return typeof data === "string" ? data : null;
}

export async function commentsForAdmin(status: CommentStatus, offset: number, limit: number) {
  const admin = await requireAdmin();
  if (admin.demo) return localComments(status, offset, limit);
  const { data, error } = await admin.db.from("community_comments")
    .select("id,post_id,display_name,body,status,created_at,reviewed_at,reviewed_by").eq("status", status)
    .order("created_at", { ascending: false }).order("id").range(offset, offset + limit - 1);
  if (error) throw error;
  return data as CommunityComment[];
}

export async function moderateCommunityComment(id: string, decision: CommentDecision) {
  const admin = await requireAdmin();
  if (admin.demo) return localModerateComment(id, decision, admin.userId);
  const { data, error } = await serviceDatabase().from("community_comments")
    .update({ status: decision, reviewed_at: new Date().toISOString(), reviewed_by: admin.userId })
    .eq("id", id).neq("status", "deleted").select("id").maybeSingle();
  if (error || !data) throw error || new Error("COMMENT_CHANGED");
}
