import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { ChatMessage } from "./ai-config";

export type ChatTurn = ChatMessage & { proof?: string };

function keyedDigest(context: string, value: string) {
  const seed = Buffer.from(process.env.OG_AI_ENCRYPTION_KEY || "", "base64");
  if (seed.length !== 32) throw new Error("AI_ENCRYPTION_MISSING");
  const key = createHmac("sha256", seed).update(context).digest();
  return createHmac("sha256", key).update(value).digest("base64url");
}

export function signChatReply(session: string, question: string, answer: string, now = Date.now()) {
  const issued = Math.floor(now / 1000);
  const signature = keyedDigest("og-ai-chat-reply-v1", JSON.stringify([session, question, answer, issued]));
  return `${issued}.${signature}`;
}

export function chatReplyValid(session: string, question: string, answer: string, proof?: string, now = Date.now()) {
  const value = proof?.match(/^(\d{10})\.([A-Za-z0-9_-]{43})$/);
  if (!value) return false;
  const issued = Number(value[1]) * 1000;
  if (issued > now + 5_000 || now - issued >= 86400_000) return false;
  return timingSafeEqual(Buffer.from(proof!), Buffer.from(signChatReply(session, question, answer, issued)));
}

export function maskChatIdentifiers(input: string) {
  return input.normalize("NFC").replace(/[\p{Cf}\u0000-\u0008\u000b-\u001f]/gu, "")
    .replace(/(?:\b(?:https?:\/\/|www\.)|\b(?:zalo\.me|m\.me|t\.me)\/)[^\s<>]+/giu, "[đường dẫn]")
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/giu, "[email]")
    .replace(/\b(?:[a-z0-9-]+\.)+(?:com|vn|net|org|io|co|me|edu)\b(?:\/[^\s<>]*)?/giu, "[đường dẫn]")
    .replace(/\b(?:sb_secret_|sb_publishable_|sk-|ghp_|gho_)[\w-]{8,}\b|\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/gu, "[thông tin riêng]")
    .replace(/(?<![\p{L}\p{N}])(?:\+\d(?:[ ().-]*\d){7,14}|(?:0|84)(?:[ ().-]*\d){8,10}|\d{9,15})(?![\p{L}\p{N}])/gu, "[số điện thoại]");
}

export function trustedChatHistory(session: string, messages: ChatTurn[]): ChatMessage[] {
  const history: ChatMessage[] = [];
  for (let index = 0; index < messages.length; index += 2) {
    const user = messages[index];
    const next = messages[index + 1];
    const prompt = maskChatIdentifiers(user.content);
    const previous = history.at(-1);
    if (previous?.role === "user") previous.content += `\n${prompt}`;
    else history.push({ role: "user", content: prompt });
    if (next && chatReplyValid(session, user.content, next.content, next.proof)) {
      history.push({ role: "assistant", content: next.content });
    }
  }
  return history;
}

export function chatBuckets(headers: Headers, session: string) {
  const forwarded = process.env.VERCEL === "1" ? headers.get("x-vercel-forwarded-for")?.trim() : undefined;
  const ip = forwarded && isIP(forwarded) ? forwarded.toLowerCase() : "unknown";
  return { session: `session:${createHash("sha256").update(session).digest("hex")}`,
    ip: `ip:${keyedDigest("og-ai-chat-ip-v1", ip)}` };
}

export type ChatInput = { messages: ChatTurn[] } | { status: 400 | 413; error: string };
const maxBodyBytes = 64 * 1024;

export async function readChatInput(request: Request): Promise<ChatInput> {
  const bad = { status: 400 as const, error: "Tin nhắn chưa đúng định dạng. Vui lòng thử lại." };
  const tooLarge = { status: 413 as const, error: "Nội dung gửi quá dài. Vui lòng rút ngắn câu hỏi." };
  if (!request.headers.get("content-type")?.includes("application/json") || !request.body) return bad;
  if (Number(request.headers.get("content-length")) > maxBodyBytes) return tooLarge;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maxBodyBytes) { await reader.cancel(); return tooLarge; }
      chunks.push(chunk.value);
    }
    const { messages } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 11 || messages.length % 2 === 0) return bad;
    const result: ChatTurn[] = [];
    for (const [index, item] of messages.entries()) {
      const role = index % 2 === 0 ? "user" : "assistant";
      if (!item || item.role !== role || typeof item.content !== "string" || !item.content.trim()) return bad;
      if (item.content.length > (role === "user" ? 1000 : 1800)) return role === "user" ?
        { status: 413, error: "Nhập câu hỏi tối đa 1.000 ký tự." } : tooLarge;
      result.push({ role, content: item.content.trim(), proof: typeof item.proof === "string" ? item.proof.slice(0, 60) : undefined });
    }
    return { messages: result };
  } catch { return bad; }
  finally { reader.releaseLock(); }
}
