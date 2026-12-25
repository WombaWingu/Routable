import { readFileSync } from "node:fs";
import { ROUTE_THEME } from "../lib/map-style.mjs";
import { test, expect } from "./test.mjs";
import { addressBar, asked, bareMap, bead, beads, both, bring, card, cardAt, comesOff, drawsOnce, edgeAt, finger, found, frames, joins, keepsake, lengthOf, likeSafari, mapAt, nameOf, offLine, oneWay, onTheLine, onTheWayTo, opened, partlyCovered, penned, peopleFinished, pin, pinColors, plan, rested, ringOff, runsOut, SECOND, shapes, share, shownAs, slowly, standInForGoogle, steps, still, strung, suggestion, tab, tap, title, up, walked } from "./frames.mjs";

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
  if (url.includes("walk=")) await expect(page.locator("#walk-title")).toBeVisible(); // on a busy computer the list is there for a while first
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
  expect(await page.locator(".keepsake, .keepsake-flight").count(), "since you took your first one back, the heart is enough").toBe(0);
  await tap(heart);
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => page.evaluate(`(${lines})()`)).toBe(blue);
});

test("the first walk you ever save comes off Google's line itself; the camera isn't asked for anything, and no line is made", async ({ page }) => {
  await ready(page, "/");
  await open(page, 4);
  await camera(page);
  const made = () => page.evaluate(() => window.__map.lines), before = await made();
  await slowly(page, .2);
  comesOff(await frames(page, keepsake, () => tap(page.locator(".heart-button").first()), 3000));
  expect(await camera(page, 0)).toEqual([]);
  expect(await made()).toBe(before);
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

test("the places you plan around are pins to tap; the map goes to one as you choose it, and to nothing else you do with them", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-19T17:00:00Z")); // a day with a walk through Old North Church on the list: that's what the map shows while you type it
  await ready(page, "/");
  const pick = async (ask, name) => {
    await bring(button(page, ask));
    await tap(button(page, ask));
    await still(page);
    await page.locator("input[type=search]").first().fill(name);
    const row = page.locator(".place-results button", { hasText: name }).first();
    await expect(row).toBeVisible({ timeout: 10000 });
    await bring(row);
    await tap(row);
    await still(page);
  };
  const second = "Add a place you already know", inSight = async n => { // clear of the top bar and of the list at rest
    const { x, y, width, height } = await pin(page, n).boundingBox(), map = await page.locator(".map-panel").boundingBox();
    for (const [at, low, high] of [[x + width / 2, 24, 366], [y + height / 2 - map.y, 60, map.height - 40]]) { expect(at, `stop ${n}`).toBeGreaterThan(low); expect(at, `stop ${n}`).toBeLessThan(high); }
  };
  const zoom = () => page.evaluate(() => window.__map.live.getZoom()), remove = async name => { await bring(button(page, name)); await tap(button(page, name)); await still(page); };
  await pick("Pick a place", "Old North Church"); // while you type, the map shows the walks that go there
  await expect(pin(page, 1)).toHaveAttribute("aria-pressed", "true");
  expect(await zoom()).toBeGreaterThanOrEqual(15);
  await inSight(1);
  await camera(page);
  await pick(second, "Modern Pastry"); // round the corner: you can see it already
  await expect(pin(page, 2)).toHaveAttribute("aria-pressed", "true");
  await expect(pin(page, 1)).toHaveAttribute("aria-pressed", "false");
  expect(await camera(page)).toEqual([]);
  await remove("Remove Modern Pastry");
  await expect(pin(page, 2)).toHaveCount(0);
  expect(await camera(page)).toEqual([]);
  await pick(second, "Boston Public Library"); // a mile and a half away; the walks that go there don't come first
  expect(new Set((await camera(page)).map(call => call.replace(/^\w+ /, ""))).size, "one view").toBe(1);
  await inSight(1);
  await inSight(2);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await still(page);
  await tap(pin(page, 1));
  await up(page);
  await expect(title(page)).toHaveText("Old North Church");
  expect(await page.locator(".map-panel .pin").count()).toBe(2);
  await tap(button(page, "Close place"));
  await expect(card(page)).toHaveCount(0);
  await remove("Clear starting point");
  await expect(page.locator(".map-panel .pin")).toHaveCount(0);
  await page.evaluate(() => window.__map.live.setZoom(13));
  await pick("Pick a place", "Mock Corner Café"); // no walk of ours goes there
  expect(await zoom()).toBe(16);
  await inSight(1);
});

test("a message at the map's top, on the list, takes no room from what a search brings into view", async ({ page }) => {
  await ready(page, "/");
  const from = await page.evaluate(() => { const { live } = window.__map; return { zoom: live.z, center: live.getCenter().toJSON() }; });
  const field = page.getByRole("searchbox", { name: "Search walks and places" }), found = [];
  for (const message of [false, true]) {
    if (message) {
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await still(page);
      await tap(page.locator(".locate-toggle"));
      await expect(page.locator(".map-panel .map-notice")).toContainText("Location is off");
    }
    await page.evaluate(from => window.__map.live.moveCamera(from), from);
    await bring(field);
    await field.fill("Harvard");
    await page.waitForTimeout(700);
    found.push(await view(page));
    await page.getByLabel("Clear search").click();
  }
  expect(found[1]).toBe(found[0]);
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
  await page.evaluate(() => { const map = window.__map.live; map.fire("click", { placeId: "mock-place-1", latLng: { lat: () => 42.3662, lng: () => -71.0545 }, stop() {} }); }); // one of Google's own icons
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

// ---------- M2: from place to place (the card itself: place-card.spec.mjs) ----------
const WALK = "/?walk=esplanade-sunset-loop", { stops: STOPS, name: WALK_NAME } = JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url), "utf8")).plans.find(item => item.slug === "esplanade-sunset-loop");
/** Where the walk's pins stand on the screen: the middle of each one's circle. */
const pinsAt = () => [...document.querySelectorAll(".map-panel .pin")].map(pin => { const box = pin.getBoundingClientRect(), look = getComputedStyle(pin); return [box.x + parseFloat(look.getPropertyValue("--x")), box.y + parseFloat(look.getPropertyValue("--y"))]; });
const lowest = page => page.evaluate(`Math.max(...(${pinsAt})().map(([, y]) => y))`);
/** The stops one of the map's buttons lies on, or comes nearer than 14 px to: [the stop, the button]. `ring`: how far round the pin of the stop you're about it reaches. */
const underButtons = page => page.evaluate(pinsAt => {
  const buttons = [...document.querySelectorAll(".map-panel :is(.transit-toggle, .nav-camera-button)")].filter(el => el.checkVisibility({ visibilityProperty: true }));
  const pins = [...document.querySelectorAll(".map-panel .pin")];
  return (0, eval)(`(${pinsAt})`)().flatMap(([x, y], i) => buttons.filter(el => {
    const box = el.getBoundingClientRect(), ring = pins[i].getAttribute("aria-pressed") === "true" ? 25 : 14; // the chosen one's ring is about 26 px
    return x + ring > box.left && x - ring < box.right && y + ring > box.top && y - ring < box.bottom;
  }).map(el => [i + 1, el.textContent.trim()]));
}, String(pinsAt));
const grown = n => `(() => { const face = document.querySelector('.map-panel [aria-label^="Stop ${n}: "] img'); return Math.round(face.getBoundingClientRect().width / face.offsetWidth * 100) / 100; })`;
/** What the camera has been asked for since the last time. */
const asks = async (page, wait = 0) => { await page.waitForTimeout(wait); return page.evaluate(() => window.__map.calls.splice(0).filter(call => /^(fitBounds|set(Zoom|Center)|pan|moveCamera)/.test(call.what)).map(call => `${call.what} ${call.detail}`.trim())); };
/** The lines made and taken away since the last time. */
const lines = page => page.evaluate(() => window.__map.calls.splice(0).filter(({ what }) => /^line/.test(what)).map(({ what }) => what));
/** The map as a finger would leave it, that much further down. */
const shift = async (page, down) => { await page.evaluate(down => window.__map.live.panBy(0, -down), down); await page.waitForTimeout(150); await asks(page); };

test("a walk's stops are buttons on Google's map, too: five places take five taps, the card never leaves, and closing it gives the pin the focus back", async ({ page }) => {
  await ready(page, WALK);
  await likeSafari(page);
  await tap(pin(page, 1));
  await up(page);
  const rest = await page.evaluate(cardAt);
  const seen = await frames(page, cardAt, async () => {
    for (const n of [2, 3, 4, 1, 3]) {
      await tap(pin(page, n));
      await expect(title(page)).toHaveText(await nameOf(page, n));
      await expect(pin(page, n)).toHaveAttribute("aria-pressed", "true");
    }
  }, 500);
  expect(steps(seen)).toEqual([rest]);
  expect(await page.evaluate(`[1, 2, 3, 4].map(n => [${[1, 2, 3, 4].map(grown)}][n - 1]())`)).toEqual([1, 1, 1.38, 1]);
  expect(await ringOff(pin(page, 3))).toBeLessThan(.6);
  await bareMap(page);
  await expect(card(page)).toHaveCount(0);
  await expect(pin(page, 3)).toBeFocused();
  await expect(pin(page, 3)).toHaveAttribute("aria-pressed", "true");
});

