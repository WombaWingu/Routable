import { test, expect } from "./test.mjs";
import { bring, button, finger, frames, list, mapAt, oneWay, slowly, steps, still, swiping, tab, tap, walk } from "./frames.mjs";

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

for (const nth of [1, 4, 35, Infinity]) test(`opening walk ${nth === Infinity ? "last" : nth + 1} of the list, its name goes straight to its place and never leaves the screen`, async ({ page }) => {
  await list(page);
  const card = nth === Infinity ? page.locator(".route-card").last() : page.locator(".route-card").nth(nth); // how many there are goes with the season
  await bring(card);
  const from = await card.locator("[data-walk-title]").evaluate(el => Math.round(el.getBoundingClientRect().top));
  const seen = await frames(page, () => {
    const name = document.querySelector("#walk-title"), bar = document.querySelector(".plan-detail > .plan-bar");
    if (!name) return null;
    const box = name.getBoundingClientRect(), clear = el => Number(getComputedStyle(el).opacity);
    const meets = el => { const other = el.getBoundingClientRect(); return other.top < box.bottom && other.bottom > box.top; };
    return { top: Math.round(box.top), solid: clear(name) === 1 && clear(bar) === 1,
      covered: !name.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)), crowded: [...bar.children].some(el => clear(el) > 0 && meets(el)) };
  }, () => tap(card)), opened = seen.slice(seen.findIndex(Boolean));
  oneWay([from, ...opened.map(({ top }) => top)]);
  expect(opened.filter(({ solid }) => !solid), "its name and its bar are never see-through").toEqual([]);
  expect(opened.filter(({ covered }) => covered), "nothing passes in front of its name").toEqual([]);
  expect(opened.filter(({ crowded }) => crowded), "and no button stands behind it").toEqual([]);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

// ---------- M1: the ways to a walk's page, and back ----------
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
    const seen = await frames(page, () => document.querySelector("#walk-title") ? [".bottom-sheet", "#walk-title"].map(at => Math.round(document.querySelector(at).getBoundingClientRect().top)).join() : null, async () => {
      await page.evaluate(() => { window.waits = []; const play = Element.prototype.animate; Element.prototype.animate = function (frames, timing) { if (this.closest(".plan-detail")) waits.push(timing.delay ?? 0); return play.call(this, frames, timing); }; });
      await tap(card);
    });
    expect(steps(seen.filter(Boolean))).toHaveLength(1);
    expect(new Set(await page.evaluate(() => waits)), "and the rest fades in without waiting for anything").toEqual(new Set([0]));
  });

