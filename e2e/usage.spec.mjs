// Usage data as production sends it (docs/plan/2026-12-20-analytics-wiring.md; docs/designs/2026-12-20-analytics-screens.md),
// on the server built with NEXT_PUBLIC_ANALYTICS=on, opened as ontheway.one on this machine (e2e/usage.mjs). Nothing
// leaves the machine: every Supabase request is answered on the page.
import { authKey, fakeUser, sessionFor } from "./fake-supabase.mjs";
import { alreadyTold, expect, test, usagePage, usageServer } from "./usage.mjs";

test.use(usagePage);

// ---- commit 3: the app open, the link flags, signing in and out --------------------------------------------------------------
test("the app open goes once, with the link's tester code and team flag, which leave the address bar", async ({ page }) => {
  const { server, names } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?tester=abcdefghij&internal=1");
  await expect(page.getByRole("button", { name: "See the walks" })).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  await expect.poll(names).toEqual(expect.arrayContaining(["app_opened", "tester_code_entered"]));
  await page.waitForTimeout(500);
  expect(names().filter(name => name === "app_opened")).toHaveLength(1);   // React runs the first effect twice in development
  const opened = server.sent.find(event => event.name === "app_opened");
  expect([opened.props.entry, opened.props.first_on_device, opened.tester, opened.internal]).toEqual(["direct", true, "abcdefghij", true]);
  expect(server.sent.find(event => event.name === "tester_code_entered").props).toEqual({ via: "link" });
});

test("a walk link is a share_link app open", async ({ page }) => {
  const { server, names } = await usageServer(page);
  await alreadyTold(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop");
  await expect.poll(names).toContain("app_opened");
  expect(server.sent.find(event => event.name === "app_opened").props.entry).toBe("share_link");
});

test("signing in: what waited goes first as a visitor's, then this browser is linked to the account once", async ({ page }) => {
  const me = fakeUser("acct-1");
  const sb = await usageServer(page, { account: me });
  await alreadyTold(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill("acct-1@example.test");
  await page.getByLabel("Password").fill("test-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Profile" })).toBeVisible();
  await expect.poll(() => sb.log.filter(entry => entry.path === "/rest/v1/analytics_installs" && entry.method === "POST").length).toBe(1);
  expect(sb.server.calls[0]).toEqual({ names: ["app_opened"], withKey: true });   // never under the account (F34)
});

test("signing out: the queue goes under the session first; the tester code goes, the switch and the line stay as they were", async ({ page }) => {
  const me = fakeUser("acct-1");
  const sb = await usageServer(page, { account: me });
  await alreadyTold(page);
  await page.addInitScript(([key, session]) => {
    if (sessionStorage.getItem("e2e-started")) return;
    sessionStorage.setItem("e2e-started", "1");
    localStorage.setItem(key, session);
    localStorage.setItem("rt2:tester", "abcdefghij");
    localStorage.setItem("rt2:analytics:forget", JSON.stringify([{ id: "x", who: "someone-else", install: null }]));
  }, [authKey, JSON.stringify(sessionFor(me))]);
  await page.goto("/");
  await page.getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "See the walks" })).toBeVisible();
  const kept = await page.evaluate(() => ["rt2:tester", "rt2:analytics:told", "rt2:analytics:forget"].map(key => localStorage.getItem(key)));
  expect(kept[0]).toBeNull();
  expect(kept.slice(1)).toEqual(["1", expect.stringContaining("someone-else")]);
  expect(sb.server.sent.map(event => event.name)).toEqual(expect.arrayContaining(["signout_started"]));
});

// ---- commit 4: "Delete my walk history" takes the usage data too (screens spec §1, §3.4; AC-36, AC-41 to AC-46) ------------
const DONE = { guest: "Your walk history is deleted from this browser.", account: "Your walk history is deleted from your account and this browser." };
const OWED = { guest: "Your usage data couldn’t be deleted just now, so ontheway tries again whenever it’s open here.",
  account: "Your usage data couldn’t be deleted just now, so ontheway tries again whenever you’re signed in here." };
const walked = { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z",
  miles: 1.2, minutes: 30, stops: 3, path: [] };
