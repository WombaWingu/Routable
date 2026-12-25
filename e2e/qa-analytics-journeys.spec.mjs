// QA, R11 (docs/reviews/2026-12-20-qa-analytics.md): the usage data each journey sends, payload by payload, on the server
// built with NEXT_PUBLIC_ANALYTICS=on and opened as ontheway.one on this machine (e2e/usage.mjs). Mock Google, a fake
// Supabase answered on the page: nothing leaves the machine. Every result here is "mocked".
import { authKey, fakeUser, sessionFor } from "./fake-supabase.mjs";
import { PAGE_NOW } from "./test.mjs";
import { alreadyTold, expect, seeWalks, SENTENCE, test, timeTheLine, usagePage, usageServer } from "./usage.mjs";
import { ALLOWED, REQUIRED, RULES } from "../lib/analytics-allowlist.mjs";

test.use(usagePage);
// A test marked defect() pins a defect the QA report names: it passes while the defect is there and fails once it's
// fixed, so the fix removes the mark. QA_SHOW_DEFECTS=1 runs them as plain tests, to see each defect's own failure.
const defect = why => test.fail(process.env.QA_SHOW_DEFECTS !== "1", why);

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(PAGE_NOW);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ENVELOPE = ["app_version", "event_id", "install_id", "internal", "name", "occurred_on", "props", "seq", "session_id", "tester"];
const volume = [];
test.afterAll(() => { if (volume.length) console.log(`USAGE DATA PER JOURNEY (mocked)\n${volume.join("\n")}`); });