test("Start walk tapped while a walk is still opening: the card goes on from where it is", async ({ page }) => {
  await list(page);
  const card = page.locator(".route-card").nth(35);
  await bring(card);
  await slowly(page, .2); // or the test's finger comes too late
  const seen = await frames(page, () => [document.querySelector(".app").dataset.walk ?? "", Math.round(document.querySelector(".bottom-sheet").getBoundingClientRect().top)], async () => {
    await tap(card);
    await expect(button(page, "Start walk")).toBeVisible();
    await page.waitForTimeout(300);
    expect(await page.locator(".bottom-sheet").evaluate(el => el.getAnimations().length), "still opening").toBeGreaterThan(0);
    await button(page, "Start walk").evaluate(el => el.click()); // it's moving: a finger could miss it on a busy machine
  }, 2500);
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

async function openStop(page) {
  await bring(page.locator(".plan-stop button").first());
  await tap(page.locator(".plan-stop button").first());
  await cardUp(page);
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
  await expect(page.locator("#sheet")).toBeFocused();
  if (leave === "Cancel") await tap(cancel(page)); else await page.goBack();
  await expect(page.locator(".editor-stops")).toHaveCount(0);
  await still(page);
  expect(await page.evaluate(sheetTop)).toBe(rest);
  await expect(page.locator("#more-walks")).toBeFocused(); // no card to go back to: the list's own name
});

test("Modify, then Cancel with nothing changed: the walk is where you tapped Modify", async ({ page }) => {
  await walk(page);
  await page.evaluate(() => scrollTo({ top: 700, behavior: "instant" }));
  await still(page);
  await tap(button(page, "Modify"));
  await expect(page.locator(".editor-stops")).toBeVisible();
  await still(page);
  await expect(page.locator("#sheet")).toBeFocused(); // it's called "Edit walk" now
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
const CLOSE = { "its X": page => tap(button(page, "Close place")), Escape: page => page.keyboard.press("Escape"), "the browser's Back": page => page.goBack(), "a tap beside it": async page => { await page.waitForTimeout(500); await page.touchscreen.tap(150, 60); } }; // the map has made room by then; higher up the finger is taken for the credit link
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
  await expect(page.locator(`.route-card[data-walk="${id}"]`)).toBeFocused(); // and it keeps it
});

for (const how of ["a tap", "Enter"]) test(`a walk chosen in a place's card with ${how}: its name has the focus`, async ({ page }) => {
  await list(page);
  await found(page);
  const chosen = page.locator(".place-walks button").first();
  await bring(chosen);
  if (how === "a tap") await tap(chosen); else { await chosen.focus(); await page.keyboard.press("Enter"); }
  await expect(page.locator("dialog.place-profile")).toHaveCount(0);
  await still(page);
  await expect(page.locator("#walk-title")).toBeFocused();
});

test("a place found by searching: its card closed, the page is where you were", async ({ page }) => {
  await list(page);
  const field = page.locator("input[type=search]").first();
  await bring(field);
  await field.fill("Old North Church");
  const place = page.locator("button", { hasText: /^Old North Church/ }).first();
  await expect(place).toBeVisible();
  await bring(place);
  const y = await page.evaluate(() => scrollY);
  expect(y).toBeGreaterThan(0);
  await tap(place);
  await cardUp(page);
  await tap(button(page, "Close place"));
  await expect(page.locator("dialog.place-profile")).toHaveCount(0);
  await still(page);
  expect(await page.evaluate(() => scrollY)).toBe(y);
});

// Android sends its Back to an open <dialog> itself, as a "cancel" the page can't refuse twice in a row
test("the phone's own Back, twice and quickly, leaves the card and then its walk", async ({ page }) => {
  await list(page);
  const card = page.locator(".route-card").nth(4), id = await card.getAttribute("data-walk");
  await bring(card);
  await tap(card);
  await still(page);
  await openStop(page);
  await page.evaluate(() => {
    const card = document.querySelector("dialog.place-profile"), back = refusable => { if (card.dispatchEvent(new Event("cancel", { cancelable: refusable }))) card.close(); };
    back(true);
    setTimeout(() => back(false), 80);
  });
  await expect(page.locator(".route-card").first()).toBeVisible();
  await still(page);
  await expect(page.locator(`.route-card[data-walk="${id}"]`)).toBeFocused();
});
test("a second Escape while the card is leaving does nothing: it goes on down, and the walk stays", async ({ page }) => {
  await walk(page);
  await openStop(page);
  await slowly(page, .3);
  const way = steps(await frames(page, cardAt, async () => { await page.keyboard.press("Escape"); await page.waitForTimeout(150); await page.keyboard.press("Escape"); }, 1200));
  expect(way.at(-1)).toBe("gone");
  expect(way.at(-2)).toBeGreaterThan(await page.evaluate(() => innerHeight - 60));
  await expect(button(page, "Start walk")).toBeVisible();
});

// ---------- a swipe back: Safari has slid the page itself ----------
test("swiped back out of the editor, nothing moves a second time", async ({ page }) => {
  await walk(page);
  await tap(button(page, "Modify"));
  await expect(page.locator(".editor-stops")).toBeVisible();
  await still(page);
  await swiping(page);
  const seen = steps(await frames(page, sheetTop, () => page.goBack(), 700));
  await expect(button(page, "Modify")).toBeVisible();
  expect(seen.length, seen.join(" ")).toBeLessThanOrEqual(2);
});
test("swiped back from a stop's card, it's simply gone", async ({ page }) => {
  await walk(page);
  await openStop(page);
  await swiping(page);
  expect(steps(await frames(page, cardAt, () => page.goBack(), 700))).toHaveLength(2);
});
// "Right now" scrolls sideways. A name that set off from beyond the edge made the page wider than the phone, which drew all of it smaller for a quarter of a second.
for (const how of ["opened by its link", "tapped where it peeks in"]) test(`a walk whose card lies past the edge of the screen, ${how}: the page is never wider than the phone`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); // "Right now" is in sight as the list opens
  await list(page);
  await page.addInitScript(() => { window.widest = 0; const look = () => { window.widest = Math.max(window.widest, document.documentElement?.scrollWidth ?? 0); requestAnimationFrame(look); }; look(); });
  const picks = page.locator(".right-now-list button[data-walk]"), link = how.startsWith("opened");
  await page.goto(link ? `/?walk=${await picks.last().getAttribute("data-walk")}` : "/");
  if (!link) {
    await bring(picks.nth(1));
    const { x, y, width } = await picks.nth(1).boundingBox();
    expect(x + width, "it peeks in").toBeGreaterThan(400);
    await page.touchscreen.tap(x + 20, y + 40);
  }
  await expect(page.locator("#walk-title")).toBeVisible();
  await still(page);
  expect(await page.evaluate(() => window.widest)).toBe(await page.evaluate(() => document.documentElement.clientWidth));
});
test("swiped forward to a walk again, its name is simply there", async ({ page }) => {
  await list(page);
  const card = page.locator(".route-card").nth(4);
  await bring(card);
  await tap(card);
  await still(page);
  await page.goBack();
  await expect(card).toBeFocused();
  await still(page);
  await swiping(page);
  const seen = await frames(page, nameTop, () => page.goForward(), 700);
  expect(steps(seen.filter(top => top !== null))).toHaveLength(1);
});

test("Back while a walk is still opening: the list is where you left it, and nothing goes on moving", async ({ page }) => {
  await list(page);
  const card = page.locator(".route-card").nth(12);
  await bring(card);
  const y = await page.evaluate(() => scrollY), top = await page.evaluate(sheetTop);
  await slowly(page, .1);
  await tap(card);
  await expect(page.locator("#walk-title")).toBeVisible();
  expect(await page.locator(".bottom-sheet").evaluate(el => el.getAnimations().length), "still opening").toBeGreaterThan(0);
  const seen = steps(await frames(page, () => document.querySelector("#walk-title") ? null : [scrollY, Math.round(document.querySelector(".bottom-sheet").getBoundingClientRect().top)].join(), () => page.goBack(), 900));
  expect(seen.filter(Boolean)).toEqual([[y, top].join()]);
});

// The list is put in its place twice, the second time just before it's painted. By then you may be somewhere else.
test("Back, and another walk opened before the list is painted: its page starts where a page starts, not where the list was", async ({ page }) => {
  await list(page);
  const card = page.locator(".route-card").nth(35);
  await bring(card);
  const y = await page.evaluate(() => scrollY);
  await tap(card);
  await still(page);
  const starts = await page.evaluate(() => scrollY);
  expect(y).toBeGreaterThan(starts + 1000);
  await page.evaluate(() => {
    addEventListener("popstate", async () => { // the app hears it first; its list is there within this task, before any frame
      const cards = () => document.querySelectorAll(".route-card[data-walk]");
      for (let i = 0; i < 200 && !cards()[20]; i++) await null;
      cards()[20].click();
    }, { once: true });
    history.back();
  });
  await expect(page.locator("#walk-title")).toBeVisible();
  await still(page);
  expect(await page.evaluate(() => scrollY)).toBe(starts);
  await expect(page.locator("#walk-title")).toBeFocused();
});

