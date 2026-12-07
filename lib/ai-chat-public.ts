import privacy from "@/content/nam-thanh-privacy.json";
import type { ChatReply, ChatResource } from "./ai-chat-evidence";
import { aiSearchTokens, type chatQuestion } from "./ai-chat-query";
import { maskChatIdentifiers } from "./ai-chat-session";
import { postExcerpt, postLabel, postPath, topics } from "./community";
import { communityFeed } from "./community-data";
import { installGuides, installStepsText, installTip } from "./install-guide";
import { legacyArticlePath, legacyArticles } from "./legacy-articles";
import { readSections } from "./site-content-data";
import { contactDisplay, contentLink } from "./site-content";

type Source = Omit<ChatResource, "number">;
type Question = ReturnType<typeof chatQuestion>;
type IndexedSource = Source & { terms: Set<string> };
const indexed = (source: Source): IndexedSource => ({ ...source, terms: new Set(aiSearchTokens(`${source.title} ${source.excerpt}`)) });
const htmlText = (html: string) => html.replace(/<\/(?:p|li|h[1-6]|div)>|<br\s*\/?>/gi, "\n")
  .replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&");

function passages(source: Source): IndexedSource[] {
  const text = source.excerpt.replace(/\s+/g, " ").trim();
  const result: IndexedSource[] = [];
  for (let start = 0; start < text.length;) {
    const slice = postExcerpt(text.slice(start), 1050);
    if (!slice) break;
    result.push(indexed({ ...source, excerpt: slice }));
    if (!slice.endsWith("…") || text.length - start <= 1050) break;
    start += slice.length - 80;
  }
  return result;
}

const archive = legacyArticles.flatMap(item => passages({
  title: `${item.title} (${item.date})`, href: legacyArticlePath(item.slug), kind: "archive",
  excerpt: htmlText(item.body),
}).map(entry => ({ ...entry, excerpt: `Bài lưu trữ, ngày đăng ${item.date}. ${entry.excerpt}` })));

const archivedPrivacy = passages({ kind: "archive", title: "Chính sách bảo mật lưu trữ của website cũ",
  href: "/chinh-sach-bao-mat", excerpt: htmlText(privacy.body) })
  .map(entry => ({ ...entry, excerpt: `Nội dung lưu trữ từ website cũ. ${entry.excerpt}` }));

const installSources = installGuides.map(({ id, platform, browser, steps }) => ({ kind: "website" as const,
  title: `Cài Organic Green trên ${platform}`, href: `/tai-ve#${id}-heading`,
  excerpt: [browser, ...installStepsText(steps), installTip].join("\n") }));

const publicContactPage = { title: "Thông tin liên hệ Organic Green", href: "/lien-he#nhan-tu-van" };

export async function publicContactAnswer(question: Question): Promise<ChatReply | null> {
  if (question.intent !== "contact") return null;

  const key = question.key;
  if (/\b(gio lam viec|gio mo cua|may gio|ngoai gio|cuoi tuan)\b/.test(key)) return null;
  if (/\b(gui yeu cau tu van|form tu van|de lai so dien thoai)\b/.test(key)) {
    return { answer: "Bạn mở form Gửi yêu cầu tư vấn, điền họ tên và số điện thoại để đội tư vấn gọi lại cho bạn.",
      sources: [{ ...publicContactPage, title: "Mở form gửi yêu cầu tư vấn" }], needsContact: false };
  }
  const wantsPhone = /\b(so dien thoai|hotline|so lien he|so tu van|goi dien|so nao (de )?goi)\b/.test(key) || key === "dien thoai";
  const wantsZalo = /\bzalo\b/.test(key);
  const wantsMessenger = /\bmessenger\b/.test(key);
  const wantsEmail = /\b(email|e mail)\b/.test(key);
  const wantsAddress = /\bdia chi\b/.test(key) || /\b(?:organic green|cong ty) o dau\b/.test(key);
  const wantsTaxCode = /\bma so thue\b/.test(key);
  const specific = wantsPhone || wantsZalo || wantsMessenger || wantsEmail || wantsAddress || wantsTaxCode;
  if (!specific && !/\blien he\b/.test(key)) return null;

  const { "contact-details": { values } } = await readSections(["contact-details"]);
  const contact = contactDisplay(values);
  const hasZalo = contentLink(contact.zalo);
  const hasMessenger = contentLink(contact.messenger);
  const phones = [
    { title: `Gọi ${contact.phone}`, href: contact.phoneHref, number: contact.phone },
    { title: `Gọi ${contact.backupPhone}`, href: contact.backupPhoneHref, number: contact.backupPhone },
  ].filter(({ href }) => href !== null);
  const lines = [
    (wantsPhone || !specific) && phones.length > 0 && `Hotline tư vấn Organic Green: ${phones.map(({ number }) => number).join(" hoặc ")}.`,
    (wantsEmail || !specific) && contact.emailHref && `Email Organic Green: ${contact.email}.`,
    (wantsZalo || !specific) && hasZalo && "Bạn có thể nhắn đội tư vấn qua Zalo Organic Green.",
    (wantsMessenger || !specific) && hasMessenger && "Bạn có thể nhắn đội tư vấn qua Messenger Organic Green.",
    wantsAddress && contact.address && `Địa chỉ Organic Green: ${contact.address}.`,
    wantsTaxCode && contact.taxCode && `Mã số thuế Organic Green: ${contact.taxCode}.`,
  ].filter(Boolean);
  if (!lines.length) return null;

  const sources = [
    ...(wantsPhone || !specific ? phones.flatMap(({ title, href }) => href ? [{ title, href }] : []) : []),
    ...((wantsZalo || !specific) && hasZalo ? [{ title: "Nhắn Zalo", href: contact.zalo }] : []),
    ...((wantsMessenger || !specific) && hasMessenger ? [{ title: "Nhắn Messenger", href: contact.messenger }] : []),
    ...((wantsEmail || !specific) && contact.emailHref ? [{ title: "Gửi email", href: contact.emailHref }] : []),
    publicContactPage,
  ];
  return { answer: lines.join("\n"), sources, needsContact: false };
}

