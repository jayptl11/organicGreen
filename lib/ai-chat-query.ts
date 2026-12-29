import { animals, catalogUrl, dupeKey, type Animal, type Product } from "./catalog";
import type { ChatSource } from "./ai-config";
import { chatTypingNormalizer } from "./ai-chat-typing";

export const chatWords = (text: string) => text.normalize("NFKC").toLocaleLowerCase("vi").replace(/[^\p{L}\p{N}+]+/gu, " ").trim();
export const chatKey = (text: string) => dupeKey(chatWords(text)).replace(/\bj\b/g, "gi");
export const hasPhrase = (text: string, phrase: string) => Boolean(phrase) && ` ${text} `.includes(` ${phrase} `);

const stopWords = new Set(["cua", "cho", "toi", "ban", "minh", "ve", "voi", "the", "nao", "duoc", "gi", "va", "la", "co", "mot", "bao", "nhieu",
  "nay", "hien", "tai", "can", "nen", "dung", "loai", "con", "san", "pham", "thuc", "an", "muon", "giup", "nha", "noi"]);
const accentedStopWords = new Set(["của", "cho", "tôi", "bạn", "mình", "về", "với", "thế", "nào", "được", "gì", "và", "là", "có", "một",
  "nhiêu", "này", "hiện", "tại", "cần", "nên", "dùng", "loại", "sản", "phẩm", "thức", "muốn", "giúp", "nhé", "nha", "nơi"]);
// Domain homographs that should not be dropped when stripped of accents (e.g. bảo quản, giá bán, cân nặng, heo con, tập ăn, nhà máy, dược).
const keepWhenUnaccented = new Set(["bao", "ban", "can", "con", "an", "duoc", "nha", "tai", "dung", "cho", "co", "mot"]);
const animalContextBeforeCon = new Set(["heo", "lon", "ga", "vit", "ngan", "nuoi", "bo", "trau"]);
const feedContextBeforeAn = new Set(["tap", "cho", "thuc", "bo"]);

export function aiSearchTokens(text: string) {
  const rawWords = chatWords(text).split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  for (let i = 0; i < rawWords.length; i++) {
    const raw = rawWords[i];
    const key = chatKey(raw).replace(/[^a-z0-9]+/g, "");
    if (key.length <= 1) continue;
    const prevKey = i > 0 ? chatKey(rawWords[i - 1]).replace(/[^a-z0-9]+/g, "") : "";
    const nextKey = i + 1 < rawWords.length ? chatKey(rawWords[i + 1]).replace(/[^a-z0-9]+/g, "") : "";
    if (key === "bao" && nextKey === "nhieu") continue;
    if (key === "con" && !animalContextBeforeCon.has(prevKey)) continue;
    if (key === "an" && !feedContextBeforeAn.has(prevKey)) continue;
    const hasDiacritics = raw !== key;
    if (hasDiacritics) {
      if (accentedStopWords.has(raw)) continue;
    } else if (stopWords.has(key) && !keepWhenUnaccented.has(key)) {
      continue;
    }
    tokens.push(key);
  }
  return tokens;
}

const speciesNames = {
  heo: ["heo", "lợn"], ga: ["gà"], "ngan-vit": ["ngan", "vịt"], "trau-bo": ["trâu", "bò"],
} satisfies Partial<Record<Animal, string[]>>;
const birds = ["bồ câu", "cút", "vẹt", "chim yến", "chim cảnh", "chim"];
const otherSpecies = [...birds, "chó", "mèo", "thỏ", "dê", "cừu", "cá", "tôm", "dúi", "ếch", "ngựa"];
const literalAnimals = Object.values(speciesNames).flat();
const knownAnimalNames = new Set([...literalAnimals, ...otherSpecies]);
const singleWordAnimals = [...knownAnimalNames].filter(name => !name.includes(" "));
export const normalizeChatGreeting = chatTypingNormalizer([], [], stopWords);
const exactOnly = new Set(["cho", "ca", "de", "meo", "tom", "cuu", "tho"]);
const spelling = new Map([["gaf", "gà"], ["vitj", "vịt"], ["lonj", "lợn"], ["traau", "trâu"]]);
const limits = /^(con|bao|lit|kg|g|gam|tan|ngay|tuan|thang|nam|tuoi|lan|phan|dong|vnd|k)$/;
const numberWithUnit = /^\d+(?:[.,]\d+)?\s*(?:ngày|tuần|tháng|kg|g|gam|tuổi)(?:\s+tuổi)?$/iu;
const codeIntent = /\b(ma|danh cho|dung cho|giai doan nao|la gi|cho con gi|cho vat nuoi nao)\b/;
const choiceIntent = /\b(nen|an gi|thuc an|cam|san pham|phu hop|giai doan|nuoi|cho an)\b/;
const youngStages: Partial<Record<Animal, string[]>> = {
  heo: ["tap an", "heo con", "lon con"], ga: ["ga con", "ga um"],
  "ngan-vit": ["ngan vit con", "vit ngan con", "vit con", "ngan con"],
};

