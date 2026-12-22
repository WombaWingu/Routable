// The walking sheet: what happens when it's grabbed while it's still moving.
// Usage: node sheet-grab.mjs [base url]
import { atNoon, launch, openPage } from "./motion-recorder.mjs";
const browser = await launch();
const setup = async page => { await atNoon(page); await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")); };
const { page } = await openPage(browser, { base: process.argv[2] ?? "http://localhost:3037", setup, context: { hasTouch: false, isMobile: false } });
page.setDefaultTimeout(8000);
await page.goto("/?walk=esplanade-sunset-loop");
await page.getByRole("button", { name: "Start walk" }).click();
await page.waitForTimeout(900);
const info = await page.evaluate(() => { const s = document.querySelector(".bottom-sheet"), h = s.querySelector(".sheet-handle, .sheet-grip, [aria-label*='sheet' i]"); const b = s.getBoundingClientRect(); return { cls: s.className, top: b.top, h: b.height, handle: h && { cls: h.className, ...h.getBoundingClientRect().toJSON() } }; });
console.log("walking sheet", JSON.stringify(info));
const track = ms => page.evaluate(ms => new Promise(done => { const s = document.querySelector(".bottom-sheet"), t0 = performance.now(), rows = []; const step = () => { const t = performance.now() - t0; rows.push([Math.round(t), Math.round(s.getBoundingClientRect().top * 10) / 10]); t < ms ? requestAnimationFrame(step) : done(rows); }; step(); }), ms);
const hx = info.handle ? info.handle.x + info.handle.width / 2 : 195, hy = info.handle ? info.handle.y + info.handle.height / 2 : info.top + 14;
// 1. a tap on the handle to open, then grabbed 90 ms in
await page.mouse.click(hx, hy);
await page.waitForTimeout(800);
const open = await page.evaluate(() => document.querySelector(".bottom-sheet").getBoundingClientRect().top);
console.log("open top", open);
// close by tap and grab mid-way
const box = await page.evaluate(() => { const h = document.querySelector(".bottom-sheet .sheet-handle, .bottom-sheet .sheet-grip, .bottom-sheet [aria-label*='sheet' i]").getBoundingClientRect(); return { x: h.x + h.width / 2, y: h.y + h.height / 2 }; });
const p1 = track(900);
await page.mouse.click(box.x, box.y);
await page.waitForTimeout(70);
const mid = await page.evaluate(() => { const s = document.querySelector(".bottom-sheet"), h = s.querySelector(".sheet-handle, .sheet-grip, [aria-label*='sheet' i]").getBoundingClientRect(); return { top: s.getBoundingClientRect().top, x: h.x + h.width / 2, y: h.y + h.height / 2, anims: s.getAnimations().length }; });
await page.mouse.move(mid.x, mid.y); await page.mouse.down();
const pos = [];
for (let i = 1; i <= 8; i++) { await page.mouse.move(mid.x, mid.y - i * 12); pos.push(await page.evaluate(() => { const s = document.querySelector(".bottom-sheet"); return [Math.round(s.getBoundingClientRect().top), s.style.transform, s.getAnimations().length]; })); }
await page.mouse.up();
console.log("grabbed at", JSON.stringify(mid), "\nfinger moved up 12 px each step; sheet top / inline transform / running animations:\n", pos.map(p => p.join(" | ")).join("\n "));
console.log("trace", JSON.stringify((await p1).filter((_, i) => i % 3 === 0)));
await browser.close();