test("a walk opened while the list is still on its way up to the search: nothing of that is left, and nothing breaks", async ({ page }) => {
  const broke = [];
  page.on("pageerror", error => broke.push(error.message));
  await list(page);
  await page.getByRole("searchbox", { name: "Search walks and places" }).fill("harbor");
  await page.locator(".route-card").first().evaluate(el => el.click());
  await expect(page.locator("#walk-title")).toBeVisible();
  await page.waitForTimeout(900); // a scroll of ours is over after 700
  expect(broke).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.style.scrollSnapType)).toBe("");
});

// Safari shows its picture of the page that a swipe back leads to only if that page's entry lets the browser restore the scroll, or
// both are scrolled alike (WebKit, ViewGestureControllerIOS.mm, canUseSnapshot). Without it the ground is bare until the app has drawn.
test("a swipe back on an iPhone has the page it leads to under the finger", async ({ page }) => {
  await page.addInitScript(() => {
    const ask = CSS.supports.bind(CSS);
    CSS.supports = (...what) => what[0] === "-webkit-touch-callout" || ask(...what); // an iPhone's browser
    addEventListener("popstate", () => { window.__said = history.scrollRestoration; }); // before the app hears of it
  });
  const said = () => page.evaluate(() => [window.__said, history.scrollRestoration]); // of the page gone back to: as it was found, and then
  await list(page);
  const card = page.locator(".route-card").nth(12);
  await bring(card);
  await tap(card);
  await expect(button(page, "Modify")).toBeVisible();
  await still(page);
  expect(await page.evaluate(() => history.scrollRestoration), "the page on top is the app's own to put back, after a reload too").toBe("manual");
  await tap(button(page, "Modify"));
  await expect(page.locator(".editor-stops")).toBeVisible();
  await still(page);
  await page.goBack();
  await expect(button(page, "Modify")).toBeVisible();
  expect(await said(), "from the editor to the walk").toEqual(["auto", "manual"]);
  await page.goBack();
  await expect(page.locator("#walk-title")).toHaveCount(0);
  expect(await said(), "from the walk to the list").toEqual(["auto", "manual"]);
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

/** At the first stop, with its card up. */
async function atStop(page) {
  await walk(page);
  for (const name of ["Start walk", "I’m here"]) { await tap(button(page, name)); await still(page); }
}
const PLACES = [["on the way", onTheWay], ["at a stop", atStop]];
/** For `frames`: the card you walk with, the name on it, its main button (its middle: pressed, it gives a little) and the map's foot, each as px down the screen. */
const cardNow = () => {
  const [card, name, go, map] = [".bottom-sheet", "#walk-title", ".plan-bar .plan-primary", ".map-panel"].map(what => document.querySelector(what).getBoundingClientRect());
  return [card.top, name.top, go.top + go.height / 2, map.bottom].map(Math.round);
};
const drawnAgain = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
/** The largest step between two frames. */
const leap = seen => Math.max(0, ...seen.slice(1).map((value, i) => Math.abs(value - seen[i])));
/** Taps the handle; where everything stands once the card has come to rest. */
async function toggle(page) { await tap(page.locator(".sheet-handle")); await still(page); return page.evaluate(cardNow); }

for (const [where, there] of PLACES) test(`${where} the card comes up out of its strip under your finger, and goes back down the same way`, async ({ page }) => {
  await there(page);
  const high = await page.evaluate(cardNow), low = await toggle(page), hand = await finger(page), way = low[0] - high[0];
  expect(way, "the strip leaves most of the card out").toBeGreaterThan(200);
  let from = low[0];
  for (const up of [-1, 1]) {
    const [x, y] = await handleAt(page);
    await hand.down(x, y);
    await hand.move(x, y + up * 10);
    for (let far = 40; far < way; far += 40) {
      await hand.move(x, y + up * far);
      await drawnAgain(page);
      const [top, name, go, foot] = await page.evaluate(cardNow);
      expect(Math.abs(top - (from + up * far)), `the card, ${far} px on`).toBeLessThanOrEqual(2);
      expect(go, "its buttons hold still").toBe(low[2]);
      expect(name, "the name stays on the card").toBeGreaterThan(top);
      expect(name, "and above the buttons").toBeLessThan(go - 20);
      expect(foot, "the map goes on under it").toBeGreaterThanOrEqual(top);
    }
    await hand.move(x, y + up * way);
    await page.waitForTimeout(120);
    await hand.up();
    await still(page);
    expect(await page.evaluate(cardNow)).toEqual(up < 0 ? high : low);
    from = high[0];
  }
});

for (const [where, there] of PLACES) test(`${where} nothing jumps when the card comes to rest, up or down`, async ({ page }) => {
  await there(page);
  await slowly(page, .1);
  for (const way of ["down", "up"]) {
    const seen = await frames(page, cardNow, () => tap(page.locator(".sheet-handle")), way === "down" ? 2600 : 4000);
    for (const [i, what] of ["the card", "its name", "its buttons"].entries()) {
      const at = seen.map(now => now[i]);
      oneWay(at);
      expect(leap(at), `${what}, ${way}: ${steps(at).join(" ")}`).toBeLessThanOrEqual(24); // a tenth of its speed: nothing moves faster by itself
      expect(leap(at.slice(-20)), `${what} at rest, ${way}`).toBeLessThanOrEqual(1);
    }
    expect(steps(seen.map(([, , go]) => go)), "the buttons never move").toHaveLength(1);
  }
});

for (const way of ["down", "up"]) test(`a finger stops the card anywhere on its way ${way}`, async ({ page }) => {
  await onTheWay(page);
  const hand = await finger(page), ends = [await page.evaluate(sheetTop), (await toggle(page))[0]], start = ends[way === "down" ? 0 : 1];
  for (const ms of [50, 150, way === "down" ? 180 : 250]) {
    await slowly(page, 1);
    if (await page.evaluate(sheetTop) !== start) await toggle(page);
    await slowly(page, .1);
    await page.locator(".sheet-handle").evaluate(el => el.click());
    await page.waitForTimeout(ms * 10);
    const [x, y] = await handleAt(page), seen = await frames(page, sheetTop, () => hand.down(x, y), 250);
    expect(leap(seen), `${ms} ms on its way: ${steps(seen).join(" ")}`).toBeLessThanOrEqual(8); // a frame of its own way at a tenth of the speed, and no more
    expect(steps(seen.slice(-8)), "then it's held").toHaveLength(1);
    const on = way === "down" ? -30 : 30; // away from the end it was nearly at: past that it would give only a fifth
    await hand.move(x, y + on);
    await drawnAgain(page);
    expect(Math.abs(await page.evaluate(sheetTop) - (seen.at(-1) + on)), "and goes with the finger").toBeLessThanOrEqual(2);
    await hand.taken();
    await slowly(page, 1);
    await still(page);
    expect(ends).toContain(await page.evaluate(sheetTop));
  }
});

// The event's own clock says how fast a finger was, so a busy machine can't turn a flick into a drag.
for (const [what, apart, far, comes] of [["a flick of 60 px brings the card up", 15, 60, true], ["a slow pull of 60 px lets it fall back", 120, 60, false], ["a slow pull past the middle brings it up", 120, 180, true]])
  test(`from the strip ${what}`, async ({ page }) => {
    await onTheWay(page);
    const up = await page.evaluate(sheetTop), [low] = await toggle(page), [x, y] = await handleAt(page), hand = await finger(page);
    await page.evaluate(([y, apart]) => Object.defineProperty(PointerEvent.prototype, "timeStamp", { get() { return 1000 + (y - this.clientY) / 10 * apart + (this.type === "pointerup" ? apart : 0); } }), [y, apart]);
    await hand.down(x, y);
    for (let i = 1; i <= far / 10; i++) await hand.move(x, y - i * 10);
    await hand.up();
    await still(page);
    expect(await page.evaluate(sheetTop)).toBe(comes ? up : low);
  });

test("the handle works by keyboard, says whether the card is up, and turns it round on its way", async ({ page }) => {
  await onTheWay(page);
  const up = await page.evaluate(sheetTop), handle = page.locator(".sheet-handle"), stops = page.locator(".walk-stops-toggle");
  await handle.focus();
  await page.keyboard.press("Enter");
  await expect(handle).toHaveAttribute("aria-expanded", "false");
  await expect(handle).toHaveAccessibleName("Show the card");
  await still(page);
  const low = await page.evaluate(sheetTop);
  expect(low).toBeGreaterThan(up + 200);
  await expect(stops, "what is below the screen can't be reached").toBeHidden();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-expanded", "true");
  await expect(handle).toHaveAccessibleName("Show the map");
  await expect(stops).toBeVisible();
  await still(page);
  expect(await page.evaluate(sheetTop)).toBe(up);
  await slowly(page, .1);
  const seen = await frames(page, sheetTop, async () => { await page.keyboard.press("Enter"); await page.waitForTimeout(600); await page.keyboard.press("Enter"); }, 4200);
  expect(Math.max(...seen), "it was well on its way").toBeGreaterThan(up + 60);
  expect(leap(seen), "it turns where it is").toBeLessThanOrEqual(12);
  expect(seen.at(-1)).toBe(up);
});

test("while the card comes up, I’m here takes it on from where it is", async ({ page }) => {
  await onTheWay(page);
  await toggle(page);
  await slowly(page, .1);
  await tap(page.locator(".sheet-handle"));
  await page.waitForTimeout(500);
  const from = await page.evaluate(sheetTop), seen = (await frames(page, cardNow, () => tap(button(page, "I’m here")), 4200)).map(([top]) => top);
  oneWay(seen);
  expect(leap([from, ...seen]), steps(seen).join(" ")).toBeLessThanOrEqual(24);
});

test("setting off, arriving and walking on, the button stays under your thumb", async ({ page }) => {
  await walk(page);
  for (const name of ["Start walk", "I’m here", /^Walk to /]) {
    const go = steps((await frames(page, cardNow, () => tap(page.getByRole("button", { name })))).map(([, , go]) => go));
    expect(go, String(name)).toHaveLength(1);
    await still(page);
  }
});

test("setting off from a walk's page that's pulled all the way up, the card comes down from there and the button holds still", async ({ page }) => {
  await walk(page);
  await page.mouse.move(200, 600);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 300);
  await still(page);
  expect(await page.evaluate(() => scrollY), "the page is up").toBeGreaterThan(200);
  await slowly(page, .1);
  const seen = await frames(page, cardNow, () => tap(button(page, "Start walk")), 2600), way = seen.map(([top]) => top).filter(top => top >= 0); // before the tap its top was above the screen
  expect(way[0], "from the top of the screen").toBeLessThan(40);
  oneWay(way);
  expect(leap(way), steps(way).join(" ")).toBeLessThanOrEqual(36); // the whole screen in a fifth of a second, at a tenth of its speed
  expect(steps(seen.map(([, , go]) => go))).toHaveLength(1);
});

// The walk's drawing holds a photo's place until Google has answered. Some places have none.
for (const when of ["as you arrive", "while the card comes up", "at rest"]) test(`a stop's photo that doesn't exist leaves without the name jumping (${when})`, async ({ page }) => {
  await page.route("**/routes.json", async route => {
    const answer = await route.fetch(), routes = await answer.json(), { stops } = routes.plans.find(plan => plan.slug === "esplanade-sunset-loop");
    for (const stop of stops.slice(0, 2)) stop.placeId = `mock:42.36170:-71.07510:park:day:0:${encodeURIComponent(stop.name)}`;
    await route.fulfill({ response: answer, json: routes });
  });
  await walk(page);
  await tap(button(page, "Start walk"));
  await still(page);
  // the walk's own page has asked about the first stop already: the answer is there at once. The second stop's is news
  if (when !== "as you arrive") for (const name of ["I’m here", /^Walk to /]) { await tap(page.getByRole("button", { name })); await still(page); }
  await page.evaluate(late => { globalThis.routableMockScenario = late ? "slow" : undefined; }, when !== "as you arrive"); // slow: 2.5 s
  const arrive = () => tap(button(page, "I’m here"));
  if (when === "at rest") { await arrive(); await still(page); await expect(page.locator(".arrival-photo")).toBeVisible(); }
  await slowly(page, .1);
  const first = await page.evaluate(cardNow), seen = [first, ...await frames(page, cardNow, when === "at rest" ? async () => {} : arrive, when === "while the card comes up" ? 6200 : 4600)];
  await expect(page.locator(".arrival-photo")).toHaveCount(0);
  for (const [i, what] of ["the card", "its name", "its buttons"].entries())
    expect(leap(seen.map(now => now[i])), `${what}: ${steps(seen.map(now => now[i])).join(" ")}`).toBeLessThanOrEqual(24);
  await slowly(page, 1);
  await still(page);
  const [top, name] = await page.evaluate(cardNow);
  expect(name - top, "the name is where the photo was").toBeLessThan(40);
});

/** For `frames`: the card, the foot of the name on it, the line above its buttons, the main button (its middle and its sides) and, with End's question, its top and what lies on top where the buttons are. */
const barNow = () => {
  const [card, name, bar, go] = [".bottom-sheet", "#walk-title", ".plan-bar", ".plan-bar .plan-primary"].map(what => document.querySelector(what).getBoundingClientRect());
  const asks = document.querySelector(".plan-bar .confirm-step"), on = (x, y) => Number(asks.contains(document.elementFromPoint(x, y)));
  return [card.top, name.bottom, bar.top, go.top + go.height / 2, go.left, go.right,
    ...(asks ? [asks.getBoundingClientRect().top, on(go.left + 20, go.top + 3) + on(go.right - 20, go.bottom - 3)] : [])].map(Math.round);
};
for (const where of ["strip", "card", "stop"]) test(`End’s question comes out from behind buttons that stand still, and goes back there (${where})`, async ({ page }) => {
  await (where === "stop" ? atStop : onTheWay)(page);
  if (where === "strip") await toggle(page);
  const before = await page.evaluate(barNow);
  for (const name of ["End", "Keep walking"]) {
    const seen = await frames(page, barNow, () => tap(button(page, name))), asked = seen.filter(now => now.length > 6);
    expect(steps(seen.map(now => now.slice(3, 6).join())), `${name}: the main button`).toHaveLength(1);
    expect(steps(asked.map(String)).length, `${name}: the question is seen on its way`).toBeGreaterThan(4);
    for (const [, , line, , , , top, over] of asked) {
      expect(Math.abs(top - line - (asked.at(-1)[6] - asked.at(-1)[2])), `${name}: it hangs from the line`).toBeLessThanOrEqual(1); // each of the two is rounded by itself
      expect(over, `${name}: never over the buttons`).toBe(0);
    }
    if (where === "strip") expect(steps(seen.map(([, foot, line]) => line - foot)).every(gap => Math.abs(gap - (before[2] - before[1])) <= 1), `${name}: the line stays under the name`).toBe(true);
    oneWay(seen.map(([card]) => card));
    oneWay(seen.map(([, , line]) => line));
    await still(page);
  }
  expect(await page.evaluate(barNow)).toEqual(before);
});
for (const where of ["strip", "stop"]) test(`nothing of End’s question shows among the buttons while it passes behind them (${where})`, async ({ page }) => {
  await (where === "stop" ? atStop : onTheWay)(page);
  if (where === "strip") await toggle(page);
  const row = await page.evaluate(() => { const end = document.querySelector(".end-link").getBoundingClientRect(), top = (document.querySelector(".arrival-next") ?? document.querySelector(".end-link")).getBoundingClientRect().top; return { x: end.right, y: top - 8, width: innerWidth - end.right, height: innerHeight - top + 8 }; });
  const looks = async () => (await page.screenshot({ clip: row, scale: "css" })).toString("base64"), shots = [await looks()]; // all but End, which goes dim
  for (const name of ["End", "Keep walking"]) {
    await slowly(page, .1);
    await button(page, name).evaluate(el => el.click());
    for (const ms of [150, 300, 500]) { await page.waitForTimeout(ms); shots.push(await looks()); }
    await slowly(page, 1);
    await still(page);
  }
  // How many pixels of each picture show something that wasn't there before, nor right beside it (an edge may be drawn a hair's breadth off while the bar moves and its buttons move back)
  const strange = await page.evaluate(async shots => {
    const [before, ...looks] = await Promise.all(shots.map(async shot => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob()), c = new OffscreenCanvas(image.width, image.height).getContext("2d");
      c.drawImage(image, 0, 0);
      return c.getImageData(0, 0, image.width, image.height);
    }));
    const { width, height, data } = before, near = (x, y, k) => [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => data[(Math.min(height - 1, Math.max(0, y + dy)) * width + Math.min(width - 1, Math.max(0, x + dx))) * 4 + k]));
    return looks.map(look => {
      let n = 0;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if ([0, 1, 2].some(k => { const now = look.data[(y * width + x) * 4 + k], was = near(x, y, k); return now < Math.min(...was) - 8 || now > Math.max(...was) + 8; })) n++;
      return n;
    });
  }, shots);
  expect(strange).toEqual([0, 0, 0, 0, 0, 0]);
});
test("a change of mind on the way turns End’s question round where it is", async ({ page }) => {
  await onTheWay(page);
  await toggle(page);
  await slowly(page, .1);
  let last = await page.evaluate(barNow);
  for (const [name, act] of [["End", () => tap(button(page, "End"))], ["no", () => page.keyboard.press("Escape")], ["End again", () => tap(button(page, "End"))], ["a finger", null]]) {
    let hand;
    const seen = await frames(page, barNow, act ?? (async () => { hand = await finger(page); await hand.down(...await handleAt(page)); }), 600);
    for (const [i, what] of ["the card", "its name", "the line"].entries())
      expect(leap([last, ...seen].map(now => now[i])), `${name}: ${what} ${steps(seen.map(now => now[i])).join(" ")}`).toBeLessThanOrEqual(24);
    expect(steps(seen.map(now => now.slice(3, 6).join())), `${name}: the main button`).toHaveLength(1);
    last = await page.evaluate(barNow);
    await hand?.up();
  }
});
test("the list of stops opens and closes on the card, and the button stands still", async ({ page }) => {
  await onTheWay(page);
  const card = await page.evaluate(barNow);
  for (let i = 0; i < 2; i++) {
    const seen = await frames(page, barNow, () => tap(page.locator(".walk-stops-toggle")));
    expect(steps(seen.map(now => now.slice(3, 6).join()))).toHaveLength(1);
    expect(steps(seen.map(([top]) => top)).length).toBeGreaterThan(4);
    oneWay(seen.map(([top]) => top));
    await still(page);
  }
  expect(await page.evaluate(barNow)).toEqual(card);
});

