import { animals, catalogUrl, dupeKey, type Animal, type Product } from "./catalog";
import { listProducts } from "./data";
import { legacyArticlePath, legacyArticles } from "./legacy-articles";
import { readSection } from "./site-content-data";
import type { ChatSource } from "./ai-config";
import { aiSearchTokens as tokens, findAIDocumentExcerpts } from "./ai-documents";

const stripMarkup = (text: string) => text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const normalize = (text: string) => dupeKey(text).replace(/[^a-z0-9+]+/g, " ").trim();
const contains = (text: string, phrase: string) => Boolean(phrase) && ` ${text} `.includes(` ${phrase} `);
const animalNames: Partial<Record<Animal, RegExp>> = {
  heo: /\b(heo|lon)\b/,
  ga: /\bga\b/,
  "ngan-vit": /\b(ngan|vit)\b/,
  "trau-bo": /\b(trau|bo(?! cau\b))\b/,
};
const youngStages: Partial<Record<Animal, string[]>> = {
  heo: ["tap an", "heo con", "lon con"],
  ga: ["ga con", "ga um"],
  "ngan-vit": ["ngan vit con", "vit ngan con", "vit con", "ngan con"],
};
const choosingFeed = /\b(nen dung|nen an|nen chon|(san pham|cam|thuc an|loai|dung|an) (nao|gi|j)|thuc an cho|cam cho|phu hop)\b/;
const asksProductUse = /\b(danh cho|dung cho|giai doan nao|la gi|la j|cho con gi|cho vat nuoi nao)\b/;
const asksForDetails = /\b(gia|bao nhieu tien|thanh phan|ham luong|lieu|cach dung|tron|benh|mua|phan phoi|hay hon|so sanh)\b/;
const ageOrWeight = /\b\d+\s*(ngay|tuan|thang|kg|gam|tuoi)\b/;
const birdNames = ["bồ câu", "cút", "vẹt", "chim yến", "chim cảnh", "chim"];
const otherAnimalNames = [...birdNames, "chó", "mèo", "thỏ", "dê", "cừu", "cá", "tôm"];
const wordsWithAccents = (text: string) => text.normalize("NFC").toLocaleLowerCase("vi").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function namesOtherAnimal(text: string, label: string) {
  return contains(wordsWithAccents(text), label) ||
    (label.includes(" ") && contains(normalize(text), normalize(label)));
}

export function missingFeedReply(animal?: string) {
  const availability = animal ? `Danh mục đang công khai của Organic Green hiện chưa có sản phẩm thức ăn cho ${animal}.` :
    "Mình chưa tìm thấy thức ăn phù hợp cho vật nuôi bạn hỏi trong danh mục công khai của Organic Green.";
  return `${availability} Bạn có thể liên hệ đội tư vấn để hỏi thêm nhé.`;
}

export function casualChatReply(question: string) {
  const message = normalize(question)
    .replace(/^(da|vang|ok|oke) (?=(xin )?(cam on|thank you|thanks|tks|thx)\b)/, "")
    .replace(/(?: (ban|shop|ad|anh|chi|em|minh|rat|nhieu|nhiu|lam|qua|nhe|nha|nho|a|da|voi|nhen))+$/, "");

  if (/^(xin )?(cam on|thank you|thanks|tks|thx)( ban)?( (vi )?da (tu van|ho tro|giup))?$/.test(message)) {
    return "Rất vui được hỗ trợ bạn. Cần gì thêm, cứ nhắn mình nhé!";
  }
  if (/^(xin chao|chao|hello|hi|hey|ban oi|chao buoi (sang|trua|chieu|toi))$/.test(message)) {
    return "Chào bạn! Bạn muốn tìm thức ăn cho vật nuôi nào, hay đang quan tâm một mã sản phẩm?";
  }
  if (/^(tam biet|bye|bye bye|hen gap lai)$/.test(message)) return "Hẹn gặp lại bạn nhé!";
  if (/^(ok|oke|oki|okay|vang|da|duoc roi|dc roi|ro roi|(minh |toi )?hieu roi)$/.test(message) || (!message && /[👍🙏]/u.test(question))) {
    return "Được nhé. Bạn cứ nhắn mình khi cần thêm thông tin nha!";
  }
  if (/^(ban la ai|ban (co the )?(lam|giup( duoc)?) (gi|j))$/.test(message)) {
    return "Mình là trợ lý Organic Green. Mình có thể giúp bạn tra mã sản phẩm, tìm thức ăn theo giai đoạn nuôi và tìm cách liên hệ với đội tư vấn.";
  }
}

