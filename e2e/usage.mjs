// A page the analytics client takes for production (lib/analytics.mjs › analyticsAllowed): the server built with
// NEXT_PUBLIC_ANALYTICS=on (playwright.config.mjs), opened at ontheway.one's own name, by a browser that doesn't say it's
// automated. Nothing reaches the live site: Chromium maps the name to this machine (--host-resolver-rules), and every
// Supabase request is answered on the page or aborted (e2e/test.mjs). A spec calls test.use(usagePage) at its top.
import { fakeSupabase } from "./fake-supabase.mjs";
import { test as base, expect } from "./test.mjs";

export const USAGE_PORT = Number(process.env.E2E_USAGE_PORT ?? Number(process.env.E2E_PORT ?? 3197) + 1);
const LIVE = `http://ontheway.one:${USAGE_PORT}`;
export const usagePage = {
  baseURL: LIVE,
  timezoneId: "America/New_York",
  serviceWorkers: "block",
  // the name stays on this machine; http there counts as secure, as https://ontheway.one is (crypto.randomUUID needs it).
  // Chromium's own headless mode: the headless shell ignores the secure-origin switch
  // no other name resolves, so a page a spec opens itself (browser.newContext) can't load real map tiles either
  launchOptions: { channel: "chromium", args: ["--host-resolver-rules=MAP ontheway.one 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1",
    `--unsafely-treat-insecure-origin-as-secure=${LIVE}`] },
};
export const SENTENCE = "ontheway sends its team usage data, like which walks you finish. You can turn that off in Settings.";

export const test = base.extend({
  page: async ({ page }, use) => {
    // Playwright says it drives the browser (navigator.webdriver), which the client rightly takes for a robot
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
    await use(page);
  },
});

/**
 * The fake Supabase with usage data answered as the database does: log_events takes every event (or fails with
 * `server.status`, or as if offline with `server.offline`), forget_my_analytics answers its count. `sent` lists every
 * event that landed, `erases` every erase asked for.
 */
export async function usageServer(page, options = {}) {
  const server = { sent: [], calls: [], erases: [], offline: false, status: null, eraseStatus: null, eraseHang: null };
  const sb = await fakeSupabase(page, options);
  await page.route(/\/rest\/v1\/rpc\/(log_events|forget_my_analytics)$/, async route => {
    const name = new URL(route.request().url()).pathname.split("/").at(-1);
    if (server.offline) return route.abort("internetdisconnected");
    if (name === "forget_my_analytics") {
      server.erases.push(JSON.parse(route.request().postData() || "{}"));
      if (server.eraseHang) await server.eraseHang;
      if (server.eraseStatus) return route.fulfill({ status: server.eraseStatus, contentType: "application/json", body: "{}" });
      return route.fulfill({ status: 200, contentType: "application/json", body: "0" });
    }
    if (server.status) return route.fulfill({ status: server.status, contentType: "application/json", body: "{}" });
    const { events } = JSON.parse(route.request().postData() || "{}");
    // a visitor's batch carries the publishable key as its token; a session's, its own JWT
    server.calls.push({ names: events.map(event => event.name), withKey: /e2e-fake-publishable-key$/.test(route.request().headers().authorization ?? "") });
    server.sent.push(...events);
    route.fulfill({ status: 200, contentType: "application/json",
      body: JSON.stringify({ inserted: events.length, ignored: 0, invalid: 0, capped: 0, needs_session: 0 }) });
  });
  return { ...sb, server, names: () => server.sent.map(event => event.name) };
}

/** Scrolls so `fraction` of the first `selector` is above the tab bar, without the sheet's snap; answers the fraction it got. */
export const above = (page, selector, fraction) => page.evaluate(([selector, fraction]) => {
  document.documentElement.style.scrollSnapType = "none";
  const tabs = document.querySelector(".bottom-nav").getBoundingClientRect().top, box = () => document.querySelector(selector).getBoundingClientRect();
  window.scrollBy({ top: box().top - (tabs - fraction * box().height), behavior: "instant" });
  return (tabs - box().top) / box().height;
}, [selector, fraction]);

/**
 * Scrolls the sheet with the wheel, as a finger would, until the first walk card is wholly above the tab bar: the walk
 * list is seen once a third of a walk card has been on screen for a second (review S-2 and W-2; QA C1), and at the
 * sheet's rest they are below Right now. Snap is off from here on, as under a held finger: at 390×844 it can take each
 * wheel step back to the sheet's rest.
 */
export async function seeWalks(page) {
  const card = page.locator(".route-cards > li").first();
  await expect(card).toBeAttached();
  await page.evaluate(() => { document.documentElement.style.scrollSnapType = "none"; });
  for (let step = 0; step < 40; step++) {
    const { done, x, y } = await card.evaluate(el => {
      if (!el.isConnected) return { done: false };                      // re-rendered as it was read: read the new one
      const tabs = document.querySelector(".bottom-nav")?.getBoundingClientRect(), bottom = tabs && tabs.top > innerHeight / 2 ? tabs.top : innerHeight;
      const box = el.getBoundingClientRect(), sheet = (el.closest(".bottom-sheet") ?? document.body).getBoundingClientRect();
      return { done: box.top >= 0 && box.bottom <= bottom, x: sheet.left + sheet.width / 2, y: (Math.max(sheet.top, 0) + Math.min(sheet.bottom, bottom)) / 2 };
    });
    if (done) return;
    if (x === undefined) continue;
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(60);
  }
  throw new Error("the first walk card never came above the tab bar");
}

/** The first-launch line counts as seen in this browser, for specs about something else. */
/** When the line was first on screen and when the first usage data left, both timed in the page: on a busy computer a test
 *  can be a second late in seeing the line itself. Call before the page opens; the answer is a function that reads them. */
export async function timeTheLine(page) {
  await page.addInitScript(sentence => { const { fetch } = window; window.__shown = window.__sent = null;
    new MutationObserver(() => { if (window.__shown === null && document.querySelector(".usage-notice")?.textContent.includes(sentence)) window.__shown = performance.now(); }).observe(document, { childList: true, subtree: true });
    window.fetch = (...all) => { if (/log_events|analytics_installs/.test(all[0]?.url ?? all[0])) window.__sent ??= performance.now(); return fetch(...all); }; }, SENTENCE);
  return () => page.evaluate(() => ({ shown: window.__shown, sent: window.__sent }));
}
export const alreadyTold = page => page.addInitScript(() => localStorage.setItem("rt2:analytics:told", "1"));

export { expect };
