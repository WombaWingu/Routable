import { test, expect, PAGE_NOW, shotPath } from "./test.mjs";

// Return: a walk you picked a day for waits at the top of Home until that day, one tap back to it.
test("a walk saved for tomorrow shows under Next up and opens from there", async ({ page }) => {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Pick a day", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.locator(".day-chips").first().getByRole("button").nth(1).click(); // the day after today
  await sheet.getByRole("button", { name: "3 pm" }).click();
  await sheet.getByRole("button", { name: "Save the day" }).click();
  await page.getByRole("button", { name: "All walks" }).click();
  const next = page.getByRole("region", { name: "Next up" });
  await expect(next).toContainText("Tomorrow, around 3 pm");
  await expect(next).toContainText("Esplanade Sunset Loop");
  await next.scrollIntoViewIfNeeded();
  await page.screenshot({ path: shotPath("2026-12-19-next-up.png") });
  await next.getByRole("button", { name: /Esplanade Sunset Loop/ }).click();
  await expect(page.getByRole("heading", { name: "Esplanade Sunset Loop" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Planned for / })).toBeVisible();
  await page.clock.setFixedTime(new Date(PAGE_NOW.getTime() + 2 * 86_400_000)); // its day has passed
  await page.reload();
  await expect(page.getByRole("button", { name: "Pick a day", exact: true })).toBeVisible();
});
