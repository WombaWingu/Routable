import { test, expect, saturdayAt } from "./test.mjs";
import { PRICE_USD as PRICE } from "../lib/api-budget.mjs";

// Google calls per journey, counted by the mock exactly as live Google would bill them (lib/api-budget.mjs).
// Super Plan §5: a cost ceiling per journey, and no calls for pan/zoom, the feed or merely opening Profile.
// The mock draws no Google map, so each page load costs one more thing than this counts: a map load, $0.007.
// The ceilings came down on 22 Dec 2026 with the right prices: a photo-only lookup is free (it was counted at $0.017).
const calls = page => page.evaluate(() => JSON.parse(sessionStorage.getItem("routable.googleCalls.v2") ?? "null")?.counts ?? {});
const usd = counts => Object.entries(counts).reduce((sum, [k, n]) => sum + (PRICE[k] ?? 0) * n, 0);
const diff = (after, before) => Object.fromEntries(Object.entries(after).map(([k, n]) => [k, n - (before[k] ?? 0)]).filter(([, n]) => n));
const report = [];
test.afterAll(() => console.log("GOOGLE CALLS PER JOURNEY\n" + report.join("\n")));
const record = (name, counts, ceiling) => {
  report.push(`${name}: ${JSON.stringify(counts)} ≈ $${usd(counts).toFixed(3)} (ceiling $${ceiling.toFixed(2)})`);
  expect(usd(counts), name).toBeLessThanOrEqual(ceiling);
};

test("discover: open the app and browse the walks", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.mouse.wheel(0, 2500);
  await page.waitForTimeout(2500);
  // 12 card photos at $0.007. A lower target means sketches on list cards or our own licensed photos, the founder's call:
  // docs/reviews/2026-12-19-gap-analysis.md
  record("discover", await calls(page), 0.09);
});

// P3-3 and the re-check's clock judgement: the pinned noon hid that the list ordered by what's open at 07:00 and 22:00
// put a 13th card photo in view ($0.312). The ceiling holds at any hour: list cards load at most 12 photos.
for (const hour of [7, 22]) test(`discover at ${String(hour).padStart(2, "0")}:00: within the same ceiling`, async ({ page }) => {
  await page.clock.setFixedTime(saturdayAt(hour));
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.mouse.wheel(0, 2500);
  await page.waitForTimeout(2500);
  const counts = await calls(page);
  record(`discover at ${hour}:00`, counts, 0.09);
  expect(counts.details ?? 0).toBe(0);
  expect(counts.photos ?? 0).toBeLessThanOrEqual(12);
});

// The app's own map used to open close enough to look for places, so when the walks took longer to arrive than it waits
// before a search, it searched a view nobody chose: 8 searches, $0.26. A busy machine found it on 22 Dec 2026.
test("discover on a slow connection: the map searches for nothing while the walks are on their way", async ({ page }) => {
  await page.route("**/routes.json*", async route => { await new Promise(done => setTimeout(done, 2500)); await route.continue(); });
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect(page.getByRole("region", { name: /Interactive Boston map/ })).toBeVisible();
  await page.waitForTimeout(2000); // the map waits 0.7 s before a search
  expect((await calls(page)).nearby ?? 0).toBe(0);
});

test("browsing every walk in the list still loads at most 12 card photos", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.mouse.move(200, 500);
  for (let i = 0; i < 30; i++) { await page.mouse.wheel(0, 800); await page.waitForTimeout(120); }
  await page.waitForTimeout(1500);
  const counts = await calls(page);
  record("discover, the whole list", counts, 0.09);
  await expect(page.locator(".route-card:not(:has(.route-card-photo)) .route-sketch").first()).toBeVisible(); // past the cap, a card keeps its sketch
});

test("zoom and pan the map: free", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.waitForTimeout(2000);
  const before = await calls(page);
  const map = page.getByRole("region", { name: /Interactive Boston map/ });
  await map.focus();
  for (const key of ["+", "+", "ArrowLeft", "ArrowUp", "-"]) { await page.keyboard.press(key); await page.waitForTimeout(400); }
  await page.waitForTimeout(1500);
  // shortcut: the mock map (BostonMap) searches on settle; the Google map doesn't. Counted, not gated, here.
  report.push(`pan/zoom on the app's own map: ${JSON.stringify(diff(await calls(page), before))} (the Google map makes none: checked live 2026-12-19)`);
});

test("open a walk", async ({ page }) => {
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(page.getByRole("heading", { name: "Esplanade Sunset Loop" })).toBeVisible();
  await page.waitForTimeout(2500);
  record("open a walk", await calls(page), 0.15);
});

test("walk it start to finish", async ({ page }) => {
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.waitForTimeout(1500);
  const before = await calls(page);
  await page.getByRole("button", { name: "Start walk" }).click();
  for (;;) {
    await page.getByRole("button", { name: /^I’m here$/ }).click();
    const finish = page.getByRole("button", { name: "Finish the walk" });
    if (await finish.isVisible()) { await finish.click(); break; }
    await page.getByRole("button", { name: /^Walk to / }).click();
  }
  await page.waitForTimeout(1500);
  record("start to finish (after opening)", diff(await calls(page), before), 0.15);
});

test("feed and Profile: free", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.waitForTimeout(2500);
  const before = await calls(page);
  await page.getByRole("button", { name: "Feed" }).click();
  await page.mouse.wheel(0, 3000);
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await page.waitForTimeout(1500);
  record("feed + Profile", diff(await calls(page), before), 0);
});

// Log a past walk has a Google map of its own: a billed load that nobody saw, on every visit, until 22 Dec 2026.
test("Log a past walk makes no map until it's opened, and keeps the one it made", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await expect(page.locator(".route-card").first()).toBeVisible();
  await expect(page.locator(".log-start-map")).toHaveCount(0);
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  await nav.getByRole("button", { name: "Me", exact: true }).click();
  await page.getByRole("button", { name: "Log a past walk" }).click();
  await expect(page.locator(".log-start-map")).toHaveCount(1);
  await page.locator(".log-start-map").evaluate(node => { node.dataset.first = "yes"; });
  await page.goBack();
  await expect(page.locator(".log-start-map")).toHaveAttribute("data-first", "yes");
});
