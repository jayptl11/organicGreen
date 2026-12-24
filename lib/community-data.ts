import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { cookies } from "next/headers";
import { requireAdmin, adminSession } from "./auth";
import { communityProfileSession } from "./community-auth";
import { localDemo } from "./config";
import { authenticatedDatabase, publicDatabase, serviceDatabase } from "./supabase";
import {
  demoIllustration, localAddComment, localComments, localCommunityImage, localFeed, localLiked, localLike, localSaveAdminPost,
  localCommentPublications, localModerate, localModerateComment, localOwnCommentIds, localOwnPendingComments, localPartnerDeletePost, localPost, localPosts, localPublicComments, localPublicCommentReplies, localSubmit, localWriteOwnComment,
} from "./community-local";
import {
  communityPageSize, type CommentDecision, type CommentPublication, type CommentStatus, type CommunityComment, type CommunityPost,
  type Partner, type PostContent, type PostDecision, type PublicComment, type PublicCommentThread, type PublicPost, type Topic,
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

export async function communityFeed({ slug, topic, author, offset = 0, limit = communityPageSize, search, popular }: {
  slug?: string; topic?: Topic; author?: string; offset?: number; limit?: number; search?: string; popular?: boolean;
} = {}) {
  if (localDemo()) return localFeed({ slug, topic, author, offset, limit, search, popular });
  const db = publicDatabase();
  if (!db) return [];
  const args = { p_slug: slug || null, p_topic: topic || null, p_offset: offset, p_limit: limit };
  if (search || popular) {
    const result = await db.rpc("og_search_community_posts", { p_topic: topic || null, p_search: search || "", p_popular: Boolean(popular), p_offset: offset, p_limit: limit });
    if (result.error) throw result.error;
    return result.data as PublicPost[];
  }
  let { data, error } = await db.rpc("og_community_feed_v3", { ...args, p_author: author || null });
  if (error?.code === "PGRST202") {
    ({ data, error } = await db.rpc("og_community_feed_v2", { ...args, p_author: author || null }));
    if (error?.code === "PGRST202" && !author) ({ data, error } = await db.rpc("og_community_feed", args));
  }
  if (error) throw error;
  return data as PublicPost[];
}

export async function partnerPublishedPosts(authorId: string, offset: number, limit: number, privateView: boolean): Promise<PublicPost[]> {
  if (!privateView || localDemo()) return communityFeed({ author: authorId, offset, limit });
  const db = serviceDatabase();
  const [postsResult, partnerResult] = await Promise.all([
    db.from("community_posts").select("id,slug,author_id,approved,published_at,pinned")
      .eq("author_id", authorId).not("approved", "is", null).eq("hidden", false).neq("review_state", "deleted")
      .order("pinned", { ascending: false }).order("published_at", { ascending: false }).order("id")
      .range(offset, offset + limit - 1),
    db.from("community_partners").select("display_name,avatar_file,status,profile_hidden").eq("user_id", authorId).maybeSingle(),
  ]);
  if (postsResult.error) throw postsResult.error;
  const rows = postsResult.data ?? [];
  if (!rows.length) return [];
  const ids = rows.map((row) => String(row.id));
  const [likesResult, commentsResult] = await Promise.all([
    db.from("community_likes").select("post_id").in("post_id", ids),
    db.from("community_comments").select("post_id").in("post_id", ids).eq("status", "approved"),
  ]);
  const likeCounts = new Map<string, number>();
  for (const row of likesResult.data ?? []) {
    const key = String(row.post_id);
    likeCounts.set(key, (likeCounts.get(key) ?? 0) + 1);
  }
  const commentCounts = new Map<string, number>();
  for (const row of commentsResult.data ?? []) {
    const key = String(row.post_id);
    commentCounts.set(key, (commentCounts.get(key) ?? 0) + 1);
  }
  const partner = partnerResult.data;
  const showAuthor = Boolean(partner && partner.status === "active" && !partner.profile_hidden);
  return rows.map((row) => ({
    id: String(row.id),
    slug: String(row.slug),
    author_name: partner?.display_name || "Organic Green",
    author_id: showAuthor ? authorId : null,
    author_avatar: showAuthor ? (partner?.avatar_file ?? null) : null,
    content: row.approved as PostContent,
    published_at: String(row.published_at),
    pinned: Boolean(row.pinned),
    likes: likeCounts.get(String(row.id)) ?? 0,
    comments: commentCounts.get(String(row.id)) ?? 0,
  }));
}

export async function partnerDeletePost(authorId: string, id: string, revision: number) {
  if (localDemo()) return localPartnerDeletePost(id, authorId, revision);
  const db = serviceDatabase();
  const rpc = await db.rpc("og_partner_delete_post", { p_id: id, p_author: authorId, p_revision: revision });
  if (!rpc.error) return rpc.data === true;
  if (rpc.error.code !== "PGRST202") throw rpc.error;
  const { data: active } = await db.from("community_partners").select("user_id").eq("user_id", authorId).eq("status", "active").maybeSingle();
  if (!active) throw new Error("PARTNER_INACTIVE");
  const { data, error } = await db.from("community_posts")
    .update({ review_state: "deleted", hidden: true, pinned: false, pending: null, revision: revision + 1, updated_at: new Date().toISOString() })
    .eq("id", id).eq("author_id", authorId).eq("revision", revision).neq("review_state", "deleted")
    .select("id").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function communityPostsByIdsForAdmin(ids: string[]) {
  const admin = await requireAdmin();
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map<string, CommunityPost>();
  if (admin.demo) {
    return new Map(unique.map((id) => [id, localPost(id)]).filter((entry): entry is [string, CommunityPost] => Boolean(entry[1])));
  }
  const { data, error } = await admin.db.from("community_posts").select("*").in("id", unique);
  if (error) throw error;
  return new Map((data as CommunityPost[]).map((post) => [post.id, post]));
}

export async function communityPostsByAuthorForAdmin(authorId: string, limit = 20) {
  const admin = await requireAdmin();
  if (admin.demo) return localPosts(authorId).slice(0, limit);
  const { data, error } = await admin.db.from("community_posts").select("*")
    .eq("author_id", authorId).neq("review_state", "deleted").order("updated_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return data as CommunityPost[];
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

type PostUploads = Awaited<ReturnType<typeof imageFile>>[];
async function saveWithPostImages(id: string, content: PostContent, uploads: PostUploads, save: (snapshot: PostContent) => Promise<void>) {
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
  try {
    await save(snapshot);
  } catch (error) {
    // Keep the uploaded files if a network failure might have followed a successful database write.
    if (localDemo() || ["P0001", "23505", "23514"].includes((error as { code?: string })?.code ?? "")) await removeUploads(id, uploaded);
    throw error;
  }
}

export async function savePost(partner: Partner, id: string, slug: string, revision: number, content: PostContent, uploads: PostUploads) {
  await saveWithPostImages(id, content, uploads, async (snapshot) => {
    if (localDemo()) {
      localSubmit(id, partner.user_id, slug, snapshot, revision);
      return;
    }
    const { error } = await serviceDatabase().rpc("og_submit_post", {
      p_id: id, p_author: partner.user_id, p_slug: slug, p_content: snapshot, p_revision: revision,
    });
    if (error) throw error;
  });
}

export async function saveAdminCommunityPost(adminId: string, id: string, slug: string, revision: number, content: PostContent, uploads: PostUploads) {
  const changed = () => Object.assign(new Error("ADMIN_POST_CHANGED"), { code: "P0001" });
  await saveWithPostImages(id, { ...content, official: true }, uploads, async (snapshot) => {
    if (localDemo()) {
      if (!localSaveAdminPost(id, adminId, slug, snapshot, revision)) throw changed();
      return;
    }
    const table = serviceDatabase().from("community_posts");
    const timestamp = new Date().toISOString();
    const values = { approved: snapshot, pending: null, review_state: "approved", review_reason: null,
      updated_at: timestamp, reviewed_at: timestamp, reviewed_by: adminId };
    if (!revision) {
      const { error } = await table.insert({ ...values, id, slug, admin_author_id: adminId, published_at: timestamp });
      if (error) throw error;
    } else {
      const { error, data } = await table.update({ ...values, revision: revision + 1 }).eq("id", id).eq("revision", revision)
        .not("admin_author_id", "is", null).neq("review_state", "deleted").select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw changed();
    }
  });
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
      .select("id,author_id,admin_author_id,approved,pending,review_state,hidden").eq("id", id).maybeSingle();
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
    const [admin, member] = await Promise.all([adminSession().catch(() => null), communityProfileSession().catch(() => null)]);
    if (!admin && (!member || member.user_id !== post.author_id)) return null;
  }
  return post.admin_author_id ?? post.author_id ?? (kind === "image" ? "organic-green-ai" : null);
}

export async function readCommunityImage(id: string, file: string) {
  if (!await communityMediaAuthor(id, file, "image")) return null;
  if (localDemo()) {
    const bytes = await readFile(localCommunityImage(id, file)).catch(() => null);
    return bytes ? new Blob([bytes], {
    type: file.endsWith(".jpg") ? "image/jpeg" : file.endsWith(".png") ? "image/png" : "image/webp",
    }) : null;
  }
  if (file === demoIllustration) return null;
  const { data, error } = await serviceDatabase().storage.from(bucket).download(id + "/" + file);
  if (error || !data.size) return null;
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

export async function publishedComments(id: string, offset: number, limit: number): Promise<PublicCommentThread[]> {
  if (localDemo()) return localPublicComments(id, offset, limit);
  const db = publicDatabase();
  if (!db) return [];
  const args = { p_post_id: id, p_offset: offset, p_limit: limit };
  const { data, error } = await db.rpc("og_community_comment_threads", args);
  if (error?.code === "PGRST202") {
    const legacy = await db.rpc("og_community_comments", args);
    if (legacy.error) throw legacy.error;
    return (legacy.data as PublicComment[]).map(comment => ({ ...comment, reply_count: 0 }));
  }
  if (error) throw error;
  return data as PublicCommentThread[];
}

export async function publishedCommentReplies(id: string, parentId: string, offset: number, limit: number): Promise<PublicComment[]> {
  if (localDemo()) return localPublicCommentReplies(id, parentId, offset, limit);
  const db = publicDatabase();
  if (!db) return [];
  const { data, error } = await db.rpc("og_community_comment_replies", { p_post_id: id, p_parent_id: parentId, p_offset: offset, p_limit: limit });
  if (error) throw error;
  return data as PublicComment[];
}

export async function commentPublications(postId: string, ids: string[], memberId: string): Promise<CommentPublication[]> {
  const db = localDemo() ? null : serviceDatabase();
  if (db) {
    const { data, error } = await db.from("community_posts").select("id").eq("id", postId)
      .not("approved", "is", null).eq("hidden", false).neq("review_state", "deleted").maybeSingle();
    if (error) throw error;
    if (!data) return ids.map(id => ({ id, status: "unavailable" }));
  } else {
    const post = localPost(postId);
    if (!post?.approved || post.hidden || post.review_state === "deleted") return ids.map(id => ({ id, status: "unavailable" }));
  }
  const key = "member:" + memberId;
  let rows: { id: string; display_name: string; body: string; created_at: string; status: string; parentVisible: boolean }[];
  if (!db) {
    rows = localCommentPublications(postId, ids, key).map(item => ({ id: String(item.id), display_name: String(item.display_name),
      body: String(item.body), created_at: String(item.created_at), status: String(item.status),
      parentVisible: !item.parent_id || Boolean(item.parent_public) }));
  } else {
    const { data, error } = await db.from("community_comments").select("id,display_name,body,created_at,status,parent_id")
      .eq("post_id", postId).eq("guest_key", key).in("id", ids);
    if (error) throw error;
    const parents = [...new Set(data.filter(row => row.status === "approved" && row.parent_id).map(row => String(row.parent_id)))];
    const visible = new Set<string>();
    if (parents.length) {
      const result = await db.from("community_comments").select("id").eq("post_id", postId)
        .eq("status", "approved").is("parent_id", null).in("id", parents);
      if (result.error) throw result.error;
      for (const row of result.data) visible.add(row.id);
    }
    rows = data.map(row => ({ ...row, parentVisible: !row.parent_id || visible.has(row.parent_id) }));
  }
  const owned = new Map(rows.map(row => [row.id, row]));
  return ids.flatMap<CommentPublication>(id => {
    const row = owned.get(id);
    if (!row || row.status === "hidden" || row.status === "deleted") return [{ id, status: "unavailable" }];
    if (row.status !== "approved" || !row.parentVisible) return [];
    return [{ id, status: "published", comment: { id, display_name: row.display_name, body: row.body, created_at: row.created_at, reply_count: 0, owned: true } }];
  });
}

export async function ownPendingComments(postId: string, memberId: string, parentId: string | null): Promise<PublicComment[]> {
  const key = "member:" + memberId;
  if (localDemo()) return localOwnPendingComments(postId, key, parentId);
  const query = serviceDatabase().from("community_comments").select("id,display_name,body,created_at,community_posts!inner(id)")
    .eq("post_id", postId).eq("guest_key", key).eq("status", "pending")
    .not("community_posts.approved", "is", null).eq("community_posts.hidden", false).neq("community_posts.review_state", "deleted");
  const { data, error } = await (parentId ? query.eq("parent_id", parentId) : query.is("parent_id", null))
    .order("created_at", { ascending: false }).limit(20);
  if (error) throw error;
  return data.map(({ id, display_name, body, created_at }) => ({ id, display_name, body, created_at }));
}

export async function withOwnComments<T extends PublicComment>(id: string, rows: T[], memberId?: string): Promise<T[]> {
  if (!memberId || !rows.length) return rows;
  const ids = rows.map(row => row.id);
  const key = "member:" + memberId;
  let owned: string[];
  if (localDemo()) owned = localOwnCommentIds(id, ids, key);
  else {
    const { data, error } = await serviceDatabase().from("community_comments").select("id").eq("post_id", id).eq("guest_key", key).in("id", ids);
    if (error) return rows;
    owned = data.map(row => String(row.id));
  }
  const matching = new Set(owned);
  return rows.map(row => matching.has(row.id) ? { ...row, owned: true } : row);
}

export async function writeOwnComment(postId: string, id: string, memberId: string, body: string | null) {
  const key = "member:" + memberId;
  if (localDemo()) return localWriteOwnComment(postId, id, key, body);
  const db = serviceDatabase();
  const { data: current, error: lookup } = await db.from("community_comments").select("revision").eq("id", id).eq("post_id", postId)
    .eq("guest_key", key).in("status", ["pending", "approved"]).maybeSingle();
  if (lookup) throw lookup;
  if (!current) return null;
  const { data, error } = await db.from("community_comments").update({ ...(body === null ? {} : { body }),
    status: body === null ? "deleted" : "pending", revision: current.revision + 1, reviewed_at: null, reviewed_by: null })
    .eq("id", id).eq("post_id", postId).eq("guest_key", key).eq("revision", current.revision).in("status", ["pending", "approved"])
    .select("revision").maybeSingle();
  if (error) throw error;
  return data?.revision ?? null;
}

export async function addCommunityComment(id: string, memberId: string, name: string, body: string, parentId?: string) {
  const key = "member:" + memberId;
  if (localDemo()) return localAddComment(id, key, name, body, parentId);
  const db = serviceDatabase();
  const args = { p_post_id: id, p_guest: key, p_name: name, p_body: body };
  if (parentId) {
    const reply = await db.rpc("og_submit_comment_reply", { ...args, p_parent_id: parentId });
    if (reply.error) throw reply.error;
    if (typeof reply.data !== "string") throw new Error("COMMENT_REPLY_NOT_SAVED");
    return reply.data;
  }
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
    .select("id,post_id,parent_id,revision,display_name,body,status,created_at,reviewed_at,reviewed_by").eq("status", status)
    .order("created_at", { ascending: false }).order("id").range(offset, offset + limit - 1);
  if (error) throw error;
  return data as CommunityComment[];
}

export async function moderateCommunityComment(id: string, decision: CommentDecision, revision: number) {
  const admin = await requireAdmin();
  if (admin.demo) return localModerateComment(id, decision, admin.userId, revision);
  const { data, error } = await serviceDatabase().from("community_comments")
    .update({ status: decision, reviewed_at: new Date().toISOString(), reviewed_by: admin.userId })
    .eq("id", id).eq("revision", revision).neq("status", "deleted").select("id").maybeSingle();
  if (error || !data) throw error || new Error("COMMENT_CHANGED");
}
