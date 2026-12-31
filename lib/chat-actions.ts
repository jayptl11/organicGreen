import type { ChatSource } from "./ai-config";
import type { ChatDisplayMessage } from "./chat-tab-storage";

const form =
  /để lại (?:thông tin|số|sđt)|(?:mở|điền|bấm|nhấn|chọn) (?:vào )?(?:form|biểu mẫu|nhận tư vấn)|gửi yêu cầu tư vấn|đội tư vấn gọi lại/i;
const channels =
  /hotline|zalo|messenger|số điện thoại (?:tư vấn|liên hệ)|liên hệ (?:với )?(?:đội|bộ phận|organic green|nam thành)/i;

export function isChatActionSource(source: ChatSource) {
  return (
    source.href?.startsWith("tel:") ||
    source.href === "/lien-he#nhan-tu-van" ||
    /nhắn (zalo|messenger)|mở form|gửi yêu cầu tư vấn/i.test(source.title)
  );
}

export type ChatAction = { type: "REQUEST_CALLBACK" | "QUIET" | "CONTACT" | "PRODUCT" | "CHOOSE"; label?: string };
export function answerActions(message: ChatDisplayMessage, quiet: boolean, choices?: string[]): ChatAction[] {
  const options = chatActions(message);
  const list: ChatAction[] = [];
  if (quiet) list.push({ type: "QUIET" });
  if (!quiet && (options.consult || options.contact)) list.push({ type: "REQUEST_CALLBACK" });
  if (options.contact || message.needsContact) list.push({ type: "CONTACT" });
  if (options.products) list.push({ type: "PRODUCT" });
  for (const label of choices ?? options.options) list.push({ type: "CHOOSE", label });
  return list;
}

export function chatActions(message?: ChatDisplayMessage, submitted = false) {
  const text = message?.content.normalize("NFC") ?? "";
  if (message?.role !== "assistant") return { consult: false, contact: false, options: [], products: false };
  if (message.actions)
    return {
      consult: !submitted && message.actions.some((a) => a.type === "REQUEST_CALLBACK"),
      contact: message.actions.some((a) => a.type === "CONTACT"),
      products: message.actions.some((a) => a.type === "PRODUCT"),
      options: message.actions.flatMap((a) => (a.type === "CHOOSE" && a.label ? [a.label] : [])),
    };
  const sources = message?.sources ?? [];
  const consult =
    !submitted &&
    !!(
      message?.needsContact ||
      form.test(text) ||
      /nhờ gọi lại/i.test(text) ||
      sources.some((s) => /mở form|gửi yêu cầu tư vấn/i.test(s.title))
    );
  const contact =
    !!message?.needsContact ||
    sources.some((s) => s.href?.startsWith("tel:") || /nhắn (zalo|messenger)/i.test(s.title)) ||
    (!consult && channels.test(text));
  const options =
    /nuôi (?:con|loài|vật nuôi|nhóm vật nuôi) (?:nào|gì)|(?:vật nuôi|con gì|loài nào)[^?\n]{0,30}\?|bạn (?:đang )?nuôi gì\?/i.test(
      text,
    )
      ? ["Lợn", "Gà", "Vịt"]
      : /tập ăn hay đã cai sữa/i.test(text)
        ? ["Chưa cai sữa", "Đã cai sữa"]
        : [];
  return { consult, contact, options, products: sources.some((s) => s.product && s.href) };
}
