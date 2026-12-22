// Tests tools/motion-helper.mjs in a real browser: taking over mid-way, Less motion, and the spring that lets a sheet go.
// Usage: node tools/check-helper.mjs   (no server, ~2 s)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
const plain = path => readFileSync(new URL(path, import.meta.url), "utf8").replace(/^import .*$/gm, "").replace(/^export /gm, "");
const code = plain("../../../../app/motion.js").replace("const DUR =", "const TODAY =") + plain("motion-helper.mjs");
const browser = await chromium.launch();

async function run(reducedMotion, body) {
  const page = await browser.newPage({ reducedMotion });
  await page.setContent(`<div id="box" style="width:50px;height:50px"></div>`);
  const seen = await page.evaluate(`(async () => { ${code}
    const box = document.getElementById("box"), wait = ms => new Promise(done => setTimeout(done, ms));
    const y = () => Math.round(new DOMMatrix(getComputedStyle(box).transform).m42), tell = [];
    ${body} return tell; })()`);
  await page.close(); return seen;
}

{ // sent down, called back half-way: it turns round where it is, and the first call still settles
  const [half, after, first, last] = await run("no-preference", `
    let settled = false; move(box, { transform: "translateY(200px)" }, { ms: 400, ease: "linear" }).then(() => { settled = true; });
    await wait(200); const half = y(); const back = move(box, { transform: "translateY(0px)" }, { ms: 200, ease: "linear" }); tell.push(half, y());
    await wait(20); tell.push(settled); await back; tell.push(y());`);
  assert(half > 60 && half < 180, `half-way at ${half}`); assert(Math.abs(after - half) <= 8, `jumped from ${half} to ${after}`); assert.equal(first, true, "the first call never settled"); assert.equal(last, 0);
}
{ // a delayed arrival waits at its start, not its end
  const [waiting, end] = await run("no-preference", `const there = move(box, { transform: "translateY(0px)" }, { from: { transform: "translateY(90px)" }, at: 100, ms: 60 }); await wait(30); tell.push(y()); await there; tell.push(y());`);
  assert.equal(waiting, 90); assert.equal(end, 0);
}
{ // Less motion: there at once, and it fades
  const [at, alpha, end] = await run("reduce", `const there = move(box, { transform: "translateY(120px)" }, { ms: 400, at: 100, fade: true }); tell.push(y()); await wait(30); tell.push(+getComputedStyle(box).opacity); await there; tell.push(+getComputedStyle(box).opacity);`);
  assert.equal(at, 120); assert(alpha > 0 && alpha < 1, `opacity ${alpha}`); assert.equal(end, 1);
}
{ // letting go: a slow drag goes to the nearer height, a flick to where it points, and it never passes its mark
  const [near, flick, still, over, speeds] = await run("no-preference", `
    const values = ease => ease.slice(7, -1).split(",").map(Number), near = release(350, 0, 286, 604), flick = release(420, -.9, 286, 604), still = release(286, 0, 286, 604);
    const over = Math.max(...[near, flick, release(500, 2, 286, 604)].flatMap(r => values(r.ease)));
    const first = values(flick.ease)[1] * (flick.to - 420) / (flick.ms / 32); tell.push(near.to, [flick.to, flick.ms], still.to, over, first);`);
  assert.equal(near, 286); assert.equal(flick[0], 286); assert(flick[1] >= 200 && flick[1] <= 420); assert.equal(still, 286); assert(over <= 1, `went past: ${over}`);
  assert(speeds < -.5 && speeds > -1.4, `let go at -0.9 px/ms, set off at ${speeds.toFixed(2)}`);
}
{ // something taken away at once still fades where it stood, can't be reached, and leaves nothing behind
  const [there, left] = await run("no-preference", `
    document.body.innerHTML = '<ol style="position:relative;margin:40px"><li id="a">one</li><li id="b">two</li></ol>'; const b = document.getElementById("b"), place = b.getBoundingClientRect().top;
    const gone = ghost(b, 100); b.remove(); await wait(30); const copy = document.querySelector("ol").lastElementChild, now = +getComputedStyle(copy).opacity;
    tell.push([copy.textContent, Math.abs(copy.getBoundingClientRect().top - place) < 1, copy.inert, now > 0 && now < 1]); await gone; tell.push(document.querySelectorAll("li").length);`);
  assert.deepEqual(there, ["two", true, true, true]); assert.equal(left, 1);
}
{ // the thread curve is the browser's own, and a stop lights when the line is there
  const [apart, back, ends] = await run("no-preference", `
    const run = box.animate({ opacity: [0, 1] }, { duration: 1000, easing: EASE.thread }); run.pause(); let apart = 0, back = 0;
    for (let i = 1; i < 40; i++) { run.currentTime = i * 25; apart = Math.max(apart, Math.abs(drawn(i / 40) - run.effect.getComputedTiming().progress)); back = Math.max(back, Math.abs(drawn(reaches(i / 40)) - i / 40)); }
    tell.push(apart, back, [drawn(0), drawn(1), reaches(0), reaches(1)].map(v => Math.round(v * 1e4) / 1e4));`);
  assert(apart < .002, `the curve is off by ${apart}`); assert(back < .002, `a stop lights ${back} of the line too early or late`); assert.deepEqual(ends, [0, 1, 0, 1]);
}
{ // a way out is played to its end, once, and only then the rest happens
  const [asked, before, during, after] = await run("no-preference", `
    document.head.insertAdjacentHTML("beforeend", "<style>#box.is-leaving { opacity: 0; transition: opacity 120ms linear }</style>"); let done = 0; await wait(50);
    tell.push([leave(box, () => done++), leave(box, () => done++), leave(null, () => done++)], done); await wait(60); const alpha = +getComputedStyle(box).opacity; tell.push([done, alpha > 0 && alpha < 1]); await wait(150); tell.push([done, +getComputedStyle(box).opacity]);`);
  assert.deepEqual(asked, [true, false, false]); assert.equal(before, 0); assert.deepEqual(during, [0, true]); assert.deepEqual(after, [1, 0]);
}
{ // asked half-way, a card says where it will rest, and a card that isn't there says nothing
  const [moved, rests, none] = await run("no-preference", `const place = box.getBoundingClientRect().top; move(box, { transform: "translateY(0px)" }, { from: { transform: "translateY(300px)" }, ms: 400, ease: "linear" }); await wait(100); tell.push(box.getBoundingClientRect().top - place > 50, Math.abs(restsAt(box) - place) < 1, restsAt(null) === undefined);`);
  assert(moved, "it wasn't on its way"); assert(rests, "it gave the moving place"); assert(none);
}
await browser.close(); console.log("motion-helper: 8 tests passed");
