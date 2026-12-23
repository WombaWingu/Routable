import { readFileSync } from "node:fs";
import { test, expect } from "./test.mjs";
import { addressBar, asked, bareMap, bring, button, card, cardAt, edgeAt, finger, frames, likeSafari, list, mapAt, nameOf, oneWay, pin, ringOff, slowly, steps, still, tap, title, up, walk } from "./frames.mjs";

// The place card beside the map (docs/architecture/motion.md › Places on the map): on a phone the map stays in use while a
// place's card is up, so going from place to place is one tap each. The live map's side of it is in live-map.spec.mjs.
test.describe.configure({ mode: "parallel" });
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")));

test("five places take five taps, and the card stays where it is", async ({ page }) => {
  await walk(page);
  await tap(pin(page, 1));
  await up(page);
  const rest = await page.evaluate(cardAt);
  const seen = await frames(page, cardAt, async () => {
    for (const n of [2, 3, 4, 1]) {
      await tap(pin(page, n));
      await expect(title(page)).toHaveText(await nameOf(page, n));
      await expect(pin(page, n)).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".place-facts:not([inert]) .place-on-walk")).toContainText(`Stop ${n} of 4`);
    }
  }, 500);
  expect(steps(seen)).toEqual([rest]);
});

test("the map is in use while a card is up: nothing dims it, and it follows the finger", async ({ page }) => {
  await walk(page);
  await tap(pin(page, 1));
  await up(page);
  expect(await card(page).evaluate(el => el.matches(":modal"))).toBe(false);
  const at = async () => { const box = await pin(page, 1).boundingBox(); return [box.x, box.y]; }, [x, y] = await at();
  const touch = await finger(page);
  await touch.down(150, 60);
  for (let i = 1; i <= 10; i++) await touch.move(150 - i * 5, 60 + i * 2);
  await touch.up();
  await page.waitForTimeout(300);
  const [toX, toY] = await at();
  expect(toX - x).toBeCloseTo(-50, -1);
  expect(toY - y).toBeCloseTo(20, -1);
  await expect(card(page)).toBeVisible(); // a map that was moved wasn't tapped
});

// ---------- the pins ----------
/** How far each pin's face stands from its stop on the map, in px. */
const off = page => page.evaluate(() => [...document.querySelectorAll(".map-panel .pin")].map(pin => {
  const map = document.querySelector(".map-panel .map"), face = pin.querySelector("img, .pin-face"), box = face.getBoundingClientRect(), grown = box.width / face.offsetWidth;
  const [, x, y] = face.src ? decodeURIComponent(face.src).match(/<circle cx="([\d.]+)" cy="([\d.]+)"/).map(Number) : [0, face.offsetWidth / 2, face.offsetHeight / 2];
  const at = map.getBoundingClientRect();
  return Math.round(Math.hypot(box.x + x * grown - at.x - map.clientLeft - parseFloat(pin.style.left), box.y + y * grown - at.y - map.clientTop - parseFloat(pin.style.top)));
}));
const ring = () => [...document.querySelectorAll(".map-panel .pin")].map(pin => Number(getComputedStyle(pin, "::after").opacity));
const size = n => `(() => { const face = document.querySelector('.map-panel [aria-label^="Stop ${n}: "] :is(img, .pin-face)'); return face.getBoundingClientRect().width / face.offsetWidth; })`;

test("the chosen pin grows where it stands and its ring comes up behind it, the last one gives both back, and no other pin moves", async ({ page }) => {
  await walk(page);
  expect(await page.evaluate(ring)).toEqual([0, 0, 0, 0]);
  await tap(pin(page, 1));
  await up(page);
  expect(await page.evaluate(ring)).toEqual([1, 0, 0, 0]);
  await slowly(page, .2);
  const grows = steps((await frames(page, size(2), () => tap(pin(page, 2)), 1400)).map(value => Math.round(value * 100) / 100));
  expect(grows[0]).toBe(1);
  expect(grows.at(-1)).toBe(1.38);
  expect(grows.length, `it grows: ${grows.join(" ")}`).toBeGreaterThan(5);
  oneWay(grows, 0);
  expect(await page.evaluate(ring)).toEqual([0, 1, 0, 0]);
  expect(await page.evaluate(`${size(1)}()`)).toBe(1);
  expect(await off(page)).toEqual([0, 0, 0, 0]);
  expect(await ringOff(pin(page, 2))).toBeLessThan(.6);
});

test("a walk someone has finished wears a glow, and its pins stand on their stops all the same", async ({ page }) => {
  const { plans } = JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url), "utf8")), popular = plans.find(item => item.slug === "esplanade-sunset-loop");
  await page.route(/\/rest\/v1\/popular_routes/, route => route.fulfill({ headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    json: [{ id: "r1", name: popular.name, completed_users: 3, popular_route_stops: popular.stops.map((stop, i) => ({ position: i, places: { google_place_id: stop.placeId } })) }] }));
  await walk(page);
  await expect(page.locator(".map-panel .pin img")).toHaveCount(4);
  expect(await off(page)).toEqual([0, 0, 0, 0]);
  await tap(pin(page, 2));
  await up(page);
  expect(await off(page)).toEqual([0, 0, 0, 0]);
});

// ---------- room for the pin ----------
const pins = () => [...document.querySelectorAll(".map-panel .pin")].map(pin => `${Math.round(parseFloat(pin.style.left))},${Math.round(parseFloat(pin.style.top))}`).join(" ");
const lowest = () => Math.max(...[...document.querySelectorAll(".map-panel .pin")].map(pin => parseFloat(pin.style.top)));
/** Drags the bare map by hand, slowly enough that it stops where the finger lifts. */
async function drag(page, across, down) {
  const touch = await finger(page);
  await touch.down(150, 120);
  for (let i = 1; i <= 12; i++) await touch.move(150 + across * i / 12, 120 + down * i / 12);
  await touch.up();
  await page.waitForTimeout(200);
}

