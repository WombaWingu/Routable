import { test, expect, shotPath } from "./test.mjs";

// Zoomed in on the map, places show as icons; tapping one opens it, and it can start a walk from there.
test("zoomed-in places are tappable and can start a walk", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect(page.locator(".route-card").first()).toBeVisible(); // the walks are in, so the map has framed them
  const map = page.getByRole("region", { name: /Interactive Boston map/ });
  await map.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("+");
  await expect(map.locator(".poi-marker").first()).toBeAttached({ timeout: 10000 });
  // one above the sheet, where a finger can reach it
  const index = await map.locator(".poi-marker").evaluateAll(els => els.findIndex(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return document.elementFromPoint(x + width / 2, y + height / 2)?.closest(".poi-marker") === el;
  }));
  expect(index).toBeGreaterThanOrEqual(0);
  const place = map.locator(".poi-marker").nth(index);
  await page.screenshot({ path: shotPath("2026-12-19-map-places.png") });
  const name = await place.getAttribute("aria-label");
  await place.click();
  const profile = page.getByRole("dialog", { name });
  await expect(profile).toBeVisible();
  await page.screenshot({ path: shotPath("2026-12-19-map-place-open.png") });
  await profile.getByRole("button", { name: "Start here" }).click();
  await expect(profile).toBeHidden();
  await expect(page.getByRole("heading", { name: `Walks from ${name}` })).toBeInViewport();
  await page.waitForTimeout(600); // the sheet's scroll settles
  await page.screenshot({ path: shotPath("2026-12-19-map-place-started.png") });
});
