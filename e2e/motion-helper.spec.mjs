import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";

// app/motion.js in a real browser, without the app: taking over half-way, Less motion, leaving, and the spring that lets a
// sheet go. The rules behind it: docs/research/2026-12-21-motion/specifications.md, "What they share".
const code = readFileSync(new URL("../app/motion.js", import.meta.url), "utf8").replace(/^export /gm, "");
async function run(page, body) {
  await page.setContent(`<div id="box" style="width:50px;height:50px"></div>`);
  return page.evaluate(`(async () => { ${code}
    const box = document.getElementById("box"), wait = ms => new Promise(done => setTimeout(done, ms));
    const y = () => Math.round(new DOMMatrix(getComputedStyle(box).transform).m42), tell = [];
    ${body} return tell; })()`);
}

test("sent down and called back half-way, a thing turns round where it is, and the first call still settles", async ({ page }) => {
  const [half, after, first, last] = await run(page, `
    let settled = false; move(box, { transform: "translateY(200px)" }, { ms: 400, ease: "linear" }).then(() => { settled = true; });
    await wait(200); const half = y(); const back = move(box, { transform: "translateY(0px)" }, { ms: 200, ease: "linear" }); tell.push(half, y());
    await wait(20); tell.push(settled); await back; tell.push(y());`);
  expect(half).toBeGreaterThan(0); expect(half).toBeLessThan(200);
  expect(Math.abs(after - half)).toBeLessThanOrEqual(8);
  expect([first, last]).toEqual([true, 0]);
});
test("a delayed arrival waits at its start, not at its end", async ({ page }) => {
  expect(await run(page, `const there = move(box, { transform: "translateY(0px)" }, { from: { transform: "translateY(90px)" }, at: 100, ms: 60 }); await wait(30); tell.push(y()); await there; tell.push(y());`)).toEqual([90, 0]);
});
test("something taken away at once still fades where it stood, can't be reached, and leaves nothing behind", async ({ page }) => {
  const [there, left] = await run(page, `
    document.body.innerHTML = '<ol style="position:relative;margin:40px"><li id="a">one</li><li id="b">two</li></ol>'; const b = document.getElementById("b"), place = b.getBoundingClientRect().top;
    const copy = ghost(b, 200); b.remove(); await wait(50); const now = +getComputedStyle(copy).opacity;
    tell.push([copy.textContent, Math.abs(copy.getBoundingClientRect().top - place) < 1, copy.inert, copy.id, now > 0 && now < 1]); await wait(300); tell.push(document.querySelectorAll("li").length);`);
  expect(there).toEqual(["two", true, true, "", true]);
  expect(left).toBe(1);
});
test("the picture is as wide as what it shows, to the last fraction: its words don't break into another line", async ({ page }) => {
  const [broke] = await run(page, `
    document.body.innerHTML = '<div id="row" style="position:relative;display:grid;justify-items:end"><p id="foot" style="display:flex;flex-wrap:wrap;margin:0"><b style="height:20px"></b><i style="width:30px;height:20px"></i></p></div>';
    const foot = document.getElementById("foot"), tall = el => el.lastElementChild.getBoundingClientRect().top - el.getBoundingClientRect().top; let broke = 0;
    for (let i = 0; i < 64; i++) { foot.firstElementChild.style.width = 60 + i / 64 + "px"; const copy = ghost(foot); if (tall(copy) !== tall(foot)) broke++; copy.remove(); }
    tell.push(broke);`);
  expect(broke).toBe(0);
});
test("letting a sheet go: the nearer height after a slow drag, where a flick points, never past its mark", async ({ page }) => {
  const [near, flick, resting, over, speed] = await run(page, `
    const near = release(350, 0, 286, 604), flick = release(420, -.9, 286, 604), resting = release(286, 0, 286, 604);
    const over = Math.max(...[near, flick, release(500, 2, 286, 604)].flatMap(r => Array.from({ length: 33 }, (_, i) => r.at(i / 32))));
    tell.push(near.to, [flick.to, flick.ms], resting.to, over, flick.at(1 / 32) * (flick.to - 420) / (flick.ms / 32));`);
  expect([near, flick[0], resting]).toEqual([286, 286, 286]);
  expect(flick[1]).toBeGreaterThanOrEqual(200); expect(flick[1]).toBeLessThanOrEqual(420);
  expect(over).toBeLessThanOrEqual(1);
  expect(speed).toBeLessThan(-.5); expect(speed).toBeGreaterThan(-1.4); // let go at -0.9 px/ms, it sets off about as fast
});
test("the thread curve is the browser's own, and a stop lights when the line is there", async ({ page }) => {
  const [apart, back, ends] = await run(page, `
    const run = box.animate({ opacity: [0, 1] }, { duration: 1000, easing: EASE.thread }); run.pause(); let apart = 0, back = 0;
    for (let i = 1; i < 40; i++) { run.currentTime = i * 25; apart = Math.max(apart, Math.abs(drawn(i / 40) - run.effect.getComputedTiming().progress)); back = Math.max(back, Math.abs(drawn(reaches(i / 40)) - i / 40)); }
    tell.push(apart, back, [drawn(0), drawn(1), reaches(0), reaches(1)].map(v => Math.round(v * 1e4) / 1e4));`);
  expect(apart).toBeLessThan(.002); expect(back).toBeLessThan(.002);
  expect(ends).toEqual([0, 1, 0, 1]);
});
test("a way out is played to its end, once, and only then the rest happens", async ({ page }) => {
  const [asked, before, done, alpha] = await run(page, `
    document.head.insertAdjacentHTML("beforeend", "<style>#box.is-leaving { opacity: 0; transition: opacity 120ms linear }</style>"); let done = 0, alpha; await wait(50);
    const gone = new Promise(end => tell.push([leave(box, () => { done++; alpha = +getComputedStyle(box).opacity; end(); }), leave(box, () => done++), leave(null, () => done++)], done)); await gone; await wait(50); tell.push(done, alpha);`);
  expect(asked).toEqual([true, false, false]);
  expect([before, done, alpha]).toEqual([0, 1, 0]);
});
test("called back on its way out, a thing stays; sent out again, only that second way counts", async ({ page }) => {
  const [stayed, early, late] = await run(page, `
    document.head.insertAdjacentHTML("beforeend", "<style>#box { transition: opacity 160ms linear } #box.is-leaving { opacity: 0 }</style>"); const gone = []; await wait(50);
    leave(box, () => gone.push("first")); await wait(60); stay(box); await wait(300); tell.push([gone.length, getComputedStyle(box).opacity]);
    leave(box, () => gone.push("second")); await wait(60); stay(box); leave(box, () => gone.push("third")); await wait(30); tell.push(gone.length); await wait(400); tell.push(gone);`);
  expect(stayed).toEqual([0, "1"]);
  expect(early, "the way out it was called back from doesn't end the next one").toBe(0);
  expect(late).toEqual(["third"]);
});
// Seen in Safari on 22 Dec 2026: a window that changes its height ends every transition that runs, and its address bar opens
// whenever a script takes the page to its top. A closing card jumped its last stretch. Chromium lets them run, so the test ends them.
test("Safari's bar opens and ends the transitions that run: a way out still goes to its end, and can still be called back", async ({ page }) => {
  const [cut, later, early, end, called, home] = await run(page, `
    document.head.insertAdjacentHTML("beforeend", "<style>#box { transition: transform 300ms linear } #box.is-leaving { transform: translateY(300px) }</style>"); let gone = 0; await wait(50);
    const barOpens = () => { for (const run of box.getAnimations()) if (run instanceof CSSTransition) run.finish(); };
    const left = new Promise(end => leave(box, () => { gone++; end(); })); await wait(100); barOpens(); tell.push(y()); await wait(80); tell.push(y(), gone); await left; tell.push(y());
    stay(box); await wait(400); leave(box, () => gone++); await wait(100); stay(box); tell.push(y()); await wait(400); tell.push([y(), gone]);`);
  expect(cut, "it doesn't jump to its end").toBeLessThan(220);
  expect(later).toBeGreaterThan(cut + 30); expect(later).toBeLessThan(300);
  expect([early, end]).toEqual([0, 300]);
  expect(called, "called back it turns round where it is").toBeGreaterThan(40); expect(called).toBeLessThan(220);
  expect(home).toEqual([0, 1]);
});
test("a way out doesn't start over what a script is already moving", async ({ page }) => {
  const [before, after, end] = await run(page, `
    document.head.insertAdjacentHTML("beforeend", "<style>#box.is-leaving { opacity: 0; transition: opacity 100ms linear }</style>"); await wait(50);
    move(box, { transform: "translateY(300px)" }, { ms: 300, ease: "linear" }); await wait(150); const before = y(); let done; const left = new Promise(end => { done = end; }); leave(box, done); await wait(30); tell.push(before, y()); await left; tell.push(y());`);
  expect(before).toBeGreaterThan(90);
  expect(after).toBeGreaterThanOrEqual(before);
  expect(end, "and what it waits for is all that moves").toBe(300);
});
test("asked half-way, a card says where it will rest, and a card that isn't there says nothing", async ({ page }) => {
  expect(await run(page, `const place = box.getBoundingClientRect().top; move(box, { transform: "translateY(0px)" }, { from: { transform: "translateY(300px)" }, ms: 400, ease: "linear" }); await wait(100); tell.push(box.getBoundingClientRect().top - place > 20, Math.abs(restsAt(box) - place) < 1, restsAt(null) === undefined);`)).toEqual([true, true, true]);
});
test.describe("with Less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("what would travel is there at once, and fades in", async ({ page }) => {
    const [at, alpha, end] = await run(page, `const there = move(box, { transform: "translateY(120px)" }, { ms: 400, at: 100, fade: true }); tell.push(y()); await wait(30); tell.push(+getComputedStyle(box).opacity); await there; tell.push(+getComputedStyle(box).opacity);`);
    expect(at).toBe(120);
    expect(alpha).toBeLessThan(1);
    expect(end).toBe(1);
  });
});
