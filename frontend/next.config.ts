import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import type { NextConfig } from "next";

// One .env for the whole project, in backend/ (ignored by Git), shared with
// the Django backend. A variable already set in the real
// environment always wins, so servers and isolated test runs keep their own.
const sharedEnv = path.resolve(process.cwd(), "..", "backend", ".env");
if (existsSync(sharedEnv)) {
  for (const [key, value] of Object.entries(
    parseEnv(readFileSync(sharedEnv, "utf8")),
  )) {
    // An empty value means "not set": keep the defaults.
    if (value && process.env[key] === undefined) process.env[key] = value;
  }
}

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["sanitize-html", "cheerio"],
  devIndicators: false,
};
export default config;