test("as the card comes the map makes room for every pin of the walk, once; after that, going from pin to pin doesn't move it", async ({ page }) => {
  await walk(page);
  await drag(page, 0, 24); // the lowest pins are under where the card will be
  await tap(pin(page, 1));
  await up(page);
  expect(await page.evaluate(lowest)).toBeCloseTo(await page.evaluate(cardAt) - 44, 0);
  const seen = await frames(page, pins, async () => { for (const n of [2, 3, 4, 1]) { await tap(pin(page, n)); await page.waitForTimeout(250); } }, 600);
  expect(steps(seen)).toHaveLength(1);
});

test("a pin the card half covers comes up clear of it, and the map stops there", async ({ page }) => {
  await walk(page);
  await tap(pin(page, 1));
  await up(page);
  await drag(page, 0, 36);
  const edge = await page.evaluate(cardAt);
  expect(await page.evaluate(lowest)).toBeCloseTo(edge - 8, 0);
  const low = await page.evaluate(() => { const all = [...document.querySelectorAll(".map-panel .pin")], tops = all.map(pin => parseFloat(pin.style.top)); return tops.indexOf(Math.max(...tops)) + 1; });
  const box = await pin(page, low).boundingBox();
  const way = steps((await frames(page, lowest, () => page.touchscreen.tap(box.x + box.width / 2, box.y + 6), 900)).map(Math.round));
  oneWay(way, 0);
  expect(way.length, `it glides: ${way.join(" ")}`).toBeGreaterThan(5);
  expect(way.at(-1)).toBeCloseTo(edge - 44, 0);
});

test("a finger stops the map while it's making room, and a tap there does nothing more: aimed at a pin that has just moved, it mustn't close the card", async ({ page }) => {
  await walk(page);
  await drag(page, 0, 24);
  const touch = await finger(page), from = await page.evaluate(lowest);
  await tap(pin(page, 1));
  await page.waitForFunction(from => Math.max(...[...document.querySelectorAll(".map-panel .pin")].map(pin => parseFloat(pin.style.top))) < from - 3, from, { polling: "raf" });
  await touch.down(150, 60);
  const held = await page.evaluate(lowest);
  await page.waitForTimeout(150); // a tap: the finger is down for a moment
  expect(await page.evaluate(lowest)).toBeCloseTo(held, 0);
  await touch.up();
  expect(held, `it was on its way: ${from}`).toBeGreaterThan(await page.evaluate(cardAt) - 44 + 2);
  await page.waitForTimeout(400);
  await expect(card(page)).toBeVisible();
  await bareMap(page);
  await expect(card(page)).toHaveCount(0); // the map stands still: now it's a tap beside the card
});

test("a stop chosen in the list brings its pin into the map, however far the map was moved", async ({ page }) => {
  await walk(page);
  await drag(page, 0, 190);
  await drag(page, 0, 190);
  const stop = page.locator(".plan-stop > button").nth(1);
  await bring(stop);
  await tap(stop);
  await up(page);
  const box = await pin(page, 2).boundingBox();
  expect(box.y + box.height / 2).toBeLessThanOrEqual(await page.evaluate(cardAt) - 43);
  expect(box.y).toBeGreaterThan(0);
});

test("with Less motion the ring, the grown pin, the card and the map's room are simply there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await walk(page);
  await drag(page, 0, 24);
  const seen = await frames(page, `() => [Math.round((${lowest})()), Math.round(${size(1)}() * 100), (${cardAt})()].join(" ")`, () => tap(pin(page, 1)), 700);
  const way = steps(seen);
  expect(way.length, way.join(" | ")).toBeLessThanOrEqual(3); // as it was, the pin and the card, the map
  expect(seen.indexOf(way.at(-1)) - seen.indexOf(way[1]), "frames the map waits for a card that doesn't travel").toBeLessThanOrEqual(2);
  expect(await page.evaluate(lowest)).toBeCloseTo(await page.evaluate(cardAt) - 44, 0);
});

// ---------- the words ----------
test("the next place's words cross with the last one's: the card is never empty, and its X never moves", async ({ page }) => {
  await walk(page);
  await tap(pin(page, 1));
  await up(page);
  await slowly(page, .2);
  const second = await nameOf(page, 2);
  const seen = await frames(page, () => {
    const card = document.querySelector("dialog.place-profile"), x = card.querySelector(".place-close"), box = x.getBoundingClientRect();
    return [[...card.querySelectorAll(".place-facts")].map(el => [el.querySelector("h2").textContent, Number(getComputedStyle(el).opacity)]), `${Math.round(box.x)} ${Math.round(box.y)} ${getComputedStyle(x).opacity}`];
  }, () => tap(pin(page, 2)), 1400);
  expect(steps(seen.map(([, x]) => x))).toHaveLength(1);
  const crossing = seen.filter(([words]) => words.length > 1);
  expect(crossing.length, "both are there for a while").toBeGreaterThan(5);
  for (const [words] of seen) expect(Math.max(...words.map(([, shows]) => shows)), JSON.stringify(words)).toBeGreaterThan(.3);
  expect(seen.at(-1)[0]).toEqual([[second, 1]]);
});

test("the chosen pin again changes nothing", async ({ page }) => {
  await walk(page);
  await tap(pin(page, 1));
  await up(page);
  const calls = await asked(page);
  const seen = await frames(page, () => document.querySelector("dialog.place-profile").innerText + document.querySelectorAll(".place-facts").length, () => tap(pin(page, 1)), 700);
  expect(steps(seen)).toHaveLength(1);
  expect(await asked(page)).toBe(calls);
  await expect(card(page)).toBeVisible();
});

