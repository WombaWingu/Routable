// How long a tap waits before anything changes on screen, on a production build with mock data, on a slowed-down CPU.
// "First change" is Chrome's own Event Timing: from the finger lifting to the next frame painted (what INP is made of).
// Usage: node latency.mjs [folder of the built site] [CPU slowdown, 4 by default] [out.json]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { launch, openPage } from "./motion-recorder.mjs";
import { COMPLETIONS } from "./seed.mjs";
const root = process.argv[2] ?? "out", slow = Number(process.argv[3] ?? 4), out = process.argv[4];
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".webp": "image/webp", ".ico": "image/x-icon", ".txt": "text/plain" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  for (const file of [join(root, path), join(root, `${path}.html`), join(root, path, "index.html")]) {
    try { const body = await readFile(file); res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }); return res.end(body); } catch {}
  }
  res.writeHead(404); res.end();
}).listen(0);
await new Promise(ready => server.once("listening", ready));
const base = `http://localhost:${server.address().port}`, browser = await launch(), rows = [];
const setup = async page => page.addInitScript(c => {
  localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions: c, ranking: [] }));
  window.__taps = []; new PerformanceObserver(list => { for (const e of list.getEntries()) if (e.interactionId) window.__taps.push({ name: e.name, ms: e.duration, wait: Math.round(e.processingStart - e.startTime), work: Math.round(e.processingEnd - e.processingStart) }); }).observe({ type: "event", durationThreshold: 16, buffered: true });
}, COMPLETIONS);
const round = async () => {
  const { page, context } = await openPage(browser, { base, setup, context: { geolocation: { latitude: 42.3601, longitude: -71.0589 }, permissions: ["geolocation"] } });
  page.setDefaultTimeout(9000);
  const cdp = await context.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
  const tap = async (label, locator) => {
    try { await locator.scrollIntoViewIfNeeded(); await page.waitForTimeout(350); await page.evaluate(() => { window.__taps.length = 0; }); await locator.tap(); await page.waitForTimeout(900);
      const taps = await page.evaluate(() => window.__taps); rows.push({ label, ms: Math.max(0, ...taps.map(t => t.ms)) }); }
    catch (failure) { rows.push({ label, error: failure.message.split("\n")[0] }); }
  };
  const nav = name => page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name, exact: true });
  await page.goto("/"); await page.locator(".opening").waitFor({ state: "hidden" }).catch(() => {}); await page.waitForTimeout(1200);
  await tap("Open Filters", page.getByRole("button", { name: /^Filters/ }));
  await tap("Choose a filter chip", page.locator(".filter-panel .chip-tag:not(:disabled)").first());
  await tap("Take it off (54 walks come back)", page.locator(".filter-panel .chip-tag[aria-pressed=true]").first());
  await tap("Show the walks", page.locator(".filter-show"));
  await tap("Open a walk", page.locator(".route-card").nth(3));
  await tap("Heart it", page.locator(".heart-button").first());
  await tap("Tap a stop", page.locator(".plan-stop button").first());
  await tap("Close the place card", page.getByRole("button", { name: "Close place" }));
  await tap("Back to the list", page.locator(".back-link"));
  await tap("Tab: Me", nav("Me")); await tap("Tab: Settings", nav("Settings")); await tap("Tab: Map", nav("Map"));
  await context.close();
};
await round(); await round(); await round();
await browser.close(); server.close();
const labels = [...new Set(rows.map(r => r.label))];
const table = labels.map(label => { const all = rows.filter(r => r.label === label), ms = all.filter(r => !r.error).map(r => r.ms).sort((a, b) => a - b); return { label, median: ms[Math.floor(ms.length / 2)], range: ms.length ? `${ms[0]}–${ms.at(-1)}` : all[0].error }; });
console.log(`CPU ${slow}× slower than this Mac; tap to first change, 3 runs\n`);
for (const row of table) console.log(`  ${row.label.padEnd(36)} ${String(row.median ?? "–").padStart(5)} ms   (${row.range})`);
if (out) writeFileSync(out, JSON.stringify({ slow, table }, null, 1));