function productCodes(question: string, products: Product[]) {
  const direct = products.filter(({ code }) => contains(question, normalize(code)));
  if (direct.length) return direct;
  const prefixes = question.split(" ").filter((word, index, words) =>
    /\d/.test(word) && word.length >= 3 && !ageOrWeight.test(`${word} ${words[index + 1] ?? ""}`));
  return products.filter(({ code }) => prefixes.some((prefix) =>
    normalize(code).replaceAll(" ", "").startsWith(prefix)));
}

function animalIn(question: string) {
  const matches = (Object.keys(animalNames) as Animal[]).filter((key) => animalNames[key]?.test(question));
  return matches.length === 1 ? matches[0] : undefined;
}

function catalogueHints(rawQuestion: string, previous: string, products: Product[]) {
  const question = normalize(rawQuestion);
  const codes = productCodes(question, products);
  const animal = animalIn(question);
  const subject = question.replace(/^(?:(?:nha )?(?:toi|minh|em|anh|chi) )?(?:dang )?nuoi /, "")
    .replace(/^(da |con )+/, "").replace(/ (a|nhe|nha)$/, "");
  const previousAnimal = animalIn(previous);
  const namesPreviousStage = previousAnimal && products.some((item) => item.category === "thuc-an" &&
    item.animal === previousAnimal && normalize(item.stage ?? "") === subject);
  const shortAge = /^\d+\s*(ngay|tuan|thang|kg|gam|tuoi)( tuoi)?$/.test(subject);
  const followUp = !codes.length && !animal && (namesPreviousStage || subject === "moi no" || shortAge ||
    /^(con |the |vay |no |loai nay|san pham nay|gia |bao nhieu)/.test(question));
  const context = followUp ? `${question} ${previous}` : question;
  const previousCodes = followUp ? productCodes(previous, products) : [];
  const matchedAnimal = animal ?? (followUp ? previousAnimal : undefined);
  const animalFeed = matchedAnimal ? products.filter((item) => item.category === "thuc-an" && item.animal === matchedAnimal) : [];
  const currentStage = animalFeed.filter(({ stage }) => contains(question, normalize(stage ?? "")));
  const young = /\b(heo|lon|ga|ngan|vit) con\b|\bmoi no\b/.test(context);
  const youngLabels = matchedAnimal ? youngStages[matchedAnimal] ?? [] : [];
  const stageFeed = currentStage.length ? currentStage : young ?
    animalFeed.filter(({ stage }) => youngLabels.includes(normalize(stage ?? ""))) :
    animalFeed.filter(({ stage }) => contains(context, normalize(stage ?? "")));
  const choosing = choosingFeed.test(question);
  const stageReply = stageFeed.some(({ stage }) => normalize(stage ?? "") === subject) ||
    youngLabels.includes(subject) || (followUp && subject === "moi no");
  const canUseDirectAnswers = !asksForDetails.test(question) && !ageOrWeight.test(question);
  const codeQuestion = codes.length > 0 && (asksProductUse.test(question) ||
    question.split(" ").every((word) => word === "ma" || codes.some(({ code }) => normalize(code).split(" ").some((part) => part.startsWith(word)))));
  const namesAnimal = animal && (animalNames[animal]?.exec(subject)?.[0] === subject || normalize(animals[animal]) === subject);
  const otherAnimal = otherAnimalNames.find((label) => subject === normalize(label) || namesOtherAnimal(rawQuestion, label));
  const lookingForFeed = choosing || /\b(co (cam|thuc an|san pham)|san pham cho|nuoi)\b/.test(question);
  const checkAvailability = !codes.length && !asksForDetails.test(question) && !/\b(thuoc|vac xin)\b/.test(question);
  const otherAnimalFeed = otherAnimal && products.some((item) => item.category === "thuc-an" &&
    (otherAnimal === "chim" ? birdNames : [otherAnimal]).some((label) => namesOtherAnimal([item.name, item.group_name, item.summary].join(" "), label)));
  const missingAnimal = checkAvailability && otherAnimal && !otherAnimalFeed &&
    (subject === normalize(otherAnimal) || lookingForFeed) ? otherAnimal :
    checkAvailability && animal && !animalFeed.length && (namesAnimal || lookingForFeed) ? animals[animal].toLocaleLowerCase("vi") : undefined;
  return {
    context,
    matchedAnimal,
    codes: codes.length ? codes : previousCodes,
    stageFeed,
    directCodes: canUseDirectAnswers && codeQuestion ? codes : [],
    directFeed: !asksForDetails.test(question) && !codes.length && !previousCodes.length &&
      (stageReply || (canUseDirectAnswers && choosing)) ? stageFeed : [],
    missingAnimal,
    clarifyBird: !missingAnimal && /^(chim|chim canh)$/.test(subject),
    clarifyAnimal: namesAnimal && animalFeed.length ? animal : undefined,
  };
}

