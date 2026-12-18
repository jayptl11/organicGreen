import sharp from "sharp";
import { AIProviderError, callCompatibleAI } from "./ai-provider";
import { canGenerateImage, isOpenRouter, modelIdPattern, openRouterBaseURL, type AIConnection, type AvailableModel } from "./ai-connections";

const cloudflare = "https://api.cloudflare.com/client/v4/accounts";
const gemini = "https://generativelanguage.googleapis.com";
const imageLimit = 2 * 1024 * 1024;

async function readJSON(url: string, keyHeaders: HeadersInit, signal: AbortSignal, limit: number, body?: FormData | object) {
  const headers = new Headers(keyHeaders);
  if (body && !(body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(url, { headers, redirect: "error", cache: "no-store", signal, method: body ? "POST" : "GET",
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
  if (!response.body) throw new AIProviderError(response.ok ? 502 : response.status);
  if (!response.ok) limit = 16_384;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) { await reader.cancel(); throw new AIProviderError(response.ok ? 502 : response.status); }
      chunks.push(value);
    }
    if (!response.ok) {
      let code: number | undefined;
      if (url.startsWith(cloudflare + "/")) {
        try { code = JSON.parse(Buffer.concat(chunks).toString("utf8")).errors?.[0]?.code; }
        catch { /* Keep the HTTP status when the error body is unavailable. */ }
      }
      throw new AIProviderError(response.status, code === 3036 ? "CF_FREE_LIMIT" : code === 3040 ? "CF_BUSY" : "AI_PROVIDER_ERROR");
    }
    try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; }
    catch { throw new AIProviderError(502); }
  } finally { reader.releaseLock(); }
}

type CatalogueRow = { id?: string; name?: string; displayName?: string; display_name?: string; shutdown_date?: string;
  input_modalities?: string[]; output_modalities?: string[]; architecture?: { input_modalities?: string[]; output_modalities?: string[] };
  supportedGenerationMethods?: string[]; task?: { name?: string } };
type CataloguePage = { data?: CatalogueRow[]; models?: CatalogueRow[]; result?: CatalogueRow[];
  has_more?: boolean; last_id?: string; nextPageToken?: string; success?: boolean; result_info?: { total_pages?: number } };

