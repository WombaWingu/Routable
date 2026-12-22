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

test("a Right now card shows its walk, and tapping the card opens it (Not for me is only the corner ×)", async ({ page }) => {
  await home(page);
  const card = page.getByRole("button", { name: /^Good for right now/ });
  const hide = page.getByRole("button", { name: /^Not for me: hide/ }).first();
  await expect(card).toBeVisible();
  const [c, h] = [await card.boundingBox(), await hide.boundingBox()];
  expect(h.width).toBeLessThanOrEqual(48);
  expect(h.height).toBeLessThanOrEqual(48);
  await card.click({ position: { x: 20, y: c.height / 2 } });
  await expect(page.getByRole("button", { name: "Start walk" })).toBeVisible();
});

test("a walk's collapsed sheet shows where to meet in full, above the button bar", async ({ page }) => {
  for (const walk of ["cannoli-showdown", "esplanade-sunset-loop", "first-week-in-boston", "bu-beach-to-smoot-bridge"]) {
    await page.goto(`/?walk=${walk}`);
    await page.waitForTimeout(500);
    const meet = await page.getByText(/^Meet at/).boundingBox();
    const bar = await page.locator(".plan-bar").boundingBox();
    expect(meet.y + meet.height, walk).toBeLessThanOrEqual(bar.y);
  }
});