function catalogueAnswer(items: Product[], suggestion: boolean) {
  const matches = items.slice(0, 3);
  const descriptions = matches.map((item) => `• ${item.code} – ${item.name}.`);
  const answer = suggestion
    ? `Organic Green có các sản phẩm phù hợp với giai đoạn bạn hỏi:\n${descriptions.join("\n")}\nBạn cho mình biết vật nuôi được bao nhiêu ngày tuổi hoặc nặng khoảng bao nhiêu kg để chọn sát hơn nhé.`
    : matches.length === 1 ? `${matches[0].code} là ${matches[0].name.charAt(0).toLocaleLowerCase("vi") + matches[0].name.slice(1)}.`
    : `Mình tìm thấy các mã sau trong danh mục:\n${descriptions.join("\n")}\nBạn muốn hỏi mã nào trong số này?`;
  return { answer, sources: matches.map((item) => ({ title: `${item.code} – ${item.name}`, href: `/san-pham/${item.slug}` })), needsContact: false };
}

export async function chatSources(question: string, previousQuestion = "") {
  const products = await listProducts();
  const hints = catalogueHints(question, normalize(previousQuestion), products);
  const missingFeed = hints.missingAnimal ? missingFeedReply(hints.missingAnimal) : undefined;
  if (hints.clarifyBird) return {
    direct: { answer: "Bạn đang nuôi loài chim nào, ví dụ chim cút hay bồ câu? Cho mình biết thêm loài và độ tuổi để mình tra thông tin phù hợp nhé.", sources: [], needsContact: false },
    resources: [], sources: [], missingFeed,
  };
  if (hints.clarifyAnimal) {
    const animal = hints.clarifyAnimal;
    const label = animals[animal].toLocaleLowerCase("vi");
    return {
      direct: { answer: `Bạn cho mình biết ${label} được bao nhiêu ngày tuổi hoặc đang ở giai đoạn nào nhé. Mình sẽ dựa vào đó để gợi ý thức ăn.`,
        sources: [{ title: `Xem thức ăn cho ${label}`, href: catalogUrl({ danhmuc: "thuc-an", vatnuoi: animal }) }], needsContact: false },
      resources: [], sources: [], missingFeed,
    };
  }
  const query = new Set(tokens(hints.context));
  const [about, contact, documents] = await Promise.all([
    readSection("about-story"), readSection("contact-details"), findAIDocumentExcerpts(query),
  ]);
  const direct = !documents.length && (missingFeed ? { answer: missingFeed, sources: [], needsContact: true }
    : hints.directCodes.length ? catalogueAnswer(hints.directCodes, false)
    : hints.directFeed.length ? catalogueAnswer(hints.directFeed, true) : null);
  const catalogue = products.map((item) => {
    const title = `${item.code} – ${item.name}`;
    const data = [title, item.group_name, item.animal && `Vật nuôi: ${animals[item.animal]}`, item.stage && `Giai đoạn: ${item.stage}`,
      item.summary, item.details].filter(Boolean).join("\n");
    const relevance = hints.codes.includes(item) ? 150 : hints.stageFeed.includes(item) ? 55 :
      hints.matchedAnimal && item.animal === hints.matchedAnimal && item.category === "thuc-an" ? 22 : 0;
    return { title, href: `/san-pham/${item.slug}`, excerpt: data.slice(0, 1800),
      score: [...new Set(tokens(data))].filter((term) => query.has(term)).length + relevance };
  });
  const archive = legacyArticles.map((item) => ({ title: `${item.title} (${item.date})`, href: legacyArticlePath(item.slug),
    excerpt: `Bài lưu trữ, ngày đăng ${item.date}. ${stripMarkup(item.body).slice(0, 1100)}`,
    score: [...new Set(tokens(`${item.title} ${item.excerpt}`))].filter((term) => query.has(term)).length }));
  const relevant = [...catalogue, ...archive].filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).slice(0, 4);
  const company = { title: "Giới thiệu Organic Green", href: "/gioi-thieu", excerpt: [about.values.description, about.values.formation,
    about.values.chain, about.values.mission].filter(Boolean).join("\n").slice(0, 1600) };
  const help = { title: "Liên hệ Organic Green", href: "/lien-he#nhan-tu-van", excerpt: [contact.values.company, contact.values.address,
    contact.values.phone, contact.values.backupPhone, contact.values.email].filter(Boolean).join(" · ") };
  const resources: (ChatSource & { excerpt: string; kind: "website" | "document" })[] = [
    ...[...relevant, company, help].map(({ title, href, excerpt }) => ({ title, href, excerpt, kind: "website" as const })),
    ...documents.map((document) => ({ ...document, kind: "document" as const })),
  ];
  const sources: ChatSource[] = resources.map(({ title, href }) => ({ title, href }));
  return { direct, missingFeed, sources, resources: resources.map((resource, i) => ({ number: i + 1, ...resource })) };
}
