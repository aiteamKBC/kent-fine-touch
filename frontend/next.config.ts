import type { NextConfig } from "next";
const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["sanitize-html", "cheerio"],
  devIndicators: false,
};
export default config;
