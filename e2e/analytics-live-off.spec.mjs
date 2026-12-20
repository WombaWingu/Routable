// Wiring commit 10 (the lead's "no analytics request at all" check): the env switch alone keeps usage data off. At ontheway.one's own name, by a browser that
// doesn't say it's automated (everything else lib/analytics.mjs › analyticsAllowed asks for), a build without
// NEXT_PUBLIC_ANALYTICS=on (playwright.config.mjs's first server) sends nothing, queues nothing and writes no walk log
// through a whole walk, the Feed, Profile, going back online and leaving the page. Nothing reaches the live site:
// Chromium maps the name to this machine, and every Supabase request is answered on the page or aborted (e2e/test.mjs).
import { fakeSupabase } from "./fake-supabase.mjs";
import { expect, test } from "./test.mjs";

const OFF_PORT = Number(process.env.E2E_PORT ?? 3197);
const OFF_LIVE = `http://ontheway.one:${OFF_PORT}`;
test.use({ baseURL: OFF_LIVE, timezoneId: "America/New_York", serviceWorkers: "block",
  launchOptions: { channel: "chromium", args: ["--host-resolver-rules=MAP ontheway.one 127.0.0.1", `--unsafely-treat-insecure-origin-as-secure=${OFF_LIVE}`] } });

const USAGE = /\/rest\/v1\/(rpc\/(log_events|forget_my_analytics)|analytics_installs)/;

test("without NEXT_PUBLIC_ANALYTICS=on, a whole walk and everything around it sends no request at all", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  await page.addInitScript(() => localStorage.setItem("rt2:analytics:told", "1"));  // so an open gate would send at once
  const asked = [], logged = [];
  page.on("request", request => { if (USAGE.test(request.url())) asked.push(request.url()); });
  page.on("request", request => { if (/\/rest\/v1\/walk_events/.test(request.url()) && request.method() !== "GET") logged.push(request.url()); });
  await fakeSupabase(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  await page.getByRole("button", { name: "Add Esplanade Sunset Loop to favorites" }).click();
  await page.getByRole("button", { name: "Start walk" }).click();
  for (;;) {
    const finish = page.getByRole("button", { name: "Finish the walk" });
    const here = page.getByRole("button", { name: /^I’m here$/ });
    await expect(finish.or(here)).toBeVisible();
    if (await finish.isVisible()) { await finish.click(); break; }
    await here.click();
    if (await finish.isVisible()) { await finish.click(); break; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
  await expect(page.locator(".finish-saved")).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();     // the finish's bar gives the tabs back
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  await nav.getByRole("button", { name: /^Feed/ }).click();
  await nav.getByRole("button", { name: "Profile" }).click();
  await page.locator("details.usage > summary").click();
  await page.evaluate(() => { window.dispatchEvent(new Event("online")); document.dispatchEvent(new Event("visibilitychange")); });
  await page.reload();                                              // pagehide, then a second app open
  await expect(nav.getByRole("button", { name: "Profile" })).toBeVisible();
  await page.waitForLoadState("networkidle");                        // a send the open starts would be asked by now
  expect(asked).toEqual([]);
  expect(logged).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:q"))).toBeNull();
});
