// "Walks from here" picked by the founder's algorithm. Needs the switch, so a plain run skips it:
//   NEXT_PUBLIC_RECOMMENDER=on npx playwright test recommender --project=app
import { expect, shotPath, test } from "./test.mjs";

test.skip(process.env.NEXT_PUBLIC_RECOMMENDER !== "on", "NEXT_PUBLIC_RECOMMENDER is off");
test.use({ geolocation: { latitude: 42.3641, longitude: -71.0542 }, permissions: ["geolocation"] }); // the North End

for (const colorScheme of ["light", "dark"]) {
  test(`walks from here come from the algorithm and one opens (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await page.getByRole("button", { name: "See the walks" }).click(); // a first visit starts on the welcome
    await page.getByRole("button", { name: "Near me" }).first().click();
    const cards = page.locator(".start-here ul > li > button");
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toContainText(/To Modern Pastry.*Mike's Pastry.*Rose Kennedy Greenway.*Modern Pastry/); // not one of today's engine's
    const box = await cards.first().evaluate(el => ({ over: el.scrollWidth - el.clientWidth, right: el.getBoundingClientRect().right, wide: innerWidth }));
    expect(box.over).toBeLessThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(box.wide);
    await cards.last().scrollIntoViewIfNeeded(); // the picture is of the cards
    await page.screenshot({ path: shotPath(`2026-12-21-recommender-${colorScheme}.png`) });
    await cards.first().click();
    await expect(page.getByRole("button", { name: "Start walk" })).toBeVisible();
  });
}
