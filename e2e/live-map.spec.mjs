import { test, expect } from "./test.mjs";
import { bring, frames, oneWay, slowly, standInForGoogle, steps, still, tap } from "./frames.mjs";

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

test("ten quick taps on the heart: it and the line agree, and no line is ever between blue and rose", async ({ page }) => {
  await ready(page, "/");
  await open(page, 4);
  const lines = `() => [...new Set([...document.querySelectorAll(".map polyline")].map(line => line.getAttribute("stroke")))].sort().join(" ")`;
  const heart = page.locator(".heart-button").first(), blue = await page.evaluate(`(${lines})()`);
  const seen = steps(await frames(page, lines, async () => { for (let i = 0; i < 9; i++) await tap(heart); }, 700));
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  const rose = seen.at(-1);
  expect(rose).not.toBe(blue);
  expect([...new Set(seen)].sort()).toEqual([blue, rose].sort());
  await tap(heart);
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => page.evaluate(`(${lines})()`)).toBe(blue);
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

// ---------- M18: photos over their drawing ----------
/** Photos that come over the network, as Google's do; the mock's are there at once. */
async function photosFromAfar(page) {
  const host = "https://lh3.googleusercontent.com/";
  await standInForGoogle(page, mock => mock.replace("data:image/svg+xml,", host));
  await page.route(url => url.href.startsWith(host), async route => {
    await new Promise(resolve => setTimeout(resolve, 250));
    await route.fulfill({ contentType: "image/svg+xml", body: decodeURIComponent(route.request().url().slice(host.length)) });
  });
  await ready(page, "/");
}
/** Every card's cover in a frame: whether its drawing is there, then how much its photo and the credit show ("" none yet). */
const covers = () => [...document.querySelectorAll(".route-cards .route-card")].map(card => [".route-sketch", ".route-card-photo", ".route-card-credit"]
  .map((part, i) => { const el = card.querySelector(part); return i ? el && Number(getComputedStyle(el).opacity) : Boolean(el); }).join(" "));
test("a card's photo fades in over its drawing, its credit with it", async ({ page }) => {
  await photosFromAfar(page);
  await slowly(page, .2);
  const seen = await frames(page, covers, () => page.locator(".route-card").nth(9).evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" })), 2500);
  expect(seen.flat().every(look => look.startsWith("true"))).toBe(true); // the drawing never goes
  // more cards came on the screen than may ask for a photo, and which of them do isn't the same every time
  const arrived = seen.at(-1).map((_, i) => steps(seen.map(cards => cards[i]))).filter(way => way[0] === "true  " && way.length > 1);
  expect(arrived.length).toBeGreaterThan(3);
  for (const way of arrived) {
    expect(way.at(-1)).toBe("true 1 1");
    const shown = way.slice(1).map(look => look.split(" ").slice(1).map(Number)), photo = shown.map(([photo]) => photo);
    expect(photo.filter(shows => shows > 0 && shows < 1).length, photo.join(" ")).toBeGreaterThan(5);
    oneWay(photo, 0);
    for (const [photo, credit] of shown) expect(credit).toBeCloseTo(photo, 1);
  }
});

test("back on the list, its photos are simply there", async ({ page }) => {
  await photosFromAfar(page);
  await bring(page.locator(".route-card").nth(2));
  await expect.poll(async () => (await page.evaluate(covers))[2]).toBe("true 1 1");
  await open(page, 2);
  const seen = steps((await frames(page, covers, () => page.goBack(), 1200)).filter(cards => cards.length).map(cards => cards[2]));
  expect(seen).toEqual(["true 1 1"]);
});