export function publicInstallAnswer(question: Question) {
  if (question.intent !== "website" || !/\b(cai|tai|them|man hinh chinh|huong dan)\b/.test(question.key)) return null;
  const wantsAndroid = /\b(android|chrome)\b/.test(question.key);
  const wantsIOS = /\b(iphone|ipad|ios|safari)\b/.test(question.key);
  const guides = wantsAndroid === wantsIOS ? installGuides : installGuides.filter(({ id }) => id === (wantsAndroid ? "android" : "ios"));
  const answer = guides.map(({ platform, steps }) => `${platform}\n${installStepsText(steps).map((step, i) => `${i + 1}. ${step}`).join("\n")}`).join("\n\n");
  return { answer, sources: installSources.filter(({ href }) => guides.some(({ id }) => href.endsWith(`#${id}-heading`)))
    .map(({ title, href }) => ({ title, href })), needsContact: false };
}

function bestSources(sources: IndexedSource[], query: Set<string>, limit: number) {
  const ranked = sources.map(source => ({ source, score: [...query].filter(term => source.terms.has(term)).length }))
    .filter(({ score }) => score >= 2).sort((a, b) => b.score - a.score);
  const unique = new Map<string, Source>();
  for (const { source: { terms: _terms, ...source } } of ranked) {
    const key = `${source.href}:${source.title}`;
    if (!unique.has(key)) unique.set(key, source);
    if (unique.size === limit) break;
  }
  return [...unique.values()];
}

export async function chatPublicSources(question: Question, query: Set<string>): Promise<Source[]> {
  if (question.intent === "website") return installSources;
  const needsCommunity = !question.codes.length && (question.intent === "knowledge" || question.intent === "product");
  const [sections, posts] = await Promise.all([
    readSections(["about-hero", "about-story", "home-intro", "home-journey", "home-cta", "contact-details"]),
    needsCommunity ? communityFeed({ limit: 24 }).catch(() => []) : [],
  ]);
  const { values: about } = sections["about-story"];
  const { values: contact } = sections["contact-details"];
  const { values: intro } = sections["home-intro"];
  const { values: journey } = sections["home-journey"];
  const { values: help } = sections["home-cta"];
  const company: Source[] = [
    { kind: "company", title: "Giới thiệu Organic Green", href: "/gioi-thieu",
      excerpt: [sections["about-hero"].values.description, about.description, about.formation].filter(Boolean).join("\n") },
    { kind: "company", title: "Công ty thành viên và chuỗi liên kết", href: "/gioi-thieu",
      excerpt: [about.formation, about.members, about.chain].filter(Boolean).join("\n") },
    { kind: "company", title: "Sứ mệnh, tầm nhìn và slogan Organic Green", href: "/gioi-thieu#og-about-mission",
      excerpt: [about.mission, about.vision, about.slogan].filter(Boolean).join("\n") },
    { kind: "company", title: "Nam Thành và Organic Green — các mốc phát triển", href: "/#gioi-thieu-trang-chu",
      excerpt: [intro.description, `${about.year1} — ${about.milestone1}`, `${about.year2} — ${about.milestone2}`].filter(Boolean).join("\n") },
  ];
  const contactSource: Source = { kind: "contact", ...publicContactPage,
    excerpt: [contact.company, contact.taxCode && `Mã số thuế ${contact.taxCode}`, contact.address && `Địa chỉ: ${contact.address}`,
      contact.phone && `Hotline: ${contact.phone}`, contact.backupPhone && `Hotline thứ hai: ${contact.backupPhone}`,
      contact.email && `Email: ${contact.email}`, contact.zalo && `Zalo: ${contact.zalo}`, contact.messenger && `Messenger: ${contact.messenger}`,
      contact.description].filter(Boolean).join("\n") };
  if (question.intent === "contact") return [contactSource];
  const home: Source[] = ([1, 2, 3] as const).map(n => ({
    kind: "company", title: journey[`title${n}`], href: "/", excerpt: journey[`description${n}`],
  }));
  if (question.intent === "company") {
    const best = bestSources([...company, ...home].map(indexed), query, 4);
    return best.length ? best : company;
  }

  const community = posts.flatMap(post => passages({ kind: "community", title: maskChatIdentifiers(postLabel(post.content)),
    href: postPath(post.slug), excerpt: maskChatIdentifiers(`${topics[post.content.topic]}\n${post.content.body}`) }));
  const pages = [...company, ...home, { kind: "website" as const, title: help.title, href: "/lien-he#nhan-tu-van", excerpt: help.description },
    ...installSources].map(indexed);
  const privacySources = /\b(bao mat|luu tru|web cu|website cu)\b/.test(question.key) ? archivedPrivacy : [];
  return bestSources([...pages, ...archive, ...privacySources, ...community], query, 5);
}