/** Everything the page asks of log_events (raw bodies and their token), and every "analytics:" warning the dev build prints. */
function watch(page) {
  const seen = { posts: [], warnings: [], signups: 0 };
  page.on("request", request => {
    const url = request.url();
    if (/\/rest\/v1\/rpc\/log_events$/.test(url)) seen.posts.push({ bytes: Buffer.byteLength(request.postData() ?? ""), auth: request.headers().authorization ?? "" });
    if (/\/auth\/v1\/signup/.test(url)) seen.signups += 1;
  });
  page.on("console", message => { if (/^analytics:/.test(message.text())) seen.warnings.push(message.text()); });
  return seen;
}
/** Every event recorded so far, sent or still waiting, in the order recorded. */
async function recorded(page, server) {
  const queued = await page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:q") ?? "[]").map(entry => entry.e));
  const sent = new Set(server.sent.map(event => event.event_id));
  return [...server.sent, ...queued.filter(event => !sent.has(event.event_id))];
}
const named = (events, name) => events.filter(event => event.name === name).map(event => event.props);
/** The envelope every event carries: no more, no less, a day-only id on the page's Boston day. */
function envelopeOk(event) {
  expect(Object.keys(event).sort()).toEqual(ENVELOPE);
  expect(event.occurred_on).toBe(DAY);
  expect(event.event_id).toMatch(UUID);
  expect(parseInt(event.event_id.replace(/-/g, "").slice(0, 12), 16)).toBe(Date.parse(`${DAY}T00:00:00Z`));   // midnight UTC: no time of day
  expect(event.event_id[14]).toBe("7");
  expect(event.install_id).toMatch(UUID);
  expect(event.session_id).toMatch(UUID);
  expect(event.app_version).toMatch(/^0\.1\.0-[0-9a-f]{7,}$/);
  expect(Number.isInteger(event.seq)).toBe(true);
  // props: only keys the database lists for this event, every required one, and listed values within their maximums
  expect(ALLOWED[event.name], `${event.name} is a known event`).toBeDefined();
  for (const key of Object.keys(event.props)) expect(ALLOWED[event.name], `${event.name}.${key}`).toContain(key);
  for (const key of REQUIRED[event.name] ?? []) expect(Object.keys(event.props), `${event.name} needs ${key}`).toContain(key);
  for (const [key, rule] of Object.entries(RULES[event.name] ?? {})) {
    if (!(key in event.props)) continue;
    if (Array.isArray(rule)) expect(rule, `${event.name}.${key}`).toContain(event.props[key]);
    else expect(event.props[key], `${event.name}.${key}`).toBeLessThanOrEqual(rule);
  }
}
async function finishWalk(page) {
  await page.getByRole("button", { name: "Start walk" }).click();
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
const flushNow = page => page.evaluate(() => window.dispatchEvent(new Event("online")));
const nav = page => page.getByRole("navigation", { name: "Primary navigation" });
const note = (journey, events, seen) => volume.push(`${journey}: ${events.length} events (${[...new Set(events.map(e => e.name))].join(", ")}), `
  + `${seen.posts.length} log_events requests, ${seen.posts.reduce((sum, post) => sum + post.bytes, 0)} bytes`);

// ---- first launch ------------------------------------------------------------------------------------------------------------------
test("J1 first launch: the exact line, nothing before it's seen, then the app open, the list and Right now, as a visitor", async ({ page }) => {
  const seen = watch(page);
  const { server } = await usageServer(page);
  const times = await timeTheLine(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "See the walks" })).toBeVisible();
  await expect(page.getByText(SENTENCE)).toHaveCount(0);                       // not on Welcome (screens spec §3.1, 3)
  await page.getByRole("button", { name: "See the walks" }).click();
  const line = page.getByRole("region", { name: "Usage data" });
  await expect(line.getByRole("status")).toHaveText(SENTENCE);
  await expect.poll(() => server.sent.length, { timeout: 4000 }).toBeGreaterThan(0);
  const { shown, sent } = await times();
  expect(sent - shown).toBeGreaterThanOrEqual(1000);                          // nothing before the second
  await seeWalks(page);                                   // the walk cards, below Right now at rest (review S-2, W-2)
  await expect.poll(async () => (await recorded(page, server)).map(event => event.name), { timeout: 5000 }).toContain("walks_browsed");
  const events = await recorded(page, server);
  events.forEach(envelopeOk);
  expect(events.map(event => event.name).sort()).toEqual(["app_opened", "suggestions_shown", "walks_browsed"]);
  expect(named(events, "app_opened")).toEqual([{ entry: "direct", first_on_device: true }]);
  expect(named(events, "walks_browsed")).toEqual([{ surface: "list", result_count: expect.any(Number), filters_on: false }]);
  expect(named(events, "suggestions_shown")).toEqual([{ surface: "right_now", count: expect.any(Number), via: "view" }]);
  expect(new Set(events.map(event => event.install_id)).size).toBe(1);
  expect(events.every(event => event.internal === false && event.tester === null)).toBe(true);
  expect(server.calls.every(call => call.withKey)).toBe(true);                // a visitor's: the publishable key, no session
  expect(seen.signups).toBe(0);                                               // browsing makes no guest
  expect(seen.warnings).toEqual([]);
  note("first launch", events, seen);
});

// ---- a guest's walk, start to finish ---------------------------------------------------------------------------------------------
test("J2 a guest's walk from the list to the finish: walk events under one guest session made for them, visitor events with the key", async ({ page }) => {
  test.setTimeout(90_000);
  const seen = watch(page);
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  await finishWalk(page);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect.poll(async () => { await flushNow(page); return server.sent.filter(event => event.name === "walk_ended").length; }, { timeout: 15_000 }).toBe(1);
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await expect.poll(() => server.sent.some(event => event.name === "api_usage"), { timeout: 10_000 }).toBe(true);
  const events = await recorded(page, server);
  events.forEach(envelopeOk);
  const [started] = named(events, "walk_started");
  expect(named(events, "walk_opened")).toEqual([{ walk_id: "esplanade-sunset-loop", source: "catalogue" }]);
  expect(started).toEqual({ walk_session: expect.stringMatching(UUID), walk_id: "esplanade-sunset-loop", source_kind: "premade", origin: "catalogue", ms_since_open: expect.any(Number) });
  expect(named(events, "walk_ended")).toEqual([{ walk_session: started.walk_session, status: "completed", stops_reached: expect.any(Number), stops_total: expect.any(Number),
    ms_since_start: expect.any(Number), minutes: expect.any(Number), reason: "user", where: "walk" }]);
  const [ended] = named(events, "walk_ended");
  expect(ended.stops_reached).toBe(ended.stops_total);
  expect(named(events, "api_usage")).toHaveLength(1);
  // the walk's own events go only with the guest session's token; the guest is made once, for the walk
  expect(seen.signups).toBe(1);
  const walkBatches = server.calls.filter(call => call.names.some(name => ["walk_started", "walk_ended"].includes(name)));
  expect(walkBatches.length).toBeGreaterThan(0);
  expect(walkBatches.every(call => !call.withKey)).toBe(true);
  expect(seen.warnings).toEqual([]);
  expect(new Set(server.sent.map(event => event.event_id)).size).toBe(server.sent.length);   // nothing sent twice
  note("guest walk, list to finish", events, seen);
});

