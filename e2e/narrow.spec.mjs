import { test, expect } from "@playwright/test";
test.use({ viewport: { width: 320, height: 568 } });
for (const scheme of ["light", "dark"]) test(`320px, ${scheme}: the walking bar fits without overflow`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: "Walk to Charles River Esplanade" }).click();
  await page.waitForTimeout(1200);
  const bar = page.locator(".plan-bar").last();
  const fits = await bar.evaluate(el => [...el.querySelectorAll("button")].every(b => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().right <= innerWidth));
  expect(fits, "no clipped or off-screen button").toBe(true);
  await page.screenshot({ path: `docs/reviews/shots/2026-12-19-leg-320-${scheme}.png` });
});