// Where the pins stand to each other says whether the map kept its zoom.
const pinsNow = () => [...document.querySelectorAll(".map-panel .pin")].map(pin => { const box = pin.getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; });
const shape = pins => pins.slice(1).map(([x, y]) => [Math.round(x - pins[0][0]), Math.round(y - pins[0][1])].join()).join(" ");
async function setOff(page, id) { // framed, and nothing on its way any more
  await walk(page, id);
  await tap(button(page, "Start walk"));
  await still(page);
  await page.waitForTimeout(1000);
}

test("the map holds still under your finger; let go, a covered stop comes into sight, and the map goes back with the card", async ({ page }) => {
  await setOff(page, "acorn-street-photo-walk"); // its first stop stands low
  const was = await page.evaluate(mapAt), hand = await finger(page), [x, y] = await handleAt(page);
  const held = await frames(page, mapAt, async () => {
    await hand.down(x, y);
    for (let i = 1; i <= 10; i++) { await hand.move(x, y - i * 20); await page.waitForTimeout(16); }
  }, 300);
  expect(new Set(held)).toEqual(new Set([was]));
  const before = shape(await page.evaluate(pinsNow));
  await hand.up();
  await still(page);
  await page.waitForTimeout(300);
  const [card] = await page.evaluate(cardNow), pins = await page.evaluate(pinsNow);
  expect(pins[0][1], "your stop is clear of the card, by no more than it has to be").toBeLessThanOrEqual(card - 43);
  expect(pins[0][1]).toBeGreaterThanOrEqual(card - 46);
  expect(shape(pins), "at the same zoom").toBe(before);
  await toggle(page);
  await page.waitForTimeout(300);
  expect(await page.evaluate(mapAt)).toBe(was);
});

