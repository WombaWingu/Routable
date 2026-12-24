import { test, expect, ITEMS, PAGE_NOW, keptHere, secondTab } from "./test.mjs";
import { still } from "./frames.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor, PROFILE_URL } from "./fake-supabase.mjs";
// What a person is promised about their walks (docs/architecture/journey-data.md): a walk is kept as far as it went, it's one
// entry however it ends, and nothing leaves this browser unsaid. Saving as production does it today: one row per account.
test.use({ viewport: { width: 390, height: 844 } });

const ESPLANADE = "esplanade-sunset-loop", HOUR = 3_600_000;
const shoot = async (page, name) => { if (process.env.LOOK) { await page.waitForTimeout(900); await page.screenshot({ path: `${process.env.LOOK}/${name}.png` }); } };
const profile = page => keptHere(page);
const walks = async page => (await profile(page)).completions ?? [];
const button = (page, name) => page.getByRole("button", { name, exact: true });
const panel = page => page.getByRole("group", { name: "End the walk here" });
async function start(page, { stops = 1, walk = ESPLANADE } = {}) { // stops: how many you reach before walking on
  await page.goto(`/?walk=${walk}`);
  await button(page, "Start walk").click();
  for (let i = 0; i < stops; i++) {
    await button(page, "I’m here").click();
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
}
async function end(page) {
  await button(page, "End").click();
  await button(page, "End walk").click();
}
async function finish(page) {
  for (;;) {
    await button(page, "I’m here").click();
    const last = button(page, "Finish the walk");
    if (await last.isVisible()) return last.click();
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
}
/** Signed in as this account in this browser, from the next load on. */
const signIn = (page, user) => page.evaluate(([key, session]) => { localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0"); }, [authKey, JSON.stringify(sessionFor(user))]);
async function account(page, id = "acct-1") {
  const me = fakeUser(id), sb = await fakeSupabase(page, { account: me });
  sb.db.profiles.push({ id, display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  await page.goto("/");
  await signIn(page, me);
  return sb;
}
const inAccount = (sb, id = "acct-1") => (sb.db.profile_state.find(row => row.user_id === id)?.data.completions ?? []).map(item => item.status);
async function settings(page) {
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
  await page.getByRole("button", { name: "Settings" }).click();
}
const PHOTO = "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==";

test("End says what's kept before it ends, Keep walking is the safe choice, and the walk is kept as far as it went", async ({ page }) => {
  await start(page, { stops: 2 });
  await page.clock.setFixedTime(new Date(PAGE_NOW.getTime() + 38 * 60_000));
  await button(page, "End").click();
  await expect(panel(page)).toContainText(/^End the walk here.+ and .+ go to your Boston\./);
  await expect(button(page, "Keep walking")).toBeFocused();
  await expect(button(page, "End")).toBeDisabled(); // one way to end at a time, and the row under the question stays as it was
  await shoot(page, "end-panel");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(button(page, "End")).toBeFocused();
  await end(page);
  const card = page.locator(".finish");
  await expect(card.getByRole("heading", { level: 2 }).first()).toHaveText(/^You walked to /);
  await expect(card.locator(".finish-line")).toHaveText("2 stops · 38 min"); // the time it took, and no distance: nobody measured it
  await expect(card.locator(".finish-from")).toHaveText("From Esplanade Sunset Loop");
  await expect(page.locator(".arrival-toast")).toHaveCount(0);
  await expect(page.getByText(/You can pick it back up until 12:38.AM tomorrow\./)).toBeVisible();
  await shoot(page, "ended-early");
  const [kept, ...others] = await walks(page);
  expect(others).toEqual([]);
  expect(kept).toMatchObject({ status: "ended_early", endReason: "user", took: 38, miles: null, visited: [0, 1] });
  expect(kept.walked).toHaveLength(2);
  await button(page, "Done").click();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
  await expect(page.getByText(new RegExp(`Ended at ${kept.walked[1].name}`)).first()).toBeAttached();
  await shoot(page, "me");
});

test("resumed and finished, it's still one walk, now walked to its end", async ({ page }) => {
  await start(page, { stops: 1 });
  await end(page);
  const [early] = await walks(page);
  await button(page, "Resume walk").click();
  await finish(page);
  await expect(page.locator(".finish")).toContainText("You walked Esplanade Sunset Loop");
  const [done, ...others] = await walks(page);
  expect(others).toEqual([]);
  expect(done).toMatchObject({ id: early.id, status: "completed" });
});

test("resumed and ended again, it's still one walk, as far as it went the second time", async ({ page }) => {
  await start(page, { stops: 1 });
  await end(page);
  await button(page, "Done").click();
  await page.goto(`/?walk=${ESPLANADE}`); // a reload: Resume is still on its page
  await button(page, "Resume walk").click();
  await button(page, "I’m here").click();
  await page.getByRole("button", { name: /^Walk to / }).click();
  await end(page);
  await expect.poll(async () => (await walks(page)).map(item => item.visited)).toEqual([[0, 1]]);
});

test("ended before the first stop with nothing made: End says so, nothing is kept, and Resume brings it back", async ({ page }) => {
  await start(page, { stops: 0 });
  await button(page, "End").click();
  await expect(panel(page)).toContainText("You haven’t reached a stop yet, so this walk won’t go to your Boston.");
  await button(page, "End walk").click();
  await expect(page.locator(".arrival-toast")).toContainText("Walk ended before the first stop");
  await expect(page.locator("#walk-title")).toBeFocused(); // at the head of the walk's page, not down at its last button
  await expect(page.locator("#walk-title")).toBeInViewport();
  expect(await walks(page)).toEqual([]);
  expect(await page.evaluate(() => scrollY)).toBe(0); // the message is over the map: a page moved up would hide it
  await page.locator(".arrival-toast").getByRole("button", { name: "Resume" }).click();
  await expect(button(page, "I’m here")).toBeVisible();
});

test("a walk nobody came back to is kept at its last stop after 12 hours, without a word and without Resume", async ({ page }) => {
  await start(page, { stops: 2 });
  await page.clock.setFixedTime(new Date(PAGE_NOW.getTime() + 13 * HOUR));
  await page.goto("/");
  await expect.poll(async () => (await walks(page)).map(item => [item.status, item.endReason, item.visited])).toEqual([["ended_early", "timeout", [0, 1]]]);
  expect(new Date((await walks(page))[0].endedAt).getTime() - PAGE_NOW.getTime()).toBeLessThan(HOUR); // when it stopped, not when you looked
  await expect(button(page, "Resume walk")).toHaveCount(0);
  await page.reload();
  await page.getByRole("heading", { name: "Find a walk" }).waitFor();
  expect(await walks(page)).toHaveLength(1);
});

test("starting over, or starting another walk, keeps the interrupted one", async ({ page }) => {
  await start(page, { stops: 1 });
  await page.reload();
  await expect(button(page, "Resume walk")).toBeVisible();
  await still(page); // the sheet slides in: tapped on the way, the button is somewhere else by then
  await button(page, "Start over").click();
  await expect(button(page, "I’m here")).toBeVisible();
  await expect.poll(async () => (await walks(page)).map(item => [item.status, item.endReason])).toEqual([["ended_early", "replaced"]]);
  await finish(page);
  await expect.poll(async () => (await walks(page)).map(item => item.status)).toEqual(["completed", "ended_early"]);
});

test("deleted from its finish card, an ended walk is gone and can't be picked back up", async ({ page }) => {
  await start(page, { stops: 1 });
  await end(page);
  await button(page, "Delete this walk").click();
  await button(page, "Delete walk").click();
  await expect.poll(() => walks(page)).toEqual([]);
  await page.goto(`/?walk=${ESPLANADE}`);
  await expect(button(page, "Start walk")).toBeVisible();
  await expect(button(page, "Resume walk")).toHaveCount(0);
});

test("a full browser never says a walk is saved, and saves it once there's room", async ({ page }) => {
  await start(page, { stops: 1 });
  await page.evaluate(() => {
    const put = Storage.prototype.setItem;
    window.makeRoom = () => { Storage.prototype.setItem = put; };
    Storage.prototype.setItem = function (key, value) { if (key === "routable-profile" || key.startsWith("rt2:guest:i:walk:")) throw new DOMException("full", "QuotaExceededError"); return put.call(this, key, value); };
  });
  await finish(page);
  const line = page.locator(".finish-saved");
  await expect(line).toContainText("This browser is out of room, so this walk isn’t kept yet.");
  await page.evaluate(() => window.makeRoom());
  await line.getByRole("button", { name: "Try again" }).click();
  await expect(line).toContainText("Saved, and only this browser can open it.");
  expect(await walks(page)).toHaveLength(1);
});

test("signing out with everything saved asks nothing, says where the walks are, and leaves nothing here", async ({ page }) => {
  const sb = await account(page);
  await start(page, { stops: 1 });
  await end(page);
  await expect.poll(() => inAccount(sb), { timeout: 8000 }).toEqual(["ended_early"]);
  await button(page, "Done").click();
  await settings(page);
  await button(page, "Sign out").click();
  await expect(page.getByText("Signed out. Your walks are in your account.")).toBeVisible();
  await shoot(page, "signed-out");
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter(key => /profile|walkSession|walkPhotos|finds|synced|kept/.test(key)))).toEqual([]); // cleared just after it says so
});

test("signing out in the middle of a walk keeps it, in the account, as far as it went", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 }); // a phone has no way to Settings while a walk is on
  const sb = await account(page);
  await start(page, { stops: 2 });
  await settings(page);
  await button(page, "Sign out").click();
  await expect(page.getByText("Signed out. Your walks are in your account.")).toBeVisible();
  expect(inAccount(sb)).toEqual(["ended_early"]);
});

test("signing out with a walk the account doesn't have names it, and keeps it until you say", async ({ page }) => {
  const sb = await account(page);
  await start(page, { stops: 1 });
  await expect.poll(() => sb.log.some(entry => PROFILE_URL.test(entry.path))).toBe(true);
  sb.flags.failRest = true;
  await end(page);
  await button(page, "Done").click();
  await settings(page);
  await button(page, "Sign out").click();
  const step = page.getByRole("group", { name: "Sign out and remove it" });
  await expect(step).toContainText("Esplanade Sunset Loop hasn’t reached your account yet, so signing out now would remove it from this browser.");
  await expect(button(page, "Stay signed in")).toBeFocused();
  await expect(button(page, "Stay signed in")).toHaveAccessibleDescription(/^Esplanade Sunset Loop hasn’t reached your account yet/); // heard, not only seen
  await shoot(page, "sign-out");
  await button(page, "Stay signed in").click();
  await expect(button(page, "Sign out")).toBeFocused();
  expect(await walks(page)).toHaveLength(1);
  await button(page, "Sign out").click();
  await expect(step).toBeVisible();
  sb.flags.failRest = false; // the account can be reached again, slowly
  let answer;
  const slow = new Promise(done => { answer = done; });
  await page.route(/\/rest\/v1\//, async route => { await slow; await route.fallback(); });
  await button(page, "Try saving it again").click();
  await expect(button(page, "Stay signed in")).toBeDisabled(); // it's on its way: there's no staying any more
  answer();
  await expect(page.getByText("Signed out. Your walks are in your account.")).toBeVisible();
  expect(inAccount(sb)).toEqual(["ended_early"]);
});

test("signing out names a comment that never went, and keeps the walk another tab was on", async ({ page }) => {
  const sb = await account(page);
  await page.goto("/");
  await settings(page);
  if (ITEMS) await expect.poll(() => page.evaluate(() => localStorage.getItem("rt2:acct-1:meta"))).toContain('"legacyImported":true'); // the account has answered
  else await expect.poll(() => page.evaluate(() => localStorage.getItem("routable-synced:acct-1"))).not.toBeNull();
  await page.evaluate(() => {
    localStorage.setItem("routable.unsent.v1", JSON.stringify({ "share:s-1:acct-1": { draft: "", items: [{ id: "c-1", body: "See you there", created_at: "2026-12-20T10:00:00Z" }] } }));
    localStorage.setItem("routable.walkSession.v1.acct-1", JSON.stringify({ walkId: "esplanade-sunset-loop", step: 2, arrived: false, skipped: [], at: Date.now(),
      run: { activityId: "00000000-0000-4000-8000-0000000000aa", startedAt: new Date().toISOString() } }));
  });
  await button(page, "Sign out").click();
  await expect(page.getByText("Your latest changes haven’t reached your account yet, so signing out now would remove them from this browser.")).toBeVisible();
  await expect.poll(() => inAccount(sb), { timeout: 8000 }).toEqual(["ended_early"]); // the other tab's walk, as far as it went
  await button(page, "Sign out and remove them").click();
  await expect(page.getByText("Signed out.", { exact: true })).toBeVisible();
});

// ---------- two tabs of one browser: the first was open all along and hasn't been loaded since ----------
const TRAIL = "freedom-trail-lite";
const returnTo = page => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // you're on that tab again
const kept = async page => { const { completions = [], favorites = [] } = await profile(page); return { walks: completions.map(item => item.walkId), hearts: favorites }; };

async function walkInSecondTab(context) {
  const other = await secondTab(context);
  await start(other, { stops: 0 });
  await finish(other);
  await expect(other.locator(".finish-saved")).toBeVisible();
  return other;
}
const oneWalk = async page => {
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
  await expect(page.locator(".your-boston-head p")).toHaveText(/^One walk/);
};

test("a guest's walk finished in a second tab stays, whatever the first saves next", async ({ page, context }) => {
  await page.goto(`/?walk=${TRAIL}`);
  await expect(button(page, "Start walk")).toBeVisible();
  await walkInSecondTab(context);
  await page.locator(".heart-button").first().click();
  await expect.poll(() => kept(page)).toEqual({ walks: [ESPLANADE], hearts: [TRAIL] });
  await button(page, "All walks").click();
  await oneWalk(page);
  await page.reload();
  await expect.poll(() => kept(page)).toEqual({ walks: [ESPLANADE], hearts: [TRAIL] });
});

for (const [place, back] of [["tab", returnTo], ["window beside it", page => page.evaluate(() => window.dispatchEvent(new Event("focus")))]]) {
  test(`back on a ${place}, a guest finds the walk they finished in another one`, async ({ page, context }) => {
    await page.goto(`/?walk=${TRAIL}`);
    await expect(button(page, "Start walk")).toBeVisible();
    await walkInSecondTab(context);
    await back(page);
    await button(page, "All walks").click();
    await oneWalk(page);
  });
}

test("a guest's walk history deleted in one tab stays deleted, whatever another tab saves next", async ({ page, context }) => {
  await start(page, { stops: 1 });
  await end(page);
  await button(page, "Done").click();
  const other = await secondTab(context);
  await other.goto(`/?walk=${TRAIL}`);
  await expect(button(other, "Start walk")).toBeVisible();
  await settings(page);
  await page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  await page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  await expect.poll(() => kept(page)).toEqual({ walks: [], hearts: [] });
  await returnTo(other);
  await other.locator(".heart-button").first().click();
  await expect.poll(() => kept(other)).toEqual({ walks: [], hearts: [TRAIL] });
});

test("the account out of reach: a walk finished in a second tab is named when the first signs out, and stays when it saves something", async ({ page, context }) => {
  const sb = await account(page), other = await secondTab(context), sbOther = await fakeSupabase(other, { account: fakeUser("acct-1") });
  await page.goto("/");
  await expect.poll(() => sb.log.some(entry => PROFILE_URL.test(entry.path))).toBe(true); // the account has answered here
  sb.flags.failRest = sbOther.flags.failRest = true;
  await start(other, { stops: 1 });
  await end(other);
  await other.close();
  await settings(page);
  await button(page, "Sign out").click();
  await expect(page.getByRole("group", { name: "Sign out and remove it" })).toContainText("Esplanade Sunset Loop hasn’t reached your account yet");
  await button(page, "Stay signed in").click();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Map", exact: true }).click();
  await page.locator(".route-card").first().click();
  await page.locator(".heart-button").first().click();
  await expect.poll(async () => (await kept(page)).hearts.length).toBe(1);
  expect((await kept(page)).walks).toEqual([ESPLANADE]);
});

test("a walk finished in a second tab while the first asks about signing out is asked about too, before it goes", async ({ page, context }) => {
  const sb = await account(page), other = await secondTab(context), sbOther = await fakeSupabase(other, { account: fakeUser("acct-1") });
  await page.goto(`/?walk=${TRAIL}`);
  await expect.poll(() => sb.log.some(entry => PROFILE_URL.test(entry.path))).toBe(true);
  sb.flags.failRest = sbOther.flags.failRest = true;
  await page.locator(".heart-button").first().click();
  await button(page, "All walks").click();
  await settings(page);
  await button(page, "Sign out").click();
  await expect(page.getByText("Your latest changes haven’t reached your account yet, so signing out now would remove them from this browser.")).toBeVisible();
  await start(other, { stops: 0 });
  await finish(other);
  await expect(other.locator(".finish-saved")).toBeVisible();
  const box = await button(page, "Sign out and remove them").boundingBox(), tap = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await tap(); // said of the heart
  await page.waitForTimeout(150);
  await tap(); // a thumb that bounces says nothing of the question that's there now
  await expect(button(page, "Sign out and remove them")).toBeEnabled();
  await expect(page.getByText("Esplanade Sunset Loop and your latest changes haven’t reached your account yet, so signing out now would remove them from this browser.")).toBeVisible();
  expect((await kept(page)).walks).toEqual([ESPLANADE]);
  // a photo taken in the other tab, too, and this time the answer is a key
  await page.evaluate(photo => localStorage.setItem("routable.walkPhotos.v1:acct-1", JSON.stringify({ x: { title: "X", shots: [{ photo, at: "2026-12-20T10:00:00Z", run: "r" }] } })), PHOTO);
  await button(page, "Sign out and remove them").press("Enter");
  await expect(page.getByText("A photo from your walks is kept only in this browser.")).toBeVisible();
  await expect(button(page, "Stay signed in")).toBeFocused();
  await button(page, "Sign out and remove them").click(); // of all of it
  await expect(page.getByText("Signed out.", { exact: true })).toBeVisible();
});

test("photos are only in this browser, so signing out offers to save them first", async ({ page }) => {
  await account(page);
  await page.goto("/");
  await page.evaluate(photo => localStorage.setItem("routable.walkPhotos.v1:acct-1", JSON.stringify({ x: { title: "X", shots: [{ photo, at: "2026-12-20T10:00:00Z", run: "r" }, { photo, at: "2026-12-20T10:01:00Z", run: "r" }] } })), PHOTO);
  await page.reload();
  await settings(page);
  await button(page, "Sign out").click();
  await expect(page.getByText("2 photos from your walks are kept only in this browser. Save them before you sign out.")).toBeVisible();
  await shoot(page, "sign-out-photos");
  const saved = page.waitForEvent("download");
  await button(page, "Save 2 photos").click();
  expect((await saved).suggestedFilename()).toMatch(/^ontheway-\d\.gif$/);
  await button(page, "Sign out without them").click();
  await expect(page.getByText("Signed out.", { exact: true })).toBeVisible(); // and no claim about what was left behind
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.includes("walkPhotos")))).toEqual([]);
});

