import { test, expect, readable, ITEMS, keptHere } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor, asksForProfile, savesProfile } from "./fake-supabase.mjs";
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
const walksOnPhone = page => keptHere(page).then(profile => profile.customWalks);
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

// The server's row is an extra (it keeps the name yours); the walk itself lives in the profile. So a server that can't be
// reached, is down or never answers can't stop a walk being kept: until 22 Dec 2026 it did, and closing the page lost it.
for (const [how, stop] of [["can't be reached", (sb, page) => { sb.flags.failRest = true; }],
  ["is down", (sb, page) => page.route(/\/rest\/v1\/activities/, route => route.request().method() === "POST" ? route.fulfill({ status: 503, body: "{}" }) : route.fallback())],
  ["never answers", (sb, page) => page.route(/\/rest\/v1\/activities/, route => route.request().method() === "POST" ? undefined : route.fallback())],
]) test(`Save walk when the server ${how} keeps the walk here and says where it is`, async ({ page }) => {
  const sb = await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await stop(sb, page);
  expect(await modifyAndSave(page)).toContain("Saved in this browser only");
  const walks = await walksOnPhone(page);
  expect(walks).toHaveLength(1);
  expect(walks[0].outingId).toBeNull(); // so Delete never looks for a row it didn't make
  await page.reload();
  expect(await walksOnPhone(page)).toHaveLength(1);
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
    const stored = () => keptHere(page);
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
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
    await expect(page.getByRole("dialog", { name: who === "an account" ? "Pat" : "You" }).getByRole("button", { name: /Esplanade Sunset Loop, your version/ }).first()).toBeVisible();
    if (who === "an account") await expect.poll(() => { // and the account's copy keeps it too
      const data = sb.db.profile_state[0]?.data ?? {};
      return [(data.completions ?? []).map(item => item.id), (data.removed ?? []).includes(walked.id), (data.customWalks ?? []).length];
    }, { timeout: 10_000 }).toEqual([[walked.id], false, 0]);
  });
}

// O6, as decided on 2026-12-20: a walk is marked deleted and goes only once the server has confirmed. A mark made before
// the answer reached the account, and a delete that then failed lost the walk (QA, High). So a reload before the answer
// shows the walk again, and deleting it again works, also when the server had already deleted its row.
const stops = [{ id: "google:pa", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] }, { id: "google:pb", placeId: "pb", name: "Paul Revere Mall", point: [42.3657, -71.0526] }];
const harbor = { id: "custom:1", title: "Harbor", area: "Your walk", category: "Custom walk", symbol: "route", outingId: "row-1", description: "x", stops, path: stops.map(s => s.point) };
async function withHarbor(page, signedIn, walk = harbor) {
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
  }, [authKey, JSON.stringify(sessionFor(signedIn ? me : { ...me, is_anonymous: true })), signedIn, JSON.stringify({ customWalks: [walk], ...(signedIn ? { owner: "acct-1" } : {}) })]);
  return sb;
}
async function deleteHarbor(page) {
  await page.getByRole("button", { name: /^Harbor Your walk/ }).click();
  await page.mouse.move(200, 600); // to the end of its page as a finger would
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 300);
  await page.getByRole("button", { name: "Delete walk" }).click();
  await page.getByRole("button", { name: /^Delete$/ }).click();
}
/** The next delete never gets its answer; rowGone: the server had done it all the same. Resolves once it's been asked. */
async function loseAnswer(page, sb, rowGone) {
  let asked;
  const reached = new Promise(done => { asked = done; });
  const hold = route => {
    if (route.request().method() !== "DELETE") return route.fallback();
    if (rowGone) sb.db.activities = [];
    asked();
  };
  await page.route(/\/rest\/v1\/activities/, hold);
  return async () => { await reached; await page.unroute(/\/rest\/v1\/activities/, hold); };
}
const pulls = sb => sb.log.filter(asksForProfile).length;
async function pulledTimes(sb, n) { // one record each: it also asks when something here changed, a few times at most
  if (!ITEMS) return expect.poll(() => pulls(sb)).toBe(n);
  await expect.poll(() => pulls(sb)).toBeGreaterThanOrEqual(n);
  expect(pulls(sb)).toBeLessThanOrEqual(n + 3);
}
for (const who of ["signed in", "a guest"]) for (const rowGone of [true, false]) {
  test(`O6 (${who}): a reload before Delete walk's answer shows the walk again, and deleting it again works${rowGone ? ", its row already gone" : ""}`, async ({ page }) => {
    const sb = await withHarbor(page, who === "signed in");
    const lost = await loseAnswer(page, sb, rowGone);
    await page.goto("/");
    if (who === "signed in") await pulledTimes(sb, 1);
    await deleteHarbor(page);
    await lost();
    const before = pulls(sb);
    await page.reload();
    if (who === "signed in") await pulledTimes(sb, ITEMS ? before + 1 : 2);
    await expect(page.locator("#walk-title")).toHaveText("Harbor"); // its page, as before the reload
    expect((await walksOnPhone(page)).map(walk => walk.id)).toEqual(["custom:1"]);
    await page.getByRole("button", { name: "Delete walk" }).click();
    await page.getByRole("button", { name: /^Delete$/ }).click();
    await expect(page.getByText("Deleted Harbor.")).toBeVisible();
    expect(sb.db.activities).toEqual([]);
    expect(await walksOnPhone(page)).toEqual([]);
    if (who === "signed in") await expect.poll(() => { // and the account hears of it now
      const { customWalks = [], removed = [] } = sb.db.profile_state[0].data;
      return [customWalks.length, removed.includes("custom:1")];
    }, { timeout: 10_000 }).toEqual([0, true]);
  });
}

