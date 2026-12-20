import { defineConfig, devices } from "@playwright/test";

// Mock Google only: no key, no billed calls. The suite starts its own dev server on its own port and build folder and
// never reuses one already running (:3000 is the founder's, wired to the live project). That server points at a fake
// Supabase project, so the suite runs the same on every machine: e2e/test.mjs aborts every request to it unless a spec
// answers it (e2e/fake-supabase.mjs), and nothing reaches a real project.
const PORT = Number(process.env.E2E_PORT ?? 3197);
const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? "https://e2e.supabase.invalid"; // the same default as e2e/test.mjs
// A second server built with usage data on, as production is (e2e/usage.mjs opens it at ontheway.one's name, mapped to this
// machine): the only way to see the first-launch line and what's sent. Everything it asks Supabase is answered on the page.
const USAGE_PORT = Number(process.env.E2E_USAGE_PORT ?? 3198);
const server = (port, dist, env = {}) => ({
  command: `npx next dev -p ${port}`,
  url: `http://localhost:${port}`,
  reuseExistingServer: false,
  timeout: 120_000,
  env: {
    NEXT_DIST_DIR: dist,
    NEXT_PUBLIC_GOOGLE_MODE: "mock",
    NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "e2e-fake-publishable-key",
    ...env,
  },
});

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: { baseURL: `http://localhost:${PORT}`, ...devices["iPhone 13"], browserName: "chromium", trace: "retain-on-failure" },
  // the first has no NEXT_PUBLIC_ANALYTICS, as dev and preview builds don't: e2e/analytics.spec.mjs checks it sends nothing
  webServer: [server(PORT, ".next-e2e"), server(USAGE_PORT, ".next-e2e-usage", { NEXT_PUBLIC_ANALYTICS: "on" })],
});
