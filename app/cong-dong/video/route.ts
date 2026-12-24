import { randomUUID } from "node:crypto";
import { adminSession } from "@/lib/auth";
import { partnerSession } from "@/lib/community-auth";
import { communityPostForAdmin, partnerPost } from "@/lib/community-data";
import { communityVideoBucket, communityVideoLimit, postVideoPath } from "@/lib/community";
import { videoHeaders, videoObject } from "@/lib/community-video";
import { localDemo, supabaseConnection } from "@/lib/config";
import { uuid } from "@/lib/data";
import { serviceDatabase } from "@/lib/supabase";

export async function POST(request: Request) {
  const official = new URL(request.url).searchParams.get("chinh-thuc") === "1";
  const publisher = official ? (await adminSession())?.userId : (await partnerSession())?.user_id;
  if (!publisher) return Response.json({ error: official ? "Đăng nhập quản trị để tải video." : "Đăng nhập đối tác để tải video." }, { status: 403 });
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload.id !== "string" || !uuid.test(payload.id) ||
    !Number.isSafeInteger(payload.revision) || payload.revision < 0 ||
    !Number.isSafeInteger(payload.size) || payload.size < 12 || payload.size > communityVideoLimit ||
    typeof payload.name !== "string" || !/\.mp4$/i.test(payload.name)) {
    return Response.json({ error: "Chọn video MP4 tối đa 50 MB." }, { status: 400 });
  }
  let owner = publisher;
  if (payload.revision) {
    const post = await (official ? communityPostForAdmin(payload.id) : partnerPost(publisher, payload.id));
    if (!post || post.revision !== payload.revision || post.review_state === "pending" ||
      (official && (!post.admin_author_id || post.review_state === "deleted"))) {
      return Response.json({ error: "Bài đã thay đổi. Mở lại bài để tiếp tục." }, { status: 409 });
    }
    if (official && post.admin_author_id) owner = post.admin_author_id;
  }
  const file = randomUUID() + ".mp4";
  if (localDemo()) return Response.json({ file, localUrl: postVideoPath(payload.id, file) +
    (official ? `?chinh-thuc=1&revision=${payload.revision}` : "") }, { headers: videoHeaders });
  const config = supabaseConnection();
  if (!config || !process.env.SUPABASE_SECRET_KEY) {
    return Response.json({ error: "Tải video chưa được cấu hình." }, { status: 503 });
  }
  const path = videoObject(owner, payload.id, file);
  const { data, error } = await serviceDatabase().storage.from(communityVideoBucket).createSignedUploadUrl(path);
  if (error) return Response.json({ error: "Chưa bắt đầu được tải video. Vui lòng thử lại." }, { status: 502 });
  const endpoint = new URL("/storage/v1/upload/resumable/sign", config.url);
  endpoint.hostname = endpoint.hostname.replace(/\.supabase\.co$/, ".storage.supabase.co");
  return Response.json({ file, path, endpoint: endpoint.href, token: data.token, apiKey: config.key }, { headers: videoHeaders });
}
