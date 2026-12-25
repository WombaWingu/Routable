// QA, R11 round 3 (docs/reviews/2026-12-21-qa-analytics-round3.md): the fixes in ea07172..bd9f2be tested on their own;
// the engineer's e2e/analytics-review.spec.mjs was read only to avoid repeating it. On the server built with
// NEXT_PUBLIC_ANALYTICS=on, opened as ontheway.one on this machine (e2e/usage.mjs): mock Google, a fake Supabase answered
// on the page, nothing leaves the machine. Every result here is "mocked". The on-screen matrix also runs against the
// production export (E2E_USAGE_PORT pointed at it), with the same assertions.
import AxeBuilder from "@axe-core/playwright";
import { authKey, fakeUser, sessionFor, PROFILE_URL } from "./fake-supabase.mjs";
import { ITEMS, PAGE_NOW } from "./test.mjs";
import { above, alreadyTold, expect, test, usagePage, usageServer } from "./usage.mjs";

test.use(usagePage);

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(PAGE_NOW);
const nav = page => page.getByRole("navigation", { name: "Primary navigation" });
/** Every event recorded so far, sent or still waiting, in the order recorded. */
async function recorded(page, server) {
  const queued = await page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:q") ?? "[]").map(entry => entry.e));
  const sent = new Set(server.sent.map(event => event.event_id));
  return [...server.sent, ...queued.filter(event => !sent.has(event.event_id))];
}
const named = (events, name) => events.filter(event => event.name === name).map(event => event.props);
const startWalk = page => page.locator("#sheet .plan-bar").getByRole("button", { name: /^(Start walk|Walk it again)$/ }).click();
async function started(page, server, count = 1) {
  await expect.poll(async () => named(await recorded(page, server), "walk_started").length).toBe(count);
  return named(await recorded(page, server), "walk_started");
}
const guest = page => page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
const planToday = page => page.addInitScript(today => { if (!localStorage.getItem("routable-profile"))
  localStorage.setItem("routable-profile", JSON.stringify({ plans: [{ walkId: "esplanade-sunset-loop", day: today, startMin: 900 }] })); }, DAY);
/** recommendation_acceptance_weekly's join: an open from a recommendation, then a start of the same walk_id later in the same app open. */
const accepted = events => events.filter(o => o.name === "walk_opened" && ["suggestion", "discover"].includes(o.props.source)
  && events.some(s => s.name === "walk_started" && s.session_id === o.session_id && s.props.walk_id === o.props.walk_id && s.seq > o.seq));
/** The tab a test can hide and show (Playwright's page is always "visible"). */
const hideable = (page, hidden = false) => page.addInitScript(start => { window.__hidden ??= start;
  Object.defineProperty(Document.prototype, "visibilityState", { get: () => window.__hidden ? "hidden" : "visible", configurable: true }); }, hidden);
const setHidden = (page, hidden) => page.evaluate(h => { window.__hidden = h; document.dispatchEvent(new Event("visibilitychange")); }, hidden);

/**
 * How much of the first element matching `selector` is on screen, as the rule reads it: clipped by the window, by any
 * scrolling ancestor (Right now's row, the sheet) and by the bars fixed at the bottom (app/usage.jsx's bottomCover:
 * .bottom-nav or .plan-bar in the window's lower half) where they are over the element (on desktop the tabs don't reach
 * the panel; N8, V-4). null: not in the page.
 */
const onScreen = (page, selector) => page.evaluate(selector => {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.height || !r.width) return null;
  let top = 0, bottom = innerHeight, left = 0, right = innerWidth;
  for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
    const style = getComputedStyle(a);
    if (`${style.overflowX} ${style.overflowY}` === "visible visible") continue;
    const b = a.getBoundingClientRect();
    top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); left = Math.max(left, b.left); right = Math.min(right, b.right);
  }
  const bars = [...document.querySelectorAll(".bottom-nav,.plan-bar")].map(bar => bar.getBoundingClientRect()).filter(b => b.height && b.top > innerHeight / 2);
  const part = cut => {
    const h = Math.max(0, Math.min(r.bottom, bottom, cut) - Math.max(r.top, top)), w = Math.max(0, Math.min(r.right, right) - Math.max(r.left, left));
    return Math.round(h * w / (r.height * r.width) * 100) / 100;
  };
  const overIt = bars.filter(b => b.left < r.right && b.right > r.left);
  return { rule: part(overIt.length ? Math.min(...overIt.map(b => b.top)) : innerHeight),
    top: Math.round(r.top), height: Math.round(r.height) };
}, selector);
/** Scrolls the page (the sheet scrolls with it) so `fraction` of the first `selector` is above the tab bar; snap off, as a held finger. */
const placeAbove = (page, selector, fraction) => page.evaluate(([selector, fraction]) => {
  document.documentElement.style.scrollSnapType = "none";
  const tabs = document.querySelector(".bottom-nav").getBoundingClientRect().top, box = () => document.querySelector(selector).getBoundingClientRect();
  window.scrollBy({ top: box().top - (tabs - fraction * box().height), behavior: "instant" });
  return Math.round((tabs - box().top) / box().height * 100) / 100;
}, [selector, fraction]);

