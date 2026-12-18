"use server";

import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { revalidatePath, updateTag } from "next/cache";
import { chatAvailabilityTag } from "@/lib/ai-chat-availability";
import { requireAdmin } from "@/lib/auth";
import { aiDocumentMaxBytes, aiDocumentSizeError, aiProviders, deepSeekModels, moderationModeFor, moderationModes, type AIConfiguration, type AIProvider, type ModerationMode } from "@/lib/ai-config";
import { AIProviderError, askAI, compatibleBaseURL } from "@/lib/ai-provider";
import { decryptAIKey, encryptAIKey, readAISettings, writeAISettings } from "@/lib/ai-store";
import { addAIDocument, changeAIDocument, setAIDocumentPublishing } from "@/lib/ai-documents";
import { aiDocumentType, InvalidAIDocument, readDocumentText } from "@/lib/ai-document-text";
import { scheduleAIReview } from "@/lib/ai-moderation";
import { uuid } from "@/lib/data";
import { field } from "@/lib/validation";
import { serviceDatabase } from "@/lib/supabase";
import { chatReplySchema, parseModelReply } from "@/lib/ai-chat-evidence";
import { assignChatConnection, readAIConnection } from "@/lib/ai-connection-store";
import { supportsVideoInput } from "@/lib/ai-connections";

export type AIConfigFeedback = { error?: string; message?: string; saved?: boolean };
const aiDocumentBucket = "og-ai-document-uploads";

function apiError(error: unknown) {
  if (error instanceof AIProviderError) {
    if (error.status === 401 || error.status === 403) return "API key hoặc quyền của model chưa hợp lệ.";
    if (error.status === 402) return "Tài khoản nhà cung cấp AI đã hết số dư.";
    if (error.status === 429) return "API đang giới hạn lượt dùng. Kiểm tra hạn mức của nhà cung cấp.";
    if (error.status === 404) return "Không tìm thấy model hoặc địa chỉ API.";
    if (error.status === 400 || error.status === 422) return "Model từ chối dữ liệu thử. Kiểm tra model và khả năng đọc tệp đã chọn.";
  }
  if (error instanceof Error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "Máy chủ thiếu tệp mẫu để thử ảnh hoặc video.";
    if (error.message === "AI_ENCRYPTION_MISSING") return "Máy chủ chưa được cấu hình khóa bảo mật để lưu API key. Vui lòng liên hệ kỹ thuật viên.";
    if (error.message === "AI_CONFIG_CHANGED") return "Cấu hình vừa thay đổi. Tải lại trang trước khi lưu.";
    if (error.message === "AI_ENDPOINT_INVALID" || error instanceof TypeError && error.message.includes("Invalid URL")) return "Địa chỉ API phải là HTTPS công khai.";
    if (error.name === "TimeoutError" || error.name === "AbortError") return "Quá thời gian thử kết nối. Hãy thử lại.";
  }
  return "Chưa kết nối được AI. Kiểm tra nhà cung cấp, model và API key rồi thử lại.";
}

async function verifyConnection(values: AIConfiguration, key: string) {
  const prompt = { system: "You are a connection-test assistant. Respond exactly with OK in plain text.", maxTokens: 512,
    messages: [{ role: "user" as const, content: "Reply OK to confirm the connection." }] };
  await askAI(values, key, prompt);
  if (values.capabilities.images) {
    const data = await readFile(join(process.cwd(), "public", "assets", "organic-green.png"));
    await askAI(values, key, { ...prompt, timeout: 20000, media: [{ mime: "image/png", data }] });
  }
  if (values.capabilities.video) {
    const data = await readFile(join(process.cwd(), "public", "assets", "home", "organic-green-30s.mp4"));
    await askAI(values, key, { ...prompt, timeout: 115000, media: [{ mime: "video/mp4", data }] });
  }
  if (values.chat_enabled && values.provider !== "compatible") {
    try {
      const result = await askAI(values, key, { system: 'Respond with a JSON object exactly like {"status":"contact","answer":"","field":"question","evidence":[]}.',
        messages: [{ role: "user", content: "Confirm the JSON format." }], maxTokens: 256, jsonSchema: chatReplySchema });
      return parseModelReply(result)?.status === "contact";
    } catch (error) {
      if (!(error instanceof AIProviderError) || ![400, 422, 502].includes(error.status)) throw error;
    }
  }
  return false;
}