test("every pin stands on its stop, whatever its picture; a chosen one's name steps out of its ring", async ({ page }) => {
  await ready(page, WALK);
  const off = () => page.evaluate(([pinsAt, stops]) => {
    const map = window.__map.live, box = map.div.getBoundingClientRect();
    return (0, eval)(`(${pinsAt})`)().map(([x, y], i) => { const at = map.px(stops[i]); return Math.round(Math.hypot(at.x + box.x - x, at.y + box.y - y)); });
  }, [String(pinsAt), STOPS.map(({ lat, lng }) => ({ lat, lng }))]);
  expect(await off()).toEqual([0, 0, 0, 0]);
  await page.evaluate(({ lat, lng }) => { const map = window.__map.live; map.setZoom(16); map.setCenter({ lat, lng }); }, STOPS[1]); // names show from here on
  await tap(pin(page, 2));
  await up(page);
  expect(await off()).toEqual([0, 0, 0, 0]);
  const name = page.locator(".map-panel .stop-label", { hasText: await nameOf(page, 2) });
  const [x] = (await page.evaluate(pinsAt))[1];
  expect((await name.boundingBox()).x - x, "beside the ring, which is 26 px").toBeGreaterThanOrEqual(28);
});

test("a neighbourhood's name never lies on a walk's pins, nor where a chosen one has its ring; it's back when the pin has gone", async ({ page }) => {
  const names = () => page.evaluate(() => [...document.querySelectorAll(".map-panel :is(.city-label, .hood-label, .feature-label)")]
    .filter(el => el.checkVisibility({ visibilityProperty: true })).map(el => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { name: el.textContent, left, right, top, bottom }; }));
  const covered = async () => { const all = await names(), pins = await page.evaluate(pinsAt); return all.filter(box => pins.some(([x, y]) => box.left < x + 26 && box.right > x - 26 && box.top < y + 26 && box.bottom > y - 26)).map(box => box.name); };
  await ready(page, WALK);
  expect(await covered()).toEqual([]);
  expect((await names()).map(box => box.name)).toContain("Back Bay"); // one that lies on nothing stays
  await tap(pin(page, 3));
  await up(page);
  expect(await covered()).toEqual([]);
  await tap(button(page, "Close place"));
  await expect(card(page)).toHaveCount(0);
  await bring(button(page, "Modify"));
  await tap(button(page, "Modify"));
  await expect(page.locator(".editor-stops")).toBeVisible();
  await still(page); // while the sheet glides there, the page rests nowhere else
  await bring(button(page, "Remove Hatch Shell"));
  await tap(button(page, "Remove Hatch Shell"));
  await expect(page.locator(".map-panel .pin")).toHaveCount(3);
  await expect.poll(async () => (await names()).map(box => box.name)).toContain("Beacon Hill"); // the pin it lay on has gone
  expect(await covered()).toEqual([]);
});

test("nor does it lie on a stop's name, close in where those show", async ({ page }) => {
  await ready(page, "/?walk=acorn-street-photo-walk");
  await tap(button(page, "Modify"));
  await expect(page.locator(".editor-stops")).toBeVisible();
  await still(page);
  const boxes = what => page.evaluate(what => [...document.querySelectorAll(`.map-panel :is(${what})`)].filter(el => el.checkVisibility({ visibilityProperty: true })).map(el => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { name: el.textContent, left, right, top, bottom }; }), what);
  const stops = await boxes(".stop-label"), areas = await boxes(".city-label, .hood-label, .feature-label");
  expect(stops.length, "the names show; one of the four stands too close to the others for its own").toBeGreaterThanOrEqual(3);
  expect(areas.filter(a => stops.some(b => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)).map(({ name }) => name)).toEqual([]);
});

test("night coming, or a heart, changes a pin's picture and nothing else: the one you're at doesn't grow again, and it's still the one with the focus", async ({ page }) => {
  await ready(page, WALK);
  await tap(pin(page, 2));
  await up(page);
  const picture = () => pin(page, 2).locator("img").getAttribute("src"), day = await picture();
  await pin(page, 2).evaluate(el => { el.mine = true; });
  await slowly(page);
  const night = steps(await frames(page, grown(2), () => page.emulateMedia({ colorScheme: "dark" }), 900));
  expect(night).toEqual([1.38]);
  expect(await picture()).not.toBe(day);
  await slowly(page, 1);
  await tap(button(page, "Close place"));
  await expect(pin(page, 2)).toBeFocused();
  await still(page);
  const heart = page.locator(".heart-button").first();
  await bring(heart);
  const dark = await picture();
  await slowly(page);
  expect(steps(await frames(page, grown(2), () => tap(heart), 900))).toEqual([1.38]);
  expect(await picture()).not.toBe(dark);
  expect(await pin(page, 2).evaluate(el => el.mine)).toBe(true);
});

test("a pin under the card: Google's map is asked for one move, just as far as it must go; for a pin that's clear, for none", async ({ page }) => {
  await ready(page, WALK);
  await shift(page, 40);
  const low = await lowest(page);
  await tap(pin(page, 1));
  await up(page);
  const edge = await page.evaluate(cardAt), far = Math.round(low + 44 - edge);
  expect(far, "the lowest pin was under where the card stands").toBeGreaterThan(5);
  const [move, ...more] = await asks(page);
  expect(more).toEqual([]);
  expect(move).toMatch(/^panBy 0,\d+$/);
  expect(Math.abs(Number(move.split(",")[1]) - far)).toBeLessThanOrEqual(1);
  expect(await lowest(page)).toBeCloseTo(edge - 44, 0);
  for (const n of [2, 3, 4, 1]) { await tap(pin(page, n)); await page.waitForTimeout(200); }
  expect(await asks(page, 300)).toEqual([]);
});

test("with Less motion the map is there at once: Google glides a panBy, never a moveCamera", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ready(page, WALK);
  await shift(page, 40);
  await tap(pin(page, 1));
  await up(page);
  expect(await asks(page)).toEqual(["moveCamera"]);
  expect(await lowest(page)).toBeCloseTo(await page.evaluate(cardAt) - 44, 0);
});

test("a tap that only stopped the map while it made room leaves the card up; on a map that stands still it closes it", async ({ page }) => {
  await ready(page, WALK);
  await shift(page, 40);
  await tap(pin(page, 1));
  await page.waitForFunction(() => window.__map.calls.some(call => call.what === "panBy"));
  await bareMap(page);
  await page.waitForTimeout(700);
  await expect(card(page)).toBeVisible();
  await bareMap(page);
  await expect(card(page)).toHaveCount(0);
});

test("five places within a second: Google is asked about the last one only", async ({ page }) => {
  await ready(page, WALK);
  const calls = await asked(page);
  for (const n of [1, 2, 3, 2, 3]) { await tap(pin(page, n)); await page.waitForTimeout(120); }
  await page.waitForTimeout(900);
  expect(await asked(page)).toBe(calls + 1);
});

/** Everything Google wants seen, and the map's own buttons: [the lowest edge among them, the upper edge of what covers the map]. */
const foot = `() => [Math.round(Math.max(...[...document.querySelectorAll(".map-panel :is(.gm-style-cc, .gm-style a, .transit-toggle)")].map(el => el.getBoundingClientRect().bottom))), Math.min((${edgeAt})(), ...[(${cardAt})()].filter(Number.isFinite))]`;
const neverCovered = seen => seen.forEach(([low, edge], i) => expect(low, `frame ${i}: they end at ${low}, covered from ${edge}`).toBeLessThanOrEqual(edge + 1));

for (const [where, there] of Object.entries({ "on a walk": async page => { await ready(page, WALK); return pin(page, 1); }, "on the city's map": async page => { await page.setViewportSize({ width: 390, height: 844 }); await ready(page, "/"); await move(page); return null; } })) // where the card stands higher than the list
  test(`${where}: Google's name and the map's buttons ride up with a place's card and down again, and are never under it`, async ({ page }) => {
    const first = await there(page), touch = () => first ? tap(first) : googles(page, "Mock Espresso", [42.3662, -71.0545]);
    await page.waitForTimeout(300);
    const [rest] = await page.evaluate(`(${foot})()`);
    await slowly(page, .2);
    const comes = await frames(page, foot, touch, 2200);
    neverCovered(comes);
    const way = steps(comes.map(([low]) => low)), stands = comes.at(-1)[1];
    oneWay(way);
    expect(way[0]).toBe(rest);
    expect(way.at(-1)).toBeGreaterThan(stands - 4);
    expect(way.length, `they glide: ${way.join(" ")}`).toBeGreaterThan(5);
    const goes = await frames(page, foot, () => page.keyboard.press("Escape"), 1600);
    neverCovered(goes);
    const back = steps(goes.map(([low]) => low));
    oneWay(back);
    expect(back.at(-1)).toBe(rest);
    expect(back.length, `they glide: ${back.join(" ")}`).toBeGreaterThan(4);
  });

test("a stop chosen in the list: as the list gives way, Google's name already stands clear of the card, and it stays there until the list is back", async ({ page }) => {
  await ready(page, WALK);
  const stop = page.locator(".plan-stop > button").nth(1);
  await bring(stop);
  await slowly(page, .2);
  /** Only what shows counts: under the sheet nobody sees where they are. */
  const seen = `() => { const [low, edge] = (${foot})(); return low <= (${edgeAt})() ? low : "under the list"; }`;
  const opens = await frames(page, `() => [(${seen})(), ...(${foot})()]`, () => tap(stop), 2200);
  neverCovered(opens.filter(([shows]) => shows !== "under the list").map(([, ...rest]) => rest));
  expect(steps(opens.map(([shows]) => shows)), "nobody sees them move").toHaveLength(2);
  const closes = await frames(page, seen, () => page.keyboard.press("Escape"), 1600);
  expect(steps(closes), "nor on the way back").toHaveLength(2);
});

