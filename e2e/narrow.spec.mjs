import { test, expect, shotPath } from "./test.mjs";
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
  await page.screenshot({ path: shotPath(`2026-12-19-leg-320-${scheme}.png`) });
});

// O7 (QA pass 3, WCAG 1.4.10 Reflow): at 175% text and above, the list's header ("Find a walk", Near me and Pick a
// place) was wider than a 320 px screen, so the page scrolled sideways and the tab bar fell below the screen.
for (const size of [175, 200]) test(`320px with ${size}% text: the list reflows, and the tab bar stays on screen`, async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
  await page.goto("/");
  await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
  await expect(page.getByRole("heading", { name: "Find a walk" })).toBeVisible();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])).toEqual([320, 320]);
  for (const name of ["Near me", "Pick a place"]) {
    const box = await page.getByRole("button", { name, exact: true }).boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  const profile = page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Profile" });
  await expect(profile).toBeInViewport({ ratio: 1 });
  await profile.click();
  await expect(page.getByRole("dialog", { name: "You" })).toBeVisible();
});
