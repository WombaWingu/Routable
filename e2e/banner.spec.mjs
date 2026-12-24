import { test, expect } from "./test.mjs";
test.use({ viewport: { width: 320, height: 568 } });
test("320px: the turn banner leaves most of the map, and I'm here is the only filled button with the card up", async ({ page }) => {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: "Walk to next stop, Charles River Esplanade" }).click();
  await page.waitForTimeout(1200);
  const banner = await page.locator(".nav-banner").boundingBox();
  expect(banner.y + banner.height, "banner bottom within the top third").toBeLessThan(568 / 3 + 20);
  await page.getByRole("button", { name: "Show the card" }).click();
  const filled = await page.locator(".bottom-sheet").evaluate(sheet => [...sheet.querySelectorAll("button, label")]
    .filter(el => el.offsetParent && getComputedStyle(el).backgroundColor === getComputedStyle(sheet.querySelector(".plan-primary")).backgroundColor)
    .map(el => el.textContent.trim()));
  expect(filled).toEqual(["I’m here"]);
});