type Species = { key?: Animal; label: string };
export type ChatIntent = "catalogue" | "product" | "price" | "directions" | "contact" | "company" | "website" | "knowledge";

function subjectOf(key: string) {
  return key.replace(/^(?:(?:nha )?(?:toi|minh|em|anh|chi) )?(?:dang )?nuoi /, "")
    .replace(/^(da |con )+/, "").replace(/ (a|nhe|nha)$/, "");
}

function missingMarks(word: string, name: string) {
  const typed = word.normalize("NFD");
  let position = 0;
  for (const character of name.normalize("NFD")) {
    if (character === typed[position]) position++;
    else if (!/\p{M}/u.test(character)) return false;
  }
  return position === typed.length;
}

function normalizeAnimalWords(raw: string) {
  const words = chatWords(raw).split(" ").map(word => {
    const shortened = word.replace(/(\p{L})\1+$/u, "$1");
    return knownAnimalNames.has(shortened) ? shortened : word;
  });
  return words.map((word, i) => {
    if (word === "bo" && ["sung", "cau", "qua"].includes(words[i + 1])) return word;
    if (word === "ngan" && ["ngua", "chan", "hang"].includes(words[i + 1])) return "ngăn";
    if (word === "lon" && literalAnimals.some((name) => chatKey(name) === chatKey(words[i - 1] ?? ""))) return word;
    if (/[^a-z]/.test(word)) {
      if (knownAnimalNames.has(word) || !/^\p{L}+$/u.test(word)) return word;
      const before = dupeKey(words[i - 1] ?? "");
      const after = dupeKey(words[i + 1] ?? "");
      const animalSlot = /^(cho|nuoi|con|dan|giong)$/.test(before) ||
        (i === 0 && /^(|a|nhe|nha|con|nai|thit|an|nang|duoc)$/.test(after));
      if (!animalSlot) return word;
      const candidates = singleWordAnimals.filter(name => dupeKey(name) === dupeKey(word) && missingMarks(word, name));
      return candidates.length === 1 ? candidates[0] : word;
    }
    if (exactOnly.has(word)) return word;
    const corrected = spelling.get(word);
    if (corrected) return corrected;
    const shortened = word.replace(/([a-z])\1+$/, "$1");
    const candidates = literalAnimals.filter((name) => chatKey(name) === word || chatKey(name) === shortened);
    return candidates.length === 1 ? candidates[0] : word;
  }).join(" ");
}

export function namedSpecies(text: string): Species[] {
  const words = normalizeAnimalWords(text);
  const key = chatKey(words);
  const other = otherSpecies.find((name) => hasPhrase(words, name) || (birds.includes(name) && hasPhrase(key, `chim ${chatKey(name)}`)) ||
    (name.includes(" ") && hasPhrase(key, chatKey(name))) ||
    subjectOf(key) === chatKey(name));
  // Keep the whole species name together, especially "bồ câu" and "chim cút".
  const livestockWords = words.replace(/\bbo cau\b/g, "bồ câu");
  const livestock: Species[] = Object.entries(speciesNames).flatMap(([key, names]) => {
    const stated = names.filter(name => hasPhrase(livestockWords, name));
    if (!stated.length) return [];
    if (key === "ngan-vit" || key === "trau-bo") return stated.map(label => ({ key: key as Animal, label }));
    return [{ key: key as Animal, label: animals[key as Animal].toLocaleLowerCase("vi") }];
  });
  return other ? [...livestock, { label: other }] : livestock;
}

