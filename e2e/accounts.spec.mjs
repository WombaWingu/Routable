import { test, expect, ITEMS, PAGE_NOW } from "./test.mjs";
import { asksForProfile, authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
// What happens to an open walk, an edit and what's kept here when the account's session changes under the app
// (docs/architecture/auth-lifecycle.md): it ends by itself, it can't be reached, it's ended in another tab, someone else signs in.
test.use({ viewport: { width: 390, height: 844 } });

const WALK = "esplanade-sunset-loop";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const shoot = async (page, name) => { if (process.env.LOOK) { await page.waitForTimeout(900); await page.screenshot({ path: `${process.env.LOOK}/${name}.png` }); } };
const signIn = (page, user) => page.evaluate(([key, session]) => { localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0"); }, [authKey, JSON.stringify(sessionFor(user))]);
async function account(page, id = "acct-1") {
  const me = fakeUser(id), sb = await fakeSupabase(page, { account: me });
  sb.db.profiles.push({ id, display_name: "Pat", avatar_path: "preset:sailboat", username: "pat" });
  await page.goto("/");
  await signIn(page, me);
  return sb;
}
const kept = (sb, id = "acct-1") => (sb.db.profile_state.find(row => row.user_id === id)?.data.completions ?? []).map(item => item.walkId);
/** The session runs out, and the app finds out the way it does when you come back to the page. */
const runsOut = page => page.evaluate(key => {
  const session = JSON.parse(localStorage.getItem(key));
  localStorage.setItem(key, JSON.stringify({ ...session, expires_at: 1 }));
  document.dispatchEvent(new Event("visibilitychange"));
}, authKey);
const ENDED = "You’ve been signed out. Sign in again and your walks are where you left them.";
async function signBackIn(page) {
  await page.getByLabel("Email").fill("pat@example.com");
  await page.getByLabel("Password").fill("not-a-real-one");
  await button(page, "Sign in").click();
}
async function walkOn(page) {
  await page.goto(`/?walk=${WALK}`);
  await button(page, "Start walk").click();
  await expect(button(page, "I’m here")).toBeVisible();
}
async function finish(page) {
  for (;;) {
    await button(page, "I’m here").click();
    const last = button(page, "Finish the walk");
    if (await last.isVisible()) return last.click();
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
}

test("a session that ends by itself doesn't end the walk: it's finished, then saved once you sign in again", async ({ page }) => {
  const sb = await account(page);
  await walkOn(page);
  sb.flags.sessionOver = true;
  await runsOut(page);
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), authKey)).toBeNull();
  await page.waitForTimeout(500);
  await expect(button(page, "I’m here")).toBeVisible();
  await finish(page);
  const card = page.locator(".finish");
  await expect(card.getByText("You’re signed out. Sign in again to save it to your account.")).toBeVisible();
  await expect(card.getByText("Saved to your Boston")).toHaveCount(0);
  await shoot(page, "finish-signed-out");
  expect(kept(sb)).toEqual([]);
  await card.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText(ENDED)).toBeVisible();
  await shoot(page, "signed-out-by-itself");
  sb.flags.sessionOver = false;
  await signBackIn(page);
  await expect.poll(() => kept(sb), { timeout: 8000 }).toEqual([WALK]);
});

test("with no walk on, it says you were signed out, and why nothing is lost", async ({ page }) => {
  const sb = await account(page);
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
  sb.flags.sessionOver = true;
  await runsOut(page);
  await expect(page.getByText(ENDED)).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
});

test("going on without an account that's slow to answer, and then it says no: you're told, and the walk is there once you sign in again", async ({ page }) => {
  test.setTimeout(60_000);
  const sb = await account(page);
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), expires_at: 1 })), authKey);
  let answer;
  const held = new Promise(resolve => { answer = resolve; });
  await page.route(/\/auth\/v1\/token/, async route => { await held; return route.fallback(); });
  await page.goto("/");
  await button(page, "See the walks").click({ timeout: 10_000 });
  await walkOn(page);
  await finish(page);
  const card = page.locator(".finish");
  await expect(card.locator(".finish-saved")).toContainText(ITEMS ? "Saved on this phone" : "Saved, and only this browser can open it");
  sb.flags.sessionOver = true;
  answer();
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), authKey)).toBeNull();
  await expect(button(page, "Done")).toBeVisible(); // the card stays until it's closed
  if (ITEMS) await expect(card.getByText("You’re signed out. Sign in again to save it to your account.")).toBeVisible();
  await button(page, "Done").click();
  await expect(page.getByText(ENDED)).toBeVisible();
  sb.flags.sessionOver = false;
  await signBackIn(page);
  await expect.poll(() => kept(sb), { timeout: 8000 }).toEqual([WALK]);
});

