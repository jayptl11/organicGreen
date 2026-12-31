import { findFAQ, type FAQ } from "./chat-guide";
import { animals, catalogUrl, type Product } from "./catalog";
import { listProducts } from "./data";
import type { ChatResource, ChatReply } from "./ai-chat-evidence";
import { chatPublicSources, publicContactAnswer, publicInstallAnswer } from "./ai-chat-public";
import { aiSearchTokens, chatKey, chatQuestion, feedFor, normalizeChatGreeting, overview } from "./ai-chat-query";
import { findAIDocumentExcerpts } from "./ai-documents";
import { resolveChatConversation, type ChatConversation } from "./ai-chat-conversation";
import { askChatField, feedAnswer, productLink, stageChoices } from "./ai-chat-feed";

export const vetTopic = /\b(benh|trieu chung|tieu chay|sot|bo an|viem|dich ta|thuoc thu y|khang sinh|tiem|vac xin|vaccine|dieu tri|chua tri)\b/;
const tokens = (text: string) => new Set(aiSearchTokens(text));
type Source = Omit<ChatResource, "number">;
type IndexedSource = Source & { terms: Set<string> };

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
    return "Rất vui được hỗ trợ bạn!";
  }
  if (/^(xin chao|chao|hello|hi|hey|ban oi|chao buoi (sang|trua|chieu|toi))$/.test(message)) {
    return "Chào bạn! Bạn muốn hỏi về sản phẩm nào hoặc cần đội tư vấn gọi lại?";
  }
  if (/^(tam biet|bye|bye bye|hen gap lai)$/.test(message)) return "Hẹn gặp lại bạn nhé!";
  if (/^(ok|oke|oki|okay|vang|da|duoc roi|dc roi|ro roi|(minh |toi )?hieu roi)$/.test(message) || (!message && /[👍🙏]/u.test(question))) {
    return "Được nhé!";
  }
  if (/^(ban la ai|ban (co the )?(lam|giup( duoc)?) (gi|j))$/.test(message)) {
    return "Mình là trợ lý Organic Green. Mình có thể giúp bạn tra mã sản phẩm, tìm thức ăn theo giai đoạn nuôi và tìm cách liên hệ với đội tư vấn.";
  }
}

function consultationRequest(question: string, key: string) {
  if (/^\[số điện thoại\][.!?]*$/u.test(question) ||
    /\b(?:goi lai|lien he lai|tu van truc tiep|de lai (?:so dien thoai|thong tin)|gui yeu cau tu van|(?:mo|gui|xin) (?:cai )?form(?: tu van)?)\b/.test(key) ||
    /^(?:(?:em|minh|toi|anh|chi) )?(?:muon |can |xin )?(?:(?:nhan )?tu van|form tu van)(?: giup(?: em|minh|toi)?| a| nhe| nha)?$/.test(key)) {
    return "Bạn bấm Để lại thông tin và điền số điện thoại trong form. Đội tư vấn sẽ gọi lại cho bạn.";
  }
  if (/\b(?:muon mua|can mua|dat mua|muon dat hang|dat \d+ bao)\b/.test(key) &&
    !/\b(?:o dau|tai dau|nhu the nao|the nao|bao nhieu|co the|khong|nhung)\b/.test(key)) {
    return "Bạn bấm Để lại thông tin. Đội tư vấn sẽ gọi lại để xác nhận sản phẩm, số lượng và cách nhận hàng.";
  }
}

function catalogueAnswer(items: Product[], includeStage = false): ChatReply {
  const matches = items.slice(0, 3);
  const descriptions = matches.map((item) => `• ${item.code} – ${item.name}.`).join("\n");
  const remaining = items.length > matches.length ? `\nCòn ${items.length - matches.length} mã khác. Bạn có thể nhập mã hoặc giai đoạn rõ hơn.` : "";
  const [first] = matches;
  const stage = includeStage && first.stage && !chatKey(first.name).includes(chatKey(first.stage)) ? ` Giai đoạn: ${first.stage}.` : "";
  const answer = matches.length === 1 ? `${first.code} là ${first.name.charAt(0).toLocaleLowerCase("vi") + first.name.slice(1)}.${stage}`
    : `Mình tìm thấy các mã sau:\n${descriptions}${remaining}\nBạn muốn hỏi mã nào?`;
  return { answer, sources: matches.map(item=>productLink(item)), needsContact: false };
}

type ChatSearch = {
  direct: ChatReply | null;
  faq?: FAQ;
  callback?: boolean;
  options?:string[];
  hints: ReturnType<typeof chatQuestion>;
  missingFeed?: string;
  resources: ChatResource[];
  conversation?: ChatConversation;
};

