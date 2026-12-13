import path from "node:path";
import { fileURLToPath } from "node:url";

// Browser tests never use the developer's server or local product data.
// They run against a disposable mirror of frontend/ on its own port, backed by a
// temporary data directory regenerated from the canonical CSV for every run.
// Everything the tests create or delete lives under the dedicated runtime
// directory below; its location is fixed and cannot be redirected by settings.
export const root = fileURLToPath(new URL("../..", import.meta.url));
export const runtimeDir = path.join(root, ".test-runtime");
export const dataDir = path.join(runtimeDir, "data");
export const mirrorDir = path.join(runtimeDir, "frontend");
export const resultsDir = path.join(runtimeDir, "playwright");
export const port = Number(process.env.KENT_TEST_PORT || 3100);
export const base = `http://127.0.0.1:${port}`;
export const realDataDir = path.join(root, "database/local");
// The test Django backend: its own port and SQLite file inside the fixture.
export const backendPort = Number(process.env.KENT_TEST_BACKEND_PORT || 8100);
export const backendUrl = `http://127.0.0.1:${backendPort}`;
export const backendDatabase = path.join(dataDir, "kent.sqlite3");
// Test-only service token, valid only for the isolated test backend.
export const serviceToken = "kent-isolated-test-service-token-0123456789abcdef";
export const testPaymobHmac = "kent-isolated-paymob-callback-test-only";
export const python = path.join(root, "backend/.venv/Scripts/python.exe");
export const backendEnv = () => ({
  ...process.env,
  DATABASE_URL: `sqlite:///${backendDatabase.replaceAll("\\", "/")}`,
  KENT_SERVICE_TOKEN: serviceToken,
  KENT_DEBUG: "true",
  // Never send real email from tests: messages are written as files, and
  // test accounts at example.com skip the emailed confirmation code.
  KENT_EMAIL_BACKEND: "django.core.mail.backends.filebased.EmailBackend",
  KENT_EMAIL_FILE_PATH: path.join(dataDir, "emails"),
  KENT_TEST_AUTOVERIFY_DOMAIN: "example.com",
  KENT_EMAIL_CODES: "true",
  KENT_EXTRA_EMAIL_DOMAINS: "example.com,example.org",
  EMAIL_HOST: "",
  EMAIL_HOST_USER: "",
  EMAIL_HOST_PASSWORD: "",
  PAYMOB_MODE: "disabled",
  PAYMOB_HMAC_SECRET: testPaymobHmac,
});
// The only entries the harness creates inside the runtime directory.
export const runtimeEntries = ["data", "frontend", "playwright", "unit"];
// Directories that test cleanup must never touch or overlap.
export const protectedDirs = [
  realDataDir,
  path.join(root, "migration"),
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
  if (backendPort === 8000 || backendPort === port)
    throw new Error("Port 8000 is reserved for the developer's backend.");
  if (process.env.KENT_TEST_DATA_DIR)
    throw new Error(
      "KENT_TEST_DATA_DIR is no longer supported; test data always lives in .test-runtime/data.",
    );
}
