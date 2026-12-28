import { aiSearchTokens, chatKey } from "./ai-chat-query";
import type { AIPostDraft } from "./ai-post-config";
import { maskChatIdentifiers } from "./chat-privacy";

export type WritingSource = { id: string; title: string; text: string };
export const writingDraftSchema = {
  type: "object",
  additionalProperties: false,
  required: ["title", "body", "imagePrompt", "evidence"],
  properties: {
    title: { type: "string" }, body: { type: "string" }, imagePrompt: { type: "string" },
    evidence: { type: "array", items: {
      type: "object", additionalProperties: false, required: ["id", "quote"],
      properties: { id: { type: "string" }, quote: { type: "string" } },
    } },
  },
};
const blockedPhrases = ["giá bán", "báo giá", "đơn giá", "chi phí", "liều lượng", "liều dùng", "điều trị", "chữa bệnh",
  "phòng bệnh", "cam kết", "bảo đảm", "tăng trọng", "giảm tỷ lệ", "giảm tử vong"];
const phraseLabels = new Map(blockedPhrases.map(phrase => [chatKey(phrase), phrase]));
const unsupported = new RegExp(`\\b(${[...phraseLabels.keys()].join("|")})\\b`);
const normalized = (text: string) => text.normalize("NFC").replace(/\s+/gu, " ").trim();
const numbers = (text: string) => text.match(/(?<![\p{L}\p{N}])\d+(?:[.,]\d+)*(?![\p{L}\p{N}])/gu) ?? [];

export class DraftEvidenceError extends Error {}

export function parseWritingDraft(raw: string, sources: WritingSource[]): AIPostDraft {
  const value = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/gi, "")) as {
    title?: string; body?: string; imagePrompt?: string; evidence?: { id: string; quote: string }[];
  };
  if (!value || typeof value.title !== "string" || typeof value.body !== "string" || typeof value.imagePrompt !== "string" ||
    !Array.isArray(value.evidence) || value.evidence.length > 4) throw new Error("AI_POST_INVALID");
  if (!value.evidence.length) throw new DraftEvidenceError("Bản nháp chưa dẫn đoạn trích nào từ các nguồn được cung cấp.");
  const draft = { title: normalized(value.title), body: value.body.normalize("NFC").trim(),
    imagePrompt: normalized(value.imagePrompt), sources: [] as string[] };
  const article = `${draft.title}\n${draft.body}`;
  if (!draft.title || draft.title.length > 120) throw new DraftEvidenceError("Tiêu đề phải dài từ 1 đến 120 ký tự.");
  if (draft.body.length < 50 || draft.body.length > 2600) throw new DraftEvidenceError("Nội dung bài phải dài từ 50 đến 2.600 ký tự.");
  if (!draft.imagePrompt || draft.imagePrompt.length > 800) throw new DraftEvidenceError("Mô tả ảnh phải dài từ 1 đến 800 ký tự.");
  if (maskChatIdentifiers(article) !== article || maskChatIdentifiers(draft.imagePrompt) !== draft.imagePrompt) {
    throw new DraftEvidenceError("Bài viết hoặc mô tả ảnh chứa thông tin liên hệ, đường dẫn hoặc dữ liệu riêng cần loại bỏ.");
  }
  const blocked = unsupported.exec(chatKey(article));
  if (blocked) {
    const phrase = phraseLabels.get(blocked[0]);
    throw new DraftEvidenceError(`Bài viết chứa cụm từ bị hạn chế “${phrase}”.`);
  }
  const articleTerms = new Set(aiSearchTokens(article));
  const supportedNumbers = new Set<string>();
  for (const [index, item] of value.evidence.entries()) {
    const source = sources.find(({ id }) => id === item?.id);
    const quote = typeof item?.quote === "string" ? normalized(item.quote) : "";
    const label = `Trích dẫn thứ ${index + 1}`;
    if (!source) throw new DraftEvidenceError(`${label} dùng mã nguồn không có trong danh sách.`);
    if (quote.length < 15 || quote.length > 400) throw new DraftEvidenceError(`${label} phải dài từ 15 đến 400 ký tự.`);
    if (!normalized(source.text).includes(quote)) throw new DraftEvidenceError(`${label} không khớp nguyên văn nguồn số ${source.id}.`);
    if (new Set(aiSearchTokens(quote).filter(term => articleTerms.has(term))).size < 2) {
      throw new DraftEvidenceError(`${label} chưa có đủ hai từ khóa liên quan đến bài viết.`);
    }
    numbers(quote).forEach(number => supportedNumbers.add(number));
    draft.sources.push(source.title);
  }
  const unsupportedNumber = numbers(article).find(number => !supportedNumbers.has(number));
  if (unsupportedNumber) throw new DraftEvidenceError(`Số liệu “${unsupportedNumber.slice(0, 24)}” trong bài không xuất hiện trong phần trích dẫn.`);
  return { ...draft, sources: [...new Set(draft.sources)] };
}

export function nextPostSubject(subjects: string[], recent: (string | null)[]) {
  return subjects.find(subject => !recent.includes(subject)) ?? [...subjects].sort((a, b) => recent.lastIndexOf(b) - recent.lastIndexOf(a))[0];
}
