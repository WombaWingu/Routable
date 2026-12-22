import { test, expect, readable } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
// Links at load (review 2026-12-19: D3, N5). Your own walk's page has its id in the address bar, so a reload reopens it;
// a friend's link that can't open never hides the walk you're on.
test.use({ viewport: { width: 390, height: 844 } });

const stops = [{ id: "a", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] }, { id: "b", placeId: "pb", name: "Paul Revere Mall", point: [42.3657, -71.0526] }];
const seed = (page, profile, session = null) => page.addInitScript(([stored, walking]) => {
  if (sessionStorage.getItem("seeded")) return; // a reload keeps what the app wrote since
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("routable-guest-mode", "1");
  localStorage.setItem("routable-profile", JSON.stringify(stored));
  if (walking) localStorage.setItem("routable.walkSession.v1.guest", JSON.stringify({ ...walking, at: Date.now() }));
}, [profile, session]);

test("D3: a reload on a friend's walk you saved for later opens it again", async ({ page }) => {
  await seed(page, { customWalks: [{ id: "saved:8a6f", title: "Harbor afternoon", area: "Downtown", category: "Custom walk", symbol: "route",
    description: "Saved from a shared link.", stops, path: stops.map(stop => stop.point) }] });
  await page.goto("/");
  await page.getByRole("button", { name: /^Harbor afternoon/ }).first().click();
  await expect(page).toHaveURL(/[?&]walk=saved(%3A|:)8a6f/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Harbor afternoon" }).first()).toBeVisible();
  await expect(page.getByText("That walk link doesn’t match any walk")).toHaveCount(0);
});

const SHARE = "8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11";
const inProgress = { walkId: "freedom-trail-lite", step: 1, arrived: false, skipped: [], run: null };
const suggested = { walkId: "preview:common", step: 1, arrived: false, skipped: [], run: null,
  walk: { id: "preview:common", title: "Common to the Wharf", area: "Downtown", category: "Suggested walk", symbol: "route", description: "", stops } };
for (const why of ["stopped", "failing"]) {
  for (const [what, session, title] of [["a catalogue walk", inProgress, "Freedom Trail Lite"], ["a suggested walk", suggested, "Common to the Wharf"]]) {
    test(`N5: a ${why} share link opened mid-walk still offers ${what} in progress`, async ({ page }) => {
      await fakeSupabase(page, { rpcs: { walk_share_by_link: () => [] } }); // stopped: the share comes back empty
      if (why === "failing") await page.route(/walk_share_by_link/, route => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
      await seed(page, {}, session);
      await page.goto(`/?share=${SHARE}`);
      await expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible();
      await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();
    });
  }
}

// D6 (QA pass 3): signed in on a fresh browser, your own walk is only in the account until the first pull lands. Its
// address waits for that pull before saying it doesn't match; a pull that fails still gets an answer.
const own = { id: "custom:1", title: "Harbor", area: "Your walk", category: "Custom walk", symbol: "route", outingId: "row-1", description: "x", stops, path: stops.map(stop => stop.point) };
async function freshSignedIn(page) {
  const me = fakeUser("acct-1");
  const sb = await fakeSupabase(page, { account: me });
  sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  sb.db.activities.push({ id: "row-1", user_id: "acct-1", name: "Harbor", status: "planned" });
  await page.addInitScript(([key, session]) => { localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0"); },
    [authKey, JSON.stringify(sessionFor(me))]); // nothing else in this browser
  return sb;
}
for (const delay of [0, 1500]) {
  test(`D6: your own walk's address opens on a fresh browser once the account's walks arrive (pull after ${delay} ms)`, async ({ page }) => {
    const sb = await freshSignedIn(page);
    sb.db.profile_state.push({ user_id: "acct-1", data: { customWalks: [own] } });
    if (delay) await page.route(/\/rest\/v1\/profile_state/, async route => {
      if (route.request().method() === "GET") await new Promise(done => setTimeout(done, delay));
      await route.fallback();
    });
    await page.goto("/?walk=custom:1");
    await expect(page.getByRole("heading", { name: "Harbor" }).first()).toBeVisible({ timeout: delay + 5000 });
    await expect(page.locator("#sheet .plan-bar .plan-primary")).toHaveText("Start walk");
    await expect(page.getByText("That walk link doesn’t match any walk")).toHaveCount(0);
  });
}
test("D6: a fresh browser whose account doesn't have that walk still says so", async ({ page }) => {
  const sb = await freshSignedIn(page);
  sb.db.profile_state.push({ user_id: "acct-1", data: { customWalks: [own] } });
  await page.goto("/?walk=custom:2");
  const answer = page.getByText("That walk link doesn’t match any walk, so here are all of them.");
  await expect(answer).toBeVisible();
  await expect.poll(() => readable(answer)).toBe(true);
});
test("D6: when the account can't be reached, the address still gets an answer", async ({ page }) => {
  test.setTimeout(45_000);
  await freshSignedIn(page);
  await page.route(/\/rest\/v1\/profile_state/, route => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await page.goto("/?walk=custom:1");
  await expect(page.getByText("That walk link doesn’t match any walk, so here are all of them.")).toBeVisible({ timeout: 20_000 });
});

// Seen in a full run under load: a share link that failed before the walks finished loading lost its line, because
// the walks arriving cleared the list's status.
test("a link's failure line stays when the walks finish loading after it", async ({ page }) => {
  let release;
  const loaded = new Promise(done => { release = done; });
  await page.route("**/routes.json", async route => { await loaded; await route.fallback(); });
  await page.goto(`/?share=${SHARE}`); // the share can't load (no Supabase answers it)
  await expect(page.getByText("Couldn’t open that walk link. Here are all the walks.")).toBeVisible();
  release();
  await expect(page.getByRole("heading", { name: /Walks in Boston/ })).toContainText(/\d+ walks/);
  await page.waitForTimeout(300);
  await expect(page.getByText("Couldn’t open that walk link. Here are all the walks.")).toBeVisible();
});

// The cause of S3's rare failure (e2e/analytics-review.spec.mjs): the list started with the two built-in walks, which the
// real walks replaced. One opened, or started, in those first seconds on a slow phone was gone when they arrived.
test("until the walks load there's none to open, and nothing says there are none; if they can't load, the built-in ones show", async ({ page }) => {
  let answer;
  const held = new Promise(done => { answer = done; });
  await page.route("**/routes.json", async route => { await held; await route.abort(); });
  await page.addInitScript(() => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ favorites: ["freedom-trail-lite"] })); });
  await page.goto("/");
  await expect(page.getByText("Loading premade walks…")).toBeVisible();
  await expect(page.locator(".route-card, .right-now-list li")).toHaveCount(0);
  const says = page.locator("#more-walks, .route-empty");   // the closed Filters panel has a count of its own
  await expect(says).toHaveText(["Walks in Boston"]);
  await page.getByRole("button", { name: /^Favorites only/ }).click();
  await expect(says).toHaveText(["Favorites"]);   // there's one, still loading: not "No favorites yet"
  await page.getByRole("button", { name: /^Favorites only/ }).click();
  answer();
  await expect(page.locator("#sheet")).toContainText("Showing built-in walks.");
  await expect(page.locator(".route-card")).toHaveCount(2);
});