/**
 * Scrolls whatever holds the first `selector` (the page on a phone, the side panel on desktop) until it is wholly above the
 * tab bar, snap off, as a held finger. (e2e/usage.mjs's seeWalks wheels 120 px at a time, which the sheet's mandatory snap
 * takes back to its rest at 390×844 and in any layout under 900 px wide: a 250 px wheel there doesn't move it.)
 */
const bringUp = (page, selector) => page.evaluate(selector => {
  document.documentElement.style.scrollSnapType = "none";
  const el = document.querySelector(selector);
  let scroller = el.parentElement;
  while (scroller && scroller !== document.documentElement
    && !(/(auto|scroll)/.test(getComputedStyle(scroller).overflowY) && scroller.scrollHeight > scroller.clientHeight)) scroller = scroller.parentElement;
  const tabs = document.querySelector(".bottom-nav").getBoundingClientRect(), floor = tabs.top > innerHeight / 2 ? tabs.top : innerHeight;
  const delta = el.getBoundingClientRect().bottom - (floor - 8);
  if (delta > 0) (scroller && scroller !== document.documentElement ? scroller : window).scrollBy({ top: delta, behavior: "instant" });
}, selector);

// ---- M-1: Start with 2 stops is a walk you made, never an accepted recommendation --------------------------------------------
async function pickTwo(page) {
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  await page.getByRole("button", { name: "Add a place you already know" }).click();
  await page.getByRole("searchbox", { name: /^Where are you going after Boston Common/ }).fill("Public Garden");
  await page.getByRole("button", { name: /^Public Garden On \d+ walks?/ }).first().click();
  await expect(page.locator(".thirds > li").first()).toBeVisible();
  await page.locator(".thirds > li").first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(1300);                                  // the third stops on screen for over a second: offered
  return page.locator(".thirds > li").count();
}

test("R3-M1 Start with 2 stops: opened and started as made under one walk_id; the third stops it turned down stay offered; nothing accepted", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.goto("/");
  const thirds = await pickTwo(page);
  await page.getByRole("button", { name: "Start with 2 stops" }).click();
  await startWalk(page);
  await started(page, server);
  const events = await recorded(page, server);
  const opens = named(events, "walk_opened");
  expect(opens).toEqual([{ walk_id: expect.stringMatching(/^preview:[a-p]{16}$/), source: "made" }]);
  expect(named(events, "walk_started")[0]).toEqual(expect.objectContaining({ walk_id: opens[0].walk_id, origin: "made" }));
  expect(accepted(events)).toEqual([]);                                             // not in the numerator
  expect(named(events, "suggestions_shown")).toContainEqual({ surface: "pick_a_place", count: thirds, via: "view" });   // still in the denominator
});

test("R3-M1b the control: a third stop added instead is a suggestion taken, joined from open to start", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.goto("/");
  const thirds = await pickTwo(page);
  await page.locator(".thirds > li button").first().click();
  await startWalk(page);
  await started(page, server);
  const events = await recorded(page, server);
  expect(named(events, "walk_opened")).toEqual([{ walk_id: expect.stringMatching(/^preview:[a-p]{16}$/), source: "suggestion" }]);
  expect(named(events, "walk_started")[0]).toEqual(expect.objectContaining({ walk_id: named(events, "walk_opened")[0].walk_id, origin: "suggestion" }));
  expect(accepted(events)).toHaveLength(1);
  expect(named(events, "suggestions_shown")).toContainEqual({ surface: "pick_a_place", count: thirds, via: "view" });
});