test("five places within a second: Google is asked about the last one only, and every one shows the walk's own words at once", async ({ page }) => {
  // the app waits 300 ms for the next tap; here five times as long, so a busy machine still taps in time
  await page.addInitScript(() => { const wait = window.setTimeout; window.setTimeout = (then, ms, ...rest) => wait(then, ms === 300 ? 1500 : ms, ...rest); });
  await walk(page);
  const calls = await asked(page);
  for (const n of [1, 2, 3, 2, 3]) {
    await tap(pin(page, n));
    expect(await title(page).innerText()).toBe(await nameOf(page, n));
    await page.waitForTimeout(120);
  }
  expect(await asked(page), "not on the way").toBe(calls);
  await page.waitForTimeout(2100);
  expect(await asked(page)).toBe(calls + 1);
});

// ---------- the focus and the ways out ----------
test("a place's name has the focus when its card comes up, and at every hop: a screen reader hears where you are", async ({ page }) => {
  await walk(page);
  await likeSafari(page);
  for (const n of [1, 3, 2]) {
    await tap(pin(page, n));
    await expect(title(page)).toHaveText(await nameOf(page, n));
    await expect(title(page)).toBeFocused();
    await up(page);
  }
});

test("opened with the keyboard, the card's name wears our ring, all the way round", async ({ page }) => {
  await walk(page);
  await pin(page, 2).focus();
  await page.keyboard.press("Enter");
  await up(page);
  await expect(title(page)).toBeFocused();
  expect(await title(page).evaluate(el => { const look = getComputedStyle(el); return [look.outlineStyle, parseFloat(look.outlineWidth) + parseFloat(look.outlineOffset) <= 0]; })).toEqual(["solid", true]); // nothing of it outside, where the card cuts it off
});

const CLOSE = { "its X": page => tap(button(page, "Close place")), Escape: page => page.keyboard.press("Escape"), "the browser's Back": page => page.goBack(), "a tap on the bare map": bareMap };
for (const [how, close] of Object.entries(CLOSE)) test(`closed with ${how}, the card goes down the way it came; its pin stays chosen and has the focus again`, async ({ page }) => {
  await walk(page);
  await likeSafari(page);
  await tap(pin(page, 1));
  await up(page);
  await tap(pin(page, 3));
  await up(page);
  const way = steps(await frames(page, cardAt, () => close(page), 700));
  expect(way.at(-1)).toBe("gone");
  expect(way.length, `on its way for a while: ${way.join(" ")}`).toBeGreaterThan(5);
  oneWay(way.slice(0, -1));
  await expect(pin(page, 3)).toHaveAttribute("aria-pressed", "true");
  await expect(pin(page, 3)).toBeFocused();
  await expect(button(page, "Start walk")).toBeVisible();
});

test("Escape closes the card when the map has the focus, too", async ({ page }) => {
  await walk(page);
  await tap(pin(page, 1));
  await up(page);
  await page.locator(".map-panel .map").focus();
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect(button(page, "Start walk")).toBeVisible();
});

test("what the card covers can't be reached while it's up, and can again as it sets off", async ({ page }) => {
  await walk(page);
  const reach = () => page.evaluate(() => [".bottom-sheet", ".bottom-nav", ".map-panel"].map(part => !document.querySelector(part).inert));
  await tap(pin(page, 1));
  await up(page);
  expect(await reach()).toEqual([false, false, true]);
  await slowly(page);
  await tap(button(page, "Close place"));
  await expect.poll(reach).toEqual([true, true, true]);
  await expect(card(page)).toBeVisible(); // still on its way down
});

test("a finger on the card moves the card's words, never the page under it", async ({ page }) => {
  await walk(page);
  await tap(pin(page, 1));
  await up(page);
  const y = await page.evaluate(() => scrollY), touch = await finger(page);
  for (const [from, to] of [[600, 420], [420, 640]]) {
    await touch.down(195, from);
    for (let i = 1; i <= 8; i++) await touch.move(195, from + (to - from) * i / 8);
    await touch.up();
    await page.waitForTimeout(500);
  }
  expect(await page.evaluate(() => scrollY)).toBe(y);
});

// ---------- turning round ----------
test("closed while it's still coming up, the card turns round where it is", async ({ page }) => {
  await walk(page);
  await slowly(page);
  const way = steps(await frames(page, cardAt, async () => {
    await tap(pin(page, 1));
    await page.waitForTimeout(700);
    await page.keyboard.press("Escape");
  }, 2600)).filter(top => top !== "gone"), turn = way.indexOf(Math.min(...way));
  expect(turn).toBeGreaterThan(3);
  expect(way.length - turn).toBeGreaterThan(3);
  oneWay(way.slice(0, turn + 1), 4);
  oneWay(way.slice(turn), 4);
  way.forEach((top, i) => { if (i) expect(Math.abs(top - way[i - 1]), way.join(" ")).toBeLessThan(90); });
  await expect(card(page)).toHaveCount(0);
});

for (const n of [1, 3]) test(`a pin tapped while the card is leaving brings it back up from where it is, ${n === 1 ? "the same place" : "with the next place"}; then one Back closes it and the next leaves the walk`, async ({ page }) => {
  await list(page);
  const walkCard = page.locator(`.route-card[data-walk="esplanade-sunset-loop"]`);
  await bring(walkCard);
  await tap(walkCard);
  await still(page);
  await tap(pin(page, 1));
  await up(page);
  const rest = await page.evaluate(cardAt), words = await nameOf(page, n), spot = await pin(page, n).boundingBox();
  await slowly(page);
  const way = steps(await frames(page, cardAt, async () => {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    await page.touchscreen.tap(spot.x + spot.width / 2, spot.y + spot.height / 2);
  }, 4200));
  expect(way, way.join(" ")).not.toContain("gone");
  expect(way[0]).toBe(rest);
  expect(way.at(-1)).toBe(rest);
  const low = way.indexOf(Math.max(...way));
  oneWay(way.slice(0, low + 1), 4);
  oneWay(way.slice(low), 4);
  await expect(title(page)).toHaveText(words);
  await expect(title(page)).toBeFocused();
  await page.goBack();
  await expect(card(page)).toHaveCount(0, { timeout: 8000 });
  await expect(button(page, "Start walk")).toBeVisible();
  await page.goBack();
  await expect(walkCard).toBeFocused();
});

