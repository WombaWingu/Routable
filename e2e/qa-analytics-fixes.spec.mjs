// QA, R11 fixes (docs/reviews/2026-12-20-qa-analytics-fixes.md): the fixes in 13dfba2..3719864 tested independently of the
// engineer's e2e/analytics-review.spec.mjs. On the server built with NEXT_PUBLIC_ANALYTICS=on and opened as ontheway.one on
// this machine (e2e/usage.mjs): mock Google, a fake Supabase answered on the page, nothing leaves the machine. Every result
// here is "mocked".
import AxeBuilder from "@axe-core/playwright";
import { asSharedWalk, authKey, fakeUser, sessionFor } from "./fake-supabase.mjs";
import { PAGE_NOW } from "./test.mjs";
import { above, alreadyTold, expect, seeWalks, SENTENCE, test, usagePage, usageServer } from "./usage.mjs";

test.use(usagePage);

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(PAGE_NOW);
const nav = page => page.getByRole("navigation", { name: "Primary navigation" });
const notice = page => page.getByRole("region", { name: "Usage data" });
const flushNow = page => page.evaluate(() => window.dispatchEvent(new Event("online")));
/** Every event recorded so far, sent or still waiting, in the order recorded. */
async function recorded(page, server) {
  const queued = await page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:q") ?? "[]").map(entry => entry.e));
  const sent = new Set(server.sent.map(event => event.event_id));
  return [...server.sent, ...queued.filter(event => !sent.has(event.event_id))];
}
const named = (events, name) => events.filter(event => event.name === name).map(event => event.props);
const startWalk = page => page.locator("#sheet .plan-bar").getByRole("button", { name: /^(Start walk|Walk it again)$/ }).click();
/** The walk_started events once `count` are in. */
async function started(page, server, count = 1) {
  await expect.poll(async () => named(await recorded(page, server), "walk_started").length).toBe(count);
  return named(await recorded(page, server), "walk_started");
}
const guest = page => page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
const planToday = (page, day = DAY) => page.addInitScript(today => { if (!localStorage.getItem("routable-profile"))
  localStorage.setItem("routable-profile", JSON.stringify({ plans: [{ walkId: "esplanade-sunset-loop", day: today, startMin: 900 }] })); }, day);
// Profile's area chips are checked too: their aria-controls is there only while #area-panel is (N2, fixed)
const axe = async page => (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
  .exclude(".leaflet-tile-pane").exclude(".map-tiles").analyze()).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`);
/** recommendation_acceptance_weekly's join: an open from a recommendation, then a start of the same walk_id later in the same app open. */
const accepted = events => events.filter(o => o.name === "walk_opened" && ["suggestion", "discover"].includes(o.props.source)
  && events.some(s => s.name === "walk_started" && s.session_id === o.session_id && s.props.walk_id === o.props.walk_id && s.seq > o.seq));

// ---- M2: each recommendation surface records what it showed, and its opens join their starts --------------------------------
test("M2-1 Right now: shown once on screen, a pick opens as discover, and its start has the same walk_id in the same app open", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".right-now-list > li").first()).toBeVisible();
  await above(page, ".right-now-list > li", 0.5);                                   // at rest it's a third or a hair less, as the day's walks have it
  const count = await page.locator(".right-now-list > li").count();
  await expect.poll(async () => named(await recorded(page, server), "suggestions_shown")).toEqual([{ surface: "right_now", count, via: "view" }]);
  await page.locator(".right-now-list li > button").first().click();
  await startWalk(page);
  await started(page, server);
  const events = await recorded(page, server);
  expect(named(events, "walk_opened")).toEqual([{ walk_id: expect.any(String), source: "discover" }]);
  expect(accepted(events)).toHaveLength(1);
});

for (const [surface, reach] of [
  ["pick_a_place", async page => {
    await page.getByRole("button", { name: "Pick a place" }).click();
    await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
    await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  }],
  ["near_me", async (page, context) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 42.3550, longitude: -71.0656 });
    await page.getByRole("button", { name: "Near me" }).click();
  }],
]) {
  test(`M2-2 ${surface}: a suggestion opened and started has one walk_id from open to start, so the view's numerator joins them`, async ({ page, context }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    await page.goto("/");
    await reach(page, context);
    const offered = page.locator(".start-here").getByRole("button", { name: /^To / });
    await expect(offered.first()).toBeVisible();
    const count = await offered.count();
    await offered.first().click();                                                  // a tap is seeing it, however quick
    await startWalk(page);
    await started(page, server);
    const events = await recorded(page, server);
    expect(named(events, "suggestions_shown").filter(props => props.surface === surface)).toEqual([{ surface, count, via: expect.stringMatching(/^(view|tap)$/) }]);
    const [opened] = named(events, "walk_opened");
    expect(opened).toEqual({ walk_id: expect.stringMatching(/^preview:[a-p]{16}$/), source: "suggestion" });
    expect(named(events, "walk_started")[0]).toEqual(expect.objectContaining({ walk_id: opened.walk_id, origin: "suggestion" }));
    expect(accepted(events)).toHaveLength(1);
  });
}