// W-3 with M-1: a made walk has no address of its own, so only the saved walk session can bring its origin back
test("R3-W3 Start with 2 stops, started, reloaded mid-walk, Resume, End, then started again: the second start is still made", async ({ page }) => {
  test.setTimeout(60_000);
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.goto("/");
  await pickTwo(page);
  await page.getByRole("button", { name: "Start with 2 stops" }).click();
  await startWalk(page);
  await page.getByRole("button", { name: /^I’m here$/ }).click();
  await started(page, server);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("routable.walkSession.v1.guest") ?? "null")?.origin)).toBe("made");
  await page.reload();
  await page.getByRole("button", { name: "Resume walk" }).click();
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.getByRole("button", { name: "End walk", exact: true }).click();
  await page.reload();                                                               // a stop was reached, so End shows its finish card; Start over is on the walk's page
  await page.locator("#sheet .plan-bar").getByRole("button", { name: "Start over" }).click();
  const starts = await started(page, server, 2);
  expect(starts.map(start => start.origin)).toEqual(["made", "made"]);
  expect(starts[1].walk_id).toBe(starts[0].walk_id);                                // the same install's key, the same walk
  expect(named(await recorded(page, server), "walk_resumed")).toEqual([expect.objectContaining({ where: "reload" })]);
});

// ---- N4, decided: only the Feed's own draft keeps feed when "Edits discarded" brings it back ------------------------------------
test("R3-N4 a list walk, Modify, an edit, Cancel, 'Edits discarded' brought back, Save: made, not the list's catalogue", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.goto("/");
  await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  await page.getByRole("button", { name: "Modify" }).click();
  await page.getByRole("button", { name: "Remove Public Garden" }).click();
  await page.locator("#sheet .plan-bar").getByRole("button", { name: "Cancel" }).click();
  const toast = page.locator(".arrival-toast, [class*=toast]").filter({ hasText: "Edits discarded" });
  await expect(toast).toBeVisible();
  await toast.getByRole("button").first().click();
  await page.getByRole("button", { name: "Move Hatch Shell up" }).click();          // Save waits for a change after the restore (N6)
  await page.locator("#sheet .plan-bar").getByRole("button", { name: "Save walk" }).click();
  await expect(page).toHaveURL(/walk=custom/);
  await startWalk(page);
  expect((await started(page, server))[0]).toEqual(expect.objectContaining({ origin: "made" }));
});

// N6 (new; older than this range, 8052da2): "Edits discarded" brings a Modify edit back, but the editor takes the restored
// draft as its starting point, so Save reads "No changes yet" and is off: the undo can't be finished without a new change.
test("N6 Modify, an edit, Cancel, then 'Edits discarded' brought back: the edit can be saved as it is", async ({ page }) => {
  await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.goto("/");
  await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  await page.getByRole("button", { name: "Modify" }).click();
  await page.getByRole("button", { name: "Remove Public Garden" }).click();
  await page.locator("#sheet .plan-bar").getByRole("button", { name: "Cancel" }).click();
  await page.locator(".arrival-toast, [class*=toast]").filter({ hasText: "Edits discarded" }).getByRole("button").first().click();
  await expect(page.getByRole("button", { name: "Remove Public Garden" })).toHaveCount(0);   // the edit is back on screen
  const save = page.locator("#sheet .plan-bar button").last();
  test.info().annotations.push({ type: "save button", description: `${await save.textContent()} (enabled: ${await save.isEnabled()})` });
  await expect(save).toHaveText("Save walk");
  await expect(save).toBeEnabled();
});

