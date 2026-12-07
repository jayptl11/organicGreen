import { animals, catalogUrl, type Product } from "./catalog";
import { listProducts } from "./data";
import { legacyArticlePath, legacyArticles } from "./legacy-articles";
import { readSection } from "./site-content-data";
import type { ChatResource, ChatReply } from "./ai-chat-evidence";
import { aiSearchTokens, chatKey, chatQuestion, normalizeChatGreeting, overview } from "./ai-chat-query";
import { findAIDocumentExcerpts } from "./ai-documents";

const tokens = (text: string) => new Set(aiSearchTokens(text));
const stripMarkup = (text: string) => text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
type Source = Omit<ChatResource, "number">;
type IndexedSource = Source & { terms: Set<string> };

const archiveIndex: IndexedSource[] = legacyArticles.map((item) => ({
  title: `${item.title} (${item.date})`, href: legacyArticlePath(item.slug), kind: "archive",
  excerpt: `Bài lưu trữ, ngày đăng ${item.date}. ${stripMarkup(item.body).slice(0, 1100)}`,
  terms: tokens(item.title + " " + item.excerpt),
}));
let cachedProducts: { versions: string; index: IndexedSource[] } | undefined;

function indexProducts(products: Product[]) {
  const versions = products.map(({ id, updated_at }) => id + "@" + updated_at).join("|");
  if (cachedProducts?.versions === versions) return cachedProducts.index;
  const index: IndexedSource[] = products.map((item) => {
    const title = `${item.code} – ${item.name}`;
    const excerpt = [title, item.group_name, item.animal && `Vật nuôi: ${animals[item.animal]}`, item.stage && `Giai đoạn: ${item.stage}`,
      item.summary, item.details].filter(Boolean).join("\n").slice(0, 1800);
    return { title, href: `/san-pham/${item.slug}`, kind: "product", code: item.code, animal: item.animal, excerpt, terms: tokens(excerpt) };
  });
  cachedProducts = { versions, index };
  return index;
}

export function casualChatReply(question: string) {
  const message = chatKey(normalizeChatGreeting(question))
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

function catalogueAnswer(items: Product[], suggestion: boolean): ChatReply {
  const matches = items.slice(0, 3);
  const descriptions = matches.map((item) => `• ${item.code} – ${item.name}.`).join("\n");
  const remaining = items.length > matches.length ? `\nCòn ${items.length - matches.length} mã khác. Bạn có thể nhập mã hoặc giai đoạn rõ hơn.` : "";
  const answer = suggestion
    ? `Danh mục có các sản phẩm sau cho giai đoạn bạn hỏi:\n${descriptions}${remaining}\nBạn cho mình biết giống và tuổi hoặc cân nặng để tư vấn sát hơn nhé.`
    : matches.length === 1 ? `${matches[0].code} là ${matches[0].name.charAt(0).toLocaleLowerCase("vi") + matches[0].name.slice(1)}.`
    : `Mình tìm thấy các mã sau:\n${descriptions}${remaining}\nBạn muốn hỏi mã nào?`;
  return { answer, sources: matches.map((item) => ({ title: `${item.code} – ${item.name}`, href: `/san-pham/${item.slug}` })), needsContact: false };
}

export async function chatSources(question: string, previous: string[]) {
  const products = (await listProducts()).filter((item) => item.status === "published" && !item.deleted_at);
  const hints = chatQuestion(question, previous, products);
  const summary = overview(products);
  const missingFeed = hints.missingAnimal
    ? `Danh mục đang công khai của Organic Green hiện chưa có sản phẩm thức ăn cho ${hints.missingAnimal}. Bạn có thể liên hệ đội tư vấn để hỏi thêm nhé.`
    : undefined;
  const early = (direct: ChatReply) => ({ direct, hints, missingFeed, resources: [] as ChatResource[] });
  if (hints.intent === "catalogue") return early(summary);
  if (hints.names.length > 1 && hints.intent === "product" && !hints.codes.length && !hints.documentRequest) {
    return early({ answer: `Bạn muốn tìm thức ăn cho ${hints.names.map(({ label }) => label).join(" hay ")}?`, sources: [], needsContact: false });
  }
  if (hints.clarifyAnimal && hints.species && !hints.documentRequest) {
    const { key, label } = hints.species;
    return early({ answer: `Bạn cho mình biết ${label} được bao nhiêu ngày tuổi hoặc đang ở giai đoạn nào nhé.`,
      sources: [{ title: `Xem thức ăn cho ${label}`, href: catalogUrl({ danhmuc: "thuc-an", vatnuoi: key ?? "", q: key ? "" : label }) }], needsContact: false });
  }
  if (hints.species?.label === "chim" && hints.feeds.length && hints.key === "chim") {
    return early({ answer: "Bạn đang nuôi loài chim nào? Cho mình biết thêm loài và độ tuổi nhé.", sources: [], needsContact: false });
  }

  const query = tokens(hints.context);
  const documents = await findAIDocumentExcerpts(query, hints.normalized, hints.codes.map(({ code }) => code));
  const direct = !hints.documentRequest && !documents.length && (missingFeed ? { answer: missingFeed, sources: [], needsContact: true }
    : hints.directCodes.length ? catalogueAnswer(hints.directCodes, false)
    : hints.directFeed.length ? catalogueAnswer(hints.directFeed, true) : null);
  if (direct) return early(direct);

  const [about, contact] = await Promise.all([readSection("about-story"), readSection("contact-details")]);
  const codeSet = new Set(hints.codes.map(({ code }) => code));
  const stageCodes = new Set(hints.stageFeed.map(({ code }) => code));
  const ranked = [...indexProducts(products), ...archiveIndex].map((item) => {
    const boost = item.code && codeSet.has(item.code) ? 150 : item.code && stageCodes.has(item.code) ? 55 :
      hints.species?.key && item.animal === hints.species.key ? 22 : 0;
    const lexical = [...item.terms].filter((term) => query.has(term)).length;
    const score = boost || lexical >= 2 ? boost + lexical : 0;
    return { item, score };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).slice(0, 4);
  const company = { kind: "company" as const, title: "Giới thiệu Organic Green", href: "/gioi-thieu", excerpt: [about.values.description,
    about.values.formation, about.values.chain, about.values.mission].filter(Boolean).join("\n").slice(0, 1600) };
  const help = { kind: "contact" as const, title: "Liên hệ Organic Green", href: "/lien-he#nhan-tu-van", excerpt: [contact.values.company,
    contact.values.address, contact.values.phone, contact.values.backupPhone, contact.values.email].filter(Boolean).join(" · ") };
  const listing = { kind: "catalogue" as const, title: "Tổng quan danh mục thức ăn", href: "/san-pham?danhmuc=thuc-an", excerpt: summary.answer };
  const sources: Source[] = [
    ...ranked.map(({ item: { terms: _terms, ...item } }) => item), ...documents.map((doc) => ({ ...doc, kind: "document" as const })),
    listing, company, help,
  ];
  return { direct: null, hints, missingFeed, resources: sources.map((source, index) => ({ number: index + 1, ...source })) };
}
