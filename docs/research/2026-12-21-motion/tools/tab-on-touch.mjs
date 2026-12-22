// M7, tried on the real app without changing it: can a tab take its colour the moment it's touched, and keep it until the
// page has changed? Adds a stylesheet (and, for the second try, a few lines of script) to the running page.
// usage: node tools/tab-on-touch.mjs [site] [slowdown]
import { launch, openPage } from "./motion-recorder.mjs";
const base = process.argv[2] ?? "http://localhost:3041", slow = Number(process.argv[3] ?? 4);
const mark = "content: \"\"; position: absolute; left: 50%; bottom: 1px; width: 14px; height: 3px; border-radius: 2px; background: var(--ink); transform: translateX(-50%); opacity: 0;";
const CSS_ONLY = `
  .bottom-nav-button { transition: transform 160ms var(--ease-out), color 100ms ease 200ms; } /* going off waits 200 ms: long enough for the page to change */
  .bottom-nav-button::after { ${mark} transition: opacity 100ms ease 200ms; }
  .bottom-nav-button:active, .bottom-nav-button[aria-current="page"] { color: var(--ink); transition-delay: 0s; }
  .bottom-nav-button:active::after, .bottom-nav-button[aria-current="page"]::after { opacity: 1; transition-delay: 0s; }
  .bottom-nav:has(:active) .bottom-nav-button[aria-current="page"]:not(:active) { color: var(--muted); }
  .bottom-nav:has(:active) .bottom-nav-button[aria-current="page"]:not(:active)::after { opacity: 0; }`;
const WITH_SCRIPT = `
  .bottom-nav-button { transition: transform 160ms var(--ease-out), color 100ms ease; }
  .bottom-nav-button::after { ${mark} transition: opacity 100ms ease; }
  .bottom-nav-button[aria-current="page"]::after, .bottom-nav-button[data-touched]::after { opacity: 1; }
  .bottom-nav-button[data-touched] { color: var(--ink); }
  .bottom-nav:has([data-touched]) .bottom-nav-button:not([data-touched]) { color: var(--muted); }
  .bottom-nav:has([data-touched]) .bottom-nav-button:not([data-touched])::after { opacity: 0; }`;
function script() { // what the tab bar's component would do: three handlers and one effect
  const nav = document.querySelector(".bottom-nav"), off = () => nav.querySelector("[data-touched]")?.removeAttribute("data-touched");
  nav.addEventListener("pointerdown", e => { const tab = e.target.closest(".bottom-nav-button"); if (tab && e.isPrimary) { off(); tab.dataset.touched = ""; } });
  nav.addEventListener("pointercancel", off);
  nav.addEventListener("pointerup", e => { if (!nav.contains(document.elementFromPoint(e.clientX, e.clientY))) off(); });
  new MutationObserver(off).observe(nav, { attributes: true, subtree: true, attributeFilter: ["aria-current"] }); // in React: a layout effect on the page
}
const browser = await launch(), results = [];
for (const how of ["today", "css alone", "css and script"]) for (const slide of [false, true]) {
  const { page } = await openPage(browser, { base, setup: p => p.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")) });
  await page.goto("/"); const tab = page.locator(".bottom-nav-button", { hasText: "Settings" }); await tab.waitFor(); await page.waitForTimeout(700);
  if (how !== "today") await page.addStyleTag({ content: how === "css alone" ? CSS_ONLY : WITH_SCRIPT });
  if (how === "css and script") await page.evaluate(script);
  await page.waitForTimeout(400); // whatever the new styles set moving has stopped
  const cdp = await page.context().newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
  const box = await tab.boundingBox(), at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.evaluate(() => {
    const tabs = [...document.querySelectorAll(".bottom-nav-button")], a = tabs.find(t => /Map/.test(t.textContent)), b = tabs.find(t => /Settings/.test(t.textContent)), out = window.__tabs = []; let t0 = null, up = null;
    addEventListener("pointerdown", () => { t0 = performance.now(); }, true); for (const end of ["pointerup", "pointercancel"]) addEventListener(end, () => { up = performance.now() - t0; }, true);
    const grey = el => Number(getComputedStyle(el).color.match(/\d+/)[0]);
    const step = () => { if (t0 !== null) out.push({ t: Math.round(performance.now() - t0), old: grey(a), touched: grey(b), page: b.getAttribute("aria-current") === "page", up }); if (out.length < 400) requestAnimationFrame(step); }; requestAnimationFrame(step);
  });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] }); await page.waitForTimeout(80);
  if (slide) for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: at.x, y: at.y - i * 20 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await page.waitForTimeout(700);
  const rows = await page.evaluate(() => window.__tabs), ink = Math.min(...rows.map(r => Math.min(r.old, r.touched))), muted = Math.max(...rows.map(r => Math.max(r.old, r.touched)));
  const first = test => rows.find(test)?.t ?? null, on = first(r => r.touched <= ink + 6), end = rows.at(-1);
  const flicker = !slide && rows.some(r => on !== null && r.t > on && r.touched > ink + 6), both = rows.filter(r => r.touched <= ink + 6 && r.old <= ink + 6);
  console.log(`${how.padEnd(15)} ${slide ? "slides off" : "tap       "}  dark at ${String(on ?? "never").padStart(5)}  finger up ${Math.round(end.up ?? -1)}  page changed ${String(first(r => r.page) ?? "never").padStart(5)}  pale again in between: ${flicker ? "YES" : "no"}  both dark for ${both.length ? both.at(-1).t - both[0].t : 0} ms  ends ${end.touched <= ink + 6 ? "on" : "off"}`);
  await page.close();
}
await browser.close();
