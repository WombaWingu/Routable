// The critical review's and QA's analytics findings, fixed (docs/reviews/2026-12-20-analytics-wiring-review.md M1, M2, S1,
// S2, S3, C7; docs/reviews/2026-12-20-qa-analytics.md D1 to D5) and the user's decisions of 20 Dec (decision 28). On the
// server built with usage data on, opened as ontheway.one on this machine (e2e/usage.mjs): mock Google, a fake Supabase
// answered on the page, nothing leaves the machine.
import { asSharedWalk, authKey, fakeUser, openAsAccount, sessionFor, PROFILE_URL } from "./fake-supabase.mjs";
import { ITEMS, PAGE_NOW } from "./test.mjs";
import { RULES } from "../lib/analytics-allowlist.mjs";
import { alreadyTold, expect, seeWalks, SENTENCE, test, usagePage, usageServer } from "./usage.mjs";

test.use(usagePage);

/** Every event recorded so far, sent or still waiting, in the order recorded within each app open. */
async function recorded(page, server) {
  const queued = await page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:q") ?? "[]").map(entry => entry.e));
  const seen = new Set(server.sent.map(event => event.event_id));
  return [...server.sent, ...queued.filter(event => !seen.has(event.event_id))];
}
const named = (events, name) => events.filter(event => event.name === name).map(event => event.props);
const nav = page => page.getByRole("navigation", { name: "Primary navigation" });
const walked = { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z",
  miles: 1.2, minutes: 30, stops: 3, path: [] };
/** A browser with one finished walk, the account's when `me` is given, past the first-launch line. */
const withHistory = (page, me = null) => page.addInitScript(([key, session, profile]) => {
  if (sessionStorage.getItem("e2e-seeded")) return;
  sessionStorage.setItem("e2e-seeded", "1");
  if (session) localStorage.setItem(key, session);
  localStorage.setItem("routable-profile", profile);
  localStorage.setItem("rt2:analytics:told", "1");
}, [authKey, me ? JSON.stringify(sessionFor(me)) : null, JSON.stringify({ completions: [walked], ...(me ? { owner: me.id } : {}) })]);
/** forget_my_analytics as PostgREST answers it while the database has no such function (before m2 is applied). */
const noEraseFunction = (page, asked) => page.route(/\/rest\/v1\/rpc\/forget_my_analytics$/, route => {
  asked.push(route.request().postDataJSON());
  return route.fulfill({ status: 404, contentType: "application/json",
    body: JSON.stringify({ code: "PGRST202", details: null, hint: null, message: "Could not find the function public.forget_my_analytics(p_install) in the schema cache" }) });
});

