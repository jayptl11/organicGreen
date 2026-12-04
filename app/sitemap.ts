import type { MetadataRoute } from "next";
import { canIndex } from "@/lib/config";
import { listProducts } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = process.env.OG_SITE_URL;
  if (!origin || !canIndex()) return [];
  const fixed = ["/", "/gioi-thieu", "/san-pham", "/cong-dong", "/lien-he"].map((path) => ({ url: new URL(path, origin).href }));
  const products = (await listProducts()).map((item) => ({
    url: new URL("/san-pham/" + item.slug, origin).href,
    lastModified: item.updated_at,
  }));
  return [...fixed, ...products];
}
