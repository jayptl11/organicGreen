import { knownInvitation } from "./chat-prompt";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { extractClientIp } from "./client-ip";
import type { ChatMessage } from "./ai-config";
import type { ChatConversation } from "./ai-chat-conversation";
import { maskChatIdentifiers } from "./chat-privacy";

export { maskChatIdentifiers } from "./chat-privacy";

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

export function signConversation(session: string, state: ChatConversation, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ expires: now + 86_400_000, state })).toString("base64url");
  return `${payload}.${keyedDigest("og-chat-conversation-v1", `${session}.${payload}`)}`;
}

export function readConversation(session: string, token?: string, now = Date.now()): ChatConversation | undefined {
  const match = token?.match(/^([\w-]{1,1500})\.([\w-]{43})$/);
  if (!match) return;
  const [, payload, signature] = match;
  const expected = keyedDigest("og-chat-conversation-v1", `${session}.${payload}`);
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return;
  try {
    const { expires, state } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (Number.isSafeInteger(expires) && expires > now && state && typeof state === "object") return state as ChatConversation;
  } catch { return; }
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
  const ip = extractClientIp(headers);
  return { session: `session:${createHash("sha256").update(session).digest("hex")}`,
    ip: `ip:${keyedDigest("og-ai-chat-ip-v1", ip)}` };
}

export const chatHistoryId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export type ChatInput = { messages: ChatTurn[]; invitation?:string; pageProductSlug?: string; visit?:string; faqDraft?:boolean; submitted?: boolean; preview?: boolean; conversation?: string; threadId?: string } | { status: 400 | 413; error: string };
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
    const { messages, conversation, threadId, submitted, preview, pageProductSlug, visit, faqDraft, invitation } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 11 || messages.length % 2 === 0) return bad;
    const result: ChatTurn[] = [];
    for (const [index, item] of messages.entries()) {
      const role = index % 2 === 0 ? "user" : "assistant";
      if (!item || item.role !== role || typeof item.content !== "string" || !item.content.trim()) return bad;
      if (item.content.length > (role === "user" ? 1000 : 1800)) return role === "user" ?
        { status: 413, error: "Nhập câu hỏi tối đa 1.000 ký tự." } : tooLarge;
      result.push({ role, content: item.content.trim(), proof: typeof item.proof === "string" ? item.proof.slice(0, 60) : undefined });
    }
    if (conversation !== undefined && (typeof conversation !== "string" || conversation.length > 1544)) return bad;
    if (threadId !== undefined && (typeof threadId !== "string" || !chatHistoryId.test(threadId))) return bad;
    if(pageProductSlug !== undefined && (typeof pageProductSlug !== "string" || !/^[a-zA-Z0-9_-]{1,160}$/.test(pageProductSlug))) return bad;
    if(visit !== undefined && (typeof visit !== "string" || !chatHistoryId.test(visit))) return bad;
    return { messages: result, ...(knownInvitation(invitation) && {invitation}), ...(visit && {visit}), ...(pageProductSlug && {pageProductSlug}), ...(preview === true ? {preview:true,faqDraft:faqDraft===true} : {}), ...(submitted === true ? { submitted: true } : {}), ...(conversation ? { conversation } : {}), ...(threadId ? { threadId } : {}) };
  } catch { return bad; }
  finally { reader.releaseLock(); }
}
