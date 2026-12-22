import { test, expect } from "./test.mjs";
import { bring, frames, steps, still, tap } from "./frames.mjs";

// The approved motion language (docs/research/2026-12-21-motion/specifications.md), phase 0: opening a walk and coming
// back (M1), the place card's way out (M2), catching the sheet (M5) and setting off (M21). What is on the screen in every
// painted frame, with real taps: a click made by script hid two of these faults.
test.describe.configure({ mode: "parallel" });
const stops = [["Christopher Columbus Park", 42.3613, -71.0513], ["Paul Revere Mall", 42.3656, -71.0535]].map(([name, ...point], i) => ({ id: name, placeId: `p${i}`, name, point }));
const taken = { id: "w1", walkId: "w1", title: "Harbor and Hanover", area: "North End", category: "Sights", completedAt: "2026-12-05T17:00:00.000Z", miles: 1.2, minutes: 40, stops: 2, walked: stops, path: stops.map(stop => stop.point) };
const made = { id: "custom:made-up", title: "Harbor afternoon", area: "Your walk", category: "Custom walk", symbol: "route", description: "", stops, path: taken.path, outingId: null };
const SHARE = "8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11", shared = { id: SHARE, title: "Harbor afternoon", area: "Downtown", minutes: 25, stops };
test.beforeEach(({ page }) => page.addInitScript(profile => {
  localStorage.setItem("routable-guest-mode", "1");
  if (!localStorage.getItem("routable-profile")) localStorage.setItem("routable-profile", JSON.stringify(profile));
}, { completions: [taken], ranking: [], customWalks: [made] }));

const sheetTop = () => Math.round(document.querySelector(".bottom-sheet").getBoundingClientRect().top);
const nameTop = () => { const box = document.querySelector("#walk-title")?.getBoundingClientRect(); return box?.height ? Math.round(box.top) : null; };
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function open(page, url, there) {
  await page.goto(url);
  await expect(there).toBeVisible();
  await expect(page.locator(".opening")).toBeHidden(); // the logo's opening lies over the page, and takes the taps
  await still(page);
}
const list = page => open(page, "/", page.locator(".route-card").first());
const walk = (page, id = "esplanade-sunset-loop") => open(page, `/?walk=${id}`, button(page, "Start walk"));
/** Each value lies on the way from the first to the last: nothing jumps there, turns round or shoots past. */
function oneWay(seen, slack = 2) {
  const way = steps(seen), up = way.at(-1) >= way[0];
  way.forEach((value, i) => { if (i) expect(up ? value - way[i - 1] : way[i - 1] - value, `one way: ${way.join(" ")}`).toBeGreaterThanOrEqual(-slack); });
}

for (const nth of [1, 4, 35, 53]) test(`opening walk ${nth + 1} of the list, its name goes straight to its place and never leaves the screen`, async ({ page }) => {
  await list(page);
  const card = page.locator(".route-card").nth(nth);
  await bring(card);
  const from = await card.locator("[data-walk-title]").evaluate(el => Math.round(el.getBoundingClientRect().top));
  const seen = (await frames(page, nameTop, () => tap(card))).filter(top => top !== null);
  oneWay([from, ...seen]);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

// ---------- M1: the ways to a walk's page, and back ----------
const tab = (page, name) => page.locator(".bottom-nav button", { hasText: name });
const near = { geolocation: { latitude: 42.3601, longitude: -71.0589 }, permissions: ["geolocation"] };
const WAYS = {
  "from a suggestion near you": async page => { await list(page); await button(page, "Near me").click(); const first = page.locator(".start-here ul button").first(); await bring(first); await tap(first); },
  "from a friend's link": async page => { await page.route(/walk_share_by_link/, route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([shared]) })); await page.goto(`/?share=${SHARE}`); },
  "after a reload in the middle of it": async page => { await walk(page); await tap(button(page, "Start walk")); await expect(button(page, "I’m here")).toBeVisible(); await page.goto("/"); },
  "back from its directions": async page => { await walk(page); await page.getByRole("button", { name: /^Get directions/ }).first().click(); await expect(page.locator(".back-link").first()).toBeVisible(); await still(page); await tap(page.locator(".back-link").first()); },
};
for (const [where, name, rows] of [["Me", /^Me$/, ".feed-list li button"], ["the Feed", /^Feed/, ".routable-picks button"]])
  test(`a walk opened from ${where}: its page goes to its place once`, async ({ page }) => {
    await list(page);
    await tap(tab(page, name));
    const row = page.locator(rows).first();
    await bring(row);
    const seen = (await frames(page, () => document.querySelector("#walk-title") ? Math.round(document.querySelector(".bottom-sheet").getBoundingClientRect().top) : null, () => tap(row))).filter(top => top !== null);
    oneWay(seen);
    expect(seen.at(-1)).toBeGreaterThan(await page.evaluate(() => innerHeight * 0.4));
  });