test("Safari's address bar folds away over a pulled-up list and opens again: the map, its pins and the card stay where they are, and the camera isn't asked for anything", async ({ page }) => {
  const bar = await addressBar(page);
  await ready(page, WALK);
  const before = await page.evaluate(mapAt), stop = page.locator(".plan-stop > button").nth(1);
  await bring(stop);
  await camera(page);
  expect(steps(await frames(page, mapAt, bar.folds, 1200))).toEqual([before]);
  expect(await camera(page)).toEqual([]);
  await tap(stop);
  await up(page);
  await camera(page);
  expect(steps(await frames(page, `() => (${mapAt})() + " " + (${cardAt})()`, bar.opens, 1200))).toHaveLength(1);
  expect(await camera(page)).toEqual([]);
});

test("the window changes its height while the list is pulled up over the map: the walk is framed for the list at rest, not for the strip above it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 744 });
  await ready(page, WALK);
  const rest = await view(page);
  await page.setViewportSize({ width: 390, height: 664 });
  await bring(page.locator(".plan-stop > button").nth(1));
  await camera(page);
  await page.setViewportSize({ width: 390, height: 744 });
  expect((await camera(page, 900)).at(-1).replace(/^\w+ /, "")).toBe(rest);
});

/** A tap on one of Google's own icons: it tells us which place, and where. */
const googles = (page, name, [lat, lng], type = "cafe") => page.evaluate(([name, lat, lng, type]) => window.__map.live.fire("click", { placeId: `mock:${lat.toFixed(5)}:${lng.toFixed(5)}:${type}:day:2:${encodeURIComponent(name)}`, latLng: { lat: () => lat, lng: () => lng }, stop() {} }), [name, lat, lng, type]);
/** How far the ring is from a point on the map, or null without a ring. */
const ringAt = (page, [lat, lng]) => page.evaluate(([lat, lng]) => { const map = window.__map.live, box = map.div.getBoundingClientRect(), at = map.px({ lat, lng }), rings = [...document.querySelectorAll(".map-panel .place-halo i")].filter(el => Number(getComputedStyle(el).opacity) > .9);
  return rings.length === 1 ? Math.round(Math.hypot(rings[0].getBoundingClientRect().x + 24 - box.x - at.x, rings[0].getBoundingClientRect().y + 24 - box.y - at.y)) : `${rings.length} rings`; }, [lat, lng]);

test("one of Google's own icons keeps its picture and has a ring; the next one takes one tap; a tap on the bare map closes the card and leaves the ring", async ({ page }) => {
  await ready(page, "/");
  await move(page);
  const first = [42.3662, -71.0545], second = [42.3664, -71.0552];
  await asks(page, 300);
  await googles(page, "Mock Espresso", first);
  await up(page);
  await expect(title(page)).toHaveText("Mock Espresso");
  expect(await ringAt(page, first)).toBeLessThanOrEqual(1);
  const rest = await page.evaluate(cardAt);
  const seen = await frames(page, cardAt, () => googles(page, "Mock Books", second), 1200);
  expect(steps(seen)).toEqual([rest]);
  await expect(title(page)).toHaveText("Mock Books");
  expect(await ringAt(page, second)).toBeLessThanOrEqual(1);
  expect(await asks(page), "places that are clear of the card leave the map alone").toEqual([]);
  expect(await page.evaluate(() => window.__map.live.o.clickableIcons), "Google's other icons can still be tapped").toBe(true);
  await bareMap(page);
  await expect(card(page)).toHaveCount(0);
  expect(await ringAt(page, second)).toBeLessThanOrEqual(1);
  expect(await asked(page, "nearby")).toBe(0);
});

test("a place found in the search stands clear of its card with its own marker, and nothing but its details is asked of Google", async ({ page }) => {
  await ready(page, "/");
  const field = page.locator("input[type=search]").first();
  await bring(field);
  await field.fill("Mock Corner Café");
  const found = page.locator("button").filter({ has: page.locator("strong", { hasText: "Mock Corner Café" }) }).first();
  await expect(found).toBeVisible({ timeout: 10000 });
  await bring(found);
  await tap(found);
  await up(page);
  const marker = page.locator('.map-panel .poi-marker[aria-label="Mock Corner Café"]');
  await expect(marker).toHaveAttribute("aria-pressed", "true");
  const { y, height } = await marker.boundingBox();
  expect(y + height / 2).toBeLessThanOrEqual(await page.evaluate(cardAt) - 43);
  expect(y).toBeGreaterThan(50);
  expect(await ringOff(marker)).toBeLessThan(.6);
  expect([await asked(page), await asked(page, "nearby")]).toEqual([1, 0]);
  expect(await page.evaluate(() => [...document.querySelectorAll(".map-panel img[title]")].map(el => el.title))).toEqual([]); // no second pin
  await tap(button(page, "Close place"));
  await expect(card(page)).toHaveCount(0);
  await expect(marker).toHaveAttribute("aria-pressed", "true");
});

test("our own places stay on the map beside a card, one tap away, and looking at them never searches the area", async ({ page }) => {
  await ready(page, "/");
  await page.evaluate(() => { const map = window.__map.live; map.setZoom(16); map.setCenter({ lat: 42.3546, lng: -71.0622 }); });
  await tap(button(page, "Search this area"));
  await expect(page.locator(".poi-marker:not(.poi-hidden)").nth(3)).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(600);
  const calls = await asked(page, "nearby"), marker = name => page.locator(`.poi-marker[aria-label="${name}"]`);
  const near = await page.evaluate(() => [...document.querySelectorAll(".map-panel .poi-marker:not(.poi-hidden)")].filter(el => { const { x, y, height } = el.getBoundingClientRect(); return x > 6 && x < innerWidth - 60 && y > 64 && y < innerHeight * .44 - 60 && document.elementFromPoint(x + 11, y + height / 2)?.closest(".poi-marker") === el; }).map(el => el.getAttribute("aria-label")));
  expect(near.length, "two places to go between").toBeGreaterThan(1);
  const touch = async name => { const box = await marker(name).boundingBox(); await page.touchscreen.tap(box.x + 11, box.y + box.height / 2); };
  const others = await page.locator(".poi-marker").count();
  for (const name of near.slice(0, 2)) {
    await touch(name);
    await up(page);
    await expect(title(page)).toHaveText(name);
    await expect(marker(name)).toHaveAttribute("aria-pressed", "true");
    expect(await ringOff(marker(name))).toBeLessThan(.6);
  }
  await expect(page.locator('.poi-marker[aria-pressed="true"]')).toHaveCount(1);
  expect(await page.locator(".poi-marker").count()).toBe(others);
  await expect(page.locator(".map-panel .place-halo")).toHaveCount(0); // its own ring is enough
  expect(await asked(page, "nearby")).toBe(calls);
});

test("Pick on the map: while a walk is edited Google's icons are there to tap, its own stops stay, and the place you add is in the walk", async ({ page }) => {
  await ready(page, WALK);
  await bring(button(page, "Modify"));
  await tap(button(page, "Modify"));
  await expect(page.locator(".editor-stops")).toBeVisible();
  await bring(page.locator(".editor-add"));
  await tap(page.locator(".editor-add"));
  await bring(button(page, "Pick on the map"));
  await tap(button(page, "Pick on the map"));
  await still(page);
  await expect.poll(() => page.evaluate(() => [window.__map.live.o.clickableIcons, window.__map.live.z >= 16]), "icons from Google, close enough in to show them").toEqual([true, true]);
  await expect(page.locator(".map-panel .pin")).toHaveCount(4);
  const { lat, lng } = await page.evaluate(() => window.__map.live.getCenter().toJSON());
  await googles(page, "Mock Espresso", [lat + .0004, lng]);
  await up(page);
  await tap(card(page).getByRole("button", { name: "Add to walk" }));
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator(".editor-stops")).toContainText("Mock Espresso");
  await expect.poll(() => page.evaluate(() => window.__map.live.o.clickableIcons)).toBe(false); // picked: the map is the walk's again
});

test("a stop of a walk people have finished answers on the city's map like any other pin", async ({ page }) => {
  await peopleFinished(page);
  await ready(page, "/");
  await page.evaluate(([lat, lng]) => { const map = window.__map.live; map.setZoom(16); map.setCenter({ lat: lat - .001, lng }); }, [STOPS[1].lat, STOPS[1].lng]);
  const stop = page.locator(".map-panel").getByRole("button", { name: STOPS[1].name, exact: true }).and(page.locator(".pin"));
  await expect(stop).toBeVisible();
  await page.waitForTimeout(300);
  await tap(stop);
  await up(page);
  await expect(title(page)).toHaveText(STOPS[1].name);
  await expect(stop).toHaveAttribute("aria-pressed", "true");
  expect(await ringOff(stop)).toBeLessThan(.6);
  await expect(page.locator(".map-panel .place-halo")).toHaveCount(0);
  await expect(page.locator(".map-panel .poi-marker")).toHaveCount(0);
  await bareMap(page);
  await expect(card(page)).toHaveCount(0);
  await expect(stop).toBeFocused();
});

for (const [what, kept] of [["favorite", { favorites: ["esplanade-sunset-loop"] }], ["walked", { completions: [{ id: "c1", walkId: "esplanade-sunset-loop", title: WALK_NAME, completedAt: "2026-12-12T17:00:00.000Z", miles: 2.2, minutes: 90, stops: 4 }] }]])
  test(`on the city's map the stops of a walk have its line's color: ${what}`, async ({ page }) => {
    await peopleFinished(page);
    await page.addInitScript(kept => localStorage.setItem("routable-profile", JSON.stringify({ completions: [], ranking: [], favorites: [], ...kept })), kept);
    await ready(page, "/");
    await move(page);
    await page.evaluate(([lat, lng]) => window.__map.live.setCenter({ lat: lat - .001, lng }), [STOPS[1].lat, STOPS[1].lng]);
    await expect(page.locator(".map-panel .pin img").first()).toBeVisible();
    const colors = await pinColors(page);
    expect([colors.includes(ROUTE_THEME[what]), colors.includes(ROUTE_THEME.line)]).toEqual([true, false]); // no blue halo round it: with rose that's purple
  });

