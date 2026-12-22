// Tries to break the motion lab: every prototype in every version. Needs no server.
//   node tools/check-prototypes.mjs [scene …]
// For each version it compares where things end up when (a) every step is simply set, (b) each step plays to its end,
// (c) every step interrupts the one before it, (d) Less motion is on, (e) it's night. All five must agree, with no errors,
// and nothing may travel in (d). The recommended versions may only use the app's own lengths, and may never lose the keyboard's focus. Then real taps and drags, the page at phone size, and an accessibility scan.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(new URL("../../../../package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const LAB_URL = new URL("../prototypes/index.html", import.meta.url).href, only = process.argv.slice(2);
const browser = await chromium.launch(), problems = [], note = (where, what) => { problems.push(`${where}: ${what}`); };

async function lab(options = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options }), errors = [];
  page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (["error", "warning"].includes(m.type())) errors.push(m.text()); });
  page.on("request", r => { if (!/^(file|data|blob):/.test(r.url())) errors.push(`asked the network for ${r.url()}`); });
  await page.goto(LAB_URL); await page.evaluate(() => document.fonts.ready);
  page.errors = () => errors.splice(0);
  return page;
}

const install = page => page.addScriptTag({ content: readFileSync(new URL("in-page.js", import.meta.url), "utf8") });

const first = await lab(), scenes = (await first.evaluate(() => LAB.scenes.map(s => ({ id: s.id, versions: s.versions.map(v => v.id) })))).filter(s => !only.length || only.includes(s.id));
const jobs = scenes.flatMap(s => s.versions.map(v => [s, v])), total = jobs.length; let runs = 0;

async function worker() {
  const page = await lab(); await install(page);
  for (let job; (job = jobs.shift());) {
    const [scene, version] = job, where = `${scene.id}/${version}`, found = await page.evaluate(([id, v]) => CHECK.run(id, v), [scene.id, version]);
    runs += found.runs; [...found.problems, ...page.errors()].forEach(what => note(where, what));
  }
  await page.close();
}

// Nothing may claim what the server hasn't said yet, with less motion or without. And the picture that travels must be in one
// place at a time, and land on its number. ("hopeful" is left out: it's there to show what goes wrong.)
async function honesty() {
  if (only.length && !only.includes("suggest")) return;
  const page = await lab(); await install(page);
  for (const version of ["today", "travel"]) for (const calm of [false, true]) for (const [net, ms] of [["quick", 250], ["slow", 1400], ["fails", 900]]) for (const action of ["add", "send"]) {
    const [rest, waiting, art, end, off] = await page.evaluate(([version, calm, net, ms, action]) => {
      Object.assign(LAB, { calm, night: false, options: { net } }); LAB.open("suggest", [version]); const phone = LAB.phones[0], box = sel => { const b = phone.box(phone.$(sel)); return [b.x + b.w / 2, b.y + b.h / 2]; };
      const claims = () => CHECK.see().filter(x => /added by you|AM, sent|^li\|[^|]*\|Langone Park/.test(x)).length, rest = claims(), picture = () => CHECK.see().filter(x => /^span\|idea-art/.test(x)).length;
      LAB.do(action); LAB.seek(ms - 15); const waiting = claims(), art = picture(); LAB.seek(ms + 295); const fly = phone.$(".flying-art") && getComputedStyle(phone.$(".flying-art")).visibility !== "hidden" ? box(".flying-art") : null, target = fly && box(".strip li:last-child .badge");
      LAB.seek(ms + 1000); return [rest, waiting, art, claims(), fly && Math.hypot(fly[0] - target[0], fly[1] - target[1])];
    }, [version, calm, net, ms, action]), how = `${action} on a ${net} connection${calm ? " with less motion" : ""}`, yes = net === "fails" ? 0 : action === "add" ? 2 : 1;
    if (waiting !== rest) note(`suggest/${version}`, `${how} claims success before the answer`); if (end !== rest + yes) note(`suggest/${version}`, `${how} ends with ${end - rest} claims, not ${yes}`);
    if (art !== 1) note(`suggest/${version}`, `${how}: ${art} pictures while it waits`); if (off > 4) note(`suggest/${version}`, `${how}: the picture lands ${Math.round(off)} px from its number`);
  }
  page.errors().forEach(e => note("suggest, honesty", e)); await page.close(); console.log("nothing claims success before the answer: 24 cases");
}

