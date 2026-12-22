// Deep in the list, then the Map tab: straight away, and after Me, Feed or Settings. Six times each, real taps, noon on a Saturday:
// where does the list come to rest, after how long, and how big was the last step?
// Needs the mock app running (see README). Usage: node map-tab.mjs [base url] [today | mended | near]
//   mended   with phase 0's mends, as in try-fixes.mjs        near   the same, and only the last screen is a glide (specifications.md, M1)
import { atNoon, launch, openPage } from "./motion-recorder.mjs";
import { FIXES, mendScript } from "./try-fixes.mjs";
const [, , base = "http://localhost:3037", how = "today"] = process.argv, browser = await launch(), hits = {}; let near = 0;
const ALL = ["carry", "back", "focus", "close", "still", "start", "grab"].filter(id => id in FIXES);
const NEAR = [["const move = ++sheetMove, start = window.scrollY;", "const move = ++sheetMove; let start = window.scrollY;"],
  ['root.style.scrollSnapType = "none";', 'root.style.scrollSnapType = "none"; if (!instant && Math.abs(start - top) > window.innerHeight) { window.scrollTo({ top: top + Math.sign(start - top) * window.innerHeight, behavior: "instant" }); start = window.scrollY; }']];

const { page } = await openPage(browser, { base, setup: async page => {
  await atNoon(page); await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1"));
  if (how !== "today") await page.route(/\.js(\?|$)/, async route => {
    const answer = await route.fetch(); let text = mendScript(await answer.text(), ALL, hits);
    if (how === "near") for (const [find, put] of NEAR) if (text.includes(find)) { near++; text = text.replace(find, () => put); }
    return route.fulfill({ response: answer, body: text });
  });
} });
await page.goto("/"); await page.locator(".route-card").nth(53).waitFor(); await page.waitForTimeout(2500);
const wrong = Object.values(hits).filter(Boolean).length; if (wrong || (how === "near" && near !== 2)) throw new Error(`the script isn't the one these edits are for: ${wrong} of phase 0's, ${near} of 2`);

const tab = name => page.locator('nav[aria-label="Primary navigation"] button', { hasText: name }).tap(), counts = {};
for (const other of ["the list itself", "Me", "Feed", "Settings"]) {
  const ends = [];
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => scrollBy({ top: document.querySelectorAll(".route-card")[35].getBoundingClientRect().top - 300, behavior: "instant" })); await page.waitForTimeout(800);
    if (other !== "the list itself") { await tab(other); await page.waitForTimeout(1000); }
    await page.evaluate(() => { const t0 = performance.now(); window.__end = { at: 0, y: scrollY, step: 0 };
      const look = () => { const last = window.__end; if (scrollY !== last.y) window.__end = { at: performance.now() - t0, y: scrollY, step: Math.abs(scrollY - last.y) }; if (performance.now() - t0 < 2200) requestAnimationFrame(look); }; look(); });
    await tab("Map"); await page.waitForTimeout(2400);
    const { end, rest } = await page.evaluate(() => ({ end: window.__end, rest: document.querySelector(".sheet-peek-mark").offsetTop }));
    const off = Math.round(end.y - rest); counts[off] = (counts[off] ?? 0) + 1; ends.push(`${off} px after ${Math.round(end.at)} ms (last step ${Math.round(end.step)})`);
  }
  console.log(other.padEnd(16), ends.join("  "));
}
console.log(`${how}: from its resting place ${Object.entries(counts).map(([off, times]) => `${off} px ${times} times`).join(", ")}`);
await browser.close();
