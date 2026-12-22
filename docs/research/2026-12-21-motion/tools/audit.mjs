// The motion audit, measured: walks through the app as a guest and writes down what each tap actually moves.
// Needs the mock app running (see README). Usage: node audit.mjs [base url] [out.json]
import { writeFileSync } from "node:fs";
import { launch, openPage, moved } from "./motion-recorder.mjs";
import { COMPLETIONS } from "./seed.mjs";

const base = process.argv[2] ?? "http://localhost:3037", out = process.argv[3];
const NOON = (() => { const d = new Date(); do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() !== 6); d.setUTCHours(17, 0, 0, 0); return d; })(); // a Saturday, noon in Boston
const report = [];
const browser = await launch();
const setup = async page => {
  await page.clock.setFixedTime(NOON);
  await page.addInitScript(completions => {
    if (localStorage.getItem("routable-guest-mode")) return;
    localStorage.setItem("routable-guest-mode", "1");
    localStorage.setItem("routable-profile", JSON.stringify({ completions, ranking: [] }));
  }, COMPLETIONS);
};
const { page, context, refused } = await openPage(browser, { base, setup, context: { geolocation: { latitude: 42.3601, longitude: -71.0589 }, permissions: ["geolocation"] } });
page.setDefaultTimeout(6000);
const log = async (label, action, wait) => {
  let list = [], error = null;
  try { list = await moved(page, action, wait); } catch (failure) { error = failure.message.split("\n")[0]; }
  report.push({ label, list, error });
  console.log(`\n## ${label}${error ? `  !! ${error}` : ""}`);
  if (!list.length && !error) console.log("  (nothing moves)");
  for (const m of list) console.log(`  ${m.kind.padEnd(12)} ${m.on.slice(0, 54).padEnd(54)} ${String(m.what).slice(0, 34).padEnd(34)} ${m.ms ?? ""}${m.ms != null ? "ms" : ""}${m.delay ? ` +${m.delay}` : ""} ${m.ease ?? ""}${m.times > 1 ? ` ×${m.times}` : ""}`);
};
const nav = name => page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name, exact: true });

await log("Open the app (guest who has been here before)", () => page.goto("/"), 3200);
const card = page.locator(".route-card").nth(1);
await log("Open the Filters panel", () => page.getByRole("button", { name: /^Filters/ }).click());
await log("Select a filter chip", () => page.locator(".filter-panel .chip-tag:not(:disabled)").first().click());
await log("Deselect it", () => page.locator(".filter-panel .chip-tag[aria-pressed=true]").first().click());
await log("Close the panel (Show walks)", () => page.locator(".filter-show").click());
await log("Focus search", () => page.locator(".filter-search input").click());
await log("Type a search", () => page.locator(".filter-search input").pressSequentially("bak", { delay: 60 }), 1200);
await log("Clear the search", () => page.getByRole("button", { name: "Clear search" }).click());
await log("Open now chip", () => page.locator(".open-now-chip").click());
await page.locator(".open-now-chip").click();
await log("Open a walk from its card", () => card.click(), 1400);
await log("Heart the walk", () => page.locator(".heart-button").first().click());
await log("Un-heart it", () => page.locator(".heart-button").first().click());
await log("Tap a stop in the list (opens its place card)", () => page.locator(".plan-stop button").first().click(), 1600);
await log("Close the place card", () => page.getByRole("button", { name: "Close place" }).click());
await log("Back to the list", () => page.goBack(), 1200);
await log("Tab: Feed", () => nav("Feed").click(), 1200);
await log("Tab: Me", () => nav("Me").click(), 2200);
await log("Tab: Settings", () => nav("Settings").click());
await log("Tab: Me again (same day)", () => nav("Me").click(), 2200);
await log("Open a neighborhood from the map", () => page.locator(".your-map li button").first().click(), 1200);
await log("Close it", () => page.goBack(), 900);
await log("Tab: Map", () => nav("Map").click(), 1200);
await log("Pick a place", () => page.getByRole("button", { name: "Pick a place" }).click(), 1200);
await log("Near me", () => page.getByRole("button", { name: "Near me" }).click(), 2600);
await log("Choose a suggested route", () => page.locator(".start-here ul button").first().click(), 3000);
await log("Modify (open the editor)", async () => { await page.goto("/?walk=esplanade-sunset-loop"); await page.getByRole("button", { name: "Modify" }).click(); }, 1600);
await log("Move a stop down", () => page.locator(".editor-controls button").nth(1).click());
await log("Remove a stop", () => page.locator(".editor-controls button").nth(5).click());
await log("Undo", () => page.locator(".editor-undo button").click());
await page.evaluate(() => scrollTo(0, 99999)); await page.waitForTimeout(500); // the button sits under the bottom bar until you scroll to it
await log("Open Add a stop", () => page.locator(".editor-add").click(), 1200);
await log("Add a suggested stop", () => page.locator(".editor-add-list button").first().click(), 1400);
await log("Start walk", async () => { await page.goto("/?walk=esplanade-sunset-loop"); await page.getByRole("button", { name: "Start walk" }).click(); }, 1800);
await log("I’m here (arrive)", () => page.getByRole("button", { name: "I’m here" }).click(), 1400);
await log("Walk to the next stop", () => page.getByRole("button", { name: /^Walk to / }).click(), 1400);
for (let i = 0; i < 8 && !(await page.getByRole("button", { name: "Finish the walk" }).isVisible()); i++) {
  await page.getByRole("button", { name: "I’m here" }).click();
  await page.getByRole("button", { name: /^Walk to |^Finish the walk/ }).waitFor();
  if (await page.getByRole("button", { name: "Finish the walk" }).isVisible()) break;
  await page.getByRole("button", { name: /^Walk to / }).click();
}
await log("Finish the walk", () => page.getByRole("button", { name: "Finish the walk" }).click(), 2600);
await log("Pick a favorite stop", () => page.locator(".finish-ask button").first().click(), 1200);
await log("Replay your journey", () => page.getByRole("button", { name: /Replay/ }).first().click(), 2400);
console.log(`\nRequests to Google: ${refused.length}`);
if (out) writeFileSync(out, JSON.stringify({ base, viewport: page.viewportSize(), google: refused.length, report }, null, 1));
await browser.close();