test("M2-3 Build from here, where no walk is near: count 1 as its walk opens, the same walk_id on the start, and nothing shown for an empty offer", async ({ page, context }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 42.4473, longitude: -71.2245 });        // Lexington: no ontheway walk within 20 minutes
  await page.goto("/");
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(page.locator(".build-here")).toBeVisible();
  await page.waitForTimeout(1500);                                                  // on screen for over a second, offering no walk
  expect(named(await recorded(page, server), "suggestions_shown")).toEqual([]);
  await page.locator(".build-here-intents").getByRole("button", { name: "Explore" }).click();
  await expect(page.locator("#walk-title")).toBeVisible({ timeout: 15_000 });
  await startWalk(page);
  await started(page, server);
  const events = await recorded(page, server);
  expect(named(events, "suggestions_shown")).toEqual([{ surface: "build_from_here", count: 1, via: "view" }]);
  const [opened] = named(events, "walk_opened");
  expect(opened).toEqual({ walk_id: expect.stringMatching(/^preview:[a-p]{16}$/), source: "suggestion" });
  expect(named(events, "walk_started")[0]).toEqual(expect.objectContaining({ walk_id: opened.walk_id, origin: "suggestion", source_kind: "custom" }));
  expect(accepted(events)).toHaveLength(1);
});

// a walk link paints the list for a frame or two before the walk replaces it (review M2): none of it was seen
for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 1280, height: 800 }]) {
  test(`M2-4 a walk link at ${viewport.width}×${viewport.height}, new browser and returning one: no walks_browsed, suggestions_shown or prompt_shown`, async ({ browser }) => {
    for (const returning of [false, true]) {
      const context = await browser.newContext({ ...usagePage, launchOptions: undefined, viewport, isMobile: viewport.width < 800, hasTouch: viewport.width < 800 });
      const page = await context.newPage();
      await page.clock.setFixedTime(PAGE_NOW);
      await page.route(/supabase\.(co|invalid)/, route => route.abort());
      await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
      const { server } = await usageServer(page);
      if (returning) { await alreadyTold(page); await planToday(page); }
      await page.goto("/?walk=freedom-trail-lite");
      await expect(page.locator("#walk-title")).toBeVisible();
      if (!returning) await expect(notice(page).getByText(SENTENCE)).toBeVisible();
      await page.waitForTimeout(2500);
      await flushNow(page);
      const names = (await recorded(page, server)).map(event => event.name);
      expect(names, returning ? "returning" : "new").toContain("walk_opened");
      expect(names.filter(name => ["walks_browsed", "suggestions_shown", "prompt_shown"].includes(name)), returning ? "returning" : "new").toEqual([]);
      // back on the list, it is seen once its walk cards are (review S-2, W-2): recorded then, once
      await page.getByRole("button", { name: "All walks" }).click();
      // snap off, as a held finger: at 390×844 the sheet's snap takes seeWalks's 120 px wheel steps back to its rest
      await page.evaluate(() => { document.documentElement.style.scrollSnapType = "none"; });
      await seeWalks(page);
      await expect.poll(async () => (await recorded(page, server)).filter(event => event.name === "walks_browsed").length, { timeout: 5000 }).toBe(1);
      await context.close();
    }
  });
}