export async function loadProviderModels(connection: Pick<AIConnection, "provider" | "base_url" | "account_id">, key: string) {
  const { provider, base_url, account_id } = connection;
  const signal = AbortSignal.timeout(12_000);
  const bearer = { Authorization: `Bearer ${key}` };
  const rows: CatalogueRow[] = [];
  const get = async (url: string, headers: HeadersInit) => await readJSON(url, headers, signal, 1_500_000) as CataloguePage;
  const router = isOpenRouter(connection);
  const routerImages = new Set<string>();
  if (router) {
    const [textCatalogue, imageCatalogue] = await Promise.all([
      readJSON(`${openRouterBaseURL}/models`, bearer, signal, 4_000_000) as Promise<CataloguePage>,
      get(`${openRouterBaseURL}/images/models`, bearer),
    ]);
    rows.push(...(textCatalogue.data ?? []), ...(imageCatalogue.data ?? []));
    for (const row of imageCatalogue.data ?? []) if (row.id) routerImages.add(row.id);
  } else if (provider === "compatible") {
    rows.push(...((await callCompatibleAI(base_url, key, signal) as CataloguePage).data ?? []));
  } else {
    let cursor = "";
    for (let page = 1; page <= 12; page++) {
      let result: CataloguePage;
      if (provider === "cloudflare") {
        result = await get(`${cloudflare}/${account_id}/ai/models/search?task=Text-to-Image&search=flux-2-klein-4b&per_page=100&page=${page}`, bearer);
        if (result.success === false) throw new AIProviderError(502);
        rows.push(...(result.result ?? []));
        if (page >= (result.result_info?.total_pages ?? 1)) break;
      } else if (provider === "gemini") {
        result = await get(`${gemini}/v1beta/models?pageSize=100${cursor ? `&pageToken=${encodeURIComponent(cursor)}` : ""}`,
          { "x-goog-api-key": key });
        rows.push(...(result.models ?? []));
        cursor = result.nextPageToken ?? "";
        if (!cursor) break;
      } else if (provider === "claude") {
        result = await get(`https://api.anthropic.com/v1/models?limit=100${cursor ? `&after_id=${encodeURIComponent(cursor)}` : ""}`,
          { "x-api-key": key, "anthropic-version": "2023-06-01" });
        rows.push(...(result.data ?? []));
        cursor = result.has_more ? result.last_id ?? "" : "";
        if (!cursor) break;
      } else {
        result = await get(provider === "deepseek" ? "https://api.deepseek.com/models" : "https://api.openai.com/v1/models", bearer);
        rows.push(...(result.data ?? []));
        break;
      }
    }
  }
  const models = new Map<string, AvailableModel>();
  for (const row of rows) {
    const id = provider === "cloudflare" ? row.name ?? row.id : row.id ?? row.name?.replace(/^models\//, "");
    if (!id || !modelIdPattern.test(id) || (row.shutdown_date && Date.parse(row.shutdown_date) <= Date.now())) continue;
    const image = canGenerateImage(connection, id) && (!router || routerImages.has(id));
    const text = !image && provider !== "cloudflare" &&
      (router ? Boolean((row.architecture?.output_modalities ?? row.output_modalities)?.includes("text")) :
        provider === "gemini" ? Boolean(row.supportedGenerationMethods?.includes("generateContent")) :
        provider === "openai" ? /^(gpt-|o[134]|chatgpt-)/.test(id) && !/audio|image|realtime|transcribe|tts|search/.test(id) :
          provider === "deepseek" ? row.output_modalities?.includes("text") ?? true : true);
    const vision = text && (row.architecture?.input_modalities ?? row.input_modalities)?.includes("image");
    if (text || image) models.set(id, { id, name: (row.displayName ?? row.display_name ?? row.name ?? id).slice(0, 160), text, image,
      ...(vision ? { vision: true } : {}) });
  }
  return [...models.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function generateCommunityImage(connection: Pick<AIConnection, "provider" | "account_id" | "base_url">, key: string, model: string, prompt: string) {
  if (!canGenerateImage(connection, model)) throw new AIProviderError(400, "AI_IMAGE_MODEL");
  const signal = AbortSignal.timeout(70_000);
  const bearer = { Authorization: `Bearer ${key}` };
  const maxResponse = 16 * 1024 * 1024;
  let image: string | undefined;
  if (connection.provider === "cloudflare") {
    const form = new FormData();
    form.set("prompt", prompt);
    form.set("width", "1024");
    form.set("height", "1024");
    const payload = await readJSON(`${cloudflare}/${connection.account_id}/ai/run/${model}`, bearer, signal, maxResponse, form) as
      { success?: boolean; result?: { image?: string } };
    if (payload.success !== false) image = payload.result?.image;
  } else if (isOpenRouter(connection)) {
    const payload = await readJSON(`${openRouterBaseURL}/images`, bearer, signal, maxResponse,
      { model, prompt, aspect_ratio: "1:1" }) as { data?: { b64_json?: string }[] };
    image = payload.data?.[0]?.b64_json;
  } else if (connection.provider === "openai") {
    const payload = await readJSON("https://api.openai.com/v1/images/generations", bearer, signal, maxResponse,
      { model, prompt, size: "1024x1024", n: 1, output_format: "jpeg" }) as { data?: { b64_json?: string }[] };
    image = payload.data?.[0]?.b64_json;
  } else {
    const payload = await readJSON(`${gemini}/v1beta/models/${encodeURIComponent(model)}:generateContent`, { "x-goog-api-key": key },
      signal, maxResponse, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"] } }) as
      { candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string }; thought?: boolean }[] } }[] };
    image = payload.candidates?.[0]?.content?.parts?.find(part => !part.thought && part.inlineData?.mimeType?.startsWith("image/"))?.inlineData?.data;
  }
  if (typeof image !== "string" || !/^[a-z0-9+/]+={0,2}$/i.test(image)) throw new AIProviderError(502, "AI_IMAGE_OUTPUT");
  try {
    const data = await sharp(Buffer.from(image, "base64"), { limitInputPixels: 16_000_000, failOn: "error" })
      .resize(1024, 1024, { fit: "inside", withoutEnlargement: true }).rotate().flatten({ background: "#ffffff" })
      .jpeg({ quality: 83, mozjpeg: true }).toBuffer();
    if (!data.length || data.length > imageLimit) throw new Error("image size");
    return new File([new Uint8Array(data)], "bai-viet-ai.jpg", { type: "image/jpeg" });
  } catch { throw new AIProviderError(502, "AI_IMAGE_OUTPUT"); }
}

export function connectionError(error: unknown) {
  if (error instanceof AIProviderError) {
    if (error.message === "AI_IMAGE_OUTPUT") return "Nhà cung cấp trả ảnh thiếu hoặc không hợp lệ.";
    if (error.message === "CF_FREE_LIMIT") return "Cloudflare đã hết Neurons miễn phí hôm nay. Hạn mức làm mới lúc 07:00 giờ Việt Nam.";
    if (error.message === "CF_BUSY") return "Cloudflare đang quá tải. Có thể thử lại sau ít phút.";
    if (error.status === 401) return "API key hoặc token không hợp lệ.";
    if (error.status === 403) return "Key thiếu quyền dùng API hoặc model này.";
    if (error.status === 402 || error.status === 429) return "Nhà cung cấp đang giới hạn lượt dùng hoặc đã hết hạn mức.";
    if (error.status === 404) return "API không có danh sách model hoặc model đã ngừng hỗ trợ.";
    if (error.status === 400 || error.status === 422) return "Model từ chối cấu hình hoặc dữ liệu đã gửi.";
    return "Nhà cung cấp AI đang gián đoạn.";
  }
  if (error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name)) return "Nhà cung cấp AI phản hồi quá chậm.";
  return "Chưa xử lý được yêu cầu AI. Kiểm tra cấu hình rồi thử lại.";
}
