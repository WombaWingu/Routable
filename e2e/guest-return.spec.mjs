// C7 (critical review of the analytics wiring, decision 4 of 20 Dec): a guest who came by a walk link and walked skips
// Welcome on their next visit, through a note in this browser, not a session. The note is the profile the planner keeps
// in this browser (routable-profile, written once the planner has loaded; app/auth-gate.jsx reads it with
// hasStoredProfile), so the anonymous session the walk start no longer makes (wiring commit 9) was never what did it.
import { fakeSupabase } from "./fake-supabase.mjs";
import { expect, test } from "./test.mjs";

test("C7: a guest who came by a walk link and started the walk goes straight to the walks next time, with no session made", async ({ page }) => {
  const sb = await fakeSupabase(page);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await expect(page.getByRole("button", { name: /^I’m here$/ })).toBeVisible();
  await page.goto("/");
  await expect(page.locator("#what-now-title, #walk-title").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "See the walks" })).toHaveCount(0);
  expect(sb.log.filter(entry => /\/auth\/v1\/signup/.test(entry.path))).toEqual([]);
});