// ---- the cue on a start (analytics spec §7.2 "Cues": app = a `prompt` on the start; F13's e2e check) ---------------------------------
test("J3 a walk started from the finish's From here suggestion carries prompt: finish_suggestion on walk_started", async ({ page }) => {
  test.setTimeout(90_000);
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await finishWalk(page);
  await page.locator(".from-here-walks button").first().click();
  await page.getByRole("button", { name: "Start walk" }).click();
  await expect.poll(async () => named(await recorded(page, server), "walk_started").length).toBe(2);
  const second = named(await recorded(page, server), "walk_started")[1];
  // the app's own suggestion is a prompt; without it the start reads as self-cued (north_star_30d_self_only, the gate's own-cue column)
  expect(second).toEqual(expect.objectContaining({ origin: "from_here", prompt: "finish_suggestion" }));
});

test("J4 a walk started from Next up carries prompt: next_up on walk_started", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Pick a day", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.locator(".day-chips").first().getByRole("button").nth(0).click();
  await sheet.getByRole("button", { name: "3 pm" }).click();
  await sheet.getByRole("button", { name: "Save the day" }).click();
  await page.getByRole("button", { name: "All walks" }).click();
  await page.getByRole("region", { name: "Next up" }).getByRole("button").first().click();
  await page.getByRole("button", { name: "Start walk" }).click();
  await expect.poll(async () => named(await recorded(page, server), "walk_started").length).toBe(1);
  expect(named(await recorded(page, server), "walk_started")[0]).toEqual(expect.objectContaining({ origin: "today", prompt: "next_up" }));
});

// ---- opening a walk from a link, and reloads ----------------------------------------------------------------------------------------
test("J5 a walk link: share_link open, share_link_opened and walk_opened once; a reload of that page counts none of them again", async ({ page }) => {
  const seen = watch(page);
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await expect.poll(async () => named(await recorded(page, server), "walk_opened").length).toBe(1);
  for (let i = 0; i < 2; i++) {                                                 // reload twice: still the same open
    await page.reload();
    await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  }
  await page.waitForTimeout(800);
  const events = await recorded(page, server);
  events.forEach(envelopeOk);
  expect(named(events, "app_opened")).toEqual([{ entry: "share_link", first_on_device: true }, { entry: "direct", first_on_device: false }, { entry: "direct", first_on_device: false }]);
  expect(named(events, "share_link_opened")).toEqual([{ kind: "walk", recipient_state: "guest" }]);
  expect(named(events, "walk_opened")).toEqual([{ walk_id: "esplanade-sunset-loop", source: "link" }]);
  expect(new Set(events.map(event => event.session_id)).size).toBe(3);         // three app opens
  expect(seen.warnings).toEqual([]);
  note("walk link, then two reloads", events, seen);
});

