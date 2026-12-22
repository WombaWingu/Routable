import { defineConfig, devices } from "@playwright/test";

// Mock Google only: no key, no billed calls. The suite starts its own dev server on its own port and build folder and
// never reuses one already running (:3000 is the founder's, wired to the live project). That server points at a fake
// Supabase project, so the suite runs the same on every machine: e2e/test.mjs aborts every request to it unless a spec
// answers it (e2e/fake-supabase.mjs), and nothing reaches a real project.
const PORT = Number(process.env.E2E_PORT ?? 3197);
const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? "https://e2e.supabase.invalid"; // the same default as e2e/test.mjs
// A second server built with usage data on, as production is (e2e/usage.mjs opens it at ontheway.one's name, mapped to this
// machine): the only way to see the first-launch line and what's sent. Everything it asks Supabase is answered on the page.
const USAGE_PORT = Number(process.env.E2E_USAGE_PORT ?? PORT + 1);
const server = (port, dist, flags = {}) => ({
  command: `npx next dev -p ${port}`,
  url: `http://localhost:${port}`,
  reuseExistingServer: false,
  timeout: 120_000,
  env: { NEXT_DIST_DIR: dist, NEXT_PUBLIC_GOOGLE_MODE: "mock", NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "e2e-fake-publishable-key", ...flags },
});

const LIVE = { NEXT_PUBLIC_LOBBIES: "on", NEXT_PUBLIC_SHARE_PHOTOS: "on", NEXT_PUBLIC_EVENTS: "on", NEXT_PUBLIC_SOCIAL: "on",
  // every build with a switch that's still off in production: run before that switch goes on
  ...(process.env.E2E_ITEM_SYNC === "on" && { NEXT_PUBLIC_ITEM_SYNC: "on" }), ...(process.env.E2E_RECOMMENDER === "on" && { NEXT_PUBLIC_RECOMMENDER: "on" }) };

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: { baseURL: `http://localhost:${PORT}`, ...devices["iPhone 13"], browserName: "chromium", trace: "retain-on-failure" },
  // Six builds of the app: the one everything else is tested on has the switches production has today (friends' walks,
  // photos on shares, events; checked 20 Dec 2026) and sends no usage data (e2e/analytics.spec.mjs); a second sends it; and
  // "social" (its own port and build folder) has the social features on too, over the real migrations (e2e/social-db.mjs);
  // "items" saves one record per walk (NEXT_PUBLIC_ITEM_SYNC, off in production until its migration is live), over them too.
  // "picks" suggests walks with the founder's algorithm (NEXT_PUBLIC_RECOMMENDER, off in production until its numbers are looked over).
  // "map" shows production's Google map with a made-up key: the spec answers for Google (e2e/fake-google-map.js).
  projects: [
    { name: "app", testIgnore: /(social|items|live-map|recommender)\.spec/ },
    { name: "social", testMatch: /social\.spec/, use: { baseURL: `http://localhost:${PORT + 2}` } },
    { name: "items", testMatch: /items\.spec/, use: { baseURL: `http://localhost:${PORT + 3}` } },
    { name: "map", testMatch: /live-map\.spec/, use: { baseURL: `http://localhost:${PORT + 4}` } },
    { name: "picks", testMatch: /recommender\.spec/, use: { baseURL: `http://localhost:${PORT + 5}` } },
  ],
  webServer: [server(PORT, ".next-e2e", LIVE), server(USAGE_PORT, ".next-e2e-usage", { ...LIVE, NEXT_PUBLIC_ANALYTICS: "on" }),
    server(PORT + 2, ".next-e2e-social", LIVE), server(PORT + 3, ".next-e2e-items", { ...LIVE, NEXT_PUBLIC_ITEM_SYNC: "on", NEXT_PUBLIC_KEEP_PHOTOS: "on", NEXT_PUBLIC_RECOMMENDER: "on" }),
    server(PORT + 4, ".next-e2e-map", { ...LIVE, NEXT_PUBLIC_GOOGLE_MODE: "live", NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: "not-a-real-key" }),
    server(PORT + 5, ".next-e2e-picks", { ...LIVE, NEXT_PUBLIC_RECOMMENDER: "on" })],
});