test("M2-5 the list under Profile (inert) isn't seen: walks_browsed waits until Profile closes, then goes a second later", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.goto("/");
  await seeWalks(page);                                   // the walk cards above the tabs (review S-2), then at once:
  await nav(page).getByRole("button", { name: "Settings" }).click();                 // under a second after they came into view
  await page.waitForTimeout(2500);
  expect(named(await recorded(page, server), "walks_browsed")).toEqual([]);
  await nav(page).getByRole("button", { name: "Map" }).click();
  await expect(page.locator(".route-cards > li").first()).not.toBeInViewport();   // Map puts the sheet back at its rest
  await seeWalks(page);
  await expect.poll(async () => named(await recorded(page, server), "walks_browsed").length, { timeout: 5000 }).toBe(1);
});

test("M2-6 a tab in the background isn't looking: nothing shown is recorded while hidden, and it is a second after the tab is back", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.addInitScript(() => { window.__hidden = true; Object.defineProperty(Document.prototype, "visibilityState", { get: () => window.__hidden ? "hidden" : "visible", configurable: true }); });
  await page.goto("/");
  await expect(page.locator("#what-now-title")).toBeAttached();
  await seeWalks(page);                                   // the walk cards above the tabs while hidden (review S-2)
  await page.waitForTimeout(2500);
  const shown = async () => (await recorded(page, server)).map(event => event.name).filter(name => ["walks_browsed", "suggestions_shown"].includes(name));
  expect(await shown()).toEqual([]);
  await page.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event("visibilitychange")); });
  await expect.poll(shown, { timeout: 5000 }).toContain("walks_browsed");
});

// ---- origins and prompts: reload, Back, Forward, the editor ---------------------------------------------------------------
test("O1 a walk link, Modify, then Cancel: the walk is still the link's, so its start is link", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Modify" }).click();
  await page.locator("#sheet .plan-bar").getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await startWalk(page);
  expect((await started(page, server))[0]).toEqual(expect.objectContaining({ origin: "link", walk_id: "esplanade-sunset-loop" }));
  expect((await started(page, server))[0].prompt).toBeUndefined();
});

test("O2 a walk link, Modify, Save, then Back to the list and Forward: the made walk starts as made; the link was opened once", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Modify" }).click();
  await page.getByRole("button", { name: "Remove Public Garden" }).click();
  await page.locator("#sheet .plan-bar button").last().click();
  await expect(page).toHaveURL(/walk=custom/);
  await page.goBack();
  await expect(page.locator("#what-now-title")).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/walk=custom/);
  await expect(page.locator("#walk-title")).toBeVisible();
  await startWalk(page);
  expect((await started(page, server))[0]).toEqual(expect.objectContaining({ origin: "made", source_kind: "custom" }));
  const events = await recorded(page, server);
  expect(named(events, "share_link_opened")).toHaveLength(1);
});

test("O3 a walk you made, reloaded: no walk_opened for the reload (review C5), and the start is made", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.goto("/");
  await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  await page.getByRole("button", { name: "Modify" }).click();
  await page.getByRole("button", { name: "Remove Public Garden" }).click();
  await page.locator("#sheet .plan-bar button").last().click();
  await expect(page).toHaveURL(/walk=custom/);
  await page.waitForTimeout(300);
  const opensBefore = named(await recorded(page, server), "walk_opened");
  await page.reload();
  await expect(page.locator("#walk-title")).toBeVisible();
  await startWalk(page);
  expect((await started(page, server))[0]).toEqual(expect.objectContaining({ origin: "made" }));
  expect(named(await recorded(page, server), "walk_opened")).toEqual(opensBefore);
});

test("O4 a Right now pick reloaded: still discover, and no second walk_opened", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.goto("/");
  await page.locator(".right-now-list li > button").first().click();
  await expect(page).toHaveURL(/walk=/);
  await page.reload();
  await expect(page.locator("#walk-title")).toBeVisible();
  await startWalk(page);
  expect((await started(page, server))[0]).toEqual(expect.objectContaining({ origin: "discover" }));
  const events = await recorded(page, server);
  expect(named(events, "walk_opened").map(props => props.source)).toEqual(["discover"]);
  expect(named(events, "share_link_opened")).toEqual([]);
});