export function chatIntent(text: string): ChatIntent {
  const raw = chatWords(text);
  const key = chatKey(text);
  const catalogueQuestion = /\b(?:(?:hien |dang |hien tai )?co (?:nhung )?(?:con|vat nuoi|loai vat nuoi) gi|(?:ban|co|thuc an|cam|san pham) (?:.* )?cho (?:con|vat nuoi|nhung loai) (?:gi|nao)|(?:xem|tat ca|cac loai|tong quan) danh muc)\b/;
  if (!/\d/.test(key) && (catalogueQuestion.test(key) || /^(?:ben minh )?(?:hien (?:tai )?)?(?:co|ban) (?:(?:san pham|loai cam|loai thuc an|cam|thuc an) )?(?:gi|nao)(?: (?:a|nhe|nha|vay|ha|nhi))?$/.test(key))) return "catalogue";
  const priceCandidate = raw
    .replace(/(?:^| )(?:phụ|phu|đánh|danh|chuyên|chuyen|tham|tác|tac|quốc|quoc|khán|khan|độc|doc|diễn|dien|học|hoc) (?:giá|gia|giả)(?= |$)/g, " ")
    .replace(/(?:^| )(?:giá|gia) (?:cầm|cam|súc|suc|đình|dinh|công|cong|trị|tri|tăng|tang|thể|the|hạn|han|nhập|nhap|vị|vi|tộc|toc|sư|su|thị trường|thi truong|lợn hơi|lon hoi|heo hơi|heo hoi)(?= |$)/g, " ");
  if (/\b(bao nhieu tien|gia ban|don gia|gia hien tai|bao gia)\b/.test(key) ||
    /(?:^| )(?:giá|gia)(?: |$)/.test(priceCandidate)) return "price";
  if (hasPhrase(raw, "liều") || /\b(lieu (dung|luong|bao nhieu)|cach dung|cach su dung|cach tron|tron (the nao|voi gi|bao nhieu)|cho an (may lan|bao nhieu)|moi ngay (may lan|bao nhieu))\b/.test(key)) return "directions";
  if (/\b(cai (app|ung dung|organic green)|cai dat|tai (app|ung dung|organic green)|man hinh chinh|android|iphone|ipad|ios|safari)\b/.test(key) || key === "tai ve") return "website";
  if (/\b(lien he|so dien thoai|xin dien thoai|so lien he|so tu van|so nao (de )?goi|goi dien|hotline|zalo|messenger|dia chi|e ?mail|ma so thue|mua o dau|gui yeu cau tu van|form tu van)\b/.test(key) || key === "dien thoai") return "contact";
  if (/\b(gioi thieu|thanh lap|lich su|su menh|tam nhin|slogan|khau hieu|thanh vien|chuoi lien ket|cong ty la ai|ai sang lap|nha may nam thanh)\b/.test(key)) return "company";
  if (/\b(benh|trieu chung|gia thi truong|thi truong|ngan ngua|bao cao|bai viet|tai lieu|nhat ky|cong dong|bao mat|luu tru)\b/.test(key)) return "knowledge";
  const locationQuestion = /\bo dau\b/.test(key) &&
    !/\b(bao quan|cat|de|xem|ghi|in|tren bao|han su dung|ngay san xuat|so lo|thanh phan|thong tin)\b/.test(key);
  return locationQuestion ? "contact" : "product";
}

export function matchedProductCodes(text: string, products: Product[]) {
  const key = chatKey(text);
  const raw = text.trim().normalize("NFKC");
  const words = key.split(" ");
  const isQuantity = (word: string, index: number) => /^\d+$/.test(word) && (limits.test(words[index + 1] ?? "") || raw.includes(`${word}%`));
  const exact = products.filter(({ code }) => {
    const productCode = chatKey(code);
    return hasPhrase(key, productCode) && (!/^\d+$/.test(productCode) || words.some((word, index) => word === productCode && !isQuantity(word, index)));
  });
  if (exact.length) return { exact: true, items: exact };
  const candidates = words.filter((word, i) => /\d/.test(word) && word.length >= 3 && !isQuantity(word, i) &&
    (words.length === 1 || words[i - 1] === "ma" || (i === 0 && codeIntent.test(key))) && !/[.,]%?$/.test(raw.split(/\s+/)[i] ?? ""));
  const items = products.filter(({ code }) => candidates.some((part) => chatKey(code).replaceAll(" ", "").startsWith(part) && !chatKey(code).startsWith(part + "+")));
  return { exact: false, items };
}

export function publicFeed(products: Product[]) {
  return products.filter((item) => item.category === "thuc-an" && item.status === "published" && !item.deleted_at);
}