export async function saveAIAction(_state: AIConfigFeedback, form: FormData): Promise<AIConfigFeedback> {
  const admin = await requireAdmin();
  const provider = field(form, "provider") as AIProvider;
  const model = field(form, "model");
  const mode = field(form, "moderation_mode");
  const connectionId = field(form, "connection_id");
  const chatLimit = Number(field(form, "chat_daily_limit"));
  const moderationLimit = Number(field(form, "moderation_daily_limit"));
  const apiKey = field(form, "api_key");
  const revision = Number(field(form, "revision"));
  const intent = field(form, "intent");
  if (!Object.hasOwn(aiProviders, provider) || !/^[\w./:@+-]{1,160}$/.test(model) || !Object.hasOwn(moderationModes, mode) ||
    ![chatLimit, moderationLimit].every((limit) => Number.isInteger(limit) && limit >= 1 && limit <= 10000) ||
    !Number.isSafeInteger(revision) || revision < 0 || apiKey.length > 1600 || !["test", "save"].includes(intent) ||
    (connectionId && !uuid.test(connectionId))) {
    return { error: "Kiểm tra nhà cung cấp, mã model và hạn mức mỗi ngày." };
  }

  try {
    const current = await readAISettings();
    if ((current?.revision ?? 0) !== revision) throw new Error("AI_CONFIG_CHANGED");
    const connection = connectionId ? await readAIConnection(connectionId) : null;
    if (connectionId && (!connection || connection.provider !== provider)) return { error: "Chọn lại kết nối AI." };
    const base = connection?.base_url ?? (provider === "compatible" ? compatibleBaseURL(field(form, "base_url")) : "");
    const video = supportsVideoInput({ provider, base_url: base }) && field(form, "video") === "1";
    const images = field(form, "images") === "1" && (provider !== "deepseek" || model !== deepSeekModels.pro);
    const values: AIConfiguration = { provider, model, base_url: base,
      capabilities: { images: video || images, video, chatJSON: current?.capabilities.chatJSON,
        commentModeration: provider === "deepseek" && field(form, "comment_moderation") === "1" }, chat_enabled: field(form, "chat_enabled") === "1",
      moderation_mode: mode as ModerationMode, chat_daily_limit: chatLimit, moderation_daily_limit: moderationLimit };
    const providerChanged = !current || current.provider !== provider || current.base_url !== base;
    if (!connection && !apiKey && providerChanged) return { error: "Nhập API key cho nhà cung cấp đang chọn." };
    const strictChange = providerChanged || current?.model !== model || current?.capabilities.images !== values.capabilities.images ||
      current?.capabilities.video !== video || Boolean(apiKey) || (connection && connection.id !== current?.connection_id);
    const encryptedKey = connection?.encrypted_key ?? (apiKey ? (intent === "save" ? encryptAIKey(apiKey) : "") : current?.encrypted_key || "");
    if (strictChange || intent === "test" || (values.chat_enabled && current?.capabilities.chatJSON === undefined)) {
      values.capabilities.chatJSON = await verifyConnection(values, (connection ? "" : apiKey) || decryptAIKey(encryptedKey));
    }
    if (intent === "test") return { message: "Kết nối thành công với các khả năng đã chọn." };
    if (connection) await assignChatConnection(connection, values, revision, admin.userId);
    else await writeAISettings(values, encryptedKey, revision, admin.userId, current?.connection_id ? null : undefined);
    updateTag(chatAvailabilityTag);
    revalidatePath("/", "layout");
    return { message: "Đã lưu cấu hình AI.", saved: true };
  } catch (error) { return { error: apiError(error) }; }
}

export async function retryAIReviewAction(_state: AIConfigFeedback, form: FormData): Promise<AIConfigFeedback> {
  await requireAdmin();
  const id = field(form, "id");
  const kind = field(form, "kind");
  const revision = Number(field(form, "revision"));
  if (!uuid.test(id) || !Number.isSafeInteger(revision) ||
    !((kind === "post" && revision > 0) || (kind === "comment" && revision === 0))) return { error: "Nội dung yêu cầu kiểm tra chưa hợp lệ." };
  const config = await readAISettings().catch(() => null);
  if (moderationModeFor(config, kind) === "off") return { error: "Bật kiểm duyệt AI trong phần Cấu hình AI trước." };
  scheduleAIReview({ id, kind, revision }, true);
  return { message: "Đã yêu cầu AI kiểm tra. Cập nhật lại trang để xem kết quả." };
}

