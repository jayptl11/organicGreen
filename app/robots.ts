import type { MetadataRoute } from "next";
import { canIndex, publicSiteOrigin } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  const index = canIndex();
  const origin = publicSiteOrigin();
  return {
    rules: { userAgent: "*", allow: index ? "/" : undefined, disallow: index ? "/quan-tri/" : "/" },
    sitemap: index && origin ? new URL("/sitemap.xml", origin).href : undefined,
  };
}