// ---- S2, decision 1: a missing erase function is nothing to erase ------------------------------------------------------------
test("S2: signed in, the erase function doesn't exist yet: the walks go, no usage-data failure, and it isn't asked again", async ({ page }) => {
  const me = fakeUser("acct-1"), asked = [];
  const { names } = await usageServer(page, { account: me });
  await noEraseFunction(page, asked);
  await withHistory(page, me);
  await page.goto("/");
  await expect.poll(names).toContain("app_opened");
  await nav(page).getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  const confirm = page.getByRole("group", { name: "Delete my walk history" });
  await expect(confirm).toContainText("It also deletes the usage data sent about you so far.");   // this build sends usage data
  await confirm.getByRole("button", { name: "Delete my walk history" }).click();
  const line = page.locator(".settings-page .plan-notice");
  await expect(line).toHaveText("Your walk history is deleted from your account and this browser.");
  for (let i = 0; i < 3; i++) await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.reload();
  await expect(nav(page).getByRole("button", { name: "Settings" })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(500);
  expect(asked).toHaveLength(1);
  expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:forget"))).toBeNull();
});

// ---- M1 / D1 and F13: every start surface sets origin, and prompt when the start follows a cue the app gave ------------------
/** The walk_started props recorded once `count` starts are in. */
async function starts(page, server, count = 1) {
  await expect.poll(async () => named(await recorded(page, server), "walk_started").length).toBe(count);
  return named(await recorded(page, server), "walk_started").map(({ origin, prompt }) => ({ origin, ...(prompt !== undefined && { prompt }) }));
}
const startWalk = page => page.locator("#sheet .plan-bar").getByRole("button", { name: /^(Start walk|Walk it again)$/ }).click();
async function finishWalk(page) {
  await startWalk(page);
  for (;;) {
    const finish = page.getByRole("button", { name: "Finish the walk" });
    const here = page.getByRole("button", { name: /^I’m here$/ });
    await expect(finish.or(here)).toBeVisible();
    if (await finish.isVisible()) { await finish.click(); break; }
    await here.click();
    if (await finish.isVisible()) { await finish.click(); break; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
  await expect(page.locator(".finish-saved")).toBeVisible();
}
async function planToday(page) {
  await page.getByRole("button", { name: "Pick a day", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.locator(".day-chips").first().getByRole("button").nth(0).click();
  await sheet.getByRole("button", { name: "3 pm" }).click();
  await sheet.getByRole("button", { name: "Save the day" }).click();
  await page.getByRole("button", { name: "All walks" }).click();
}
const SHARE = "8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11";
const SHARED = { id: SHARE, title: "Harbor afternoon", area: "Downtown", minutes: 25,
  stops: [{ placeId: "ChIJszVjRqJw44kR4cN4jvmDeEg", name: "Long Wharf", point: [42.3601, -71.0505] },
    { placeId: "ChIJPw35rvp544kRmrF_tPSFoiI", name: "Christopher Columbus Park", point: [42.3615, -71.051] }] };

/** A friend's shared walk in the Feed (the fake answers with nothing otherwise). */
const friendShares = page => page.route(/\/rest\/v1\/rpc\/shared_walks/, route =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([asSharedWalk({ ...SHARED, owner: "friend-1", shared_on: "2026-12-19",
    source_key: "custom:friend", created_at: "2026-12-19T15:00:00Z", owner_profile: { display_name: "Sam", username: "sam", avatar_path: null } })]) }));

/** Each start surface (analytics spec §7.1, F13): how it's reached from a fresh page, and the origin and prompt its start carries. */
const SURFACES = {
  "a card on the list": { expected: [{ origin: "catalogue" }], go: async page => {
    await page.goto("/");
    await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  } },
  "a Right now pick": { expected: [{ origin: "discover" }], go: async page => {
    await page.goto("/");
    await page.locator(".right-now-list li > button:first-child").first().click();
  } },
  "Pick a place's suggestion": { expected: [{ origin: "suggestion" }], go: async page => {
    await page.goto("/");
    await page.getByRole("button", { name: "Pick a place" }).click();
    await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
    await page.getByRole("button", { name: /^Boston Common On 2 walks/ }).click();
    await page.getByRole("button", { name: /^To / }).first().click();
  } },
  "Near me's suggestion": { expected: [{ origin: "suggestion" }], go: async (page, context) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 42.3550, longitude: -71.0656 });   // Boston Common
    await page.goto("/");
    await page.getByRole("button", { name: "Near me" }).click();
    await page.getByRole("button", { name: /^To / }).first().click();
  } },
  "Next up": { expected: [{ origin: "today", prompt: "next_up" }], go: async page => {
    await page.goto("/?walk=esplanade-sunset-loop");
    await planToday(page);
    await page.getByRole("region", { name: "Next up" }).getByRole("button").first().click();
  } },
  "the finish's From here": { expected: [{ origin: "link" }, { origin: "from_here", prompt: "finish_suggestion" }], go: async page => {
    await page.goto("/?walk=esplanade-sunset-loop");
    await finishWalk(page);
    await page.locator(".from-here-walks button").first().click();
  } },
  "a walk in Me": { expected: [{ origin: "saved" }], go: async page => {
    await page.addInitScript(profile => { if (!localStorage.getItem("routable-profile")) localStorage.setItem("routable-profile", profile); },
      JSON.stringify({ completions: [walked] }));
    await page.goto("/");
    await nav(page).getByRole("button", { name: "Me" }).click();
    await page.locator(".profile-page .feed-list").getByRole("button", { name: "Esplanade Sunset Loop" }).first().click();
  } },
  "a walk link": { expected: [{ origin: "link" }], go: page => page.goto("/?walk=esplanade-sunset-loop") },
  "a friend's share link": { expected: [{ origin: "link" }], go: page => page.goto(`/?share=${SHARE}`) },
  "a pick in the Feed": { expected: [{ origin: "feed" }], go: async page => {
    await page.goto("/");
    await nav(page).getByRole("button", { name: /^Feed/ }).click();
    await page.locator(".routable-picks button").first().click();
  } },
  "the editor (decision 3)": { expected: [{ origin: "made" }], go: async page => {
    await page.goto("/?walk=esplanade-sunset-loop");
    await page.getByRole("button", { name: "Modify" }).click();
    await page.getByRole("button", { name: "Remove Public Garden" }).click();
    await page.locator("#sheet .plan-bar button").last().click();
    await expect(page.getByText(/Walk saved|Saved in this browser only/).first()).toBeVisible();
  } },
  // a friend's walk in the Feed, made yours with Walk this: its cue is the friend's post (the lead, 20 Dec; H4, the gate's social row)
  "the Feed's Walk this, saved": { expected: [{ origin: "feed" }], account: true, go: async page => {
    await friendShares(page);
    await page.goto("/");
    await nav(page).getByRole("button", { name: /^Feed/ }).click();
    await page.getByRole("button", { name: "Open Harbor afternoon" }).click();
  await page.getByRole("button", { name: "Walk this", exact: true }).click();
    await page.locator("#sheet .plan-bar button").last().click();
    await expect(page.locator("#walk-title")).toHaveText("Harbor afternoon");
  } },
  // the Feed's cue goes with that edit only: any other way into the editor is a walk you made
  "the Feed's Walk this cancelled, then Modify on a list walk": { expected: [{ origin: "made" }], account: true, go: async page => {
    await friendShares(page);
    await page.goto("/");
    await nav(page).getByRole("button", { name: /^Feed/ }).click();
    await page.getByRole("button", { name: "Open Harbor afternoon" }).click();
  await page.getByRole("button", { name: "Walk this", exact: true }).click();
    await page.locator("#sheet .plan-bar").getByRole("button", { name: "Cancel" }).click();
    await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
    await page.getByRole("button", { name: "Modify" }).click();
    await page.getByRole("button", { name: "Remove Public Garden" }).click();
    await page.locator("#sheet .plan-bar button").last().click();
    await expect(page.locator("#walk-title")).toHaveText(/Esplanade Sunset Loop, your version/);
  } },
  // you chose both stops and turned the three third stops down: a walk you made, not a recommendation taken (review M-1)
  "Start with 2 stops (decision 3)": { expected: [{ origin: "made" }], go: async page => {
    await page.goto("/");
    await page.getByRole("button", { name: "Pick a place" }).click();
    await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
    await page.getByRole("button", { name: /^Boston Common On 2 walks/ }).click();
    await page.getByRole("button", { name: "Add a place you already know" }).click();
    await page.getByRole("searchbox", { name: /^Where are you going after Boston Common/ }).fill("Public Garden");
    await page.getByRole("button", { name: /^Public Garden On \d+ walks?/ }).first().click();
    await expect(page.locator(".thirds > li").first()).toBeVisible();
    await page.getByRole("button", { name: "Start with 2 stops" }).click();
  }, after: events => expect(named(events, "walk_opened").filter(props => props.source === "suggestion")).toEqual([]) },
  "Next up, then another walk from the list (the prompt clears)": { expected: [{ origin: "catalogue" }], go: async page => {
    await page.goto("/?walk=esplanade-sunset-loop");
    await planToday(page);
    await page.getByRole("region", { name: "Next up" }).getByRole("button").first().click();
    await page.getByRole("button", { name: "All walks" }).click();
    await page.locator(".route-card").filter({ hasNotText: "Esplanade Sunset Loop" }).first().click();
  } },
};
for (const [surface, { expected, go, account = false, after }] of Object.entries(SURFACES)) {
  test(`F13: a start from ${surface} carries ${JSON.stringify(expected.at(-1))}`, async ({ page, context }) => {
    test.setTimeout(60_000);
    const me = account ? fakeUser("acct-f13") : null;   // the Feed's friends need an account
    const { server } = await usageServer(page, { account: me, rpcs: { walk_share_by_link: ({ share_id }) => share_id === SHARE ? [SHARED] : [] } });
    await alreadyTold(page);
    if (me) await page.addInitScript(([key, session]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, session); }, [authKey, JSON.stringify(sessionFor(me))]);
    else await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
    await go(page, context);
    await startWalk(page);
    expect(await starts(page, server, expected.length)).toEqual(expected);
    const events = await recorded(page, server);
    // the walk's walk_opened says where it was opened from too, from the listed sources (review V-2); a walk just made in the
    // editor isn't opened, it's the walk the editor showed
    const opened = named(events, "walk_opened").map(props => props.source);
    expect(opened.every(source => RULES.walk_opened.source.includes(source)), String(opened)).toBe(true);
    if (!/editor|Walk this/.test(surface)) expect(opened.at(-1)).toBe(expected.at(-1).origin);
    await after?.(events);
  });
}

