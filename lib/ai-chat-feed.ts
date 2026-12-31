import { productImages } from "./packaging";
import { catalogUrl, dupeKey, labelFor, type Product } from "./catalog";
import { chatKey, feedFor } from "./ai-chat-query";
import type { ChatConversation, ChatField } from "./ai-chat-conversation";
import type { ChatReply } from "./ai-chat-evidence";

type Bound = { value: number; strict: boolean };
type Range = { min?: Bound; max?: Bound };
const number = "(\\d+(?:[.,]\\d+)?)";
const ageUnit = "(?:ngay(?: tuoi)?|tuan(?: tuoi)?|thang(?: tuoi)?)";
const qualifier = "(?:den|toi|[-–—])";

function labelRange(text: string, unit: string, leading: string, convert: (amount: string, unitText: string) => number | undefined) {
  const range: Range = {};
  const put = (side: keyof Range, amount: string, unitText: string, strict = false) => {
    const value = convert(amount, unitText);
    if (value === undefined) return;
    const previous = range[side];
    if (!previous || (side === "min" ? value > previous.value : value < previous.value) || (value === previous.value && strict)) {
      range[side] = { value, strict };
    }
  };
  // A shared trailing unit applies to both ends only within the same measurement.
  const between = new RegExp(`(?<![a-z0-9.,/])(?:${leading})?${number}\\s*(${unit})?\\s*${qualifier}\\s*(?:${leading})?${number}\\s*(${unit})(?![a-z0-9])`, "g");
  for (const [, lower, lowerUnit, upper, upperUnit] of text.matchAll(between)) {
    put("min", lower, lowerUnit ?? upperUnit);
    put("max", upper, upperUnit);
  }
  const single = new RegExp(`\\b(tu|tren|duoi|den(?: khi dat)?|toi|it nhat|toi da)\\s+(?:${leading})?${number}\\s*(${unit})(?![a-z0-9])`, "g");
  for (const [, qualifier, amount, unitText] of text.matchAll(single)) {
    put(/^(tu|tren|it nhat)$/.test(qualifier) ? "min" : "max", amount, unitText, qualifier === "tren" || qualifier === "duoi");
  }
  return range.min || range.max ? range : undefined;
}

const numeric = (text: string) => Number(text.replace(",", "."));
const quantityText = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
export const productLink = (item: Product, reason?:string) => ({ product:{code:item.code,...(typeof reason==='string'?{reason}:{}),stage:/\d/.test(item.name) ? item.name : item.stage || item.name,image:productImages(item)[0]}, title: `Xem mã ${item.code}`, href: `/san-pham/${item.slug}` });

function quantitiesOnLabel(item: Product) {
  const label = dupeKey([item.name, item.stage, item.summary, item.details?.split(/\r?\n\s*\r?\n/)[0]].filter(Boolean).join("\n"));
  const eligibility = label.split(/\n|[;!]|\.\s+/).filter(part => !/\b(?:quy cach|bao gom|khoi luong tinh|bao bi|dong bao|protein|nang luong|chi tieu)\b/.test(part)).join("\n");
  return {
    day: labelRange(eligibility, ageUnit, "ngay\\s+", (value, unit) => unit.startsWith("thang") ? undefined :
      numeric(value) * (unit.startsWith("tuan") ? 7 : 1)),
    month: labelRange(eligibility, ageUnit, "thang\\s+", (value, unit) => unit.startsWith("thang") ? numeric(value) : undefined),
    weight: labelRange(eligibility, "kg|gam|g", "khoi luong\\s+", (value, unit) => unit === "kg" ? numeric(value) : numeric(value) / 1000),
  };
}

function within(range: Range, value: number) {
  return (!range.min || (range.min.strict ? value > range.min.value : value >= range.min.value)) &&
    (!range.max || (range.max.strict ? value < range.max.value : value <= range.max.value));
}

function catalogueLink(species: NonNullable<ChatConversation["species"]>) {
  return { title: `Xem toàn bộ thức ăn cho ${species.label}`, href: catalogUrl({ danhmuc: "thuc-an", vatnuoi: species.key ?? "", q: species.key ? "" : species.label }) };
}

export function askChatField(field: ChatField, state: ChatConversation) {
  const animal = state.species ? `Đàn ${state.species.label}` : "Vật nuôi";
  const subject = `${animal} của bạn`;
  switch (field) {
    case "animal": return "Bạn đang nuôi con gì để mình tra thức ăn phù hợp?";
    case "age": return `${subject} bao nhiêu ngày tuổi?`;
    case "weight": return `${subject} hiện nặng khoảng bao nhiêu kg mỗi con?`;
    case "stage": return `${subject} đang ở giai đoạn nuôi nào?`;
    case "weaning": return "Đàn heo của bạn còn tập ăn hay đã cai sữa rồi?";
    case "code": return "Bạn muốn hỏi mã nào trong danh sách, hoặc có thể gửi mã trên bao cho mình?";
  }
}

// Only offer stages from the current public catalogue. Never turn a range into a guessed weight.
export function stageChoices(state:ChatConversation,products:Product[]){
  if(!state.species || state.pending!=="stage")return;
  return [...new Set(feedFor(state.species,products).map(p=>p.stage).filter((v):v is string=>!!v && !/\d/.test(v)))].slice(0,4);
}

