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

// Live site (KENT_MEDIA_STORAGE=supabase, never in tests): product photos
// imported from Shopify are not deployed with the site but kept in Supabase
// Storage, so /media/<file> sends the browser there. Mirrors
// supabaseConfig() in src/lib/media/storage.ts; read when the site is built.
const supabaseMedia =
  process.env.KENT_MEDIA_STORAGE === "supabase" &&
  !process.env.KENT_DATA_DIR &&
  process.env.KENT_SUPABASE_URL
    ? `${process.env.KENT_SUPABASE_URL.replace(/\/+$/, "")}/storage/v1/object/public/product-images/media`
    : null;

const config: NextConfig = {
  async redirects() {
    return supabaseMedia
      ? [
          {
            source: "/media/:file([a-f0-9]+\\.(?:jpg|png|webp|gif|avif))",
            destination: `${supabaseMedia}/:file`,
            permanent: false,
          },
        ]
      : [];
  },
  poweredByHeader: false,
  serverExternalPackages: ["sanitize-html", "cheerio"],
  devIndicators: false,
};
export default config;