test("a session that can't be refreshed without a signal is still yours: nothing closes", async ({ page }) => {
  const sb = await account(page);
  await walkOn(page);
  sb.flags.authDown = true;
  await runsOut(page);
  await page.waitForTimeout(3000);
  await expect(button(page, "I’m here")).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), authKey)).not.toBeNull();
  sb.flags.authDown = false;
  await finish(page);
  await expect.poll(() => kept(sb), { timeout: 45_000 }).toEqual([WALK]);
});

test("signing out in one tab signs the other out, and neither leaves anything behind", async ({ page, context }) => {
  const sb = await account(page);
  await page.goto("/");
  await walkOn(page);
  await finish(page);
  await expect.poll(() => kept(sb), { timeout: 8000 }).toEqual([WALK]);
  const other = await context.newPage();
  const sbOther = await fakeSupabase(other, { account: fakeUser("acct-1") });
  sbOther.db.profile_state.push(...sb.db.profile_state);
  await other.goto("/");
  await expect(other.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
  await button(page, "Done").click();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await button(page, "Sign out").click();
  await expect(page.getByText(/^Signed out\./)).toBeVisible();
  await expect(other.locator(".welcome")).toBeVisible();
  await expect(other.getByText(ENDED)).toHaveCount(0); // someone asked for this one
  await other.waitForTimeout(2000);
  const left = await other.evaluate(() => Object.entries(localStorage).filter(([key, value]) => key !== "routable-left" && /acct-1|completions/.test(key + value)));
  expect(left).toEqual([]);
});

const saved = sb => sb.db.profile_state.find(row => row.user_id === "acct-1")?.data ?? {};

test("a heart you take back and give again stays, here and in the account", async ({ page }) => {
  const sb = await account(page), heart = page.locator(".heart-button").first();
  await page.goto(`/?walk=${WALK}`);
  for (const on of [true, false, true]) {
    await heart.click();
    await expect.poll(() => (saved(sb).favorites ?? []).includes(WALK), { timeout: 8000 }).toBe(on);
    await expect(heart).toHaveAttribute("aria-pressed", String(on));
  }
  const asked = sb.log.filter(asksForProfile).length;
  await page.reload();
  await expect.poll(() => sb.log.filter(asksForProfile).length).toBeGreaterThan(asked);
  await page.waitForTimeout(500);
  await expect(heart).toHaveAttribute("aria-pressed", "true");
});

test("a heart given here stays, though another phone took it back before and nobody told this one", async ({ page }) => {
  test.skip(ITEMS, "one record each: the order is the server's (supabase/tests/saved.test.mjs)");
  const sb = await account(page), heart = page.locator(".heart-button").first();
  await page.goto(`/?walk=${WALK}`);
  await expect.poll(() => sb.log.filter(asksForProfile).length).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  sb.db.profile_state.push({ user_id: "acct-1", data: { removed: [`fav:${WALK}`], turnedAt: { [`fav:${WALK}`]: PAGE_NOW.getTime() - 60_000 } } });
  await heart.click();
  await expect.poll(() => saved(sb).favorites, { timeout: 8000 }).toEqual([WALK]);
  await page.reload();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  expect(saved(sb).removed).toEqual([]);
});

for (const elsewhere of [false, true]) test(`a walk planned for today${elsewhere ? " on another phone, which this one hadn't heard," : ""} and walked isn't planned any more, wherever a day shows`, async ({ page }) => {
  test.skip(elsewhere && ITEMS, "the same rule on either build (lib/walk-days.mjs stillPlanned)");
  const sb = await account(page);
  if (!elsewhere) {
    await page.goto(`/?walk=${WALK}`);
    await button(page, "Pick a day").click();
    await page.getByRole("button", { name: /^Today/ }).click();
    await button(page, "Save the day").click();
    await expect.poll(() => (saved(sb).plans ?? []).map(plan => plan.walkId), { timeout: 8000 }).toEqual([WALK]);
    await expect(page.getByRole("button", { name: /^Planned for Today/ })).toBeVisible();
  }
  const asked = sb.log.filter(asksForProfile).length;
  await walkOn(page);
  if (elsewhere) {
    await expect.poll(() => sb.log.filter(asksForProfile).length).toBeGreaterThan(asked);
    await page.waitForTimeout(500);
    sb.db.profile_state.push({ user_id: "acct-1", data: { plans: [{ walkId: WALK, day: PAGE_NOW.toISOString().slice(0, 10), startMin: 720, savedAt: new Date(PAGE_NOW.getTime() - 60_000).toISOString() }] } });
  }
  await finish(page);
  await expect.poll(() => kept(sb), { timeout: 8000 }).toEqual([WALK]);
  if (elsewhere) await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("routable-profile")).plans.length)).toBe(1); // now it has
  await expect(button(page, "Pick a day to walk it again")).toBeVisible();
  await button(page, "Done").click();
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
  await expect(page.locator(".profile-page").getByText("Esplanade Sunset Loop").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Saved and next" })).toHaveCount(0);
  await page.goto(`/?walk=${WALK}`);
  await expect(button(page, "Pick a day")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Find a walk" })).toBeVisible();
  await expect(page.locator(".next-up")).toHaveCount(0);
  await button(page, "Settings").click(); // the day is still kept, so "Download my walks" has it
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download my walks" }).click()]);
  expect(JSON.parse((await (await download.createReadStream()).toArray()).join("")).profile.plans.map(plan => plan.walkId)).toEqual([WALK]);
});