const SHARE = "8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11";
const SHARED = { id: SHARE, title: "Harbor afternoon", area: "Downtown", minutes: 25,
  stops: [{ placeId: "ChIJszVjRqJw44kR4cN4jvmDeEg", name: "Long Wharf", point: [42.3601, -71.0505] },
    { placeId: "ChIJPw35rvp544kRmrF_tPSFoiI", name: "Christopher Columbus Park", point: [42.3615, -71.051] }] };
test("J6 a friend's share link: opened once as share; a reload doesn't count a second link open", async ({ page }) => {
  const { server } = await usageServer(page, { rpcs: { walk_share_by_link: ({ share_id }) => share_id === SHARE ? [SHARED] : [] } });
  await alreadyTold(page);
  await page.goto(`/?share=${SHARE}`);
  await expect(page.locator("#walk-title")).toHaveText("Harbor afternoon");
  await expect.poll(async () => named(await recorded(page, server), "share_link_opened").length).toBe(1);
  await page.reload();
  await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
  await page.waitForTimeout(1200);
  const events = await recorded(page, server);
  expect(named(events, "app_opened").map(props => props.entry)).toEqual(["share_link", "direct"]);
  expect(named(events, "share_link_opened")).toEqual([{ kind: "share", recipient_state: "guest" }]);
  expect(named(events, "walk_opened")).toEqual([{ walk_id: `share:${SHARE}`, source: "link" }]);
});

test("J7 a catalogue walk opened from the list, then the page reloaded and the walk started: its origin stays catalogue, not link", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await page.reload();                                                          // Safari reloads a tab it evicted
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await expect.poll(async () => named(await recorded(page, server), "walk_started").length).toBe(1);
  const events = await recorded(page, server);
  expect(named(events, "share_link_opened")).toEqual([]);
  // the gate reads origin link as a social cue ("from a link or the feed"): a reload mustn't turn a list walk into one
  expect(named(events, "walk_started")[0].origin).toBe("catalogue");
});

// ---- signing in and out ------------------------------------------------------------------------------------------------------------
test("J8 sign in from Welcome, then sign out: who each batch goes as, the link, and the sign-out events", async ({ page }) => {
  const me = fakeUser("acct-1");
  const seen = watch(page);
  const sb = await usageServer(page, { account: me });
  await alreadyTold(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem("qa")) { sessionStorage.setItem("qa", "1"); localStorage.setItem("rt2:tester", "abcdefghij"); } });
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill("acct-1@example.test");
  await page.getByLabel("Password").fill("test-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(nav(page).getByRole("button", { name: "Settings" })).toBeVisible();
  await expect.poll(() => sb.log.filter(entry => entry.path === "/rest/v1/analytics_installs" && entry.method === "POST").length).toBe(1);
  const install = await page.evaluate(() => localStorage.getItem("rt2:install"));
  await nav(page).getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("button", { name: "See the walks" })).toBeVisible();
  await expect.poll(async () => { await flushNow(page); return sb.server.sent.some(event => event.name === "signout_completed"); }, { timeout: 10_000 }).toBe(true);
  const events = await recorded(page, sb.server);
  events.forEach(envelopeOk);
  expect(sb.server.calls[0]).toEqual({ names: ["app_opened"], withKey: true });          // before the sign-in: a visitor's
  expect(named(events, "signout_started")).toEqual([{ online: true }]);
  expect(named(events, "signout_completed")).toEqual([{}]);
  const started = sb.server.calls.find(call => call.names.includes("signout_started"));
  const completed = sb.server.calls.find(call => call.names.includes("signout_completed"));
  expect([started.withKey, completed.withKey]).toEqual([false, true]);                  // the account's token, then a visitor's
  // the sign-out request comes after signout_started went (D5: the queue goes under the session that's still valid)
  const order = sb.log.map(entry => entry.path).filter(path => /log_events|\/auth\/v1\/logout/.test(path));
  expect(order.indexOf("/auth/v1/logout") === -1 || order.indexOf("/rest/v1/rpc/log_events") < order.indexOf("/auth/v1/logout")).toBe(true);
  const signedOutTester = events.find(event => event.name === "signout_completed").tester;
  expect(signedOutTester).toBeNull();                                                    // the code went with the sign-out
  expect(events.find(event => event.name === "signout_started").tester).toBe("abcdefghij");
  expect(await page.evaluate(() => [localStorage.getItem("rt2:install"), localStorage.getItem("rt2:analytics:told")])).toEqual([install, "1"]);
  expect(seen.warnings).toEqual([]);
  note("sign in, then sign out", events, seen);
});

