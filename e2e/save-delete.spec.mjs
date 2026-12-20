import { test, expect, readable } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
// Save walk and Delete walk against an in-memory Supabase (M2, review 2026-12-19): a walk is only ever tied to a row
// that this save made, and "Walk saved." only shows when a row was made.

const SAVED = /Walk saved|Saved in this browser only|already have/;
async function modifyAndSave(page) {
  await page.getByRole("button", { name: "Modify" }).click();
  await page.getByRole("button", { name: "Remove Public Garden" }).click();
  await page.locator("#sheet .plan-bar button").last().click();
  const message = page.getByText(SAVED).first();
  await message.waitFor();
  return message.textContent();
}
const openEsplanade = page => page.locator("#sheet").getByRole("button", { name: /^Esplanade Sunset Loop Esplanade/ }).first().click();
const walksOnPhone = page => page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")).customWalks);
const inserts = sb => sb.log.filter(entry => entry.method === "POST" && entry.path === "/rest/v1/activities");

test("the same change saved twice in one visit is refused by name, never tied to the first walk's row", async ({ page }) => {
  const sb = await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  expect(await modifyAndSave(page)).toContain("Walk saved.");
  await page.getByRole("button", { name: "All walks" }).click();
  await openEsplanade(page);
  const second = await modifyAndSave(page);
  expect(second).not.toContain("Walk saved.");
  expect(second).toContain("You already have a walk with that name.");
  expect(inserts(sb)).toHaveLength(2); // the second save asked the server, which refused the name
  const walks = await walksOnPhone(page);
  expect(walks).toHaveLength(1);
  expect(sb.db.activities.map(row => row.id)).toEqual([walks[0].outingId]);
});

test("save, delete, then the same save again makes a new row and the walk points at it", async ({ page }) => {
  const sb = await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  expect(await modifyAndSave(page)).toContain("Walk saved.");
  await page.getByRole("button", { name: "Delete walk" }).click();
  await page.getByRole("button", { name: /^Delete$/ }).last().click();
  await expect.poll(() => sb.db.activities.length).toBe(0);
  await openEsplanade(page);
  expect(await modifyAndSave(page)).toContain("Walk saved.");
  expect(inserts(sb)).toHaveLength(2);
  const walks = await walksOnPhone(page);
  expect(walks).toHaveLength(1);
  expect(sb.db.activities.map(row => row.id)).toEqual([walks[0].outingId]); // a row that exists, made by this save
});

// P3-1 (re-check of pass 3, High): deleting a walk you saved took every walk you'd taken on it out of your history,
// and for an account the deletion markers carried that loss to every device. A finished walk is a memory with its
// own title, path and stats: deleting the saved walk leaves it.
for (const who of ["a guest", "an account"]) {
  test(`P3-1 (${who}): deleting a saved walk you've walked keeps that walk in your history`, async ({ page }) => {
    test.setTimeout(60_000);
    const me = fakeUser("acct-1");
    const sb = await fakeSupabase(page, who === "an account" ? { account: me } : {});
    if (who === "an account") {
      sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
      await page.addInitScript(([key, session]) => {
        if (sessionStorage.getItem("seeded")) return;
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0");
      }, [authKey, JSON.stringify(sessionFor(me))]);
    }
    await page.goto("/?walk=esplanade-sunset-loop");
    expect(await modifyAndSave(page)).toContain("Walk saved."); // 1. your version
    await page.locator("#sheet .plan-bar").getByRole("button", { name: "Start walk" }).click(); // 2. walked to the finish
    for (;;) {
      await page.getByRole("button", { name: /^I’m here$/ }).click();
      const finish = page.getByRole("button", { name: "Finish the walk" });
      if (await finish.isVisible()) { await finish.click(); break; }
      await page.getByRole("button", { name: /^Walk to / }).click();
    }
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")));
    await expect.poll(async () => (await stored()).completions.length).toBe(1);
    const { completions: [walked], customWalks: [saved] } = await stored();
    expect(walked.walkId).toBe(saved.id);
    await page.locator("#sheet .plan-bar").getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: /^Esplanade Sunset Loop, your version/ }).first().click(); // 3. deleted
    await page.getByRole("button", { name: "Delete walk" }).click();
    await page.getByRole("button", { name: /^Delete$/ }).click();
    await expect(page.getByRole("heading", { name: "Find a walk" })).toBeVisible();
    const after = await stored();
    expect(after.customWalks).toEqual([]);
    expect(after.completions.map(item => item.id)).toEqual([walked.id]); // the walk you took stays
    expect(after.removed ?? []).not.toContain(walked.id);
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
    await expect(page.getByRole("dialog", { name: who === "an account" ? "Pat" : "You" }).getByRole("button", { name: /Esplanade Sunset Loop, your version/ }).first()).toBeVisible();
    if (who === "an account") await expect.poll(() => { // and the account's copy keeps it too
      const data = sb.db.profile_state[0]?.data ?? {};
      return [(data.completions ?? []).map(item => item.id), (data.removed ?? []).includes(walked.id), (data.customWalks ?? []).length];
    }, { timeout: 10_000 }).toEqual([[walked.id], false, 0]);
  });
}

