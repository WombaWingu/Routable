// Every walk in the list, opened with a real tap from where its card stands: does its name stay on the screen, and when is everything
// still? For some of them also: how long is the screen empty, and how far does the page jump when you then tap a leg's Options?
// The clock says noon on a Saturday, because the order of the list depends on it.
// Needs the mock app running (see README). Usage: node opening-walks.mjs [base url]
import { atNoon, film, launch, openPage } from "./motion-recorder.mjs";
const base = process.argv[2] ?? "http://localhost:3037", browser = await launch(), judge = await browser.newPage();

/** The list, scrolled until this walk's card is 330 px from the top of the screen. */
const list = async nth => {
  const made = await openPage(browser, { base, setup: async page => { await atNoon(page); await page.addInitScript(() => localStorage.setItem("routable-guest-mode", "1")); } });
  await made.page.goto("/"); await made.page.waitForTimeout(2600);
  await made.page.addStyleTag({ content: ".api-monitor{display:none!important}" });
  await made.page.evaluate(n => scrollBy(0, document.querySelectorAll(".route-card")[n].getBoundingClientRect().top - 330), nth);
  await made.page.waitForTimeout(600);
  const card = await made.page.locator(".route-card").nth(nth).boundingBox();
  return { ...made, tap: () => { made.page.tappedAt = Date.now(); return made.page.touchscreen.tap(card.x + 60, card.y + 40); } };
};

/** What `see` finds in the page on every painted frame, from just before `act` until 1.5 s later. */
const watch = async (page, see, act) => {
  await page.evaluate(see => { const read = eval(see), t0 = performance.now(); window.__seen = [];
    const look = () => { const found = read(); if (found) window.__seen.push({ at: performance.now() - t0, ...found });
      if (performance.now() - t0 < 1500) requestAnimationFrame(() => { const painted = new MessageChannel(); painted.port1.onmessage = look; painted.port2.postMessage(0); }); };
    look(); }, `(${see})`);
  await act(); await page.waitForTimeout(1600);
  return page.evaluate(() => window.__seen);
};

/** Where the walk's name and its page are, from the first painted frame that has them. */
const open = async nth => {
  const { page, context, tap } = await list(nth), from = await page.evaluate(() => Math.round(scrollY));
  const seen = await watch(page, () => { const name = document.querySelector("#walk-title")?.getBoundingClientRect(), sheet = document.querySelector(".bottom-sheet").getBoundingClientRect();
    return name?.height && { name: Math.round(name.top), away: sheet.bottom <= 0 || sheet.top >= innerHeight, lost: name.bottom <= 0 || name.top >= innerHeight }; }, tap);
  const title = await page.locator("#walk-title").textContent(), end = seen.at(-1).name;
  await context.close();
  return { nth, title, from, first: seen[0].name, highest: Math.min(...seen.map(s => s.name)), end, away: seen.filter(s => s.away).length, lost: seen.filter(s => s.lost).length, still: Math.round((seen.findLast(s => s.name !== end)?.at ?? seen[0].at) - seen[0].at) };
};

/** From the browser's own film: for how long there are no words between 200 px and 700 px from the top. */
const empty = async nth => {
  const { page, context, tap } = await list(nth), frames = (await film(page, tap, 700)).filter(f => f.at > 0); await context.close();
  const words = await judge.evaluate(async frames => { const dark = []; for (const data of frames) {
    const image = new Image(); image.src = `data:image/jpeg;base64,${data}`; await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height), pen = canvas.getContext("2d"), scale = image.width / 390; pen.drawImage(image, 0, 0);
    const pixels = pen.getImageData(0, 200 * scale, image.width, 500 * scale).data; let count = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] < 60 && pixels[i + 1] < 60 && pixels[i + 2] < 80) count++;
    dark.push(count); } return dark; }, frames.map(f => f.data));
  const start = words.findIndex(count => count < 200), end = words.findIndex((count, i) => i > start && count >= 200); // under 200: no words, at most a pin or two of the walk's line
  return start < 0 ? 0 : frames[end].at - frames[start].at;
};

/** The walk's page scrolled down to its first leg's Options, and that button tapped: how far it jumps, in px. */
const thrown = async nth => {
  const { page, context, tap } = await list(nth), options = page.getByRole("button", { name: /^Options/ }).first();
  await tap(); await page.waitForTimeout(1300);
  await options.evaluate(button => { window.__button = button; scrollBy(0, button.getBoundingClientRect().top - 420); }); await page.waitForTimeout(700);
  const at = await options.boundingBox(), seen = await watch(page, () => ({ top: Math.round(window.__button.getBoundingClientRect().top) }), () => page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2));
  await context.close();
  return Math.max(...seen.map(s => Math.abs(s.top - seen[0].top)));
};

const all = await list(0).then(async ({ page, context }) => { const n = await page.locator(".route-card").count(); await context.close(); return n; }), rows = [];
await Promise.all([0, 1, 2].map(async k => { for (let n = k; n < all; n += 3) rows[n] = await open(n); }));
console.log("walk                                      list at   its name: first, highest, in the end   frames without the name   without the page   still after");
for (const r of rows) console.log(`${String(r.nth + 1).padStart(2)} ${r.title.slice(0, 38).padEnd(38)} ${String(r.from).padStart(5)}   ${String(r.first).padStart(6)} ${String(r.highest).padStart(6)} ${r.end} ${String(r.lost).padStart(20)} ${String(r.away).padStart(20)} ${String(r.still).padStart(18)} ms`);
const still = rows.map(r => r.still).sort((a, b) => a - b), count = test => rows.filter(test).length;
console.log(`\nOf ${all} walks the name is off the screen at first or on the way for ${count(r => r.lost)}, and the whole page for ${count(r => r.away)}.`);
console.log(`Everything is still after ${still[0]} to ${still.at(-1)} ms, the median ${still[all >> 1]}; after more than 300 ms for ${count(r => r.still > 300)}${rows.filter(r => r.still > 300).map((r, i) => `${i ? ", " : ": walk "}${r.nth + 1}`).join("")}.`);
const some = [0, 1, 2, 3]; for (let n = 5; n < all; n += 6) some.push(n);
const line = async (test, unit) => { const said = []; for (const n of some) said.push(`walk ${n + 1} ${await test(n)} ${unit}`); return said.join(", "); };
console.log(`Nothing to read on the screen, from the film: ${await line(empty, "ms")}.`);
console.log(`Then Options on the first leg, tapped: the button jumps by: ${await line(thrown, "px")}.`);
await browser.close();