for (const [how, go] of Object.entries(WAYS)) test.describe(how, () => {
  test.use(near);
  test(`a walk opened ${how} rests with its map above it and its name on the screen`, async ({ page }) => {
    await go(page);
    await expect(page.locator("#walk-title")).toHaveCount(1);
    await still(page);
    const at = await page.evaluate(() => ({ scrolled: scrollY, sheet: document.querySelector(".bottom-sheet").getBoundingClientRect().top, name: document.querySelector("#walk-title").getBoundingClientRect().top, height: innerHeight }));
    expect(at.scrolled).toBe(0);
    expect(at.sheet).toBeGreaterThan(at.height * 0.4);
    expect(at.name).toBeGreaterThan(at.sheet);
    expect(at.name).toBeLessThan(at.height);
  });
});

for (const [how, leave] of [["All walks", page => tap(page.locator(".back-link").first())], ["the browser's Back", page => page.goBack()]])
  test(`${how} finds the list where you left it, on the same card, tinted for a moment`, async ({ page }) => {
    await list(page);
    for (const nth of [4, 35]) {
      const card = page.locator(".route-card").nth(nth);
      await bring(card);
      const y = await page.evaluate(() => scrollY), id = await card.getAttribute("data-walk");
      await tap(card);
      await expect(button(page, "Start walk")).toBeVisible();
      await still(page);
      await leave(page);
      const back = page.locator(`.route-card[data-walk="${id}"]`);
      await expect(back).toBeFocused();
      expect(await back.evaluate(el => el.getAnimations().map(a => Object.keys(a.effect.getKeyframes()[0]).includes("backgroundColor")))).toContain(true);
      await still(page);
      expect(await page.evaluate(() => scrollY)).toBe(y);
    }
  });

test("the walk's name has the focus after opening, with a ring only for the keyboard; a link leaves the focus alone", async ({ page }) => {
  await page.addInitScript(() => { // Playwright's own scripts count as a person's gesture; here only a finger or a key does
    let touched = false;
    for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => { touched = true; }, true);
    Object.defineProperty(navigator, "userActivation", { value: { get hasBeenActive() { return touched; } } });
  });
  const focus = () => page.evaluate(() => { const el = document.activeElement; return el === document.body ? "nothing" : `${el.id}, ${getComputedStyle(el).outlineStyle === "none" ? "no ring" : "ring"}`; });
  await list(page);
  const card = page.locator(".route-card").nth(1);
  await bring(card);
  await tap(card);
  await still(page);
  expect(await focus()).toBe("walk-title, no ring");
  await tap(page.locator(".back-link").first());
  await expect(card).toBeFocused();
  await page.keyboard.press("Enter");
  await still(page);
  expect(await focus()).toBe("walk-title, ring");
  await walk(page);
  expect(await focus()).toBe("nothing");
});

for (const [whose, less] of [["the phone's setting", page => page.emulateMedia({ reducedMotion: "reduce" })], ["the app's own", page => page.addInitScript(() => localStorage.setItem("routable.motion.v1", "reduce"))]])
  test(`with less motion, ${whose}, a walk is in its place at once`, async ({ page }) => {
    await less(page);
    await list(page);
    const card = page.locator(".route-card").nth(4);
    await bring(card);
    const seen = await frames(page, () => document.querySelector("#walk-title") ? [".bottom-sheet", "#walk-title"].map(at => Math.round(document.querySelector(at).getBoundingClientRect().top)).join() : null, () => tap(card));
    expect(steps(seen.filter(Boolean))).toHaveLength(1);
  });

