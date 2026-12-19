"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { readAIConnection } from "@/lib/ai-connection-store";
import { canGenerateImage, fluxModel, modelIdPattern } from "@/lib/ai-connections";
import { aiPostModes, type AIPostDraft, type AIPostSettings } from "@/lib/ai-post-config";
import { postingError, previewAIPost, runAIPost } from "@/lib/ai-post-runner";
import { saveAIPostSettings } from "@/lib/ai-post-store";
import { readAISettings } from "@/lib/ai-store";
import { communityTitleLimit, topics, type Topic } from "@/lib/community";
import { localEditGeneratedPost } from "@/lib/community-local";
import { uuid } from "@/lib/data";
import { serviceDatabase } from "@/lib/supabase";
import { field } from "@/lib/validation";

type Feedback = { error?: string; message?: string };

export async function saveAIPostSettingsAction(_state: Feedback, form: FormData): Promise<Feedback> {
  await requireAdmin();
  const mode = field(form, "mode") as AIPostSettings["mode"];
  const run_time = field(form, "run_time");
  const topic = field(form, "topic") as Topic;
  const subjects = [...new Set(field(form, "subjects").split(/\r?\n/).map(subject => subject.replace(/\s+/g, " ").trim()).filter(Boolean))];
  const writer_id = field(form, "writer_id") || null;
  const writer_model = writer_id ? field(form, "writer_model") : "";
  const image_id = field(form, "image_id") || null;
  const image_model = field(form, "image_model") || fluxModel;
  const revision = Number(field(form, "revision"));
  if (!Object.hasOwn(aiPostModes, mode) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(run_time) ||
    !Object.hasOwn(topics, topic) || !subjects.length || subjects.length > 24 || subjects.some(subject => subject.length > 140) ||
    (writer_id && (!uuid.test(writer_id) || !modelIdPattern.test(writer_model))) || (image_id && !uuid.test(image_id)) ||
    !modelIdPattern.test(image_model) || !Number.isInteger(revision) || revision < 1) {
    return { error: "Kiểm tra giờ chạy, model và danh sách chủ đề. Nhập 1–24 chủ đề, mỗi dòng tối đa 140 ký tự." };
  }
  try {
    const [writer, image] = await Promise.all([
      writer_id ? readAIConnection(writer_id) : readAISettings(),
      image_id ? readAIConnection(image_id) : null,
    ]);
    if ((writer_id || mode !== "off") && (!writer?.encrypted_key || writer.provider === "cloudflare")) {
      return { error: "Chọn kết nối có model viết chữ hoặc lưu cấu hình chat trước." };
    }
    if ((image_id || mode !== "off") && (!image || !canGenerateImage(image, image_model))) {
      return { error: "Chọn kết nối và model tạo ảnh được hỗ trợ." };
    }
    if (!await saveAIPostSettings({ mode, run_time, topic, subjects, writer_id, writer_model, image_id, image_model, revision })) {
      return { error: "Cấu hình vừa thay đổi. Tải lại trang trước khi lưu." };
    }
    revalidatePath("/quan-tri/bai-viet-ai");
    revalidatePath("/quan-tri/ai");
    return { message: "Đã lưu cấu hình bài viết AI." };
  } catch (error) { return { error: postingError(error) }; }
}

export async function previewAIPostAction(_state: Feedback): Promise<Feedback & { draft?: AIPostDraft; image?: string }> {
  await requireAdmin();
  try { return { ...await previewAIPost(), message: "Đã tạo bản xem trước." }; }
  catch (error) { return { error: postingError(error) }; }
}

export async function retryAIPostAction(_state: Feedback, form: FormData): Promise<Feedback> {
  await requireAdmin();
  const date = field(form, "date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Ngày chạy chưa hợp lệ." };
  try {
    const result = await runAIPost(date, true);
    revalidatePath("/quan-tri/bai-viet-ai");
    if (result === "skipped" || result === "stale") return { error: "Lịch đang tắt hoặc lượt chạy đã được xử lý." };
    if (result === "error") return { error: "Lượt chạy chưa thành công. Xem lý do trong nhật ký." };
    return { message: result === "review" ? "Đã đưa bài vào hàng chờ duyệt." : "Đã đăng bài." };
  } catch (error) { return { error: postingError(error) }; }
}

export async function editAIPendingPostAction(_state: Feedback, form: FormData): Promise<Feedback> {
  const admin = await requireAdmin();
  const id = field(form, "id");
  const revision = Number(field(form, "revision"));
  const title = field(form, "title").replace(/\s+/g, " ");
  const body = field(form, "body");
  if (!uuid.test(id) || !Number.isSafeInteger(revision) || revision < 1 ||
    !title || !body || title.length > communityTitleLimit || body.length > 6000) {
    return { error: "Nhập tiêu đề tối đa 120 ký tự và nội dung tối đa 6.000 ký tự." };
  }
  try {
    let saved: boolean;
    if (admin.demo) saved = localEditGeneratedPost(id, revision, title, body);
    else {
      const { data, error } = await serviceDatabase().rpc("og_ai_edit_pending_post",
        { p_id: id, p_revision: revision, p_title: title, p_body: body });
      if (error) throw error;
      saved = data === true;
    }
    if (!saved) return { error: "Bài đã thay đổi. Tải lại trang trước khi chỉnh sửa." };
    revalidatePath(`/quan-tri/kiem-duyet/${id}`);
    revalidatePath("/quan-tri/kiem-duyet");
    return { message: "Đã lưu bản chờ duyệt." };
  } catch { return { error: "Chưa lưu được bài. Vui lòng thử lại." }; }
}