export async function chatSources(question: string, previous: string[], conversation?: ChatConversation, recentQuestion?: string, items: FAQ[] = [], pageProductSlug?: string): Promise<ChatSearch> {
  const products = (await listProducts()).filter((item) => item.status === "published" && !item.deleted_at);
  const page = products.find(p => p.slug === pageProductSlug);
  const typed = chatQuestion(question, previous, products);
  const pointer = /\b(loai|cai|bao|san pham|ma|cam|hang) nay\b/.test(typed.key);
  const pageQuestion = !!pageProductSlug && (!typed.codes.length || typed.follows) && (pointer ||
    (!typed.names.length && /^(?:xin |cho (?:toi |minh )?)?(?:bao gia|gia bao nhieu|gia|con hang|mua o dau|so sanh)(?: a| nhe)?$/.test(typed.key)));
  if (pageQuestion && !page) return {direct:{answer:"Sản phẩm này không còn trong danh mục công khai. Bạn muốn xem mã nào khác?",sources:[],needsContact:false},hints:typed,resources:[],conversation:{pending:"code"}};
  if (pageQuestion && page) question = page.code + " " + question;
  const comparing = conversation?.compareWith;
  if(comparing && typed.codes.length===1 && typed.intent==="product" && chatKey(typed.codes[0].code)===typed.key){
    const existing=products.find(p=>p.code===comparing);
    if(existing && existing.code!==typed.codes[0].code) question="So sánh "+existing.code+" và "+typed.codes[0].code;
  }
  const resolved = resolveChatConversation(question, pageQuestion || comparing ? chatQuestion(question, [], products) : typed, conversation, products);
  const { state, isList, select, needsReference, missingReference, overviewCode, excluded } = resolved;
  let { hints } = resolved;
  delete state.compareWith;
  const lastKey = chatKey(recentQuestion ?? "");
  const keepsSupportTopic = recentQuestion && hints.intent === "product" && !hints.codes.length && !hints.species &&
    !isList && !select && /^(?:the|vay|roi|con|neu)\b|\b(?:do|viec nay|truong hop nay)\b/.test(hints.key);
  if (keepsSupportTopic) {
    hints = { ...hints, follows: true, context: `${hints.normalized}\n${recentQuestion.slice(0, 450)}` };
  }
  if (/\bso sanh\b/.test(hints.key) && !/\b(gia|lieu|thuoc)\b/.test(typed.key) && !vetTopic.test(typed.key)) {
    const matches = [...hints.codes].sort((a,b)=>hints.key.indexOf(chatKey(a.code))-hints.key.indexOf(chatKey(b.code)));
    hints.codes=matches;
    const pair = matches.length === 2 ? matches : [];
    const base = matches.length === 1 ? matches[0] : undefined;
    if (pair.length) {
      const lines = pair.map(p => [p.code, p.animal ? animals[p.animal] : "Chưa rõ vật nuôi", p.stage || "Chưa ghi giai đoạn",p.name].join(" · "));
      return {direct:{answer: "So sánh theo nhãn sản phẩm:\n\n"+lines.join("\n\n"),sources:pair.map(item=>productLink(item)),needsContact:false},
        conversation:{offered:pair.map(p=>p.code),pending:"code"},hints,resources:[]};
    }
    const others = base ? products.filter(p=>p.category===base.category && p.animal===base.animal && p.code!==base.code).slice(0,3) : [];
    return {direct:{answer:base ? "Bạn muốn so sánh "+base.code+" với mã nào?" : "Bạn muốn so sánh hai mã nào?",sources:[],needsContact:false},
      options:others.map(p=>"So sánh "+base!.code+" và "+p.code), conversation:{...state,compareWith:base?.code,pending:"code"},hints,resources:[]};
  }
  const summary = overview(products);
  const missingAnimal = hints.codes.length ? undefined : hints.missingAnimal ??
    ((isList || select) && hints.species && !feedFor(hints.species, products).length ? hints.species.label : undefined);
  const missingFeed = missingAnimal
    ? `Danh mục đang công khai của Organic Green hiện chưa có sản phẩm thức ăn cho ${missingAnimal}.`
    : undefined;
  if (items.length && !missingFeed && !needsReference && hints.intent !== "directions" &&
      !vetTopic.test(hints.key)) {
    const code = hints.codes.length === 1 ? hints.codes[0].code : state.code;
    const faq = findFAQ(items,question,code) ?? (hints.normalized !== question && !/gia cầm/iu.test(question) ? findFAQ(items,hints.normalized,code) : undefined);
    const quiet = conversation?.contact === "declined" || conversation?.contact === "submitted";
    if (faq && !/\d[\d.,]*\s*(?:đ|vnd|vnđ|k\b|đồng)/iu.test(faq.answer) &&
        !(quiet && /để lại|gọi lại|điền form/i.test(faq.answer))) {
      return { direct: null, faq, hints, conversation:state, resources:[] };
    }
  }
  const request = consultationRequest(question, hints.key);
  if (request && !missingFeed && (hints.intent !== "price" || /\b(?:goi lai|lien he lai)\b/.test(hints.key))) {
    const product = products.find(item => item.code === state.code);
    return { callback:true, direct: { answer: request, sources: [], needsContact: false },
      hints: !hints.codes.length && product ? { ...hints, codes: [product] } : hints,
      conversation: state, resources: [] };
  }
  const query = tokens(hints.context);
  const early = (direct: ChatReply): ChatSearch => ({ direct, hints, conversation: state, missingFeed, resources: [] });
  if (hints.intent === "catalogue") {
    if (!state.species && !summary.needsContact) state.pending = "animal";
    return early(state.species ? { ...summary, answer: summary.answer.replace(/\nBạn đang nuôi con nào\?$/, "") } : summary);
  }
  const sameInstallTopic = /\b(cai|tai|them|man hinh chinh|app|ung dung)\b/.test(lastKey) && hints.intent === "website" &&
    /^(?:(?:the|vay|con) )?(?:tren )?(?:may )?(?:android|iphone|ipad|ios|safari|chrome)(?: thi sao| the nao| a| nha| nhe)?$/.test(hints.key);
  const install = publicInstallAnswer(sameInstallTopic ? { ...hints, key: `cai ${hints.key}` } : hints);
  if (install) return early(install);
  const contact = await publicContactAnswer(hints);
  if (contact) return early(contact);
  if (hints.names.length > 1 && hints.intent === "product" && !hints.codes.length && !hints.documentRequest) {
    return early({ answer: `Bạn muốn tìm thức ăn cho ${hints.names.map(({ label }) => label).join(" hay ")}?`, sources: [], needsContact: false });
  }
  if (hints.species?.label === "chim" && hints.feeds.length && hints.key === "chim") {
    state.pending = "animal";
    return early({ answer: "Bạn đang nuôi loài chim nào?", sources: [], needsContact: false });
  }
  if (needsReference || (hints.intent === "price" && !hints.codes.length && state.offered?.length)) {
    state.pending = "code";
    return early({ answer: `${missingReference ? "Mã đó không còn trong danh mục công khai. " : ""}${askChatField("code", state)}`,
      sources: [], needsContact: false });
  }
  if (!hints.documentRequest && missingFeed) return early({ answer: missingFeed, sources: [], needsContact: true });
  if (hints.intent === "product" && (isList || select)) {
    const answer = feedAnswer(state, products, Boolean(isList), excluded);
    if (answer) return {...early(answer),options:stageChoices(state,products)};
  }
  if (hints.intent === "product" && !hints.documentRequest && (hints.directCodes.length || overviewCode)) {
    const codes = overviewCode ? hints.codes : hints.directCodes;
    if (codes.length) {
      if (codes.length > 1) { state.offered = codes.slice(0, 3).map(item => item.code); state.pending = "code"; }
      const overview = catalogueAnswer(codes, Boolean(overviewCode));
      const wanted = overviewCode && codes[0].animal && hints.names.find(({ key }) => key !== codes[0].animal);
      if (wanted) overview.answer += ` Trang sản phẩm chưa ghi mã này dùng cho ${wanted.label}.`;
      return early(overview);
    }
  }

  const [documents, website] = await Promise.all([
    findAIDocumentExcerpts(query, hints.context, hints.codes.map(({ code }) => code)), chatPublicSources(hints, query),
  ]);
  const codeSet = new Set(hints.codes.map(({ code }) => code));
  const stageCodes = new Set(hints.stageFeed.map(({ code }) => code));
  const ranked = indexProducts(products).map((item) => {
    const boost = item.code && codeSet.has(item.code) ? 150 : item.code && stageCodes.has(item.code) ? 55 :
      hints.species?.key && item.animal === hints.species.key ? 22 : 0;
    const lexical = [...item.terms].filter((term) => query.has(term)).length;
    const score = boost || lexical >= 2 ? boost + lexical : 0;
    return { item, score };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).slice(0, 4);
  const listing = { kind: "catalogue" as const, title: "Tổng quan danh mục thức ăn", href: "/san-pham?danhmuc=thuc-an", excerpt: summary.answer };
  const sources: Source[] = [
    ...ranked.map(({ item: { terms: _terms, ...item } }) => item), ...documents.map((doc) => ({ ...doc, kind: "document" as const })),
    ...website, listing,
  ];
  return { direct: null, hints, conversation: state, missingFeed, resources: sources.map((source, index) => ({ number: index + 1, ...source })) };
}