test("the next account in this browser sees nothing of the last one's, whose unsaved walk is there when it's back", async ({ page }) => {
  const sb = await account(page);
  await start(page, { stops: 1 });
  await expect.poll(() => sb.log.some(entry => PROFILE_URL.test(entry.path))).toBe(true);
  sb.flags.failRest = true;
  await end(page);
  await page.evaluate(photo => localStorage.setItem("routable.walkPhotos.v1:acct-1", JSON.stringify({ x: { title: "Private", shots: [{ photo, at: "1", run: "r" }] } })), PHOTO);
  expect(await walks(page)).toHaveLength(1);
  // the first account's session ends by itself, and someone else signs in
  const other = await fakeSupabase(page, { account: fakeUser("acct-2") });
  other.db.profiles.push({ id: "acct-2", display_name: "Sam", avatar_path: "preset:sailboat", username: "sam" });
  await signIn(page, fakeUser("acct-2"));
  await page.goto("/");
  await expect.poll(async () => (await profile(page)).owner).toBe("acct-2");
  expect(await walks(page)).toEqual([]);
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Sam" })).toBeVisible();
  await expect(page.locator(".profile-page").getByText("Esplanade Sunset Loop")).toHaveCount(0);
  await expect(page.getByText("Private")).toHaveCount(0);
  await page.waitForTimeout(2000); // longer than a save waits
  expect(other.db.profile_state.flatMap(row => row.data.completions ?? [])).toEqual([]); // nor in their account
  // and the first comes back
  const again = await fakeSupabase(page, { account: fakeUser("acct-1") });
  await signIn(page, fakeUser("acct-1"));
  await page.goto("/");
  await expect.poll(() => inAccount(again), { timeout: 8000 }).toEqual(["ended_early"]);
});