// O6 (QA pass 3): Delete walk reached the server, then the page reloaded before its answer came back. The walk came
// back here (and stayed in the account) pointing at a row that no longer exists. Its deletion marker now goes first.
const stops = [{ id: "google:pa", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] }, { id: "google:pb", placeId: "pb", name: "Paul Revere Mall", point: [42.3657, -71.0526] }];
const harbor = { id: "custom:1", title: "Harbor", area: "Your walk", category: "Custom walk", symbol: "route", outingId: "row-1", description: "x", stops, path: stops.map(s => s.point) };
async function withHarbor(page, signedIn) {
  const me = fakeUser("acct-1");
  const sb = await fakeSupabase(page, { account: me });
  sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  sb.db.activities.push({ id: "row-1", user_id: "acct-1", name: "Harbor", status: "planned" });
  if (signedIn) sb.db.profile_state.push({ user_id: "acct-1", data: { customWalks: [harbor] } }); // it synced earlier
  await page.addInitScript(([key, session, signedIn, stored]) => {
    if (sessionStorage.getItem("seeded")) return; // a reload keeps what the app wrote since
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(key, session); // a guest has a session too (an anonymous one); its row is the same
    localStorage.setItem("routable-guest-mode", signedIn ? "0" : "1");
    localStorage.setItem("routable-profile", stored);
  }, [authKey, JSON.stringify(sessionFor(signedIn ? me : { ...me, is_anonymous: true })), signedIn, JSON.stringify({ customWalks: [harbor], ...(signedIn ? { owner: "acct-1" } : {}) })]);
  return sb;
}
async function deleteHarbor(page) {
  await page.getByRole("button", { name: /^Harbor Your walk/ }).click();
  await page.mouse.move(200, 600); // to the end of its page as a finger would
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 300);
  await page.getByRole("button", { name: "Delete walk" }).click();
  await page.getByRole("button", { name: /^Delete$/ }).click();
}
for (const who of ["signed in", "a guest"]) {
  test(`O6 (${who}): a reload while Delete walk's answer is on its way doesn't bring the walk back`, async ({ page }) => {
    const sb = await withHarbor(page, who === "signed in");
    let reached = false;
    const hold = route => { // the row goes, the answer never comes back to this page
      if (route.request().method() !== "DELETE") return route.fallback();
      sb.db.activities = sb.db.activities.filter(row => row.id !== "row-1");
      reached = true;
    };
    await page.route(/\/rest\/v1\/activities/, hold);
    await page.goto("/");
    if (who === "signed in") await expect.poll(() => sb.log.some(entry => entry.method === "GET" && entry.path === "/rest/v1/profile_state")).toBe(true);
    await deleteHarbor(page);
    await expect.poll(() => reached).toBe(true);
    await page.unroute(/\/rest\/v1\/activities/, hold);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Find a walk" })).toBeVisible();
    if (who === "signed in") await expect.poll(() => sb.log.filter(entry => entry.method === "GET" && entry.path === "/rest/v1/profile_state").length).toBeGreaterThan(1);
    await page.waitForTimeout(500);
    await expect(page.getByRole("button", { name: /^Harbor Your walk/ })).toHaveCount(0);
    expect(await walksOnPhone(page)).toEqual([]);
    if (who === "signed in") await expect.poll(() => (sb.db.profile_state[0]?.data?.customWalks ?? []).map(walk => walk.id)).toEqual([]); // and not in the account
  });
}
test("O6: a delete that fails online keeps the walk, says so on its confirm, and marks nothing deleted", async ({ page }) => {
  const sb = await withHarbor(page, false);
  const fail = route => route.request().method() === "DELETE"
    ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" }) : route.fallback();
  await page.route(/\/rest\/v1\/activities/, fail);
  await page.goto("/");
  await deleteHarbor(page);
  await expect(page.getByText("Couldn’t delete this walk. Try again.")).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")));
  expect(stored.customWalks.map(walk => walk.id)).toEqual(["custom:1"]);
  expect(stored.removed ?? []).not.toContain("custom:1");
  await page.unroute(/\/rest\/v1\/activities/, fail);
  await page.getByRole("button", { name: /^Delete$/ }).click(); // and the retry goes through
  await expect(page.getByRole("heading", { name: "Find a walk" })).toBeVisible();
  expect(sb.db.activities).toEqual([]);
  expect(await walksOnPhone(page)).toEqual([]);
});
test("O6: a walk you took, deleted from its page, stays deleted through a reload before the answer", async ({ page }) => {
  const sb = await fakeSupabase(page);
  sb.db.activities.push({ id: "row-9", name: "Esplanade Sunset Loop", status: "completed" });
  const done = { id: "done-1", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Esplanade", category: "Waterfront",
    completedAt: "2026-12-12T17:00:00.000Z", activityId: "row-9", miles: 1.5, minutes: 60, stops: 3 };
  await page.addInitScript(done => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("routable-guest-mode", "1");
    localStorage.setItem("routable-profile", JSON.stringify({ completions: [done], ranking: ["esplanade-sunset-loop"] }));
  }, done);
  let reached = false;
  const hold = route => {
    if (route.request().method() !== "DELETE") return route.fallback();
    sb.db.activities = [];
    reached = true;
  };
  await page.route(/\/rest\/v1\/activities/, hold);
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
  await page.getByRole("dialog", { name: "You" }).getByRole("button", { name: "Esplanade Sunset Loop" }).first().click();
  await page.getByRole("button", { name: "Remove from your history" }).click(); // P3-4: was "Delete activity", in the bar
  await page.getByRole("button", { name: /^Remove$/ }).click();
  await expect.poll(() => reached).toBe(true);
  await page.unroute(/\/rest\/v1\/activities/, hold);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Find a walk" })).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")));
  expect(stored.completions).toEqual([]);
  expect(stored.removed).toContain("done-1");
});