async function edit(page) {
  await page.goto(`/?walk=${WALK}`);
  await button(page, "Modify").click();
  await page.getByRole("button", { name: /^Remove / }).first().click();
  await page.getByLabel("Walk name").fill("My loop");
  return page.locator("#sheet").getByRole("button", { name: /^Remove / }).count();
}

test("a refresh keeps the walk you were changing: its stops, its name, Undo, and one Back to leave it", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("routable-guest-mode", "1"));
  const stops = await edit(page);
  await page.reload();
  await expect(page.getByLabel("Walk name")).toHaveValue("My loop");
  await expect(page.locator("#sheet").getByRole("button", { name: /^Remove / })).toHaveCount(stops);
  await page.locator("#sheet .plan-bar").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#sheet").getByRole("button", { name: /^Remove / })).toHaveCount(stops + 1);
  await page.goBack();
  await expect(button(page, "Start walk")).toBeVisible();
  await page.reload(); // and it's gone once you've left it
  await expect(button(page, "Start walk")).toBeVisible();
});

test("a link opened in the same tab wins over an edit left open there", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("routable-guest-mode", "1"));
  await edit(page);
  await page.goto("/?walk=cannoli-showdown");
  await expect(button(page, "Start walk")).toBeVisible();
  await expect(page.locator("#walk-title")).toHaveText(/Cannoli/);
});

test("one account's edit never opens for the next", async ({ page }) => {
  await account(page);
  await edit(page);
  const other = await fakeSupabase(page, { account: fakeUser("acct-2") });
  other.db.profiles.push({ id: "acct-2", display_name: "Sam", avatar_path: "preset:sailboat", username: "sam" });
  await signIn(page, fakeUser("acct-2"));
  await page.reload();
  await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByText("My loop")).toHaveCount(0);
  await expect(page.locator('input[value="My loop"]')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain("My loop");
});

test("a browser with no room left still knows who's signed in", async ({ page }) => {
  await account(page);
  await page.addInitScript(() => { // full: what's there can be written over, nothing new fits
    const put = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) { if (this === localStorage && this.getItem(key) === null) throw new DOMException("full", "QuotaExceededError"); return put.call(this, key, value); };
  });
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary navigation" }).getByText("Me", { exact: true }).click();
  await expect(page.getByText("Pat", { exact: true }).first()).toBeVisible();
});
