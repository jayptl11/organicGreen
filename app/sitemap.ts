import type { MetadataRoute } from "next";
import { canIndex, publicSiteOrigin } from "@/lib/config";
import { communityFeed } from "@/lib/community-data";
import { postPath } from "@/lib/community";
import { listProducts } from "@/lib/data";
import { websiteArticlesForSitemap } from "@/lib/website-article-data";
import { websiteArticlePath } from "@/lib/website-article";

export const dynamic = "force-dynamic";

async function communityPostsForSitemap() {
  const entries: { slug: string; published_at: string | null }[] = [];
  const pageSize = 30;
  for (let page = 0; page < 10; page++) {
    const batch = await communityFeed({ offset: page * pageSize, limit: pageSize }).catch(() => []);
    if (!batch.length) break;
    entries.push(...batch.map(({ slug, published_at }) => ({ slug, published_at })));
    if (batch.length < pageSize) break;
  }
  return entries;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = publicSiteOrigin();
  if (!origin || !canIndex()) return [];
  const fixed = ["/", "/gioi-thieu", "/san-pham", "/kien-thuc", "/cong-dong", "/lien-he", "/tai-ve", "/chinh-sach-bao-mat"]
    .map((path) => ({ url: new URL(path, origin).href }));
  const [visibleProducts, visibleArticles, visibleCommunity] = await Promise.all([
    listProducts(),
    websiteArticlesForSitemap(),
    communityPostsForSitemap(),
  ]);
  const products = visibleProducts.map((item) => ({
    url: new URL("/san-pham/" + item.slug, origin).href,
    lastModified: item.updated_at,
  }));
  const articles = visibleArticles.map(({ slug, updated_at }) => ({ url: new URL(websiteArticlePath(slug), origin).href, lastModified: updated_at }));
  const community = visibleCommunity.map(({ slug, published_at }) => ({
    url: new URL(postPath(slug), origin).href,
    ...(published_at ? { lastModified: published_at } : {}),
  }));
  return [...fixed, ...products, ...articles, ...community];
}
