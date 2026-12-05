import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  fullyParallel: false,
  timeout: 60000,
  use: { headless: true, trace: "retain-on-failure" },
  reporter: "list",
});
