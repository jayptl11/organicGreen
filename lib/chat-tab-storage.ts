import { knownInvitation } from "./chat-prompt";
import type { ChatConsultationProduct, ChatMessage, ChatSource } from "./ai-config";
import { contactDigits, maskChatIdentifiers, type PublicChatContacts } from "./chat-privacy";

export type ChatDisplayMessage = ChatMessage & {
  invitation?:string;
  actions?: import('./chat-actions').ChatAction[];
  sources?: ChatSource[]; needsContact?: boolean; proof?: string;
  consultationProduct?: ChatConsultationProduct;
  summary?:string; via?:string; eventId?:string;
};

const lifespan = 86_400_000;
const key = "og-chat-tab-v1";
function safeRelativePath(value?: string) {
  if (typeof value !== "string" || !/^\/(?!\/)/.test(value) || /[\\\s]/u.test(value)) return false;
  try {
    const decoded = decodeURIComponent(value);
    return /^\/(?![/\\])/.test(decoded) && maskChatIdentifiers(decoded) === decoded;
  } catch { return false; }
}

function safeSourceHref(value?: string, contacts?: PublicChatContacts) {
  if (typeof value !== "string") return false;
  if (safeRelativePath(value)) return true;
  if (/^tel:\+?\d{8,15}$/.test(value)) return contacts?.numbers.includes(contactDigits(value)) ?? false;
  if (/^mailto:[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(value)) return contacts?.emails.includes(value.slice(7).toLowerCase()) ?? false;
  return value.startsWith("https://") && (contacts?.links.includes(value) ?? false);
}

export function cleanChatMessage(message: ChatDisplayMessage, publicContacts?: PublicChatContacts): ChatDisplayMessage {
  const contacts = message.role === "assistant" ? publicContacts : undefined;
  const content = maskChatIdentifiers(message.content, contacts);
  const product = message.consultationProduct;
  return {
    role: message.role,
    ...(message.role==="assistant" && knownInvitation(message.invitation) && {invitation:message.invitation}),
    ...(message.role==="assistant" && Array.isArray(message.actions) && {actions:message.actions.filter(a=>a&&typeof a.type==="string"&&(!a.label||typeof a.label==="string"&&a.label.length<=100&&maskChatIdentifiers(a.label)===a.label)).slice(0,10)}),
    ...(message.summary && {summary:maskChatIdentifiers(message.summary).slice(0,900)}),
    ...(message.via && {via:message.via}),
    ...(message.eventId && {eventId:message.eventId}),
    content,
    proof: content === message.content ? message.proof : undefined,
    needsContact: message.needsContact === true,
    consultationProduct: message.role === "assistant" && typeof product?.code === "string" && product.code.length <= 80 &&
      maskChatIdentifiers(product.code) === product.code && typeof product.slug === "string" &&
      product.slug.length <= 160 && safeRelativePath(`/san-pham/${product.slug}`) ? product : undefined,
    sources: message.sources?.filter(({ href }) => !href || !/^\/(?:kien-thuc|cong-dong\/bai-viet|tin-tuc|tuyen-dung)(?:[/?#]|$)/i.test(href)).slice(0, 8).map(({ title, href, product }) => ({
      ...(product && href?.startsWith("/san-pham/") && safeRelativePath(href) && {product}),
      title: maskChatIdentifiers(title, contacts),
      href: safeSourceHref(href, contacts) ? href : undefined,
    })),
  };
}

function cleanHistory(messages: ChatDisplayMessage[], contacts?: PublicChatContacts) {
  return messages.map((message, index) => {
    const cleaned = cleanChatMessage(message, contacts);
    const user = messages[index - 1];
    if (message.role === "assistant" && user?.role === "user" && user.content !== maskChatIdentifiers(user.content)) {
      cleaned.proof = undefined;
    }
    return cleaned;
  });
}

export function readTabChat(storage: Storage, now = Date.now(), contacts?: PublicChatContacts) {
  try {
    const raw = storage.getItem(key);
    if (!raw) return;
    const { messages, conversation, expires } = JSON.parse(raw);
    if (Number.isSafeInteger(expires) && expires > now && expires <= now + lifespan && typeof conversation === "string" &&
      conversation.length <= 1544 && Array.isArray(messages) && messages.length <= 24 && messages.length % 2 === 0 &&
      messages.every((message, index) => message?.role === (index % 2 ? "assistant" : "user") &&
        typeof message.content === "string" && message.content.length <= (index % 2 ? 1800 : 1000))) {
      return { messages: cleanHistory(messages, contacts), conversation, expires };
    }
  } catch { /* Storage can be disabled or unreadable. */ }
  clearTabChat(storage);
}

export function saveTabChat(storage: Storage, messages: ChatDisplayMessage[], conversation: string, expires?: number, now = Date.now(),
  contacts?: PublicChatContacts) {
  const validUntil = expires && expires > now ? expires : now + lifespan;
  storage.setItem(key, JSON.stringify({ messages: cleanHistory(messages.slice(-24), contacts), conversation, expires: validUntil }));
  return validUntil;
}

export function clearTabChat(storage: Storage) {
  storage.removeItem(key);
}
