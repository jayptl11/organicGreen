import type { ChatMessage, ChatRecommendation, ChatSource } from "./ai-config";
import { maskChatIdentifiers } from "./chat-privacy";

export type ChatDisplayMessage = ChatMessage & {
  sources?: ChatSource[]; recommendations?: ChatRecommendation[]; needsContact?: boolean; proof?: string;
};

const lifespan = 86_400_000;
const key = "og-chat-tab-v1";

export function cleanChatMessage(message: ChatDisplayMessage): ChatDisplayMessage {
  const content = maskChatIdentifiers(message.content);
  const safePath = (value?: string) => typeof value === "string" && /^\/(?![/\\])/.test(value) && maskChatIdentifiers(value) === value;
  return { role: message.role, content, proof: content === message.content ? message.proof : undefined,
    needsContact: message.needsContact === true,
    sources: message.sources?.slice(0, 8).map(({ title, href }) => ({ title: maskChatIdentifiers(title), href: safePath(href) ? href : undefined })),
    recommendations: message.recommendations?.slice(0, 3).filter(({ href }) => safePath(href) && href.startsWith("/cong-dong/bai-viet/"))
      .map(({ title, href }) => ({ title: maskChatIdentifiers(title), href, section: "community" })),
  };
}

function cleanHistory(messages: ChatDisplayMessage[]) {
  return messages.map((message, index) => {
    const cleaned = cleanChatMessage(message);
    const user = messages[index - 1];
    if (message.role === "assistant" && user?.role === "user" && user.content !== maskChatIdentifiers(user.content)) {
      cleaned.proof = undefined;
    }
    return cleaned;
  });
}

export function readTabChat(storage: Storage, now = Date.now()) {
  try {
    const raw = storage.getItem(key);
    if (!raw) return;
    const { messages, conversation, expires } = JSON.parse(raw);
    if (Number.isSafeInteger(expires) && expires > now && expires <= now + lifespan && typeof conversation === "string" &&
      conversation.length <= 1544 && Array.isArray(messages) && messages.length <= 24 && messages.length % 2 === 0 &&
      messages.every((message, index) => message?.role === (index % 2 ? "assistant" : "user") &&
        typeof message.content === "string" && message.content.length <= (index % 2 ? 1800 : 1000))) {
      return { messages: cleanHistory(messages), conversation, expires };
    }
  } catch { /* Storage can be disabled or unreadable. */ }
  clearTabChat(storage);
}

export function saveTabChat(storage: Storage, messages: ChatDisplayMessage[], conversation: string, expires?: number, now = Date.now()) {
  const deadline = expires && expires > now ? expires : now + lifespan;
  try { storage.setItem(key, JSON.stringify({ messages: cleanHistory(messages.slice(-24)), conversation, expires: deadline })); }
  catch { /* Continue in memory when the browser blocks persistence. */ }
  return deadline;
}

export function clearTabChat(storage: Storage) {
  try { storage.removeItem(key); } catch { /* The chat still resets in memory. */ }
}