// P3-5 (re-check of pass 3): after Save the address bar still said ?walk=esplanade-sunset-loop while the page showed your
// version, so a reload (or iOS reloading the tab) opened the original. Closing the editor stepped back in history and
// never wrote the new walk's id.
for (const from of ["a link", "the list"]) test(`P3-5: after Save (opened from ${from}), the address names your version and a reload reopens it`, async ({ page }) => {
  await fakeSupabase(page);
  if (from === "a link") await page.goto("/?walk=esplanade-sunset-loop");
  else { await page.goto("/"); await page.getByRole("button", { name: "See the walks" }).click(); await openEsplanade(page); }
  expect(await modifyAndSave(page)).toContain("Walk saved.");
  const [mine] = await walksOnPhone(page);
  await expect.poll(() => new URL(page.url()).searchParams.get("walk")).toBe(mine.id);
  await page.reload();
  await expect(page.locator("#walk-title")).toHaveText("Esplanade Sunset Loop, your version");
  await page.goBack(); // Back still steps out to the list, not onto the original walk
  await expect(page.getByRole("heading", { name: "Find a walk" })).toBeVisible();
});

// Ids (re-check of pass 3): your walks' and suggestions' ids came from Date.now(), so two made in the same millisecond
// (or on two devices) shared one id and merged into one. The page clock is pinned here, which makes every save the same ms.
test("two walks saved in the same moment keep their own ids, and both stay", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  expect(await modifyAndSave(page)).toContain("Walk saved.");
  await page.getByRole("button", { name: "All walks" }).click();
  await openEsplanade(page);
  await page.getByRole("button", { name: "Modify" }).click();
  await page.getByRole("button", { name: "Remove Hatch Shell" }).click();
  await page.getByPlaceholder("Name your walk").fill("Esplanade, short");
  await page.locator("#sheet .plan-bar button").last().click();
  await expect(page.getByText(SAVED).first()).toBeVisible();
  await expect.poll(() => walksOnPhone(page).then(walks => walks.length)).toBe(2);
  const ids = (await walksOnPhone(page)).map(walk => walk.id);
  expect(new Set(ids).size).toBe(2);
  for (const id of ids) expect(id).toMatch(/^custom:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
});

test("a suggested walk's id is its own, not the time it was made", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On 2 walks/ }).click();
  await page.getByRole("button", { name: /^To / }).first().click();
  await page.getByRole("button", { name: "Start walk" }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("routable.walkSession.v1.guest") ?? "null")?.walkId))
    .toMatch(/^preview:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
});

