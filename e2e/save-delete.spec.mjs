import { test, expect } from "./test.mjs";
import { fakeSupabase } from "./fake-supabase.mjs";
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
