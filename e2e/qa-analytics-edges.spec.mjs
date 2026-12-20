// QA, R11 (docs/reviews/2026-12-20-qa-analytics.md): the edges of usage data, on the server built with
// NEXT_PUBLIC_ANALYTICS=on and opened as ontheway.one on this machine (e2e/usage.mjs): offline and failing sends, the
// app open counted once per open, pagehide, the switch off through whole journeys, what each request carries, 320 px
// with 200% text, keyboard and axe. Mock Google and a fake Supabase answered on the page: every result here is "mocked".
import AxeBuilder from "@axe-core/playwright";
import { authKey, fakeUser, sessionFor } from "./fake-supabase.mjs";
import { PAGE_NOW } from "./test.mjs";
import { alreadyTold, expect, SENTENCE, test, usagePage, usageServer } from "./usage.mjs";

test.use(usagePage);
// A test marked defect() pins a defect the QA report names: it passes while the defect is there and fails once it's
// fixed, so the fix removes the mark. QA_SHOW_DEFECTS=1 runs them as plain tests, to see each defect's own failure.
const defect = why => test.fail(process.env.QA_SHOW_DEFECTS !== "1", why);

const USAGE = /\/rest\/v1\/(rpc\/(log_events|forget_my_analytics)|analytics_installs)/;
const nav = page => page.getByRole("navigation", { name: "Primary navigation" });
const notice = page => page.getByRole("region", { name: "Usage data" });
const flushNow = page => page.evaluate(() => window.dispatchEvent(new Event("online")));
const queue = page => page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:q") ?? "[]").map(entry => entry.e));
/** Every request to log_events: its event ids and names, in order (attempts that failed included). */
function attempts(page) {
  const all = [];
  page.on("request", request => {
    if (!/\/rest\/v1\/rpc\/log_events$/.test(request.url())) return;
    const events = JSON.parse(request.postData() ?? "{}").events ?? [];
    all.push({ ids: events.map(event => event.event_id), names: events.map(event => event.name) });
  });
  return all;
}
/** Time flows on the page again (e2e/test.mjs pins Date only, and the client's backoff reads Date.now()). */
const letTimeFlow = page => page.clock.setSystemTime(PAGE_NOW);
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
/** A guest signs in to acct-1 from Profile: Welcome's sign-in, as the app offers it. */
async function signInFromProfile(page) {
  await nav(page).getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Sign in or create an account" }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill("acct-1@example.test");
  await page.getByLabel("Password").fill("test-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(nav(page).getByRole("button", { name: "Profile" })).toBeVisible();
}
const axe = async page => (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
  .exclude(".leaflet-tile-pane").exclude(".map-tiles").analyze()).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`);

// ---- offline and failing sends ---------------------------------------------------------------------------------------------
test("O1 offline at first launch: the line is seen, the events wait and are retried on the backoff without hammering, then land once each", async ({ page }) => {
  test.setTimeout(60_000);
  const tries = attempts(page);
  const { server } = await usageServer(page);
  server.offline = true;
  await letTimeFlow(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect(notice(page).getByText(SENTENCE)).toBeVisible();                     // §3.1: offline at first launch, the line as usual
  await expect.poll(() => page.evaluate(() => localStorage.getItem("rt2:analytics:told")), { timeout: 4000 }).toBe("1");
  await page.waitForTimeout(17_000);                                                // backoff 1, 4, 10 s: about 4 tries, not dozens
  expect(tries.length).toBeGreaterThanOrEqual(3);
  expect(tries.length).toBeLessThanOrEqual(6);
  const waiting = (await queue(page)).map(event => event.event_id);
  expect(waiting.length).toBeGreaterThan(0);
  expect(server.sent).toEqual([]);
  for (const attempt of tries) expect(waiting).toEqual(expect.arrayContaining(attempt.ids));   // each try carries the ids it was recorded with
  server.offline = false;
  await flushNow(page);
  await expect.poll(() => server.sent.length).toBeGreaterThanOrEqual(waiting.length);
  await page.waitForTimeout(500);
  expect(server.sent.map(event => event.event_id).sort()).toEqual([...waiting].sort());       // all of them, once each
  expect(await queue(page)).toEqual([]);
});

test("O2 the server answers 503: the batch is retried with the same event ids, and each lands once", async ({ page }) => {
  const tries = attempts(page);
  const { server } = await usageServer(page);
  await alreadyTold(page);
  server.status = 503;
  await letTimeFlow(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect.poll(() => tries.length).toBeGreaterThan(0);
  await page.waitForTimeout(6000);
  expect(tries.length).toBeGreaterThanOrEqual(2);
  expect(tries[1].ids).toEqual(expect.arrayContaining(tries[0].ids));
  server.status = null;
  await flushNow(page);
  await expect.poll(async () => (await queue(page)).length).toBe(0);
  const ids = server.sent.map(event => event.event_id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toEqual(expect.arrayContaining(tries[0].ids));
});

// ---- the app open, once per open --------------------------------------------------------------------------------------------
test("A1 one app_opened per page load: walks, Profile, Feed, back and a sign-in don't add one; a reload does, as a new open on a known browser", async ({ page }) => {
  const me = fakeUser("acct-1");
  const { server } = await usageServer(page, { account: me });
  await alreadyTold(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.locator(".route-card").first().click();
  await page.getByRole("button", { name: "All walks" }).click();
  await nav(page).getByRole("button", { name: "Profile" }).click();
  await nav(page).getByRole("button", { name: /^Feed/ }).click();
  await nav(page).getByRole("button", { name: "Map" }).click();
  await signInFromProfile(page);                                                    // the planner remounts once the account answers
  await page.waitForTimeout(500);
  await flushNow(page);
  await expect.poll(async () => (await queue(page)).length).toBe(0);
  const before = server.sent.filter(event => event.name === "app_opened");
  expect(before).toHaveLength(1);
  expect(new Set(server.sent.map(event => event.session_id)).size).toBe(1);          // one app open, one session
  await page.reload();
  await expect(nav(page).getByRole("button", { name: "Profile" })).toBeVisible();
  await expect.poll(async () => { await flushNow(page); return server.sent.filter(event => event.name === "app_opened").length; }).toBe(2);
  const opens = server.sent.filter(event => event.name === "app_opened");
  expect(opens.map(event => event.props.first_on_device)).toEqual([true, false]);
  expect(opens[0].session_id).not.toBe(opens[1].session_id);
  expect(opens[0].install_id).toBe(opens[1].install_id);
});

test("A2 hidden for 5 minutes and back: the same app open, no second app_opened, the same session", async ({ page }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.addInitScript(() => { window.__hidden = false; Object.defineProperty(Document.prototype, "visibilityState", { get: () => window.__hidden ? "hidden" : "visible", configurable: true }); });
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect.poll(() => server.sent.length).toBeGreaterThan(0);
  await page.evaluate(() => { window.__hidden = true; document.dispatchEvent(new Event("visibilitychange")); });
  await page.clock.setFixedTime(PAGE_NOW.getTime() + 5 * 60_000);
  await page.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event("visibilitychange")); });
  await page.locator(".route-card").first().click();
  await expect.poll(async () => { await flushNow(page); return server.sent.some(event => event.name === "walk_opened"); }).toBe(true);
  expect(server.sent.filter(event => event.name === "app_opened")).toHaveLength(1);
  expect(new Set(server.sent.map(event => event.session_id)).size).toBe(1);
});

test("A3 back after 30 minutes away is a new app open (analytics spec §3): it gets a new session and its own app_opened", async ({ page }) => {
  defect("D5: a return after 30 minutes starts a new session_id but records no app_opened (nor walks_browsed, suggestions_shown) for it");
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.addInitScript(() => { window.__hidden = false; Object.defineProperty(Document.prototype, "visibilityState", { get: () => window.__hidden ? "hidden" : "visible", configurable: true }); });
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect.poll(() => server.sent.length).toBeGreaterThan(0);
  await page.evaluate(() => { window.__hidden = true; document.dispatchEvent(new Event("visibilitychange")); });
  await page.clock.setFixedTime(PAGE_NOW.getTime() + 31 * 60_000);
  await page.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event("visibilitychange")); });
  await page.locator(".route-card").first().click();
  await expect.poll(async () => { await flushNow(page); return server.sent.some(event => event.name === "walk_opened"); }).toBe(true);
  const second = server.sent.find(event => event.name === "walk_opened").session_id;
  expect(second).not.toBe(server.sent[0].session_id);                                // a new app open: passes today
  expect(server.sent.filter(event => event.session_id === second).map(event => event.name)).toContain("app_opened");   // fails today
});

// ---- pagehide: api_usage ------------------------------------------------------------------------------------------------------
/** The tab's Google call counts (lib/api-budget.mjs), once they've stopped changing for a second. */
async function settledCalls(page) {
  let last = null;
  for (;;) {
    const now = await page.evaluate(() => sessionStorage.getItem("routable.googleCalls.v2"));
    if (now === last) return JSON.parse(now ?? "{}").counts ?? {};
    last = now;
    await page.waitForTimeout(1000);
  }
}
/** What one page load reported in api_usage, summed by kind. */
const reportedBy = (sent, session) => sent.filter(event => event.name === "api_usage" && event.session_id === session)
  .reduce((sum, event) => { for (const [key, n] of Object.entries(event.props)) sum[key] = (sum[key] ?? 0) + n; return sum; }, {});

test("H1 pagehide, leaving for another page: the Google calls a tab made are reported once in api_usage, none counted twice", async ({ page }) => {
  // The browser's emulated user agent flips to the headless default while the old page unloads (a Playwright artifact,
  // seen at pagehide), which the client rightly takes for a robot. Pinned in the page, as a real phone's never changes.
  await page.addInitScript(ua => Object.defineProperty(Navigator.prototype, "userAgent", { get: () => ua }), await page.evaluate(() => navigator.userAgent));
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect.poll(() => server.sent.some(event => event.name === "app_opened")).toBe(true);   // sent after the client's baseline
  const session = server.sent.find(event => event.name === "app_opened").session_id;
  const atLoad = await settledCalls(page);
  await page.getByRole("button", { name: "Start walk" }).click();                    // routes for the legs: calls after the start
  await page.getByRole("button", { name: /^I’m here$/ }).click();
  await page.getByRole("button", { name: /^Walk to / }).click();
  const made = await settledCalls(page);
  expect(made.routes ?? 0).toBeGreaterThan(atLoad.routes ?? 0);
  await page.goto("about:blank");                                                    // a real leave: pagehide, a keepalive send or the next open's
  await page.goBack();
  await expect(page.locator("#walk-title, #what-now-title").first()).toBeVisible();
  await expect.poll(async () => { await flushNow(page); return (await queue(page)).length; }).toBe(0);
  const reported = reportedBy(server.sent, session);
  test.info().annotations.push({ type: "calls", description: JSON.stringify({ atLoad, made, reported }) });
  // every call after the start, once; a load-time call may fall before the baseline (H2), never counted twice
  for (const key of Object.keys(reported)) expect(made[key] ?? 0, key).toBeGreaterThanOrEqual(reported[key]);
  for (const key of Object.keys(made)) expect(reported[key] ?? 0, key).toBeGreaterThanOrEqual(made[key] - (atLoad[key] ?? 0));
  const ids = server.sent.map(event => event.event_id);
  expect(new Set(ids).size).toBe(ids.length);
});

test("H2 a returning guest whose session is being refreshed: the Google calls the walk page makes meanwhile are reported in api_usage", async ({ page }) => {
  defect("D3: the api_usage baseline is taken after start() has awaited the session, so Google calls made while it loads are never reported");
  const me = fakeUser("guest-back", true);
  const { server } = await usageServer(page, { account: me });
  const expired = { ...sessionFor(me), expires_at: Math.floor(PAGE_NOW.getTime() / 1000) - 60 };
  await page.addInitScript(([key, stored]) => { if (sessionStorage.getItem("qa:once")) return; sessionStorage.setItem("qa:once", "1");
    localStorage.setItem(key, stored); localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("rt2:analytics:told", "1"); },
    [authKey, JSON.stringify(expired)]);
  // the refresh an expired session needs, answered after 3 s (a slow phone network); the walk page doesn't wait for it
  await page.route(/\/auth\/v1\/token/, async route => { await new Promise(resolve => setTimeout(resolve, 3000));
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sessionFor(me)) }); });
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(page.locator("#walk-title")).toBeVisible();
  await expect.poll(() => server.sent.some(event => event.name === "app_opened"), { timeout: 15_000 }).toBe(true);
  const session = server.sent.find(event => event.name === "app_opened").session_id;
  const made = await settledCalls(page);                                             // a fresh tab: every call is this page load's
  expect(Object.values(made).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await expect.poll(async () => { await flushNow(page); return (await queue(page)).length; }).toBe(0);
  test.info().annotations.push({ type: "calls", description: JSON.stringify({ made, reported: reportedBy(server.sent, session) }) });
  expect(reportedBy(server.sent, session)).toEqual(made);
});

// ---- the switch off, through whole journeys ---------------------------------------------------------------------------------
test("S1 switched off: first launch, a walk to its finish, a share link, the Profile row and tester code, Delete my walk history, sign in and out: no usage data at all", async ({ page }) => {
  test.setTimeout(120_000);
  const me = fakeUser("acct-1");
  const asked = [];
  page.on("request", request => { if (USAGE.test(request.url())) asked.push({ path: new URL(request.url()).pathname, body: request.postData() }); });
  await usageServer(page, { account: me });
  await page.addInitScript(() => { if (!sessionStorage.getItem("qa")) { sessionStorage.setItem("qa", "1"); localStorage.setItem("rt2:analytics", "off"); } });
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.waitForTimeout(1300);
  await expect(page.locator(".usage-notice")).toHaveCount(0);
  await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
  await finishWalk(page);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.goto("/?walk=freedom-trail-lite");
  await expect(page.locator("#walk-title")).toBeVisible();
  await page.getByRole("button", { name: "All walks" }).click();
  await nav(page).getByRole("button", { name: "Profile" }).click();
  const row = page.locator("details.usage");
  await expect(row.locator("> summary .usage-value")).toHaveText("Off");
  await row.locator("> summary").click();
  await row.locator(".usage-code > summary").click();
  await row.getByLabel("Your code").fill("abcdefghij");
  await row.getByLabel("Your code").press("Enter");
  await expect(row.locator(".usage-code")).toContainText("No usage data is sent from this browser, so your code isn’t being used.");
  await page.locator(".profile-footer").getByRole("button", { name: "Delete my walk history" }).click();
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  await expect(page.locator(".profile-feed > .plan-notice")).toContainText("Your walk history is deleted from this browser.");
  await nav(page).getByRole("button", { name: "Map" }).click();
  await signInFromProfile(page);
  await nav(page).getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  await page.evaluate(() => { window.dispatchEvent(new Event("online")); document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("pagehide")); });
  await page.waitForTimeout(800);
  // nothing recorded, nothing sent, no account linked; an erase is the person's own request and may go, with no install
  expect(asked.filter(request => !/forget_my_analytics$/.test(request.path))).toEqual([]);
  for (const erase of asked.filter(request => /forget_my_analytics$/.test(request.path))) expect(JSON.parse(erase.body)).toEqual({ p_install: null });
  expect(await page.evaluate(() => [localStorage.getItem("rt2:analytics:q"), localStorage.getItem("rt2:install"), localStorage.getItem("rt2:analytics")]))
    .toEqual([null, null, "off"]);
});

// ---- what each request carries ----------------------------------------------------------------------------------------------
test("R1 requests: log_events carries only { events }, the account link only { install_id }, the erase only { p_install }, each with the right token; nothing goes to any other host", async ({ page }) => {
  const me = fakeUser("acct-1");
  const usage = [], hosts = new Set();
  page.on("request", request => {
    const url = new URL(request.url());
    if (!url.protocol.startsWith("data") && !url.protocol.startsWith("blob")) hosts.add(url.hostname);
    if (USAGE.test(request.url())) usage.push({ path: url.pathname, method: request.method(), body: JSON.parse(request.postData() ?? "null"),
      headers: request.headers() });
  });
  const sb = await usageServer(page, { account: me });
  await page.route(/\/rest\/v1\/analytics_installs/, route => route.fulfill({ status: 201, body: "" }));
  await alreadyTold(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem("qa")) { sessionStorage.setItem("qa", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions: [
    { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z", miles: 1.2, minutes: 30, stops: 3, path: [] }] })); } });
  await page.goto("/");
  await expect.poll(() => sb.server.sent.length).toBeGreaterThan(0);
  await signInFromProfile(page);
  await expect.poll(() => usage.filter(request => request.path === "/rest/v1/analytics_installs").length).toBe(1);
  await nav(page).getByRole("button", { name: "Profile" }).click();
  await page.locator(".profile-footer").getByRole("button", { name: "Delete my walk history" }).click();
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  await expect.poll(() => usage.filter(request => /forget_my_analytics$/.test(request.path)).length).toBe(1);
  const install = await page.evaluate(() => localStorage.getItem("rt2:install"));
  // whose token a request carries: the JWT's subject, or "key" for the publishable key alone
  const who = request => { const token = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
    return token === "e2e-fake-publishable-key" ? "key" : JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString() || "{}").sub; };
  for (const request of usage) {
    expect(request.method).toBe("POST");
    expect(request.headers.apikey).toBe("e2e-fake-publishable-key");
    expect(request.headers.cookie).toBeUndefined();
    if (request.path.endsWith("log_events")) expect(Object.keys(request.body)).toEqual(["events"]);
  }
  const link = usage.find(request => request.path === "/rest/v1/analytics_installs");
  expect([link.body].flat()).toEqual([{ install_id: install }]);
  expect(who(link)).toBe("acct-1");                                                 // the account's own token, not the key
  const erase = usage.find(request => /forget_my_analytics$/.test(request.path));
  expect(erase.body).toEqual({ p_install: install });
  expect(who(erase)).toBe("acct-1");
  // a visitor's batch went with the key alone
  expect(who(usage.find(request => request.path.endsWith("log_events")))).toBe("key");
  // no third-party analytics, nothing live (map tiles are the app's own map, answered on the page by e2e/test.mjs)
  expect([...hosts].filter(host => !/tile\.openstreetmap\.org|basemaps\.cartocdn\.com/.test(host)).sort()).toEqual(["e2e.supabase.invalid", "ontheway.one"]);
});

test("R2 a time zone ahead of Boston: an event's day is still the Boston day, and its id carries no time of day", async ({ browser }) => {
  const context = await browser.newContext({ ...usagePage, launchOptions: undefined, timezoneId: "Asia/Tokyo" });
  const page = await context.newPage();
  await page.clock.setFixedTime(PAGE_NOW);                                           // Saturday noon in Boston, Sunday 2 am in Tokyo
  await page.route(/supabase\.(co|invalid)/, route => route.abort());
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect.poll(() => server.sent.length).toBeGreaterThan(0);
  const boston = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(PAGE_NOW);
  expect(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(PAGE_NOW)).not.toBe(boston);
  for (const event of server.sent) {
    expect(event.occurred_on).toBe(boston);
    expect(parseInt(event.event_id.replace(/-/g, "").slice(0, 12), 16)).toBe(Date.parse(`${boston}T00:00:00Z`));
  }
  await context.close();
});

test("R3 two tabs at once: each tab's app open lands, nothing is lost and nothing is stored twice", async ({ page, context }) => {
  const { server } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  const other = await context.newPage();
  await other.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  const second = await usageServer(other);
  await other.goto("/?walk=esplanade-sunset-loop");
  await expect(other.locator("#walk-title")).toBeVisible();
  await page.locator(".route-card").first().click();
  await Promise.all([flushNow(page), flushNow(other)]);
  await expect.poll(async () => { await Promise.all([flushNow(page), flushNow(other)]); return (await queue(page)).length; }).toBe(0);
  const all = [...server.sent, ...second.server.sent];
  const opens = all.filter(event => event.name === "app_opened");
  expect(new Set(opens.map(event => event.session_id)).size).toBe(2);
  expect(all.some(event => event.name === "walk_opened" && event.session_id === opens.find(e => e.props.entry === "direct")?.session_id)).toBe(true);
  // a resend of the same event is ignored by the database (event_id); count how often it happens
  const ids = all.map(event => event.event_id);
  test.info().annotations.push({ type: "duplicates sent", description: String(ids.length - new Set(ids).size) });
});

// ---- signed in: nothing before the line is seen (AC-3, signed in) ---------------------------------------------------------------
test("AC-3 signed in: no log_events and no analytics_installs until the sentence has been on screen for a second", async ({ page }) => {
  const me = fakeUser("acct-1");
  const asked = [];
  page.on("request", request => { if (USAGE.test(request.url())) asked.push(new URL(request.url()).pathname); });
  const sb = await usageServer(page, { account: me });
  await page.route(/\/rest\/v1\/analytics_installs/, route => route.fulfill({ status: 201, body: "" }));
  await page.addInitScript(([key, session]) => { if (!sessionStorage.getItem("qa")) { sessionStorage.setItem("qa", "1"); localStorage.setItem(key, session); } },
    [authKey, JSON.stringify(sessionFor(me))]);
  await page.goto("/");
  await expect(notice(page).getByText(SENTENCE)).toBeVisible();
  await page.waitForTimeout(600);
  expect(asked).toEqual([]);
  await expect.poll(() => asked.includes("/rest/v1/rpc/log_events"), { timeout: 4000 }).toBe(true);
  await expect.poll(() => asked.includes("/rest/v1/analytics_installs")).toBe(true);
  expect(sb.server.sent.map(event => event.name)).toContain("app_opened");
});

// ---- 320 px with 200% text, and keyboard -----------------------------------------------------------------------------------
test.describe("320×568 with 200% text", () => {
  test.use({ viewport: { width: 320, height: 568 } });
  test("AC-1 a new guest, from Welcome: the line is whole above the tabs", async ({ page }) => {
    defect("D2: at 320 px with 200% text the list keeps Welcome's scroll, so a new guest's line sits above the window, unseen, and nothing is sent");
    const { server } = await usageServer(page);
    await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "200%"; }));
    await page.goto("/");
    await page.getByRole("button", { name: "See the walks" }).click();
    await page.waitForTimeout(1500);
    const box = await notice(page).getByText(SENTENCE).boundingBox();
    const bar = await nav(page).boundingBox();
    test.info().annotations.push({ type: "line", description: JSON.stringify({ top: box?.y, bottom: box && box.y + box.height, tabs: bar?.y, scrollY: await page.evaluate(() => scrollY), sent: server.sent.length }) });
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1);
  });
  test("the delete line in Profile, both guest sentences: no sideways scroll, nothing under 13px, axe finds nothing", async ({ page }) => {
    const { server } = await usageServer(page);
    await alreadyTold(page);
    await page.addInitScript(() => { if (!sessionStorage.getItem("qa")) { sessionStorage.setItem("qa", "1"); localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions: [
      { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z", miles: 1.2, minutes: 30, stops: 3, path: [] }] })); }
      document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "200%"; }); });
    await page.goto("/");
    await expect.poll(() => server.sent.length).toBeGreaterThan(0);
    server.eraseStatus = 503;
    await nav(page).getByRole("button", { name: "Profile" }).click();
    await page.locator(".profile-footer").getByRole("button", { name: "Delete my walk history" }).click();
    await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
    const line = page.locator(".profile-feed > .plan-notice");
    await expect(line).toContainText("Your usage data couldn’t be deleted just now");
    expect(await page.evaluate(() => document.querySelector(".profile-page, html").scrollWidth <= innerWidth)).toBe(true);
    expect(await line.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(13);
    expect(await axe(page)).toEqual([]);
  });
});

test("K1 keyboard: Map key, the sheet's handle, See what’s sent, Close, then the list; on a walk's page, Close then the walk", async ({ page }) => {
  await usageServer(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect(notice(page).getByText(SENTENCE)).toBeVisible();
  const order = [];
  await page.locator("#sheet > .sheet-handle").focus();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Tab");
    order.push(await page.evaluate(() => { const el = document.activeElement; return { name: el.textContent.trim() || el.getAttribute("aria-label"),
      inNotice: Boolean(el.closest(".usage-notice")), inSheet: Boolean(el.closest("#sheet")) }; }));
  }
  expect(order[0]).toEqual(expect.objectContaining({ name: "See what’s sent", inNotice: true }));
  expect(order[1]).toEqual(expect.objectContaining({ name: "Close", inNotice: true }));
  expect(order[2]).toEqual(expect.objectContaining({ inNotice: false, inSheet: true }));
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  const handle = await page.evaluate(() => document.activeElement.matches("#sheet > .sheet-handle"));
  expect(handle).toBe(true);
  await page.keyboard.press("Shift+Tab");                                           // before the handle: the Map key (§3.1)
  expect(await page.evaluate(() => (document.activeElement.textContent + " " + (document.activeElement.getAttribute("aria-label") ?? "")).trim())).toMatch(/key/i);
});

for (const scheme of ["light", "dark"]) {
  test(`X1 the line on a walk's page, ${scheme}: axe finds nothing, and its links are 44px`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await usageServer(page);
    await page.goto("/?walk=esplanade-sunset-loop");
    await expect(notice(page).getByText(SENTENCE)).toBeVisible();
    await page.waitForTimeout(1200);                                                 // settled: the sheet's entrance has ended
    for (const button of await notice(page).getByRole("button").all()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect(await axe(page)).toEqual([]);
  });
  test(`X2 the delete line with both signed-in sentences, ${scheme}: axe finds nothing, focus on it, no check mark`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    const me = fakeUser("acct-1");
    const { server } = await usageServer(page, { account: me });
    await page.addInitScript(([key, session]) => { if (!sessionStorage.getItem("qa")) { sessionStorage.setItem("qa", "1"); localStorage.setItem(key, session);
      localStorage.setItem("rt2:analytics:told", "1"); localStorage.setItem("routable-profile", JSON.stringify({ owner: "acct-1", completions: [
      { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z", miles: 1.2, minutes: 30, stops: 3, path: [] }] })); } },
      [authKey, JSON.stringify(sessionFor(me))]);
    await page.goto("/");
    await expect.poll(() => server.sent.length).toBeGreaterThan(0);
    server.eraseStatus = 503;
    await nav(page).getByRole("button", { name: "Profile" }).click();
    await page.locator(".profile-footer").getByRole("button", { name: "Delete my walk history" }).click();
    await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
    const line = page.locator(".profile-feed > .plan-notice");
    await expect(line).toHaveText("Your walk history is deleted from your account and this browser. Your usage data couldn’t be deleted just now, so ontheway tries again whenever you’re signed in here.");
    await expect(line).toBeFocused();
    await expect(line.locator("svg")).toHaveCount(0);
    expect(await axe(page)).toEqual([]);
  });
}

// ---- an erase still owed, across accounts (analytics spec §3, "An erase the server didn't confirm") ---------------------------
test("E1 an account's erase that failed is never asked with another account's token, and goes first when that account is back", async ({ page }) => {
  test.setTimeout(150_000);
  const [a, b] = [fakeUser("acct-a"), fakeUser("acct-b")];
  let current = a;
  const usage = [];
  page.on("request", request => {
    if (!USAGE.test(request.url())) return;
    const token = request.headers().authorization?.replace(/^Bearer /, "") ?? "";
    usage.push({ path: new URL(request.url()).pathname, body: JSON.parse(request.postData() ?? "null"),
      who: token === "e2e-fake-publishable-key" ? "key" : JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString() || "{}").sub });
  });
  const { server } = await usageServer(page, { account: a });
  await page.route(/\/rest\/v1\/analytics_installs/, route => route.fulfill({ status: 201, body: "" }));
  // the fake signs in one account; this answers whichever the test is signing in now
  await page.route(/\/auth\/v1\/(token|user)/, route => route.fulfill({ status: 200, contentType: "application/json",
    body: JSON.stringify(/\/user$/.test(new URL(route.request().url()).pathname) ? current : sessionFor(current)) }));
  await page.addInitScript(([key, session]) => { if (!sessionStorage.getItem("qa")) { sessionStorage.setItem("qa", "1"); localStorage.setItem(key, session);
    localStorage.setItem("rt2:analytics:told", "1"); localStorage.setItem("routable-profile", JSON.stringify({ owner: "acct-a", completions: [
    { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z", miles: 1.2, minutes: 30, stops: 3, path: [] }] })); } },
    [authKey, JSON.stringify(sessionFor(a))]);
  await page.goto("/");
  await expect.poll(() => server.sent.length).toBeGreaterThan(0);
  server.eraseStatus = 503;
  await nav(page).getByRole("button", { name: "Profile" }).click();
  await page.locator(".profile-footer").getByRole("button", { name: "Delete my walk history" }).click();
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  await expect(page.locator(".profile-feed > .plan-notice")).toContainText("tries again whenever you’re signed in here");
  await page.getByRole("button", { name: "Sign out" }).click();                     // tried once more first, still 503
  const signIn = async user => {
    current = user;
    await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0, { timeout: 15_000 });
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByLabel("Email").fill(`${user.id}@example.test`);
    await page.getByLabel("Password").fill("test-password-1");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(nav(page).getByRole("button", { name: "Profile" })).toBeVisible({ timeout: 30_000 });   // the account's walks load first
  };
  server.eraseStatus = null;                                                         // the server is back
  await signIn(b);
  await page.locator(".route-card").first().click();
  await expect.poll(async () => { await flushNow(page); return usage.some(request => request.path.endsWith("log_events") && request.who === "acct-b"); }).toBe(true);
  expect(usage.filter(request => /forget_my_analytics$/.test(request.path) && request.who === "acct-b")).toEqual([]);   // never as B
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("rt2:analytics:forget")))).toEqual([expect.objectContaining({ who: "acct-a" })]);
  await page.getByRole("button", { name: "All walks" }).click();
  await nav(page).getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  const before = usage.length;
  await signIn(a);
  await page.locator(".route-card").first().click();
  await expect.poll(async () => { await flushNow(page); return usage.slice(before).some(request => request.path.endsWith("log_events") && request.who === "acct-a"); }).toBe(true);
  const after = usage.slice(before);
  const eraseAt = after.findIndex(request => /forget_my_analytics$/.test(request.path) && request.who === "acct-a");
  const firstA = after.findIndex(request => request.path.endsWith("log_events") && request.who === "acct-a");
  expect(eraseAt).toBeGreaterThanOrEqual(0);
  expect(eraseAt).toBeLessThan(firstA);                                              // the erase first, then A's usage data
  expect(after[eraseAt].body).toEqual({ p_install: await page.evaluate(() => localStorage.getItem("rt2:install")) });
  expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:forget"))).toBeNull();
});

// ---- acceptance criteria the engineer's spec covers only in part ---------------------------------------------------------------
const twelve = Array.from({ length: 12 }, (_, n) => ({ id: `done-${n}`, walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay",
  completedAt: `2026-12-${String(n + 1).padStart(2, "0")}T17:00:00.000Z`, miles: 1.2, minutes: 30, stops: 3, path: [] }));

test("AC-19 with 12 walks: one closed Usage data row right after Appearance, showing its value", async ({ page }) => {
  await usageServer(page);
  await alreadyTold(page);
  await page.addInitScript(walks => { if (!localStorage.getItem("routable-profile")) localStorage.setItem("routable-profile", JSON.stringify({ completions: walks })); }, twelve);
  await page.goto("/");
  await nav(page).getByRole("button", { name: "Profile" }).click();
  const row = page.locator("details.usage");
  await expect(row).toHaveCount(1);
  await expect(row).not.toHaveAttribute("open");
  expect(await row.evaluate(element => element.previousElementSibling?.matches("fieldset.theme-choice"))).toBe(true);
  await expect(row.locator("> summary")).toHaveText("Usage dataOn");
  await expect(row.locator("> summary")).toBeInViewport();                         // on Profile's first screen, as Appearance is
});

test("AC-7 seen on the list, a walk opened and closed: the line is gone, and the cards are where they'd be without it", async ({ browser }) => {
  const firstCard = async told => {
    const context = await browser.newContext({ ...usagePage, launchOptions: undefined, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.clock.setFixedTime(PAGE_NOW);
    await page.route(/supabase\.(co|invalid)/, route => route.abort());
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
    await usageServer(page);
    await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
    if (told) await alreadyTold(page);
    await page.goto("/");
    if (!told) await expect.poll(() => page.evaluate(() => localStorage.getItem("rt2:analytics:told")), { timeout: 4000 }).toBe("1");
    await page.locator(".route-card").filter({ hasText: "Esplanade Sunset Loop" }).click();
    await page.getByRole("button", { name: "All walks" }).click();
    await expect(page.locator("#what-now-title")).toBeVisible();
    await page.waitForTimeout(600);
    await expect(page.locator(".usage-notice")).toHaveCount(0);
    const y = await page.locator(".route-card").first().evaluate(element => element.getBoundingClientRect().top + scrollY);
    await context.close();
    return y;
  };
  expect(Math.abs(await firstCard(false) - await firstCard(true))).toBeLessThanOrEqual(1);
});

test.describe("AC-11 at 320×568 with 200% text", () => {
  test.use({ viewport: { width: 320, height: 568 } });
  test("See what’s sent: the row open, focus on it, the whole state sentence above the tabs", async ({ page }) => {
    await usageServer(page);
    await page.addInitScript(() => { localStorage.setItem("routable-guest-mode", "1");                 // past Welcome (D2)
      document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "200%"; }); });
    await page.goto("/");
    await notice(page).getByRole("button", { name: "See what’s sent" }).click();
    const row = page.locator("details.usage");
    await expect(row).toHaveAttribute("open", "");
    await expect(row.locator("> summary")).toBeFocused();
    await page.waitForTimeout(400);
    const [box, bar] = [await row.locator(".usage-state").boundingBox(), await nav(page).boundingBox()];
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1);
  });
});
