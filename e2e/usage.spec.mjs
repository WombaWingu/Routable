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