test("O5 Next up, then a reload of that walk: the start is today with prompt next_up, and the prompt was acted on once", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await planToday(page);
  await page.goto("/");
  await page.getByRole("region", { name: "Next up" }).getByRole("button").first().click();
  await expect(page).toHaveURL(/walk=esplanade-sunset-loop/);
  await page.reload();
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await startWalk(page);
  expect((await started(page, server))[0]).toEqual(expect.objectContaining({ origin: "today", prompt: "next_up" }));
  expect(named(await recorded(page, server), "prompt_acted")).toEqual([{ prompt: "next_up", where: "list" }]);
});

test("O6 a walk link, All walks, then Forward onto it: still link; share_link_opened once", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await page.getByRole("button", { name: "All walks" }).click();
  await expect(page.locator("#what-now-title")).toBeVisible();
  await page.goForward();
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await startWalk(page);
  expect((await started(page, server))[0]).toEqual(expect.objectContaining({ origin: "link" }));
  const events = await recorded(page, server);
  expect(named(events, "share_link_opened")).toHaveLength(1);
  test.info().annotations.push({ type: "walk_opened", description: JSON.stringify(named(events, "walk_opened")) });
});

// the Feed's Walk this keeps feed through the editor (the lead, 20 Dec), saved and then reloaded
const SHARE = "8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11";
const SHARED = { id: SHARE, title: "Harbor afternoon", area: "Downtown", minutes: 25,
  stops: [{ placeId: "ChIJszVjRqJw44kR4cN4jvmDeEg", name: "Long Wharf", point: [42.3601, -71.0505] },
    { placeId: "ChIJPw35rvp544kRmrF_tPSFoiI", name: "Christopher Columbus Park", point: [42.3615, -71.051] }] };
const friendShares = page => page.route(/\/rest\/v1\/rpc\/shared_walks/, route =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([asSharedWalk({ ...SHARED, owner: "friend-1", shared_on: "2026-12-19",
    source_key: "custom:friend", created_at: "2026-12-19T15:00:00Z", owner_profile: { display_name: "Sam", username: "sam", avatar_path: null } })]) }));
async function signedInWithFriends(page) {
  const me = fakeUser("acct-qa");
  const { server } = await usageServer(page, { account: me });
  await alreadyTold(page);
  await page.addInitScript(([key, session]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, session); }, [authKey, JSON.stringify(sessionFor(me))]);
  await friendShares(page);
  return server;
}

// shortcut: a reload isn't tested here: signed in, the fake Supabase never completes the account pull a reloaded custom
// walk's link waits for, so the walk never reopens; check a reload on a real account in the iPhone pass
test("O7 the Feed's Walk this, saved, then All walks and Forward onto it: the start is still feed", async ({ page }) => {
  test.setTimeout(60_000);
  const server = await signedInWithFriends(page);
  await page.goto("/");
  await nav(page).getByRole("button", { name: /^Feed/ }).click();
  await page.getByRole("button", { name: "Open Harbor afternoon" }).click();
  await page.getByRole("button", { name: "Walk this", exact: true }).click();
  await page.locator("#sheet .plan-bar button").last().click();
  await expect(page.locator("#walk-title")).toHaveText("Harbor afternoon");
  await page.getByRole("button", { name: "All walks" }).click();
  await expect(page.locator("#what-now-title")).toBeVisible();
  await page.goForward();
  await expect(page.locator("#walk-title")).toHaveText("Harbor afternoon");
  await startWalk(page);
  expect((await started(page, server))[0]).toEqual(expect.objectContaining({ origin: "feed" }));
});

test("O8 the Feed's Walk this, saved, then Modify on it and saved again: a walk you made from it is made", async ({ page }) => {
  test.setTimeout(60_000);
  const server = await signedInWithFriends(page);
  await page.goto("/");
  await nav(page).getByRole("button", { name: /^Feed/ }).click();
  await page.getByRole("button", { name: "Open Harbor afternoon" }).click();
  await page.getByRole("button", { name: "Walk this", exact: true }).click();
  await page.locator("#sheet .plan-bar button").last().click();
  await expect(page.locator("#walk-title")).toHaveText("Harbor afternoon");
  await page.getByRole("button", { name: "Modify" }).click();
  await page.getByRole("button", { name: "Move Christopher Columbus Park up" }).click();   // a change, both stops kept
  await page.locator("#sheet .plan-bar button").last().click();
  await expect(page.locator("#walk-title")).toHaveText(/your version/);
  await startWalk(page);
  expect((await started(page, server))[0]).toEqual(expect.objectContaining({ origin: "made" }));
});