test("a walk tapped on Google's map beside a card opens, and the card goes", async ({ page }) => {
  await ready(page, "/");
  await googles(page, "Mock Espresso", [42.3572, -71.0637]);
  await up(page);
  const line = await page.evaluate(() => {
    const edge = document.querySelector("dialog.place-profile").getBoundingClientRect().top;
    for (let y = 70; y < edge - 10; y += 4) for (let x = 10; x < innerWidth - 60; x += 4) if (document.elementFromPoint(x, y)?.matches("polyline")) return [x, y];
  });
  await page.touchscreen.tap(...line);
  await expect(card(page)).toHaveCount(0);
  await expect(button(page, "Start walk")).toBeVisible();
});

test.describe("where you are", () => {
  test.use({ permissions: ["geolocation"], geolocation: { latitude: STOPS[0].lat, longitude: STOPS[0].lng, accuracy: 8 } });

  test("standing at a stop, you're on top of its pin", async ({ page }) => {
    await ready(page, WALK);
    await tap(page.getByRole("button", { name: "Show my location" }));
    await expect(page.locator(".map-panel .location-dot")).toBeVisible();
    await page.waitForTimeout(300);
    const [[x, y]] = await page.evaluate(pinsAt), shot = (await page.screenshot({ clip: { x: x - 1, y: y - 1, width: 3, height: 3 } })).toString("base64");
    const [seen, blue] = await page.evaluate(async shot => {
      const c = document.createElement("canvas").getContext("2d");
      c.drawImage(await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob()), 0, 0);
      const probe = document.body.appendChild(document.createElement("i"));
      probe.style.color = "var(--gps)";
      return [`rgb(${[...c.getImageData(1, 1, 1, 1).data].slice(0, 3).join(", ")})`, getComputedStyle(probe).color];
    }, shot);
    expect(seen).toBe(blue);
  });

  test("while the walking camera follows you, no card moves the map", async ({ page }) => {
    await ready(page, WALK);
    for (const name of ["Start walk", "I’m here", /^Walk to /]) { await tap(page.getByRole("button", { name })); await still(page); }
    await expect.poll(() => page.evaluate(() => window.__map.calls.filter(call => call.what === "moveCamera").length), { timeout: 15000 }).toBeGreaterThan(0);
    await page.waitForTimeout(1500);
    await asks(page);
    await pin(page, 3).evaluate(el => el.click()); // far away: anywhere else this brings the map to it
    await up(page);
    expect((await asks(page, 500)).filter(call => !call.startsWith("moveCamera"))).toEqual([]);
    await expect(title(page)).toHaveText(await nameOf(page, 3));
  });
});

