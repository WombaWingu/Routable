// What the app asks Google's live map to do, action by action, with Google itself replaced by e2e/fake-google-map.js.
// Needs the app running in live mode with a fake key (see README). Usage: node audit-live-map.mjs [base url] [out.json]
import { writeFileSync } from "node:fs";
import { atNoon, launch, openPage, standInForGoogle } from "./motion-recorder.mjs";
import { COMPLETIONS } from "./seed.mjs";
const base = process.argv[2] ?? "http://localhost:3038", out = process.argv[3];
const browser = await launch(), report = [];
const { page, refused } = await openPage(browser, { base, context: { geolocation: { latitude: 42.3601, longitude: -71.0589 }, permissions: ["geolocation"] }, setup: async page => {
  await standInForGoogle(page); await atNoon(page);
  await page.addInitScript(c => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions: c, ranking: [] })); }, COMPLETIONS);
} });
page.setDefaultTimeout(8000);
page.on("pageerror", error => console.log("page error:", error.message.slice(0, 160)));
const act = async (label, action, wait = 900) => {
  await page.evaluate(() => { if (window.__map) window.__map.calls.length = 0; });
  let error = null;
  try { await action(); } catch (failure) { error = failure.message.split("\n")[0]; }
  await page.waitForTimeout(wait);
  const calls = await page.evaluate(() => window.__map?.calls ?? []);
  const count = {}; for (const c of calls) count[c.what] = (count[c.what] ?? 0) + 1;
  const camera = calls.filter(c => ["fitBounds", "panTo", "setZoom", "setCenter", "moveCamera", "panBy"].includes(c.what));
  report.push({ label, error, count });
  console.log(`\n## ${label}${error ? `  !! ${error}` : ""}\n  ${JSON.stringify(count)}${camera.length && camera.length < 12 ? `\n  camera: ${camera.map(c => c.what).join(" → ")}` : ""}`);
};
const userPans = () => page.evaluate(() => { const m = window.__map.live, c = m.getCenter(); m.c = new google.maps.LatLng(c.lat() + .004, c.lng() + .006); m.z = Math.min(20, m.z + 1); m.draw(); });
const cam = () => page.evaluate(() => { const m = window.__map.live, c = m.getCenter(); return `${window.__map.maps.length} maps, ` + `${c.lat().toFixed(4)}, ${c.lng().toFixed(4)} z${m.getZoom()}`; });

await act("Open the app", () => page.goto("/"), 3500);
await act("Choose a filter chip", async () => { await page.getByRole("button", { name: /^Filters/ }).click(); await page.locator(".filter-panel .chip-tag:not(:disabled)").first().click(); });
await act("Take it off again", async () => { await page.locator(".filter-panel .chip-tag[aria-pressed=true]").first().click(); await page.locator(".filter-show").click(); });
await act("Open a walk", () => page.locator(".route-card").nth(1).click(), 1200);
const framed = await cam(); await userPans(); const before = await cam();
await act("Heart it, after moving the map yourself", () => page.locator(".heart-button").first().click());
console.log(`  the walk was framed at ${framed}; you moved to ${before}; after the heart: ${await cam()}`);
const c3 = await cam();
await act("Tap a stop", () => page.locator(".plan-stop button").first().click(), 1200);
console.log(`  camera before ${c3}; after: ${await cam()}`);
await page.getByRole("button", { name: "Close place" }).click();
await page.waitForTimeout(400);
await act("Back to all walks", () => page.locator(".back-link").click(), 1000);
console.log(`  camera now: ${await cam()}`);
await act("Load a walk by its link", () => page.goto("/?walk=esplanade-sunset-loop"), 3500); // a load of its own, so it isn't counted with the tap after it
await act("Open the editor", () => page.getByRole("button", { name: "Modify" }).click(), 1500);
await userPans(); const b2 = await cam();
await act("Move a stop down", () => page.locator(".editor-controls button").nth(1).click());
console.log(`  you moved the map to ${b2}; after the stop moved: ${await cam()}`);
await act("Remove a stop", () => page.locator(".editor-controls button").nth(5).click());
await act("Undo", () => page.locator(".editor-undo button").click());
if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/fake-map-editor.png` });
await page.getByRole("button", { name: "Cancel" }).click(); // since 1c0a154 an open edit survives a reload
await page.waitForTimeout(600);
await act("Load the walk again", () => page.goto("/?walk=esplanade-sunset-loop"), 3500);
await act("Start walk", () => page.getByRole("button", { name: "Start walk" }).click(), 1800);
await act("I’m here", () => page.getByRole("button", { name: "I’m here" }).click(), 1500);
await act("Walk to the next stop", () => page.getByRole("button", { name: /^Walk to / }).click(), 1800);
console.log(`\nAnything that tried to reach Google (refused): ${refused.length}`);
if (out) writeFileSync(out, JSON.stringify({ base, google: refused.length, report }, null, 1));
await browser.close();
