import archive from "@/content/nam-thanh-articles.json";
import { articleCategories, type ArticleCategory } from "./article-categories";

export { articleCategories, type ArticleCategory } from "./article-categories";
export const legacyArticles = archive;
const bySlug = new Map(archive.map((article) => [article.slug, article]));
const byCategory = new Map(Object.keys(articleCategories).map(category => [category, archive.filter(article => article.categories.includes(category))]));

export function legacyArticlesIn(category: ArticleCategory) {
  return byCategory.get(category) ?? [];
}

export function legacyArticle(slug: string) {
  return bySlug.get(slug);
}

export function legacyArticlePath(slug: string) {
  return `/kien-thuc/${slug}`;
}

export function archiveDate(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

const properNouns: [RegExp, string][] = [
  [/\borganic green\b/gi, "Organic Green"],
  [/\bnam thành feed\b/gi, "Nam Thành Feed"],
  [/\bnam thành\b/gi, "Nam Thành"],
  [/\bnt vina\b/gi, "NT Vina"],
  [/\bgreen life bio\b/gi, "Green Life BIO"],
  [/\bwinfood\b/gi, "Winfood"],
  [/\bviệt nam\b/gi, "Việt Nam"],
  [/\bhà nội\b/gi, "Hà Nội"],
  [/\btp\.?\s*hồ chí minh\b/gi, "TP. Hồ Chí Minh"],
  [/\btp\.?\s*hcm\b/gi, "TP.HCM"],
  [/\bmiền bắc\b/gi, "miền Bắc"],
  [/\bmiền trung\b/gi, "miền Trung"],
  [/\bmiền nam\b/gi, "miền Nam"],
  [/\btây nguyên\b/gi, "Tây Nguyên"],
  [/\bđồng nai\b/gi, "Đồng Nai"],
  [/\bvĩnh phúc\b/gi, "Vĩnh Phúc"],
  [/\btuyên quang\b/gi, "Tuyên Quang"],
  [/\bquất động\b/gi, "Quất Động"],
  [/\bthường tín\b/gi, "Thường Tín"],
  [/\btnhh\b/gi, "TNHH"],
  [/\b(?:vnd|vnđ)\b/gi, "VNĐ"],
  [/\basf\b/gi, "ASF"],
  [/\bfcr\b/gi, "FCR"],
  [/\bgdp\b/gi, "GDP"],
  [/\bbio\b/gi, "BIO"],
  [/\biso\b/gi, "ISO"],
  [/đồng\s*\/\s*kg/gi, "đồng/kg"],
];

export function formatArticleTitle(raw: string) {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) return trimmed;
  const letters = trimmed.replace(/[^a-zA-ZÀ-ỹ]/g, "");
  const upperLetters = trimmed.replace(/[^A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠ-Ỹ]/g, "");
  // Only normalize if mostly ALL CAPS (>75% uppercase letters)
  if (letters.length < 8 || upperLetters.length / letters.length < 0.75) return trimmed;

  let formatted = trimmed.toLocaleLowerCase("vi-VN");
  formatted = formatted.charAt(0).toLocaleUpperCase("vi-VN") + formatted.slice(1);
  // Capitalize after colon or em/en-dash when starting a new clause
  formatted = formatted.replace(/([:–—]\s+)([a-zà-ỹ])/g, (_, sep: string, ch: string) => sep + ch.toLocaleUpperCase("vi-VN"));
  for (const [pattern, replacement] of properNouns) {
    formatted = formatted.replace(pattern, replacement as string);
  }
  return formatted;
}
