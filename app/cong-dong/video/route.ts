import { randomUUID } from "node:crypto";
import { partnerSession } from "@/lib/community-auth";
import { partnerPost } from "@/lib/community-data";
import { communityVideoBucket, communityVideoLimit, postVideoPath } from "@/lib/community";
import { videoHeaders, videoObject } from "@/lib/community-video";
import { localDemo, supabaseConnection } from "@/lib/config";
import { uuid } from "@/lib/data";
import { serviceDatabase } from "@/lib/supabase";

export async function POST(request: Request) {
  const partner = await partnerSession();
  if (!partner) return Response.json({ error: "Đăng nhập đối tác để tải video." }, { status: 403 });
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload.id !== "string" || !uuid.test(payload.id) ||
    !Number.isSafeInteger(payload.revision) || payload.revision < 0 ||
    !Number.isSafeInteger(payload.size) || payload.size < 12 || payload.size > communityVideoLimit ||
    typeof payload.name !== "string" || !/\.mp4$/i.test(payload.name)) {
    return Response.json({ error: "Chọn video MP4 tối đa 50 MB." }, { status: 400 });
  }
  if (payload.revision) {
    const post = await partnerPost(partner.user_id, payload.id);
    if (!post || post.revision !== payload.revision || post.review_state === "pending") {
      return Response.json({ error: "Bài đã thay đổi. Mở lại bài để tiếp tục." }, { status: 409 });
    }
  }
  const file = randomUUID() + ".mp4";
  if (localDemo()) return Response.json({ file, localUrl: postVideoPath(payload.id, file) }, { headers: videoHeaders });
  const config = supabaseConnection();
  if (!config || !process.env.SUPABASE_SECRET_KEY) {
    return Response.json({ error: "Tải video chưa được cấu hình." }, { status: 503 });
  }
  const path = videoObject(partner.user_id, payload.id, file);
  const { data, error } = await serviceDatabase().storage.from(communityVideoBucket).createSignedUploadUrl(path);
  if (error) return Response.json({ error: "Chưa bắt đầu được tải video. Vui lòng thử lại." }, { status: 502 });
  const endpoint = new URL("/storage/v1/upload/resumable/sign", config.url);
  endpoint.hostname = endpoint.hostname.replace(/\.supabase\.co$/, ".storage.supabase.co");
  return Response.json({ file, path, endpoint: endpoint.href, token: data.token, apiKey: config.key }, { headers: videoHeaders });
}