test("closed and opened again in the same breath, one Back still closes the card and the next one leaves the walk", async ({ page }) => {
  await list(page);
  const walkCard = page.locator(`.route-card[data-walk="esplanade-sunset-loop"]`);
  await bring(walkCard);
  await tap(walkCard);
  await still(page);
  await tap(pin(page, 1));
  await up(page);
  await page.evaluate(() => { document.querySelector(".place-close").click(); document.querySelector('.map-panel [aria-label^="Stop 3: "]').click(); });
  await up(page);
  await expect(title(page)).toHaveText(await nameOf(page, 3));
  await page.goBack();
  await expect(card(page)).toHaveCount(0);
  await expect(button(page, "Start walk")).toBeVisible();
  await page.goBack();
  await expect(walkCard).toBeFocused();
});

test("any number of places is one step of the browser's Back", async ({ page }) => {
  await walk(page);
  const before = await page.evaluate(() => history.length);
  for (const n of [1, 2, 3]) { await tap(pin(page, n)); await up(page); }
  expect(await page.evaluate(() => history.length)).toBe(before + 1);
  await page.goBack();
  await expect(card(page)).toHaveCount(0);
  await expect(button(page, "Start walk")).toBeVisible();
});

// ---------- what's under it ----------
const rowAt = () => Math.round(document.querySelectorAll(".plan-stop > button")[1].getBoundingClientRect().top);
const three = `() => [(${edgeAt})(), (${rowAt})(), (${cardAt})()]`;
const whole = page => page.locator(".bottom-sheet").evaluate(el => getComputedStyle(el).clipPath === "none");

test("a stop chosen in the list: the list's edge goes down behind the card like a curtain and shows the map; closing brings the list back over it, on that stop. The list itself never moves", async ({ page }) => {
  await walk(page);
  const stop = page.locator(".plan-stop > button").nth(1);
  await bring(stop);
  const y = await page.evaluate(() => scrollY), row = await page.evaluate(rowAt);
  const opens = await frames(page, three, () => tap(stop), 900), gives = steps(opens.map(([edge]) => edge));
  oneWay(gives);
  expect(gives[0]).toBe(0);
  expect(gives.at(-1), "nothing of it shows above the card").toBeGreaterThanOrEqual(opens.at(-1)[2]);
  expect(gives.length, `it goes, it isn't just gone: ${gives.join(" ")}`).toBeGreaterThan(5);
  await up(page);
  expect(await page.evaluate(() => scrollY), "at the page's top Safari would open its address bar").toBe(y);
  const closes = await frames(page, three, () => tap(button(page, "Close place")), 700), comes = steps(closes.map(([edge]) => edge));
  oneWay(comes);
  expect([comes[0], comes.at(-1)]).toEqual([gives.at(-1), 0]);
  expect(comes.length, `it comes, it isn't just there: ${comes.join(" ")}`).toBeGreaterThan(5);
  expect(steps([...opens, ...closes].map(([, row]) => row))).toEqual([row]);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  await expect(stop).toBeFocused();
  expect(await whole(page)).toBe(true);
});

test("Safari's address bar folds away over a pulled-up list and opens again: the map, its pins and the card stay where they are", async ({ page }) => {
  const bar = await addressBar(page);
  await walk(page);
  await still(page);
  const before = await page.evaluate(mapAt), stop = page.locator(".plan-stop > button").nth(1);
  await bring(stop);
  expect(steps(await frames(page, mapAt, bar.folds, 1200))).toEqual([before]);
  await tap(stop);
  await up(page);
  expect(steps(await frames(page, `() => (${mapAt})() + " " + (${cardAt})()`, bar.opens, 1200))).toHaveLength(1);
});

test("something comes in late on a list that's pulled up over the map: the walk keeps its size there, for when the list is down again", async ({ page }) => {
  await walk(page);
  await still(page);
  const before = await page.evaluate(mapAt);
  await bring(page.locator(".plan-stop > button").nth(1));
  await page.addStyleTag({ content: ".plan-detail { padding-bottom: 80px; }" });
  await page.waitForTimeout(500);
  expect(await page.evaluate(mapAt)).toBe(before);
});

test("turned on its side beside a card from the list, the page is whole again", async ({ page }) => {
  await walk(page);
  const stop = page.locator(".plan-stop > button").nth(1);
  await bring(stop);
  await tap(stop);
  await up(page);
  expect(await whole(page)).toBe(false);
  await page.setViewportSize({ width: 932, height: 430 }); // from 900 px the sheet is a panel beside the map
  await expect.poll(() => whole(page)).toBe(true);
});

/** A place found in the list, which is pulled up over the map, and its card. */
async function fromTheList(page) {
  await list(page);
  const field = page.locator("input[type=search]").first();
  await bring(field);
  await field.fill("Old North Church");
  const found = page.locator("button", { hasText: /^Old North Church/ }).first();
  await expect(found).toBeVisible();
  await bring(found);
  expect(await page.evaluate(() => scrollY - document.querySelector(".sheet-peek-mark").offsetTop), "it's pulled up").toBeGreaterThan(20);
  await tap(found);
  await up(page);
  expect(await whole(page)).toBe(false);
}
const peek = () => [Math.round(scrollY), document.querySelector(".sheet-peek-mark").offsetTop];
for (const [what, action, there] of [
  ["Directions", card => card.getByRole("button", { name: "Directions", exact: true }), async page => { await expect(page.locator(".directions-panel")).toBeVisible(); await still(page); const [y, mark] = await page.evaluate(peek); expect(y).toBe(mark); }],
  ["Start here", card => card.getByRole("button", { name: "Start here" }), async page => { await expect(page.getByRole("heading", { name: "Walks from Old North Church" })).toBeInViewport(); await still(page); expect(await page.evaluate(() => Math.round(document.querySelector(".start-here").getBoundingClientRect().top))).toBe(76); }], // page.jsx › showAnswer
  ["Add to walk", card => card.getByRole("button", { name: "Add to walk" }), async page => { await expect(page.locator(".editor-stops")).toContainText("Old North Church"); await still(page); expect(await page.evaluate(() => scrollY)).toBe(0); }],
  ["a walk it's on", card => card.locator(".place-walks button").first(), async page => { await expect(button(page, "Start walk")).toBeVisible(); await still(page); expect(await page.evaluate(() => scrollY)).toBe(0); }],
]) test(`from a card opened in the list to ${what}: the page that comes is whole, and where it belongs`, async ({ page }) => {
  await fromTheList(page);
  await bring(action(card(page)));
  await tap(action(card(page)));
  await expect(card(page)).toHaveCount(0);
  await there(page);
  expect(await whole(page)).toBe(true);
});

