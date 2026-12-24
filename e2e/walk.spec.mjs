import { test, expect, saturdayAt } from "./test.mjs";

const WALK = "/?walk=esplanade-sunset-loop";

test("Back closes one sheet and focus returns to what opened it", async ({ page }) => {
  await page.goto(WALK);
  for (const name of ["Pick a day", "Add to a list", "How a walk works"]) {
    const trigger = page.getByRole("button", { name, exact: true });
    await trigger.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Start walk" })).toBeVisible(); // still on the walk
    await expect(trigger).toBeFocused();
  }
});

test("Escape closes a sheet and focus returns to its trigger", async ({ page }) => {
  await page.goto(WALK);
  const trigger = page.getByRole("button", { name: "Pick a day", exact: true });
  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

async function walkToStopTwo(page) {
  await page.goto(WALK);
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: "Walk to next stop, Charles River Esplanade" }).click();
  await expect(page.locator(".nav-banner")).toBeVisible();
  await page.waitForTimeout(1200); // the map re-frames once the banner is in
}

test("location off, leg 1→2: both ends of the leg sit between the banner and the sheet", async ({ page }) => {
  await walkToStopTwo(page);
  const band = await page.evaluate(() => ({
    top: document.querySelector(".nav-banner").getBoundingClientRect().bottom,
    bottom: Math.min(document.querySelector(".bottom-sheet").getBoundingClientRect().top,
      document.querySelector(".map-panel .map-notice")?.getBoundingClientRect().top ?? Infinity), // the location note mustn't cover it
  }));
  for (const n of ["1", "2"]) {
    const marker = page.getByRole("button", { name: new RegExp(`^Stop ${n}:`) });
    await expect(marker, `stop ${n} on the map`).toBeVisible();
    const box = await marker.boundingBox();
    const y = box.y + box.height / 2;
    expect(y, `stop ${n} below the banner`).toBeGreaterThan(band.top);
    expect(y, `stop ${n} above the sheet`).toBeLessThan(band.bottom);
  }
});

test("mid-walk, nothing says the map is unavailable while it is showing", async ({ page }) => {
  await walkToStopTwo(page);
  // the hidden Log page may hold this text (mock mode has no Google map); it must never be visible or announced
  await expect(page.getByText("The map isn’t available right now", { exact: false }).filter({ visible: true })).toHaveCount(0);
});

test("mid-walk Back keeps the walk and says so", async ({ page }) => {
  await walkToStopTwo(page);
  await page.goBack();
  await expect(page.getByText("Your walk is still on. Tap End to stop it.")).toBeVisible();
  await expect(page.getByRole("button", { name: "End" })).toBeVisible();
});

test("location off on a leg: said once, in the turn banner, not again over the map", async ({ page }) => {
  await walkToStopTwo(page);
  await expect(page.locator(".nav-lost")).toBeVisible();
  await expect(page.locator(".map-panel .map-notice")).toHaveCount(0); // the hidden Log page keeps its own
});

test("the walking strip names where you're going, and Next turn sits by the thumb when location is off", async ({ page }) => {
  await walkToStopTwo(page);
  await expect(page.locator(".walk-strip-head")).toContainText("Your next stop");
  await expect(page.getByRole("button", { name: "Help: how a walk works" })).toBeVisible();
  await expect(page.locator(".nav-lost-next")).toHaveCount(0); // not up in the banner
  const next = page.locator(".plan-bar").getByRole("button", { name: "Next turn" });
  await expect(next).toBeVisible();
  const box = await next.boundingBox();
  expect(box.y, "in the bottom third").toBeGreaterThan(page.viewportSize().height * 2 / 3);
  await page.getByRole("button", { name: "Show the card" }).click();
  await expect(page.getByRole("button", { name: /^Stops · Then: Hatch Shell/ })).toBeVisible();
});