test.describe("while you walk", () => {
  test.use({ permissions: ["geolocation"], geolocation: { latitude: STOPS[0].lat, longitude: STOPS[0].lng, accuracy: 8 } });
  const handle = page => page.locator(".sheet-handle"), high = page => page.evaluate(() => document.querySelector(".map-panel").offsetHeight);
  const cardTop = page => page.locator(".bottom-sheet").evaluate(el => el.getBoundingClientRect().top);
  /** What stands on the map and shows, each as [what, its top, its foot], and between what: the turns, or the screen's top, and the card. */
  const onMap = page => page.evaluate(() => {
    const box = el => el.getBoundingClientRect(), roof = document.querySelector(".nav-banner");
    const things = [...document.querySelectorAll(".map-panel :is(.transit-toggle, .nav-camera button, .map-notice, .gm-style-cc, a[href*='maps.google.com/maps'])")].filter(el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    return { roof: roof ? box(roof).bottom : 0, card: box(document.querySelector(".bottom-sheet")).top, things: things.map(el => [el.textContent.trim() || el.title || el.className, Math.round(box(el).top), Math.round(box(el).bottom)]) };
  });

  test("the card up and down again: the map keeps its size and zoom, a covered stop comes into sight, and the map goes back", async ({ page }) => {
    await page.context().clearPermissions(); // nobody to follow
    await ready(page, "/?walk=acorn-street-photo-walk");
    await tap(button(page, "Start walk"));
    await still(page);
    await camera(page, 1300);
    const was = await view(page), tall = await high(page), [, low] = (await page.evaluate(pinsAt))[0];
    await tap(handle(page));
    await still(page);
    const up = await camera(page), top = await cardTop(page), [, y] = (await page.evaluate(pinsAt))[0];
    expect(low, "it would be covered").toBeGreaterThan(top - 40);
    expect(up.map(call => call.split(" ").slice(0, 2).join(" "))).toEqual([`panBy ${was.split(" ")[0]}`]);
    expect(Math.abs(top - 44 - y)).toBeLessThanOrEqual(2);
    await tap(handle(page));
    await still(page);
    expect(await camera(page)).toHaveLength(1);
    expect(await view(page)).toBe(was);
    expect(await high(page)).toBe(tall);
  });

  test("a leg is framed once, clear of the turns as tall as they get: its directions come later, and the map stays", async ({ page }) => {
    await page.context().clearPermissions(); // nobody to follow
    await page.addInitScript(() => { DeviceOrientationEvent.requestPermission = () => new Promise(() => {}); }); // an iPhone: after a second, "Use compass" joins the turns
    await ready(page, WALK);
    await page.evaluate(() => { // Google answers after a second and a half, with a straight line in two steps
      const was = google.maps.importLibrary, along = (a, b, t) => ({ lat: a.lat() + (b.lat() - a.lat()) * t, lng: a.lng() + (b.lng() - a.lng()) * t }), point = p => new google.maps.LatLng(p);
      const Route = { async computeRoutes({ origin, destination }) {
        const [a, b] = [origin, destination].map(point), step = (from, to, instructions) => ({ travelMode: "WALKING", distanceMeters: 300, staticDurationMillis: 2e5, path: [along(a, b, from), along(a, b, to)], navigationInstruction: { maneuver: "STRAIGHT", instructions } });
        await new Promise(resolve => setTimeout(resolve, 1500));
        return { routes: [{ durationMillis: 4e5, distanceMeters: 600, path: [a, b], legs: [{ steps: [step(0, .5, "Head along the river to the next stop"), step(.5, 1, "Go on to the stop")] }] }] };
      } };
      google.maps.importLibrary = async (name, ...rest) => name === "routes" ? { Route } : was.call(google.maps, name, ...rest);
    });
    for (const name of ["Start walk", "I’m here"]) { await tap(button(page, name)); await still(page); }
    await camera(page, 1300);
    await tap(page.getByRole("button", { name: /^Walk to / }));
    await expect(page.locator(".nav-banner")).toContainText("Getting directions");
    await expect(page.locator(".nav-banner")).toContainText("Head along the river");
    await expect(button(page, "Use compass")).toBeVisible();
    expect((await camera(page)).map(call => call.split(" ")[0])).toEqual(["fitBounds"]);
    const turns = await page.locator(".nav-banner").evaluate(el => el.getBoundingClientRect().bottom), card = await cardTop(page);
    for (const [, y] of (await page.evaluate(pinsAt)).slice(0, 2)) { expect(y, "both its stops show").toBeGreaterThan(turns + 12); expect(y).toBeLessThan(card - 12); }
  });

  test("the map's buttons and Google's name stand clear of the turns and of the card, in the strip, on the way up and with the card up", async ({ page }) => {
    await ready(page, WALK);
    for (const name of ["Start walk", "I’m here", /^Walk to /]) { await tap(page.getByRole("button", { name })); await still(page); }
    await expect(page.locator(".nav-banner")).toBeVisible();
    await expect(page.locator(".nav-camera")).toBeVisible();
    await page.waitForTimeout(600);
    for (const when of ["strip", "card", "strip again"]) {
      const { roof, card, things } = await onMap(page), names = things.map(([name]) => name).join(" · ");
      for (const [name, top, foot] of things) {
        expect(top, `${when}: ${name} under the turns`).toBeGreaterThanOrEqual(Math.floor(roof));
        expect(foot, `${when}: ${name} under the card`).toBeLessThanOrEqual(Math.ceil(card));
      }
      expect(names, when).toMatch(/Map data/);
      if (when !== "card") expect(names, when).toMatch(/Route/);
      await tap(handle(page));
      await still(page);
      await page.waitForTimeout(300);
    }
  });

  test("the map's buttons hold their words, and none of them offers a search while you walk or stand at a stop", async ({ page }) => {
    await ready(page, "/?walk=esplanade-sunset-loop");
    await onTheWayTo(page, 1);
    const words = await page.locator(".map-panel :is(.transit-toggle, .nav-camera-button)").evaluateAll(all => all.map(el => { // how much room is left beside each word
      const word = el.querySelector(".map-button-label"), text = document.createRange(), box = el.getBoundingClientRect();
      text.selectNodeContents(word);
      const { left, right } = text.getBoundingClientRect();
      return [word.textContent, Math.min(left - box.left, box.right - right)];
    }));
    expect(words.length).toBe(3);
    for (const [word, beside] of words) expect(beside, word).toBeGreaterThan(3);
    const seen = await frames(page, () => Boolean(document.querySelector(".search-area")), () => tap(page.locator(".plan-bar .plan-primary")), 1500);
    expect(seen.filter(Boolean).length, "it moves for you, you aren't looking around").toBe(0);
  });

  test("the walking camera aims again as the card sets off by itself, never while it's in your hand", async ({ page }) => {
    await ready(page, WALK);
    for (const name of ["Start walk", "I’m here", /^Walk to /]) { await tap(page.getByRole("button", { name })); await still(page); }
    await expect.poll(async () => (await camera(page)).some(call => call.startsWith("moveCamera")), { timeout: 15000 }).toBe(true);
    await expect.poll(() => camera(page), { timeout: 15000 }).toEqual([]);
    const [x, y] = await handle(page).evaluate(el => { const box = el.getBoundingClientRect(); return [box.x + box.width / 2, box.y + 14]; }), hand = await finger(page);
    await hand.down(x, y);
    for (let i = 1; i <= 10; i++) { await hand.move(x, y - i * 20); await page.waitForTimeout(16); }
    expect(await camera(page, 500)).toEqual([]);
    await hand.up();
    await still(page);
    const calls = await camera(page, 1500), dot = await page.locator(".map-panel .walker").evaluate(el => { const box = el.getBoundingClientRect(); return box.y + box.height / 2; });
    expect(calls.length).toBeGreaterThan(0);
    expect(new Set(calls.map(call => call.split(" ")[0]))).toEqual(new Set(["moveCamera"]));
    expect(dot, "you can still see yourself").toBeLessThan(await cardTop(page));
  });
});

// Arriving (e2e/arrive.spec.mjs has it on the app's own map, with more of its cases).
// The buttons stand at the map's left, above the sheet's edge, just where a walk's south-western stop comes to lie.
for (const [size, walks] of [[{ width: 390, height: 664 }, ["acorn-street-photo-walk", "first-week-in-boston"]], [{ width: 320, height: 568 }, ["library-and-lit-crawl", "mount-auburn-cemetery-walk"]]]) for (const id of walks)
  test.describe(`${size.width} px wide`, () => {
    test.use({ viewport: size });
    test(`none of the map's buttons lies on a stop as you open a walk: ${id}`, async ({ page }) => {
      await ready(page, `/?walk=${id}`);
      await page.waitForTimeout(800);
      expect(await page.locator(".map-panel .pin").count()).toBeGreaterThan(2);
      expect(await underButtons(page)).toEqual([]);
    });
  });
test("a walk its link opens shows whole, also one too wide for the closest view the list has", async ({ page }) => {
  await ready(page, "/?walk=community-path-glx-walk"); // four and a half kilometres: the list never goes that far out, and asks for its view first
  await page.waitForTimeout(500);
  const stops = await page.evaluate(pinsAt), sheet = await page.evaluate(() => document.querySelector(".bottom-sheet").getBoundingClientRect().top);
  expect(stops).toHaveLength(4);
  for (const [x, y] of stops) { expect(x).toBeGreaterThan(14); expect(x).toBeLessThan(376); expect(y + 14, "clear of the sheet").toBeLessThan(sheet); }
});
for (const [id, n] of [["first-week-in-boston", 1], ["first-week-in-boston", 3], ["brewery-and-centre-street", 1], ["mount-auburn-cemetery-walk", 1]])
  test(`nor on the one you walk to, or are at: ${id}, stop ${n + 1}`, async ({ page }) => {
    await ready(page, `/?walk=${id}`);
    await onTheWayTo(page, n);
    const yours = async () => (await underButtons(page)).filter(([stop]) => stop === n + 1);
    expect(await yours()).toEqual([]);
    await tap(page.locator(".plan-bar .plan-primary"));
    await still(page);
    await page.waitForTimeout(500);
    await expect(button(page, "Undo")).toBeVisible();
    expect(await yours()).toEqual([]);
  });
for (const [size, id, n] of [[{ width: 1280, height: 800 }, "harvard-museums-afternoon", 1], [{ width: 1280, height: 800 }, "waterfront-parks-to-prima", 2], [{ width: 932, height: 400 }, "waterfront-parks-to-prima", 2]])
  test.describe(`beside the list, ${size.width} × ${size.height}`, () => {
    test.use({ viewport: size, isMobile: false });
    test(`a stretch stands below the turns: ${id}, to stop ${n + 1}`, async ({ page }) => {
      await page.route("**/routes.json", async route => { const file = await (await route.fetch()).json(); for (const walk of file.plans) if (walk.slug === id) Object.assign(walk, { season: null, status: "active" }); await route.fulfill({ json: file }); }); // one is a holiday walk: its shape is wanted all year
      await ready(page, `/?walk=${id}`);
      await onTheWayTo(page, n);
      const { turns, stops, map } = await page.evaluate(n => ({ turns: document.querySelector(".nav-banner").getBoundingClientRect().bottom, map: document.querySelector(".map-panel").offsetHeight,
        stops: [n, n + 1].map(k => { const { y, height } = document.querySelector(`.map-panel .pin[aria-label^="Stop ${k}: "] :is(.pin-face, img)`).getBoundingClientRect(); return y + height / 2; }) }), n);
      if (map > turns + 230) expect(Math.min(...stops) - 14, "the upper stop, below the turns").toBeGreaterThan(turns); // a low window has no room for both
      expect(Math.max(...stops) + 14, "the lower one, above the tabs").toBeLessThan(await page.locator(".bottom-nav").evaluate(el => el.getBoundingClientRect().top));
      expect(await page.evaluate(() => window.__map.live.z), "and it's no city view").toBeGreaterThan(12);
    });
  });
test("with your location off the turns say so and are a line taller: a stretch is framed for that, once, with its stop below them", async ({ page }) => {
  await ready(page, "/?walk=chinatown-dessert-run"); // its last stretch just fits under shorter ones, at a zoom closer in
  await onTheWayTo(page, 1);
  await tap(page.locator(".plan-bar .plan-primary"));
  await rested(page);
  await camera(page, 400);
  await tap(page.getByRole("button", { name: /^Walk to / }));
  expect((await camera(page, 1500)).map(call => call.split(" ")[0])).toEqual(["fitBounds"]);
  await expect(page.locator(".nav-banner")).toContainText("Location is off");
  const { stop } = await page.evaluate(walked), foot = await page.evaluate(() => document.querySelector(".nav-banner").getBoundingClientRect().bottom);
  expect(stop[1] - 14).toBeGreaterThanOrEqual(foot);
});

test.describe("arriving at a stop", () => {
  const here = page => tap(page.locator(".plan-bar .plan-primary")), on = async page => { await rested(page); await tap(page.getByRole("button", { name: /^Walk to / })); };
  const calls = async (page, wait) => (await camera(page, wait)).map(call => call.split(" ")[0]);
  const wide = async (page, stroke) => (await page.locator(`.map-panel polyline:is(${stroke})`).evaluateAll(all => all.map(line => Number(line.getAttribute("stroke-width"))))).sort();

  test("the way there turns green once, on lines that stay; the map makes room in one glide, and Undo takes both back", async ({ page }) => {
    await ready(page, "/?walk=acorn-street-photo-walk");
    await onTheWayTo(page, 1);
    await camera(page, 1300);
    await lines(page);
    const was = await view(page), seen = await frames(page, walked, () => here(page), 1200), part = seen.map(share);
    expect(part[0]).toBe(0);
    expect(steps(part).length, "it grows").toBeGreaterThan(8);
    oneWay(part, .0001);
    expect(await lines(page), "a line and its edge").toEqual(["line made", "line made"]);
    expect((await camera(page)).map(call => call.split(" ").slice(0, 2).join(" "))).toEqual([`panBy ${was.split(" ")[0]}`]);
    const { stop, top, edge } = seen.at(-1);
    expect(stop[1]).toBeGreaterThan(top + 12);
    expect(stop[1]).toBeLessThan(edge - 12);
    const back = (await frames(page, walked, () => tap(button(page, "Undo")), 900)).map(share);
    expect(steps(back).length, "it goes back").toBeGreaterThan(4);
    oneWay(back, .0001);
    expect(back.at(-1)).toBe(0);
    expect(await calls(page)).toEqual(["panBy"]);
    expect(await view(page)).toBe(was);
    expect(await lines(page)).toEqual(["line removed", "line removed"]);
  });

  test("on to the next stop the map frames that stretch once, and what you've walked stays on the lines it has", async ({ page }) => {
    await ready(page, WALK);
    await onTheWayTo(page, 1);
    await here(page);
    await camera(page, 1300);
    const [far] = (await frames(page, walked, () => {}, 100)).map(share);
    await lines(page);
    const seen = (await frames(page, walked, () => on(page), 1500)).map(share);
    expect(await calls(page)).toEqual(["fitBounds"]);
    for (const part of seen) expect(part).toBeCloseTo(far, 1);
    expect(await lines(page)).toEqual([]);
    await page.emulateMedia({ colorScheme: "dark" }); // night is a change of colour, not a new line
    await expect(page.locator('.map-panel polyline[stroke="#6AA88B"]')).toHaveCount(1);
    expect(await lines(page)).toEqual([]);
  });

  test("with Less motion it's there at once, and so is the map", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await ready(page, "/?walk=acorn-street-photo-walk");
    await onTheWayTo(page, 1);
    await camera(page, 1300);
    expect(steps((await frames(page, walked, () => here(page), 900)).map(share).map(part => part.toFixed(3)))).toHaveLength(2);
    expect(await calls(page)).toEqual(["moveCamera"]);
  });

  test("a walk you've done is green all along until you walk it again: then only what you've walked is", async ({ page }) => {
    await page.addInitScript(([id, title, stops]) => localStorage.setItem("routable-profile", JSON.stringify({ ranking: [], completions: [{ id: "w1", walkId: id, title, area: "Back Bay", category: "Parks", completedAt: "2026-12-05T17:00:00.000Z",
      miles: 1.2, minutes: 40, stops: stops.length, walked: stops, path: stops.map(stop => stop.point) }] })), ["esplanade-sunset-loop", WALK_NAME, STOPS.map(({ name, placeId, lat, lng }) => ({ id: placeId, name, placeId, point: [lat, lng] }))]);
    await ready(page, WALK);
    const green = async () => share(await page.evaluate(walked)), checks = () => page.locator(".map-panel .pin img").evaluateAll(all => all.map(img => decodeURIComponent(img.src).includes("#22A06B")));
    expect(await green()).toBeCloseTo(1, 2);
    expect(await checks()).toEqual([true, true, true, true]);
    await onTheWayTo(page, 1);
    expect(await green()).toBe(0);
    expect(await checks()).toEqual([true, false, false, false]);
    await here(page);
    await page.waitForTimeout(700);
    expect(await green()).toBeGreaterThan(.05);
    expect(await green()).toBeLessThan(.95);
    expect(await checks()).toEqual([true, true, false, false]);
  });

  test("on a walk people have finished the green is as wide as the line it covers", async ({ page }) => {
    await peopleFinished(page);
    await ready(page, WALK);
    await expect.poll(async () => (await wide(page, `[stroke="${ROUTE_THEME.line}"]`)).length, "its two halos").toBe(3);
    await onTheWayTo(page, 1);
    await here(page);
    await page.waitForTimeout(700);
    const [blue, green] = [await wide(page, `[stroke="${ROUTE_THEME.line}"]`), await wide(page, `[stroke="${ROUTE_THEME.walked}"]`)];
    expect(green).toHaveLength(1);
    expect(blue).toContain(green[0]);
  });

  test.describe("the map goes along with you", () => {
    test.use({ permissions: ["geolocation"], geolocation: { latitude: STOPS[1].lat, longitude: STOPS[1].lng, accuracy: 8 } }); // where you are when you say you're at the second stop
    test("it takes over from where it stands, without a cut: after Undo, and on to the next stop", async ({ page }) => {
      await ready(page, WALK);
      await onTheWayTo(page, 1);
      await expect.poll(() => camera(page), { timeout: 15000 }).toEqual([]);
      const at = () => { const map = window.__map.live, { x, y } = map.px({ lat: 42.36, lng: -71.07 }); return [map.z, x, y]; };
      for (const press of ["Undo", /^Walk to /]) {
        await rested(page);
        await here(page);
        const room = await calls(page, 900);
        expect(room.filter(call => call !== "panBy"), "room for the card").toEqual([]);
        expect(room.length).toBeLessThan(2);
        const seen = await frames(page, at, () => tap(page.getByRole("button", { name: press })), 1600), ways = seen.slice(1).map(([z, x, y], i) => Math.hypot(x - seen[i][1], y - seen[i][2]));
        expect(new Set(seen.map(([z]) => z)).size, "at the same zoom").toBe(1);
        const whole = ways.reduce((sum, way) => sum + way, 0);
        expect(whole, `${press}: it goes to you`).toBeGreaterThan(20);
        expect(Math.max(...ways) / whole, "in no single leap").toBeLessThan(.5);
        expect(new Set(await calls(page))).toEqual(new Set(["moveCamera"]));
        await expect.poll(() => camera(page), { timeout: 15000 }).toEqual([]);
      }
    });
  });
});

