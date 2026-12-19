import { defineConfig, devices } from "@playwright/test";

// Mock Google only (npm run dev): no key, no billed calls.
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: { baseURL: "http://localhost:3000", ...devices["iPhone 13"], browserName: "chromium", trace: "retain-on-failure" },
  webServer: { command: "npm run dev", url: "http://localhost:3000", reuseExistingServer: true, timeout: 120_000 },
});