export async function prepareAIDocumentUpload(fileName: string, size: number) {
  const admin = await requireAdmin();
  if (admin.demo) return { error: "Chọn lại tệp trong bản thử." };
  if (!Number.isSafeInteger(size) || size <= 0 || size >= aiDocumentMaxBytes) return { error: aiDocumentSizeError };
  const type = typeof fileName === "string" ? aiDocumentType(fileName) : null;
  if (!type) return { error: "Chọn tệp PDF, Word (.docx) hoặc TXT." };
  const id = randomUUID();
  const { data, error } = await serviceDatabase().storage.from(aiDocumentBucket)
    .createSignedUploadUrl(`${admin.userId}/${id}.${type.extension}`);
  return error ? { error: "Chưa mở được nơi tải tài liệu. Hãy thử lại." } : { id, url: data.signedUrl, mime: type.mime };
}

export async function uploadAIDocumentAction(_state: AIConfigFeedback, form: FormData): Promise<AIConfigFeedback> {
  const admin = await requireAdmin();
  const title = field(form, "title").replace(/\p{Cc}/gu, "").trim();
  let file = form.get("document");
  const uploadId = field(form, "uploadId");
  if (!title || title.length > 120) return { error: "Nhập tên tài liệu tối đa 120 ký tự." };
  if (!uploadId && !(file instanceof File)) return { error: "Chọn tài liệu cần tải lên." };
  const originalName = file instanceof File ? file.name : field(form, "fileName");
  const name = (originalName.split(/[/\\]/).at(-1) ?? "").replace(/\p{Cc}/gu, "");
  const type = aiDocumentType(name);
  if (!type) return { error: "Chọn tệp PDF, Word (.docx) hoặc TXT." };
  const fileName = name.length <= 240 ? name : `${name.slice(0, 239 - type.extension.length)}.${type.extension}`;
  if (uploadId && (admin.demo || !uuid.test(uploadId) || file instanceof File)) return { error: "Yêu cầu tải tệp chưa hợp lệ." };
  const path = uploadId ? `${admin.userId}/${uploadId}.${type.extension}` : "";
  const bucket = path ? serviceDatabase().storage.from(aiDocumentBucket) : null;
  try {
    if (bucket) {
      const { data, error } = await bucket.download(path);
      if (error || !data) return { error: "Chưa nhận được tệp. Hãy tải lại tài liệu." };
      file = new File([data], fileName, { type: type.mime });
    }
    if (!(file instanceof File)) return { error: "Chọn tài liệu cần tải lên." };
    const content = await readDocumentText(file);
    await addAIDocument(title, fileName, content, admin.userId, uploadId || undefined);
    revalidatePath("/quan-tri/ai");
    return { message: "Đã tải tài liệu. Chatbox có thể dùng tài liệu này để trả lời.", saved: true };
  } catch (error) {
    return { error: error instanceof InvalidAIDocument ? error.message : "Chưa lưu được tài liệu. Hãy thử lại." };
  } finally {
    if (bucket) await bucket.remove([path]).catch(() => {});
  }
}

export async function manageAIDocumentAction(_state: AIConfigFeedback, form: FormData): Promise<AIConfigFeedback> {
  await requireAdmin();
  const id = field(form, "id");
  const intent = field(form, "intent");
  if (!uuid.test(id) || (intent !== "enable" && intent !== "disable" && intent !== "delete")) {
    return { error: "Yêu cầu cập nhật tài liệu chưa hợp lệ." };
  }
  try {
    if (!await changeAIDocument(id, intent)) return { error: "Không tìm thấy tài liệu." };
    revalidatePath("/quan-tri/ai");
    const message = { enable: "Đã bật tài liệu.", disable: "Đã tắt tài liệu.", delete: "Đã xóa tài liệu." };
    return { message: message[intent] };
  } catch {
    return { error: "Chưa cập nhật được tài liệu. Hãy thử lại." };
  }
}

export async function setAIDocumentPublishingAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = field(form, "id");
  if (!uuid.test(id)) return;
  await setAIDocumentPublishing(id, field(form, "allow_public_posts") === "1");
  revalidatePath("/quan-tri/ai");
}
