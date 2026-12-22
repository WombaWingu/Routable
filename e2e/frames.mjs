// Movement as facts, for the specs about it: what is on the screen in every painted frame, and a finger that taps where
// things stand. Lengths aren't tested here, a busy machine stretches them; the tokens are (lib/design-rules.test.mjs).
import { readFileSync } from "node:fs";
import { expect } from "@playwright/test";

/** What `see` (it runs in the page) answers in every painted frame, from just before `action` until `ms` after it.
 *  Asked at the end of the frame, once layout and the app's own observers have run and just before it's painted: the
 *  newest observer hears last. `early` asks as the frame begins, for a page that glides by scrolling: asked later,
 *  Chromium cuts that glide short. */
export async function frames(page, see, action, ms = 900, early = false) {
  await page.evaluate(([see, early]) => new Promise(ready => { // ready once the first frame is in: how it was before the action
    const look = (0, eval)(`(${see})`), seen = window.__frames = [];
    window.__watching = true;
    const read = () => { if (!window.__watching) return; seen.push(look()); ready(); requestAnimationFrame(step); };
    const step = () => { if (early) return read(); const last = new ResizeObserver(() => { last.disconnect(); read(); }); last.observe(document.body); };
    requestAnimationFrame(step);
  }), [String(see), early]);
  await action();
  await page.waitForTimeout(ms);
  return page.evaluate(() => { window.__watching = false; return window.__frames; });
}

/** The same without repeats: each value once, in order. */
export const steps = seen => seen.filter((value, i) => value !== seen[i - 1]);

/** Waits until the page's scroll and the sheet have both stood still for a third of a second. */
export const still = page => page.evaluate(() => new Promise(done => {
  let last = "", same = 0;
  const look = () => {
    const now = `${scrollY} ${document.querySelector(".bottom-sheet")?.getBoundingClientRect().top}`;
    same = now === last ? same + 1 : 0;
    last = now;
    if (same > 20) done(); else requestAnimationFrame(look);
  };
  look();
}));

/** Scrolls something to the middle of the screen, as a person would before touching it. */
export async function bring(what) {
  await what.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await still(what.page());
}

/** A finger where the thing stands. Playwright's own tap() may scroll it first, and that hid faults from us. */
export async function tap(what) {
  const box = await what.boundingBox();
  await what.page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

/** A finger that goes down, moves and lifts when you say. Playwright only taps. */
export async function finger(page) {
  const phone = await page.context().newCDPSession(page), send = (type, ...touchPoints) => phone.send("Input.dispatchTouchEvent", { type, touchPoints });
  return { down: (x, y) => send("touchStart", { x, y }), move: (x, y) => send("touchMove", { x, y }), up: () => send("touchEnd"), taken: () => send("touchCancel") };
}

/** From now on every Back is one the browser has already shown sliding, as Safari's swipe is. */
export const swiping = page => page.evaluate(() => Object.defineProperty(PopStateEvent.prototype, "hasUAVisualTransition", { get: () => true }));

/** From now on a finger is taken as Safari on an iPhone takes it (seen in iOS 27.3): the button it taps gets no focus. The
 *  first thing around it that can have the focus gets it, or nothing does. */
export const likeSafari = page => page.evaluate(() => document.addEventListener("mousedown", event => {
  const around = event.target.closest("button, a, summary")?.parentElement, panel = around?.closest("[tabindex]");
  if (!around) return;
  event.preventDefault();
  if (panel) panel.focus({ preventScroll: true }); else document.activeElement.blur();
}, true));

/** Plays every movement at a tenth of its speed, so a busy machine can still catch one halfway. */
export async function slowly(page, playbackRate = .1) {
  const inspector = await page.context().newCDPSession(page);
  await inspector.send("Animation.enable");
  await inspector.send("Animation.setPlaybackRate", { playbackRate });
}

export const button = (page, name) => page.getByRole("button", { name, exact: true });
export const tab = (page, name) => page.locator(".bottom-nav button", { hasText: name });

/** Opens an address and waits until a finger can touch it: the logo's opening lies over the page, and takes the taps. */
export async function open(page, url, there) {
  await page.goto(url);
  await expect(there).toBeVisible();
  await expect(page.locator(".opening")).toBeHidden();
  await still(page);
}
export const list = page => open(page, "/", page.locator(".route-card").first());
export const walk = (page, id = "esplanade-sunset-loop") => open(page, `/?walk=${id}`, button(page, "Start walk"));

/** Each value lies on the way from the first to the last: nothing jumps there, turns round or shoots past. */
export function oneWay(seen, slack = 2) {
  const way = steps(seen), up = way.at(-1) >= way[0];
  way.forEach((value, i) => { if (i) expect(up ? value - way[i - 1] : way[i - 1] - value, `one way: ${way.join(" ")}`).toBeGreaterThanOrEqual(-slack); });
}

/** The live map without Google: the app's request for Google's script is answered by a stand-in that draws lines and
 *  markers and notes what it's asked to do (window.__map), with the mock's places (`change` edits their code).
 *  test.mjs refuses everything else. */
export async function standInForGoogle(page, change = code => code) {
  const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
  const mock = change(read("../lib/google-mock.mjs").replace(/^export /gm, "").replace(/^import .*$/gm, ""));
  await page.route(/^https:\/\/maps\.googleapis\.com\/maps\/api\/js/, route => route.fulfill({ contentType: "text/javascript",
    body: `(() => { ${mock}\nwindow.__mockLibraries = LIBRARIES; })();\n${read("./fake-google-map.js")}` }));
}