test("closed while the list is still giving way: it turns round where it is, and is where you left it", async ({ page }) => {
  await walk(page);
  const stop = page.locator(".plan-stop > button").nth(1);
  await bring(stop);
  const y = await page.evaluate(() => scrollY);
  await slowly(page);
  const way = steps((await frames(page, three, async () => {
    await tap(stop);
    await page.waitForTimeout(900);
    await page.keyboard.press("Escape");
  }, 2600)).map(([edge]) => edge)), turn = way.indexOf(Math.max(...way));
  expect(turn).toBeGreaterThan(3);
  expect(way.length - turn).toBeGreaterThan(3);
  oneWay(way.slice(0, turn + 1));
  oneWay(way.slice(turn));
  await expect(card(page)).toHaveCount(0);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  await expect(stop).toBeFocused();
});

test("gone on from there to a pin: closing leaves you at the map, on that pin", async ({ page }) => {
  await walk(page);
  const stop = page.locator(".plan-stop > button").nth(1);
  await bring(stop);
  await tap(stop);
  await up(page);
  await tap(pin(page, 3));
  await up(page);
  await tap(button(page, "Close place"));
  await expect(card(page)).toHaveCount(0);
  await still(page);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(await whole(page)).toBe(true);
  await expect(pin(page, 3)).toBeFocused();
});

/** A spot on one of the walks' lines that a finger can reach above the card. */
const walkLine = page => page.evaluate(() => {
  const cardTop = document.querySelector("dialog.place-profile").getBoundingClientRect().top;
  for (let y = 70; y < cardTop - 10; y += 4) for (let x = 10; x < innerWidth - 60; x += 4) if (document.elementFromPoint(x, y)?.matches(".route-hit")) return [x, y];
});
test("a walk tapped on the map beside a card opens, and the card goes", async ({ page }) => {
  await list(page);
  await exploring(page);
  const [first] = await reachable(page);
  await tap(page.locator(`.poi-marker[aria-label="${first}"]`));
  await up(page);
  await page.touchscreen.tap(...await walkLine(page));
  await expect(card(page)).toHaveCount(0);
  await expect(button(page, "Start walk")).toBeVisible();
  await expect(page.locator("#walk-title")).toBeInViewport();
});

// ---------- while exploring ----------
/** Zoomed in until places show on the map. */
async function exploring(page) {
  await page.locator(".map-panel .map").focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("+");
  await expect(page.locator(".poi-marker").first()).toBeAttached({ timeout: 10000 });
  await page.waitForTimeout(600);
}
/** The names of the places a finger can reach above the card. */
const reachable = page => page.evaluate(() => [...document.querySelectorAll(".map-panel .poi-marker")].filter(el => {
  const { x, y, height } = el.getBoundingClientRect();
  return x > 6 && x < innerWidth - 60 && y > 64 && y < innerHeight * .44 - 50 && document.elementFromPoint(x + 11, y + height / 2)?.closest(".poi-marker") === el;
}).map(el => el.getAttribute("aria-label")));
const touch = async (page, name) => { const box = await page.locator(`.poi-marker[aria-label="${name}"]`).boundingBox(); await page.touchscreen.tap(box.x + 11, box.y + box.height / 2); };

test("while exploring, the other places stay on the map beside a card, one tap away; one you've looked at is simply there again", async ({ page }) => {
  await list(page);
  await exploring(page);
  const [first, second] = await reachable(page), all = await page.locator(".poi-marker").count();
  expect(second, "two places to go between").toBeTruthy();
  const at = async () => { const { x, y } = await page.locator(`.poi-marker[aria-label="${first}"]`).boundingBox(); return [Math.round(x), Math.round(y)]; }, stood = await at();
  await touch(page, first);
  await up(page);
  expect(await at(), "a place that's clear of the card leaves the map alone").toEqual(stood);
  await expect(card(page).locator(".place-address")).toBeVisible();
  expect(await page.locator(".poi-marker").count()).toBe(all);
  await touch(page, second);
  await expect(title(page)).toHaveText(second);
  await expect(card(page).locator(".place-address")).toBeVisible();
  await page.waitForTimeout(400);
  const calls = await asked(page);
  const seen = await frames(page, () => { const facts = document.querySelector(".place-facts:not([inert])"); return facts.querySelector("h2").textContent + (facts.querySelector(".place-loading") ? " waiting" : " there"); }, () => touch(page, first), 700);
  expect(steps(seen)).toEqual([`${second} there`, `${first} there`]);
  expect(await asked(page)).toBe(calls);
});

test("Pick on the map: the places are there to tap while a walk is edited, and the one you add is in the walk", async ({ page }) => {
  await walk(page);
  await bring(button(page, "Modify"));
  await tap(button(page, "Modify"));
  await expect(page.locator(".editor-stops")).toBeVisible();
  await bring(page.locator(".editor-add"));
  await tap(page.locator(".editor-add"));
  await bring(button(page, "Pick on the map"));
  await tap(button(page, "Pick on the map"));
  await still(page);
  await expect(page.getByText("Tap a place on the map to add it to your walk.")).toBeVisible();
  await expect.poll(async () => (await reachable(page)).length, { timeout: 10000 }).toBeGreaterThan(0);
  await expect(page.locator(".map-panel .pin").first()).toBeAttached(); // the walk's own stops stay
  const [name] = await reachable(page);
  await touch(page, name);
  await up(page);
  await expect(title(page)).toHaveText(name);
  await tap(card(page).getByRole("button", { name: "Add to walk" }));
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator(".editor-stops")).toContainText(name);
  await expect(page.locator(".map-panel .poi-marker")).toHaveCount(0); // picked: the map is the walk's again
});