// Someone's session ended here by itself, or they signed out on a version that left their copy behind: whoever comes next
// must see none of it, from the first moment, whether or not their own account has answered.
const LEFT = { owner: "acct-1", completions: [{ id: "a-1", walkId: "cannoli-showdown", title: "Their private walk", area: "North End", category: "Food",
  path: [], stops: 3, miles: 1.1, minutes: 50, completedAt: "2026-12-10T15:00:00.000Z" }], lists: [{ id: "l-1", name: "Their list", walkIds: ["cannoli-showdown"] }] };
const openMe = page => page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
const back = async page => { // the first account signs in here again
  const again = await fakeSupabase(page, { account: fakeUser("acct-1") });
  await signIn(page, fakeUser("acct-1"));
  await page.goto("/");
  return again;
};
const titles = (sb, id) => (sb.db.profile_state.filter(row => row.user_id === id).at(-1)?.data.completions ?? []).map(item => item.title);

test("signed in where someone else's walks are still kept, before the account answers: none of theirs shows, yours stay yours, and signing out leaves theirs", async ({ page }) => {
  const sb = await account(page, "acct-2");
  let answers = false;
  await page.route(PROFILE_URL, route => answers || route.request().method() !== "GET" ? route.fallback() : route.abort("internetdisconnected"));
  await page.evaluate(left => localStorage.setItem("routable-profile", JSON.stringify(left)), LEFT);
  await page.goto("/");
  await openMe(page);
  await page.waitForTimeout(1000);
  await expect(page.locator(".profile-page").getByText("Their private walk")).toHaveCount(0);
  await expect(page.getByText("Their list")).toHaveCount(0);
  // yours, walked before the account answered
  await start(page, { stops: 0 });
  await finish(page);
  await button(page, "Done").click();
  expect((await walks(page)).map(walk => walk.title)).toEqual(["Esplanade Sunset Loop"]);
  answers = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => titles(sb, "acct-2"), { timeout: 15_000 }).toEqual(["Esplanade Sunset Loop"]);
  await settings(page);
  await button(page, "Sign out").click();
  await expect(page.getByText("Signed out. Your walks are in your account.")).toBeVisible({ timeout: 10_000 });
  // and theirs are there when they're back, without yours
  const again = await back(page);
  await expect.poll(() => titles(again, "acct-1"), { timeout: 10_000 }).toEqual(["Their private walk"]);
});