test("Start walk tapped while a walk is still opening: the card goes on from where it is", async ({ page }) => {
  await list(page);
  const card = page.locator(".route-card").nth(35);
  await bring(card);
  const seen = await frames(page, () => [document.querySelector(".app").dataset.walk ?? "", Math.round(document.querySelector(".bottom-sheet").getBoundingClientRect().top)], async () => {
    await tap(card);
    await page.evaluate(async () => { // by script: a tap from the test comes too late
      const button = () => [...document.querySelectorAll("button")].find(el => el.textContent.trim() === "Start walk");
      while (!document.querySelector("#walk-title") || !button()) await new Promise(requestAnimationFrame);
      setTimeout(() => button().click(), 80);
    });
  });
  const from = seen.findIndex(([phase]) => phase === "walking");
  expect(from).toBeGreaterThan(0);
  oneWay(seen.slice(from - 1).map(([, top]) => top), 6);
});

// ---------- M1: the editor and what follows it ----------
const cancel = page => page.locator("#sheet .plan-bar").getByRole("button", { name: "Cancel" });
async function found(page, name = "Old North Church") {
  await page.locator("input[type=search]").first().fill(name);
  const place = page.locator("button", { hasText: new RegExp(`^${name}`) }).first();
  await expect(place).toBeVisible();
  await still(page);
  await tap(place);
  await cardUp(page);
}
/** A place's card is open and has come to rest. */
async function cardUp(page) {
  const card = page.locator("dialog.place-profile[open]");
  await expect(card).toBeVisible();
  await card.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  await still(page);
}

for (const leave of ["Cancel", "Back"]) test(`Add to walk on a place opens the editor with the map above it, and ${leave} brings the list to rest`, async ({ page }) => {
  await list(page);
  const rest = await page.evaluate(sheetTop);
  await found(page);
  await tap(page.locator(".place-actions button", { hasText: "Add to walk" }));
  await expect(page.locator(".editor-stops")).toBeVisible();
  await expect(page.locator("dialog.place-profile")).toHaveCount(0);
  await still(page);
  expect(await page.evaluate(sheetTop)).toBeGreaterThan(await page.evaluate(() => innerHeight * 0.4));
  if (leave === "Cancel") await tap(cancel(page)); else await page.goBack();
  await expect(page.locator(".editor-stops")).toHaveCount(0);
  await still(page);
  expect(await page.evaluate(sheetTop)).toBe(rest);
});

test("Modify, then Cancel with nothing changed: the walk is where you tapped Modify", async ({ page }) => {
  await walk(page);
  await page.evaluate(() => scrollTo({ top: 700, behavior: "instant" }));
  await still(page);
  await tap(button(page, "Modify"));
  await expect(page.locator(".editor-stops")).toBeVisible();
  await still(page);
  await tap(cancel(page));
  await expect(button(page, "Modify")).toBeVisible();
  await still(page);
  expect(await page.evaluate(() => scrollY)).toBe(700);
});

test("Modify, a stop taken out, Cancel: the card only comes down, and Undo in the message can be tapped", async ({ page }) => {
  await list(page);
  const card = page.locator('.route-card[data-walk="esplanade-sunset-loop"]').first();
  await bring(card);
  await tap(card);
  await expect(button(page, "Modify")).toBeVisible();
  await still(page);
  await tap(button(page, "Modify"));
  await expect(page.locator(".editor-stops")).toBeVisible();
  await still(page);
  await bring(button(page, "Remove Public Garden"));
  await tap(button(page, "Remove Public Garden"));
  await still(page);
  const seen = await frames(page, sheetTop, () => tap(cancel(page)), 1200, true);
  expect(Math.min(...seen), steps(seen).join(" ")).toBeGreaterThanOrEqual(Math.min(seen[0], seen.at(-1)) - 2);
  expect(await page.locator(".arrival-toast button", { hasText: "Undo" }).evaluate(el => { const b = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)); })).toBe(true);
});

test("a walk of your own, deleted from far down its page, leaves the list at rest", async ({ page }) => {
  await list(page);
  const rest = await page.evaluate(sheetTop);
  await walk(page, made.id);
  for (const what of [button(page, "Delete walk"), page.getByRole("alertdialog").getByRole("button", { name: "Delete" })]) {
    await expect(what).toBeVisible();
    await bring(what);
    await tap(what);
  }
  await expect(page.locator(".route-card").first()).toBeVisible();
  await still(page);
  expect(await page.evaluate(sheetTop)).toBe(rest);
});

