import { test, expect } from "./test.mjs";
import { authKey, fakeSupabase, fakeUser, sessionFor } from "./fake-supabase.mjs";
// Save walk and Delete walk against an in-memory Supabase (M2, review 2026-12-19): a walk is only ever tied to a row
// that this save made, and "Walk saved." only shows when a row was made.

const SAVED = /Walk saved|Saved on this device only|already have/;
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