test("a place picked in the search stands on the map with its own marker, ring and all, clear of its card", async ({ page }) => {
  await list(page);
  const field = page.locator("input[type=search]").first();
  await bring(field);
  await field.fill("Old North Church"); // a stop on one of our walks: no marker among the places around you
  const found = page.locator("button", { hasText: /^Old North Church/ }).first();
  await expect(found).toBeVisible();
  await bring(found);
  await tap(found);
  await up(page);
  const marker = page.locator('.poi-marker[aria-label="Old North Church"]');
  await expect(marker).toHaveAttribute("aria-pressed", "true");
  const { y, height } = await marker.boundingBox();
  expect(y + height / 2).toBeLessThanOrEqual(await page.evaluate(cardAt) - 43);
  expect(y).toBeGreaterThan(50);
  expect(await ringOff(marker)).toBeLessThan(.6);
  const { ring, words } = await marker.evaluate(el => ({ ring: el.querySelector(".poi-dot").getBoundingClientRect().x + el.querySelector(".poi-dot").getBoundingClientRect().width / 2 + 26, words: el.querySelector(".poi-name").getBoundingClientRect().x }));
  expect(words, "its name starts beside its ring, not under it").toBeGreaterThanOrEqual(ring + 2);
  await tap(button(page, "Close place"));
  await expect(card(page)).toHaveCount(0);
  await expect(marker).toHaveAttribute("aria-pressed", "true"); // you're left at the place you looked at
});

// the curtain hides a list that's still pulled up: whoever remembers the page for the way back mustn't remember that
test("from the search to a place on the map and on to a walk there: All walks brings back what you left, the map over a list at rest", async ({ page }) => {
  await list(page);
  const rest = await page.evaluate(() => scrollY), field = page.locator("input[type=search]").first();
  await tap(field);
  await field.fill("Old North Church");
  const found = page.locator("button", { hasText: /^Old North Church/ }).first();
  await expect(found).toBeVisible();
  await still(page);
  expect(await page.evaluate(() => scrollY), "the search pulls the list up").toBeGreaterThan(rest + 100);
  await tap(found);
  await up(page);
  await expect.poll(async () => (await reachable(page)).length).toBeGreaterThan(1);
  await page.waitForTimeout(600);
  const next = (await reachable(page)).find(name => name !== "Old North Church");
  await touch(page, next);
  await expect(title(page)).toHaveText(next);
  await page.waitForTimeout(600);
  await page.touchscreen.tap(...await walkLine(page));
  await expect(button(page, "Start walk")).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await still(page);
  await tap(button(page, "All walks"));
  await expect(button(page, "Start walk")).toHaveCount(0);
  await still(page);
  expect(await page.evaluate(() => scrollY)).toBe(rest);
});

// ---------- while Google answers ----------
/** Finds one of the mock's places in the search; from then on Google takes its time. */
async function found(page, name) {
  await list(page);
  const field = page.locator("input[type=search]").first();
  await bring(field);
  await field.fill(name);
  const place = page.locator("button").filter({ has: page.locator("strong", { hasText: name }) }).first();
  await expect(place).toBeVisible({ timeout: 10000 });
  await bring(place);
  await page.evaluate(() => { globalThis.routableMockScenario = "slow"; });
  return place;
}
const answered = page => card(page).locator(".place-credit a"); // a link only Google's answer brings
/** What stands where in the card, from its own top edge: its name and what you can do there. */
const stands = () => {
  const card = document.querySelector("dialog.place-profile[open]"), facts = card?.querySelector(".place-facts:not([inert])");
  if (!facts) return "no card";
  const top = card.getBoundingClientRect().top, at = el => { const box = el.getBoundingClientRect(); return `${Math.round(box.x)},${Math.round(box.y - top)}`; };
  return [facts.querySelector("h2"), ...[...facts.querySelectorAll(".place-actions > *")].slice(0, 3)].map(at).join(" ");
};

test("nothing you can tap moves when Google answers, and what it adds comes after what was there", async ({ page }) => {
  const place = await found(page, "Mock Corner Café");
  const seen = steps(await frames(page, stands, () => tap(place), 3600));
  expect(seen, seen.join(" | ")).toHaveLength(2); // none, then where everything stays
  await expect(card(page).locator(".place-actions > *")).toHaveText(["Start here", "Directions", "Add to walk", "Call"]);
});

/** The card's picture: the drawing (there or not), how far the photo has come in, and how high it all is. */
const picture = () => {
  const box = document.querySelector("dialog.place-profile[open] .place-facts:not([inert]) .place-picture");
  if (!box) return "no card";
  const photo = box.querySelector(".place-photos"), look = photo && getComputedStyle(photo);
  return `${box.querySelector("svg") ? "drawing" : "bare"} ${photo ? look.visibility === "hidden" ? 0 : Number(look.opacity).toFixed(2) : "none"} ${Math.round(box.getBoundingClientRect().height)}`;
};
test("a photo comes in over the drawing that stood in for it; the next time it's simply there", async ({ page }) => {
  const place = await found(page, "Mock Corner Café");
  const seen = steps(await frames(page, picture, () => tap(place), 3600)).slice(1), photo = seen.map(row => row.split(" ")[1]);
  expect(new Set(seen.map(row => row.split(" ")[0]))).toEqual(new Set(["drawing"]));
  expect(new Set(seen.map(row => row.split(" ")[2])).size).toBe(1);
  expect(photo[0]).toBe("none");
  expect(photo.at(-1)).toBe("1.00");
  expect(photo.length, photo.join(" ")).toBeGreaterThan(5);
  oneWay(photo.slice(1).map(Number), 0);
  await tap(button(page, "Close place"));
  await expect(card(page)).toHaveCount(0);
  await still(page);
  const again = steps(await frames(page, picture, () => tap(place), 900)).slice(1);
  expect(again).toEqual([seen.at(-1)]);
});
test("a place without a photo keeps its drawing", async ({ page }) => {
  const place = await found(page, "Mock Museum (no photos)");
  await tap(place);
  await expect(answered(page)).toBeVisible({ timeout: 10000 });
  expect(await page.evaluate(picture)).toMatch(/^drawing none \d+$/);
});

