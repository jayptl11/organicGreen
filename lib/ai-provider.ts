import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import { checkServerIdentity } from "node:tls";
import type { AIConfiguration, ChatMessage } from "./ai-config";
import { isOpenRouter, supportsVideoInput } from "./ai-connections";

export type AIMedia = { mime: string; data: Buffer };
type Provider = Pick<AIConfiguration, "provider" | "model" | "base_url">;
export type AIUsage = { prompt_tokens?:number;completion_tokens?:number;cost?:number;input_tokens?:number;output_tokens?:number;promptTokenCount?:number;candidatesTokenCount?:number;thoughtsTokenCount?:number };
type AIRequest = { onUsage?:(usage?:AIUsage)=>void; system: string; messages: ChatMessage[]; media?: AIMedia[]; maxTokens?: number; timeout?: number; jsonSchema?: object };
const gemini = "https://generativelanguage.googleapis.com";

export class AIProviderError extends Error {
  readonly status: number;

  constructor(status: number, message = "AI_PROVIDER_ERROR") {
    super(message);
    this.status = status;
  }
}

export function compatibleBaseURL(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
    !url.hostname.includes(".") || url.hostname.endsWith(".") || isIP(url.hostname.replace(/^\[|\]$/g, ""))) {
    throw new Error("AI_ENDPOINT_INVALID");
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

const privateAddresses = new BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) privateAddresses.addSubnet(address, bits, "ipv4");
for (const [address, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as const) privateAddresses.addSubnet(address, bits, "ipv6");
const globalIPv6 = new BlockList();
globalIPv6.addSubnet("2000::", 3, "ipv6");

export async function callCompatibleAI(base: string, key: string, signal: AbortSignal, body?: object) {
  const url = new URL(`${compatibleBaseURL(base)}/${body ? "chat/completions" : "models"}`);
  const addresses = await lookup(url.hostname, { all: true });
  signal.throwIfAborted();
  if (!addresses.length || addresses.some(({ address, family }) => family === 4
    ? privateAddresses.check(address, "ipv4")
    : !globalIPv6.check(address, "ipv6") || privateAddresses.check(address, "ipv6"))) {
    throw new Error("AI_ENDPOINT_INVALID");
  }
  // Connect to a validated IP (prefer IPv4 for IPv4-only serverless egress) while retaining TLS SNI and Host header.
  const target = addresses.find(({ family }) => family === 4) ?? addresses[0];
  const payload = body ? JSON.stringify(body) : undefined;
  return new Promise<unknown>((resolve, reject) => {
    const req = request({ hostname: target.address, port: url.port || 443, path: url.pathname, method: body ? "POST" : "GET",
      servername: url.hostname, checkServerIdentity: (_host, cert) => checkServerIdentity(url.hostname, cert), agent: false, signal,
      headers: { host: url.host, authorization: `Bearer ${key}`,
        ...(payload ? { "content-type": "application/json", "content-length": Buffer.byteLength(payload) } : {}) },
    }, (response) => {
      const status = response.statusCode || 502;
      if (status < 200 || status >= 300) { response.resume(); reject(new AIProviderError(status)); return; }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > 1_000_000) { response.destroy(new AIProviderError(502)); return; }
        chunks.push(chunk);
      });
      response.on("error", reject);
      response.on("end", () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
        catch { reject(new AIProviderError(502)); }
      });
    });
    req.on("error", reject);
    req.end(payload);
  });
}

async function checkedFetch(url: string, options: RequestInit) {
  const response = await fetch(url, { ...options, cache: "no-store", redirect: "error" });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new AIProviderError(response.status);
  }
  return response;
}

type GeminiFile = { name: string; uri: string; mimeType: string; state?: string };
type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } } | { fileData: { mimeType: string; fileUri: string } };

async function uploadGeminiVideo(video: AIMedia, key: string, signal: AbortSignal) {
  const started = await checkedFetch(`${gemini}/upload/v1beta/files`, { method: "POST", signal, headers: {
    "x-goog-api-key": key, "content-type": "application/json", "x-goog-upload-protocol": "resumable",
    "x-goog-upload-command": "start", "x-goog-upload-header-content-length": String(video.data.length), "x-goog-upload-header-content-type": video.mime,
  }, body: JSON.stringify({ file: { display_name: "Organic Green moderation" } }) });
  const upload = new URL(started.headers.get("x-goog-upload-url") || "", gemini);
  if (upload.origin !== gemini || !upload.pathname.startsWith("/upload/")) throw new AIProviderError(502);
  await started.body?.cancel().catch(() => {});
  const response = await checkedFetch(upload.href, { method: "POST", signal, headers: {
    "content-length": String(video.data.length), "x-goog-upload-offset": "0", "x-goog-upload-command": "upload, finalize",
  }, body: new Uint8Array(video.data) });
  const { file } = await response.json() as { file?: GeminiFile };
  if (!file || !/^files\/[a-zA-Z0-9_-]+$/.test(file.name)) throw new AIProviderError(502);
  return file;
}