// ---- S3 and D4: the origin a walk was opened with survives a reload and Forward, and is never another walk's -------------------
test("D4: a walk opened from the list and reloaded starts as catalogue, with no second walk_opened or link open", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
  await page.goto("/");
  await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await page.reload();
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await startWalk(page);
  expect(await starts(page, server)).toEqual([{ origin: "catalogue" }]);
  const events = await recorded(page, server);
  expect(named(events, "walk_opened")).toEqual([{ walk_id: "esplanade-sunset-loop", source: "catalogue" }]);
  expect(named(events, "share_link_opened")).toEqual([]);
});

test("S3: a walk made in the editor, reloaded, still starts as made", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Modify" }).click();
  await page.getByRole("button", { name: "Remove Public Garden" }).click();
  await page.locator("#sheet .plan-bar button").last().click();
  await expect(page.getByText(/Walk saved|Saved in this browser only/).first()).toBeVisible();
  await expect(page).toHaveURL(/walk=custom/);
  await page.reload();
  await expect(page.locator("#walk-title")).toBeVisible();
  await startWalk(page);
  expect(await starts(page, server)).toEqual([{ origin: "made" }]);
});

test("S3: Back to the list and Forward onto a Right now pick starts it as discover, not catalogue", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
  await page.goto("/");
  await page.locator(".right-now-list li > button:first-child").first().click();
  await expect(page).toHaveURL(/walk=/);
  await page.goBack();
  await expect(page.locator("#what-now-title")).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/walk=/);
  await startWalk(page);
  expect(await starts(page, server)).toEqual([{ origin: "discover" }]);
});