// Storage wording (durability spec §11): a stop that isn't a Google place keeps the walk out of the saved-walk rows. A
// guest is told it's in this browser; an account's walks go up with its history all the same, so it just says saved.
for (const account of [false, true]) test(`a walk with a stop that isn't a Google place, ${account ? "on an account: Walk saved" : "as a guest: saved in this browser only"}`, async ({ page }) => {
  const stops = [{ id: "a", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] }, { id: "b", placeId: null, name: "The bench", point: [42.3657, -71.0526] },
    { id: "c", placeId: "pc", name: "Paul Revere Mall", point: [42.3659, -71.0530] }];
  const walk = { id: "custom:1", title: "Harbor", area: "Your walk", category: "Custom walk", symbol: "route", outingId: null, description: "x", stops, path: stops.map(stop => stop.point) };
  const me = fakeUser("acct-1");
  const sb = await fakeSupabase(page, account ? { account: me } : {});
  if (account) {
    sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
    await page.addInitScript(([key, session]) => localStorage.setItem(key, session), [authKey, JSON.stringify(sessionFor(me))]);
  }
  await page.addInitScript(([walk, guest]) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("routable-guest-mode", guest ? "1" : "0");
    localStorage.setItem("routable-profile", JSON.stringify({ customWalks: [walk], ...(guest ? {} : { owner: "acct-1" }) }));
  }, [walk, !account]);
  await page.goto("/?walk=custom:1");
  await page.getByRole("button", { name: "Modify" }).click();
  await page.getByRole("button", { name: "Remove Paul Revere Mall" }).click();
  const warning = page.getByText("Some stops aren’t Google places, so this walk will only be saved in this browser.");
  await expect(warning).toHaveCount(account ? 0 : 1);
  await page.locator("#sheet .plan-bar button").last().click();
  await expect(page.locator(".plan-notice")).toHaveText(account ? "Walk saved." : "Saved in this browser only, so it won’t show on your other devices.");
  if (account) await expect.poll(() => sb.db.profile_state.find(row => row.user_id === "acct-1")?.data.customWalks?.length ?? 0).toBe(2); // the claim: it's in the account
});

// B1 (review of pass 5, High): saving a walk, and opening a suggestion or a link, left the last past walk selected. The
// new walk said "You walked this", and its only delete took that other walk's record, photos and account row. Each way
// in uses whatever delete the new walk offers, then looks at what's left of the walk you took.
const PHOTO = "acct-1/act-1/one.jpg";
const took = { id: "done-12", walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Esplanade", category: "Waterfront",
  completedAt: "2026-12-12T17:00:00.000Z", miles: 1.5, minutes: 60, stops: 4, activityId: "act-1", photoPaths: [PHOTO] };
