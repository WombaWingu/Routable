import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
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