/** A browser with one finished walk (a guest's, or the account's when `me` is given) whose usage data has been sent. */
async function withHistory(page, me = null) {
  await page.addInitScript(([key, session, profile]) => {
    if (sessionStorage.getItem("e2e-seeded")) return;
    sessionStorage.setItem("e2e-seeded", "1");
    if (session) localStorage.setItem(key, session);
    localStorage.setItem("routable-profile", profile);
    localStorage.setItem("rt2:analytics:told", "1");
  }, [authKey, me ? JSON.stringify(sessionFor(me)) : null, JSON.stringify({ completions: [walked], ...(me ? { owner: me.id } : {}) })]);
}
async function deleteHistory(page) {
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
  await page.locator(".profile-footer").getByRole("button", { name: "Delete my walk history" }).click();
  const confirm = page.getByRole("group", { name: "Delete my walk history" });
  await expect(confirm).toContainText("It also deletes the usage data sent about you so far. It can’t be undone."); // AC-36
  await confirm.getByRole("button", { name: "Delete my walk history" }).click();
}
const line = page => page.locator(".profile-feed > .plan-notice");

test("AC-42: a guest's delete the server confirms: the first sentence alone, with its check mark, and focus on it", async ({ page }) => {
  const { server, names } = await usageServer(page);
  await withHistory(page);
  await page.goto("/");
  await expect.poll(names).toContain("app_opened");
  await deleteHistory(page);
  await expect(line(page)).toHaveText(DONE.guest);
  await expect(line(page)).toHaveAttribute("role", "status");
  await expect(line(page).locator("svg")).toHaveCount(1);
  await expect(line(page)).toBeFocused();
  expect(server.erases).toHaveLength(1);
  expect(server.erases[0].p_install).toBe(await page.evaluate(() => localStorage.getItem("rt2:install")));
});

test("AC-41, AC-44, AC-45: the erase doesn't answer: the walks go, the first sentence is up within a second, the second joins when it fails, and nothing comes back", async ({ page }) => {
  const { server, names } = await usageServer(page);
  await withHistory(page);
  await page.goto("/");
  await expect.poll(names).toContain("app_opened");
  let answer;
  server.eraseHang = new Promise(resolve => { answer = resolve; });
  await deleteHistory(page);
  await expect(line(page)).toHaveText(DONE.guest, { timeout: 1500 });       // AC-44: it can't wait for the erase
  await expect(page.locator(".profile-feed .feed-empty")).toBeVisible();
  await expect(line(page)).toBeFocused();
  server.eraseStatus = 503; answer();
  await expect(line(page)).toHaveText(`${DONE.guest} ${OWED.guest}`);       // AC-41
  await expect(line(page).locator("svg")).toHaveCount(0);
  await expect(line(page).locator("button")).toHaveCount(0);
  await expect(line(page)).toBeFocused();                                   // AC-44: focus stays where it is
  await expect(line(page)).toBeInViewport();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:forget") ?? "[]").length)).toBe(1);
  server.eraseStatus = null;                                                // AC-45: the retry gets through while it's up
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => server.erases.length).toBe(2);
  await expect(line(page)).toHaveText(`${DONE.guest} ${OWED.guest}`);
  await page.getByRole("button", { name: "Map" }).first().click();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
  await expect(line(page)).toHaveCount(0);
});

test("AC-43: signed in, the walks go and forget_my_analytics answers 503: both signed-in sentences", async ({ page }) => {
  const me = fakeUser("acct-1");
  const { server, names } = await usageServer(page, { account: me });
  await withHistory(page, me);
  await page.goto("/");
  await expect.poll(names).toContain("app_opened");
  server.eraseStatus = 503;
  await deleteHistory(page);
  await expect(line(page)).toHaveText(`${DONE.account} ${OWED.account}`);
  await expect(line(page)).toBeFocused();
});

test("AC-46: the walks themselves can't be deleted: nothing is, today's error shows, and this line doesn't", async ({ page }) => {
  const me = fakeUser("acct-1");
  const { server, names } = await usageServer(page, { account: me });
  await withHistory(page, me);
  await page.goto("/");
  await expect.poll(names).toContain("app_opened");
  await page.route(/\/rest\/v1\/walk_events/, route => route.abort("internetdisconnected"));
  await deleteHistory(page);
  await expect(page.locator(".profile-footer [role=alert]")).toHaveText("Couldn’t delete your history from your account, so nothing was deleted. Try again.");
  await expect(line(page)).toHaveCount(0);
  expect(server.erases).toHaveLength(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")).completions.length)).toBe(1);
});