const stroll = { ...harbor, id: "logged:1", title: "Harbor stroll", area: "Waterfront", category: "Logged excursion", activityId: "act-1", photoPaths: [PHOTO] };
async function withPastWalk(page, done, customWalks = [], also = []) { // also: more walks you took, each with its own account row and photo
  const me = fakeUser("acct-1");
  const sb = await fakeSupabase(page, { account: me });
  const profile = { completions: [done, ...also], customWalks, ranking: [], removed: [] };
  sb.db.profiles.push({ id: "acct-1", display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  sb.db.profile_state.push({ user_id: "acct-1", data: profile });
  sb.db.activities.push({ id: "act-1", user_id: "acct-1", name: done.title, status: "completed" });
  sb.db.activity_photos.push({ id: "photo-1", activity_id: "act-1", storage_path: PHOTO });
  for (const item of also) {
    sb.db.activities.push({ id: item.activityId, user_id: "acct-1", name: item.title, status: "completed" });
    sb.db.activity_photos.push({ id: `photo-${item.id}`, activity_id: item.activityId, storage_path: item.photoPaths[0] });
  }
  await page.addInitScript(([key, session, stored]) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(key, session);
    localStorage.setItem("routable-profile", stored);
  }, [authKey, JSON.stringify(sessionFor(me)), JSON.stringify({ ...profile, owner: "acct-1" })]);
  return sb;
}
/** Opens the app and waits for the account: the planner starts again when its session answers, and a tap before that is lost. */
async function load(page, sb, url = "/") {
  await page.goto(url);
  await expect.poll(() => sb.log.some(entry => entry.method === "GET" && entry.path === "/rest/v1/profile_state")).toBe(true);
}
async function openPastWalk(page, title) {
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
  await page.locator(".profile-page .feed-list").getByRole("button", { name: title }).click();
  await expect(page.locator("#walk-title")).toHaveText(title);
}
/** Taps and confirms the delete the walk on screen offers; says which one it was, or null when it offers none. */
async function deleteWhatItOffers(page) {
  const offered = page.locator("#sheet").getByRole("button", { name: /^(Delete walk|Remove from your history)$/ });
  if (!await offered.count()) return null;
  const label = await offered.textContent();
  await offered.click();
  await page.locator(".activity-delete-confirm .activity-delete-button").click();
  await expect(page.locator("#walk-title")).toHaveCount(0);
  return label;
}
async function expectKept(page, sb, done) {
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")));
  expect(stored.completions.map(item => item.id), "its record").toEqual([done.id]);
  expect(stored.removed ?? [], "nothing marks it deleted on other devices").not.toContain(done.id);
  expect(sb.db.activities.map(row => row.id), "its account row").toContain("act-1");
  expect(sb.db.activity_photos.map(row => row.storage_path), "its photos' rows").toEqual([PHOTO]);
  expect(sb.log.filter(entry => entry.method === "DELETE" && entry.path.startsWith("/storage/")), "its photos' files").toEqual([]);
}
for (const [what, done, customWalks, change] of [
  ["a logged walk with photos", { ...took, walkId: stroll.id, title: stroll.title, category: stroll.category }, [stroll],
    page => page.getByPlaceholder("Name your walk").fill("Harbor stroll, shorter")],
  ["a catalogue walk you took", took, [], page => page.getByRole("button", { name: "Remove Public Garden" }).click()],
]) test(`B1: ${what}, then Modify and Save walk: deleting the copy leaves the original`, async ({ page }) => {
  const sb = await withPastWalk(page, done, customWalks);
  await load(page, sb);
  await openPastWalk(page, done.title);
  await page.getByRole("button", { name: "Modify" }).click();
  await change(page);
  await page.locator("#sheet .plan-bar button").last().click();
  await expect(page.locator(".plan-notice")).toBeVisible();
  const said = await page.locator("#sheet").innerText();
  const offered = await deleteWhatItOffers(page);
  await expectKept(page, sb, done);
  expect(await walksOnPhone(page).then(walks => walks.map(walk => walk.id)), "the copy went").toEqual(customWalks.map(walk => walk.id));
  expect(offered).toBe("Delete walk"); // its own, and nobody has walked it
  expect(said).not.toContain("You walked this");
});

test("B1: a past walk, then All walks and Pick a place: the suggestion isn't that walk", async ({ page }) => {
  const sb = await withPastWalk(page, took);
  await load(page, sb);
  await openPastWalk(page, took.title);
  await page.getByRole("button", { name: "All walks" }).click();
  await page.getByRole("button", { name: "Pick a place" }).click();
  await page.getByRole("searchbox", { name: "Where are you now?" }).fill("Boston Common");
  await page.getByRole("button", { name: /^Boston Common On 2 walks/ }).click();
  await page.getByRole("button", { name: /^To / }).first().click();
  await expect(page.locator("#walk-title")).toBeVisible();
  const said = await page.locator("#sheet").innerText();
  const offered = await deleteWhatItOffers(page);
  await expectKept(page, sb, took);
  expect(offered).toBe(null); // nothing is saved yet, so there's nothing to delete
  expect(said).not.toContain("You walked this");
  expect(said).toContain("Start walk");
});

test("B1: a link that opens while a past walk is on screen isn't that walk", async ({ page }) => {
  const sb = await withPastWalk(page, took);
  let open;
  const held = new Promise(done => { open = done; });
  const shared = { id: "0b9d2f5e-1c2a-4b8e-9f00-123456789abc", title: "North End afternoon", area: "North End", minutes: 52,
    stops: stops.map(({ name, placeId, point }) => ({ name, placeId, point })) };
  await page.route(/\/rpc\/walk_share_by_link/, async route => { await held; await route.fulfill({ contentType: "application/json", body: JSON.stringify([shared]) }); });
  await load(page, sb, `/?share=${shared.id}`);
  await openPastWalk(page, took.title);
  open();
  await expect(page.locator("#walk-title")).toHaveText(shared.title);
  const said = await page.locator("#sheet").innerText();
  const offered = await deleteWhatItOffers(page);
  await expectKept(page, sb, took);
  expect(offered).toBe(null);
  expect(said).not.toContain("You walked this");
  expect(said).toContain("Start walk");
});

// Review of pass 5: Remove could end a share without saying so (the share goes with the walk's account row), and nothing
// said that a share with no row, or the photos taken on the way, stay. What's deleted is as it was.
const shotOn = walkId => ({ [walkId]: { title: "x", shots: [{ at: "2026-12-12T17:20:00.000Z", to: "Hatch Shell", photo: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" }] } });
for (const [what, { row, audience = null, photos = false, gone = false }, says] of [
  ["shared with friends, with an account row", { row: true, audience: "friends" }, "Friends won’t see it any more. This can’t be undone."],
  ["shared by link, with an account row", { row: true, audience: "link" }, "Friends and anyone with the link won’t see it any more. This can’t be undone."],
  ["shared, with no account row", { row: false, audience: "friends" }, "It stays shared with friends. This can’t be undone."],
  ["not shared, with photos taken on the way", { row: true, photos: true }, "Photos taken on the way stay in Your Boston. This can’t be undone."],
  ["shared, with photos, opened from its record", { row: true, audience: "friends", photos: true, gone: true }, "Friends won’t see it any more, but photos taken on the way stay in Your Boston. This can’t be undone."],
  ["neither shared nor with photos", { row: true }, "This can’t be undone."],
]) test(`the Remove confirm of a walk ${what}, says what goes and what stays`, async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-26T17:00:00.000Z")); // in the walk's year: later, its day is named with the year
  const done = { ...took, ...(row ? {} : { activityId: null }), photoPaths: [], ...(gone && { walkId: "custom:gone", title: "Harbor at dusk" }) };
  const sb = await withPastWalk(page, done);
  sb.db.friendships = [];
  sb.db.walk_shares = audience ? [{ id: "share-1", owner: "acct-1", source_key: done.id, activity_id: done.activityId, audience }] : [];
  if (photos) await page.addInitScript(album => localStorage.setItem("routable.walkPhotos.v1", album), JSON.stringify(shotOn(done.walkId)));
  await load(page, sb);
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
  await expect(page.locator(".profile-page .activity header small")).toContainText(audience ? "Shared with friends" : "Only me"); // your shares have loaded
  await page.locator(".profile-page .feed-list").getByRole("button", { name: done.title }).click();
  await page.getByRole("button", { name: "Remove from your history" }).click();
  await expect(page.getByRole("alertdialog")).toHaveAccessibleName(`Remove your Dec 12 walk from your history? ${says}`);
});
test("a saved walk's Delete confirm says the walks you took and your photos on the way stay", async ({ page }) => {
  const sb = await withPastWalk(page, { ...took, walkId: harbor.id, title: harbor.title, activityId: null, photoPaths: [] }, [harbor]);
  await page.addInitScript(album => localStorage.setItem("routable.walkPhotos.v1", album), JSON.stringify(shotOn(harbor.id)));
  await load(page, sb);
  await page.getByRole("button", { name: /^Harbor Your walk/ }).click();
  await page.getByRole("button", { name: "Delete walk" }).click();
  await expect(page.getByRole("alertdialog")).toHaveAccessibleName("Delete this walk? The walks you took on it stay in your history, and photos taken on the way stay in Your Boston. This can’t be undone.");
  await page.locator(".activity-delete-confirm .activity-delete-button").click();
  await expect(page.locator("#sheet").getByRole("status").filter({ hasText: "Deleted Harbor." })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("routable.walkPhotos.v1"))))).toEqual([harbor.id]); // and they do
  expect(sb.db.activities.map(item => item.id)).toEqual(["act-1"]);
});

// Re-check of pass 6, item 1 (High): a walk you logged could be walked again. Its new record shared the logged one's account
// row and photos, so deleting either took both. A logged walk is a memory: nothing starts it.
const strolled = { ...took, walkId: stroll.id, title: stroll.title, category: stroll.category };
test("a walk you logged has no help that leads to Start walk", async ({ page }) => {
  const sb = await withPastWalk(page, strolled, [stroll]);
  await load(page, sb);
  await openPastWalk(page, stroll.title);
  await expect(page.locator("#sheet").getByRole("button", { name: "Delete walk" })).toBeVisible();
  await expect(page.getByRole("button", { name: /How a walk works|Start walk|Walk it again/ })).toHaveCount(0);
});
for (const [what, walk, starts] of [["a walk you logged", stroll, false], ["a walk you saved", harbor, true]]) {
  test(`at the first stop of ${what}, from its place's Directions, I'm here ${starts ? "starts it" : "isn't offered"}`, async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: stops[0].point[0], longitude: stops[0].point[1] });
    const sb = await withPastWalk(page, { ...took, walkId: walk.id, title: walk.title, category: walk.category }, [walk]);
    await load(page, sb);
    await openPastWalk(page, walk.title);
    await page.locator(".plan-stops").getByRole("button", { name: /Long Wharf/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Directions", exact: true }).click();
    await expect(page.locator("#directions-title")).toHaveText("To Long Wharf");
    await expect(page.locator("#sheet")).toContainText(/min/); // the directions have arrived
    const here = page.getByRole("button", { name: /^I’m here$/ });
    if (!starts) { await page.waitForTimeout(800); return expect(here).toHaveCount(0); }
    await here.first().click();
    await expect(page.getByRole("button", { name: "Walk to Paul Revere Mall" }).or(page.getByRole("button", { name: "Walk to next stop" }))).toBeVisible();
  });
}
test("a logged walk that was in progress before this can't be resumed into a second record", async ({ page }) => {
  const sb = await withPastWalk(page, strolled, [stroll]);
  await page.addInitScript(walkId => localStorage.setItem("routable.walkSession.v1.acct-1", JSON.stringify(
    { walkId, step: 1, arrived: true, skipped: [], run: { activityId: "run-9", startedAt: new Date().toISOString() }, at: Date.now() })), stroll.id);
  await load(page, sb);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("routable.walkSession.v1.acct-1"))).toBe(null);
  await expect(page.getByRole("button", { name: /Resume/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Find a walk", level: 1 })).toBeVisible();
});

// Re-check of pass 6, item 2: the confirm kept its state when the walk behind it changed. A delete that failed could be
// tried again on another walk, and one that worked took you off the walk you'd opened since.
const seaport = { ...stroll, id: "logged:2", title: "Seaport evening", activityId: "act-2", photoPaths: ["acct-1/act-2/two.jpg"] };
const seaported = { ...strolled, id: "done-05", walkId: seaport.id, title: seaport.title, completedAt: "2026-12-05T17:00:00.000Z", activityId: "act-2", photoPaths: seaport.photoPaths };
/** Holds every online delete until the returned function is called; then they fail, or go through. */
async function holdDeletes(page, { fail }) {
  let answer;
  const held = new Promise(done => { answer = done; });
  await page.route(/\/(rest\/v1\/activities|storage\/v1\/object)/, async route => {
    if (route.request().method() !== "DELETE") return route.fallback();
    await held;
    return fail ? route.abort("internetdisconnected") : route.fallback();
  });
  return answer;
}
async function startDelete(page, label, busy) {
  await page.locator("#sheet").getByRole("button", { name: label }).click();
  await page.locator(".activity-delete-confirm .activity-delete-button").click();
  await expect(page.getByRole("button", { name: busy })).toBeVisible();
}
const history = page => page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")).completions.map(item => item.id));
const PROFILE = { name: "Pat" };

const oneAndOther = {
  "a logged walk": [strolled, seaported, [stroll, seaport], "Delete walk"],
  "a past walk": [took, { ...took, id: "done-05", walkId: "cannoli-showdown", title: "Cannoli evening", completedAt: "2026-12-05T17:00:00.000Z", activityId: "act-2", photoPaths: seaport.photoPaths }, [], "Remove from your history"],
  "a past walk whose walk is gone": [{ ...took, walkId: "custom:a", title: "Gone A" }, { ...took, id: "done-05", walkId: "custom:b", title: "Gone B", completedAt: "2026-12-05T17:00:00.000Z", activityId: "act-2", photoPaths: seaport.photoPaths }, [], "Remove from your history"],
};
for (const [what, [one, other, walks, label]] of Object.entries(oneAndOther)) {
  test(`the delete confirm of ${what} doesn't follow you to the next one you open`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 }); // Profile is at hand on every walk's page
    const sb = await withPastWalk(page, one, walks, [other]);
    await load(page, sb);
    await openPastWalk(page, one.title);
    await page.locator("#sheet").getByRole("button", { name: label }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
    await page.locator(".profile-page .feed-list").getByRole("button", { name: other.title }).click();
    await expect(page.locator("#sheet").getByRole("button", { name: label })).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
  });
}