test("our own map: nothing on it jumps as it gets more room, or less; it's as it was, and then it has its new view", async ({ page }) => {
  await walk(page, "cannoli-showdown");
  for (const name of ["Modify", "Cancel", "Start walk"]) {
    expect(steps((await frames(page, pinsNow, () => tap(button(page, name)))).map(pins => pins.map(at => at.map(Math.round)).join(" "))).length, name).toBeLessThanOrEqual(2);
    await still(page);
  }
});

test("a stop that isn’t covered moves no map", async ({ page }) => {
  await setOff(page, "uyghur-noodles-and-the-river"); // its first stop is clear of this card; what arriving there does is arrive.spec.mjs's
  const seen = await frames(page, mapAt, async () => { await toggle(page); await toggle(page); }, 900);
  expect(steps(seen)).toHaveLength(1);
});

test("the turns can grow by a row: the map holds still, and on the next leg the row is there from the start", async ({ page }) => {
  await page.addInitScript(() => { DeviceOrientationEvent.requestPermission = () => new Promise(() => {}); }); // an iPhone: it has a compass, and wants to be asked
  await walk(page);
  for (const name of ["Start walk", "I’m here"]) { await tap(button(page, name)); await still(page); }
  const turns = () => [document.querySelector(".nav-banner")?.offsetHeight ?? 0, [...document.querySelectorAll(".map-panel .pin")].map(pin => { const b = pin.getBoundingClientRect(); return `${Math.round(b.x)},${Math.round(b.y)}`; }).join(" ")];
  const leg = async () => { const seen = await frames(page, turns, () => tap(page.getByRole("button", { name: /^Walk to / })), 2200); return { heights: steps(seen.map(([height]) => height)).filter(Boolean), seen }; };
  const first = await leg(), tall = first.heights.at(-1);
  await expect(button(page, "Use compass")).toBeVisible();
  expect(tall, `the row came later, and the turns grew by it: ${first.heights}`).toBeGreaterThan(first.heights.at(-2) + 20);
  const comes = first.seen.findIndex(([height]) => height === tall);
  expect(steps(first.seen.slice(comes - 1).map(([, pins]) => pins)), "the map didn’t move for it").toHaveLength(1);
  await tap(button(page, "I’m here"));
  await still(page);
  expect((await leg()).heights, "from now on it’s there at once").toEqual([tall]);
});
test("a leg is framed once: its directions may come late, and the map stays where it is", async ({ page }) => {
  await atStop(page);
  await page.evaluate(() => { globalThis.routableMockScenario = "slow"; });
  const seen = await frames(page, () => [document.querySelector(".nav-banner strong")?.textContent, [...document.querySelectorAll(".map-panel .pin")].map(pin => { const b = pin.getBoundingClientRect(); return `${Math.round(b.x)},${Math.round(b.y)}`; }).join(" ")],
    () => tap(page.getByRole("button", { name: /^Walk to / })), 3400);
  const loading = seen.findIndex(([says]) => says?.startsWith("Getting directions"));
  expect(seen.at(-1)[0], "they came").toContain("Head toward");
  expect(loading, "and they were late").toBeGreaterThan(-1);
  expect(steps(seen.slice(loading - 1).map(([, pins]) => pins)), "the view at the stop, then the leg's, and no other").toHaveLength(2); // which may come a frame after the words
  const [turns, card, ...ends] = await page.evaluate(() => [document.querySelector(".nav-banner").getBoundingClientRect().bottom, document.querySelector(".bottom-sheet").getBoundingClientRect().top, ...[0, 1].map(i => { const b = document.querySelectorAll(".map-panel .pin")[i].getBoundingClientRect(); return b.top + b.height / 2; })]);
  for (const y of ends) { expect(y, "both its stops show").toBeGreaterThan(turns + 12); expect(y).toBeLessThan(card - 12); }
});
test("a map you moved yourself stays where you put it when the card goes down", async ({ page }) => {
  await setOff(page, "acorn-street-photo-walk");
  await toggle(page);
  await page.waitForTimeout(300);
  const hand = await finger(page);
  await hand.down(300, 120);
  for (let i = 1; i <= 6; i++) await hand.move(300 - i * 10, 120);
  await hand.up();
  const mine = await page.evaluate(mapAt);
  await toggle(page);
  await page.waitForTimeout(500);
  expect(await page.evaluate(mapAt)).toBe(mine);
});