test("dragging the map by one of its pins doesn't open that place", async ({ page }) => {
  await ready(page, WALK);
  const { x, y } = await pin(page, 2).boundingBox(), at = [x + 13, y + 18];
  await page.mouse.move(...at);
  await page.mouse.down();
  await page.mouse.move(at[0] + 60, at[1] + 30, { steps: 4 });
  await page.evaluate(() => window.__map.live.panBy(-60, -30)); // the real map goes with the pointer, so the pin is still under it
  await page.mouse.up();
  await page.waitForTimeout(400);
  await expect(card(page)).toHaveCount(0);
  await tap(pin(page, 2));
  await expect(title(page)).toHaveText(await nameOf(page, 2));
});

test("Tab goes through a walk's stops in their order; to one that's out of sight the map comes, and its frame stays put", async ({ page }) => {
  await ready(page, WALK);
  await page.evaluate(({ lat, lng }) => { const map = window.__map.live; map.setZoom(17); map.setCenter({ lat, lng }); }, STOPS[0]);
  await page.waitForTimeout(300);
  await pin(page, 1).focus();
  const seen = [];
  for (let i = 0; i < 4; i++) {
    seen.push(await page.evaluate(() => document.activeElement.getAttribute("aria-label")));
    await page.waitForTimeout(150);
    const { x, y } = await page.locator(":focus").boundingBox(), edge = await page.evaluate(edgeAt);
    expect(x, `${seen.at(-1)} is in sight`).toBeGreaterThan(0);
    expect(x).toBeLessThan(370);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(edge - 20);
    expect(await page.evaluate(() => [...document.querySelectorAll(".map-panel, .map-panel .map, .google-map-canvas, .google-map-canvas *")].filter(el => el.scrollTop || el.scrollLeft).length)).toBe(0);
    await page.keyboard.press("Tab");
  }
  expect(seen).toEqual(STOPS.map((stop, i) => `Stop ${i + 1}: ${stop.name}`));
});

test("a stop added while editing takes its place among the pins, for Tab as well; the others stay the same", async ({ page }) => {
  await ready(page, WALK);
  await bring(button(page, "Modify"));
  await tap(button(page, "Modify"));
  await expect(page.locator(".editor-stops")).toBeVisible();
  await page.evaluate(() => { for (const el of document.querySelectorAll(".map-panel .pin")) el.mine = true; });
  await bring(page.locator(".editor-add"));
  await tap(page.locator(".editor-add"));
  const idea = page.locator(".editor-add-list button").first();
  await bring(idea);
  await tap(idea);
  await expect(page.locator(".map-panel .pin")).toHaveCount(5);
  const pins = await page.evaluate(() => [...document.querySelectorAll(".map-panel .pin")].map(el => [el.getAttribute("aria-label").match(/^Stop (\d)/)[1], Boolean(el.mine)]));
  expect(pins.map(([n]) => n)).toEqual(["1", "2", "3", "4", "5"]);
  expect(pins.filter(([, same]) => same)).toHaveLength(4);
});