// N4, decided: "Edits discarded" brings back the same friend's walk, so it keeps the Feed's cue (the lead, 20 Dec)
test("O9 the Feed's Walk this, edited, Cancel, then the 'Edits discarded' toast's action and Save: what it starts as", async ({ page }) => {
  test.setTimeout(60_000);
  const server = await signedInWithFriends(page);
  await page.goto("/");
  await nav(page).getByRole("button", { name: /^Feed/ }).click();
  await page.getByRole("button", { name: "Open Harbor afternoon" }).click();
  await page.getByRole("button", { name: "Walk this", exact: true }).click();
  await page.getByRole("button", { name: "Move Christopher Columbus Park up" }).click();   // an edit, so Cancel offers it back
  await page.locator("#sheet .plan-bar").getByRole("button", { name: "Cancel" }).click();
  const toast = page.locator(".arrival-toast, [class*=toast]").filter({ hasText: "Edits discarded" });
  await expect(toast).toBeVisible();
  await toast.getByRole("button").first().click();
  await page.locator("#sheet .plan-bar button").last().click();
  await expect(page.locator("#walk-title")).toBeVisible();
  await startWalk(page);
  const [start] = await started(page, server);
  test.info().annotations.push({ type: "origin after the discarded edit came back", description: start.origin });
  expect(start.origin).toBe("feed");   // the discarded draft keeps its origin (N4); any other way into the editor is made
});

// ---- decision 4: a link guest who walked skips Welcome next time, whatever usage data did --------------------------------------
test("G1 analytics on, a new browser by a walk link, Start walk before the line's second: next visit goes straight to the walks", async ({ page }) => {
  const sb = await usageServer(page);
  const signups = [];
  page.on("request", request => { if (/\/auth\/v1\/signup/.test(request.url())) signups.push(request.url()); });
  await page.goto("/?walk=esplanade-sunset-loop");
  await startWalk(page);                                                           // under a second: the line wasn't seen (AC-9)
  await expect(page.getByRole("button", { name: /^I’m here$/ })).toBeVisible();
  await page.goto("/");
  await expect(page.locator("#what-now-title, #walk-title").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "See the walks" })).toHaveCount(0);
  expect(signups).toEqual([]);                                                     // nothing told, nothing sent: no guest made for usage data
  expect(sb.server.sent).toEqual([]);
});

// ---- the criteria left partial last time -------------------------------------------------------------------------------
test("AC-10 map half: Close on a walk link's page brings the sheet's edge down by the line's height, and every stop stays on the map above it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await usageServer(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(notice(page).getByText(SENTENCE)).toBeVisible();
  await page.waitForTimeout(1200);                                                  // the sheet has come to rest
  const state = () => page.evaluate(() => {
    const sheet = document.querySelector("#sheet").getBoundingClientRect().top;
    const pins = [...document.querySelectorAll(".map button.pin")].map(pin => { const box = pin.getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; });
    return { sheet, pins, line: document.querySelector(".usage-notice")?.getBoundingClientRect().height ?? 0 };
  });
  const before = await state();
  expect(before.pins.length).toBeGreaterThan(1);
  await notice(page).getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".usage-notice")).toHaveCount(0);
  await page.waitForTimeout(800);
  const after = await state();
  test.info().annotations.push({ type: "sheet", description: JSON.stringify({ before: before.sheet, after: after.sheet, line: before.line }) });
  expect(Math.abs(after.sheet - before.sheet - before.line)).toBeLessThanOrEqual(2);
  for (const { pins, sheet } of [before, after]) for (const pin of pins) {
    expect(pin.y).toBeGreaterThan(0);
    expect(pin.y).toBeLessThan(sheet);
    expect(pin.x).toBeGreaterThan(0);
    expect(pin.x).toBeLessThan(390);
  }
  test.info().annotations.push({ type: "pins", description: JSON.stringify({ before: before.pins, after: after.pins }) });
});

