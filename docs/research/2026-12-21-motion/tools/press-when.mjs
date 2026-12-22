// When Chromium shows the pressed look (:active) for a finger: a quick tap, a normal tap, a hold, and the start of a scroll.
// Touches are emulated on a Mac, so this says nothing certain about a real Android phone. usage: node tools/press-when.mjs
import { launch, openPage } from "./motion-recorder.mjs";
const browser = await launch();
const kinds = [["tap 40 ms", 40, 0], ["tap 90 ms", 90, 0], ["hold 400 ms", 400, 0], ["scroll at once", 0, 60]];
await Promise.all(kinds.map(async ([name, ms, dy]) => {
  const { page } = await openPage(browser, { base: "http://localhost:3041", setup: p => p.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")) });
  await page.goto("/"); const button = page.locator(".what-now-primary").first(); await button.waitFor(); await page.waitForTimeout(900);
  const cdp = await page.context().newCDPSession(page), box = await button.boundingBox(), at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.evaluate(() => { const b = document.querySelector(".what-now-primary"), out = window.__p = []; let t0 = null, up = null; addEventListener("pointerdown", () => { t0 = performance.now(); }, true); for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => { up ??= Math.round(performance.now() - t0); }, true);
    const step = () => { if (t0 !== null) out.push([Math.round(performance.now() - t0), b.matches(":active"), up]); if (out.length < 90) requestAnimationFrame(step); }; requestAnimationFrame(step); });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
  if (dy) for (let i = 1; i <= 8; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: at.x, y: at.y - i * dy / 8 }] }); await page.waitForTimeout(16); } else await page.waitForTimeout(ms);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await page.waitForTimeout(700);
  const rows = await page.evaluate(() => window.__p), on = rows.filter(r => r[1]);
  console.log(`${name.padEnd(15)} :active ${on.length ? `from ${on[0][0]} to ${on.at(-1)[0]} ms` : "never"}; finger up ${rows.at(-1)[2]}`);
  await page.close();
}));
await browser.close();