// Only End ends a walk: on a wide screen the tab bar stays beside a walk in progress, so every way out of it is checked.
test.describe("a walk in progress on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  const TRAIL = "/?walk=freedom-trail-lite";
  const session = page => page.evaluate(() => JSON.parse(localStorage.getItem("routable.walkSession.v1.guest") ?? "null"));
  async function startTrail(page) {
    await page.goto(TRAIL);
    await page.getByRole("button", { name: "Start walk" }).click();
    await page.getByRole("button", { name: "I’m here" }).click();
    await page.getByRole("button", { name: "Walk to next stop, Granary Burying Ground" }).click();
    await expect.poll(() => session(page).then(saved => saved?.step)).toBe(1);
  }
  const stillOn = async page => {
    await expect(page.getByText("Your walk is still on. Tap End to stop it.")).toBeVisible();
    await expect(page.getByRole("button", { name: "End" })).toBeVisible();
    expect((await session(page))?.walkId).toBe("freedom-trail-lite");
  };

  test("the Map tab keeps the walk, and a reload still offers Resume", async ({ page }) => {
    await startTrail(page);
    await page.getByRole("button", { name: "Map" }).click();
    await stillOn(page);
    await expect(page.getByRole("heading", { name: "Find a walk" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible();
  });

  test("a walk opened from the Feed doesn't replace the walk in progress", async ({ page }) => {
    await startTrail(page);
    await page.getByRole("button", { name: "Feed" }).click();
    await page.locator(".routable-picks button").first().click();
    await stillOn(page);
  });

  test("after a reload, the Map tab and a link to another walk leave it resumable", async ({ page }) => {
    await startTrail(page);
    await page.reload();
    await expect(page.getByRole("button", { name: "Resume walk" })).toBeVisible();
    await page.getByRole("button", { name: "Map" }).click(); // not resumed yet: Map goes to the list, the walk waits
    await expect.poll(() => session(page).then(saved => saved?.walkId)).toBe("freedom-trail-lite");
    await page.goto("/?walk=esplanade-sunset-loop"); // a link to another walk opens it, and the trail waits
    await expect(page.getByRole("button", { name: "Start walk" })).toBeVisible();
    await expect.poll(() => session(page).then(saved => saved?.walkId)).toBe("freedom-trail-lite");
    await page.goto("/");
    await page.getByRole("button", { name: "Resume walk" }).click();
    await expect(page.locator("#walk-title")).toHaveText("Granary Burying Ground");
  });
});

// F9 (durability spec, 2026-12-19): the walk-ended toast cut the stop name off ("Charles River Esplan…"). It wraps
// instead, at 390 and 320, and grows at large text (N4, re-review 2026-12-19: 150% and 200% still cut it).
for (const [width, textSize] of [[390, 100], [320, 100], [390, 150], [320, 200]]) test(`${width}px, ${textSize}% text: the walk-ended toast names the whole stop, wrapping instead of cutting it off`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
  if (textSize !== 100) await page.addInitScript(size => document.addEventListener("DOMContentLoaded", () =>
    document.head.append(Object.assign(document.createElement("style"), { textContent: `html { font-size: ${size}% !important; }` }))), textSize);
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  // changed with the approved ending: the toast is on the walk's page, after its finish card, and names the last stop you
  // reached; it named the one you were still walking to
  await page.getByRole("button", { name: "Walk to next stop, Charles River Esplanade" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: /^Walk to / }).click();
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.getByRole("button", { name: "End walk", exact: true }).click();
  await expect(page.locator(".finish h2")).toHaveText("You walked to Charles River Esplanade");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.locator('.route-card[data-walk="esplanade-sunset-loop"]').click();
  const text = page.locator(".arrival-toast span");
  await expect(text).toHaveText("Walk ended at Charles River Esplanade");
  const fits = await text.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1);
  expect(fits, "no ellipsis, nothing clipped").toBe(true);
  const box = await page.locator(".arrival-toast").boundingBox();
  expect(box.x >= 0 && box.x + box.width <= width).toBe(true);
});

// The re-check of pass 3: the pinned noon hid that the flagship walk called Boston Common closed every evening and early
// morning (P3-2). The pin stays the default; these set the page's time on purpose.
for (const hour of [7, 22]) test(`Saturday ${String(hour).padStart(2, "0")}:00: Freedom Trail Lite can be started, with Boston Common open`, async ({ page }) => {
  await page.clock.setFixedTime(saturdayAt(hour));
  await page.goto("/?walk=freedom-trail-lite");
  await expect(page.locator("#walk-title")).toHaveText("Freedom Trail Lite");
  await expect(page.getByText("Boston Common is closed")).toHaveCount(0);
  await page.locator("#sheet .plan-bar").getByRole("button", { name: /^Start (walk|now)$/ }).click();
  await expect(page.getByRole("button", { name: "I’m here" })).toBeVisible();
  await expect(page.locator("#walk-title")).toHaveText("Boston Common");
});

// L3 (re-check of pass 4): the check is about when you'd get to a stop, but the line said "closed right now" for one
// that's open now and shuts before you'd arrive. At noon on the pinned Saturday; the second stop is about 50 minutes on.
const daily = (from, to) => ({ periods: Array.from({ length: 7 }, (_, day) => ({ open: { day, hour: from[0], minute: from[1] }, close: { day, hour: to[0], minute: to[1] } })) });
for (const [what, hours, says, never] of [
  ["open now but shut by then", daily([8, 0], [12, 30]), "Corner Museum closes at 12:30 pm, before you’d get there.", "closed right now"],
  ["closed now", daily([17, 0], [20, 0]), "Corner Museum is closed right now.", "before you’d get there"],
]) test(`L3: a stop that's ${what} is said to be just that`, async ({ page }) => {
  await page.clock.setFixedTime(saturdayAt(12)); // its own noon, whatever hour the rest of the suite is run at
  const stops = [{ id: "a", placeId: "pa", name: "Long Wharf", point: [42.3601, -71.0505] },
    { id: "b", placeId: "pb", name: "Corner Museum", point: [42.3625, -71.0526], hours }];
  await page.addInitScript(profile => {
    localStorage.setItem("routable-guest-mode", "1");
    localStorage.setItem("routable-profile", JSON.stringify(profile));
  }, { customWalks: [{ id: "custom:1", title: "Harbor", area: "Your walk", category: "Custom walk", symbol: "route", description: "x", outingId: null, stops, path: stops.map(stop => stop.point) }] });
  await page.goto("/?walk=custom:1");
  const line = page.locator(".plan-hours").first();
  await expect(line).toContainText(says);
  await expect(line).not.toContainText(never);
});
