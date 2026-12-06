import type { MetadataRoute } from "next";
import { canIndex } from "@/lib/config";
import { listProducts } from "@/lib/data";
import { legacyArticlePath, legacyArticles } from "@/lib/legacy-articles";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = process.env.OG_SITE_URL;
  if (!origin || !canIndex()) return [];
  const fixed = ["/", "/gioi-thieu", "/san-pham", "/kien-thuc", "/cong-dong", "/lien-he", "/tai-ve"].map((path) => ({ url: new URL(path, origin).href }));
  const products = (await listProducts()).map((item) => ({
    url: new URL("/san-pham/" + item.slug, origin).href,
    lastModified: item.updated_at,
  }));
  const articles = legacyArticles.map(({ slug, date }) => ({ url: new URL(legacyArticlePath(slug), origin).href, lastModified: date }));
  return [...fixed, ...products, ...articles];
}