// While a walk is edited, every stop that stays must stay on the line, at every moment and when one edit cuts into another.
async function theLine() {
  if (only.length && !only.includes("reorder") && !only.includes("add")) return;
  const page = await lab(), runs = [["reorder", [["carry", "s:1"]]], ["reorder", [["carry", "c:3"]]], ["reorder", [["down", "a"], ["up", "a"], ["down", "l"]]], ["add", [["add", "pizza"], ["remove", "l"], ["undo"]]], ["add", [["add", "pond"], ["remove", "c"], ["undo"], ["remove", "pond"]]]]; let looked = 0;
  for (const cut of [2000, 130]) for (const [scene, steps] of runs) {
    const [n, off] = await page.evaluate(async ([scene, steps, cut]) => {
      Object.assign(LAB, { calm: false, night: false }); LAB.open(scene, ["thread"]); const phone = LAB.phones[0], spots = { ...Object.fromEntries(LABDATA.walks.find(w => w.id === "acorn-street-photo-walk").stops.map((s, i) => ["cals"[i], s.at])), pond: [557, -177], pizza: [195, -306] };
      const order = () => [...phone.root.querySelectorAll(".erow:not([inert])")].map(r => r.querySelector(".badge").dataset.arg), line = () => [...phone.$(".line .stroke").getAttribute("d").matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [+m[1], +m[2]]);
      const away = ([x, y]) => { const l = line(); return Math.min(...l.slice(1).map((b, i) => { const a = l[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); })); };
      let n = 0, off = 0; const busy = new Set();
      for (const [action, arg = "l"] of steps) { const before = order(); LAB.do(action, arg); if (cut > 1000) busy.clear(); busy.add(arg.split(":")[0]); order().filter(id => !before.includes(id)).forEach(id => busy.add(id)); for (let t = 0; t <= cut; t += cut > 1000 ? 40 : 26) { LAB.seek(t); for (const id of order()) if (!busy.has(id) && before.includes(id)) { n += 1; off = Math.max(off, away(spots[id])); } } }
      return [n, off];
    }, [scene, steps, cut]); looked += n; if (off > 1) note(`${scene}/thread`, `${steps.map(s => s.join(" ")).join(", ")}${cut < 1000 ? ", each cut short" : ""}: the line leaves a stop that stays, by ${Math.round(off)} m`);
  }
  page.errors().forEach(e => note("the line, while editing", e)); await page.close(); console.log(`the line held every stop that stayed: ${looked} positions`);
}

// Every length in a recommended version is one of the app's own, and starts on a whole beat of 50 ms.
async function theScale() {
  const page = await lab(); await install(page);
  const [picked, off] = await page.evaluate(ids => { const picked = LAB.scenes.filter(s => ids.includes(s.id)).flatMap(s => s.versions.filter(v => v.pick || `${s.id}/${v.id}` === "save/first").map(v => [s.id, v.id])); return [picked.length, picked.flatMap(([id, v]) => CHECK.offScale(id, v))]; }, scenes.map(s => s.id));
  off.forEach(what => note("off the scale", what)); page.errors().forEach(e => note("the scale", e)); await page.close(); console.log(`lengths checked in ${picked} recommended versions`);
}

// A keyboard and a screen reader never lose their place: only what we recommend has to pass.
async function theFocus() {
  const page = await lab(); await install(page); let looked = 0;
  for (const s of scenes) for (const v of s.versions) for (const calm of [false, true]) {
    if (!await page.evaluate(([id, v]) => LAB.scenes.find(s => s.id === id).versions.find(x => x.id === v).pick || `${id}/${v}` === "save/first", [s.id, v])) continue;
    looked += 1; (await page.evaluate(([id, v, calm]) => CHECK.keeps(id, v, calm), [s.id, v, calm])).forEach(what => note("focus", what));
  }
  page.errors().forEach(e => note("the focus", e)); await page.close(); console.log(`the focus was followed through ${looked} demos`);
}

