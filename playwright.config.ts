import { defineConfig } from "@playwright/test";
import { base, resultsDir } from "./tests/support/isolated";
// Browser tests start their own isolated server (see tests/support/isolated-server.ts).
// They never reuse the developer's server on port 3000 or its local product data.
// Playwright clears its output directory on every run, so that directory is kept
// inside the dedicated .test-runtime folder as well.
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  outputDir: resultsDir,
  workers: 1,
  fullyParallel: false,
  timeout: 60000,
  use: { headless: true, trace: "retain-on-failure" },
  reporter: "list",
  webServer: {
    // Test-only origin. Deliberate opt-ins verify the pre-launch runtime lock.
    env: {
      KENT_SITE_URL: "https://seo.example.test",
      KENT_SEO_INDEXING: "true",
      KENT_SEO_OFFERS_ENABLED: "true",
    },
    command:
      "node node_modules/tsx/dist/cli.mjs tests/support/isolated-server.ts",
    url: `${base}/api/catalog`,
    reuseExistingServer: false,
    timeout: 300000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
