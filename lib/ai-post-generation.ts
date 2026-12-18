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
const unsupported = /\b(gia ban|bao gia|don gia|chi phi|lieu luong|lieu dung|dieu tri|chua benh|phong benh|cam ket|bao dam|tang trong|giam ty le|giam tu vong)\b/;
const normalized = (text: string) => text.normalize("NFC").replace(/\s+/gu, " ").trim();
const numbers = (text: string) => text.match(/(?<![\p{L}\p{N}])\d+(?:[.,]\d+)*(?![\p{L}\p{N}])/gu) ?? [];

export function parseWritingDraft(raw: string, sources: WritingSource[]): AIPostDraft {
  const value = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/gi, "")) as {
    title?: string; body?: string; imagePrompt?: string; evidence?: { id: string; quote: string }[];
  };
  if (!value || typeof value.title !== "string" || typeof value.body !== "string" || typeof value.imagePrompt !== "string" ||
    !Array.isArray(value.evidence) || value.evidence.length > 4) throw new Error("AI_POST_INVALID");
  if (!value.evidence.length) throw new Error("AI_POST_EVIDENCE");
  const draft = { title: normalized(value.title), body: value.body.normalize("NFC").trim(),
    imagePrompt: normalized(value.imagePrompt), sources: [] as string[] };
  const article = `${draft.title}\n${draft.body}`;
  if (!draft.title || draft.title.length > 120 || draft.body.length < 50 || draft.body.length > 2600 ||
    !draft.imagePrompt || draft.imagePrompt.length > 800 || maskChatIdentifiers(article) !== article ||
    maskChatIdentifiers(draft.imagePrompt) !== draft.imagePrompt || unsupported.test(chatKey(article))) throw new Error("AI_POST_EVIDENCE");
  const articleTerms = new Set(aiSearchTokens(article));
  const supportedNumbers = new Set<string>();
  for (const item of value.evidence) {
    const source = sources.find(({ id }) => id === item?.id);
    const quote = typeof item?.quote === "string" ? normalized(item.quote) : "";
    if (!source || quote.length < 15 || quote.length > 400 || !normalized(source.text).includes(quote) ||
      new Set(aiSearchTokens(quote).filter(term => articleTerms.has(term))).size < 2) throw new Error("AI_POST_EVIDENCE");
    numbers(quote).forEach(number => supportedNumbers.add(number));
    draft.sources.push(source.title);
  }
  if (numbers(article).some(number => !supportedNumbers.has(number))) throw new Error("AI_POST_EVIDENCE");
  return { ...draft, sources: [...new Set(draft.sources)] };
}

export function nextPostSubject(subjects: string[], recent: (string | null)[]) {
  return subjects.find(subject => !recent.includes(subject)) ?? [...subjects].sort((a, b) => recent.lastIndexOf(b) - recent.lastIndexOf(a))[0];
}
