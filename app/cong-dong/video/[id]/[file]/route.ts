import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { communityVideoFilename, communityVideoLimit } from "@/lib/community";
import { partnerSession } from "@/lib/community-auth";
import { communityMediaAuthor } from "@/lib/community-data";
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
  const partner = await partnerSession();
  if (!partner) return missing();
  const size = Number(request.headers.get("content-length"));
  if (size < 12 || size > communityVideoLimit) return new Response(null, { status: 413 });
  const data = Buffer.from(await request.arrayBuffer());
  if (data.length !== size || !isMp4(data)) return new Response(null, { status: 415 });
  const path = localCommunityVideo(partner.user_id, id, file);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data, { flag: "wx" });
  return new Response(null, { status: 204, headers: videoHeaders });
}