test("a card you’ve scrolled first comes back to its top under your finger, then goes down", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 560 }); // room for only part of the card
  await atStop(page);
  const sheet = page.locator(".bottom-sheet"), rest = await page.evaluate(cardNow), low = await toggle(page), hand = await finger(page);
  await toggle(page);
  await sheet.evaluate(el => { el.scrollTop = 60; });
  const [top, name] = await page.evaluate(cardNow);
  expect([top, name]).toEqual([rest[0], rest[1] - 60]);
  const [x, y] = await page.locator("#walk-title").evaluate(el => { const box = el.getBoundingClientRect(); return [box.x + 40, box.y + 12]; });
  await hand.down(x, y);
  await hand.move(x, y + 10);
  for (const far of [30, 60, 90, 120]) {
    await hand.move(x, y + far);
    await drawnAgain(page);
    const now = await page.evaluate(cardNow);
    expect(Math.abs(now[1] - Math.min(name + far, low[1])), `the name, ${far} px on: with the finger, until it stands over the buttons`).toBeLessThanOrEqual(2);
    expect(Math.abs(now[0] - (top + Math.max(0, far - 60))), "the card").toBeLessThanOrEqual(2);
  }
  await hand.move(x, y + 400);
  await hand.up();
  await still(page);
  expect(await page.evaluate(cardNow)).toEqual(low);
});

