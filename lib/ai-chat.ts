import { dupeKey } from "./catalog";
import { listProducts } from "./data";
import { legacyArticlePath, legacyArticles } from "./legacy-articles";
import { readSection } from "./site-content-data";
import type { ChatSource } from "./ai-config";

const stopWords = new Set(["cua", "cho", "toi", "ban", "minh", "ve", "voi", "the", "nao", "duoc", "gi", "va", "la", "co", "mot", "bao", "nhieu"]);
const tokens = (text: string) => dupeKey(text).split(/[^a-z0-9]+/g).filter((word) => word.length > 1 && !stopWords.has(word));
const stripMarkup = (text: string) => text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

export async function chatSources(question: string) {
  const [products, about, contact] = await Promise.all([listProducts(), readSection("about-story"), readSection("contact-details")]);
  const query = new Set(tokens(question));
  const lower = dupeKey(question);
  const catalogue = products.map((item) => {
    const title = `${item.code} – ${item.name}`;
    const data = [title, item.group_name, item.stage, item.summary, item.details].filter(Boolean).join("\n");
    const code = dupeKey(item.code);
    return { title, href: `/san-pham/${item.slug}`, excerpt: data.slice(0, 1800),
      score: tokens(data).filter((term) => query.has(term)).length + (lower.includes(code) ? 80 : 0) };
  });
  const archive = legacyArticles.map((item) => ({ title: `${item.title} (${item.date})`, href: legacyArticlePath(item.slug),
    excerpt: `Bài lưu trữ, ngày đăng ${item.date}. ${stripMarkup(item.body).slice(0, 1100)}`,
    score: [...new Set(tokens(`${item.title} ${item.excerpt}`))].filter((term) => query.has(term)).length }));
  const relevant = [...catalogue, ...archive].filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).slice(0, 4);
  const company = { title: "Giới thiệu Organic Green", href: "/gioi-thieu", excerpt: [about.values.description, about.values.formation,
    about.values.chain, about.values.mission].filter(Boolean).join("\n").slice(0, 1600) };
  const help = { title: "Liên hệ Organic Green", href: "/lien-he#nhan-tu-van", excerpt: [contact.values.company, contact.values.address,
    contact.values.phone, contact.values.backupPhone, contact.values.email].filter(Boolean).join(" · ") };
  const resources = [...relevant, company, help];
  const sources: ChatSource[] = resources.map(({ title, href }) => ({ title, href }));
  return { sources, resources: resources.map(({ title, excerpt, href }, i) => ({ number: i + 1, title, href, excerpt })) };
}