test("tapping a leg's Options leaves the button under your finger", async ({ page }) => {
  await list(page);
  await bring(page.locator(".route-card").first());
  await tap(page.locator(".route-card").first());
  await expect(button(page, "Start walk")).toBeVisible();
  await still(page);
  const options = page.getByRole("button", { name: /^Options/ }).first();
  await bring(options);
  await options.evaluate(el => { window.__tapped = el; });
  const seen = steps(await frames(page, () => Math.round(window.__tapped.getBoundingClientRect().top), () => tap(options), 700));
  expect(Math.max(...seen) - Math.min(...seen), seen.join(" ")).toBeLessThanOrEqual(1);
});

for (const [from, down] of [["deep in the list", page => bring(page.locator(".route-card").nth(40))], ["Me, opened from deep in the list", async page => { await bring(page.locator(".route-card").nth(40)); await tap(tab(page, /^Me$/)); await expect(page.locator(".feed-list").first()).toBeVisible(); await page.waitForTimeout(500); }]])
  test(`the Map tab brings the list to rest from ${from}`, async ({ page }) => {
    await list(page);
    const rest = await page.evaluate(() => scrollY);
    await down(page);
    await tap(tab(page, /^Map$/));
    await page.waitForTimeout(900);
    await still(page);
    expect(await page.evaluate(() => scrollY)).toBe(rest);
  });

// ---------- M2: the place card's way out ----------
const cardAt = () => { const card = document.querySelector("dialog.place-profile"); return card ? Math.round(card.getBoundingClientRect().top) : "gone"; };
const CLOSE = { "its X": page => tap(button(page, "Close place")), Escape: page => page.keyboard.press("Escape"), "the browser's Back": page => page.goBack(), "a tap beside it": page => page.touchscreen.tap(195, 40) };
for (const [how, close] of Object.entries(CLOSE)) test(`closed with ${how}, a stop's card goes down the way it came, and the page is back at that stop`, async ({ page }) => {
  await walk(page);
  const stop = page.locator(".plan-stop button").first();
  await bring(stop);
  const y = await page.evaluate(() => scrollY);
  await tap(stop);
  await cardUp(page);
  const way = steps(await frames(page, cardAt, () => close(page), 700)), height = await page.evaluate(() => innerHeight);
  expect(way.at(-1)).toBe("gone");
  expect(way.length, `on its way for a while: ${way.join(" ")}`).toBeGreaterThan(5);
  oneWay(way.slice(0, -1));
  expect(way.at(-2)).toBeGreaterThan(height - 60);
  expect(await page.evaluate(() => scrollY)).toBe(y);
});

test("Back twice, quickly, leaves the card and then its walk", async ({ page }) => { // a card on its way out isn't what the second Back is for
  await list(page);
  const card = page.locator(".route-card").nth(4), id = await card.getAttribute("data-walk");
  await bring(card);
  const y = await page.evaluate(() => scrollY);
  await tap(card);
  await still(page);
  await page.locator(".plan-stop button").first().click();
  await cardUp(page);
  await page.evaluate(() => { history.back(); setTimeout(() => history.back(), 80); });
  await expect(page.locator(`.route-card[data-walk="${id}"]`)).toBeFocused();
  await still(page);
  await expect(page.locator("dialog.place-profile")).toHaveCount(0);
  expect(await page.evaluate(() => scrollY)).toBe(y);
});

