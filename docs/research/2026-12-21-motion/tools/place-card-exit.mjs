// Does the exit written in CSS for the place card actually play? Follows it frame by frame. 0 ms is the finger (for Back: the call).
// Usage: node place-card-exit.mjs [base url]
import { launch, openPage } from "./motion-recorder.mjs";
import { COMPLETIONS } from "./seed.mjs";
const browser = await launch();
const setup = page => page.addInitScript(c => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions: c, ranking: [] })); }, COMPLETIONS);
const { page } = await openPage(browser, { base: process.argv[2] ?? "http://localhost:3037", setup });
page.setDefaultTimeout(8000);
const watch = (ms = 700) => page.evaluate(ms => new Promise(done => { const rows = [], t0 = performance.now(); const step = () => { const el = document.querySelector(".place-profile"); rows.push([performance.timeOrigin + performance.now(), el ? `${Math.round(el.getBoundingClientRect().top)}/${Number(getComputedStyle(el).opacity).toFixed(2)}` : "gone"]); performance.now() - t0 < ms ? requestAnimationFrame(step) : done(rows); }; step(); }), ms);
const said = (rows, from) => { const after = rows.filter(([t]) => t >= from), gone = after.find(([, v]) => v === "gone"); return `${after.slice(0, 5).map(([t, v]) => `${Math.round(t - from)}:${v}`).join("  ")} … gone at ${gone ? Math.round(gone[0] - from) : "never"} ms`; };
await page.goto("/?walk=esplanade-sunset-loop");
await page.locator(".plan-stop button").first().click();
await page.locator("dialog.place-profile[open]").waitFor(); await page.waitForTimeout(1200);
let w = watch(); await page.getByRole("button", { name: "Close place" }).click(); console.log("place card, X   ", said(await w, page.tappedAt));
await page.locator(".plan-stop button").first().click(); await page.waitForTimeout(900);
w = watch(); const from = Date.now(); await page.goBack(); console.log("place card, Back", said(await w, from));
await browser.close();
