// Storyboards of the prototypes: exact frames, not video grabs. Each picture is the prototype held still at that millisecond.
// Usage: node tools/storyboards.mjs [board …]   (no server needed; writes storyboards/<board>.jpg)
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const here = path => fileURLToPath(new URL(path, import.meta.url));

// rows: [version, "less" for Less motion, options]; frames: milliseconds, or [label, js] for something a clock can't show
const BOARDS = {
  "1-directions-select": { scene: "language", title: "Five directions: touching a place", rows: ["thread", "quiet", "table", "city", "ours"], do: ["select"], at: [80, 160, 260, 380, 560], crop: [130, 745] },
  "2-directions-add": { scene: "language", title: "Five directions: adding it to the walk", rows: ["thread", "quiet", "table", "city", "ours"], first: [["select"]], do: ["add"], at: [80, 160, 260, 380, 560], crop: [130, 745] },
  "3-directions-keep": { scene: "language", title: "Five directions: saving the walk", rows: ["thread", "quiet", "table", "city", "ours"], first: [["select"], ["add"]], do: ["keep"], at: [80, 200, 420, 700, 1000], crop: [130, 745] },
  "pins": { title: "Choosing a place on the map", rows: ["today", "step", ["step", "less"]], do: ["select", 1], at: [60, 120, 200, 280, 340] },
  "pins-next": { scene: "pins", title: "Then another place, with the card still up", rows: ["today", "step"], first: [["select", 1]], do: ["select", 3], at: [60, 120, 200, 280, 340] },
  "open": { title: "Opening a walk from the list", rows: ["today", "carry", ["carry", "less"]], do: ["open", "comm-ave-mall-winter-lights"], at: [60, 150, 240, 340, 420] },
  "open-back": { scene: "open", title: "Coming back to the list", rows: ["today", "carry"], first: [["open", "comm-ave-mall-winter-lights"]], do: ["back"], at: [60, 120, 200, 280, 600] },
  "filters": { title: "Choosing a filter", rows: ["today", "tint"], first: [["panel"]], do: ["time", "under"], at: [30, 60, 90, 120, 160], crop: [0, 560] },
  "save": { title: "Saving a walk", rows: ["today", "rose", "first"], do: ["heart"], at: [60, 140, 240, 340, 460] },
  "sheet": { title: "Catching the sheet while it moves (a rehearsed finger)", rows: ["today", "caught"], do: ["rehearse"], at: [80, 200, 360, 560, 800] },
  "add": { title: "Adding a stop at the end", rows: ["today", "thread", ["thread", "less"]], do: ["add", "pond"], at: [60, 140, 220, 300, 380] },
  "add-between": { scene: "add", title: "Adding a stop on the way", rows: ["today", "thread"], do: ["add", "pizza"], at: [60, 120, 180, 240, 320] },
  "remove": { scene: "add", title: "Taking a stop off", rows: ["today", "thread"], do: ["remove", "l"], at: [50, 100, 160, 220, 280] },
  "reorder": { title: "Changing the order (a rehearsed finger)", rows: ["today", "thread"], do: ["carry", "s:1"], at: "spread" },
  "suggest": { title: "A friend's idea joins the walk (the answer takes 250 ms)", rows: ["today", "travel", ["travel", "less"]], do: ["add"], at: [120, 300, 400, 500, 640] },
  "suggest-fails": { scene: "suggest", title: "The same, when it fails (after 900 ms)", rows: ["today", "travel", "hopeful"], options: { net: "fails" }, do: ["add"], at: [120, 300, 600, 960, 1200] },
  "arrive": { title: "Arriving at a stop", rows: ["today", "green", ["green", "less"]], do: ["here"], at: [80, 180, 280, 400, 560] },
  "post": { title: "Opening a friend's walk", rows: ["today", "carry"], do: ["open"], at: [60, 120, 200, 280, 340] },
  "post-close": { scene: "post", title: "Closing it again", rows: ["today", "carry"], first: [["open"]], do: ["close"], at: [40, 80, 130, 180, 240] },
  "finish": { title: "Finishing a walk", rows: ["today", "short", ["short", "less"]], do: ["finish"], at: [160, 340, 560, 800, 1100] },
  "discover": { title: "A neighborhood joins Your Boston", rows: ["today", "line", ["line", "less"]], do: ["see"], at: [300, 600, 900, 1150, 1450] },
};
const pressed = sel => `(() => { const el = LAB.phones[0].$('${sel}'); el && LAB.down(el); })()`;
Object.assign(BOARDS, {
  "press": { title: "Pressed, before the finger lifts", rows: ["today", "answer"], frames: [["at rest", "1"], ["the card", pressed('[data-press="card"]')], ["a chip", pressed('[data-press="chip"]')], ["the heart", pressed('.heart')], ["a row", pressed('[data-press="row"]')], ["a link", pressed('[data-press="link"]')]], crop: [20, 580] },
  "tabs": { title: "Moving between tabs", rows: ["today", "touch", "travel", "fade"], frames: [["at rest", "1"], ["finger down", `LAB.down(LAB.phones[0].$('[data-do="tab:Feed"]'))`], ...[0, 60, 120, 200].map(t => [t ? `lifted, ${t} ms` : "lifted", `LAB.do("tab", "Feed"); LAB.seek(${t || 1})`])], crop: [430, 760] },
});

