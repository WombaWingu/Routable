// Looking at one place, then another: how many taps does the app need? Taps real screen positions, like a finger.
// Usage: node second-place.mjs [base url]   (needs the mock app running, see README)
import { launch, openPage } from "./motion-recorder.mjs";
import { COMPLETIONS } from "./seed.mjs";
const browser = await launch();
const setup = page => page.addInitScript(c => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions: c, ranking: [] })); }, COMPLETIONS);
const { page } = await openPage(browser, { base: process.argv[2] ?? "http://localhost:3037", setup }); page.setDefaultTimeout(8000);
await page.goto("/?walk=esplanade-sunset-loop"); await page.locator(".map button.pin").first().waitFor(); await page.waitForTimeout(1500);
const pins = await page.evaluate(() => [...document.querySelectorAll(".map button.pin")].map(el => { const b = el.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2; return { name: el.getAttribute("aria-label"), x, y, reachable: document.elementFromPoint(x, y) === el }; }));
console.log("pins on screen:", pins.map(p => `${p.name} (${Math.round(p.x)}, ${Math.round(p.y)})${p.reachable ? "" : " covered"}`).join("; "));
const state = async () => page.evaluate(() => { const d = document.querySelector("dialog.place-profile[open]"); return d ? `card open: ${d.querySelector("h2").textContent}, top ${Math.round(d.getBoundingClientRect().top)}` : "no card"; });
const [a, b] = pins.filter(p => p.reachable);
await page.mouse.click(a.x, a.y); await page.waitForTimeout(900); console.log(`tap ${a.name}: ${await state()}`);
const over = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return `${el.tagName.toLowerCase()}.${el.className}`; }, [b.x, b.y]);
await page.mouse.click(b.x, b.y); await page.waitForTimeout(900); console.log(`tap ${b.name} (what's under the finger there: ${over}): ${await state()}`);
await page.mouse.click(b.x, b.y); await page.waitForTimeout(900); console.log(`tap ${b.name} again: ${await state()}`);
await browser.close();
