import { test, expect } from "./test.mjs";
import { bring, frames, standInForGoogle, steps, still, tap } from "./frames.mjs";

// The live map (app/google-boston-map.jsx), which production shows: what the app asks of it, with a stand-in in Google's
// place (e2e/fake-google-map.js). Its own server runs in live mode with a made-up key; nothing reaches Google. How the
// real map moves can't be seen here.
test.describe.configure({ mode: "parallel" });
test.beforeEach(async ({ page }) => {
  await standInForGoogle(page);
  await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
});
const button = (page, name) => page.getByRole("button", { name, exact: true });
/** The map has drawn and come to rest, and every camera call from here on is noted, with the view it leads to. */
async function ready(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => window.__map?.live?.items.size > 3);
  await still(page);
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    window.__camera = [];
    for (const name of ["fitBounds", "setZoom", "setCenter", "panTo", "panBy", "moveCamera"]) {
      const was = google.maps.Map.prototype[name];
      google.maps.Map.prototype[name] = function (...args) { was.apply(this, args); const c = this.getCenter(); window.__camera.push(`${name} z${this.z} ${c.lat().toFixed(4)},${c.lng().toFixed(4)}`); };
    }
  });
}
const camera = async (page, wait = 700) => { await page.waitForTimeout(wait); return page.evaluate(() => window.__camera.splice(0)); };
const view = page => page.evaluate(() => { const map = window.__map.live, c = map.getCenter(); return `z${map.z} ${c.lat().toFixed(4)},${c.lng().toFixed(4)}`; });
const move = page => page.evaluate(() => { const map = window.__map.live; map.setZoom(16); map.setCenter({ lat: 42.3655, lng: -71.0545 }); });
async function open(page, nth) {
  const card = page.locator(".route-card").nth(nth);
  await bring(card);
  await tap(card);
  await expect(button(page, "Start walk")).toBeVisible();
  await still(page);
}

test("opening a walk shows one view of it, from its first frame to its last", async ({ page }) => {
  await ready(page, "/");
  const card = page.locator(".route-card").nth(35);
  await bring(card);
  const views = steps(await frames(page, () => { const map = window.__map.live, c = map.getCenter(); return `z${map.z} ${c.lat().toFixed(4)},${c.lng().toFixed(4)}`; }, () => tap(card), 1200));
  expect(views, "the list's view, then the walk's").toHaveLength(2);
});

test("the heart leaves the camera alone, on and off", async ({ page }) => {
  await ready(page, "/");
  await open(page, 4);
  await camera(page);
  for (let i = 0; i < 2; i++) {
    await tap(page.locator(".heart-button").first());
    expect(await camera(page)).toEqual([]);
  }
});

for (const via of ["", ", its directions looked at,"]) test(`after a walk${via} All walks shows the map as you left it, and it stays there`, async ({ page }) => {
  await ready(page, "/");
  await move(page);
  await page.waitForTimeout(300);
  const left = await view(page);
  await open(page, 4);
  expect(await view(page)).not.toBe(left);
  if (via) {
    await page.getByRole("button", { name: /^Get directions/ }).first().click();
    await still(page);
    await page.locator(".back-link").first().click();
    await still(page);
  }
  await tap(page.locator(".back-link").first());
  await expect(page.locator(".route-card").first()).toBeVisible();
  await page.waitForTimeout(80);
  expect(await view(page)).toBe(left);
  await camera(page, 0);
  expect(await camera(page, 1000)).toEqual([]);
  expect(await view(page)).toBe(left);
});

test("after a walk's link All walks shows the city, as a first visit does", async ({ page }) => {
  await ready(page, "/");
  const city = await view(page);
  await ready(page, "/?walk=esplanade-sunset-loop");
  await tap(page.locator(".back-link").first());
  await expect(page.locator(".route-card").first()).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await view(page)).toBe(city);
});

test("setting off and arriving never throw the map out or take its height", async ({ page }) => {
  await ready(page, "/?walk=esplanade-sunset-loop");
  for (const name of ["Start walk", "I’m here"]) {
    const seen = await frames(page, () => [window.__map.live?.z ?? 0, window.__map.live?.div.clientHeight ?? 0], () => tap(button(page, name)), 1100);
    expect(Math.min(...seen.map(([zoom]) => zoom)), `${name}: zoom ${steps(seen.map(([zoom]) => zoom)).join(" ")}`).toBeGreaterThanOrEqual(10);
    expect(Math.min(...seen.map(([, height]) => height))).toBeGreaterThan(150);
    await still(page);
  }
});

test("a place you pick is framed on the live map without a billed search around it", async ({ page }) => {
  await ready(page, "/");
  const nearby = () => page.evaluate(() => JSON.parse(sessionStorage.getItem("routable.googleCalls.v2") ?? "null")?.counts?.nearby ?? 0);
  const before = await nearby();
  await button(page, "Pick a place").click();
  await page.getByPlaceholder("Where are you now?").fill("Old North Church");
  await page.locator(".place-results button").first().click();
  await expect(page.getByRole("heading", { name: "Walks from Old North Church" })).toBeVisible();
  await page.waitForTimeout(1800); // longer than the map waits before it searches (SETTLE_MS)
  expect(await nearby()).toBe(before);
});

const filters = async page => { await bring(button(page, "Filters")); await tap(button(page, "Filters")); await expect(page.locator("#filter-panel")).toBeVisible(); await still(page); };
const chip = (page, name) => page.locator("#filter-panel .chip", { hasText: name });
test("choosing filters leaves the camera alone, and so does Show, when what's left can be seen", async ({ page }) => {
  await ready(page, "/");
  await filters(page);
  await camera(page);
  for (const name of ["Free", "1½–2½ h", "$$", "Free"]) { await tap(chip(page, name).first()); expect(await camera(page, 400)).toEqual([]); }
  await tap(page.locator(".filter-show"));
  expect(await camera(page)).toEqual([]);
});
test("when none of what's left can be seen, Show brings it in once, and not before", async ({ page }) => {
  await ready(page, "/");
  await page.evaluate(() => { const map = window.__map.live; map.setZoom(16); map.setCenter({ lat: 42.21, lng: -71.12 }); }); // the Blue Hills: no walk there
  await filters(page);
  await camera(page);
  await tap(chip(page, "Free"));
  expect(await camera(page)).toEqual([]);
  await tap(page.locator(".filter-show"));
  expect((await camera(page)).filter(call => call.startsWith("fitBounds"))).toHaveLength(1);
});
test("back from directions the list has its map as you left it", async ({ page }) => {
  await ready(page, "/");
  await move(page);
  await page.waitForTimeout(300);
  const left = await view(page);
  await page.evaluate(() => { const map = window.__map.live; map.fire("click", { placeId: "mock-place-1", latLng: { lat: () => 42.352, lng: () => -71.07 }, stop() {} }); }); // one of Google's own icons
  const directions = page.getByRole("dialog").getByRole("button", { name: "Directions", exact: true });
  await expect(directions).toBeVisible();
  await still(page);
  await tap(directions);
  await expect(page.locator(".directions-panel")).toBeVisible();
  await still(page);
  await expect.poll(() => view(page)).not.toBe(left);
  await tap(page.locator(".back-link").first());
  await expect(page.locator(".route-card").first()).toBeVisible();
  await page.waitForTimeout(600);
  expect(await view(page)).toBe(left);
});
