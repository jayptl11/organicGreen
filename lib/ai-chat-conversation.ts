import { animals, dupeKey, type Product } from "./catalog";
import { chatKey, hasPhrase, matchedProductCodes, type chatQuestion } from "./ai-chat-query";

type Question = ReturnType<typeof chatQuestion>;
export type ChatField = "animal" | "age" | "weight" | "stage" | "weaning" | "code";
export type ChatConversation = {
  contact?: "declined" | "submitted" | "invited";
  compareWith?:string;
  misses?: number;
  herd?: number;
  interest?: string;
  area?: string;
  productSlug?: string;
  awaitingArea?: boolean;
  species?: NonNullable<Question["species"]>;
  code?: string;
  age?: { value: number; unit: "day" | "month" };
  weight?: number;
  stage?: string;
  offered?: string[];
  pending?: ChatField;
  skipped?: ChatField[];
  goal?: "browse" | "select" | "detail";
  detail?: "price" | "directions";
};

const sameSpecies = (a: ChatConversation["species"], b: ChatConversation["species"]) =>
  a?.key === b?.key && a?.label === b?.label;

const units = "ngay(?: tuoi)?|tuan(?: tuoi)?|thang(?: tuoi)?|tuoi|kg|gam|g|ky|ki|can";
const measure = new RegExp(`(?<![a-z0-9.,+\\-])([0-9]+(?:[.,][0-9]+)?)\\s*(${units})(?![a-z0-9])`, "g");
const feedQuestion = /\b(an (?:gi|cam gi|(?:loai|cam) nao)|dung gi|nen (?:an|dung|chon|mua)|(?:chon|tim) (?:cam|thuc an|san pham)|phu hop|cho an gi|thuc an nao|cam nao|san pham nao)\b/;
const newChoice = /\b(?:ma|loai|san pham) (?:nao )?khac\b|\bcon (?:ma|loai|san pham) nao\b/;
const stockCount = /\b\d+\s+con\b/;
const listQuestion = /\b(?:co|ban|xem|liet ke|danh muc|gom)\b.*\b(?:thuc an|cam|san pham|ma|loai)\b|\b(?:thuc an|cam|san pham|loai) nao (?:cho|danh cho)\b/;
const productFact = /\b(so sanh|thanh phan|ham luong|bao quan|han su dung|quy cach|khoi luong tinh|dong bao|bao nang)\b/;
const otherProductQuestion = /\b(dat hang|giao hang|con hang|khuyen mai|doi tra|danh cho|dung cho|la gi)\b/;
const pointer = /\b(?:ma|loai|san pham|cam|thuc an|bao|bich|cai) (?:nay|do|kia|vua noi|vua goi y)\b|^(?:the |con |vay )?no\b|^(?:con|the|vay) (?:gia|bao nhieu)/;
const overviewQuestion = /\b(?:danh cho|dung cho|cho (?:con|vat nuoi|giai doan) (?:gi|nao)|giai doan nao|la gi)\b/;
const unsure = /^(?:da |(?:em|minh|toi) )*(?:khong|k|chua) (?:ro|biet|nho|can|do)(?: (?:ro|chinh xac|duoc|tuoi|can nang|a|nha|nhe))*$/;
const correction = /\b(?:y (?:minh |em |toi )?la|dinh chinh|nham|thuc ra|chinh xac la)\b|\bkhong phai\b.*\bla\b/;

function measurements(input: string, pending?: ChatField): Pick<ChatConversation, "age" | "weight"> {
  const text = dupeKey(input.normalize("NFKC")).replace(/\s+/g, " ").trim();
  const found: Pick<ChatConversation, "age" | "weight"> = {};
  const corrected = correction.test(text);
  const ages: NonNullable<ChatConversation["age"]>[] = [];
  const weights: number[] = [];
  for (const match of text.matchAll(measure)) {
    const value = Number(match[1].replace(",", "."));
    if (!value || value > 10000 || /^(?:\s*(?:\/|moi)\s*(?:con|ngay|bao))/.test(text.slice(match.index + match[0].length)) ||
      /\b(?:tang|giam|sau|truoc|bao|dong bao|cho an|tron)\s*$/.test(text.slice(0, match.index))) continue;
    const unit = match[2];
    if (/^(kg|gam|g|ky|ki|can)$/.test(unit)) weights.push(/^(g|gam)$/.test(unit) ? value / 1000 : value);
    else ages.push({ value: unit.startsWith("tuan") ? value * 7 : value, unit: unit.startsWith("thang") ? "month" : "day" });
  }
  if (ages.length && (corrected || ages.every(age => age.unit === ages[0].unit && age.value === ages[0].value))) found.age = ages.at(-1);
  if (weights.length && (corrected || weights.every(weight => weight === weights[0]))) found.weight = weights.at(-1);
  const bareNumber = text.match(/^(?:(?:da|tam|khoang|chung)\s*[, ]\s*)*(\d{1,3}(?:[.,]\d{1,2})?)(?: (?:a|nhe|nha))?[.!?]*$/);
  if (bareNumber) {
    const value = Number(bareNumber[1].replace(",", "."));
    if (value && pending === "weight") found.weight = value;
    if (value && pending === "age") found.age = { value, unit: "day" };
  }
  return found;
}