test("a delete that fails after you've opened another walk says so on the list, by name, and never on that walk", async ({ page }) => {
  const sb = await withPastWalk(page, strolled, [stroll, seaport], [seaported]);
  const answer = await holdDeletes(page, { fail: true });
  await load(page, sb);
  await openPastWalk(page, stroll.title);
  await startDelete(page, "Delete walk", "Deleting…");
  await openPastWalk(page, seaport.title);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  const failed = page.waitForEvent("requestfailed", request => request.method() === "DELETE");
  answer();
  await failed;
  await page.waitForTimeout(300);
  await expect(page.locator("#walk-title")).toHaveText(seaport.title);
  await expect(page.locator(".activity-delete-error")).toHaveCount(0);
  await page.getByRole("button", { name: "All walks" }).click();
  const line = page.locator("#sheet").getByRole("alert").filter({ hasText: "Couldn’t delete Harbor stroll. Try again." });
  await expect(line).toBeVisible();
  await expect.poll(() => readable(line)).toBe(true);
  expect(await history(page)).toEqual(["done-12", "done-05"]);
  expect(sb.db.activities.map(row => row.id)).toEqual(["act-1", "act-2"]);
  await page.locator(".route-card", { hasText: seaport.title }).first().click(); // said once
  await page.getByRole("button", { name: "All walks" }).click();
  await expect(line).toHaveCount(0);
});