// ---- S-2 and W-2: the rule, measured at four sizes, at rest and after a scroll ----------------------------------------------------
// shown: a third of the surface's first card above the tabs for a second. Each surface is asserted only when its card is
// clearly on one side of a third (under 0.30, over 0.37); the measurements go in the annotations either way.
const SURFACES = [
  ["prompt_shown", ".next-up li"],
  ["suggestions_shown", ".right-now-list > li"],
  ["walks_browsed", ".route-cards > li"],
];
const SIZES = [{ width: 390, height: 664 }, { width: 390, height: 844 }, { width: 320, height: 568 }, { width: 1280, height: 800 }];
for (const viewport of SIZES) for (const plan of [false, true]) {
  test(`R3-S2 on screen at ${viewport.width}×${viewport.height}${plan ? ", with a Next up" : ""}: at rest, recorded only what a third of its first card shows for a second; then after a scroll`, async ({ browser }) => {
    test.setTimeout(45_000);
    const desktop = viewport.width >= 900;
    const context = await browser.newContext({ ...usagePage, launchOptions: undefined, viewport, isMobile: !desktop, hasTouch: !desktop });
    const page = await context.newPage();
    await page.clock.setFixedTime(PAGE_NOW);
    await page.route(/supabase\.(co|invalid)/, route => route.abort());
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    if (plan) await planToday(page);
    await page.goto("/");
    await expect(page.locator(".route-cards > li").first()).toBeAttached();
    await page.waitForTimeout(1200);                                                // the sheet comes to rest
    const atRest = {};
    for (const [name, selector] of SURFACES) atRest[name] = await onScreen(page, selector);
    await page.waitForTimeout(2300);
    const restNames = (await recorded(page, server)).map(event => event.name);
    for (const [name, selector] of SURFACES) expect(await onScreen(page, selector), `${name} hasn't moved`).toEqual(atRest[name]);
    test.info().annotations.push({ type: "at rest", description: JSON.stringify(Object.fromEntries(SURFACES.map(([name]) =>
      [name, { ...atRest[name], recorded: restNames.includes(name) }]))) });
    for (const [name] of SURFACES) {
      const part = atRest[name]?.rule;
      if (part == null) { expect(restNames, `${name}: no surface`).not.toContain(name); continue; }
      if (part >= 0.37) expect(restNames, `${name} at ${part}`).toContain(name);
      if (part <= 0.30) expect(restNames, `${name} at ${part}`).not.toContain(name);
    }
    // a finger scrolls the sheet until the first walk card is wholly above the tabs
    await bringUp(page, ".route-cards > li");
    const scrolled = {};
    for (const [name, selector] of SURFACES) scrolled[name] = await onScreen(page, selector);
    await expect.poll(async () => (await recorded(page, server)).map(event => event.name), { timeout: 4000 }).toContain("walks_browsed");
    const afterNames = (await recorded(page, server)).map(event => event.name);
    test.info().annotations.push({ type: "after a scroll", description: JSON.stringify(Object.fromEntries(SURFACES.map(([name]) =>
      [name, { ...scrolled[name], recorded: afterNames.includes(name) }]))) });
    for (const [name] of SURFACES) if ((scrolled[name]?.rule ?? 0) >= 0.37) expect(afterNames, `${name} after the scroll`).toContain(name);
    // once per app open, whatever was seen twice
    for (const [name] of SURFACES) expect(afterNames.filter(n => n === name).length, name).toBeLessThanOrEqual(1);
    await context.close();
  });
}

// the walks offered from a start (Near me, Pick a place, Find stops after it): the first one at rest, and what the rule
// records with no touch at all; then a tap on it, still once per start. Find stops after it needs events on (the
// production export); on the suite's servers, which have them off, it is skipped and said so in the annotations.
const EVENT = { id: "6b1f3c2e-8d4a-4f7b-9c0e-2a5d7e9f1b3c", source: "mine", name: "Matinee", kind: "show", startsAt: new Date(PAGE_NOW.getTime() + 3_600_000).toISOString(),
  endsAt: new Date(PAGE_NOW.getTime() + 3 * 3_600_000).toISOString(), allDay: false, venueName: "Boston Common", point: [42.3550, -71.0656], placeId: null, url: null, priceNote: null };
