"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { aiProviders } from "@/lib/ai-config";
import { modelIdPattern, type AIConnection, type AvailableModel, type ConnectionProvider } from "@/lib/ai-connections";
import { connectionError, generateCommunityImage, loadProviderModels } from "@/lib/ai-connection-provider";
import { deleteAIConnection, editAIConnection, insertAIConnection, readAIConnection } from "@/lib/ai-connection-store";
import { chatAvailabilityTag } from "@/lib/ai-chat-availability";
import { askAI, compatibleBaseURL } from "@/lib/ai-provider";
import { decryptAIKey, encryptAIKey, readAISettings } from "@/lib/ai-store";
import { uuid } from "@/lib/data";
import { field } from "@/lib/validation";

type Feedback = { error?: string; message?: string; id?: string };
const invalidConnection = "Nhập nhà cung cấp, mã tài khoản và API key hợp lệ.";

function connectionInput(form: FormData) {
  const provider = field(form, "provider") as ConnectionProvider;
  const account_id = provider === "cloudflare" ? field(form, "account_id") : "";
  if (!(provider === "cloudflare" || Object.hasOwn(aiProviders, provider)) ||
    (provider === "cloudflare" && !/^[a-f0-9]{32}$/i.test(account_id))) throw new Error(invalidConnection);
  return { provider, account_id, base_url: provider === "compatible" ? compatibleBaseURL(field(form, "base_url")) : "" };
}

async function credentials(form: FormData) {
  const id = field(form, "connection_id");
  const entered = field(form, "api_key");
  if (entered.length > 1600 || (id && !uuid.test(id))) throw new Error(invalidConnection);
  const stored = id ? await readAIConnection(id) : null;
  if (id && !stored) throw new Error(invalidConnection);
  const connection: Pick<AIConnection, "provider" | "account_id" | "base_url"> = stored ?? connectionInput(form);
  const legacy = !entered && !stored && field(form, "use_existing_chat_key") === "1" ? await readAISettings() : null;
  const reusable = legacy?.provider === connection.provider && legacy.base_url === connection.base_url ? legacy.encrypted_key : "";
  const key = entered || (stored ? decryptAIKey(stored.encrypted_key) : reusable ? decryptAIKey(reusable) : "");
  if (!key) throw new Error(invalidConnection);
  return { connection, key };
}

function settingsError(error: unknown) {
  if (error instanceof Error && error.message === invalidConnection) return invalidConnection;
  if (error instanceof Error && error.message === "AI_ENCRYPTION_MISSING") return "Máy chủ chưa có cấu hình mã hóa API key.";
  if (error instanceof Error && error.message === "AI_ENDPOINT_INVALID") return "Địa chỉ API phải dùng HTTPS công khai.";
  return connectionError(error);
}

export async function saveAIConnectionAction(_state: Feedback, form: FormData): Promise<Feedback> {
  const admin = await requireAdmin();
  const id = field(form, "connection_id");
  const label = field(form, "label");
  const apiKey = field(form, "api_key");
  const revision = Number(field(form, "revision"));
  if (!label || label.length > 80 || apiKey.length > 1600 || (id && (!uuid.test(id) || !Number.isInteger(revision) || revision < 1))) {
    return { error: invalidConnection };
  }
  try {
    if (!id && !apiKey) return { error: "Nhập API key hoặc token cho kết nối mới." };
    const encrypted = apiKey ? encryptAIKey(apiKey) : null;
    if (id) {
      const existing = await readAIConnection(id);
      if (!existing) return { error: "Không tìm thấy kết nối AI." };
      const nextAccount = existing.provider === "cloudflare" ? field(form, "account_id") : "";
      const nextBase = existing.provider === "compatible" ? compatibleBaseURL(field(form, "base_url")) : "";
      if (existing.provider === "cloudflare" && !/^[a-f0-9]{32}$/i.test(nextAccount)) {
        return { error: "Account ID Cloudflare cần đúng 32 ký tự hex." };
      }
      if (!await editAIConnection(id, revision, label, encrypted, admin.userId, { account_id: nextAccount, base_url: nextBase })) {
        return { error: "Kết nối đã thay đổi. Tải lại trang trước khi sửa." };
      }
    }
    const savedId = id || await insertAIConnection({ ...connectionInput(form), label, encrypted_key: encrypted! });
    updateTag(chatAvailabilityTag);
    revalidatePath("/quan-tri/ai");
    revalidatePath("/quan-tri/bai-viet-ai");
    return { id: savedId, message: "Đã lưu kết nối AI." };
  } catch (error) { return { error: settingsError(error) }; }
}

export async function deleteAIConnectionAction(_state: Feedback, form: FormData): Promise<Feedback> {
  await requireAdmin();
  const id = field(form, "connection_id");
  if (!uuid.test(id)) return { error: "Kết nối không hợp lệ." };
  try {
    const outcome = await deleteAIConnection(id);
    if (outcome === "in_use") {
      return { error: "Kết nối đang được dùng cho Chatbox hoặc Bài viết AI. Hãy chuyển sang kết nối khác trước khi xóa." };
    }
    if (outcome === "missing") return { error: "Không tìm thấy kết nối cần xóa." };
    updateTag(chatAvailabilityTag);
    revalidatePath("/quan-tri/ai");
    revalidatePath("/quan-tri/bai-viet-ai");
    return { message: "Đã xóa kết nối AI." };
  } catch {
    return { error: "Chưa xóa được kết nối AI. Vui lòng thử lại." };
  }
}

export async function loadAIModelsAction(form: FormData): Promise<{ models?: AvailableModel[]; error?: string }> {
  await requireAdmin();
  try {
    const { connection, key } = await credentials(form);
    return { models: await loadProviderModels(connection, key) };
  } catch (error) { return { error: settingsError(error) }; }
}

export async function testAIModelAction(form: FormData): Promise<{ image?: string; message?: string; error?: string }> {
  await requireAdmin();
  const model = field(form, "model");
  if (!modelIdPattern.test(model)) return { error: "Chọn model trước khi thử." };
  try {
    const { connection, key } = await credentials(form);
    if (field(form, "kind") === "image") {
      const photo = await generateCommunityImage(connection, key, model,
        "Editorial photograph of a clean Vietnamese feed storage room, morning light, no people, no text or logos.");
      return { image: `data:image/jpeg;base64,${Buffer.from(await photo.arrayBuffer()).toString("base64")}`, message: "Đã tạo được ảnh thử." };
    }
    if (connection.provider === "cloudflare") return { error: "Kết nối Cloudflare ở đây dành cho tạo ảnh." };
    await askAI({ provider: connection.provider, base_url: connection.base_url, model }, key,
      { system: "Reply with OK.", messages: [{ role: "user", content: "Test connection." }], maxTokens: 128 });
    return { message: "Đã kết nối được model chữ." };
  } catch (error) { return { error: settingsError(error) }; }
}