test("a delete that goes through after you've opened another walk leaves you there; the list says what went", async ({ page }) => {
  const sb = await withPastWalk(page, strolled, [stroll, seaport], [seaported]);
  const answer = await holdDeletes(page, { fail: false });
  await load(page, sb);
  await openPastWalk(page, stroll.title);
  await startDelete(page, "Delete walk", "Deleting…");
  await openPastWalk(page, seaport.title);
  answer();
  await expect.poll(() => history(page)).toEqual(["done-05"]);
  await page.waitForTimeout(300);
  await expect(page.locator("#walk-title")).toHaveText(seaport.title);
  expect(sb.db.activities.map(row => row.id)).toEqual(["act-2"]);
  await page.getByRole("button", { name: "All walks" }).click();
  await expect(page.locator("#sheet").getByRole("status").filter({ hasText: "Deleted Harbor stroll." })).toBeVisible();
});

for (const fail of [true, false]) test(`a delete that ${fail ? "fails" : "goes through"} while you're in Profile says so there, and leaves you there`, async ({ page }) => {
  const sb = await withPastWalk(page, strolled, [stroll, seaport], [seaported]);
  const answer = await holdDeletes(page, { fail });
  await load(page, sb);
  await openPastWalk(page, stroll.title);
  await startDelete(page, "Delete walk", "Deleting…");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" }).click();
  answer();
  const profile = page.getByRole("dialog", PROFILE);
  await expect(profile.getByRole(fail ? "alert" : "status").filter({ hasText: fail ? "Couldn’t delete Harbor stroll. Try again." : "Deleted Harbor stroll." })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(profile).toHaveCount(0);
  if (fail) await expect(page.locator(".activity-delete-error")).toHaveText("Couldn’t delete this walk. Try again."); // and on its own page
  else await expect(page.getByRole("heading", { name: "Find a walk", level: 1 })).toBeVisible(); // its page is gone
});

test("a Remove that goes through while you're editing keeps your edit; Cancel goes to the list", async ({ page }) => {
  const sb = await withPastWalk(page, took);
  const answer = await holdDeletes(page, { fail: false });
  await load(page, sb);
  await openPastWalk(page, took.title);
  await startDelete(page, "Remove from your history", "Removing…");
  await page.getByRole("button", { name: "Modify" }).click();
  await page.getByPlaceholder("Name your walk").fill("Sunset, shorter");
  answer();
  await expect.poll(() => history(page)).toEqual([]);
  await page.waitForTimeout(300);
  await expect(page.getByPlaceholder("Name your walk")).toHaveValue("Sunset, shorter");
  await page.locator("#sheet").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Find a walk", level: 1 })).toBeVisible();
  await expect(page.locator("#sheet").getByRole("status").filter({ hasText: /^Removed your Dec 12(, 2026)? walk from your history\.$/ })).toBeVisible(); // from January, with its year
});

test("a saved walk you start while its delete is on its way stays walkable", async ({ page }) => {
  const sb = await withPastWalk(page, { ...took, id: "done-x" }, [harbor]);
  sb.db.activities.push({ id: "row-1", user_id: "acct-1", name: "Harbor", status: "planned" });
  const answer = await holdDeletes(page, { fail: false });
  await load(page, sb);
  await page.getByRole("button", { name: /^Harbor Your walk/ }).click();
  await startDelete(page, "Delete walk", "Deleting…");
  await page.locator("#sheet .plan-bar").getByRole("button", { name: "Start walk" }).click();
  await expect(page.getByRole("button", { name: /^I’m here$/ })).toBeVisible();
  answer();
  await expect.poll(() => walksOnPhone(page)).toEqual([]);
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: /^I’m here$/ }).click();
  await expect(page.getByRole("button", { name: "Walk to Paul Revere Mall" }).or(page.getByRole("button", { name: "Walk to next stop" }))).toBeVisible();
});