test("the map's key makes way for the card and comes back softly once it has gone", async ({ page }) => {
  await walk(page);
  await tap(pin(page, 1));
  await up(page);
  const key = `() => { const style = getComputedStyle(document.querySelector(".map-key")); return style.visibility === "visible" ? Math.round(style.opacity * 100) / 100 : 0; }`;
  expect(await page.evaluate(`(${key})()`)).toBe(0);
  const seen = steps(await frames(page, key, () => tap(button(page, "Close place")), 900));
  expect([seen[0], seen.at(-1)]).toEqual([0, 1]);
  expect(seen.length, `it fades in: ${seen.join(" ")}`).toBeGreaterThan(3);
});

// ---------- a small phone ----------
test.describe("on a small phone", () => {
  test.use({ viewport: { width: 320, height: 568 } });
  test("name, the walk's words and the buttons show without scrolling, and nothing of the map is half under the card", async ({ page }) => {
    await walk(page);
    await tap(pin(page, 2));
    await up(page);
    for (const part of [title(page), page.locator(".place-on-walk"), page.locator(".place-actions")]) await expect(part).toBeInViewport({ ratio: 1 });
    const top = await page.evaluate(cardAt);
    expect(await page.evaluate(top => [...document.querySelectorAll(".map-panel :is(.map-key, .pin, .map-legend, .attribution)")].filter(el => { const box = el.getBoundingClientRect(); return el.checkVisibility({ visibilityProperty: true }) && box.top < top && box.bottom > top; }).map(el => el.className), top)).toEqual([]);
  });
});

// ---------- the places you plan around (Pick a place, Add a place you already know) ----------
/** Picks a place in the search, as the start or as the second place. */
async function plan(page, name, ask = "Pick a place") {
  await bring(button(page, ask));
  await button(page, ask).click();
  await page.locator("input[type=search]").first().fill(name);
  const row = page.locator(".place-results button", { hasText: name }).first();
  await expect(row).toBeVisible({ timeout: 10000 });
  await bring(row);
  await row.click();
  await expect(pin(page, ask === "Pick a place" ? 1 : 2)).toBeAttached();
  await still(page);
}
const SECOND = "Add a place you already know";
/** Where our own map is, by its first tile. */
const tileAt = () => { const tile = document.querySelector(".map-panel .tile"); return [tile.getAttribute("src"), tile.style.left, tile.style.top].join(" "); };

test("a place you plan around is a pin like any other: numbered, named, and a tap brings up its card with the map in use", async ({ page }) => {
  await list(page);
  await plan(page, "Old North Church");
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await still(page);
  await expect(pin(page, 1)).toHaveAttribute("aria-label", "Stop 1: Old North Church");
  await tap(pin(page, 1));
  await up(page);
  await expect(title(page)).toHaveText("Old North Church");
  expect(await card(page).evaluate(el => el.matches(":modal"))).toBe(false);
  await expect(page.locator(".map-panel").getByRole("button", { name: "Old North Church", exact: true })).toHaveCount(0); // the one place, once
  await tap(button(page, "Close place"));
  await expect(card(page)).toHaveCount(0);
  await expect(pin(page, 1)).toHaveAttribute("aria-pressed", "true"); // still the one you looked at
});

