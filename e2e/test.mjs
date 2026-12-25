// Every e2e test runs offline from the real Supabase project: no anonymous sign-ins, walk logs or rows created there.
// playwright.config.mjs points its own server at a fake project (e2e.supabase.invalid); requests to it, or to any
// supabase.co host, are aborted here unless a spec answers them (e2e/fake-supabase.mjs). Google is already the mock.
import { test as base, expect } from "@playwright/test";
import { createItemStore } from "../lib/item-store.mjs";
export const SUPABASE = /supabase\.(co|invalid)/;
// the fake project playwright.config.mjs gives its server (E2E_SUPABASE_URL lets a run point at another fake)
export const FAKE_SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? "https://e2e.supabase.invalid";
// The page's clock is pinned to a Saturday at noon in Boston, so what's open and what's suggested is the same at any
// hour (walks and stops have opening hours by weekday). It's the next such noon, never earlier than now, so a token a
// spec makes expire "now" is expired for the page too; the fake's tokens last longer than that (fake-supabase.mjs).
export const PAGE_NOW = nextBostonSaturdayNoon(new Date());
/** The pinned Saturday at a Boston hour, from its date: right whatever hour PAGE_NOW is. */
export const saturdayAt = hour => bostonHour(new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(PAGE_NOW), hour);
function bostonHour(ymd, hour) { // EST or EDT: the one whose clock reads that hour in Boston
  return ["-05:00", "-04:00"].map(offset => new Date(`${ymd}T${String(hour).padStart(2, "0")}:00:00${offset}`))
    .find(date => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(date)) === hour);
}
export function nextBostonSaturdayNoon(now) {
  for (let day = 0; day < 8; day++) {
    const date = new Date(now.getTime() + day * 86_400_000);
    const [weekday, ymd] = [{ weekday: "short" }, { year: "numeric", month: "2-digit", day: "2-digit" }]
      .map(part => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", ...part }).format(date));
    if (weekday !== "Sat") continue;
    const noon = bostonHour(ymd, 12);
    if (noon >= now) return noon;
  }
  throw new Error("no Saturday noon within a week"); // unreachable
}
/** Only the date stands still. page.clock would also replace the browser's frames, timers and the time an event carries
 *  with its own, and then what the app does "before the next paint" comes after it (1 frame in 60, measured). */
export const pinDate = page => page.addInitScript(now => {
  globalThis.Date = new Proxy(Date, { construct: (Real, given) => new Real(...given.length ? given : [now]), get: (Real, key) => key === "now" ? () => now : Real[key] });
}, PAGE_NOW.getTime());
// Map tiles are answered here too: OpenStreetMap's volunteer-run server started refusing this many runs (HTTP 429), and
// the map then says its tiles are unavailable. Only a run that refreshes the tracked screenshots loads real ones.
const TILES = /^https:\/\/(tile\.openstreetmap\.org|basemaps\.cartocdn\.com)\//;
const TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN48ewhAAVpArB44nOfAAAAAElFTkSuQmCC", "base64"); // one light grey pixel
// ontheway.one with a port is this machine too, for the specs that open it (e2e/usage.mjs maps the name); the live site has none
const LOCAL = /^(localhost|127\.0\.0\.1)(:\d+)?$|^ontheway\.one:\d+$/;
async function offline(page) {
  await pinDate(page);
  // refused first, so a route added later (the ones below, or a spec's) still answers: nothing but this machine is asked
  await page.route(url => Boolean(url.host) && !LOCAL.test(url.host) && !(process.env.UPDATE_SHOTS && TILES.test(url.href)), route => route.abort());
  await page.route(SUPABASE, route => route.abort());
  await page.routeWebSocket(SUPABASE, ws => ws.close());
  if (!process.env.UPDATE_SHOTS) await page.route(TILES, route => route.fulfill({ contentType: "image/png", body: TILE }));
  return page;
}
export const test = base.extend({ page: async ({ page }, use) => use(await offline(page)) });
/** A second tab of the same browser, set up like the first. */
export const secondTab = async context => offline(await context.newPage());
/** The build under test keeps one record per walk (E2E_ITEM_SYNC=on): the same specs, asked of the way it saves. */
export const ITEMS = process.env.E2E_ITEM_SYNC === "on";
/** The build under test is the live one, with your Boston as lights (E2E_CITY=off leaves it out). Then Me has your Boston as lights where the drawn map was; what's theirs is in e2e/living-city.city.spec.mjs. */
export const CITY = process.env.E2E_CITY !== "off";
/** What this browser keeps for whoever is using it, in the shape the app reads, on either build. */
export async function keptHere(page) {
  const here = await page.evaluate(() => ({ ...localStorage }));
  if (!ITEMS) return JSON.parse(here["routable-profile"] ?? "null") ?? {};
  const user = JSON.parse(Object.entries(here).find(([key]) => /^sb-.+-auth-token$/.test(key))?.[1] ?? "null")?.user;
  const owner = user && !user.is_anonymous ? user.id : "guest", keys = Object.keys(here);
  const store = createItemStore({ owner, storage: { length: keys.length, key: i => keys[i], getItem: key => here[key] ?? null } });
  const removed = store.entries().filter(([, record]) => record.d).map(([key]) => key.replace(/^(walk|custom|event):/, "")); // as the one row names them
  return { ...store.load().view, removed, ...(owner !== "guest" && { owner }) };
}
/** Whether an element's words can be read where they are: on screen, with nothing (the tab bar, say) over either end. */
export const readable = locator => locator.evaluate(el => {
  const range = document.createRange();
  range.selectNodeContents(el);
  return [...range.getClientRects()].filter(box => box.width > 4).every(box => [box.left + 2, box.right - 2].every(x =>
    el.contains(document.elementFromPoint(x, box.top + box.height / 2))));
});
export { expect };
// Evidence screenshots go to test-results/shots (ignored); UPDATE_SHOTS=1 npm run e2e refreshes the tracked ones in
// docs/reviews/shots, so a plain run never rewrites files under version control.
export const shotPath = name => `${process.env.UPDATE_SHOTS ? "docs/reviews/shots" : "test-results/shots"}/${name}`;
