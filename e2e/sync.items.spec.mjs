import { expect, nav, phone, test } from "./social-town.mjs";
import { socialDb } from "./social-db.mjs";
import { authKey, fakeUser, sessionFor } from "./fake-supabase.mjs";
import { ids } from "../supabase/tests/pglite.mjs";
// One record per walk, in the app itself: a phone and a laptop on one account, over the real migrations. What the core does
// on its own, race by race, is in supabase/tests/saved.test.mjs; here it's what the person sees and what's in the database.
test.describe.configure({ timeout: 90_000 }); // two devices and a database each
const { A: ME } = ids, ESPLANADE = "esplanade-sunset-loop";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const online = page => page.evaluate(() => window.dispatchEvent(new Event("online"))); // the signal is back: it asks at once
const rows = async (sb, who = ME) => (await sb.db.query("select key, value, deleted from public.profile_items where user_id = $1 order by key", [who])).rows;
const walksIn = async (sb, who = ME) => (await rows(sb, who)).filter(row => row.key.startsWith("walk:") && !row.deleted).map(row => [row.value.title, row.value.status]);
const old = (id, title, more = {}) => ({ id, walkId: ESPLANADE, title, area: "Back Bay", category: "Sights", completedAt: "2026-12-19T17:00:00.000Z", miles: 1.2, minutes: 40, stops: 3, path: [], ...more });
const seen = (page, title) => page.locator(".profile-page").getByText(title).first();
async function me(page) {
  if (!await page.locator(".profile-page").count()) await nav(page, "Me").click();
  return page.locator(".profile-page");
}
async function walkSome(page, { stops = 1, walk = ESPLANADE } = {}) {
  await page.goto(`/?walk=${walk}`);
  await button(page, "Start walk").click();
  for (let i = 0; i < stops; i++) {
    await button(page, "I’m here").click();
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
  await button(page, "End").click();
  await button(page, "End walk").click();
}

test("walked on the phone, there on the laptop; deleted on the laptop, gone from the phone, and it stays gone", async ({ browser }) => {
  const sb = await socialDb();
  const iphone = await phone(browser, sb, ME), laptop = await phone(browser, sb, ME);
  await walkSome(iphone.page);
  await expect(iphone.page.locator(".finish-saved")).toContainText("Saved to your Boston", { timeout: 8000 });
  expect(await walksIn(sb)).toEqual([["Esplanade Sunset Loop", "ended_early"]]);
  await online(laptop.page);
  await me(laptop.page);
  await expect(seen(laptop.page, "Esplanade Sunset Loop")).toBeVisible();
  await laptop.page.locator(".profile-page .feed-list").getByRole("button", { name: /Esplanade Sunset Loop/ }).first().click();
  await button(laptop.page, "Remove from your history").click();
  await button(laptop.page, "Remove").click();
  await expect.poll(() => walksIn(sb)).toEqual([]);
  await iphone.page.goto("/"); // on the page of the walk that was ended here, which had Resume until the delete got here
  await expect(button(iphone.page, "Start walk")).toBeVisible({ timeout: 10_000 });
  await expect(button(iphone.page, "Resume walk")).toHaveCount(0);
  await iphone.page.getByRole("button", { name: "All walks" }).click();
  await me(iphone.page);
  await expect(iphone.page.locator(".profile-page").getByText("Esplanade Sunset Loop")).toHaveCount(0);
  await iphone.page.waitForTimeout(2500); // longer than a save waits: the phone doesn't bring it back
  expect(await walksIn(sb)).toEqual([]);
});

test("both devices offline: each says where its walk is, each shows its own, and both have both once they're back", async ({ browser }) => {
  const sb = await socialDb();
  const [a, b] = [await phone(browser, sb, ME), await phone(browser, sb, ME)];
  await a.page.waitForTimeout(500);
  a.flags.offline = b.flags.offline = true;
  // the pages themselves come from this machine, so only the account is out of reach
  await Promise.all([walkSome(a.page), walkSome(b.page, { walk: "freedom-trail-lite" })]);
  await expect(a.page.locator(".finish-saved")).toContainText(/^Saved on this phone\./, { timeout: 15_000 });
  expect(await walksIn(sb)).toEqual([]);
  a.flags.offline = b.flags.offline = false;
  await online(a.page); await online(b.page);
  await expect.poll(async () => (await walksIn(sb)).map(([title]) => title).sort(), { timeout: 10_000 }).toEqual(["Esplanade Sunset Loop", "Freedom Trail Lite"]);
  await online(a.page);
  await button(a.page, "Done").click();
  await me(a.page);
  await expect(seen(a.page, "Freedom Trail Lite")).toBeVisible();
  await expect(seen(a.page, "Esplanade Sunset Loop")).toBeVisible();
});

test("a save cut off by a reload is finished after it, and is one walk", async ({ browser }) => {
  const sb = await socialDb(), { page, flags } = await phone(browser, sb, ME);
  flags.lateAnswer = 5000; // it lands, and the page is gone before it hears so
  await walkSome(page);
  await expect.poll(() => walksIn(sb), { timeout: 10_000 }).toHaveLength(1);
  flags.lateAnswer = 0;
  await page.reload();
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter(key => key.includes(":i:walk:")).map(key => JSON.parse(localStorage.getItem(key)).dirty ?? false))).toEqual([false]);
  expect(await walksIn(sb)).toHaveLength(1);
});

