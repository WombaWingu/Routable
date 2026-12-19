import { test, expect } from "./test.mjs";

async function home(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click(); // a first visit starts on the welcome
}

test("a search with no walk match is not a dead end: it offers walks to try", async ({ page }) => {
  await home(page);
  await page.getByRole("searchbox", { name: "Search walks and places" }).or(page.getByLabel("Search walks and places")).first().fill("zzqx nothing here");
  const empty = page.locator(".route-empty").first();
  await expect(empty).toContainText("No walks");
  await expect(page.locator(".search-empty-walks li").first()).toBeVisible();
});

test("Near me with location blocked says so and keeps the list usable", async ({ page, context }) => {
  await context.clearPermissions(); // headless Chromium denies geolocation without a grant
  await home(page);
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(page.getByText(/location/i).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Esplanade Sunset Loop/ })).toBeVisible();
});

test("a suggestion says in words why it fits right now", async ({ page }) => {
  await home(page);
  const pick = page.getByRole("button", { name: /^Good for right now/ });
  await expect(pick).toContainText(/Open when you’d get there|Outdoors|Free|daylight/i);
});

test("a walk's detail says whether its places are open when you'd arrive", async ({ page }) => {
  await page.goto("/?walk=cannoli-showdown");
  await expect(page.locator(".plan-hours").first()).toBeVisible();
});
