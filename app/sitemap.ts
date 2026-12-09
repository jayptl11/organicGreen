import type { MetadataRoute } from "next";
import { canIndex } from "@/lib/config";
import { listProducts } from "@/lib/data";
import { websiteArticlesForSitemap } from "@/lib/website-article-data";
import { websiteArticlePath } from "@/lib/website-article";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = process.env.OG_SITE_URL;
  if (!origin || !canIndex()) return [];
  const fixed = ["/", "/gioi-thieu", "/san-pham", "/kien-thuc", "/cong-dong", "/lien-he", "/tai-ve"].map((path) => ({ url: new URL(path, origin).href }));
  const [visibleProducts, visibleArticles] = await Promise.all([listProducts(), websiteArticlesForSitemap()]);
  const products = visibleProducts.map((item) => ({
    url: new URL("/san-pham/" + item.slug, origin).href,
    lastModified: item.updated_at,
  }));
  const articles = visibleArticles.map(({ slug, updated_at }) => ({ url: new URL(websiteArticlePath(slug), origin).href, lastModified: updated_at }));
  return [...fixed, ...products, ...articles];
}
