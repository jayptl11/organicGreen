import archive from "@/content/nam-thanh-articles.json";

export const articleCategories = {
  "kien-thuc": "Kiến thức chăn nuôi",
  "tin-tuc": "Tin tức",
  "thong-tin-thi-truong": "Thị trường",
  "tuyen-dung": "Tuyển dụng",
} as const;

export type ArticleCategory = keyof typeof articleCategories;
export const legacyArticles = archive;
const bySlug = new Map(archive.map((article) => [article.slug, article]));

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
