// QA, R11 (docs/reviews/2026-12-20-qa-analytics.md): a build without NEXT_PUBLIC_ANALYTICS=on (playwright.config.mjs's
// first server), opened at ontheway.one's own name by a browser that doesn't say it's automated, so the build flag is the
// only thing keeping usage data off. The journeys e2e/analytics-live-off.spec.mjs doesn't walk: a share link, the Profile
// row and its tester code, Delete my walk history, signing in and out. Mock Google, fake Supabase: every result is "mocked".
import { fakeSupabase, fakeUser } from "./fake-supabase.mjs";
import { expect, test } from "./test.mjs";

const OFF_PORT = Number(process.env.E2E_PORT ?? 3197);
const OFF_LIVE = `http://ontheway.one:${OFF_PORT}`;
test.use({ baseURL: OFF_LIVE, timezoneId: "America/New_York", serviceWorkers: "block",
  launchOptions: { channel: "chromium", args: ["--host-resolver-rules=MAP ontheway.one 127.0.0.1", `--unsafely-treat-insecure-origin-as-secure=${OFF_LIVE}`] } });

const USAGE = /\/rest\/v1\/(rpc\/(log_events|forget_my_analytics)|analytics_installs)/;
const SHARE = "8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11";
const SHARED = { id: SHARE, title: "Harbor afternoon", area: "Downtown", minutes: 25,
  stops: [{ placeId: "ChIJszVjRqJw44kR4cN4jvmDeEg", name: "Long Wharf", point: [42.3601, -71.0505] },
    { placeId: "ChIJPw35rvp544kRmrF_tPSFoiI", name: "Christopher Columbus Park", point: [42.3615, -71.051] }] };

test("F1 analytics-off build: a share link, the Profile row and a tester code, Delete my walk history, sign in and out: no usage request, nothing kept", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  const asked = [];
  page.on("request", request => { if (USAGE.test(request.url())) asked.push(new URL(request.url()).pathname); });
  await fakeSupabase(page, { account: fakeUser("acct-1"), rpcs: { walk_share_by_link: ({ share_id }) => share_id === SHARE ? [SHARED] : [] } });
  await page.addInitScript(() => { if (!sessionStorage.getItem("qa")) { sessionStorage.setItem("qa", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions: [
    { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z", miles: 1.2, minutes: 30, stops: 3, path: [] }] })); } });
  await page.goto(`/?share=${SHARE}&tester=abcdefghij`);
  await expect(page.locator("#walk-title")).toHaveText("Harbor afternoon");
  await page.waitForTimeout(1300);
  await expect(page.locator(".usage-notice")).toHaveCount(0);                     // no line where nothing is sent
  await page.getByRole("button", { name: "All walks" }).click();
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  await nav.getByRole("button", { name: "Settings" }).click();
  const row = page.locator("details.usage");
  await expect(row.locator("> summary .usage-value")).toHaveText("Not sent");
  await row.locator("> summary").click();
  await expect(row.locator(".usage-state")).toHaveText("No usage data is sent from this browser, whatever you choose here.");
  await expect(row.locator(".usage-body")).not.toContainText("usage data sent about you");   // W-5: none was sent, so none to delete
  await row.getByRole("group", { name: "Usage data" }).getByRole("button", { name: "Off", exact: true }).click();
  await expect(row.locator("> summary .usage-value")).toHaveText("Off");
  await row.locator(".usage-code > summary").click();
  await row.getByLabel("Your code").fill("klmnopqrst");
  await row.getByLabel("Your code").press("Enter");
  await expect(row.locator(".usage-code")).toContainText("No usage data is sent from this browser, so your code isn’t being used.");
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  await expect(page.locator(".settings-page .plan-notice")).toHaveText("Your walk history is deleted from this browser.");
  await page.getByRole("button", { name: "Sign in or create an account" }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill("acct-1@example.test");
  await page.getByLabel("Password").fill("test-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(nav.getByRole("button", { name: "Settings" })).toBeVisible({ timeout: 15_000 });
  await nav.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign out", exact: true })).toHaveCount(0);
  await page.evaluate(() => { window.dispatchEvent(new Event("online")); window.dispatchEvent(new Event("pagehide")); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForTimeout(800);
  expect(asked).toEqual([]);
  expect(await page.evaluate(() => [localStorage.getItem("rt2:analytics:q"), localStorage.getItem("rt2:install"), localStorage.getItem("rt2:analytics:forget")]))
    .toEqual([null, null, null]);
});

// Decision 1 (20 Dec): on a build that sends no usage data, a signed-in history delete still asks the erase, once; the
// confirm says nothing about usage data. The erase answering (200), and failing (503), each through a reload.
const WALKED = { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z",
  miles: 1.2, minutes: 30, stops: 3, path: [] };
for (const [status, label] of [[200, "answers"], [503, "fails"]]) {
  test(`F2 analytics-off build, signed in, the erase ${label}: the confirm has no usage-data sentence; the erase is asked ${status === 200 ? "once and never again" : "again later, as the same account"}; nothing else goes`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
    const { authKey, sessionFor } = await import("./fake-supabase.mjs");
    const me = fakeUser("acct-1"), erases = [], other = [];
    await fakeSupabase(page, { account: me });
    page.on("request", request => { if (/log_events|analytics_installs/.test(request.url())) other.push(request.url()); });
    await page.route(/\/rest\/v1\/rpc\/forget_my_analytics$/, route => {
      erases.push({ body: route.request().postDataJSON(), auth: route.request().headers().authorization ?? "" });
      return route.fulfill({ status, contentType: "application/json", body: status === 200 ? "0" : "{}" });
    });
    await page.addInitScript(([key, session, profile]) => { if (sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", "1");
      localStorage.setItem(key, session); localStorage.setItem("routable-profile", profile); },
    [authKey, JSON.stringify(sessionFor(me)), JSON.stringify({ owner: me.id, completions: [WALKED] })]);
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Primary navigation" });
    await nav.getByRole("button", { name: "Settings" }).click();
    await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
    const confirm = page.getByRole("group", { name: "Delete my walk history" });
    await expect(confirm).toContainText("Walks you shared stop showing for everyone. It can’t be undone.");
    await expect(confirm).not.toContainText("usage data");
    await confirm.getByRole("button", { name: "Delete my walk history" }).click();
    const line = page.locator(".settings-page .plan-notice");
    await expect(line).toContainText("Your walk history is deleted from your account and this browser.");
    expect(erases).toHaveLength(1);
    await page.waitForTimeout(1200);   // the erase has answered: on this build nothing about usage data joins the line (N3, decided)
    await expect(line).toHaveText("Your walk history is deleted from your account and this browser.");
    expect(erases[0].body).toEqual({ p_install: null });
    expect(erases[0].auth).not.toMatch(/e2e-fake-publishable-key$/);                // the account's own token
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.reload();
    await expect(nav.getByRole("button", { name: "Settings" })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForTimeout(1500);
    const owed = await page.evaluate(() => localStorage.getItem("rt2:analytics:forget"));
    if (status === 200) {
      expect(erases).toHaveLength(1);
      expect(owed).toBeNull();
    } else {
      expect(erases.length).toBeGreaterThan(1);                                      // asked again, at the start or online
      expect(erases.every(erase => erase.auth === erases[0].auth && erase.body.p_install === null)).toBe(true);
      expect(JSON.parse(owed)).toEqual([expect.objectContaining({ who: "acct-1" })]);
    }
    expect(other).toEqual([]);
  });
}
