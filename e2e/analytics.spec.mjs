// Usage data in a build without NEXT_PUBLIC_ANALYTICS=on, as every dev, preview and e2e build is (playwright.config.mjs's
// first server): nothing is ever sent (docs/designs/2026-12-19-p0-analytics-foundation.md §5). The build that sends is
// e2e/usage.spec.mjs's.
import { authKey, fakeSupabase, fakeUser, openAsAccount, sessionFor } from "./fake-supabase.mjs";
import { expect, test } from "./test.mjs";

const USAGE = /\/rest\/v1\/(rpc\/(log_events|forget_my_analytics)|analytics_installs)/;
const watch = page => { const asked = []; page.on("request", request => { if (USAGE.test(request.url())) asked.push(request.url()); }); return asked; };

test("the link's tester code and team flag are kept and leave the address bar, and nothing is sent", async ({ page }) => {
  const asked = watch(page);
  await page.goto("/?tester=abcdefghij&internal=1");
  await expect(page.getByRole("button", { name: "See the walks" })).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  expect(await page.evaluate(() => [localStorage.getItem("rt2:tester"), localStorage.getItem("rt2:internal")])).toEqual(["abcdefghij", "1"]);
  expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:q"))).toBeNull();
  expect(asked).toEqual([]);
});

test("AC-42: in a browser that never sent anything, a delete says the first sentence alone, with its check mark", async ({ page }) => {
  const asked = watch(page);
  await page.addInitScript(() => { if (!localStorage.getItem("routable-profile")) localStorage.setItem("routable-profile", JSON.stringify({ completions: [
    { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z", miles: 1.2, minutes: 30, stops: 3, path: [] }] })); });
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  const line = page.locator(".settings-page .plan-notice");
  await expect(line).toHaveText("Your walk history is deleted from this browser.");
  await expect(line.locator("svg")).toHaveCount(1);
  await expect(line).toBeFocused();
  expect(asked).toEqual([]);
});

test("fault 1: a guest whose session can't be read gets a failed delete, never a walk log left on the server without a word", async ({ page }) => {
  test.setTimeout(90_000);   // supabase-js retries the refresh for up to 30 s before getSession answers with its error
  const guest = { id: "guest-1", aud: "authenticated", role: "authenticated", is_anonymous: true, app_metadata: { provider: "anonymous" }, user_metadata: {} };
  await page.route(/\/auth\/v1\/token/, route => route.abort("internetdisconnected"));   // its expired token can't be refreshed
  await page.addInitScript(([key, session]) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(key, session);
    localStorage.setItem("routable-profile", JSON.stringify({ completions: [{ id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop",
      area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z", miles: 1.2, minutes: 30, stops: 3, path: [] }] }));
  }, [authKey, JSON.stringify({ access_token: "x.eyJleHAiOjF9.y", token_type: "bearer", expires_in: 1, expires_at: 1, refresh_token: "r", user: guest })]);
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  await expect(page.locator(".settings-page [role=alert]")).toHaveText("Couldn’t delete your walk history, so nothing was deleted. Try again.", { timeout: 70_000 });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")).completions.length)).toBe(1);
});

test("AC-26: on localhost the row says Not sent, whatever you choose, and nothing is sent", async ({ page }) => {
  const asked = watch(page);
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings" }).click();
  const row = page.locator("details.usage");
  await expect(row.locator("> summary .usage-value")).toHaveText("Not sent");
  await row.locator("> summary").click();
  await expect(row.locator(".usage-state")).toHaveText("No usage data is sent from this browser, whatever you choose here.");
  await expect(page.locator(".usage-notice")).toHaveCount(0);
  expect(asked).toEqual([]);
});

// Usage data is mentioned only when the build sends it (the user's decision, 20 Dec; review W-5, QA N3). The erase is still
// asked on this build (decision 1), but nothing on screen says usage data was sent.
const WALKED = { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Back Bay", completedAt: "2026-12-12T17:00:00.000Z",
  miles: 1.2, minutes: 30, stops: 3, path: [] };
test("W-5: on a build that sends no usage data, the Usage row doesn't say the delete takes usage data too", async ({ page }) => {
  await page.addInitScript(profile => { if (!localStorage.getItem("routable-profile")) localStorage.setItem("routable-profile", profile); },
    JSON.stringify({ completions: [WALKED] }));
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings" }).click();
  await expect(page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" })).toBeVisible();
  await page.locator("details.usage > summary").click();
  await expect(page.locator(".usage-state")).toHaveText("No usage data is sent from this browser, whatever you choose here.");
  await expect(page.locator(".usage-body")).not.toContainText("Delete my walk history");
});

test("N3: on a build that sends no usage data, an erase that fails leaves the done line alone: no usage-data sentence, and it's still asked again", async ({ page }) => {
  const me = fakeUser("acct-n3"), erases = [];
  await fakeSupabase(page, { account: me });
  await page.route(/\/rest\/v1\/rpc\/forget_my_analytics$/, route => { erases.push(route.request().postDataJSON());
    return route.fulfill({ status: 503, contentType: "application/json", body: "{}" }); });
  await page.addInitScript(([key, session, profile]) => { if (sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", "1");
    localStorage.setItem("routable-guest-mode", "0"); // as signing in leaves it; without it the taps can land while the app still takes them for a guest
    localStorage.setItem(key, session); localStorage.setItem("routable-profile", profile); },
  [authKey, JSON.stringify(sessionFor(me)), JSON.stringify({ owner: me.id, completions: [WALKED] })]);
  await openAsAccount(page);
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings" }).click();
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  await expect.poll(() => erases.length).toBe(1);
  const line = page.locator(".settings-page .plan-notice");
  await expect(line).toHaveText("Your walk history is deleted from your account and this browser.");
  await page.waitForTimeout(1500);                                         // the erase has answered: nothing joins the line
  await expect(line).toHaveText("Your walk history is deleted from your account and this browser.");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rt2:analytics:forget") ?? "[]").length)).toBe(1);
});