// A session lasts an hour, and is renewed by asking. Without a connection that can't be done, and "no session" was taken for
// "nothing on the server": the walk went, "Deleted Harbor." was said, and its row stayed there, with its name taken. Found by a review, 23 Dec 2026.
for (const who of ["a guest", "signed in"]) test(`no connection and a session that ran out (${who}): the walk stays, and that's said`, async ({ page }) => {
  const sb = await withHarbor(page, who === "signed in");
  await page.goto("/");
  if (who === "signed in") await pulledTimes(sb, 1);
  await expect(page.getByRole("button", { name: /^Harbor Your walk/ })).toBeVisible();
  sb.flags.authDown = true;
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), expires_at: 1 })), authKey); // an hour later
  await deleteHarbor(page);
  await expect(page.getByRole("alertdialog").getByRole("alert")).toHaveText("Couldn’t delete this walk. Try again.", { timeout: 12_000 });
  expect((await walksOnPhone(page)).map(walk => walk.id)).toEqual(["custom:1"]);
  expect(sb.db.activities.map(row => row.id)).toEqual(["row-1"]);
  expect((await keptHere(page)).removed ?? []).toEqual([]);
});

// What talks to the server comes in a file of its own, after the walks. Until it was there, and for good if it never came, a
// guest's delete took this browser's copy, said so, and left the server's. Seen on a busy computer, 23 Dec 2026.
test.describe("a guest's delete before the server can be asked", () => {
  const FILE = /_next\/static\/chunks\/lib_supabase_mjs/;
  async function early(page, walk) {
    const sb = await withHarbor(page, false, walk), log = { id: "event-1", user_id: "acct-1", event: "walk_started" };
    sb.db.walk_events = [log];
    let come;
    const comes = new Promise(done => { come = done; });
    await page.route(FILE, async route => await comes === "never" ? route.abort("internetdisconnected") : route.fallback());
    await page.goto("/", { waitUntil: "commit" });
    return { sb, log, come };
  }
  async function deleteAll(page) {
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Settings" }).click();
    await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
    await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  }

  test("Delete walk waits for it, and takes the server's row too", async ({ page }) => {
    const { sb, come } = await early(page);
    await deleteHarbor(page);
    await expect(page.getByRole("button", { name: "Deleting…" })).toBeVisible();
    come();
    await expect(page.getByText("Deleted Harbor.")).toBeVisible();
    expect(sb.db.activities).toEqual([]);
    expect(await walksOnPhone(page)).toEqual([]);
  });

  test("Delete my walk history waits for it, and takes the server's rows too", async ({ page }) => {
    const { sb, come } = await early(page);
    await deleteAll(page);
    await page.waitForTimeout(300);
    expect((await walksOnPhone(page)).map(walk => walk.id), "nothing goes before the server can be asked").toEqual(["custom:1"]);
    come();
    await expect(page.locator(".settings-page .plan-notice")).toHaveText("Your walk history is deleted from this browser.");
    expect([sb.db.activities, sb.db.walk_events]).toEqual([[], []]);
    expect(await walksOnPhone(page)).toEqual([]);
  });

  test("a walk that was only ever in this browser goes at once: a friend's, saved for later", async ({ page }) => {
    await early(page, { ...harbor, id: "saved:share-1", outingId: undefined });
    await deleteHarbor(page);
    await expect(page.getByText("Deleted Harbor.")).toBeVisible(); // and the server's file never came
    expect(await walksOnPhone(page)).toEqual([]);
  });

  test("if it can't be, nothing is deleted, and that's said", async ({ page }) => { // the next try loads it anew: seen on a real build, the dev server doesn't
    const { sb, log, come } = await early(page);
    await deleteAll(page);
    come("never");
    await expect(page.locator(".settings-page [role=alert]")).toHaveText("Couldn’t delete your history. Try again.");
    expect((await walksOnPhone(page)).map(walk => walk.id)).toEqual(["custom:1"]);
    expect(sb.db.walk_events).toEqual([log]);
  });
});

