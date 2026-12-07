import type { NextConfig } from "next";
import articles from "./content/nam-thanh-articles.json";

// The worker loads these packages from disk outside the Next.js module bundle.
const documentWorkerPackages = ["unpdf", "mammoth", "yauzl", "@xmldom/xmldom", "argparse", "base64-js", "core-util-is",
  "dingbat-to-unicode", "duck", "immediate", "inherits", "jszip", "lie", "lop", "option", "pako", "pend",
  "process-nextick-args", "setimmediate", "underscore", "util-deprecate", "xmlbuilder"];

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  agentRules: false,
  serverExternalPackages: ["exceljs", "unpdf", "mammoth", "yauzl"],
  outputFileTracingIncludes: {
    "/quan-tri/ai": ["./public/assets/organic-green.png", "./public/assets/home/organic-green-30s.mp4", "./scripts/ai-document-worker.cjs",
      ...documentWorkerPackages.map((name) => `./node_modules/${name}/**/*`)],
  },
  async redirects() {
    return [
      ...articles.map(({ slug }) => ({ source: `/${slug}`, destination: `/kien-thuc/${slug}`, permanent: true })),
      ...["kien-thuc", "tin-tuc", "thong-tin-thi-truong", "tuyen-dung"].map((topic) => ({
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
