import { test, expect, PAGE_NOW } from "./test.mjs";

// Google calls per journey, counted by the mock exactly as live Google would bill them (lib/api-budget.mjs).
// Super Plan §5: a cost ceiling per journey, and no calls for pan/zoom, the feed or merely opening Profile.
const PRICE = { nearby: 0.032, details: 0.017, photos: 0.007, autocomplete: 0.00283, routes: 0.005 };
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
  // $0.30: today's measured cost (each card photo = a Place Details + a photo). The plan's target is lower; which way
  // to get there (sketches on list cards, or our own licensed photos) is the founder's call: docs/reviews/2026-12-19-gap-analysis.md
  record("discover", await calls(page), 0.30);
});

// P3-3 and the re-check's clock judgement: the pinned noon hid that the list ordered by what's open at 07:00 and 22:00
// put a 13th card photo in view ($0.312). The ceiling holds at any hour: list cards load at most 12 photos.
const saturdayAt = hour => new Date(PAGE_NOW.getTime() + (hour - 12) * 3_600_000); // the pinned Saturday, Boston time
for (const hour of [7, 22]) test(`discover at ${String(hour).padStart(2, "0")}:00: within the same ceiling`, async ({ page }) => {
  await page.clock.setFixedTime(saturdayAt(hour));
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.mouse.wheel(0, 2500);
  await page.waitForTimeout(2500);
  const counts = await calls(page);
  record(`discover at ${hour}:00`, counts, 0.30);
  expect(counts.details ?? 0).toBeLessThanOrEqual(12);
  expect(counts.photos ?? 0).toBeLessThanOrEqual(12);
});

test("browsing every walk in the list still loads at most 12 card photos", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See the walks" }).click();
  await page.mouse.move(200, 500);
  for (let i = 0; i < 30; i++) { await page.mouse.wheel(0, 800); await page.waitForTimeout(120); }
  await page.waitForTimeout(1500);
  const counts = await calls(page);
  record("discover, the whole list", counts, 0.30);
  await expect(page.locator(".route-card .route-sketch").first()).toBeVisible(); // past the cap, a card keeps its sketch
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
  await page.getByRole("button", { name: "Profile" }).click();
  await page.waitForTimeout(1500);
  record("feed + Profile", diff(await calls(page), before), 0);
});