// ---------- wider screens ----------
test.describe("on a wider screen", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test("a place's card is the small dialog it was, in the middle, over a map that waits", async ({ page }) => {
    await walk(page);
    await pin(page, 1).click();
    await up(page);
    expect(await card(page).evaluate(el => el.matches(":modal"))).toBe(true);
    const box = await card(page).boundingBox();
    expect(box.x + box.width / 2).toBeCloseTo(640, -1);
    expect(box.width).toBe(440);
    await expect(title(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(card(page)).toHaveCount(0);
    await expect(pin(page, 1)).toBeFocused();
  });
  test("the dialog only grows downward when Google answers, and nothing in it moves", async ({ page }) => {
    const place = await found(page, "Mock Corner Café");
    await place.click();
    await up(page);
    const at = `() => (${stands})() + " " + Math.round(document.querySelector("dialog.place-profile").getBoundingClientRect().top)`;
    const seen = steps(await frames(page, at, () => expect(answered(page)).toBeVisible({ timeout: 10000 }), 600));
    expect(seen, seen.join(" | ")).toHaveLength(1);
    const { y, height } = await card(page).boundingBox();
    expect(y).toBeGreaterThan(40);
    expect(y + height).toBeLessThan(800 - 24);
  });
  test("our own map frames a walk beside the panel, over the whole height, not in a strip at the top", async ({ page }) => {
    await walk(page);
    const spots = await page.locator(".map-panel .pin").evaluateAll(all => all.map(el => { const { x, y } = el.getBoundingClientRect(); return [x, y]; }));
    expect(spots).toHaveLength(4);
    for (const [x, y] of spots) { expect(x).toBeGreaterThan(432); expect(x).toBeLessThan(1240); expect(y).toBeGreaterThan(60); expect(y).toBeLessThan(720); }
    expect(Math.max(...spots.map(([, y]) => y)) - Math.min(...spots.map(([, y]) => y))).toBeGreaterThan(300);
  });
  const middle = async pin => { const { x, y, width, height } = await pin.boundingBox(); return [Math.round(x + width / 2), Math.round(y + height / 2)]; };
  test("the map goes to a place as you choose it, once, and its pin wears the ring; from then on the map is yours", async ({ page }) => {
    await list(page);
    await plan(page, "Old North Church");
    await expect(pin(page, 1)).toHaveAttribute("aria-pressed", "true");
    const [x, y] = await middle(pin(page, 1));
    expect(Math.abs(x - 856), `${x} of the map's part from 432 to 1280`).toBeLessThan(40);
    expect(Math.abs(y - 400), y).toBeLessThan(80);
    await page.mouse.move(700, 300);
    await page.mouse.down();
    await page.mouse.move(980, 460, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(1000);
    const yours = await page.evaluate(tileAt);
    await page.locator(".start-here ul > li > button").first().click(); // a walk from here, and back
    await expect(button(page, "Start walk")).toBeVisible();
    await button(page, "All walks").click();
    await expect(pin(page, 1)).toBeAttached();
    await page.waitForTimeout(500);
    expect(await page.evaluate(tileAt), "back on the list").toBe(yours);
    await button(page, "Clear starting point").click();
    await expect(pin(page, 1)).toHaveCount(0);
    await expect(page.locator(".map-panel [aria-pressed=true].poi-marker")).toHaveCount(0); // it leaves nothing behind
    await page.waitForTimeout(300);
    expect(await page.evaluate(tileAt), "taken out").toBe(yours);
  });
  const worn = () => { // the newest numbered pin: how big its face is, how much of its ring shows
    const pin = [...document.querySelectorAll(".map-panel .pin")].at(-1), number = value => Math.round(Number(value) * 100) / 100;
    return pin ? [number(getComputedStyle(pin.querySelector("img, .pin-face")).scale), number(getComputedStyle(pin, "::after").opacity)].join(" ") : null;
  };
  for (const less of [false, true]) test(`a place you've just chosen ${less ? "is there chosen, with Less motion only its ring fades in" : "grows into its ring where it stands"}`, async ({ page }) => {
    if (less) await page.emulateMedia({ reducedMotion: "reduce" });
    await list(page);
    await slowly(page);
    const seen = steps((await frames(page, worn, () => plan(page, "Old North Church"), 1800)).filter(Boolean));
    expect(seen.at(-1)).toBe("1.38 1");
    const sizes = steps(seen.map(at => Number(at.split(" ")[0]))), ring = steps(seen.map(at => Number(at.split(" ")[1])));
    expect(sizes, sizes.join(" ")).toEqual([...sizes].sort((a, b) => a - b)); // it only grows
    if (less) expect(sizes).toEqual([1.38]); else { expect(sizes[0]).toBeLessThan(1.1); expect(sizes.length).toBeGreaterThan(8); }
    expect(ring[0]).toBeLessThan(.3);
    expect(ring.length).toBeGreaterThan(8);
  });
  test("a second place you can see already leaves the map still; one that's out of sight is brought in, with the first", async ({ page }) => {
    await list(page);
    await plan(page, "Old North Church");
    const before = await page.evaluate(tileAt);
    await plan(page, "Modern Pastry", SECOND);
    await expect(pin(page, 2)).toHaveAttribute("aria-pressed", "true");
    await expect(pin(page, 1)).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(tileAt)).toBe(before);
    await button(page, "Remove Modern Pastry").click();
    await expect(pin(page, 2)).toHaveCount(0);
    expect(await page.evaluate(tileAt)).toBe(before);
    await plan(page, "Old State House", SECOND);
    expect(await page.evaluate(tileAt)).not.toBe(before);
    for (const n of [1, 2]) {
      const [x, y] = await middle(pin(page, n));
      expect(x, `stop ${n}`).toBeGreaterThan(450);
      expect(x, `stop ${n}`).toBeLessThan(1262);
      expect(y, `stop ${n}`).toBeGreaterThan(20);
      expect(y, `stop ${n}`).toBeLessThan(780);
    }
  });
  test("a place you take out is forgotten: a new window size doesn't take the map back to it, and choosing it again does", async ({ page }) => {
    await list(page);
    const pull = async () => { // the map, until the place is out of sight
      for (let i = 0; i < 2; i++) {
        await page.mouse.move(700, 200);
        await page.mouse.down();
        await page.mouse.move(1100, 500, { steps: 6 });
        await page.mouse.up();
      }
      await page.waitForTimeout(1000);
      return page.evaluate(tileAt);
    };
    await plan(page, "Old North Church");
    await button(page, "Clear starting point").click();
    await expect(pin(page, 1)).toHaveCount(0);
    const yours = await pull();
    for (const height of [760, 800]) { await page.setViewportSize({ width: 1280, height }); await page.waitForTimeout(400); }
    expect(await page.evaluate(tileAt)).toBe(yours);
    await plan(page, "Old North Church"); // it waits until the pin is there
    // the second of two, too
    await plan(page, "Modern Pastry", SECOND);
    await button(page, "Remove Modern Pastry").click();
    await expect(pin(page, 2)).toHaveCount(0);
    await pull();
    await plan(page, "Modern Pastry", SECOND);
  });
  test("while you plan, another place found in the search is where the map goes, and closing its card leaves you there", async ({ page }) => {
    await list(page);
    await plan(page, "Old North Church");
    const planned = await page.evaluate(tileAt);
    const field = page.locator("input[type=search]").first();
    await bring(field);
    await field.fill("Mock Corner Café");
    const cafe = page.locator("button").filter({ has: page.locator("strong", { hasText: "Mock Corner Café" }) }).first();
    await expect(cafe).toBeVisible({ timeout: 10000 });
    await cafe.click();
    await up(page);
    const there = await page.evaluate(tileAt);
    expect(there).not.toBe(planned);
    await page.keyboard.press("Escape");
    await expect(card(page)).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(await page.evaluate(tileAt)).toBe(there);
    await page.setViewportSize({ width: 1100, height: 700 }); // nor does a window that changes its size send it back
    await page.waitForTimeout(300);
    await expect(pin(page, 1)).toHaveCount(0);
  });
});