const wanted = process.argv.slice(2), names = Object.keys(BOARDS).filter(n => !wanted.length || wanted.includes(n));
mkdirSync(here("../storyboards"), { recursive: true });
const browser = await chromium.launch(), url = `file://${here("../prototypes/index.html")}`, font = readFileSync(here("../prototypes/fonts/young-serif-400-latin.woff2")).toString("base64");

async function board(page, name) {
  const b = BOARDS[name], scene = b.scene ?? name, rows = [];
  for (const row of b.rows) {
    const [version, less] = [row].flat();
    const fresh = () => page.evaluate(([scene, version, less, options, first]) => {
      LAB.calm = less === "less"; LAB.options = { ...options }; LAB.open(scene, [version]);
      for (const [action, arg] of first) LAB.do(action, arg, { instant: true });
      return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, [scene, version, less, b.options ?? {}, b.first ?? []]);
    const shots = [], shoot = async label => shots.push([label, (await page.locator(".phone .screen").screenshot({ type: "jpeg", quality: 90 })).toString("base64")]);
    await fresh();
    if (b.frames) for (const [label, js] of b.frames) { await fresh(); await page.evaluate(js); await page.waitForTimeout(220); await shoot(label); }
    else {
      await page.waitForTimeout(60); await shoot("before");
      const total = await page.evaluate(([action, arg]) => { LAB.do(action, arg); return Math.max(0, ...LAB.phones.map(p => p.take?.total ?? 0)); }, b.do);
      const times = b.at === "spread" ? [.15, .35, .55, .75, .9].map(f => Math.round(total * f / 10) * 10) : b.at;
      for (const t of times) { await page.evaluate(t => { LAB.seek(t); return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); }, t); await shoot(`${t} ms`); }
      await fresh(); await page.evaluate(([action, arg]) => LAB.do(action, arg, { instant: true }), b.do); await page.waitForTimeout(60); await shoot("after");
    }
    const { label, note, pick } = await page.evaluate(() => { const v = LAB.phones[0].version; return { label: v.name, note: v.note, pick: v.pick }; });
    rows.push({ label: less ? "Less motion" : label, note: less ? "The recommended version, with the setting on." : note, pick: pick && !less, shots });
  }
  const [top, bottom] = b.crop ?? [0, 760], w = 196, k = w / 390, h = (bottom - top) * k;
  const sheet = await browser.newPage({ viewport: { width: 200 + rows[0].shots.length * (w + 12), height: 900 }, deviceScaleFactor: 1.25 });
  await sheet.setContent(`<!doctype html><style>@font-face{font-family:Y;src:url(data:font/woff2;base64,${font})} body{margin:0;padding:22px 24px;display:inline-block;background:#F8F7F2;font:500 13px/1.4 "Avenir Next",system-ui;color:#212320} h1{margin:0 0 16px;font:400 24px/1.15 Y} .row{display:flex;gap:12px;margin-top:14px} .who{width:128px;padding-top:4px} .who b{display:block;font-size:15px;font-weight:600;line-height:1.25} .who p{margin:6px 0 0;color:#4E524A} .who i{display:block;margin-top:2px;color:#086A7C;font-style:normal;font-weight:600} figure{margin:0;width:${w}px} .pic{height:${h}px;overflow:hidden;border-radius:12px;box-shadow:0 0 0 1px #D9D8CF} img{display:block;width:100%;margin-top:${-top * k}px} figcaption{margin-top:6px;color:#4E524A;font-variant-numeric:tabular-nums}</style>
    <h1>${b.title}</h1>${rows.map(r => `<div class="row"><div class="who"><b>${r.label}</b>${r.pick ? "<i>Recommended</i>" : ""}<p>${r.note ?? ""}</p></div>${r.shots.map(([label, data]) => `<figure><div class="pic"><img src="data:image/jpeg;base64,${data}"></div><figcaption>${label}</figcaption></figure>`).join("")}</div>`).join("")}`);
  await sheet.waitForFunction(() => [...document.images].every(i => i.complete)); await sheet.evaluate(() => document.fonts.ready);
  await sheet.locator("body").screenshot({ path: here(`../storyboards/${name}.jpg`), type: "jpeg", quality: 62 }); await sheet.close();
}

const queue = [...names], failed = [];
await Promise.all(Array.from({ length: 5 }, async () => {
  const page = await browser.newPage({ viewport: { width: 1800, height: 1120 } }); page.on("pageerror", e => failed.push(e.message)); await page.goto(url); await page.addStyleTag({ content: ".phone .screen { border-radius: 0 !important; }" }); await page.waitForTimeout(250);
  for (let name; (name = queue.shift());) await board(page, name).catch(e => failed.push(`${name}: ${e.message.split("\n")[0]}`));
}));
await browser.close(); console.log(failed.length ? failed.join("\n") : `${names.length} storyboards`); if (failed.length) process.exit(1);
