import { articleCategories, type ArticleCategory } from "./article-categories";
import { dupeKey } from "./catalog";

export const websiteCategories = {
  "thong-tin-thi-truong": articleCategories["thong-tin-thi-truong"],
  "kien-thuc": articleCategories["kien-thuc"],
  "tuyen-dung": articleCategories["tuyen-dung"],
} satisfies Partial<Record<ArticleCategory, string>>;

export const websiteArticleStatuses = { draft: "Nháp", published: "Đã xuất bản", hidden: "Đã ẩn" } as const;
export type WebsiteCategory = keyof typeof websiteCategories;
export type WebsiteArticleStatus = keyof typeof websiteArticleStatuses;
export type WebsiteArticleFields = { category: WebsiteCategory; title: string; excerpt: string; image: string | null; body: string };
export type WebsiteArticle = WebsiteArticleFields & {
  id: string; slug: string; status: WebsiteArticleStatus; legacy: boolean; published_at: string | null; updated_at: string; revision: number;
};
export type WebsiteArticleCard = Pick<WebsiteArticle, "id" | "slug" | "category" | "title" | "excerpt" | "image" | "published_at" | "legacy">;
export type AdminWebsiteArticleRow = Pick<WebsiteArticle, "id" | "slug" | "category" | "title" | "excerpt" | "image" | "status" | "updated_at" | "revision">;

export const websiteArticlePageSize = 12;
export const websiteArticleImageBucket = "website-article-images";
export const websiteArticleImageFile = /^[a-f0-9-]{36}\.(jpg|png|webp)$/;
export const websiteArticleSlug = /^[a-z0-9][a-z0-9-]{0,159}$/;

export function websiteArticlePath(slug: string) {
  return `/kien-thuc/${slug}`;
}

export function articleImagePath(id: string, file: string) {
  return `/kien-thuc/anh/${id}/${file}`;
}

export function websiteArticleTitleSlug(title: string) {
  const slug = dupeKey(title).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120).replace(/-$/, "");
  return slug === "anh" ? "bai-viet-anh" : slug || "bai-viet";
}