export function overview(products: Product[]) {
  const groups = new Map<Animal, number>();
  for (const item of publicFeed(products)) {
    const key = item.animal ?? "khac";
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
  const sources: ChatSource[] = [...groups].map(([key, count]) => ({ title: `${animals[key]} · ${count} mã`,
    href: catalogUrl({ danhmuc: "thuc-an", vatnuoi: key === "khac" ? "" : key }) }));
  const answer = sources.length ? `Organic Green hiện có thức ăn cho các nhóm sau:\n${sources.map(({ title }) => `• ${title}`).join("\n")}\nBạn đang nuôi con nào?` :
    "Danh mục công khai hiện chưa có sản phẩm thức ăn. Bạn có thể liên hệ Organic Green để hỏi thêm.";
  return { answer, sources, needsContact: !sources.length };
}

export function feedFor(species: Species, products: Product[]) {
  return publicFeed(products).filter((item) => {
    if (species.key) return item.animal === species.key;
    const fields = chatWords([item.name, item.group_name, item.summary].join(" "));
    return (species.label === "chim" ? birds : [species.label]).some(label => hasPhrase(fields, label));
  });
}

function stageKey(text: string) {
  return chatKey(normalizeAnimalWords(text)).replace(/\bconn\b/g, "con");
}

function stageMatches(text: string, items: Product[], species?: Species) {
  const key = stageKey(text);
  const exact = items.filter(item => hasPhrase(key, chatKey(item.stage ?? "")));
  if (exact.length) return exact;
  const young = species?.key ? youngStages[species.key] ?? [] : [];
  return /\b(heo|lon|ga|ngan|vit) con\b|\bmoi no\b/.test(key) ? items.filter(item => young.includes(chatKey(item.stage ?? ""))) : [];
}

function recentTopic(previous: string[], products: Product[]) {
  let phrases: string[] = [];
  for (const text of previous.slice(-5).reverse()) {
    const species = namedSpecies(text);
    const codes = matchedProductCodes(text, products).items;
    phrases = [text, ...phrases];
    if (species.length || codes.length) return { species: species.length === 1 ? species[0] : undefined, codes, phrases };
  }
  return { species: undefined, codes: [], phrases: [] };
}

export function chatQuestion(input: string, previous: string[], products: Product[]) {
  const normalizeTyping = chatTypingNormalizer(products, [...knownAnimalNames], stopWords);
  const question = normalizeTyping(input);
  const key = chatKey(question);
  const intent = chatIntent(question);
  const names = namedSpecies(question);
  const codeMatch = matchedProductCodes(input, products);
  const prior = recentTopic(previous.map(normalizeTyping), products);
  const age = numberWithUnit.test(question.trim()) || /^\d+\s*(ngay|tuan|thang|kg|gam|tuoi)( tuoi)?$/.test(key);
  const follows = !names.length && !codeMatch.items.length && (age || /^(moi no|con |the |vay |no |loai nay|san pham nay|gia |bao nhieu|cho an|cach dung|lieu|bao quan|thanh phan|ham luong|do am|quy cach|giai doan|nen dung|nen chon|an gi|dung loai)/.test(key) ||
    Boolean(prior.species && stageMatches(question, feedFor(prior.species, products), prior.species).length));
  const species = names.length === 1 ? names[0] : follows ? prior.species : undefined;
  const codes = codeMatch.items.length ? codeMatch.items : follows ? prior.codes : [];
  const feeds = species ? feedFor(species, products) : [];
  const stageFeed = stageMatches(question, feeds, species);
  const contextualStages = stageFeed.length || !follows ? stageFeed : prior.phrases.slice().reverse()
    .map(text => stageMatches(text, feeds, species)).find(items => items.length) ?? [];
  const simpleCode = codeMatch.items.length > 0 && (codeIntent.test(key) || codeMatch.items.some(item => key === chatKey(item.code)) || key.split(" ").length === 1);
  const requestsFact = /\b(thanh phan|ham luong|so sanh|bao quan|hay hon|phan phoi|khuyen mai|bao nhieu)\b/.test(key) || /\b\d+\s*(?:ngay|tuan|thang|kg|gam|tuoi)\b/.test(key);
  const stageReply = stageFeed.some(item => chatKey(item.stage ?? "") === key) || /^(?:moi no|ga con|lon con|heo con|vit con|ngan con)$/.test(stageKey(question));
  const subject = subjectOf(stageKey(question));
  const bareSpecies = names.length === 1 && (literalAnimals.some(name => chatKey(name) === subject) || subject === chatKey(names[0].label));
  const requestedFeed = names.length === 1 && (bareSpecies || choiceIntent.test(key));
  const asksToChoose = /\b(an gi|nen an|nen dung|nen chon|cam nao|thuc an nao|san pham nao)\b/.test(key);
  const documentRequest = /\b(tai lieu|huong dan noi bo|file)\b/.test(key);
  return { intent, key, normalized: question, species, names, codes, feeds, stageFeed: contextualStages, documentRequest, follows,
    context: (follows ? [question, ...prior.phrases] : [question]).map(normalizeAnimalWords).join("\n"),
    directCodes: intent === "product" && !requestsFact && simpleCode ? codeMatch.items : [],
    directFeed: intent === "product" && !codes.length && (stageReply || (!requestsFact && choiceIntent.test(key))) ? stageFeed : [],
    missingAnimal: intent === "product" && requestedFeed && !codes.length && !feeds.length ? species?.label : undefined,
    clarifyAnimal: intent === "product" && species && feeds.length > 0 && !codes.length && !stageFeed.length &&
      !requestsFact && (bareSpecies || asksToChoose || (!age && /\b\d+\s+con\b/.test(key))),
  };
}
