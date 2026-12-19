import { test } from "@playwright/test";
// Evidence screenshots for the review report (not an assertion test).
test("walking leg 1→2, phone", async ({ page }) => {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: "Walk to Charles River Esplanade" }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "docs/reviews/shots/2026-12-19-leg-1-2-after.png" });
  await page.getByRole("button", { name: "Show the card" }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "docs/reviews/shots/2026-12-19-leg-1-2-card-up.png" });
});