const STARTS = {
  pick_a_place: async page => {
    await page.getByRole("button", { name: "Pick a place" }).click();
    await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
    await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  },
  near_me: async page => { await page.getByRole("button", { name: "Near me" }).click(); },
  after_event: async page => {
    const after = page.getByRole("button", { name: "Find stops after it" });
    if (!(await after.count())) return false;                                       // events off on this server
    await after.first().evaluate(el => el.click());                                 // it is far down the list: no scroll fight with the snap
  },
};
for (const viewport of SIZES) {
  test(`R3-S2b the walks from a start at ${viewport.width}×${viewport.height}: at rest, recorded by the third of the first walk offered; a tap counts it, once`, async ({ browser }) => {
    test.setTimeout(60_000);
    const desktop = viewport.width >= 900;
    for (const [surface, reach] of Object.entries(STARTS)) {
      const context = await browser.newContext({ ...usagePage, launchOptions: undefined, viewport, isMobile: !desktop, hasTouch: !desktop,
        permissions: ["geolocation"], geolocation: { latitude: 42.3550, longitude: -71.0656 } });
      const page = await context.newPage();
      await page.clock.setFixedTime(PAGE_NOW);
      await page.route(/supabase\.(co|invalid)/, route => route.abort());
      await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
      const { server } = await usageServer(page);
      await alreadyTold(page);
      await guest(page);
      await page.addInitScript(event => { if (!localStorage.getItem("routable-profile")) localStorage.setItem("routable-profile", JSON.stringify({ myEvents: [event] })); }, EVENT);
      await page.goto("/");
      await expect(page.locator(".route-cards > li").first()).toBeAttached();
      if (await reach(page) === false) { test.info().annotations.push({ type: surface, description: "events are off on this server: not reached" }); await context.close(); continue; }
      const walks = ".start-here ul:not(.editor-add-list) > li"; // the places on the map, where they're listed too, are no walks
      await expect(page.locator(walks).first()).toBeAttached();
      await page.waitForTimeout(1200);
      const rest = await onScreen(page, walks), offered = await page.locator(walks).count();
      await page.waitForTimeout(2300);
      expect(await onScreen(page, walks), `${surface} hasn't moved`).toEqual(rest);
      const shown = async () => named(await recorded(page, server), "suggestions_shown").filter(props => props.surface === surface);
      test.info().annotations.push({ type: surface, description: JSON.stringify({ rest, offered, recordedAtRest: (await shown()).length === 1 }) });
      if (rest.rule >= 0.37) expect(await shown(), `${surface} at ${rest.rule}`).toEqual([{ surface, count: offered, via: "view" }]);
      if (rest.rule <= 0.30) expect(await shown(), `${surface} at ${rest.rule}`).toEqual([]);
      const via = (await shown()).length ? "view" : "tap";                            // whichever came first (V-1)
      await page.locator(walks).first().locator("button").first().evaluate(el => el.click());
      await expect(page.locator("#walk-title")).toBeVisible({ timeout: 15_000 });
      expect(await shown(), `${surface} after a tap`).toEqual([{ surface, count: offered, via }]);
      await context.close();
    }
  });
}

