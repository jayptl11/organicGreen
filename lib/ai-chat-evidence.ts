import type { ChatSource } from "./ai-config";
import { aiSearchTokens, chatIntent, chatKey, hasPhrase, namedSpecies, type chatQuestion } from "./ai-chat-query";

export type ChatResource = ChatSource & {
  number: number;
  kind: "catalogue" | "product" | "document" | "company" | "contact" | "website";
  excerpt: string;
  code?: string;
  animal?: string | null;
};

export type ChatReply = { answer: string; sources: ChatSource[]; needsContact: boolean };
type Question = ReturnType<typeof chatQuestion>;
type Citation = { id: number; quote: string };
type ModelReply = { status: "answered"; answer: string; evidence: Citation[] } |
  { status: "clarify"; field: "animal" | "stage" | "code" | "question" } | { status: "contact" };
type Evidence = { quote: string; source: ChatResource };

export const chatReplySchema = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["answered", "clarify", "contact"] },
    answer: { type: "string" },
    field: { type: "string", enum: ["animal", "stage", "code", "question"] },
    evidence: { type: "array", items: { type: "object", properties: { id: { type: "integer" }, quote: { type: "string" } }, required: ["id", "quote"], additionalProperties: false } },
  },
  required: ["status", "answer", "field", "evidence"], additionalProperties: false,
};

export function parseModelReply(output: string): ModelReply | null {
  let value: unknown;
  try { value = JSON.parse(output.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "")); }
  catch { return null; }
  if (!value || typeof value !== "object" || !("status" in value)) return null;
  if (value.status === "contact") return { status: "contact" };
  if (value.status === "clarify" && "field" in value &&
    (value.field === "animal" || value.field === "stage" || value.field === "code" || value.field === "question")) {
    return { status: "clarify", field: value.field };
  }
  if (value.status !== "answered" || !("answer" in value) || typeof value.answer !== "string" || !value.answer.trim() ||
    value.answer.length > 1800 || !("evidence" in value) || !Array.isArray(value.evidence) || value.evidence.length < 1 ||
    value.evidence.length > 3 || !value.evidence.every((item) => item && Number.isSafeInteger(item.id) &&
      typeof item.quote === "string" && item.quote.trim().length >= 5 && item.quote.length <= 420)) return null;
  return { status: "answered", answer: value.answer.trim(), evidence: value.evidence };
}

const oneLine = (text: string) => text.normalize("NFC").replace(/\s+/gu, " ").trim();
const quantity = /(?<![\p{L}\p{N}])\d+(?:[.,]\d+)*(?:\s*(?:ngày\s+tuổi|ngày|tuần|tháng|tuổi|vnd|vnđ|đồng|đ|kg|mg|gam|g|lít|ml|l|bao|con|lần|tấn|k|%)(?![\p{L}\p{N}]))?(?![\p{L}\p{N}])/giu;
const datePattern = /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})\b/g;
const pricePattern = /(?<![\p{L}\p{N}])\d+(?:[.,]\d{3})*\s*(?:đồng|vnđ|vnd|đ|k)(?!\p{L})/giu;
const priceWords = /\b(gia ban|don gia|bang gia|gia ap dung|gia hien tai)\b/;
const doseWords = /\b(cho (an|uong) (?:\d+|truc tiep|tu do|theo)|dung truc tiep|khong pha|tron (?:deu|voi|\d+)|moi ngay \d+|lieu (?:dung|luong) \d+)\b/;

function numericalFacts(text: string) {
  const dates = text.match(datePattern) ?? [];
  const facts = (text.replace(datePattern, " ").match(quantity) ?? []).map((entry) => {
    const value = entry.toLocaleLowerCase("vi").replace(/\s+/g, "");
    const currency = value.replace(/^(\d{1,3}(?:[.,]\d{3})+)(đồng|vnđ|vnd|đ)$/, (_, digits: string) => `${digits.replace(/[.,]/g, "")}đồng`)
      .replace(/(vnđ|vnd|đ)$/u, "đồng");
    // Normalize single decimal comma (e.g. 18,5% -> 18.5%) without flattening 3-digit thousand groups.
    return currency.replace(/^(\d+),(\d{1,2})([^\d.,]*)$/, "$1.$2$3");
  });
  return [...dates, ...facts];
}

function datesIn(text: string) {
  return (text.match(datePattern) ?? []).map((entry) => {
    if (entry.includes("-")) return entry;
    const [day, month, year] = entry.split("/");
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }).filter((date) => !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date));
}

function passageMatchesQuestion(question: Question, excerpt: string, quote: string) {
  const topicTerms = (value: string) => aiSearchTokens(value).filter(term => !["ma", "the", "vay", "roi", "con", "neu", "do", "kia", "ai"].includes(term));
  const queryTerms = new Set(topicTerms(question.key));
  const priorTerms = question.follows ? new Set(topicTerms(question.context).filter(term => !queryTerms.has(term))) : new Set<string>();
  const matchesTopic = (passage: string) => {
    const terms = new Set(aiSearchTokens(passage));
    const direct = [...queryTerms].filter(term => terms.has(term)).length;
    return direct >= 2 || (direct === 1 && [...priorTerms].some(term => terms.has(term)));
  };
  return matchesTopic(quote) || excerpt.split(/(?<=[.!?])\s+|\n+/).some(sentence =>
    oneLine(sentence).includes(oneLine(quote)) && matchesTopic(sentence));
}

