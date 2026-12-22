// The on-screen rule (analytics spec §7.1, "On screen"), against a fake IntersectionObserver, inert pages and window.
import test from "node:test";
import assert from "node:assert/strict";
import { SEEN_MS, watchOnScreen } from "./on-screen.mjs";

// node's mock tick runs a timer set inside it from the end of the tick, so time goes in steps of 5 ms, as it would
const run = (t, ms) => { for (let left = ms; left > 0; left -= 5) t.mock.timers.tick(Math.min(5, left)); };

/**
 * A page with one card or more: `look(...ratios)` delivers one IntersectionObserver batch about the first card, oldest entry
 * first, and `lookAt(card, ratio)` one about another. placeCard(true) opens a modal dialog, as a place card does.
 */
function page({ cover = 82, cards: count = 1 } = {}) {
  let dialog = null;
  const win = new EventTarget(), doc = Object.assign(new EventTarget(), { visibilityState: "visible", body: {},
    querySelector: selector => { assert.equal(selector, "dialog[open]"); return dialog; } });
  const observers = [], mutations = [];
  win.IntersectionObserver = class {
    constructor(callback, options) { Object.assign(this, { callback, options, live: true }); observers.push(this); }
    observe(el) { (this.els ??= []).push(el); }
    disconnect() { this.live = false; }
  };
  win.MutationObserver = class {
    constructor(callback) { Object.assign(this, { callback, live: true }); mutations.push(this); }
    observe(target, options) { Object.assign(this, { target, options }); }
    disconnect() { this.live = false; }
  };
  const cards = Array.from({ length: count }, () => ({ closest: selector => (selector === "[inert]" && p.inert ? {} : null) }));
  const p = { win, doc, inert: false, seen: 0, bars: cover };
  const mutate = attributeName => { for (const m of mutations.filter(m => m.live && m.options.attributeFilter.includes(attributeName))) m.callback([{ type: "attributes", attributeName }]); };
  p.io = () => observers.filter(o => o.live).at(-1);
  p.lookAt = (card, ...ratios) => p.io().callback(ratios.map(r => ({ target: cards[card], intersectionRatio: r, isIntersecting: r > 0 })));
  p.look = (...ratios) => p.lookAt(0, ...ratios);
  p.cover = inert => { p.inert = inert; mutate("inert"); };
  p.placeCard = open => { dialog = open ? {} : null; mutate("open"); };
  p.unrelated = () => mutate("open");            // a <details> opened somewhere: nothing covers the cards
  p.stop = watchOnScreen(cards, () => p.seen++, { cover: card => { assert.equal(card, cards[0]); return p.bars; }, win, doc });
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

test("V-4: measured with the card beside the tabs, then it scrolls in under them: the tabs' height is cut before its second is up", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const p = page({ cover: 0 });
  p.bars = 82;
  p.look(1);
  assert.equal(p.io().options.rootMargin, "0px 0px -82px 0px");
  p.look(0.2);                                   // the new observer's first report: under a third clear of them
  run(t, 2 * SEEN_MS);
  assert.equal(p.seen, 0);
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

test("C1: any card may count, each by a second of its own: scrolling past the first and reading the third is seen; a fling past them all isn't", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const p = page({ cards: 4 });
  assert.equal(p.io().els.length, 4);
  for (let card = 0; card < 4; card++) {         // flung past: each a third in view for 600 ms, always one of them
    p.lookAt(card, 1);
    run(t, 0.6 * SEEN_MS);
    p.lookAt(card, 0);
  }
  assert.equal(p.seen, 0);
  p.lookAt(2, 0.3);                              // back up, a sliver of the third card
  run(t, 2 * SEEN_MS);
  assert.equal(p.seen, 0);
  p.lookAt(2, 0.5);
  run(t, SEEN_MS / 2);
  p.lookAt(3, 1);                                // the next card coming in doesn't start the third one's second again
  run(t, SEEN_MS / 2);
  assert.equal(p.seen, 1);
  p.stop();
  run(t, 2 * SEEN_MS);
  assert.equal(p.seen, 1);                       // stopped: no timer left behind
});

test("V-5: a place card over the list stops the second; it starts afresh when the card closes, and another part of the page opening doesn't touch it", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const p = page();
  p.look(1);
  run(t, SEEN_MS / 2);
  p.placeCard(true);
  run(t, 3 * SEEN_MS);
  assert.equal(p.seen, 0);
  p.placeCard(false);
  run(t, SEEN_MS / 2);
  p.unrelated();
  run(t, SEEN_MS / 2 - 1);
  assert.equal(p.seen, 0);
  run(t, 1);
  assert.equal(p.seen, 1);
});