test("what the account already has as one row comes along, once, on whichever device opens first", async ({ browser }) => {
  const sb = await socialDb();
  await sb.db.query("insert into public.profile_state (user_id, data) values ($1, $2)", [ME, JSON.stringify({ completions: [old("w1", "Harbor before"), old("w2", "River before")], favorites: [ESPLANADE], removed: ["w9"] })]);
  const a = await phone(browser, sb, ME), b = await phone(browser, sb, ME);
  await expect.poll(async () => (await walksIn(sb)).map(([title]) => title).sort(), { timeout: 10_000 }).toEqual(["Harbor before", "River before"]);
  for (const { page } of [a, b]) {
    await me(page);
    await expect(seen(page, "Harbor before")).toBeVisible();
    await expect(seen(page, "River before")).toBeVisible();
  }
  expect((await rows(sb)).filter(row => row.key === `fav:${ESPLANADE}`)).toHaveLength(1);
});

test("history deleted on the laptop goes from a phone that was offline, which keeps the walk it's on", async ({ browser }) => {
  const sb = await socialDb();
  await sb.db.query("insert into public.profile_state (user_id, data) values ($1, $2)", [ME, JSON.stringify({ completions: [old("w1", "Harbor before")] })]);
  const iphone = await phone(browser, sb, ME), laptop = await phone(browser, sb, ME);
  await me(iphone.page);
  await expect(seen(iphone.page, "Harbor before")).toBeVisible();
  await iphone.page.goto(`/?walk=${ESPLANADE}`);
  await button(iphone.page, "Start walk").click();
  await button(iphone.page, "I’m here").click();
  await iphone.page.getByRole("button", { name: /^Walk to / }).click();
  iphone.flags.offline = true;
  await nav(laptop.page, "Settings").click();
  await laptop.page.locator(".settings-page").getByRole("button", { name: "Delete my walk history" }).click();
  await laptop.page.getByRole("group", { name: "Delete my walk history" }).getByRole("button", { name: "Delete my walk history" }).click();
  await expect(laptop.page.getByText("Your walk history is deleted from your account and this browser.")).toBeVisible({ timeout: 10_000 });
  expect(await walksIn(sb)).toEqual([]);
  iphone.flags.offline = false;
  await online(iphone.page);
  await button(iphone.page, "End").click(); // the walk it was on is still on
  await button(iphone.page, "End walk").click();
  await expect.poll(() => walksIn(sb), { timeout: 10_000 }).toEqual([["Esplanade Sunset Loop", "ended_early"]]);
  await button(iphone.page, "Done").click();
  await me(iphone.page);
  await expect(iphone.page.locator(".profile-page").getByText("Harbor before")).toHaveCount(0);
});

