import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  expect: {
    timeout: 10000,
  },
  reporter: "list",
  outputDir: "./test-results/gv41",
  use: {
    baseURL: process.env.QA_FRONTEND_URL,
    browserName: "chromium",
    headless: true,
    screenshot: "only-on-failure",
    trace: "off",
    actionTimeout: 10000,
  },
});