test("your own walks still show when your account is slow to answer and you go on without it", async ({ page }) => {
  await account(page);
  await page.evaluate(([key, left]) => {
    localStorage.setItem("routable-profile", JSON.stringify(left));
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), expires_at: 1 }));
  }, [authKey, LEFT]);
  await page.route(/\/auth\/v1\//, () => {}); // never answers
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click({ timeout: 10_000 });
  await openMe(page);
  await expect(page.locator(".profile-page").getByText("Their private walk").first()).toBeVisible();
});

test("going on as a guest where someone's account walks are still kept: none of theirs shows, and a guest's walk isn't put with them", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/");
  await page.evaluate(left => { localStorage.setItem("routable-profile", JSON.stringify(left)); localStorage.setItem("routable-guest-mode", "1"); }, LEFT);
  await page.goto("/");
  await openMe(page);
  await page.waitForTimeout(500);
  await expect(page.locator(".profile-page").getByText("Their private walk")).toHaveCount(0);
  await start(page, { stops: 0 });
  await finish(page);
  await button(page, "Done").click();
  expect((await walks(page)).map(walk => walk.title)).toEqual(["Esplanade Sunset Loop"]);
  const theirs = await page.evaluate(key => localStorage.getItem(key), ITEMS ? "routable-profile" : "routable-kept:acct-1"); // one record each: the old copy waits where it was, with its owner's name on it
  expect(JSON.parse(theirs).completions.map(walk => walk.title)).toEqual(["Their private walk"]);
  if (ITEMS) expect(JSON.parse(theirs).owner).toBe("acct-1");
});

test("opened with no signal, the account's walks arrive once it's back, with nothing to tap", async ({ page }) => {
  const sb = await account(page);
  sb.db.profile_state.push({ user_id: "acct-1", data: { completions: [{ id: "far", walkId: ESPLANADE, title: "Walked on my other phone", completedAt: "2026-12-19T15:00:00Z", stops: 2, miles: 1, minutes: 30, path: [] }] } });
  const down = route => route.abort("internetdisconnected");
  await page.route(/\/rest\/v1\//, down);
  await page.goto("/");
  await page.waitForTimeout(10_500); // its tries are spent
  expect(await walks(page)).toEqual([]);
  await page.unroute(/\/rest\/v1\//, down);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(async () => (await walks(page)).map(item => item.id)).toEqual(["far"]);
});