function stageFrom(key: string, products: Product[]) {
  const aliases = [[/\b(chua cai sua|dang bu sua|dang bu me)\b/, "tap an"],
    [/\b(sau cai sua|da cai sua|cai sua roi)\b/, "sau cai sua"],
    [/\b(nai co chua|nai mang thai)\b/, "nai mang thai"],
    [/\b(nai nuoi con|nai cho bu)\b/, "nai nuoi con"]] as const;
  const alias = aliases.find(([pattern]) => pattern.test(key))?.[1];
  if (alias) return alias;
  return products.map(({ stage }) => chatKey(stage ?? "")).sort((a, b) => b.length - a.length)
    .find(stage => stage && !/\d/.test(stage) && hasPhrase(key, stage));
}

function ordinalOf(key: string, length: number) {
  if (/\b(?:ma|loai|san pham|bao|bich|cam|cai) (?:cuoi cung|cuoi)\b/.test(key)) return length || 1;
  const match = key.match(/\b(?:ma|loai|san pham|bao|bich|cam|thuc an|cai) (?:thu |so )?(dau tien|nhat|mot|hai|ba|[1-3])\b|^(?:con |the |vay )?thu (nhat|hai|ba|[1-3])\b/);
  const value = match?.[1] ?? match?.[2];
  return value ? ({ "dau tien": 1, nhat: 1, mot: 1, hai: 2, ba: 3 }[value] ?? Number(value)) : undefined;
}