test("a saved walk deleted while a walk you took on it is open: that walk stays open, from its record", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const sb = await withPastWalk(page, { ...took, walkId: harbor.id, title: harbor.title }, [harbor]);
  sb.db.activities.push({ id: "row-1", user_id: "acct-1", name: "Harbor", status: "planned" });
  const answer = await holdDeletes(page, { fail: false });
  await load(page, sb);
  await page.getByRole("button", { name: /^Harbor Your walk/ }).click();
  await startDelete(page, "Delete walk", "Deleting…");
  await openPastWalk(page, harbor.title);
  await expect(page.getByRole("button", { name: "Walk it again" })).toBeVisible();
  answer();
  await expect(page.locator(".past-walk #walk-title")).toHaveText(harbor.title);
  expect(await history(page)).toEqual(["done-12"]);
});

for (const fail of [true, false]) test(`a Remove that ${fail ? "fails" : "goes through"} after the walks finished loading ${fail ? "says so on the walk's page" : "lands as usual"}`, async ({ page }) => {
  let loadWalks;
  const held = new Promise(done => { loadWalks = done; });
  await page.route(/\/routes\.json/, async route => { await held; await route.continue(); });
  const sb = await withPastWalk(page, { ...took, walkId: "freedom-trail-lite", title: "Freedom Trail Lite" }); // not among the built-in walks
  const answer = await holdDeletes(page, { fail });
  await load(page, sb);
  await openPastWalk(page, "Freedom Trail Lite");
  await startDelete(page, "Remove from your history", "Removing…");
  loadWalks();
  await expect(page.locator(".plan-walked")).toContainText("Dec 12"); // its own page now
  await expect(page.getByRole("button", { name: "Removing…" })).toBeVisible(); // still on its way
  answer();
  if (fail) await expect(page.locator(".activity-delete-error")).toHaveText("Couldn’t remove this walk from your history. Try again.");
  else await expect(page.getByRole("dialog", PROFILE).getByRole("status").filter({ hasText: "Removed your Dec 12" })).toBeVisible();
  expect(await history(page)).toEqual(fail ? ["done-12"] : []);
});