async function waitGeminiVideo(file: GeminiFile, key: string, signal: AbortSignal) {
  let current = file;
  while (current.state === "PROCESSING") {
    await new Promise<void>((resolve) => setTimeout(resolve, 2000));
    signal.throwIfAborted();
    const response = await checkedFetch(`${gemini}/v1beta/${file.name}`, { signal, headers: { "x-goog-api-key": key } });
    current = await response.json() as GeminiFile;
  }
  if (current.state !== "ACTIVE" || !current.uri || new URL(current.uri).origin !== gemini) throw new AIProviderError(502);
  return current;
}

async function askGemini(model: string, key: string, input: AIRequest, signal: AbortSignal) {
  const uploaded: GeminiFile[] = [];
  try {
    const media: GeminiPart[] = [];
    for (const item of input.media ?? []) {
      if (item.mime === "video/mp4") {
        const file = await uploadGeminiVideo(item, key, signal);
        uploaded.push(file);
        const active = await waitGeminiVideo(file, key, signal);
        media.push({ fileData: { mimeType: item.mime, fileUri: active.uri } });
      } else media.push({ inlineData: { mimeType: item.mime, data: item.data.toString("base64") } });
    }
    const response = await checkedFetch(`${gemini}/v1beta/models/${encodeURIComponent(model.replace(/^models\//, ""))}:generateContent`, {
      method: "POST", signal, headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: input.system }] }, contents: input.messages.map((message, index) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: index === input.messages.length - 1 ? [...media, { text: message.content }] : [{ text: message.content }],
      })), generationConfig: { maxOutputTokens: input.maxTokens ?? 600,
        ...(input.jsonSchema ? { responseMimeType: "application/json", responseJsonSchema: input.jsonSchema } : {}) } }),
    });
    const result = await response.json() as { usageMetadata?: AIUsage; candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
    input.onUsage?.(result.usageMetadata);
    return result.candidates?.[0]?.content?.parts?.filter((part) => !part.thought).map((part) => part.text || "").join("\n").trim() || "";
  } finally {
    await Promise.allSettled(uploaded.map((file) => fetch(`${gemini}/v1beta/${file.name}`, {
      method: "DELETE", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500), headers: { "x-goog-api-key": key },
    })));
  }
}

export async function askAI(config: Provider, key: string, input: AIRequest) {
  if (!supportsVideoInput(config) && input.media?.some(({ mime }) => mime.startsWith("video/"))) throw new AIProviderError(400);
  const signal = AbortSignal.timeout(input.timeout ?? 15000);
  let text: string;
  if (config.provider === "gemini") text = await askGemini(config.model, key, input, signal);
  else if (config.provider === "claude") {
    const media = (input.media ?? []).map((item) => ({ type: "image", source: { type: "base64", media_type: item.mime, data: item.data.toString("base64") } }));
    const messages = input.messages.map((message, index) => ({ role: message.role,
      content: index === input.messages.length - 1 && media.length ? [...media, { type: "text", text: message.content }] : message.content }));
    const response = await checkedFetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal, headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: config.model, system: input.system, max_tokens: input.maxTokens ?? 600, messages,
        ...(input.jsonSchema ? { output_config: { format: { type: "json_schema", schema: input.jsonSchema } } } : {}) }),
    });
    const result = await response.json() as { usage?:AIUsage; content?: { type: string; text?: string }[] };
    input.onUsage?.(result.usage);
    text = result.content?.filter((part) => part.type === "text").map((part) => part.text || "").join("\n").trim() || "";
  } else {
    const media = (input.media ?? []).map((item) => {
      const url = `data:${item.mime};base64,${item.data.toString("base64")}`;
      return item.mime === "video/mp4" ? { type: "video_url", video_url: { url } } : { type: "image_url", image_url: { url } };
    });
    const messages = [{ role: "system", content: input.system }, ...input.messages.map((message, index) => ({ role: message.role,
      content: index === input.messages.length - 1 && media.length ? [{ type: "text", text: message.content }, ...media] : message.content }))];
    const deepSeek = config.provider === "deepseek";
    const endpoint = deepSeek ? "https://api.deepseek.com/chat/completions" : "https://api.openai.com/v1/chat/completions";
    const responseFormat = input.jsonSchema && (deepSeek ? { type: "json_object" } : config.provider === "openai" ?
      { type: "json_schema", json_schema: { name: "organic_green_chat", strict: true, schema: input.jsonSchema } } : isOpenRouter(config) ?
        { type: "json_schema", json_schema: { name: "organic_green_reply", strict: true, schema: input.jsonSchema } } : undefined);
    const body = { model: config.model, messages, [config.provider === "openai" ? "max_completion_tokens" : "max_tokens"]: input.maxTokens ?? 600,
      ...(deepSeek ? { thinking: { type: "disabled" } } : {}), ...(responseFormat ? { response_format: responseFormat } : {}) };
    const result = (config.provider === "compatible" ? await callCompatibleAI(config.base_url, key, signal, body) :
      await (await checkedFetch(endpoint, { method: "POST", signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify(body) })).json()) as
      { usage?:AIUsage; choices?: { message?: { content?: string } }[] };
    input.onUsage?.(result.usage);
    text = typeof result.choices?.[0]?.message?.content === "string" ? result.choices[0].message.content.trim() : "";
  }
  if (!text) throw new AIProviderError(502, "AI_EMPTY_RESPONSE");
  return text;
}
