// Pictures of how it moves today, for the report: each strip is one action, frame by frame.
// Usage: node film-today.mjs [base url] [out folder]
import { launch, openPage, film, strip } from "./motion-recorder.mjs";
import { COMPLETIONS } from "./seed.mjs";
const base = process.argv[2] ?? "http://localhost:3037", dir = process.argv[3] ?? ".";
const browser = await launch();
const setup = page => page.addInitScript(c => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions: c, ranking: [] })); }, COMPLETIONS);
const take = async (name, title, times, url, ready, action, ms = 700) => {
  const { page, context } = await openPage(browser, { base, setup, context: { deviceScaleFactor: 1.5 } });
  page.setDefaultTimeout(8000);
  try {
    await page.goto(url); await page.locator(".opening").waitFor({ state: "hidden" }).catch(() => {}); await page.addStyleTag({ content: ".api-monitor{display:none!important}" });
    await page.waitForTimeout(700); await ready?.(page);
    const frames = await film(page, () => action(page), ms);
    await strip(browser, frames, times, `${dir}/${name}.jpg`, { title });
    console.log(`${name}: ${frames.length} frames`);
  } catch (failure) { console.log(`${name} !! ${failure.message.split("\n")[0]}`); }
  await context.close();
};
const nav = (page, name) => page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name, exact: true }).click({ noWaitAfter: true });
await Promise.all([
  take("today-select-stop", "Today: tapping a stop", [-1, 60, 120, 200, 320, 500], "/?walk=esplanade-sunset-loop", null, page => page.locator(".plan-stop button").nth(2).click({ noWaitAfter: true }), 900),
  take("today-place-card-close", "Today: closing the place card", [-1, 20, 50, 90, 140, 220], "/?walk=esplanade-sunset-loop", async page => { await page.locator(".plan-stop button").first().click(); await page.waitForTimeout(1100); }, page => page.getByRole("button", { name: "Close place" }).click({ noWaitAfter: true })),
  take("today-back", "Today: Back from a walk to the list", [-1, 30, 80, 160, 260, 400], "/", async page => { await page.locator(".route-card").nth(1).click(); await page.waitForTimeout(1200); }, page => page.locator(".back-link").click({ noWaitAfter: true })),
]);
await Promise.all([
  take("today-filters", "Today: opening Filters", [-1, 30, 80, 160, 260, 400], "/", null, page => page.getByRole("button", { name: /^Filters/ }).click({ noWaitAfter: true })),
  take("today-tabs", "Today: Map to Me", [-1, 40, 120, 260, 500, 1000], "/", null, page => nav(page, "Me"), 1300),
  // The way people do it: scroll the list, let it settle, tap a card in the middle of the screen.
  take("today-open-walk", "Today: opening a walk from a list you’ve scrolled", [-1, 50, 80, 110, 150, 200, 260, 340, 450], "/",
    async page => { await page.evaluate(() => window.scrollTo(0, window.scrollY + 900)); await page.waitForTimeout(700); },
    async page => { const at = await page.evaluate(() => { const b = [...document.querySelectorAll(".route-card")].map(c => c.getBoundingClientRect()).filter(b => b.top > 60 && b.top + 60 < innerHeight - 110); const c = b[Math.floor(b.length / 2)]; return [c.left + c.width / 2, c.top + 40]; }); await page.touchscreen.tap(...at); }, 850),
]);
await browser.close();
