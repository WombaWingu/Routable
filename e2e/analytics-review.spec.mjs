// The critical review's and QA's analytics findings, fixed (docs/reviews/2026-12-20-analytics-wiring-review.md M1, M2, S1,
// S2, S3, C7; docs/reviews/2026-12-20-qa-analytics.md D1 to D5) and the user's decisions of 20 Dec (decision 28). On the
// server built with usage data on, opened as ontheway.one on this machine (e2e/usage.mjs): mock Google, a fake Supabase
// answered on the page, nothing leaves the machine.
import { authKey, fakeUser, sessionFor } from "./fake-supabase.mjs";
import { PAGE_NOW } from "./test.mjs";
import { alreadyTold, expect, test, usagePage, usageServer } from "./usage.mjs";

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
  await nav(page).getByRole("button", { name: "Profile" }).click();
  await page.locator(".profile-footer").getByRole("button", { name: "Delete my walk history" }).click();
  const confirm = page.getByRole("group", { name: "Delete my walk history" });
  await expect(confirm).toContainText("It also deletes the usage data sent about you so far.");   // this build sends usage data
  await confirm.getByRole("button", { name: "Delete my walk history" }).click();
  const line = page.locator(".profile-feed > .plan-notice");
  await expect(line).toHaveText("Your walk history is deleted from your account and this browser.");
  for (let i = 0; i < 3; i++) await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.reload();
  await expect(nav(page).getByRole("button", { name: "Profile" })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(500);
  expect(asked).toHaveLength(1);
  expect(await page.evaluate(() => localStorage.getItem("rt2:analytics:forget"))).toBeNull();
});
