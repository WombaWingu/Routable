import { expect, saturdayAt, test } from "./test.mjs";
// What the app says about opening hours (R3, R4): the listed closing time when that's the problem, nothing "good now" on a
// holiday, and the next stop's hours while there's still time to skip it. The rules themselves: lib/availability.test.mjs.
// Granary Burying Ground, stop 2 of this walk, is listed 9 am to 4 pm on Saturdays.
const TRAIL = "/?walk=freedom-trail-lite";
test.use({ viewport: { width: 390, height: 844 } });
const at = (hour, minutes = 0) => new Date(saturdayAt(hour).getTime() + minutes * 60_000);
const shoot = async (page, name) => { if (process.env.LOOK) { await page.waitForTimeout(900); await page.screenshot({ path: `${process.env.LOOK}/${name}.png` }); } };
async function toStopTwo(page, when) {
  await page.clock.setFixedTime(when);
  await page.goto(TRAIL);
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: "Walk to next stop, Granary Burying Ground" }).click();
  await expect(page.locator(".walk-strip-head")).toContainText("Granary Burying Ground");
}

test("open now, shut before you'd get there: the walk's page says when, not that it's closed", async ({ page }) => {
  await page.clock.setFixedTime(at(15, 50));
  await page.goto(TRAIL);
  await expect(page.locator(".plan-hours")).toContainText("Granary Burying Ground closes at 4 pm, before you’d get there.");
  await expect(page.locator(".plan-hours")).not.toContainText("closed right now");
  await shoot(page, "hours-before-arrival");
});

test("on a holiday the page doesn't call anything good now, and names the day", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-25T16:00:00Z")); // Christmas, 11 am
  await page.goto(TRAIL);
  await expect(page.locator(".plan-hours")).toContainText("On a usual day, every stop with hours is open when you’d get there");
  await expect(page.locator(".plan-hours-source")).toContainText("Christmas: many places close or keep short hours");
  await expect(page.locator(".plan-detail").getByText("Good now")).toHaveCount(0);
  await shoot(page, "hours-holiday");
});

test("on the way to a stop that's closing: said once, with a way past it", async ({ page }) => {
  await toStopTwo(page, at(15, 40));
  await expect(page.getByRole("button", { name: "Show the card" })).toBeVisible(); // the card is down, as it is when you walk
  const line = page.getByText("Its listed hours end at 4 pm.");
  await expect(line).toBeVisible();
  await shoot(page, "hours-on-the-way");
  await page.getByRole("button", { name: "Skip Granary Burying Ground" }).click();
  await expect(page.getByText("Skipped Granary Burying Ground.")).toBeVisible();
  await expect(line).toHaveCount(0);
});

test("on the way to a stop that's open for hours: nothing about hours", async ({ page }) => {
  await toStopTwo(page, at(12));
  await page.getByRole("button", { name: "Show the card" }).click();
  await expect(page.getByRole("button", { name: /^Stops · Then/ })).toBeVisible();
  await expect(page.getByText("listed hours")).toHaveCount(0);
});
