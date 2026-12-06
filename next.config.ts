import type { NextConfig } from "next";
import articles from "./content/nam-thanh-articles.json";

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  agentRules: false,
  serverExternalPackages: ["exceljs", "unpdf"],
  outputFileTracingIncludes: {
    "/quan-tri/ai": ["./public/assets/organic-green.png", "./public/assets/home/organic-green-30s.mp4"],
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