test("O6: a delete that fails online keeps the walk, says so on its confirm, and marks nothing deleted", async ({ page }) => {
  const sb = await withHarbor(page, false);
  const fail = route => route.request().method() === "DELETE"
    ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" }) : route.fallback();
  await page.route(/\/rest\/v1\/activities/, fail);
  await page.goto("/");
  await deleteHarbor(page);
  await expect(page.getByText("Couldn’t delete this walk. Try again.")).toBeVisible();
  const stored = await keptHere(page);
  expect(stored.customWalks.map(walk => walk.id)).toEqual(["custom:1"]);
  expect(stored.removed ?? []).not.toContain("custom:1");
  await page.unroute(/\/rest\/v1\/activities/, fail);
  await page.getByRole("button", { name: /^Delete$/ }).click(); // and the retry goes through
  await expect(page.getByRole("heading", { name: "Find a walk" })).toBeVisible();
  expect(sb.db.activities).toEqual([]);
  expect(await walksOnPhone(page)).toEqual([]);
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
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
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
  await expect.poll(() => sb.log.some(asksForProfile)).toBe(true);
}
async function openPastWalk(page, title) {
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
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
  const stored = await keptHere(page);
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
  await page.getByRole("button", { name: /^Boston Common On \d walks? · Boston Common V/ }).click();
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
// said that a share with no row stays. Photos taken on the way go with their walk (the founder's own walk, 22 Dec 2026).
const shotOn = walkId => ({ [walkId]: { title: "x", shots: [{ at: "2026-12-12T16:20:00.000Z", to: "Hatch Shell", photo: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" }] } });
for (const [what, { row, audience = null, photos = false, gone = false }, says] of [
  ["shared with friends, with an account row", { row: true, audience: "friends" }, "Friends won’t see it any more. This can’t be undone."],
  ["shared by link, with an account row", { row: true, audience: "link" }, "Friends and anyone with the link won’t see it any more. This can’t be undone."],
  ["shared, with no account row", { row: false, audience: "friends" }, "It stays shared with friends. This can’t be undone."],
  ["not shared, with photos taken on the way", { row: true, photos: true }, "Photos taken on the way are deleted too. This can’t be undone."],
  ["shared, with photos, opened from its record", { row: true, audience: "friends", photos: true, gone: true }, "Friends won’t see it any more, and photos taken on the way are deleted too. This can’t be undone."],
  ["neither shared nor with photos", { row: true }, "This can’t be undone."],
]) test(`the Remove confirm of a walk ${what}, says what goes and what stays`, async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-26T17:00:00.000Z")); // in the walk's year: later, its day is named with the year
  const done = { ...took, ...(row ? {} : { activityId: null }), photoPaths: [], ...(gone && { walkId: "custom:gone", title: "Harbor at dusk" }) };
  const sb = await withPastWalk(page, done);
  sb.db.friendships = [];
  sb.db.walk_shares = audience ? [{ id: "share-1", owner: "acct-1", source_key: done.id, activity_id: done.activityId, audience }] : [];
  if (photos) await page.addInitScript(album => localStorage.setItem("routable.walkPhotos.v1", album), JSON.stringify(shotOn(done.walkId)));
  await load(page, sb);
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
  await expect(page.locator(".profile-page .activity header small")).toContainText(audience ? audience === "link" ? "Shared by link" : "Shared with friends" : "Only me"); // your shares have loaded
  await page.locator(".profile-page .feed-list").getByRole("button", { name: done.title }).click();
  await page.getByRole("button", { name: "Remove from your history" }).click();
  await expect(page.getByRole("alertdialog")).toHaveAccessibleName(`Remove your Dec 12 walk from your history? ${says}`);
});
// Found by the founder on 22 Dec 2026: a walk removed from your history left its photos under Photographs.
test("a walk removed takes the photos from that time through it, and only those; a Remove that fails takes none", async ({ page }) => {
  const earlier = { ...took, id: "done-5", completedAt: "2026-12-05T17:00:00.000Z", activityId: null, photoPaths: [] };
  const sb = await withPastWalk(page, { ...took, photoPaths: [] }, [], [{ ...earlier, activityId: "act-5", photoPaths: ["acct-1/act-5/one.jpg"] }]);
  const photo = shotOn("x").x.shots[0].photo, snap = (run, at) => ({ run, at, to: "Hatch Shell", photo });
  const album = { [took.walkId]: { title: took.title, shots: [snap("done-5", "2026-12-05T16:20:00.000Z"), snap("done-12", "2026-12-12T16:20:00.000Z"), snap("done-12", "2026-12-12T16:30:00.000Z")] },
    [harbor.id]: { title: harbor.title, shots: [snap("done-8", "2026-12-08T16:20:00.000Z")] } };
  await page.addInitScript(album => { if (!localStorage.getItem("routable.walkPhotos.v1:acct-1")) localStorage.setItem("routable.walkPhotos.v1:acct-1", album); }, JSON.stringify(album));
  const runs = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("routable.walkPhotos.v1:acct-1"))).flatMap(entry => entry.shots.map(shot => shot.run)));
  let refuse = true;
  await page.route(/\/rest\/v1\/activities\?/, route => refuse && route.request().method() === "DELETE" ? route.fulfill({ status: 500, json: { message: "no" } }) : route.fallback());
  await load(page, sb);
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
  const photographs = page.locator(".photographs .photo-open");
  await expect(photographs).toHaveCount(4);
  await page.locator(".profile-page .feed-list").getByRole("button", { name: took.title }).first().click(); // the latest one
  await page.getByRole("button", { name: "Remove from your history" }).click();
  await page.locator(".activity-delete-confirm .activity-delete-button").click();
  await expect(page.locator(".activity-delete-error")).toBeVisible();
  expect(await runs(), "a Remove that failed").toEqual(["done-5", "done-12", "done-12", "done-8"]);
  refuse = false;
  await page.locator(".activity-delete-confirm .activity-delete-button").click();
  await expect(photographs).toHaveCount(2); // back on Me, where it was opened
  expect(await runs()).toEqual(["done-5", "done-8"]);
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
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("routable.walkPhotos.v1:acct-1"))))).toEqual([harbor.id]); // and they do (each account has its own album here)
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
/** Holds every online delete until the returned function is called; then they fail (500: the server's answer is an error), or go through. */
async function holdDeletes(page, { fail }) {
  let answer;
  const held = new Promise(done => { answer = done; });
  await page.route(/\/(rest\/v1\/activities|storage\/v1\/object)/, async route => {
    if (route.request().method() !== "DELETE") return route.fallback();
    await held;
    if (fail === 500) return route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
    return fail ? route.abort("internetdisconnected") : route.fallback();
  });
  return answer;
}
// The four kinds of walk with a delete: its record, your walks, and what its delete says
const couldnt = { "Delete walk": "Couldn’t delete this walk. Try again.", "Remove from your history": "Couldn’t remove this walk from your history. Try again." };
const kinds = {
  "a walk you logged": { done: strolled, walks: [stroll], label: "Delete walk", busy: "Deleting…" },
  "a walk you saved": { done: took, walks: [harbor], label: "Delete walk", busy: "Deleting…", saved: true },
  "a walk you took": { done: took, walks: [], label: "Remove from your history", busy: "Removing…" },
  "a walk you took whose walk is gone": { done: { ...took, walkId: "custom:a", title: "Gone A" }, walks: [], label: "Remove from your history", busy: "Removing…" },
};
async function withKind(page, { done, walks, saved }) {
  const sb = await withPastWalk(page, done, walks);
  if (saved) sb.db.activities.push({ id: "row-1", user_id: "acct-1", name: "Harbor", status: "planned" });
  return sb;
}
const openKind = (page, { done, saved }) => saved ? page.getByRole("button", { name: /^Harbor Your walk/ }).click() : openPastWalk(page, done.title);
const ids = ({ completions = [], customWalks = [], removed = [] }) => ({ completions: completions.map(item => item.id), customWalks: customWalks.map(item => item.id), removed });
const inAccount = sb => ids(sb.db.profile_state[0].data);
const inBrowser = async page => ids(await keptHere(page));
const LATE = 2500; // ms: past the 1.5 s pause before the account's copy is saved
async function startDelete(page, label, busy) {
  await page.locator("#sheet").getByRole("button", { name: label }).click();
  await page.locator(".activity-delete-confirm .activity-delete-button").click();
  await expect(page.getByRole("button", { name: busy })).toBeVisible();
}
const history = page => keptHere(page).then(profile => profile.completions.map(item => item.id));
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
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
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
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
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

// QA, 2026-12-20 (High): with a slow answer the walk you'd started vanished with no End, or the app crashed after I'm here.
for (const fail of [false, 500]) for (const here of [false, true]) {
  test(`a saved walk you start${here ? ", and are at the first stop of," : ""} while its delete is on its way goes on and can be ended, when the delete ${fail ? "fails" : "goes through"}`, async ({ page }) => {
    const sb = await withKind(page, kinds["a walk you saved"]);
    const answer = await holdDeletes(page, { fail });
    await load(page, sb);
    await openKind(page, kinds["a walk you saved"]);
    await startDelete(page, "Delete walk", "Deleting…");
    await page.locator("#sheet .plan-bar").getByRole("button", { name: "Start walk" }).click();
    const atStop = page.getByRole("button", { name: /^I’m here$/ });
    await expect(atStop).toBeVisible();
    if (here) await atStop.click();
    await page.waitForTimeout(LATE);
    const answered = page.waitForResponse(response => response.request().method() === "DELETE");
    answer();
    await answered;
    const left = fail ? ["custom:1"] : [];
    await expect.poll(async () => [(await walksOnPhone(page)).map(walk => walk.id), inAccount(sb).customWalks], { timeout: 10_000 }).toEqual([left, left]);
    if (!here) await atStop.click();
    await page.getByRole("button", { name: /^Walk to / }).first().click();
    await expect(atStop).toBeVisible();
    await page.getByRole("button", { name: "End", exact: true }).click();
    await page.getByRole("button", { name: "End walk", exact: true }).click();
    await expect(page.locator(".finish-from")).toHaveText("From Harbor"); // a stop was reached: its finish card (durability spec §9.1)
    await page.getByRole("button", { name: "Done", exact: true }).click(); // and the list says what came of the delete
    await expect(page.locator("#sheet").getByText(fail ? "Couldn’t delete Harbor. Try again." : "Deleted Harbor.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Harbor Your walk/ })).toHaveCount(fail ? 1 : 0);
  });
}

test("a saved walk you're on when its delete goes through can still be resumed after a reload", async ({ page }) => {
  const kind = kinds["a walk you saved"];
  const sb = await withKind(page, kind);
  const answer = await holdDeletes(page, { fail: false });
  await load(page, sb);
  await openKind(page, kind);
  await startDelete(page, kind.label, kind.busy);
  await page.locator("#sheet .plan-bar").getByRole("button", { name: "Start walk" }).click();
  await expect(page.getByRole("button", { name: /^I’m here$/ })).toBeVisible();
  answer();
  await expect.poll(() => walksOnPhone(page)).toEqual([]);
  await page.reload();
  await expect(page.locator("#walk-title")).toHaveText("Harbor");
  await expect(page.getByRole("button", { name: /Resume/ }).first()).toBeVisible();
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

// QA, 2026-12-20 (High): a delete that failed after more than 1.5 s lost the walk anyway, here and in the account, while
// the app said it couldn't be deleted.
for (const [what, kind] of Object.entries(kinds)) test(`${what}: a delete that fails late loses nothing, here or in the account, also after a reload`, async ({ page }) => {
  const sb = await withKind(page, kind);
  const before = { completions: ["done-12"], customWalks: kind.walks.map(walk => walk.id), removed: [] };
  const answer = await holdDeletes(page, { fail: 500 });
  await load(page, sb);
  await openKind(page, kind);
  await startDelete(page, kind.label, kind.busy);
  await page.waitForTimeout(LATE);
  expect([await inBrowser(page), inAccount(sb)], "before the answer").toEqual([before, before]);
  answer();
  await expect(page.locator(".activity-delete-error")).toHaveText(couldnt[kind.label]);
  await page.getByRole("button", { name: "All walks" }).click();
  await openKind(page, kind); // still listed
  await page.getByRole("button", { name: "All walks" }).click();
  const saves = () => sb.log.filter(savesProfile).length;
  const [pulled, saved] = [pulls(sb), saves()];
  await page.reload();
  await expect.poll(() => pulls(sb)).toBeGreaterThan(pulled);
  if (!ITEMS) await expect.poll(saves, { timeout: 10_000 }).toBeGreaterThan(saved); // this browser's copy has gone up again
  else { await page.waitForTimeout(2500); expect(saves(), "one record each: nothing changed, so nothing goes up").toBe(saved); }
  expect([await inBrowser(page), inAccount(sb)], "after the reload").toEqual([before, before]);
  await openKind(page, kind);
});

// The same decision for a walk with a history entry: a lost answer brings it back, and a second delete finishes the job
for (const what of ["a walk you logged", "a walk you took"]) test(`O6: ${what}, reloaded before its delete's answer, is still there; deleting it again works with its row gone`, async ({ page }) => {
  const kind = kinds[what];
  const sb = await withKind(page, kind);
  const lost = await loseAnswer(page, sb, true);
  await load(page, sb);
  await openKind(page, kind);
  await startDelete(page, kind.label, kind.busy);
  await lost();
  await page.goto("/");
  await expect.poll(() => pulls(sb)).toBeGreaterThan(1);
  await openKind(page, kind);
  await page.locator("#sheet").getByRole("button", { name: kind.label }).click();
  await page.locator(".activity-delete-confirm .activity-delete-button").click();
  await expect.poll(() => history(page)).toEqual([]);
  await expect.poll(() => inAccount(sb), { timeout: 10_000 }).toMatchObject({ completions: [], customWalks: [], removed: expect.arrayContaining(["done-12"]) });
});

// QA, 2026-12-20 (Medium): the confirm box covered the line that says the delete failed, so nothing seemed to happen.
for (const [what, kind] of Object.entries(kinds)) for (const [device, size] of [["phone", { width: 390, height: 664 }], ["desktop", { width: 1280, height: 800 }]]) {
  test(`${what}, on a ${device}: a delete that fails says so where you can read it`, async ({ page }) => {
    await page.setViewportSize(size);
    const sb = await withKind(page, kind);
    (await holdDeletes(page, { fail: 500 }))(); // answered at once
    await load(page, sb);
    await openKind(page, kind);
    await page.locator("#sheet").getByRole("button", { name: kind.label }).click();
    await page.locator(".activity-delete-confirm .activity-delete-button").click();
    const line = page.locator(".activity-delete-error");
    await expect(line).toHaveText(couldnt[kind.label]);
    await expect.poll(() => readable(line)).toBe(true); // in view, with nothing over it
  });
}

// QA N6: the restored draft is still judged against the walk it was made from, so what Cancel threw away can be saved at once
test("a Modify edit cancelled and brought back with Edits discarded saves as it was; undone by hand, it's No changes yet again", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Modify" }).click();
  const bar = page.locator("#sheet .plan-bar"), save = bar.locator("button").last();
  await expect(save).toHaveText("No changes yet");
  await page.getByRole("button", { name: "Move Hatch Shell up" }).click();
  const restore = async () => {
    await bar.getByRole("button", { name: "Cancel" }).click();
    await page.locator(".arrival-toast").filter({ hasText: "Edits discarded" }).getByRole("button").first().click();
  };
  await restore();
  await expect(save).toHaveText("Save walk");
  await page.getByRole("button", { name: "Move Hatch Shell down" }).click();        // back to the walk's own order
  await expect(save).toHaveText("No changes yet");
  await page.getByRole("button", { name: "Remove Public Garden" }).click();
  await restore();
  await restore();                                                                   // cancelled again, untouched: still offered back
  await save.click();
  await page.getByText(SAVED).first().waitFor();
  const [saved] = await walksOnPhone(page);
  expect(saved.stops.map(stop => stop.name)).not.toContain("Public Garden");
});