test.describe("390×844", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("R3-S2 a tap on a walk card's sliver counts at once: walks_browsed goes before its walk_opened, though under a third showed", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    await page.goto("/");
    await expect(page.locator(".route-cards > li").first()).toBeAttached();
    await page.waitForTimeout(2500);
    expect(named(await recorded(page, server), "walks_browsed")).toEqual([]);      // at rest the walk cards are under the tabs
    expect(await placeAbove(page, ".route-cards > li", 0.15)).toBeCloseTo(0.15, 1);
    const box = await page.locator(".route-cards > li").first().boundingBox(), tabs = await page.locator(".bottom-nav").boundingBox();
    await page.mouse.click(box.x + box.width / 2, tabs.y - 0.07 * box.height);     // within the sliver above the tabs
    await expect(page.locator("#walk-title")).toBeVisible();
    const events = await recorded(page, server);
    const browsed = events.find(event => event.name === "walks_browsed"), opened = events.find(event => event.name === "walk_opened");
    expect(browsed?.props).toEqual({ surface: "list", result_count: expect.any(Number), filters_on: false });
    expect(opened.props.source).toBe("catalogue");
    expect(browsed.seq).toBeLessThan(opened.seq);
  });

  // C1, decided: the list counts as browsed once a third of any of its cards has been on screen for a second. A person who
  // scrolls past the first within the second and reads the cards below is browsing, before any tap.
  test("R3-S2c scrolled past the first walk card within its second, reading the cards below: walks_browsed goes without a tap, once", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    await page.goto("/");
    await expect(page.locator(".route-cards > li").nth(4)).toBeAttached();
    await page.waitForTimeout(1500);
    await page.evaluate(() => {                                                       // a fling: the first card just off the top
      document.documentElement.style.scrollSnapType = "none";
      window.scrollBy({ top: document.querySelector(".route-cards > li").getBoundingClientRect().bottom + 8, behavior: "instant" });
    });
    const first = await onScreen(page, ".route-cards > li"), fourth = await onScreen(page, ".route-cards > li:nth-child(4)");
    expect(first.rule).toBe(0);
    expect(fourth.rule).toBe(1);
    await page.waitForTimeout(3000);
    test.info().annotations.push({ type: "cards", description: JSON.stringify({ first, fourth }) });
    expect(named(await recorded(page, server), "walks_browsed")).toHaveLength(1);
    await page.locator(".route-cards > li:nth-child(4) button").first().click();
    await expect(page.locator("#walk-title")).toBeVisible();
    expect(named(await recorded(page, server), "walks_browsed")).toHaveLength(1);
  });

  // W-1: the tab bar measured again when the window changes. Here it grows (as with larger text) while the first walk card's
  // second is running: the part it now covers stops counting, and the card is shown only once the bar has shrunk back
  test("R3-W1b the tab bar grows over the first walk card within its second: not shown until it shrinks back, then a fresh second", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    await page.goto("/");
    await expect(page.locator(".route-cards > li").first()).toBeAttached();
    await page.waitForTimeout(1500);
    await bringUp(page, ".route-cards > li");                                       // whole, just above the bar: its second starts
    const grown = await page.evaluate(() => {
      const style = document.createElement("style"); style.id = "qa-tall-bar";
      style.textContent = ".bottom-nav { height: 320px !important; }";
      document.head.append(style); window.dispatchEvent(new Event("resize"));
      return Math.round(document.querySelector(".bottom-nav").getBoundingClientRect().top);
    });
    const covered = await onScreen(page, ".route-cards > li");
    test.info().annotations.push({ type: "bar's top and the card under it", description: JSON.stringify({ grown, covered }) });
    expect(covered.rule).toBeLessThan(0.3);
    await page.waitForTimeout(2500);
    expect(named(await recorded(page, server), "walks_browsed")).toEqual([]);
    await page.evaluate(() => { document.getElementById("qa-tall-bar").remove(); window.dispatchEvent(new Event("resize")); });
    await page.waitForTimeout(700);
    expect(named(await recorded(page, server), "walks_browsed")).toEqual([]);
    await expect.poll(async () => named(await recorded(page, server), "walks_browsed").length, { timeout: 3000 }).toBe(1);
  });

  // S-3: the Log page covers the list; a return after 30 minutes on it is a new app open, and the list under it is still unseen
  test("R3-S3 under Log a past walk: the list can't take focus, a 31-minute return records no list under it, and after Map it records in the new app open", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    await hideable(page, false);
    await page.goto("/");
    await nav(page).getByRole("button", { name: "Me" }).click();
    await page.getByRole("button", { name: "Log a past walk" }).click();
    await expect(page.locator(".app")).toHaveAttribute("data-page", "log");
    // inert: what the page covers can't take focus, even when asked directly
    const focusable = await page.evaluate(() => [...document.querySelectorAll("#sheet button, .map-panel button")].filter(el => { el.focus(); return document.activeElement === el; }).length);
    expect(focusable).toBe(0);
    await page.waitForTimeout(1500);
    await setHidden(page, true);
    await page.clock.setFixedTime(PAGE_NOW.getTime() + 31 * 60_000);
    await setHidden(page, false);
    await expect.poll(async () => named(await recorded(page, server), "app_opened").length).toBe(2);
    await page.waitForTimeout(2500);
    const surfaces = ["walks_browsed", "suggestions_shown", "prompt_shown"];
    expect((await recorded(page, server)).filter(event => surfaces.includes(event.name)).map(event => event.name)).toEqual([]);
    // the Log form's own place fields are N7 (pinned below); this checks what the page covers
    expect(await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).exclude(".leaflet-tile-pane").exclude(".map-tiles").exclude(".log-place-search input").analyze()
      .then(r => r.violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`))).toEqual([]);
    await nav(page).getByRole("button", { name: "Map" }).click();
    await above(page, ".right-now-list > li", 0.5);
    await expect.poll(async () => named(await recorded(page, server), "suggestions_shown")).toEqual([{ surface: "right_now", count: expect.any(Number), via: "view" }]);
    const events = await recorded(page, server);
    const second = events.filter(event => event.name === "app_opened")[1].session_id;
    expect(events.find(event => event.name === "suggestions_shown").session_id).toBe(second);
  });
});

// W-1: a page closing starts a fresh second (the old once-a-second check counted 649 ms after Profile closed)
test.describe("1280×1000", () => {
  test.use({ viewport: { width: 1280, height: 1000 }, isMobile: false, hasTouch: false });
  test("R3-W1 Profile over the list from the start, closed between two old checks: walks_browsed a full second after, not before", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    // when the queue first holds walks_browsed, by the page's own clock (Date is pinned; performance.now isn't)
    await page.addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) {
      if (key === "rt2:analytics:q" && window.__browsedAt == null && value.includes('"walks_browsed"')) window.__browsedAt = performance.now();
      return set.call(this, key, value); }; });
    await page.goto("/");
    await nav(page).getByRole("button", { name: "Settings" }).click();
    await expect(page.locator(".route-cards > li").first()).toBeAttached();
    const card = await onScreen(page, ".route-cards > li");
    await page.waitForTimeout(2350);
    expect(named(await recorded(page, server), "walks_browsed")).toEqual([]);
    await nav(page).getByRole("button", { name: "Map" }).evaluate(el => { window.__closedAt = performance.now(); el.click(); });
    await expect.poll(() => page.evaluate(() => window.__browsedAt != null), { timeout: 4000 }).toBe(true);
    const after = await page.evaluate(() => Math.round(window.__browsedAt - window.__closedAt));
    test.info().annotations.push({ type: "ms from close to walks_browsed", description: `${after} (first card ${JSON.stringify(card)})` });
    expect(after).toBeGreaterThanOrEqual(990);
    expect(after).toBeLessThan(1600);
  });
});

// N8 (the last item of the second review's W-1, still open): on desktop the tab bar sits beside the side panel, but the rule
// cuts its height across the whole window, so a walk card in plain view at the panel's foot isn't shown at rest.
test.describe("1280×800", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  test("N8 desktop with a Next up: the first walk card, over half in view with no bar over it, is shown at rest", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    await planToday(page);
    await page.goto("/");
    await expect(page.locator(".route-cards > li").first()).toBeAttached();
    await page.waitForTimeout(3500);
    const card = await onScreen(page, ".route-cards > li");
    test.info().annotations.push({ type: "first walk card", description: JSON.stringify(card) });
    test.skip(card.rule < 0.37, `the card isn't in plain view here: ${JSON.stringify(card)}`);
    expect(named(await recorded(page, server), "walks_browsed")).toHaveLength(1);
  });
});

