import { test, expect } from "./test.mjs";
import { bring, button, frames, list, oneWay, slowly, steps, still, tap, walk } from "./frames.mjs";

// The approved motion language (docs/research/2026-12-21-motion/specifications.md, M19): what rose from the bottom goes
// back down, whichever way it's closed. Share, Invite and Join are in answer.social.spec.mjs, with people in them.
test.describe.configure({ mode: "parallel" });
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")));

const sheet = page => page.locator(".share-sheet");
const top = () => { const sheet = document.querySelector(".share-sheet"); return sheet ? Math.round(sheet.getBoundingClientRect().top) : "gone"; };
async function open(page, name = "Add to a list") {
  await walk(page);
  const opener = button(page, name);
  await bring(opener);
  await tap(opener);
  await expect(sheet(page)).toBeVisible();
  await expect.poll(() => sheet(page).evaluate(el => el.getAnimations().length)).toBe(0); // up, and at rest
  return opener;
}
const beside = page => page.touchscreen.tap(195, 30);
const WAYS = { "its X": page => tap(sheet(page).locator(".sheet-close")), "a tap beside it": beside, Escape: page => page.keyboard.press("Escape"),
  "the browser's Back": page => page.goBack(), "its own button": page => tap(sheet(page).getByRole("button", { name: "Done" })) };
for (const [how, close] of Object.entries(WAYS)) test(`closed with ${how}, a sheet goes down the way it came, and the walk under it is as it was`, async ({ page }) => {
  const opener = await open(page), y = await page.evaluate(() => scrollY), height = await page.evaluate(() => innerHeight);
  const way = steps(await frames(page, top, () => close(page), 700));
  expect(way.at(-1)).toBe("gone");
  expect(way.length, `on its way for a while: ${way.join(" ")}`).toBeGreaterThan(5);
  oneWay(way.slice(0, -1));
  expect(way.at(-2)).toBeGreaterThan(height - 60);
  await expect(button(page, "Start walk")).toBeVisible();
  await expect(opener).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(y);
});
test("finishing what a sheet is for sends it back down too", async ({ page }) => {
  await open(page, "Pick a day");
  const way = steps(await frames(page, top, () => tap(sheet(page).getByRole("button", { name: "Save the day" })), 700));
  expect(way.at(-1)).toBe("gone");
  expect(way.length, way.join(" ")).toBeGreaterThan(5);
  await expect(page.getByRole("button", { name: /^Planned for / })).toBeVisible();
});
test("on its way out it's out of the way: the focus is back, and the page takes the next tap", async ({ page }) => {
  const opener = await open(page);
  await slowly(page);
  await tap(sheet(page).locator(".sheet-close"));
  await expect(opener).toBeFocused();
  await expect(sheet(page)).toBeVisible(); // still leaving, at a tenth of its speed
  await tap(page.locator(".back-link").first());
  await expect(page.locator(".route-card").first()).toBeVisible();
});
test("Back twice, quickly, leaves the sheet and then the walk", async ({ page }) => {
  await open(page);
  await page.evaluate(() => { history.back(); setTimeout(() => history.back(), 80); });
  await expect(page.locator(".route-card").first()).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
});
test("closed while it's still coming up, it turns round where it is", async ({ page }) => {
  await walk(page);
  const opener = button(page, "Add to a list");
  await bring(opener);
  await slowly(page);
  const way = steps((await frames(page, top, async () => { await tap(opener); await page.waitForTimeout(700); await page.keyboard.press("Escape"); }, 2400)).filter(at => at !== "gone"));
  const highest = Math.min(...way), turn = way.indexOf(highest), rest = await page.evaluate(() => innerHeight);
  expect(turn, way.join(" ")).toBeGreaterThan(3);
  expect(way.length - turn, way.join(" ")).toBeGreaterThan(3);
  oneWay(way.slice(0, turn + 1));
  oneWay(way.slice(turn));
  expect(rest - highest, "it never got all the way up").toBeGreaterThan(20);
  await expect(sheet(page)).toHaveCount(0);
});
test("Back closes Add your event, and nothing with it", async ({ page }) => {
  await list(page);
  await page.getByLabel("Day", { exact: true }).selectOption({ index: 1 });
  const add = button(page, "Add your event");
  await bring(add);
  await tap(add);
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(add).toBeFocused();
});
test.describe("with Less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("a sheet only fades, both ways", async ({ page }) => {
    await walk(page);
    const opener = button(page, "Add to a list");
    await bring(opener);
    const seen = () => { const sheet = document.querySelector(".share-sheet"); if (!sheet) return "gone"; const now = getComputedStyle(sheet); return `${now.transform} ${Number(now.opacity) < 1 ? "faint" : "whole"}`; };
    expect(steps(await frames(page, seen, () => tap(opener), 500))).toEqual(["gone", "none faint", "none whole"]);
    expect(steps(await frames(page, seen, () => page.keyboard.press("Escape"), 500))).toEqual(["none whole", "none faint", "gone"]);
  });
});
test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test("a sheet comes and goes in the middle, from almost its size", async ({ page }) => {
    await walk(page);
    const seen = () => { const sheet = document.querySelector(".share-sheet"); if (!sheet) return "gone"; const now = getComputedStyle(sheet), size = new DOMMatrix(now.transform); return size.f ? "travels" : size.a < 1 && Number(now.opacity) < 1 ? "between" : "there"; };
    const opener = button(page, "Add to a list");
    await opener.scrollIntoViewIfNeeded();
    expect(steps(await frames(page, seen, () => opener.click(), 600))).toEqual(["gone", "between", "there"]);
    expect(steps(await frames(page, seen, () => page.keyboard.press("Escape"), 600))).toEqual(["there", "between", "gone"]);
  });
});