test("the picture of a stop doesn’t fade in again each time its card comes up", async ({ page }) => {
  await atStop(page);
  await expect(page.locator(".arrival-photo img")).toBeVisible();
  await page.waitForTimeout(500);
  await toggle(page);
  const seen = await frames(page, () => { const img = document.querySelector(".arrival-photo img"); return +getComputedStyle(img).opacity; }, () => tap(page.locator(".sheet-handle")));
  expect(Math.min(...seen)).toBe(1);
});

test("a picture of a stop that takes its time fades in over the walk’s drawing once it’s there, not in one frame", async ({ page }) => {
  await page.route("**/late-photo.svg", async route => {
    await new Promise(done => setTimeout(done, 900));
    await route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="teal"/></svg>' });
  });
  await onTheWay(page);
  await page.evaluate(() => { // from here on Google's photos come over a slow network. React sets an image's src as an attribute, then as a property
    const { set } = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src"), late = src => String(src).startsWith("data:") ? "/late-photo.svg" : src;
    Object.defineProperty(HTMLImageElement.prototype, "src", { set(src) { set.call(this, late(src)); } });
    HTMLImageElement.prototype.setAttribute = function (name, value) { Element.prototype.setAttribute.call(this, name, name === "src" ? late(value) : value); };
  });
  const seen = await frames(page, () => { const img = document.querySelector(".arrival-photo img"); return img?.complete && img.naturalWidth ? +getComputedStyle(img).opacity : null; }, () => tap(button(page, "I’m here")), 2200);
  const there = seen.filter(solid => solid !== null);
  expect(there.length).toBeGreaterThan(10);
  expect(there[0]).toBeLessThan(.5);
  expect(there.at(-1)).toBe(1);
  oneWay(there, .01);
});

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
  await page.evaluate(() => addEventListener("pointerdown", () => { window.landed = document.querySelector(".bottom-sheet").getBoundingClientRect().top; }, { capture: true, once: true })); // it's still moving until then
  await page.mouse.move(x, y);
  await page.mouse.down();
  let top = await page.evaluate(sheetTop);
  expect(Math.abs(top - await page.evaluate(() => window.landed)), "it stops where it is").toBeLessThanOrEqual(1);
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
  expect(bare).toBeLessThanOrEqual(2); // caught between two pixels, a hairline touches two rows
  await page.mouse.up();
});

