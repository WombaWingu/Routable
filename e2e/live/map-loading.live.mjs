// Live Google only (npm run dev:live on :3000, billed, ~1 map load): npx playwright test --config playwright.live.mjs
import { test, expect } from "../test.mjs";
test("while Google's tiles are on their way, the walk's sketch fills the map area", async ({ page }) => {
  let hold; const held = new Promise(resolve => { hold = resolve; });
  await page.route(/maps\.googleapis\.com\/maps\/vt|\/maps\/api\/js\/.*Tile|khms|maps\.gstatic\.com\/.*tile/i, async route => { await held; await route.continue(); });
  await page.goto("/?walk=esplanade-sunset-loop", { waitUntil: "domcontentloaded" });
  const sketch = page.locator('.map-sketch[data-hidden="false"] .route-sketch');
  await expect(sketch).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1500);
  console.log("SKETCH", JSON.stringify(await sketch.boundingBox()), "scrollY", await page.evaluate(() => scrollY), "maps", JSON.stringify(await page.locator(".google-map").evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height), loaded: el.dataset.loaded, parent: el.parentElement.className, sketch: Boolean(el.querySelector(".map-sketch")) }; }))));
  await page.screenshot({ path: "docs/reviews/shots/2026-12-19-map-loading-sketch.png" });
  hold();
});
