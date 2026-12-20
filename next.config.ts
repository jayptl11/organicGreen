import type { NextConfig } from "next";
import articles from "./content/nam-thanh-articles.json";

// The worker loads these packages from disk outside the Next.js module bundle.
const documentWorkerPackages = ["unpdf", "mammoth", "yauzl", "@xmldom/xmldom", "argparse", "base64-js", "core-util-is",
  "dingbat-to-unicode", "duck", "immediate", "inherits", "jszip", "lie", "lop", "option", "pako", "pend",
  "process-nextick-args", "setimmediate", "underscore", "util-deprecate", "xmlbuilder"];

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;
const storageHost = supabase?.hostname.replace(/\.supabase\.co$/, ".storage.supabase.co");
const restrictions = "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'";
const scriptSrc = process.env.NODE_ENV === "development" ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self' 'unsafe-inline'";
const contentPolicy = ["default-src 'self'", scriptSrc, "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:", "media-src 'self' blob: https:", "font-src 'self'", "frame-src 'none'",
  `connect-src 'self' ${supabase?.origin ?? ""} ${storageHost ? `https://${storageHost}` : ""}`.trim(), restrictions].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  agentRules: false,
  images: {
    remotePatterns: supabase?.protocol === "https:" ? [new URL("/storage/v1/object/public/product-images/**", supabase)] : [],
    minimumCacheTTL: 86400,
  },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "Content-Security-Policy", value: contentPolicy },
      ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
    ] }, {
      source: "/assets/home/:asset(organic-green-30s-480p\\.mp4|organic-green-30s-720p\\.mp4|organic-green-35s-poster\\.webp)",
      has: [{ type: "query", key: "v", value: "1" }],
      headers: [
        { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        { key: "CDN-Cache-Control", value: "public, max-age=31536000, immutable" },
      ],
    }];
  },
  serverExternalPackages: ["exceljs", "unpdf", "mammoth", "yauzl"],
  outputFileTracingIncludes: {
    "/quan-tri/ai": ["./public/assets/organic-green.png", "./public/assets/home/organic-green-30s.mp4",
      "./public/assets/home/organic-green-30s-480p.mp4",
      "./scripts/ai-document-worker.cjs", "./scripts/validate-zip.cjs",
      ...documentWorkerPackages.map((name) => `./node_modules/${name}/**/*`)],
  },
  async redirects() {
    return [
      { source: "/tuyen-dung", destination: "/kien-thuc?muc=tuyen-dung", permanent: true },
      ...articles.map(({ slug }) => ({ source: `/${slug}`, destination: `/kien-thuc/${slug}`, permanent: true })),
      { source: "/category/tin-tuc", destination: "/kien-thuc?muc=kien-thuc", permanent: true },
      ...["kien-thuc", "thong-tin-thi-truong", "tuyen-dung"].map((topic) => ({
        source: `/category/${topic}`, destination: `/kien-thuc?muc=${topic}`, permanent: true,
      })),
      { source: "/trang-chu-2", destination: "/", permanent: true },
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: process.env.OG_LOCAL_DEMO === "1" ? "6mb" : "4mb" },
    ...(process.env.OG_LOCAL_DEMO === "1" ? { proxyClientMaxBodySize: "51mb" } : {}),
  },
};

export default config;