test("a flick at the end of a slow drag folds the sheet", async ({ page }) => {
  await onTheWay(page);
  const up = await page.evaluate(sheetTop), [x, y] = await handleAt(page);
  // 20 px at 60 ms for every 2, then 30 px at 14 ms for every 10, whatever the machine is busy with
  await page.evaluate(y => Object.defineProperty(PointerEvent.prototype, "timeStamp", { get() { const far = this.clientY - y; return 1000 + (far <= 20 ? far * 30 : 600 + (far - 20) * 1.4) + (this.type === "pointerup" ? 14 : 0); } }), y);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x, y + i * 2);
  for (let i = 1; i <= 3; i++) await page.mouse.move(x, y + 20 + i * 10);
  await page.mouse.up();
  await still(page);
  expect(await page.evaluate(sheetTop)).toBeGreaterThan(up + 60);
});

// A busy page hears of a finger late, or of all it did at once. The event says when it was; here the test says it for it.
for (const [what, apart, heard, folds] of [["a flick", 15, 140, true], ["a slow drag", 120, 0, false]])
  test(`${what} is told by when the finger moved, not by when the page hears of it`, async ({ page }) => {
    await onTheWay(page);
    const up = await page.evaluate(sheetTop), [x, y] = await handleAt(page), hand = await finger(page);
    await page.evaluate(([y, apart]) => Object.defineProperty(PointerEvent.prototype, "timeStamp", { get() { return 1000 + (this.clientY - y) / 10 * apart + (this.type === "pointerup" ? apart : 0); } }), [y, apart]);
    await hand.down(x, y);
    for (let i = 1; i <= 4; i++) { await hand.move(x, y + i * 10); await page.waitForTimeout(heard); }
    await hand.up();
    await still(page);
    if (folds) expect(await page.evaluate(sheetTop)).toBeGreaterThan(up + 60); else expect(await page.evaluate(sheetTop)).toBe(up);
  });

test("a touch the phone takes away isn't a flick: the sheet goes back up", async ({ page }) => {
  await onTheWay(page);
  const up = await page.evaluate(sheetTop), [x, y] = await handleAt(page), hand = await finger(page);
  await hand.down(x, y);
  for (let i = 1; i <= 10; i++) { await hand.move(x, y + i * 3); await page.waitForTimeout(30); }
  for (let i = 1; i <= 3; i++) await hand.move(x, y + 30 + i * 9);
  await hand.taken();
  await still(page);
  expect(await page.evaluate(sheetTop)).toBe(up);
});

test("a finger that only touches the moving sheet, beside its handle: it goes on to its place", async ({ page }) => {
  await onTheWay(page);
  const up = await page.evaluate(sheetTop);
  await slowly(page, .1);
  await page.locator(".sheet-handle").click(); // folding…
  await page.waitForTimeout(500);
  await page.locator(".sheet-handle").click(); // …and up again
  await page.waitForTimeout(500);
  const spot = await page.evaluate(() => { // where a finger can hold it, away from its buttons
    const at = [...document.querySelectorAll("[data-sheet-drag]")].map(el => el.getBoundingClientRect()).filter(box => box.width && box.top < innerHeight - 10);
    for (const box of at) for (let x = box.left + 6; x < box.right; x += 12) { const el = document.elementFromPoint(x, box.top + box.height / 2); if (el?.closest("[data-sheet-drag]") && !el.closest("button, a, input, label")) return [x, box.top + box.height / 2]; }
  });
  expect(spot, "somewhere to hold it").toBeTruthy();
  await page.touchscreen.tap(...spot);
  await slowly(page, 1);
  await still(page);
  expect(await page.evaluate(sheetTop)).toBe(up);
});

test.describe("with less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("the sheet follows a finger, and let go it's simply back", async ({ page }) => {
    await onTheWay(page);
    const up = await page.evaluate(sheetTop), [x, y] = await handleAt(page), hand = await finger(page);
    await hand.down(x, y);
    for (let i = 1; i <= 10; i++) { await hand.move(x, y + i * 3); await page.waitForTimeout(30); }
    const held = await page.evaluate(sheetTop);
    expect(held).toBeGreaterThan(up + 20);
    await page.waitForTimeout(120);
    expect(steps(await frames(page, sheetTop, () => hand.up(), 700))).toEqual([held, up]);
    const [low, , go] = await toggle(page), from = await handleAt(page);
    await hand.down(...from);
    for (const far of [10, 80, 160]) await hand.move(from[0], from[1] - far);
    await page.waitForTimeout(120);
    expect(steps(await frames(page, cardNow, () => hand.up(), 700).then(seen => seen.map(([top, , go]) => `${top} ${go}`)))).toEqual([`${low - 160} ${go}`, `${up} ${go}`]);
  });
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