test("AC-22 Off while the browser is offline: the waiting sentence; after a reload still Off with it; when the server answers, one analytics_off and it leaves", async ({ page, context }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await guest(page);
  await page.goto("/");
  await expect.poll(() => server.sent.length).toBeGreaterThan(0);
  const sentBefore = server.sent.length;
  await nav(page).getByRole("button", { name: "Settings" }).click();
  const row = page.locator("details.usage");
  await row.locator("> summary").click();
  // offline in the browser (navigator.onLine false) and at the fake server: Playwright's setOffline alone still lets
  // page.route answer log_events, so the note would land (a harness artifact)
  server.offline = true;
  await context.setOffline(true);
  await row.getByRole("group", { name: "Usage data" }).getByRole("button", { name: "Off", exact: true }).click();
  await expect(row.locator("> summary .usage-value")).toHaveText("Off");
  const waiting = row.locator(".usage-state");
  await expect(waiting).toContainText("One last note, with the date you turned it off, is still waiting.", { timeout: 4000 });
  const sentence = await waiting.textContent();
  test.info().annotations.push({ type: "waiting sentence", description: sentence });
  await context.setOffline(false);                                                  // the server still can't be reached after the reload
  await page.reload();
  await nav(page).getByRole("button", { name: "Settings" }).click();
  await expect(row.locator("> summary .usage-value")).toHaveText("Off");
  await row.locator("> summary").click();
  await expect(waiting).toHaveText(sentence);
  expect(await axe(page)).toEqual([]);                                              // AC-39 for the waiting state
  server.offline = false;
  await flushNow(page);
  await expect.poll(() => server.sent.filter(event => event.name === "analytics_off").length).toBe(1);
  await expect(waiting).not.toHaveText(sentence);
  await page.waitForTimeout(500);
  expect(server.sent.slice(sentBefore).map(event => event.name)).toEqual(["analytics_off"]);
});

