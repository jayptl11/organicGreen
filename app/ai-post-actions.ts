"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { readAIConnection } from "@/lib/ai-connection-store";
import { canGenerateImage, fluxModel, modelIdPattern } from "@/lib/ai-connections";
import { aiPostModes, aiPostScheduleLimit, aiPostSchedules, mainAIPostSlot, type AIPostDraft, type AIPostSchedule } from "@/lib/ai-post-config";
import { postingError, previewAIPost, runAIPost } from "@/lib/ai-post-runner";
import { readAIPostSettings, saveAIPostSettings } from "@/lib/ai-post-store";
import { readAISettings } from "@/lib/ai-store";
import { communityTitleLimit, topics } from "@/lib/community";
import { localEditGeneratedPost } from "@/lib/community-local";
import { uuid } from "@/lib/data";
import { serviceDatabase } from "@/lib/supabase";
import { field } from "@/lib/validation";

type Feedback = { error?: string; message?: string };

function validSlot(id: unknown): id is string {
  return typeof id === "string" && (id === mainAIPostSlot || uuid.test(id));
}

function parseSchedules(value: unknown): AIPostSchedule[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > aiPostScheduleLimit) return null;
  const ids = new Set<string>();
  const times = new Set<string>();
  const schedules = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") return null;
    const { id, mode, run_time, topic, subjects } = entry;
    if (!validSlot(id) || ids.has(id) || typeof mode !== "string" || !Object.hasOwn(aiPostModes, mode) ||
      typeof topic !== "string" || !Object.hasOwn(topics, topic) || typeof run_time !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(run_time) || (mode !== "off" && times.has(run_time)) ||
      typeof subjects !== "string" || subjects.length > 3400) return null;
    const lines = [...new Set(subjects.split(/\r?\n/).map(subject => subject.replace(/\s+/g, " ").trim()).filter(Boolean))];
    if (!lines.length || lines.length > 24 || lines.some(subject => subject.length > 140)) return null;
    ids.add(id);
    if (mode !== "off") times.add(run_time);
    schedules.push({ id, mode, run_time, topic, subjects: lines } as AIPostSchedule);
  }
  return ids.has(mainAIPostSlot) ? schedules : null;
}

export async function saveAIPostSettingsAction(_state: Feedback, form: FormData): Promise<Feedback> {
  await requireAdmin();
  const writer_id = field(form, "writer_id") || null;
  const writer_model = writer_id ? field(form, "writer_model") : "";
  const image_id = field(form, "image_id") || null;
  const image_model = field(form, "image_model") || fluxModel;
  const revision = Number(field(form, "revision"));
  if ((writer_id && (!uuid.test(writer_id) || !modelIdPattern.test(writer_model))) || (image_id && !uuid.test(image_id)) ||
    !modelIdPattern.test(image_model) || !Number.isInteger(revision) || revision < 1) {
    return { error: "Kiểm tra giờ chạy, model và danh sách chủ đề. Nhập 1–24 chủ đề, mỗi dòng tối đa 140 ký tự." };
  }
  try {
    const current = await readAIPostSettings();
    const serialized = field(form, "schedules");
    let schedules: AIPostSchedule[] | null = aiPostSchedules(current);
    if (serialized) {
      try { schedules = parseSchedules(JSON.parse(serialized)); }
      catch { schedules = null; }
    }
    const primary = schedules?.find(entry => entry.id === mainAIPostSlot);
    if (!schedules || !primary) {
      return { error: "Kiểm tra giờ và đề tài từng lịch. Các lịch đang bật cần khác giờ. Mỗi lịch có 1–24 đề tài, mỗi dòng tối đa 140 ký tự." };
    }
    const active = schedules.some(entry => entry.mode !== "off");
    const [writer, image] = await Promise.all([
      writer_id ? readAIConnection(writer_id) : readAISettings(),
      image_id ? readAIConnection(image_id) : null,
    ]);
    if ((writer_id || active) && (!writer?.encrypted_key || writer.provider === "cloudflare")) {
      return { error: "Chọn kết nối có model viết chữ hoặc lưu cấu hình chat trước." };
    }
    if ((image_id || active) && (!image || !canGenerateImage(image, image_model))) {
      return { error: "Chọn kết nối và model tạo ảnh được hỗ trợ." };
    }
    const { mode, run_time, topic, subjects } = primary;
    if (!await saveAIPostSettings({ mode, run_time, topic, subjects, writer_id, writer_model, image_id, image_model, revision,
      extra_schedules: schedules.filter(entry => entry.id !== mainAIPostSlot) })) {
      return { error: "Cấu hình vừa thay đổi. Tải lại trang trước khi lưu." };
    }
    revalidatePath("/quan-tri/bai-viet-ai");
    revalidatePath("/quan-tri/ai");
    return { message: "Đã lưu cấu hình bài viết AI." };
  } catch (error) { return { error: postingError(error) }; }
}

export async function previewAIPostAction(_state: Feedback, form: FormData): Promise<Feedback & { draft?: AIPostDraft; image?: string }> {
  await requireAdmin();
  const slot = field(form, "slot") || mainAIPostSlot;
  if (!validSlot(slot)) return { error: "Chọn lịch để tạo thử." };
  try { return { ...await previewAIPost(slot), message: "Đã tạo bản xem trước." }; }
  catch (error) { return { error: postingError(error) }; }
}

export async function retryAIPostAction(_state: Feedback, form: FormData): Promise<Feedback> {
  await requireAdmin();
  const date = field(form, "date");
  const slot = field(form, "slot") || mainAIPostSlot;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !validSlot(slot)) return { error: "Ngày hoặc lịch chạy chưa hợp lệ." };
  try {
    const result = await runAIPost(date, true, slot);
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
