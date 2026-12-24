import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { adminSession } from "@/lib/auth";
import { communityVideoFilename, communityVideoLimit } from "@/lib/community";
import { partnerSession } from "@/lib/community-auth";
import { communityMediaAuthor, communityPostForAdmin } from "@/lib/community-data";
import { localCommunityVideo } from "@/lib/community-local";
import { isMp4, videoHeaders, videoResponse } from "@/lib/community-video";
import { localDemo } from "@/lib/config";
import { uuid } from "@/lib/data";

type Context = { params: Promise<{ id: string; file: string }> };
const missing = () => new Response(null, { status: 404, headers: videoHeaders });

export async function GET(request: Request, { params }: Context) {
  const { id, file } = await params;
  if (!uuid.test(id) || !communityVideoFilename.test(file)) return missing();
  const author = await communityMediaAuthor(id, file, "video");
  return author ? videoResponse(author, id, file, request) : missing();
}

export const HEAD = GET;

export async function PUT(request: Request, { params }: Context) {
  const { id, file } = await params;
  if (!localDemo() || !uuid.test(id) || !communityVideoFilename.test(file)) return missing();
  const query = new URL(request.url).searchParams;
  const official = query.get("chinh-thuc") === "1";
  let owner = official ? (await adminSession())?.userId : (await partnerSession())?.user_id;
  if (!owner) return missing();
  const revision = Number(query.get("revision"));
  if (official && revision) {
    const post = await communityPostForAdmin(id);
    if (!post?.admin_author_id || post.revision !== revision || post.review_state === "deleted") return missing();
    owner = post.admin_author_id;
  }
  const size = Number(request.headers.get("content-length"));
  if (size < 12 || size > communityVideoLimit) return new Response(null, { status: 413 });
  const data = Buffer.from(await request.arrayBuffer());
  if (data.length !== size || !isMp4(data)) return new Response(null, { status: 415 });
  const path = localCommunityVideo(owner, id, file);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data, { flag: "wx" });
  return new Response(null, { status: 204, headers: videoHeaders });
}