const signInAs = (page, id) => page.evaluate(([key, session]) => { localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0"); }, [authKey, JSON.stringify(sessionFor(fakeUser(id)))]);
/** A guest who walked here, then signs in as ME. */
async function guestThenMe(browser, sb, { before = [] } = {}) {
  if (before.length) await sb.db.query("insert into public.profile_state (user_id, data) values ($1, $2)", [ME, JSON.stringify({ completions: before })]);
  const { page, flags } = await phone(browser, sb, ME);
  await page.evaluate(key => { localStorage.clear(); localStorage.setItem("routable-guest-mode", "1"); void key; }, authKey);
  await walkSome(page);
  await expect(page.locator(".finish-saved")).toContainText("Saved, and only this browser can open it.");
  await signInAs(page, ME);
  await page.goto("/");
  return { page, flags };
}

test("a guest's walks come along by themselves into an account with nothing in it", async ({ browser }) => {
  const sb = await socialDb(), { page } = await guestThenMe(browser, sb);
  await expect(page.getByText("Added 1 walk to your account.")).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => walksIn(sb)).toEqual([["Esplanade Sunset Loop", "ended_early"]]);
});

test("an account that has walks asks first: left, they stay in this browser apart; added, they're in the account once", async ({ browser }) => {
  const sb = await socialDb(), { page, flags } = await guestThenMe(browser, sb, { before: [old("w1", "Harbor before")] });
  const step = page.getByRole("dialog", { name: "Walks from this browser" });
  await expect(step).toContainText("Esplanade Sunset Loop", { timeout: 10_000 });
  if (process.env.LOOK) await page.screenshot({ path: `${process.env.LOOK}/claim.png` });
  await step.getByRole("button", { name: "Close Walks from this browser" }).click();
  await me(page);
  await expect(seen(page, "Harbor before")).toBeVisible();
  await expect(page.locator(".profile-page").getByText("Esplanade Sunset Loop")).toHaveCount(0); // not the account's until you say
  expect((await walksIn(sb)).map(([title]) => title)).toEqual(["Harbor before"]);
  await page.goto("/"); // it asks again
  await step.getByRole("button", { name: "Add them to my account" }).click();
  await expect(page.getByText("Added 1 walk to your account.")).toBeVisible();
  await expect.poll(async () => (await walksIn(sb)).map(([title]) => title).sort()).toEqual(["Esplanade Sunset Loop", "Harbor before"]);
  await page.reload();
  await expect(step).toHaveCount(0);
  expect(flags.offline).toBe(false);
});

test("signing out with a walk that can't reach the account names it; signed in again later, nothing of it was lost", async ({ browser }) => {
  const sb = await socialDb(), { page, flags } = await phone(browser, sb, ME);
  await page.waitForTimeout(500);
  flags.failWrites = true;
  await walkSome(page);
  await button(page, "Done").click();
  await nav(page, "Settings").click();
  await button(page, "Sign out").click();
  await expect(page.getByText("Esplanade Sunset Loop hasn’t reached your account yet, so signing out now would remove it from this browser.")).toBeVisible({ timeout: 10_000 });
  flags.failWrites = false;
  await button(page, "Try saving it again").click();
  await expect(page.getByText("Signed out. Your walks are in your account.")).toBeVisible({ timeout: 10_000 });
  expect(await walksIn(sb)).toEqual([["Esplanade Sunset Loop", "ended_early"]]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.includes(":i:")))).toEqual([]);
  await signInAs(page, ME);
  await page.goto("/");
  await me(page);
  await expect(seen(page, "Esplanade Sunset Loop")).toBeVisible();
});

test("a guest's photos stay the guest's in a browser where an old account's walks are still kept", async ({ browser }) => {
  const { page } = await phone(browser, await socialDb(), null);
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("routable-guest-mode", "1");
    localStorage.setItem("routable-profile", JSON.stringify({ owner: "acct-old", name: "You", completions: [] }));
    localStorage.setItem("routable.walkPhotos.v1", JSON.stringify({ w: { title: "Guest's own", shots: [{ photo: "data:image/gif;base64,R0lGODlhAQABAAAAACw=", at: "2026-12-20T10:00:00Z", run: "r" }] } }));
  });
  await page.goto("/");
  await expect(nav(page, "Me")).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.includes("walkPhotos")))).toEqual(["routable.walkPhotos.v1"]);
});
