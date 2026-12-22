import { test, expect, PAGE_NOW } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
// What a person is promised about their walks (docs/architecture/journey-data.md): a walk is kept as far as it went, it's one
// entry however it ends, and nothing leaves this browser unsaid. Saving as production does it today: one row per account.
test.use({ viewport: { width: 390, height: 844 } });

const ESPLANADE = "esplanade-sunset-loop", HOUR = 3_600_000;
const shoot = async (page, name) => { if (process.env.LOOK) { await page.waitForTimeout(900); await page.screenshot({ path: `${process.env.LOOK}/${name}.png` }); } };
const profile = page => page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile") ?? "{}"));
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
  await expect(button(page, "End")).toHaveCount(0); // one way to end at a time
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
  expect(await walks(page)).toEqual([]);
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
    Storage.prototype.setItem = function (key, value) { if (key === "routable-profile") throw new DOMException("full", "QuotaExceededError"); return put.call(this, key, value); };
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
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => /profile|walkSession|walkPhotos|finds|synced|kept/.test(key)))).toEqual([]);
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
  await expect.poll(() => sb.log.some(entry => entry.path === "/rest/v1/profile_state")).toBe(true);
  sb.flags.failRest = true;
  await end(page);
  await button(page, "Done").click();
  await settings(page);
  await button(page, "Sign out").click();
  const step = page.getByRole("group", { name: "Sign out and remove it" });
  await expect(step).toContainText("Esplanade Sunset Loop hasn’t reached your account yet, so signing out now would remove it from this browser.");
  await expect(button(page, "Stay signed in")).toBeFocused();
  await shoot(page, "sign-out");
  await button(page, "Stay signed in").click();
  await expect(button(page, "Sign out")).toBeFocused();
  expect(await walks(page)).toHaveLength(1);
  await button(page, "Sign out").click();
  await expect(step).toBeVisible();
  sb.flags.failRest = false; // the account can be reached again
  await button(page, "Try saving it again").click();
  await expect(page.getByText("Signed out. Your walks are in your account.")).toBeVisible();
  expect(inAccount(sb)).toEqual(["ended_early"]);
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
  await expect.poll(() => sb.log.some(entry => entry.path === "/rest/v1/profile_state")).toBe(true);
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
