import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  agentRules: false,
  serverExternalPackages: ["exceljs"],
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
    ...(process.env.OG_LOCAL_DEMO === "1" ? { proxyClientMaxBodySize: "51mb" } : {}),
  },
};

export default config;