// ---- M2: what a surface shows is recorded once it's really on screen, for every surface whose opens count as recommended ------
test("M2: a walk link paints the list for a moment: neither walks_browsed nor suggestions_shown (nor Next up's prompt) is recorded", async ({ browser }) => {
  const context = await browser.newContext({ ...usagePage });   // a new browser, as a link's visitor has
  const page = await context.newPage();
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  await page.clock.setFixedTime(PAGE_NOW);
  await page.route(/supabase\.(co|invalid)/, route => route.abort());
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.addInitScript(day => localStorage.setItem("routable-profile", JSON.stringify({ plans: [{ walkId: "esplanade-sunset-loop", day, startMin: 900 }] })),
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(PAGE_NOW));
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await page.waitForTimeout(2500);
  const names = (await recorded(page, server)).map(event => event.name);
  expect(names).toContain("walk_opened");
  expect(names.filter(name => ["walks_browsed", "suggestions_shown", "prompt_shown"].includes(name))).toEqual([]);
  await context.close();
});

test("M2: Next up is recorded a second after it's on screen; Right now and the walk cards, under the tabs at first, once they're scrolled into view", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.addInitScript(day => { localStorage.setItem("routable-guest-mode", "1");
    localStorage.setItem("routable-profile", JSON.stringify({ plans: [{ walkId: "esplanade-sunset-loop", day, startMin: 900 }] })); },
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(PAGE_NOW));
  await page.goto("/");                                                  // 390×664: Next up pushes Right now under the tabs
  const shown = async () => (await recorded(page, server)).map(event => event.name).filter(name => !["app_opened", "api_usage"].includes(name)).sort();
  await expect.poll(shown).toEqual(["prompt_shown"]);
  await page.waitForTimeout(1500);
  expect(await shown()).toEqual(["prompt_shown"]);                        // the walk cards are further down still (S-2)
  // the first pick just above the tabs, the walk cards still under them: wheel steps end wherever the snap leaves them, some
  // with a third of the first walk card showing, which is browsing
  await above(page, ".right-now-list > li", 1);
  await expect.poll(shown).toEqual(["prompt_shown", "suggestions_shown"]);
  await seeWalks(page);
  await expect.poll(shown).toEqual(["prompt_shown", "suggestions_shown", "walks_browsed"]);
  const events = await recorded(page, server);
  expect(named(events, "suggestions_shown")).toEqual([{ surface: "right_now", count: await page.locator(".right-now-list > li").count(), via: "view" }]);
  expect(named(events, "prompt_shown")).toEqual([{ prompt: "next_up", where: "list" }]);
  expect(named(events, "walks_browsed")).toHaveLength(1);
});