for (const scheme of ["light", "dark"]) {
  test(`AC-39 ${scheme}: axe finds nothing on the European row, a refused tester code, and the delete line while the erase hangs`, async ({ browser }) => {
    test.setTimeout(60_000);
    // Europe/Paris: the row reads Not sent with its own sentence
    const paris = await browser.newContext({ ...usagePage, launchOptions: undefined, timezoneId: "Europe/Paris", colorScheme: scheme, viewport: { width: 390, height: 844 } });
    const page = await paris.newPage();
    await page.clock.setFixedTime(PAGE_NOW);
    await page.route(/supabase\.(co|invalid)/, route => route.abort());
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
    await usageServer(page);
    await guest(page);
    await page.goto("/");
    await nav(page).getByRole("button", { name: "Settings" }).click();
    const row = page.locator("details.usage");
    await expect(row.locator("> summary .usage-value")).toHaveText("Not sent");
    await row.locator("> summary").click();
    expect(await axe(page), "European row").toEqual([]);
    await paris.close();

    // Boston: a refused code, then a delete whose erase never answers (the two-sentence line, AC-44)
    const boston = await browser.newContext({ ...usagePage, launchOptions: undefined, colorScheme: scheme, viewport: { width: 390, height: 844 } });
    const second = await boston.newPage();
    await second.clock.setFixedTime(PAGE_NOW);
    await second.route(/supabase\.(co|invalid)/, route => route.abort());
    await second.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
    const { server } = await usageServer(second);
    await alreadyTold(second);
    await second.addInitScript(() => { if (!sessionStorage.getItem("qa")) { sessionStorage.setItem("qa", "1"); localStorage.setItem("routable-guest-mode", "1");
      localStorage.setItem("routable-profile", JSON.stringify({ completions: [{ id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop",
        area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z", miles: 1.2, minutes: 30, stops: 3, path: [] }] })); } });
    await second.goto("/");
    await expect.poll(() => server.sent.length).toBeGreaterThan(0);
    await nav(second).getByRole("button", { name: "Settings" }).click();
    const usage = second.locator("details.usage");
    await usage.locator("> summary").click();
    await usage.locator(".usage-code > summary").click();
    await usage.getByLabel("Your code").fill("pilot01");
    await usage.getByLabel("Your code").press("Enter");
    await expect(usage.getByLabel("Your code")).toHaveAttribute("aria-invalid", "true");
    expect(await axe(second), "refused code").toEqual([]);
    let release;
    server.eraseHang = new Promise(resolve => { release = resolve; });
    await second.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
    await second.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
    const line = second.locator(".settings-page .plan-notice");
    await expect(line).toContainText("Your walk history is deleted from this browser.");
    expect(await axe(second), "delete line, erase hanging").toEqual([]);
    for (const button of await line.getByRole("button").all()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
    release();
    await boston.close();
  });
}

// ---- regressions ------------------------------------------------------------------------------------------------------
test("W1 Welcome's Sign in puts focus in the email field; a field focused before the next frame (a password manager) keeps it", async ({ page }) => {
  await usageServer(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByLabel("Email")).toBeFocused();
  await page.keyboard.type("a@example.test");
  await expect(page.getByLabel("Email")).toHaveValue("a@example.test");
  // back, then Sign in again with the password field taken before the frame Welcome moves focus in
  await page.reload();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  const kept = await page.evaluate(async () => {
    [...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Sign in").click();
    await Promise.resolve(); await Promise.resolve();                               // React commits the form in a microtask, before Welcome's frame
    const password = document.querySelector("form input[type=password]");
    password?.focus();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return { found: Boolean(password), focused: Boolean(password) && document.activeElement === password };
  });
  expect(kept).toEqual({ found: true, focused: true });
});

for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 1280, height: 800 }]) {
  test(`SH1 ${viewport.width}×${viewport.height}: first load rests at peek with and without the line, snapping is back on, and a finger drag snaps`, async ({ browser }) => {
    const rest = [];
    for (const told of [true, false]) {
      const touch = viewport.width < 800;
      const context = await browser.newContext({ ...usagePage, launchOptions: undefined, viewport, isMobile: touch, hasTouch: touch });
      const page = await context.newPage();
      await page.clock.setFixedTime(PAGE_NOW);
      await page.route(/supabase\.(co|invalid)/, route => route.abort());
      await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
      await usageServer(page);
      await guest(page);
      if (told) await alreadyTold(page);
      await page.goto("/");
      if (!told) await expect(notice(page).getByText(SENTENCE)).toBeInViewport();
      await page.waitForTimeout(1000);
      const at = await page.evaluate(() => ({ y: scrollY, peek: document.querySelector(".sheet-peek-mark")?.offsetParent ? document.querySelector(".sheet-peek-mark").offsetTop : 0,
        snap: document.documentElement.style.scrollSnapType }));
      rest.push({ told, ...at });
      expect(Math.abs(at.y - at.peek), JSON.stringify(at)).toBeLessThanOrEqual(2);
      expect(at.snap).toBe("");
      if (touch) {                                                                  // a short finger drag up from peek comes back to a resting place
        const cdp = await context.newCDPSession(page);
        await cdp.send("Input.synthesizeScrollGesture", { x: viewport.width / 2, y: viewport.height - 120, yDistance: -40, speed: 400, gestureSourceType: "touch" });
        await page.waitForTimeout(1200);
        const after = await page.evaluate(() => ({ y: scrollY, peek: document.querySelector(".sheet-peek-mark").offsetTop,
          full: document.querySelector("#sheet").offsetTop - 64, top: 0 }));
        rest.push({ told, drag: after });
        expect([after.peek, after.full, after.top].some(stop => Math.abs(after.y - stop) <= 2), JSON.stringify(after)).toBe(true);
      }
      await context.close();
    }
    test.info().annotations.push({ type: "rest", description: JSON.stringify(rest) });
  });
}

// ---- new: not in this range, found by AC-39's axe run ---------------------------------------------------------------------
test("N2 Me's neighborhoods, and the page each opens, pass axe", async ({ page }) => {
  await usageServer(page);
  await alreadyTold(page);
  await page.addInitScript(() => { localStorage.setItem("routable-guest-mode", "1"); if (!localStorage.getItem("routable-profile")) localStorage.setItem("routable-profile",
    JSON.stringify({ completions: [{ id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z",
      miles: 1.2, minutes: 30, stops: 3, path: [] }] })); });
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Me" }).click();
  const check = async scope => (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).include(scope).analyze()).violations.map(v => v.id);
  const hood = page.locator(".me-page").getByRole("button", { name: /Back Bay/ }).last(); // the row under the map
  await expect(hood).toBeVisible();
  expect(await check(".me-page")).toEqual([]);
  await hood.click();
  await expect(page.locator(".neighborhood-page")).toBeVisible();
  await page.waitForTimeout(600); // read once it has settled, not mid-fade
  expect(await check(".neighborhood-page")).toEqual([]);
});
