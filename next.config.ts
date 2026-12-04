import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  agentRules: false,
  serverExternalPackages: ["exceljs"],
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default config;