function productRelevant(resource: ChatResource, question: Question, quote: string) {
  if (resource.kind !== "product" && resource.kind !== "document") return false;
  if (question.codes.length) return question.codes.some(({ code }) => resource.code === code || hasPhrase(chatKey(quote), chatKey(code)));
  if (question.species) {
    const species = question.species;
    return (resource.kind === "product" && Boolean(species.key) && resource.animal === species.key) ||
      namedSpecies(quote).some(entry => species.key ? entry.key === species.key : entry.label === species.label);
  }
  if (resource.kind === "product" || question.documentRequest) return true;
  if (question.intent !== "product" || question.names.length) return false;

  return passageMatchesQuestion(question, resource.excerpt, quote);
}

function sourceAllowed(source: ChatResource, question: Question, quote: string) {
  if (source.href && /^\/(kien-thuc|cong-dong)(?:[/?#]|$)/.test(source.href)) return false;
  switch (question.intent) {
    case "catalogue": return source.kind === "catalogue";
    case "contact": return source.kind === "contact";
    case "company": return source.kind === "company";
    case "website": return source.kind === "website";
    case "knowledge":
      return question.codes.length || question.species ? productRelevant(source, question, quote) :
        source.kind === "website" || source.kind === "document" || source.kind === "product";
    case "product":
      if (productRelevant(source, question, quote)) return true;
      return !question.codes.length && !question.names.length && !question.species &&
        (source.kind === "website" || source.kind === "company") &&
        passageMatchesQuestion(question, source.excerpt, quote);
    default: return productRelevant(source, question, quote);
  }
}

function activePrice(quote: string, today: string) {
  const dates = datesIn(quote);
  const key = chatKey(quote);
  return priceWords.test(key) && Boolean(quote.match(pricePattern)?.length) &&
    ((dates.length === 2 && /\b(tu|hieu luc|ap dung)\b/.test(key) && /\b(den|het han)\b/.test(key) && dates[0] <= today && dates[1] >= today) ||
      (dates.length === 1 && /\bgia ap dung ngay\b/.test(key) && dates[0] === today));
}

export function hasCurrentPriceEvidence(question: Question, resources: ChatResource[], today: string) {
  return resources.some(source => [source.excerpt, ...source.excerpt.split(/\n+/)].some(quote =>
    sourceAllowed(source, question, quote) && activePrice(quote, today)));
}

function highRiskReply(evidence: Evidence[], resources: ChatResource[], question: Question, today: string) {
  if (question.codes.length !== 1) return null;
  const price = question.intent === "price";
  const qualifies = (quote: string, source: ChatResource) => sourceAllowed(source, question, quote) &&
    (price ? activePrice(quote, today) : doseWords.test(chatKey(quote)));
  const chosen = evidence.find(({ quote, source }) => qualifies(quote, source));
  if (!chosen) return null;
  const signature = (quote: string) => price ? numericalFacts((quote.match(pricePattern) ?? []).join(" ")).sort().join("|") :
    numericalFacts(quote).filter(value => /\p{L}|%/u.test(value)).sort().join("|");
  const expected = signature(chosen.quote);
  // Check independent source records for contradictory values about the same SKU.
  if (expected && resources.some((source) => source.number !== chosen.source.number &&
    source.excerpt.split(/\n+/).some((part) => qualifies(part, source) && signature(part) && signature(part) !== expected))) return null;
  return { answer: `Theo ${chosen.source.title}: ${chosen.quote}`, evidence: [chosen] };
}

export function groundedReply(reply: Extract<ModelReply, { status: "answered" }>, question: Question, resources: ChatResource[], today: string): ChatReply | null {
  const evidence: Evidence[] = [];
  for (const { id, quote } of reply.evidence) {
    const source = resources.find(item => item.number === id);
    if (!source || !oneLine(source.excerpt).includes(oneLine(quote)) || !sourceAllowed(source, question, quote)) return null;
    evidence.push({ source, quote: oneLine(quote) });
  }
  const supplied = new Set(evidence.flatMap(({ quote }) => numericalFacts(quote)));
  const answerForNumbers = oneLine(reply.answer.replace(/(?:^|\n)\s*\d+[.)]\s+/g, "\n"));
  const answerWithoutTitles = evidence.reduce((text, { source }) => {
    const title = oneLine(source.title);
    if (source.kind !== "document" || !title) return text;
    return text.replaceAll(title, " ").replace(/\b[A-Z]{2,8} \d{2,}\b/g, (label, offset: number, answer: string) => {
      // A verified reference such as QA 0726 is a label. Keep its number when it has a unit.
      const [fact] = numericalFacts(answer.slice(offset, offset + label.length + 24));
      return hasPhrase(title, label) && fact === label.split(" ")[1] ? " " : label;
    });
  }, answerForNumbers);
  if (!numericalFacts(answerWithoutTitles).every(fact => supplied.has(fact))) return null;

  const answerIntent = chatIntent(reply.answer);
  if ((answerIntent === "price" && question.intent !== "price") ||
    (answerIntent === "directions" && question.intent !== "directions") ||
    (reply.answer.match(pricePattern)?.length && question.intent !== "price") ||
    /\b(khong co|chua co|khong ban|chua ban) (san pham|thuc an|cam)\b/.test(chatKey(reply.answer))) return null;

  const strict = question.intent === "price" || question.intent === "directions";
  const checked = strict ? highRiskReply(evidence, resources, question, today) : { answer: reply.answer, evidence };
  if (!checked) return null;
  const sources = [...new Map(checked.evidence.map(({ source }) => [source.number, { title: source.title, href: source.href }])).values()];
  return { answer: checked.answer, sources, needsContact: false };
}
