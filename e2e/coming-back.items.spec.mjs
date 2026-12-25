import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
import { ANA, phone, town } from "./social-town.mjs";
import { expect, test } from "./test.mjs";
// Coming back with item saving on: it keeps things under its own keys, so "have you been here?" can't look for the old one.
// guest-return.spec and accounts.spec ask the same of the build without it.
const button = (page, name) => page.getByRole("button", { name, exact: true });
const nav = page => page.getByRole("navigation", { name: "Primary navigation" });

test("a guest who came by a walk link and is on the walk finds it again after a reload, and skips Welcome next time", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await button(page, "Start walk").click();
  await button(page, "I’m here").click();
  await page.reload();
  await button(page, "Resume walk").click();
  await expect(page.getByRole("button", { name: /^Walk to / }).or(button(page, "I’m here"))).toBeVisible();
  await page.goto("/");
  await expect(button(page, "Resume walk")).toBeVisible();
  await expect(button(page, "See the walks")).toHaveCount(0);
});
test("a guest who only looked at a walk skips Welcome too", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(button(page, "Start walk")).toBeVisible();
  await page.waitForTimeout(1000);
  await page.goto("/");
  await expect(nav(page)).toBeVisible();
  await expect(button(page, "See the walks")).toHaveCount(0);
});
test("someone whose session was refused while the app was closed is told so, and that their walks are safe", async ({ page }) => {
  const me = fakeUser("acct-1"), sb = await fakeSupabase(page, { account: me });
  await page.goto("/");
  await page.evaluate(([key, session]) => { localStorage.setItem(key, session); localStorage.setItem("routable-guest-mode", "0"); }, [authKey, JSON.stringify(sessionFor(me))]);
  await page.goto("/");
  await expect(nav(page)).toBeVisible();
  await page.waitForTimeout(1500);
  sb.flags.sessionOver = true;
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), expires_at: 1 })), authKey);
  await page.goto("/");
  await expect(page.getByText("You’ve been signed out. Sign in again and your walks are where you left them.")).toBeVisible();
});

// ---------- found by running the row build's tests with every switch on (Op 91) ----------
test("a reload in the middle of a walk opens it with its map above it", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await button(page, "Start walk").click();
  await expect(button(page, "I’m here")).toBeVisible();
  await page.goto("/");
  await expect(button(page, "Resume walk")).toBeVisible();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});
test("a full browser says a walk isn't kept yet, and keeps it once there's room and someone tries again", async ({ page }) => {
  await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await button(page, "Start walk").click();
  await page.evaluate(() => {
    const put = Storage.prototype.setItem;
    window.makeRoom = () => { Storage.prototype.setItem = put; };
    Storage.prototype.setItem = function (key, value) { if (key.startsWith("rt2:guest:i:")) throw new DOMException("full", "QuotaExceededError"); return put.call(this, key, value); };
  });
  for (let last = false; !last;) {
    await button(page, "I’m here").click();
    const finish = button(page, "Finish the walk"), on = page.getByRole("button", { name: /^Walk to / });
    await expect(finish.or(on)).toBeVisible();
    last = await finish.isVisible();
    await (last ? finish : on).click();
  }
  const line = page.locator(".finish-saved"), kept = () => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("rt2:guest:i:walk:")).length);
  await expect(line).toContainText("This browser is out of room, so this walk isn’t kept yet.");
  expect(await kept()).toBe(0);
  await page.evaluate(() => window.makeRoom());
  await line.getByRole("button", { name: "Try again" }).click();
  await expect(line).toContainText("Saved, and only this browser can open it.");
  expect(await kept()).toBe(1);
});
test("an address of a walk that isn't here gets an answer when the account can't be reached", async ({ browser }) => {
  const { page, flags } = await phone(browser, await town(), ANA);
  flags.offline = true;
  await page.goto("/?walk=custom:1");
  await expect(page.getByText("That walk link doesn’t match any walk, so here are all of them.")).toBeVisible({ timeout: 20_000 });
});
test.describe("near me", () => {
  test.use({ geolocation: { latitude: 42.3601, longitude: -71.0589 }, permissions: ["geolocation"] });
  test("the first suggested walk is on the screen, whole and above the tabs, not only the choices over it", async ({ page }) => {
    await fakeSupabase(page);
    await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
    await page.goto("/");
    await button(page, "Near me").click();
    const card = page.locator(".start-here ul:not(.editor-add-list) > li").first();
    await expect(card).toBeVisible();
    await expect.poll(async () => { const box = await card.boundingBox(), tabs = await nav(page).boundingBox(); return box.y > 0 && box.y + box.height <= tabs.y; }).toBe(true);
  });
});