// real fingers: by themselves at the end, because what they find depends on time
async function fingers() {
  const page = await lab(); await install(page); const open = hash => page.evaluate(h => { Object.assign(LAB, { calm: false, night: false }); const [id, v] = h.split("/"); LAB.open(id, [v]); }, hash), middle = async selector => { const b = await page.locator(selector).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await open("pins/step"); await page.mouse.click(...await middle('[data-do="select:1"]')); await page.waitForTimeout(80); await page.mouse.click(...await middle('[data-do="select:2"]')); await page.waitForTimeout(500);
  if (!(await page.locator(".place-face").last().innerText()).includes("Louisburg")) note("pins", "a second tap while the card is rising doesn't show the second place");
  await open("reorder/thread"); let [x, y] = await middle('.erow:nth-of-type(4) .badge, [data-drag="row"][data-arg="s"], .badge[data-arg="s"]').catch(() => [0, 0]);
  const order = () => page.evaluate(() => [...document.querySelectorAll(".erow")].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map(r => r.querySelector(".erow-name").textContent));
  const before = await order(); await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(x, y - i * 7); await page.waitForTimeout(12); } await page.mouse.up(); await page.waitForTimeout(700); const after = await order();
  if (after.join() === before.join()) note("reorder", `dragging the last stop up changed nothing: ${after}`); else console.log(`dragged: ${before.join(", ")}  →  ${after.join(", ")}`);
  { // the row that was just let go, picked up again before it has landed: it must not jump
    const badge = () => page.evaluate(() => { const row = [...document.querySelectorAll(".erow")].find(r => r.querySelector(".erow-name").textContent === "State House").querySelector(".badge").getBoundingClientRect(); return [row.x + row.width / 2, row.y + row.height / 2]; });
    [x, y] = await badge(); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 90, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(40); const [a, b] = await badge(); await page.mouse.move(a, b); await page.mouse.down(); await page.mouse.move(a, b - 6, { steps: 2 }); const [, c] = await badge(); if (Math.abs(c - (b - 6)) > 12) note("reorder", `a row caught on its way jumps ${Math.round(c - b + 6)} px`); await page.mouse.up(); await page.waitForTimeout(400);
  }
  await open("sheet/caught"); const top = () => page.evaluate(() => Math.round(LAB.phones[0].box(document.querySelector(".grab")).y)); [x, y] = await middle(".grab .handle"); const rest = await top();
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 40, { steps: 4 }); const under = await top(); await page.mouse.up(); await page.waitForTimeout(60); [x, y] = await middle(".grab .handle"); const flying = await top(); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 12, { steps: 3 }); await page.waitForTimeout(30); const caught = await top(); await page.mouse.up(); await page.waitForTimeout(700);
  console.log(`sheet: resting ${rest}, under the finger ${under}, let go and moving ${flying}, caught ${caught}, at rest again ${await top()}`);
  page.errors().forEach(e => note("fingers", e)); await page.close();
}

async function laptop() {
  // the lab itself: three phones side by side on ordinary windows, nothing on top of anything else
  const desk = await lab();
  for (const [w, h] of [[1700, 900], [1440, 900], [1280, 720], [1024, 768], [900, 700]]) { await desk.setViewportSize({ width: w, height: h }); await desk.waitForTimeout(170);
    for (const s of scenes) { const off = await desk.evaluate(([id, show]) => { location.hash = `${id}/${show}`; LAB.open(id, show.split("+")); const r = el => el.getBoundingClientRect(), stage = r(document.querySelector(".stage")), bad = [...document.querySelectorAll(".column, .version select, .fit, .version-note")].filter(el => r(el).left < stage.left - 1 || r(el).right > stage.right + 1).length; const cols = [...document.querySelectorAll(".column")].map(r); return bad + cols.filter((c, i) => i && c.left < cols[i - 1].right - 1).length + (document.documentElement.scrollWidth > innerWidth ? 1 : 0); }, [s.id, s.versions.slice(-3).join("+")]); if (off) note(`${s.id} at ${w} px`, `${off} things don't fit in the middle column`); } }
  desk.errors().forEach(e => note("on a laptop", e)); await desk.close();
}

async function atPhoneSize() {
  // on a phone
  const phone = await lab({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  for (const s of scenes) { await phone.evaluate(id => { location.hash = id; }, s.id); await phone.waitForTimeout(60); const wide = await phone.evaluate(() => [document.documentElement.scrollWidth, innerWidth, LAB.phones.length]); if (wide[0] > wide[1] || wide[2] !== 1) note(`${s.id} on a phone`, `page ${wide[0]} px wide in ${wide[1]}, ${wide[2]} phones`); }
  phone.errors().forEach(e => note("on a phone", e)); await phone.close();
}

async function scan() {
  // accessibility of the page around the phones, day only (the phones are pictures of an app)
  await first.addScriptTag({ content: readFileSync(require.resolve("axe-core/axe.min.js"), "utf8") });
  for (const id of ["language", "finish"]) { await first.evaluate(id => { location.hash = id; }, id); await first.waitForTimeout(200); const found = await first.evaluate(() => axe.run(document, { resultTypes: ["violations"] })); for (const v of found.violations) note(`axe ${id}`, `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" ; ")}`); }
}
const whole = only.length ? [] : [laptop(), atPhoneSize(), scan()];
await Promise.all([...Array.from({ length: 7 }, worker), honesty(), theLine(), theScale(), theFocus(), ...whole]);
if (!only.length) await fingers();
console.log(`${total} versions of ${scenes.length} prototypes, ${runs} runs compared`); console.log(problems.length ? `${problems.length} problems\n${problems.join("\n")}` : "nothing broke");
await browser.close(); process.exitCode = problems.length ? 1 : 0;