export function feedAnswer(state: ChatConversation, products: Product[], browse: boolean, excluded?: string[]): ChatReply | null {
  if (!state.species) {
    state.pending = "animal";
    return { answer: askChatField("animal", state), sources: [], needsContact: false };
  }
  const { species, age, weight, stage } = state;
  const allFeeds = feedFor(species, products);
  const feeds = allFeeds.filter(item => !excluded?.includes(item.code));
  const catalog = catalogueLink(species);
  const canAsk = (field: ChatField) => !state.skipped?.includes(field);
  if (!allFeeds.length) return null;
  if (!feeds.length) {
    state.offered = excluded?.filter(code => allFeeds.some(item => item.code === code));
    return { answer: "Đó là các mã mình tìm được trong danh mục hiện tại. Bạn có thể mở danh mục để xem lại từng mã.",
      sources: [catalog], needsContact: false };
  }

  const representatives = new Map<string, Product>();
  for (const product of feeds) {
    const key = chatKey(product.stage || product.name);
    if (!representatives.has(key)) representatives.set(key, product);
  }
  const byStage = [...representatives.values()];
  if (browse || (!age && weight === undefined && !stage)) {
    const items = byStage.slice(0, 3);
    state.offered = items.map(item => item.code);
    const fields: ChatField[] = ["age", "weight", species.key === "heo" ? "weaning" : "stage"];
    const field = browse ? undefined : fields.find(canAsk);
    state.pending = field;
    const lines = items.map(item => `• ${item.code} – ${item.stage || item.name}.`);
    const intro = excluded?.length ? `Ngoài các mã vừa xem, bạn có thể tham khảo các mã sau cho ${species.label}:` :
      `Organic Green hiện có ${feeds.length} mã thức ăn cho ${species.label}. Một số mã theo từng giai đoạn:`;
    return { answer: [intro, ...lines, ...(field ? ["", askChatField(field, state)] : [])].join("\n"),
    sources: [...items.map(item=>productLink(item)), catalog], needsContact: false };
  }

  const candidates = feeds.flatMap(item => {
    const label = quantitiesOnLabel(item);
    const itemStage = chatKey(item.stage ?? "");
    const ageRange = age && label[age.unit];
    const knownAge = Boolean(age && ageRange);
    const knownWeight = weight !== undefined && Boolean(label.weight);
    const broadStage = stage && /^(?:ga|heo|lon|ngan|vit) con$/.test(stage);
    const matchesStage = Boolean(stage && itemStage && hasStage(itemStage, stage));
    if ((age && ageRange && !within(ageRange, age.value)) || (weight !== undefined && label.weight && !within(label.weight, weight)) ||
      (stage && itemStage && !matchesStage && !(broadStage && knownAge))) return [];
    // Adult-only stages are not inferred from the age or weight of a young animal.
    const score = Number(knownAge) * 2 + Number(knownWeight) * 2 + Number(matchesStage);
    return score ? [{ item, label, score }] : [];
  }).sort((first, second) => second.score - first.score);

  if (!candidates.length) {
    const missing: ChatField[] = [];
    if (weight === undefined) missing.push("weight");
    if (!age) missing.push("age");
    if (!stage) missing.push("stage");
    const field = missing.find(canAsk);
    state.pending = field;
    state.offered = undefined;
    return { answer: `Mình chưa đối chiếu được mã phù hợp với dữ kiện của đàn ${species.label}.${field ?
      ` ${askChatField(field, state)}` : ""}`,
    sources: [catalog], needsContact: !field };
  }

  const shown = candidates.slice(0, 3);
  state.offered = shown.map(({ item }) => item.code);
  const askWeight = canAsk("weight") && weight === undefined && shown.some(({ label }) => label.weight);
  const askAge = canAsk("age") && !age && shown.some(({ label }) => label.day || label.month);
  const askWeaning = canAsk("weaning") && species.key === "heo" && !stage &&
    (weight !== undefined || !canAsk("weight")) && shown.some(({ item }) => /\bcai sua\b/.test(chatKey(item.stage ?? "")));
  const field = askWeight ? "weight" : askAge ? "age" : askWeaning ? "weaning" : undefined;
  state.pending = field;
  const animal = `đàn ${species.label}${age ? ` ${quantityText.format(age.value)} ${age.unit === "day" ? "ngày" : "tháng"} tuổi` : ""}`;
  const facts = weight === undefined ? animal : `${animal}, nặng khoảng ${quantityText.format(weight)} kg`;
  const lines = shown.map(({ item }) => `• ${labelFor(item)}.`);
  return { answer: [`Với ${facts}, bạn có thể đối chiếu các mã sau theo điều kiện ghi trên nhãn:`, ...lines,
    ...(weight === undefined && shown.some(({ label }) => label.weight) ?
      ["", "Cần đối chiếu thêm giới hạn cân nặng trên nhãn để chọn mã."] : []),
    ...(field ? ["", askChatField(field, state)] : [])].join("\n"),
  sources: [...shown.map(({ item,label }) => {
    const criteria = [age && label[age.unit] && "tuổi",weight!==undefined && label.weight && "cân nặng",
      stage&&hasStage(chatKey(item.stage??""),stage)&&"giai đoạn"].filter(Boolean).join(", ");
    return productLink(item,criteria ? "Khớp "+criteria+" trên nhãn." : undefined);
  }), catalog], needsContact: false };
}

function hasStage(label: string, requested: string) {
  return ` ${label} `.includes(` ${requested} `) || ` ${requested} `.includes(` ${label} `);
}