for (const [surface, reach] of [
  ["pick_a_place", async page => {
    await page.getByRole("button", { name: "Pick a place" }).click();
    await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
    await page.getByRole("button", { name: /^Boston Common On 2 walks/ }).click();
  }],
  ["near_me", async (page, context) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 42.3550, longitude: -71.0656 });
    await page.getByRole("button", { name: "Near me" }).click();
  }],
]) {
  test(`M2: ${surface}'s suggestions are suggestions_shown, and one opened and started is a recommendation taken`, async ({ page, context }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
    await page.goto("/");
    await reach(page, context);
    const offered = page.locator(".start-here").getByRole("button", { name: /^To / });
    await expect(offered.first()).toBeVisible();
    await expect.poll(async () => named(await recorded(page, server), "suggestions_shown").filter(props => props.surface === surface))
      .toEqual([{ surface, count: await offered.count(), via: "view" }]);
    await offered.first().click();
    await startWalk(page);
    expect(await starts(page, server)).toEqual([{ origin: "suggestion" }]);
    expect(named(await recorded(page, server), "walk_opened")).toEqual([{ walk_id: expect.stringMatching(/^preview:[a-p]{16}$/), source: "suggestion" }]);
  });
}

test("M2: picking another place while the first one's walks show records the new place's suggestions too", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
  await page.goto("/");
  const pick = async (query, name) => {
    await page.getByRole("button", { name: "Pick a place" }).click();
    await page.getByRole("searchbox", { name: "Where are you now?" }).fill(query);
    await page.getByRole("button", { name }).first().click();
    await expect(page.locator("#start-here-title")).toContainText(query);
  };
  await pick("Boston Common", /^Boston Common On 2 walks/);
  await expect.poll(async () => named(await recorded(page, server), "suggestions_shown").filter(props => props.surface === "pick_a_place").length).toBe(1);
  await expect(page.getByRole("button", { name: "Pick a place" })).toBeVisible();
  await pick("Public Garden", /^Public Garden On \d+ walks?/);
  await expect.poll(async () => named(await recorded(page, server), "suggestions_shown").filter(props => props.surface === "pick_a_place").length).toBe(2);
});

// ---- S1 / D5: a return after 30 minutes hidden is a new app open -----------------------------------------------------------
test("S1: back after 31 minutes hidden: a new app open with its own app_opened, and the list, Right now and Next up on screen again", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });             // all three wholly on screen at rest (on a phone the walk cards are below)
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.addInitScript(day => { localStorage.setItem("routable-guest-mode", "1");
    localStorage.setItem("routable-profile", JSON.stringify({ plans: [{ walkId: "esplanade-sunset-loop", day, startMin: 900 }] }));
    window.__hidden = false;
    Object.defineProperty(Document.prototype, "visibilityState", { get: () => window.__hidden ? "hidden" : "visible", configurable: true }); },
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(PAGE_NOW));
  const SHOWN = ["prompt_shown", "suggestions_shown", "walks_browsed"];
  const opens = async () => { const by = new Map();
    for (const event of await recorded(page, server)) by.set(event.session_id, [...(by.get(event.session_id) ?? []), event]);
    return [...by.values()].map(events => events.sort((a, b) => a.seq - b.seq).map(event => event.name).filter(name => name !== "api_usage")); };
  await page.goto("/");
  await expect.poll(async () => (await opens())[0]?.slice(1).sort()).toEqual(SHOWN);
  await page.evaluate(() => { window.__hidden = true; document.dispatchEvent(new Event("visibilitychange")); });
  await page.clock.setFixedTime(PAGE_NOW.getTime() + 31 * 60_000);
  await page.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event("visibilitychange")); });
  await expect.poll(async () => (await opens()).length).toBe(2);
  await expect.poll(async () => { const second = (await opens())[1]; return [second[0], second.slice(1).sort()]; }).toEqual(["app_opened", SHOWN]);
  const reopened = (await recorded(page, server)).filter(event => event.name === "app_opened").map(event => event.props);
  expect(reopened).toEqual([{ entry: "direct", first_on_device: true }, { entry: "direct", first_on_device: false }]);
});