// The City Thread (e2e/thread.spec.mjs has it on the app's own map, with more of its cases).
test.describe("the walk you're changing", () => {
  test.use({ viewport: { width: 1280, height: 720 }, isMobile: false }); // beside the list: nothing covers it

  /** Changing the walk past Acorn Street. From here on every line, pin and name that's made or taken away counts. */
  async function editing(page) {
    await ready(page, "/?walk=acorn-street-photo-walk");
    await button(page, "Modify").click();
    await expect(page.locator(".editor-stops > li")).toHaveCount(4);
    await page.waitForTimeout(700);
    await page.evaluate(() => { window.__camera.length = 0; window.__map.calls.length = 0; });
  }

  test("the line goes along with every change, from the shape it has, on the same line; the camera isn't asked for anything", async ({ page }) => {
    await editing(page);
    for (const [name, moved, count] of [["Remove Louisburg Square", null, 3], ["Undo", null, 4], ["Move Louisburg Square up", "Louisburg Square", 4], ["Undo", "Louisburg Square", 4]]) {
      const seen = await frames(page, strung, () => button(page, name).click(), 800);
      expect(shapes(seen).length, `${name}: it moves`).toBeGreaterThan(5);
      if (!moved) oneWay(seen.map(({ line }) => lengthOf(line)), .5);
      else expect(Math.max(...seen.map(({ line, stops }) => offLine(stops[moved], line))), "it lets go of the one you moved").toBeGreaterThan(5);
      onTheLine(seen, ["Charles Street", "Acorn Street", "Massachusetts State House"]);
      expect(seen.at(-1).line).toHaveLength(count);
    }
    expect(await lines(page), "no line was made or taken away").toEqual([]);
    expect(await camera(page)).toEqual([]);
  });

  test("a stop you add: no camera call for one in sight, one for one that isn't; a friend's or a removed one never", async ({ page }) => {
    await editing(page);
    await page.getByRole("button", { name: /^Add a stop/ }).click();
    const add = async name => {
      await page.getByRole("searchbox", { name: "Search places" }).fill(name);
      await page.locator(".editor-add-list button", { hasText: name }).first().click();
      await expect(page.locator(".editor-undo")).toContainText(`Added ${name}`);
      return camera(page);
    };
    await button(page, "Remove Louisburg Square").click();
    expect(await add("Louisburg Square")).toEqual([]);
    expect(await add("Old North Church"), "in the North End, nearly a mile away").toEqual([expect.stringMatching(/^fitBounds/)]);
    await button(page, "Remove Charles Street").click();
    expect(await camera(page)).toEqual([]);
  });

  test("a new pin comes once the line has set off to it, one that goes fades, and the others keep theirs", async ({ page }) => {
    await editing(page);
    await page.evaluate(() => { for (const el of document.querySelectorAll(".map-panel .pin")) el.mine = true; });
    const goes = await frames(page, beads, () => button(page, "Remove Louisburg Square").click(), 600), fading = bead(goes, "Louisburg Square", true).map(pin => pin.seen);
    expect(fading.length, "it stays for a moment").toBeGreaterThan(2);
    oneWay(fading, .01);
    expect(goes.at(-1).pins).toHaveLength(3);
    joins(bead(await frames(page, beads, () => button(page, "Undo").click(), 700), "Louisburg Square"));
    expect(await page.locator(".map-panel .pin").evaluateAll(all => all.filter(el => el.mine).length)).toBe(3);
  });

  test("Modify, Cancel and Save leave the walk's pins as they are: the same ones, each with its own picture", async ({ page }) => {
    await ready(page, "/?walk=esplanade-sunset-loop"); // a bridge and a stage, which their names don't tell
    await page.evaluate(() => { for (const pin of document.querySelectorAll(".map-panel .pin")) pin.mine = pin.querySelector("img").getAttribute("src"); });
    const kept = () => [...document.querySelectorAll(".map-panel .pin")].map(pin => pin.mine === pin.querySelector("img").getAttribute("src")).join();
    for (const name of ["Modify", "Cancel", "Modify"]) expect(steps(await frames(page, kept, () => button(page, name).click(), 500)), name).toEqual(["true,true,true,true"]);
    await button(page, "Remove Public Garden").click();
    await button(page, "Save walk").click();
    await expect(button(page, "Start walk")).toBeVisible();
    await expect.poll(() => page.evaluate(`(${kept})()`), "the fourth fades").toBe("true,true,true");
  });

  test("saved, the walk draws its real path over the dashes, once; with Less motion it's simply there", async ({ page }) => {
    await editing(page);
    await button(page, "Move Louisburg Square up").click();
    await page.waitForTimeout(500);
    const seen = await frames(page, penned, () => button(page, "Save walk").click(), 1800), { stops } = await page.evaluate(`(${strung})()`);
    drawsOnce(seen, Object.values(stops));
    const whole = seen => { // from its first frame on
      expect(new Set(seen.filter(({ line }) => line.length).map(({ line }) => Math.round(lengthOf(line)))).size).toBe(1);
      return shownAs(seen);
    };
    for (let i = 0; i < 2; i++) { // looked at again, it's simply there
      expect(whole(await frames(page, penned, () => button(page, "Modify").click(), 500))).toEqual(["line", "dashes"]);
      expect(whole(await frames(page, penned, () => button(page, "Cancel").click(), 700))).toEqual(["dashes", "line"]);
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await button(page, "Modify").click();
    await button(page, "Move Louisburg Square down").click();
    expect(whole(await frames(page, penned, () => button(page, "Save walk").click(), 900))).toEqual(["dashes", "line"]);
  });

  // The line begins on the list, with the places you plan around.
  const NORTH = "Old North Church", PASTRY = "Modern Pastry"; // round the corner from each other: the map has no need to move
  test("a second place you choose: the line runs to it from the first, and pulls back when you take it out; no line is made or taken away for it", async ({ page }) => {
    await ready(page, "/");
    await plan(page, NORTH);
    const row = await found(page, PASTRY, SECOND), comes = (await frames(page, both(strung, beads), () => row.click(), 1200)).filter(({ line }) => line.length > 1);
    const long = comes.map(({ line }) => lengthOf(line));
    expect(long[0], "it sets off at the first").toBeLessThan(long.at(-1) / 4);
    expect(shapes(comes).length).toBeGreaterThan(5);
    oneWay(long, .5);
    onTheLine(comes, [NORTH]);
    joins(bead(comes, PASTRY));
    expect(steps(bead(comes, NORTH).map(({ n, seen }) => `${n} ${seen}`))).toEqual(["1 1"]);
    await lines(page);
    await camera(page);
    const goes = await frames(page, both(strung, beads), () => button(page, `Remove ${PASTRY}`).click(), 900), back = goes.map(({ line }) => lengthOf(line));
    expect(shapes(goes).length).toBeGreaterThan(5);
    oneWay(back, .5);
    expect(back.at(-1)).toBe(0);
    expect(bead(goes, PASTRY, true).length, "its pin fades").toBeGreaterThan(2);
    expect([await lines(page), await camera(page)]).toEqual([[], []]);
  });

  test("the first place you choose is a 1 whose pin comes up where it stands", async ({ page }) => {
    await ready(page, "/");
    const row = await found(page, NORTH), its = bead(await frames(page, beads, () => row.click(), 900), NORTH).map(pin => pin.seen);
    expect(steps(its).length, "it comes up").toBeGreaterThan(3);
    oneWay(its, .01);
  });

  for (const yours of [[NORTH], [NORTH, PASTRY]]) test(`a suggestion you choose runs out from your ${yours.length > 1 ? "two places, over their dashes" : "place"}, once; the map goes there in one view`, async ({ page }) => {
    await ready(page, "/");
    for (const [i, name] of yours.entries()) await plan(page, name, i ? SECOND : undefined);
    await page.evaluate(() => { for (const pin of document.querySelectorAll(".map-panel .pin")) pin.mine = true; });
    await camera(page);
    const seen = await opened(page, () => suggestion(page).click());
    runsOut(seen, yours);
    const { stops } = seen.at(-1);
    for (const { line, dashes } of seen) for (const name of yours.length > 1 ? yours : []) expect(Math.min(...[line, dashes].filter(part => part.length).map(part => offLine(stops[name], part))), `no gap at ${name}`).toBeLessThan(25);
    for (const i of yours.keys()) expect(await pin(page, i + 1).evaluate(el => el.mine), "the same pin").toBe(true);
    expect(steps(await camera(page))).toEqual([expect.stringMatching(/^fitBounds/)]);
  });

  test("any other walk you open is simply there, whatever you had chosen", async ({ page }) => {
    await ready(page, "/");
    const seen = (await opened(page, () => page.locator(".route-card").first().click())).filter(({ line, pins }) => line.length && pins.length);
    expect(new Set(seen.map(({ line }) => Math.round(lengthOf(line)))).size).toBe(1);
    for (const { pins } of seen) expect(pins.every(pin => pin.seen === 1)).toBe(true);
  });

  test("nothing of the line takes a tap while you plan: the places under it can be chosen", async ({ page }) => {
    await editing(page);
    expect(await page.evaluate(() => [...document.querySelectorAll(".map-panel polyline")].filter(line => getComputedStyle(line).pointerEvents !== "none").length)).toBe(0);
  });

  test("a heart and the night change the walks' lines, and make none", async ({ page }) => {
    await ready(page, "/?walk=acorn-street-photo-walk");
    await page.evaluate(() => { window.__map.calls.length = 0; });
    await page.locator(".heart-button").first().click();
    await page.waitForTimeout(300);
    await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
    await page.waitForTimeout(300);
    expect(await lines(page)).toEqual([]);
  });
});

test("a message on the map shows above a place's card, not under it", async ({ page }) => {
  await ready(page, WALK);
  await tap(pin(page, 1));
  await up(page);
  await tap(page.getByRole("button", { name: "Show my location" })); // nobody allowed it: the map says so
  const notice = page.locator(".map-panel .map-notice");
  await expect(notice).toContainText(/location/i);
  await page.waitForTimeout(400);
  const { y, height } = await notice.boundingBox();
  expect(y + height).toBeLessThan(await page.evaluate(cardAt));
  await expect(card(page)).toBeVisible();
});

// answer.spec.mjs asks this of every control; it runs on the app's own map, which hasn't got these
test("the buttons over Google's map ease into their press, too, and none of them trails behind the sheet it rides on", async ({ page }) => {
  await ready(page, "/");
  const ways = await page.locator(".map-panel button:visible").evaluateAll(all => all.map(el => [el.className, getComputedStyle(el).transitionProperty.split(", ")]));
  expect(ways.length).toBeGreaterThan(1);
  for (const [name, eased] of ways) expect(eased, name).toEqual(expect.arrayContaining(["scale", "filter"]));
  for (const [name, eased] of ways.filter(([name]) => name.includes("transit-toggle"))) expect(eased, `${name}: page.jsx moves it, frame by frame`).not.toContain("transform");
});

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  test("the map's buttons and Google's name stand at its foot, beside the list, in every view", async ({ page }) => {
    await ready(page, "/");
    const stands = async () => {
      for (const name of ["Show T lines", "Show my location"]) await expect(page.getByRole("button", { name })).toBeInViewport({ ratio: 1 });
      const list = await page.locator(".bottom-sheet").boundingBox();
      for (const what of [".gm-style a", ".gm-style-cc"]) {
        const box = await page.locator(`.map-panel ${what}`).boundingBox();
        expect(box.y, `${what} is at the bottom`).toBeGreaterThan(760);
        expect(box.x, `${what} is beside the list`).toBeGreaterThanOrEqual(list.x + list.width);
      }
    };
    await stands();
    await page.getByRole("button", { name: "Show T lines" }).click();
    await expect(page.getByRole("button", { name: "Hide T lines" })).toBeVisible();
    await page.getByRole("button", { name: "Hide T lines" }).click();
    await page.locator(".route-card").first().click();
    await expect(button(page, "Start walk")).toBeVisible();
    await stands();
  });
  test("a stop's card is the small dialog it was; closing it gives the pin the focus back, and the map never moved", async ({ page }) => {
    await ready(page, WALK);
    await asks(page);
    await pin(page, 2).click();
    await up(page);
    expect(await card(page).evaluate(el => el.matches(":modal"))).toBe(true);
    await expect(pin(page, 2)).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(card(page)).toHaveCount(0);
    await expect(pin(page, 2)).toBeFocused();
    expect(await asks(page, 300)).toEqual([]);
  });
});