// ---- Profile's Usage data row and the tester code ----------------------------------------------------------------------------------
test("J9 the line's See what’s sent, a tester code, then Off: tester_code_entered and analytics_off are exact, and nothing follows Off", async ({ page }) => {
  const seen = watch(page);
  const { server } = await usageServer(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.getByRole("region", { name: "Usage data" }).getByRole("button", { name: "See what’s sent" }).click();
  const row = page.locator("details.usage");
  await expect(row).toHaveAttribute("open", "");
  await row.locator(".usage-code > summary").click();
  await row.getByLabel("Your code").fill("qrstuvwxyz");
  await row.getByLabel("Your code").press("Enter");
  await expect(row.locator(".usage-code [role=status]")).toHaveText("Saved: qrstuvwxyz. ontheway can’t check it, so compare it with your personal link.");
  // track() doesn't flush: an event waits for the next trigger (30 s, online, visibility, pagehide)
  await expect.poll(async () => { await flushNow(page); return server.sent.some(event => event.name === "tester_code_entered"); }).toBe(true);
  await row.getByRole("group", { name: "Usage data" }).getByRole("button", { name: "Off", exact: true }).click();
  await expect.poll(() => server.sent.some(event => event.name === "analytics_off")).toBe(true);
  // after Off: a walk opened, the Feed, a reload; nothing more is recorded or sent
  const count = server.sent.length;
  await nav(page).getByRole("button", { name: "Map" }).click();
  await page.locator(".route-card").first().click();
  await page.reload();
  await expect(page.locator("#walk-title")).toBeVisible();
  await flushNow(page);
  await page.waitForTimeout(800);
  expect(server.sent.length).toBe(count);
  expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:q"))).toBeNull();
  const events = server.sent;
  events.forEach(envelopeOk);
  expect(events.at(-1).name).toBe("analytics_off");
  expect(events.at(-1).props).toEqual({});
  const entered = events.find(event => event.name === "tester_code_entered");
  expect([entered.props, entered.tester]).toEqual([{ via: "profile" }, "qrstuvwxyz"]);
  expect(events.at(-1).tester).toBe("qrstuvwxyz");
  expect(events.filter(event => event.seq > entered.seq).every(event => event.tester === "qrstuvwxyz")).toBe(true);
  expect(seen.warnings).toEqual([]);
  note("See what’s sent, tester code, Off", events, seen);
});

// ---- privacy: nothing personal in any payload ---------------------------------------------------------------------------------------
test("P1 privacy: across a share link, its heart, a planned day, a custom walk and a logged walk with a name, no payload holds a name, place, title, position or clock", async ({ page }) => {
  test.setTimeout(120_000);
  const seen = watch(page);
  const raw = [];
  page.on("request", request => { if (/rpc\/log_events$/.test(request.url())) raw.push(request.postData() ?? ""); });
  const { server } = await usageServer(page, { rpcs: { walk_share_by_link: ({ share_id }) => share_id === SHARE ? [SHARED] : [] } });
  await alreadyTold(page);
  await page.goto(`/?share=${SHARE}`);
  await expect(page.locator("#walk-title")).toHaveText("Harbor afternoon");
  await page.getByRole("button", { name: /favorites/ }).first().click();                       // the heart keeps a copy: saved
  await page.getByRole("button", { name: "All walks" }).click();
  // a planned day on a catalogue walk
  await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  await page.getByRole("button", { name: "Pick a day", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.locator(".day-chips").first().getByRole("button").nth(1).click();
  await sheet.getByRole("button", { name: "3 pm" }).click();
  await sheet.getByRole("button", { name: "Save the day" }).click();
  await page.getByRole("button", { name: "All walks" }).click();
  // a custom walk from a place, started and ended early
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
  await page.getByRole("button", { name: /^To / }).first().click();
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: /^I’m here$/ }).click();
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.getByRole("button", { name: "End walk", exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();                       // its finish card: a stop was reached
  // a logged past walk with a name that must never leave
  await nav(page).getByRole("button", { name: "Me" }).click();
  await page.getByRole("button", { name: "Log a past walk" }).click();
  await page.getByRole("textbox", { name: "Name your walk" }).fill("Zelda Secretwalk");
  await page.getByRole("textbox", { name: "1. Starting place" }).fill("Boston Common");
  await page.getByRole("button", { name: /Mock Boston Common/ }).evaluate(el => el.click());
  await page.getByRole("textbox", { name: "2. Next stop" }).fill("Faneuil Hall");
  await page.getByRole("button", { name: /Mock Faneuil Hall/ }).evaluate(el => el.click());
  const details = page.getByRole("button", { name: "Add details" });
  await expect(details).toBeEnabled();
  await details.evaluate(el => el.click());
  await page.getByRole("button", { name: "Save walk" }).evaluate(el => el.click());
  await expect.poll(async () => named(await recorded(page, server), "walk_logged").length, { timeout: 10_000 }).toBe(1);
  await expect.poll(async () => { await flushNow(page); return page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:q") ?? "[]").length); }, { timeout: 15_000 }).toBe(0);
  const events = await recorded(page, server);
  events.forEach(envelopeOk);
  expect(events.map(event => event.name)).toEqual(expect.arrayContaining(["app_opened", "share_link_opened", "walk_opened", "saved", "walks_browsed",
    "plan_saved", "walk_started", "walk_ended", "walk_logged"]));
  const text = raw.join("\n");
  for (const secret of ["Zelda", "Secretwalk", "Harbor afternoon", "Long Wharf", "Boston Common", "Faneuil", "Esplanade Sunset", "ChIJ", "google:",
    "42.3", "-71.0", "@", "acct-", "guest-", "T1", "Z\""]) {
    expect(text, `"${secret}" must not be sent`).not.toContain(secret);
  }
  for (const event of events) for (const [key, value] of Object.entries(event.props)) {
    if (typeof value === "string") {
      // a random id can hold ten digits in a row (it did, 21 Dec 2026); it's no clock, so it's checked for being an id instead
      if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)) expect(value, `${event.name}.${key}`).not.toMatch(/\d\.\d|\d:\d\d|\d{10}|\s/);
      expect(value.length, `${event.name}.${key}`).toBeLessThanOrEqual(64);
    } else expect(["number", "boolean"]).toContain(typeof value);
  }
  expect(named(events, "saved")).toEqual([{ what: "copy", where: "walk", walk_id: `share:${SHARE}` }]);
  expect(named(events, "plan_saved")).toEqual([{ days_ahead: 1, walk_id: "esplanade-sunset-loop" }]);
  const custom = named(events, "walk_started").find(props => props.source_kind === "custom");
  expect(custom).toEqual(expect.objectContaining({ origin: "suggestion" }));
  expect(custom.walk_id).toMatch(/^[a-z_]{1,20}:[a-p]{16}$/);                  // hashed: no time, no place id
  // walk_session is the logged walk's own row id (a UUID in production; the fake's ids look like activities-2): no name, no place
  expect(named(events, "walk_logged")).toEqual([{ days_ago: expect.stringMatching(/^(0_1|2_7|8_30|31_plus)$/), has_photos: false,
    walk_session: expect.stringMatching(/^[a-z0-9-]+$/) }]);
  expect(seen.warnings).toEqual([]);
  note("privacy sweep (share link, heart, day, custom walk, logged walk)", events, seen);
});