// ---- D2 / C10: the planner opens at its own resting place after Welcome, never at Welcome's scroll -------------------------
test.describe("320×568 with 200% text", () => {
  test.use({ viewport: { width: 320, height: 568 } });
  test("D2: a newcomer through Welcome lands on the list where a direct open does (the sheet at peek), with the line on screen", async ({ page }) => {
    const { server } = await usageServer(page);
    await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "200%"; }));
    await page.goto("/");
    // Welcome is longer than the window at 200%. Not by wheel: its steps land a frame or more later, some of them on the next page
    await expect.poll(() => page.evaluate(() => { scrollTo({ top: 1200, behavior: "instant" }); return scrollY; })).toBeGreaterThan(100);
    await page.getByRole("button", { name: "See the walks" }).click();
    await expect(page.locator("#what-now-title")).toBeAttached();
    await page.waitForTimeout(800);                                         // the sheet has come to rest
    const [y, peek] = await page.evaluate(() => [scrollY, document.querySelector(".sheet-peek-mark").offsetTop]);
    expect(Math.abs(y - peek)).toBeLessThanOrEqual(2);
    await expect(page.getByText(SENTENCE)).toBeInViewport();
    await expect.poll(() => server.sent.length, { timeout: 5000 }).toBeGreaterThan(0);   // seen for a second, so it goes
  });
});

// ---- The second review's findings (docs/reviews/2026-12-20-analytics-fixes-review.md S-2, S-3, W-2, W-4, W-5) ---------------
/** Scrolls so `fraction` of the first `selector` is above the tab bar, without the sheet's snap; answers the fraction it got. */
const above = (page, selector, fraction) => page.evaluate(([selector, fraction]) => {
  document.documentElement.style.scrollSnapType = "none";
  const tabs = document.querySelector(".bottom-nav").getBoundingClientRect().top, box = () => document.querySelector(selector).getBoundingClientRect();
  window.scrollBy({ top: box().top - (tabs - fraction * box().height), behavior: "instant" });
  return (tabs - box().top) / box().height;
}, [selector, fraction]);

test.describe("320×568", () => {
  test.use({ viewport: { width: 320, height: 568 } });
  test("S-2 and W-2: a surface is shown once a third of its first card has been above the tabs for a second: Right now's sliver isn't, and walks_browsed waits for the walk cards", async ({ page }) => {
    test.setTimeout(45_000);
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
    await page.goto("/");
    await expect(page.locator(".route-cards > li").first()).toBeAttached();
    await expect(page.locator(".right-now-list > li").first()).toBeAttached();
    const shown = async name => named(await recorded(page, server), name);
    await page.waitForTimeout(2500);                                       // at rest: the planner is up, the walk cards under the tabs
    expect(await shown("walks_browsed")).toEqual([]);
    expect(await above(page, ".right-now-list > li", 0.2)).toBeCloseTo(0.2, 1);
    await page.waitForTimeout(2000);
    expect(await shown("suggestions_shown")).toEqual([]);
    expect(await above(page, ".right-now-list > li", 0.5)).toBeCloseTo(0.5, 1);
    await expect.poll(() => shown("suggestions_shown")).toEqual([{ surface: "right_now", count: await page.locator(".right-now-list > li").count(), via: "view" }]);
    expect(await shown("walks_browsed")).toEqual([]);                       // "Find a walk" and Right now aren't the walks
    expect(await above(page, ".route-cards > li", 0.2)).toBeCloseTo(0.2, 1);
    await page.waitForTimeout(2000);
    expect(await shown("walks_browsed")).toEqual([]);
    expect(await above(page, ".route-cards > li", 0.5)).toBeCloseTo(0.5, 1);
    await expect.poll(() => shown("walks_browsed")).toEqual([{ surface: "list", result_count: await page.locator(".route-cards > li").count(), filters_on: false }]);
  });
});