test.describe("on a wide screen, where the tabs stand at the map's foot", () => {
  test.use({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  test("a walk opened: nothing lies over a stop", async ({ page }) => {
    await ready(page, "/?walk=eastie-skyline-loop");
    await still(page);
    expect(await page.locator(".map-panel button.pin").count()).toBeGreaterThan(2);
    expect(await partlyCovered(page)).toEqual([]);
  });
});

// ---------- the map's box gets another height ----------
// Google centers a new box anew at once, and glides to a view from what it has drawn last (fake-google-map.js, __mapGlides).
test.describe("the sheet changes, and with it how high the map is", () => {
  test.beforeEach(({ page }) => page.addInitScript(() => { window.__mapGlides = true; }));
  /** For `frames`: how high the map is, where one spot in the North End shows on the screen, and whether a walk is open. */
  const spot = () => {
    const map = window.__map.live, box = map.div.getBoundingClientRect(), { x, y } = map.px({ lat: 42.3637, lng: -71.0542 });
    return { high: box.height, at: [Math.round(box.x + x), Math.round(box.y + y)], open: Boolean(document.querySelector("#walk-title")) };
  };
  const spots = seen => steps(seen.map(({ at }) => String(at)));
  /** How far the spot jumps in the frame that gives the map its new height. */
  const jump = seen => {
    const i = seen.findIndex(({ high }, i) => i && high !== seen[i - 1].high);
    expect(i, "the map has another height").toBeGreaterThan(0);
    return Math.hypot(...seen[i].at.map((value, axis) => value - seen[i - 1].at[axis]));
  };
  const views = async page => (await asks(page)).filter(call => !call.startsWith("moveCamera"));

  test("nothing on the map jumps: it holds still, and then goes to its view, once", async ({ page }) => {
    await ready(page, "/?walk=cannoli-showdown");
    for (const name of ["Modify", "Cancel", "Start walk"]) {
      await asks(page);
      const seen = await frames(page, spot, () => tap(button(page, name)));
      expect(jump(seen), name).toBeLessThan(2);
      expect(spots(seen).length, `${name}: on its way`).toBeGreaterThan(4);
      oneWay(seen.map(({ at }) => at[1]));
      expect(await views(page), `${name}: one view`).toHaveLength(1);
      await rested(page);
    }
  });

  for (const [size, id] of [[{ width: 390, height: 664 }, "brewery-and-centre-street"], [{ width: 320, height: 568 }, "cannoli-showdown"]])
    test(`setting off, a message comes about where you are: it lies over no stop (${id}, ${size.width} px wide)`, async ({ page }) => {
      await page.setViewportSize(size);
      await ready(page, `/?walk=${id}`);
      await asks(page);
      const seen = await frames(page, spot, () => tap(button(page, "Start walk")));
      await rested(page);
      expect(jump(seen)).toBeLessThan(2);
      oneWay(seen.map(({ at }) => at[1]));
      expect(await views(page), "one view").toHaveLength(1);
      const { top, feet } = await page.evaluate(() => ({ top: document.querySelector(".map-notice").getBoundingClientRect().top, feet: [...document.querySelectorAll(".map-panel .pin img")].map(img => img.getBoundingClientRect().bottom) }));
      expect(Math.max(...feet)).toBeLessThan(top);
    });

  test("a walk you tap on the map: the same", async ({ page }) => {
    await ready(page, "/");
    await page.evaluate(() => window.__map.live.moveCamera({ center: { lat: 42.3600, lng: -71.0560 }, zoom: 14 }));
    await page.waitForTimeout(400);
    const line = await page.evaluate(() => { for (let y = 90; y < 420; y += 4) for (let x = 100; x < innerWidth - 60; x += 4) if (document.elementFromPoint(x, y)?.matches("polyline")) return [x, y]; });
    await asks(page);
    const seen = await frames(page, spot, () => page.touchscreen.tap(...line));
    await expect(button(page, "Start walk")).toBeVisible();
    expect(jump(seen)).toBeLessThan(2);
    expect(await views(page), "one view").toHaveLength(1);
  });

  for (const [from, there] of [
    ["the list that's pulled up over it", async page => { const card = page.locator('.route-card[data-walk="cannoli-showdown"]'); await bring(card); return card; }],
    ["Me", async page => { await tap(tab(page, "Me")); await expect(page.locator(".profile-page")).toBeVisible(); const row = page.locator(".profile-page").getByRole("button", { name: /Cannoli Showdown/ }).first(); await bring(row); return row; }],
  ]) test(`a walk opened from ${from}: the map is there before you see it`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("routable-profile", JSON.stringify({ completions: [], ranking: [], favorites: ["cannoli-showdown"] })));
    await ready(page, "/");
    const card = await there(page);
    const seen = await frames(page, spot, () => tap(card));
    const on = seen.filter(({ open }) => open);
    expect(on.length).toBeGreaterThan(10);
    expect(spots(on), "the map stands still from the walk's first frame on").toHaveLength(1);
  });

  test("with Less motion it's there at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await ready(page, "/?walk=cannoli-showdown");
    for (const name of ["Modify", "Cancel", "Start walk"]) {
      const seen = await frames(page, spot, () => tap(button(page, name)));
      expect(spots(seen).length, `${name}: before and after, nothing between`).toBeLessThanOrEqual(2);
      await rested(page);
    }
  });
});

test("Google's credits stay out of reach (it has built them another way): then the map ends where the sheet begins, and nothing of them is covered", async ({ page }) => {
  await page.addInitScript(() => { window.__mapNoCredits = true; });
  await ready(page, WALK);
  await expect(page.locator(".map-panel")).toHaveAttribute("data-credits", "unknown", { timeout: 8000 });
  const both = () => page.evaluate(() => [document.querySelector(".map-panel").getBoundingClientRect().bottom, document.querySelector(".bottom-sheet").getBoundingClientRect().top]);
  for (const name of [null, "Start walk"]) {
    if (name) { await tap(button(page, name)); await rested(page); }
    const [foot, edge] = await both();
    expect(foot, name ?? "the walk's page").toBeLessThanOrEqual(edge + 1);
  }
});
test("they come a moment after the map's first picture, and the map isn't cut short for that", async ({ page }) => {
  await page.goto(WALK);
  await expect(page.locator(".map-panel .gm-style-cc")).toBeAttached();
  await page.waitForTimeout(5500); // longer than the app waits for them
  expect(await page.locator(".map-panel").getAttribute("data-credits")).toBeNull();
});

// ---------- a stop's name on a phone ----------
const { normalizeRoutePayload } = await import("../lib/routes.mjs"), { PAGE_NOW } = await import("./test.mjs");
const SHOWN = normalizeRoutePayload(JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url), "utf8")), PAGE_NOW).map(walk => walk.id);
const PARTS = 6;
/** The map's camera has stood still for a third of a second, in the page's own time: the app has framed the walk and placed the names. */
const mapRests = page => page.evaluate(() => new Promise(done => {
  let was = "", same = 0;
  const look = () => { const map = window.__map.live, c = map.getCenter(), now = `${map.z} ${c.lat()} ${c.lng()}`; same = now === was ? same + 1 : 0; was = now; if (same > 24) done(); else requestAnimationFrame(look); };
  look();
}));
/** Every stop's name that shows, with what's wrong with it: cut off at the map's edge, on another stop's pin, on another name. A pin that's out of sight counts for nothing. */
const badNames = page => page.evaluate(() => {
  const box = el => el.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1, foot = box(document.querySelector(".bottom-sheet")).top;
  const pins = new Map([...document.querySelectorAll(".map-panel .pin")].map(pin => { const { left, top } = box(pin), style = getComputedStyle(pin), x = left + parseFloat(style.getPropertyValue("--x")), y = top + parseFloat(style.getPropertyValue("--y"));
    return [pin.getAttribute("aria-label").replace(/^Stop \d+: /, ""), { x, y, left: x - 13, right: x + 13, top: y - 13, bottom: y + 13 }]; }));
  const seen = [...pins].filter(([, { x, y }]) => x > 0 && x < innerWidth && y > 0 && y < foot).map(([name]) => name);
  const names = [...document.querySelectorAll(".map-panel .stop-label")].filter(el => el.checkVisibility({ visibilityProperty: true }) && seen.includes(el.textContent));
  return { shown: names.length, stops: names.length ? seen.length : 0, bad: names.flatMap((el, i) => { const b = box(el), what = `${el.textContent} (${el.dataset.side})`; return [
    (b.left < 0 || b.right > innerWidth) && `${what}: cut off by ${Math.round(Math.max(-b.left, b.right - innerWidth))} px`,
    [...pins.values()].some(pin => hit(b, pin)) && `${what}: on a pin`, names.some((other, j) => j > i && hit(b, box(other))) && `${what}: on a name`].filter(Boolean); }) };
});
for (let part = 0; part < PARTS; part++) test(`every walk on a phone, ${part + 1} of ${PARTS}: no stop's name is cut off or lies on a pin or another name, at 390 and 320 px`, async ({ page }) => {
  test.slow();
  await page.addInitScript(() => sessionStorage.removeItem("routable.googleCalls.v2")); // a tab may load Google's map only a few times (lib/api-budget.mjs)
  const wrong = [], count = { shown: 0, stops: 0 };
  for (const id of SHOWN.filter((_, i) => i % PARTS === part)) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/?walk=${id}`);
    await page.waitForFunction(() => document.querySelector("#walk-title") && window.__map?.live && document.querySelectorAll(".map-panel .pin").length > 1);
    // names show from zoom 15: a walk framed from further off is looked at close up too, round its middle
    for (const [width, height, zoom] of [[390, 844], [390, 844, 16], [320, 568], [320, 568, 16]]) {
      if (zoom) await page.evaluate(zoom => window.__map.live.setZoom(zoom), zoom);
      else { await page.setViewportSize({ width, height }); await page.waitForTimeout(100); }
      await mapRests(page);
      const { shown, stops, bad } = await badNames(page);
      count.shown += shown; count.stops += stops;
      wrong.push(...bad.map(what => `${id} at ${width}${zoom ? ", close up" : ""}: ${what}`));
    }
  }
  test.info().annotations.push({ type: "names", description: `${count.shown} of ${count.stops}` });
  expect(wrong).toEqual([]);
  expect(count.shown / count.stops, `${count.shown} of ${count.stops} names are there`).toBeGreaterThan(.8); // 93% over all of them; which walks share a sixth goes with the season
});
