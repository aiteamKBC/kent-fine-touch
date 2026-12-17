import path from "node:path";
import { fileURLToPath } from "node:url";

// Browser tests never use the developer's server or local product data.
// They run against Django serving a fresh build of the React app (frontend/) on its
// own port, backed by a temporary data directory and SQLite database
// regenerated from the canonical CSV for every run.
// Everything the tests create or delete lives under the dedicated runtime
// directory below; its location is fixed and cannot be redirected by settings.
export const root = fileURLToPath(new URL("../..", import.meta.url));
export const runtimeDir = path.join(root, ".test-runtime");
export const dataDir = path.join(runtimeDir, "data");
export const webDir = path.join(runtimeDir, "web");
export const resultsDir = path.join(runtimeDir, "playwright");
export const port = Number(process.env.KENT_TEST_PORT || 3100);
export const base = `http://127.0.0.1:${port}`;
export const realDataDir = path.join(root, "database/local");
// Django serves the whole test site (pages, API, files) on the test port,
// with its own SQLite file inside the fixture.
export const backendPort = port;
export const backendUrl = base;
export const backendDatabase = path.join(dataDir, "kent.sqlite3");
export const testPaymobHmac = "kent-isolated-paymob-callback-test-only";
export const python = path.join(root, "backend/.venv/Scripts/python.exe");
export const backendEnv = () => ({
  ...process.env,
  DATABASE_URL: `sqlite:///${backendDatabase.replaceAll("\\", "/")}`,
  KENT_DATA_DIR: dataDir,
  KENT_WEB_DIST: webDir,
  KENT_SERVE_WEB_BUILD: "1",
  KENT_DEBUG: "true",
  // Never send real email from tests: messages are written as files, and
  // test accounts at example.com skip the emailed confirmation code.
  KENT_EMAIL_BACKEND: "django.core.mail.backends.filebased.EmailBackend",
  KENT_EMAIL_FILE_PATH: path.join(dataDir, "emails"),
  KENT_TEST_AUTOVERIFY_DOMAIN: "example.com",
  // Every browser test signs in from 127.0.0.1; Django tests cover the limits.
  KENT_RATE_LIMITS: "off",
  KENT_EMAIL_CODES: "true",
  KENT_EXTRA_EMAIL_DOMAINS: "example.com,example.org",
  EMAIL_HOST: "",
  // Never the owner's live site address or Google keys from backend/.env.
  // The test origin from playwright.config.ts, never the live one.
  KENT_SITE_URL: process.env.KENT_SITE_URL ?? "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  EMAIL_HOST_USER: "",
  EMAIL_HOST_PASSWORD: "",
  PAYMOB_MODE: "disabled",
  PAYMOB_HMAC_SECRET: testPaymobHmac,
});
// The only entries the harness creates inside the runtime directory.
export const runtimeEntries = ["data", "web", "playwright", "unit"];
// Directories that test cleanup must never touch or overlap.
export const protectedDirs = [
  realDataDir,
  path.join(root, "migration"),
  path.join(root, "database", "media"),
  path.join(root, "backend"),
  path.join(root, "frontend"),
  path.join(root, "assets"),
  path.join(root, "tests"),
  path.join(root, ".git"),
];

export function assertIsolated() {
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error(`Invalid test port: ${process.env.KENT_TEST_PORT}`);
  if (port === 3000)
    throw new Error("Port 3000 is reserved for the developer's server.");
  if (port === 8000)
    throw new Error("Port 8000 is reserved for the developer's backend.");
  if (process.env.KENT_TEST_DATA_DIR)
    throw new Error(
      "KENT_TEST_DATA_DIR is no longer supported; test data always lives in .test-runtime/data.",
    );
}