test.describe("390×844", () => {
  test.use({ viewport: { width: 390, height: 844 } });                    // Right now is above the tabs at rest
  test("S-3: the Log a past walk page covers the list: nothing under it is recorded, Tab never reaches it, and a second after it closes it is", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
    await page.goto("/");
    await nav(page).getByRole("button", { name: "Me" }).click();     // within the list's first second
    await page.getByRole("button", { name: "Log a past walk" }).click();
    await expect(page.locator(".app")).toHaveAttribute("data-page", "log");
    await page.waitForTimeout(2500);
    expect(named(await recorded(page, server), "suggestions_shown")).toEqual([]);
    const reached = [];
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press("Tab");
      reached.push(await page.evaluate(() => { const el = document.activeElement;
        return el?.closest("#sheet, .map-panel") ? `${el.tagName} ${el.getAttribute("aria-label") ?? el.textContent.trim().slice(0, 30)}` : null; }));
    }
    expect(reached.filter(Boolean)).toEqual([]);
    await nav(page).getByRole("button", { name: "Map" }).click();
    await expect.poll(async () => named(await recorded(page, server), "suggestions_shown").map(props => props.surface)).toEqual(["right_now"]);
  });

  test("W-4: the delete funnel's scope comes from one source: signed in, before the account's history has loaded, it opens as account", async ({ page }) => {
    const me = fakeUser("acct-w4");
    const { server } = await usageServer(page, { account: me });
    let load;
    const asked = new Promise(resolve => { load = resolve; });
    await page.route(PROFILE_URL, async route => { if (route.request().method() === "GET") await asked; return route.fallback(); });   // its history doesn't load
    await withHistory(page, me);
    await openAsAccount(page);
    await nav(page).getByRole("button", { name: "Settings" }).click();
    await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
    await expect(page.getByRole("group", { name: "Delete my walk history" })).toContainText("from your account and this browser"); // the question is up, not yet answered, and says so (QA N5)
    // read before the delete, which erases its own history_delete_opened (review C1)
    expect(named(await recorded(page, server), "history_delete_opened")).toEqual([{ scope: "account" }]);
    await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
    if (ITEMS) load(); // one record each: the delete waits its turn behind a question that's still open
    await expect.poll(async () => named(await recorded(page, server), "history_deleted")).toEqual([{ scope: "account" }]);
  });
});

test("W-5: on the build that sends usage data, the Usage row says the delete takes it too", async ({ page }) => {
  await usageServer(page);
  await withHistory(page);
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Settings" }).click();
  await page.locator("details.usage > summary").click();
  await expect(page.locator(".usage-body")).toContainText("“Delete my walk history”, further down this page, deletes the usage data sent about you too.");
});

// ---- The third review's findings and QA's (docs/reviews/2026-12-20-analytics-round3-review.md V-1 to V-5; ------------------
// ---- docs/reviews/2026-12-21-qa-analytics-round3.md N5 to N8, C1) ------------------------------------------------------------
const guest = page => page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
const rightNow = async (page, server) => named(await recorded(page, server), "suggestions_shown").filter(props => props.surface === "right_now");

test.describe("360×640", () => {
  test.use({ viewport: { width: 360, height: 640 } });                    // Right now's picks rest under a third above the tabs
  test("V-1: picks the layout hides: three seconds of looking record nothing; a tap on one counts them all, via tap", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    await page.goto("/");
    await expect(page.locator(".right-now-list > li").first()).toBeAttached();
    const count = await page.locator(".right-now-list > li").count();
    await page.waitForTimeout(3000);
    expect(await rightNow(page, server)).toEqual([]);
    await page.locator(".right-now-list li > button:first-child").first().evaluate(el => el.click());
    await expect(page.locator("#walk-title")).toBeVisible();
    expect(await rightNow(page, server)).toEqual([{ surface: "right_now", count, via: "tap" }]);
  });

  test("V-5: Not for me on a pick nobody was recorded seeing counts the picks as they were, via tap, once", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    await page.goto("/");
    const picks = page.locator(".right-now-list > li");
    await expect(picks.first()).toBeAttached();
    const count = await picks.count(), title = await picks.first().locator("strong").textContent();
    const hide = page.getByRole("button", { name: `Not for me: hide ${title}` });
    await hide.evaluate(el => el.click());
    await expect(hide).toHaveCount(0);
    expect(await rightNow(page, server)).toEqual([{ surface: "right_now", count, via: "tap" }]);
    if (await picks.count()) await picks.first().locator("button").first().evaluate(el => el.click());
    expect(await rightNow(page, server)).toHaveLength(1);
  });
});