// ---------- M5: the sheet can be caught ----------
const handleAt = page => page.locator(".sheet-handle").evaluate(el => { const b = el.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
async function onTheWay(page) { // walking, with the card pulled up from its strip
  await walk(page);
  await tap(button(page, "Start walk"));
  await expect(button(page, "I’m here")).toBeVisible();
  await still(page);
  await page.locator(".sheet-handle").click();
  await still(page);
}

test("a finger that lands on the moving sheet stops it there, with paper under it", async ({ page }) => {
  await onTheWay(page);
  await page.locator(".sheet-handle").evaluate(async el => {
    const sheet = el.closest(".bottom-sheet");
    el.click();
    while (!sheet.getAnimations().length) await new Promise(requestAnimationFrame);
    await new Promise(done => setTimeout(done, 40));
    for (const animation of sheet.getAnimations()) animation.playbackRate = 0.02; // slowed down, for the test's finger to find it
  });
  const [x, y] = await handleAt(page);
  let top = await page.evaluate(sheetTop);
  await page.mouse.move(x, y);
  await page.mouse.down();
  expect(Math.abs(await page.evaluate(sheetTop) - top), "it stops where it is").toBeLessThanOrEqual(4);
  expect(await page.locator(".bottom-sheet").evaluate(el => el.getAnimations().length)).toBe(0);
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(x, y - i * 12);
    const now = await page.evaluate(sheetTop);
    expect(now, "it never goes against the finger").toBeLessThanOrEqual(top + 1);
    top = now;
  }
  const shot = (await page.screenshot({ clip: { x: 8, y: 0, width: 1, height: await page.evaluate(() => innerHeight) }, scale: "css" })).toString("base64");
  const bare = await page.evaluate(async ([shot, top]) => { // one column of pixels at the edge: under the sheet's top it's all paper, but for a hairline of the sheet's own
    const c = new OffscreenCanvas(1, innerHeight).getContext("2d");
    c.drawImage(await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob()), 0, 0);
    const at = y => [...c.getImageData(0, y, 1, 1).data].join();
    return Array.from({ length: innerHeight - top - 60 }, (_, i) => at(top + 60 + i)).filter(color => color !== at(top + 60)).length;
  }, [shot, top]);
  expect(bare).toBeLessThanOrEqual(1);
  await page.mouse.up();
});

test("a flick at the end of a slow drag folds the sheet", async ({ page }) => {
  await onTheWay(page);
  const up = await page.evaluate(sheetTop), [x, y] = await handleAt(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(x, y + i * 2); await page.waitForTimeout(60); }
  for (let i = 1; i <= 3; i++) { await page.mouse.move(x, y + 20 + i * 10); await page.waitForTimeout(14); }
  await page.mouse.up();
  await still(page);
  expect(await page.evaluate(sheetTop)).toBeGreaterThan(up + 60);
});

// ---------- M21: setting off ----------
const cardAndMap = () => [Math.round(document.querySelector(".bottom-sheet").getBoundingClientRect().top), Math.round(document.querySelector(".map-panel").getBoundingClientRect().height)];
test("setting off, the card goes down once; arriving, up once; and the map keeps its height", async ({ page }) => {
  await walk(page);
  for (const [name, down] of [["Start walk", true], ["I’m here", false]]) {
    const seen = await frames(page, cardAndMap, () => tap(button(page, name)));
    const tops = seen.map(([top]) => top);
    oneWay(tops);
    expect(tops.at(-1) > tops[0], `${name}: ${steps(tops).join(" ")}`).toBe(down);
    expect(Math.min(...seen.map(([, height]) => height))).toBeGreaterThan(150);
    await still(page);
  }
});

test("a card pulled up on the way is folded again the next time you set off", async ({ page }) => {
  await onTheWay(page);
  const up = await page.evaluate(sheetTop);
  await button(page, "End").click();
  await button(page, "End walk").click();
  await page.getByRole("button", { name: "Resume walk" }).click();
  await expect(button(page, "I’m here")).toBeVisible();
  await still(page);
  expect(await page.evaluate(sheetTop)).toBeGreaterThan(up + 60);
});

// ---------- the same beside the map, on a wide screen ----------
test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1180, height: 760 }, isMobile: false, hasTouch: false });
  const scrolled = page => page.locator(".bottom-sheet").evaluate(el => el.scrollTop);

  test("a walk from far down the list opens at its top, its name straight in its place", async ({ page }) => {
    await list(page);
    const card = page.locator(".route-card").nth(19);
    await bring(card);
    const seen = (await frames(page, nameTop, () => card.click())).filter(top => top !== null);
    oneWay(seen);
    expect(Math.min(...seen)).toBeGreaterThan(0);
    expect(await scrolled(page)).toBe(0);
  });

  test("a stop's card, opened and closed, leaves the panel where it was", async ({ page }) => {
    await walk(page);
    const stop = page.locator(".plan-stop button").last();
    await bring(stop);
    const was = await scrolled(page);
    expect(was).toBeGreaterThan(0);
    await stop.click();
    await cardUp(page);
    await button(page, "Close place").click();
    await expect(page.locator("dialog.place-profile")).toHaveCount(0);
    await still(page);
    expect(await scrolled(page)).toBe(was);
  });
});