// ---- W-4: the delete funnel's scope, one source ------------------------------------------------------------------------------
const TURN = ITEMS ? { timeout: 20_000 } : {}; // one record each: the delete comes after the four tries for the history, about 7 s
/** Signed in, one finished walk in this browser, and the account's history can't be read (its pull fails). */
async function signedInUnsynced(page, id) {
  const me = fakeUser(id);
  const usage = await usageServer(page, { account: me });
  await page.route(PROFILE_URL, route => route.request().method() === "GET" ? route.abort() : route.fallback());
  await page.addInitScript(([key, session, owner]) => { if (sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", "1");
    localStorage.setItem(key, session); localStorage.setItem("rt2:analytics:told", "1");
    localStorage.setItem("routable-profile", JSON.stringify({ owner, completions: [{ id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop",
      area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z", miles: 1.2, minutes: 30, stops: 3, path: [] }] })); },
  [authKey, JSON.stringify(sessionFor(me)), me.id]);
  return usage;
}

test("R3-W4 signed in while the account's history can't load: the delete opens and completes as account, from one source", async ({ page }) => {
  const { server } = await signedInUnsynced(page, "acct-r3w4");
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  expect(named(await recorded(page, server), "history_delete_opened")).toEqual([{ scope: "account" }]);
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  // the delete erases its own history_delete_opened (review C1); what it records after carries the same scope
  await expect.poll(async () => (await recorded(page, server)).filter(event => /^history_delete(d|_failed)$/.test(event.name)).map(event => event.props.scope), TURN)
    .toEqual(["account"]);
});

// N5: the confirm promised "from this browser" while the account's history hadn't loaded, yet the delete reset the account's
// history on every device. Fixed 21 Dec 2026: signed in, it says "from your account" whether or not it has loaded.
test("N5 signed in, the account's history not loaded yet: the confirm's promise matches what the delete removes", async ({ page }) => {
  await signedInUnsynced(page, "acct-r3n5");
  const accountWrites = [];
  page.on("request", request => { if ((PROFILE_URL.test(request.url()) || /\/rest\/v1\/(walk_events|rpc\/reset_walk_history)/.test(request.url())) && request.method() !== "GET") accountWrites.push(`${request.method()} ${new URL(request.url()).pathname}`); });
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  const confirm = page.getByRole("group", { name: "Delete my walk history" });
  const promise = await confirm.textContent();
  await confirm.getByRole("button", { name: "Delete my walk history" }).click();
  const line = page.locator(".settings-page .plan-notice");
  await expect(line).toContainText("deleted", TURN);
  test.info().annotations.push({ type: "confirm", description: promise }, { type: "done line", description: await line.textContent() },
    { type: "account writes", description: accountWrites.join(", ") });
  expect(accountWrites.length > 0 ? promise.includes("from your account") : true).toBe(true);
});

// ---- W-7: a suggested walk's id is keyed by a secret that never leaves the browser -------------------------------------------
test("R3-W7 a Pick a place walk's id: keyed by this install's secret (not the stops' plain hash), the same at open and start, never sent, and new after the erase", async ({ page }) => {
  test.setTimeout(60_000);
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.addInitScript(() => { if (!localStorage.getItem("routable-profile")) localStorage.setItem("routable-profile", JSON.stringify({ completions: [{ id: "done-1",
    walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z", miles: 1.2, minutes: 30, stops: 3, path: [] }] })); });
  const bodies = [];
  page.on("request", request => { const body = request.postData(); if (body) bodies.push(body); });
  await page.goto("/");
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  await page.locator(".start-here").getByRole("button", { name: /^To / }).first().click();
  await startWalk(page);
  await page.getByRole("button", { name: /^I’m here$/ }).click();
  await started(page, server);
  const events = await recorded(page, server);
  const id = named(events, "walk_started")[0].walk_id;
  expect(named(events, "walk_opened")[0].walk_id).toBe(id);
  // the walk's stops as the session keeps them, hashed as lib/analytics.mjs does, with and without the stored secret
  const hashes = await page.evaluate(async () => {
    const session = JSON.parse(localStorage.getItem("routable.walkSession.v1.guest"));
    const stops = JSON.stringify(session.walk.stops.map(stop => String(stop?.placeId ?? stop?.id ?? "")));
    const secret = localStorage.getItem("rt2:analytics:secret");
    const letters = async text => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))).slice(0, 8)]
      .map(b => "abcdefghijklmnop"[b >> 4] + "abcdefghijklmnop"[b & 15]).join("");
    return { secret, keyed: `preview:${await letters(secret + stops)}`, plain: `preview:${await letters(stops)}`, first: session.walk.stops[0]?.name };
  });
  expect(hashes.secret).toMatch(/^[0-9a-f-]{36}$/);
  expect(id).toBe(hashes.keyed);
  expect(id).not.toBe(hashes.plain);                                                // a list of places can't give the start back
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => server.sent.some(event => event.name === "walk_started")).toBe(true);
  expect(bodies.filter(body => body.includes(hashes.secret))).toEqual([]);          // never in any request
  // Delete my walk history erases usage data: a new key, so a later walk can't be tied to this one
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.getByRole("button", { name: "End walk", exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await nav(page).getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  await expect(page.locator(".settings-page .plan-notice")).toContainText("deleted");
  expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:secret"))).not.toBe(hashes.secret);
});

// W-7 with the switch Off: what the browser keeps for usage data that isn't being sent
test("R3-W7b switched Off, a Pick a place walk opened and started: nothing is recorded or sent; which usage keys the browser keeps", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.addInitScript(() => localStorage.setItem("rt2:analytics", "off"));
  await page.goto("/");
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  await page.locator(".start-here").getByRole("button", { name: /^To / }).first().click();
  await startWalk(page);
  await expect(page.getByRole("button", { name: /^I’m here$/ })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  expect(server.sent).toEqual([]);
  const keys = await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("rt2:")).sort());
  test.info().annotations.push({ type: "rt2 keys kept with usage data Off", description: keys.join(", ") });
  expect(keys).not.toContain("rt2:analytics:q");
  expect(keys).not.toContain("rt2:install");
});

// N7 (new; older than this work, in the initial commit): the Log page's place fields are text boxes with aria-expanded, which
// a text box can't have (axe aria-allowed-attr, WCAG 4.1.2), and aria-controls naming a list that exists only with results.
test("N7 Log a past walk: its place fields pass axe (aria-expanded belongs to a combobox, not a text box)", async ({ page }) => {
  await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Me" }).click();
  await page.getByRole("button", { name: "Log a past walk" }).click();
  await expect(page.locator(".log-place-search input").first()).toBeVisible();
  const found = (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).include(".log-form-page").analyze())
    .violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`);
  test.info().annotations.push({ type: "axe", description: found.join("; ") });
  expect(found).toEqual([]);
});
