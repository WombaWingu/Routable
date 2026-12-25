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

const LIVE = { NEXT_PUBLIC_LOBBIES: "on", NEXT_PUBLIC_SHARE_PHOTOS: "on", NEXT_PUBLIC_EVENTS: "on", NEXT_PUBLIC_SOCIAL: "on", NEXT_PUBLIC_RECOMMENDER: "on",
  // E2E_CITY=off runs everything without what went on last (25 Dec 2026), as after taking its lines out again
  ...(process.env.E2E_CITY !== "off" && { NEXT_PUBLIC_PLACES_LAYER: "on", NEXT_PUBLIC_OPEN_PLACES: "checked", NEXT_PUBLIC_LIVING_CITY: "on", NEXT_PUBLIC_EVENT_PLANS: "on" }),
  // every build with a switch that's still off in production: run before that switch goes on
  ...(process.env.E2E_ITEM_SYNC === "on" && { NEXT_PUBLIC_ITEM_SYNC: "on" }) };
const CITY = { ...LIVE, NEXT_PUBLIC_PLACES_LAYER: "on", NEXT_PUBLIC_OPEN_PLACES: "preview", NEXT_PUBLIC_LIVING_CITY: "on", NEXT_PUBLIC_EVENT_PLANS: "on" };
// E2E_ONLY=city,citymap runs those projects and starts only their servers: the slow part of a short run is the servers it doesn't need
const only = process.env.E2E_ONLY?.split(","), wanted = name => !only || only.includes(name);

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: { baseURL: `http://localhost:${PORT}`, ...devices["iPhone 13"], browserName: "chromium", trace: "retain-on-failure" },
  // Seven builds of the app: the one everything else is tested on has the switches in .env.production (friends' walks,
  // photos on shares, events, the founder's algorithm, your Boston as lights, places on the map) and sends no usage data (e2e/analytics.spec.mjs); a second sends it; and
  // "social" (its own port and build folder) has the social features on too, over the real migrations (e2e/social-db.mjs);
  // "items" saves one record per walk (NEXT_PUBLIC_ITEM_SYNC, off in production until its migration is live), over them too.
  // "map" shows production's Google map with a made-up key: the spec answers for Google (e2e/fake-google-map.js).
  // "city" also suggests places nobody has checked yet, which no release may; "citymap" has only the places on the map, on Google's: each switch has to
  // work without the others.
  projects: [
    { name: "app", testIgnore: /(social|items|live-map|city|citymap)\.spec/ },
    { name: "social", testMatch: /social\.spec/, use: { baseURL: `http://localhost:${PORT + 2}` } },
    { name: "items", testMatch: /items\.spec/, use: { baseURL: `http://localhost:${PORT + 3}` } },
    { name: "map", testMatch: /live-map\.spec/, use: { baseURL: `http://localhost:${PORT + 4}` } },
    { name: "city", testMatch: /city\.spec/, use: { baseURL: `http://localhost:${PORT + 5}` } },
    { name: "citymap", testMatch: /citymap\.spec/, use: { baseURL: `http://localhost:${PORT + 6}` } },
  ].filter(({ name }) => wanted(name)),
  webServer: [["app", server(PORT, ".next-e2e", LIVE)], ["app", server(USAGE_PORT, ".next-e2e-usage", { ...LIVE, NEXT_PUBLIC_ANALYTICS: "on" })],
    ["social", server(PORT + 2, ".next-e2e-social", LIVE)], ["items", server(PORT + 3, ".next-e2e-items", { ...LIVE, NEXT_PUBLIC_ITEM_SYNC: "on", NEXT_PUBLIC_KEEP_PHOTOS: "on" })],
    ["map", server(PORT + 4, ".next-e2e-map", { ...LIVE, NEXT_PUBLIC_GOOGLE_MODE: "live", NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: "not-a-real-key" })],
    ["city", server(PORT + 5, ".next-e2e-city", CITY)], ["citymap", server(PORT + 6, ".next-e2e-citymap", { ...LIVE, NEXT_PUBLIC_PLACES_LAYER: "on", NEXT_PUBLIC_OPEN_PLACES: "", NEXT_PUBLIC_LIVING_CITY: "", NEXT_PUBLIC_EVENT_PLANS: "", NEXT_PUBLIC_GOOGLE_MODE: "live", NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: "not-a-real-key" })],
  ].filter(([name]) => wanted(name)).map(([, server]) => server),
});