test.describe("390×844", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("V-1: picks seen for a second are via view, and tapping one after adds nothing: whichever comes first wins", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    await page.goto("/");
    await expect(page.locator(".right-now-list > li").first()).toBeAttached();
    await expect.poll(() => rightNow(page, server)).toEqual([{ surface: "right_now", count: await page.locator(".right-now-list > li").count(), via: "view" }]);
    await page.locator(".right-now-list li > button:first-child").first().click();
    await expect(page.locator("#walk-title")).toBeVisible();
    expect((await rightNow(page, server)).map(props => props.via)).toEqual(["view"]);
  });

  test("C1: past the first walk card within its second, a third of another card for a second is browsing; the list's first card isn't needed", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    await page.goto("/");
    await expect(page.locator(".route-cards > li").nth(4)).toBeAttached();
    await page.waitForTimeout(1500);
    const browsed = async () => named(await recorded(page, server), "walks_browsed");
    expect(await browsed()).toEqual([]);                                    // at rest the cards are under the tabs
    await page.evaluate(() => { document.documentElement.style.scrollSnapType = "none";
      window.scrollBy({ top: document.querySelector(".route-cards > li").getBoundingClientRect().bottom + 8, behavior: "instant" }); });
    await expect(page.locator(".route-cards > li").first()).not.toBeInViewport();
    await expect.poll(browsed).toEqual([{ surface: "list", result_count: await page.locator(".route-cards > li").count(), filters_on: false }]);
  });

  test("V-5: a place card over the list: the walks behind it aren't seen; a second after it closes they are", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await guest(page);
    // out of sight until the place card is up, so how long opening it takes doesn't matter
    await page.addInitScript(() => { window.__hidden = true;
      Object.defineProperty(Document.prototype, "visibilityState", { get: () => window.__hidden ? "hidden" : "visible", configurable: true }); });
    await page.goto("/");
    await page.getByRole("searchbox", { name: "Search walks and places" }).fill("Boston Common");
    await page.getByRole("button", { name: /^Boston Common On 2 walks/ }).click();
    const place = page.getByRole("dialog", { name: "Boston Common" });
    await expect(place).toBeVisible();
    await seeWalksBehind(page);
    const browsed = async () => named(await recorded(page, server), "walks_browsed").length;
    await page.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event("visibilitychange")); });
    await page.waitForTimeout(2500);
    expect(await browsed()).toBe(0);
    await place.getByRole("button", { name: "Close place" }).click();
    await expect(place).toBeHidden();
    expect(await browsed()).toBe(0);                                         // a fresh second
    await expect.poll(browsed).toBe(1);
  });
});
/** The first walk card wholly above the tabs, whatever is over it. */
const seeWalksBehind = page => page.evaluate(() => {
  document.documentElement.style.scrollSnapType = "none";
  const tabs = document.querySelector(".bottom-nav").getBoundingClientRect().top;
  window.scrollBy({ top: document.querySelector(".route-cards > li").getBoundingClientRect().bottom - tabs + 8, behavior: "instant" });
});

// a guest's delete stays in this browser, and says only that (QA N5: the confirm and the delete take their scope from one source)
test("N5: a guest's confirm promises this browser only", async ({ page }) => {
  await usageServer(page);
  await withHistory(page);
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  const confirm = page.getByRole("group", { name: "Delete my walk history" });
  await expect(confirm).toContainText("saved walk, list, event you added and planned day from this browser, and removes");
  await expect(confirm).not.toContainText("account");
});
