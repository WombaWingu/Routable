// The on-screen rule (analytics spec §7.1, "On screen"), against a fake IntersectionObserver, inert pages and window.
import test from "node:test";
import assert from "node:assert/strict";
import { SEEN_MS, watchOnScreen } from "./on-screen.mjs";

// node's mock tick runs a timer set inside it from the end of the tick, so time goes in steps of 5 ms, as it would
const run = (t, ms) => { for (let left = ms; left > 0; left -= 5) t.mock.timers.tick(Math.min(5, left)); };

/** A page with one card: `look(...ratios)` delivers one IntersectionObserver batch, oldest entry first. */
function page({ cover = 82 } = {}) {
  const win = new EventTarget(), doc = Object.assign(new EventTarget(), { visibilityState: "visible", body: {} });
  const observers = [], mutations = [];
  win.IntersectionObserver = class {
    constructor(callback, options) { Object.assign(this, { callback, options, live: true }); observers.push(this); }
    observe(el) { this.el = el; }
    disconnect() { this.live = false; }
  };
  win.MutationObserver = class {
    constructor(callback) { Object.assign(this, { callback, live: true }); mutations.push(this); }
    observe(target, options) { Object.assign(this, { target, options }); }
    disconnect() { this.live = false; }
  };
  const card = { inert: false, closest: selector => (selector === "[inert]" && card.inert ? {} : null) };
  const p = { win, doc, card, seen: 0, bars: cover };
  p.io = () => observers.filter(o => o.live).at(-1);
  p.look = (...ratios) => p.io().callback(ratios.map(r => ({ target: card, intersectionRatio: r, isIntersecting: r > 0 })));
  p.cover = (inert) => { card.inert = inert; for (const m of mutations.filter(m => m.live)) m.callback([{ type: "attributes", attributeName: "inert" }]); };
  p.stop = watchOnScreen(card, () => p.seen++, { cover: () => p.bars, win, doc });
  return p;
}

test("W-2: shown once at least a third of the first card has been in view for a second; a sliver or a quarter never is", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const p = page();
  p.look(0.08);                                  // 14 px of a card's photos above the tabs (review W-2)
  p.look(0.25);                                  // about a quarter, at 390×844 with a Next up
  run(t, 5 * SEEN_MS);
  assert.equal(p.seen, 0);
  p.look(0.38);                                  // a Pick a place card at rest, 390×664
  run(t, SEEN_MS - 1);
  assert.equal(p.seen, 0);
  run(t, 1);
  assert.equal(p.seen, 1);
  assert.match(p.io().options.rootMargin, /-82px 0px$/);   // clear of the tabs
});

test("W-1: the last IntersectionObserver entry of a batch wins (in, then out, in one callback: out)", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const p = page();
  p.look(1, 0);
  run(t, 3 * SEEN_MS);
  assert.equal(p.seen, 0);
  p.look(0, 1);
  run(t, SEEN_MS);
  assert.equal(p.seen, 1);
});

test("W-1: after a page that covered it closes, a fresh second before it counts", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const p = page();
  p.cover(true);                                 // Profile, over the list from the start
  p.look(1);
  run(t, 2.35 * SEEN_MS);            // closed between two of the old once-a-second checks
  p.cover(false);
  run(t, SEEN_MS - 1);
  assert.equal(p.seen, 0);                       // the old check counted it 650 ms after Profile closed
  run(t, 1);
  assert.equal(p.seen, 1);
  p.stop();
});

test("W-1: a page opening over it within the second starts the second again", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const p = page();
  p.look(1);
  run(t, SEEN_MS / 2);
  p.cover(true);
  run(t, 3 * SEEN_MS);
  assert.equal(p.seen, 0);
  p.cover(false);
  run(t, SEEN_MS);
  assert.equal(p.seen, 1);
});

test("W-1: the tab bar is measured again when the window changes (rotation, text size), without losing the second", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const p = page();
  p.look(1);
  run(t, SEEN_MS / 2);
  p.bars = 120;                                  // the tabs grew with the text
  p.win.dispatchEvent(new Event("resize"));
  assert.match(p.io().options.rootMargin, /-120px 0px$/);
  p.look(1);                                     // the new observer's first report: still in view
  run(t, SEEN_MS / 2);
  assert.equal(p.seen, 1);
  p.win.dispatchEvent(new Event("resize"));      // the same height: the same observer
  assert.equal(p.io().options.rootMargin, "0px 0px -120px 0px");
});

test("a hidden tab holds it; back in front, a fresh second", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const p = page();
  p.look(1);
  p.doc.visibilityState = "hidden"; p.doc.dispatchEvent(new Event("visibilitychange"));
  run(t, 5 * SEEN_MS);
  assert.equal(p.seen, 0);
  p.doc.visibilityState = "visible"; p.doc.dispatchEvent(new Event("visibilitychange"));
  run(t, SEEN_MS);
  assert.equal(p.seen, 1);
});