// L1 (re-check of pass 4): while a slow account was still bringing your walk, nothing said a link was pending, and when
// it came the walk took over from whatever you'd opened or started meanwhile. The account's answer is held back here
// until the test lets it go, so "slow" never depends on a timer.
async function slowAccountLink(page) {
  const sb = await freshSignedIn(page);
  sb.db.profile_state.push({ user_id: "acct-1", data: { customWalks: [own] } });
  let answer;
  const held = new Promise(done => { answer = done; });
  await page.route(/\/rest\/v1\/profile_state/, async route => { await held; await route.fallback(); });
  await page.goto("/?walk=custom:1");
  await expect(page.getByRole("heading", { name: /Walks in Boston/ })).toContainText(/\d+ walks/);
  return async () => { // the account answers, and its walk is here
    answer();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile") ?? "{}").customWalks?.length ?? 0)).toBe(1);
  };
}
const waitingLine = page => page.getByRole("status").filter({ hasText: "Opening your walk link…" });

for (const [w, h, text] of [[390, 844, 100], [320, 568, 200]]) test(`L1: a link waiting for the account says so where it can be read, then opens your walk (${w} wide, ${text}% text)`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  const arrive = await slowAccountLink(page);
  if (text !== 100) await page.addStyleTag({ content: `html { font-size: ${text}% !important; }` });
  await expect.poll(() => readable(waitingLine(page))).toBe(true); // not under the tab bar
  await arrive();
  await expect(page.locator("#walk-title")).toHaveText("Harbor");
  await expect(waitingLine(page)).toHaveCount(0);
});

const esplanade = page => page.locator("#sheet").getByRole("button", { name: /^Esplanade Sunset Loop Esplanade/ }).first().click();
const meanwhile = {
  "opened another walk": { go: esplanade, still: page => expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop") },
  "started another walk": { go: async page => { await esplanade(page); await page.getByRole("button", { name: /^Start (walk|now)$/ }).click(); },
    still: async page => {
      await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
      await expect(page.getByText("Your walk is still on")).toHaveCount(0);
    } },
  "opened Profile": { go: page => page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click(),
    still: page => expect(page.getByRole("dialog", { name: "Pat" })).toBeVisible() },
  "started a search": { go: page => page.getByRole("searchbox").first().fill("harbor"),
    still: page => expect(page.getByRole("searchbox").first()).toHaveValue("harbor") },
};
for (const [what, { go, still }] of Object.entries(meanwhile)) {
  test(`L1: having ${what} while the link waited, you stay there when the account answers`, async ({ page }) => {
    const arrive = await slowAccountLink(page);
    await go(page);
    await still(page);
    await arrive();
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))); // what the answer changes has rendered
    await still(page);
    await expect(page.getByRole("heading", { name: "Harbor", exact: true })).toHaveCount(0);
    await expect(waitingLine(page)).toHaveCount(0);
    await expect(page).not.toHaveURL(/walk=custom/);
  });
}
