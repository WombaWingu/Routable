import { test, expect, shotPath } from "./test.mjs";
test.use({ viewport: { width: 320, height: 568 } });
for (const scheme of ["light", "dark"]) test(`320px, ${scheme}: the walking bar fits without overflow`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto("/?walk=esplanade-sunset-loop");
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: "Walk to next stop, Charles River Esplanade" }).click();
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
  const profile = page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true });
  await expect(profile).toBeInViewport({ ratio: 1 });
  await profile.click();
  await expect(page.getByRole("dialog", { name: "You" })).toBeVisible();
});

// O4 (QA pass 3): at 200% text the share and heart buttons covered the end of the walk's title, at 320 and 390.
const titleClear = page => page.evaluate(() => {
  const h2 = document.querySelector("#walk-title"), range = document.createRange();
  range.selectNodeContents(h2);
  const words = [...range.getClientRects()], buttons = [...h2.parentElement.querySelectorAll("button")].map(b => b.getBoundingClientRect());
  const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  return { overlaps: words.some(w => buttons.some(b => hit(w, b))), inside: words.every(w => w.right <= innerWidth), sameLine: Math.abs(buttons[0].top - h2.getBoundingClientRect().top) < 8 };
});
for (const [w, h] of [[320, 568], [390, 844]]) for (const walk of ["esplanade-sunset-loop", "freedom-trail-lite"]) {
  test(`${w}px with 200% text: ${walk}'s title is never under its share and heart buttons`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/?walk=${walk}`);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await expect(page.locator("#walk-title")).toBeVisible();
    await page.waitForTimeout(300);
    expect(await titleClear(page)).toMatchObject({ overlaps: false, inside: true });
  });
}
test("390px at 100% text: the share and heart buttons still sit beside the title", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?walk=esplanade-sunset-loop");
  await expect(page.locator("#walk-title")).toBeVisible();
  expect(await titleClear(page)).toEqual({ overlaps: false, inside: true, sameLine: true });
});

// M3 (re-check of pass 4): Profile at 320 px with 200% text. This month's bars and the stats rows ran past the
// screen. Nothing in Profile goes past the viewport: the bars shrink inside the chart, and the stats rows wrap.
const overflowing = page => page.evaluate(() => {
  const dialog = document.querySelector(".profile-page");
  const clipped = el => { // inside a box (not Profile itself) that clips or scrolls sideways and itself fits: not past the screen
    for (let up = el.parentElement; up && up !== dialog; up = up.parentElement) {
      const x = getComputedStyle(up).overflowX;
      if (x !== "visible" && up.getBoundingClientRect().right <= innerWidth + 0.5) return true; // a picture in a card in a row that scrolls: the row is what has to fit
    }
    return false;
  };
  const past = [...dialog.querySelectorAll("*")].filter(el => {
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.right > innerWidth + 0.5 && !clipped(el);
  }).map(el => `${el.tagName.toLowerCase()}.${String(el.className.baseVal ?? el.className).split(" ")[0]} right ${Math.round(el.getBoundingClientRect().right)}`);
  if (dialog.scrollWidth > dialog.clientWidth) past.unshift(`Profile scrolls sideways: ${dialog.scrollWidth} > ${dialog.clientWidth}`);
  return [...new Set(past)].slice(0, 10);
});
for (const size of [100, 200]) test(`M3: 320px with ${size}% text: nothing in Me goes past the screen, chart and facts included`, async ({ page }) => {
  const completions = [3, 2, 1, 0].map(back => ({ id: `m3-${back}`, walkId: "esplanade-sunset-loop", title: "Esplanade Sunset Loop", area: "Esplanade",
    category: "Waterfront", completedAt: new Date(Date.UTC(2026, 11 - back, 12, 17)).toISOString(), miles: 12.5, minutes: 615, stops: 14 }));
  await page.addInitScript(profile => {
    localStorage.setItem("routable-guest-mode", "1");
    localStorage.setItem("routable-profile", JSON.stringify(profile));
  }, { completions, ranking: ["esplanade-sunset-loop"] });
  await page.goto("/");
  await page.addStyleTag({ content: `html { font-size: ${size}% !important; }` });
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "Me", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "You" });
  await expect(dialog).toBeVisible();
  for (const part of [dialog.locator(".month-chart"), dialog.locator(".your-map"), dialog.locator(".activity-facts").first()]) {
    await part.scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    expect(await overflowing(page)).toEqual([]);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