export function resolveChatConversation(input: string, hints: Question, previous: ChatConversation | undefined, products: Product[]) {
  const saved = previous ?? { species: hints.species };
  const key = hints.key;
  const ordinal = ordinalOf(key, saved.offered?.length ?? 0);
  const refers = ordinal !== undefined || pointer.test(key);
  // "Mã đó dùng cho con gì" asks about one SKU, while "bên mình bán cám cho con gì" asks about the catalogue.
  if (hints.intent === "catalogue" && refers) hints = { ...hints, intent: "product" };
  if (!["product", "price", "directions"].includes(hints.intent) || hints.documentRequest) {
    return { state: saved, hints };
  }

  const fresh = matchedProductCodes(input, products).items;
  const species = hints.names.length === 1 ? hints.names[0] : undefined;
  const checksUse = refers && !fresh.length && overviewQuestion.test(key);
  const targetSpecies = (checksUse ? undefined : species) ?? (fresh.length === 1 && fresh[0].animal ?
    hintsForProduct(fresh[0], saved.species) : undefined);
  const changed = Boolean(targetSpecies && saved.species && !sameSpecies(targetSpecies, saved.species));
  const startOver = changed || /\b(?:dan|lua|giong) (?:khac|moi)\b/.test(key);
  const values = !checksUse && (hints.intent === "product" || /\b(nang|duoc|can nang|ngay tuoi)\b/.test(key))
    ? measurements(hints.normalized, startOver ? undefined : saved.pending) : {};
  const rememberedSpecies = targetSpecies ?? (startOver ? undefined : saved.species);
  if (/^(?:moi no|vua no)(?: a)?$/.test(key) && (rememberedSpecies?.key === "ga" || rememberedSpecies?.key === "ngan-vit")) {
    values.age ??= { value: 1, unit: "day" };
  }
  const weaningReply = saved.pending === "weaning" && !startOver && /^(?:da )?(?:chua(?: cai)?|roi|cai roi)(?: a| nha| nhe)?$/.test(key);
  const stage = weaningReply ? (/\bchua\b/.test(key) ? "tap an" : "sau cai sua") : checksUse ? undefined : stageFrom(key, products);
  const skippedField = !startOver && saved.pending !== "code" && saved.pending !== "animal" && unsure.test(key) ? saved.pending : undefined;
  const hasNewFacts = Boolean(values.age || values.weight || stage);
  const asksProductFact = productFact.test(key) || otherProductQuestion.test(key);
  const continuesDetail = saved.detail && hints.intent === "product" && !hasNewFacts && !asksProductFact &&
    (((refers || fresh.length > 0) && /^(?:con|the|vay)\b/.test(key)) ||
    (saved.pending === "code" && (refers || fresh.length === 1)) || /^(?:the |vay )?bao nhieu(?: a| vay)?$/.test(key));
  const intent = continuesDetail ? saved.detail! : hints.intent;
  const shortSpeciesSwitch = changed && Boolean(saved.goal) && key.split(" ").length <= 5 && !asksProductFact && !refers;
  const isList = intent === "product" && !fresh.length && !refers && !hasNewFacts &&
    !/\b(?:nen|phu hop|chon|so sanh)\b/.test(key) && (listQuestion.test(key) || (shortSpeciesSwitch && saved.goal === "browse"));
  const wishesToChoose = !isList && !refers && !fresh.length && !asksProductFact && feedQuestion.test(key);
  const wantsAlternatives = newChoice.test(key);
  const terse = wantsAlternatives || wishesToChoose || shortSpeciesSwitch || Boolean(skippedField) ||
    stockCount.test(key) || /^\d+(?:[.,]\d+)?\s*(?:kg|ngay|tuan|thang)?(?: tuoi)?(?: a)?$/.test(key);
  // Carry the subject for care, selection or references while leaving other support topics alone.
  const continuation = refers || hasNewFacts || terse || Boolean(saved.pending && hints.follows) || intent !== "product" ||
    productFact.test(key) || /\b(dung tron|cho an)\b/.test(key);
  const activeSpecies = hints.names.length > 1 ? undefined : targetSpecies ?? (continuation || isList ? saved.species : undefined);
  if (!activeSpecies && !fresh.length && !refers && !hasNewFacts && !terse && hints.intent === "product") return { state: saved, hints };

  const state: ChatConversation = startOver ? { species: activeSpecies } : { ...saved, species: activeSpecies ?? saved.species };
  if (hints.names.length > 1 && !fresh.length && !checksUse) return { state: { pending: "animal" } as ChatConversation, hints };
  const id = ordinal ? state.offered?.[ordinal - 1] : state.code ?? (state.offered?.length === 1 ? state.offered[0] : undefined);
  const resolvingReference = refers || (continuation && !isList && !hasNewFacts && !wantsAlternatives &&
    !wishesToChoose && !shortSpeciesSwitch && !skippedField);
  const known = resolvingReference ? products.find(item => item.code === id) : undefined;
  const codes = fresh.length ? fresh : known ? [known] : [];
  if (isList || hasNewFacts || wantsAlternatives || wishesToChoose) { state.code = undefined; state.offered = undefined; }
  if (codes.length === 1) state.code = codes[0].code;
  if (values.age) state.age = values.age;
  if (values.weight !== undefined) state.weight = values.weight;
  if (stage) state.stage = stage;
  if (skippedField && !state.skipped?.includes(skippedField)) state.skipped = [...state.skipped ?? [], skippedField];
  if (state.skipped && hasNewFacts) {
    state.skipped = state.skipped.filter(field => field === "age" ? !values.age :
      field === "weight" ? values.weight === undefined : !stage);
  }
  if (targetSpecies || hasNewFacts || codes.length) state.pending = undefined;

  const select = intent === "product" && !isList && !refers && !codes.length && !asksProductFact &&
    (hasNewFacts || terse || hints.directFeed.length > 0 || Boolean(activeSpecies && hints.clarifyAnimal));
  const goal = isList ? "browse" : select ? "select" : codes.length || refers ? "detail" : state.goal;
  state.goal = goal;
  state.detail = intent === "price" || intent === "directions" ? intent : undefined;
  const context = [hints.normalized, activeSpecies?.label, ...codes.map(item => item.code),
    state.stage, state.age && `${state.age.value} ${state.age.unit === "day" ? "ngày tuổi" : "tháng tuổi"}`,
    state.weight !== undefined && `${state.weight} kg`].filter(Boolean).join("\n");
  const missingReference = resolvingReference && Boolean(id) && !known && !fresh.length;
  if (missingReference) state.code = undefined;
  const overviewCode = intent === "product" && refers && Boolean(known) &&
    (!asksProductFact || overviewQuestion.test(key)) && (overviewQuestion.test(key) ||
      /^(?:(?:con|the|vay) )?(?:(?:ma|loai|san pham|cam|thuc an|bao|bich|cai) )?(?:thu |so )?(?:dau tien|nhat|mot|hai|ba|[1-3]|cuoi(?: cung)?|do|nay|kia|vua goi y|vua noi)(?: thi sao| the nao| a| nha| nhe)?$/.test(key));
  return { state, hints: { ...hints, intent, species: activeSpecies, codes, context }, isList, select,
    needsReference: !codes.length && (refers || missingReference), missingReference, overviewCode,
    excluded: wantsAlternatives && !startOver ? (saved.code ? [saved.code] : saved.offered) : undefined };
}

function hintsForProduct(product: Product, previous: ChatConversation["species"]): NonNullable<ChatConversation["species"]> {
  if (previous && previous.key === product.animal) return previous;
  return { key: product.animal ?? undefined, label: product.animal ? animals[product.animal].toLocaleLowerCase("vi") : "vật nuôi" };
}
