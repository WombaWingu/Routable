// Whether a surface was on screen (analytics spec §7.1, "On screen"; review M2, W-1, W-2, V-5): the rule behind walks_browsed,
// suggestions_shown and Next up's prompt_shown. app/usage.jsx's useOnScreen runs it on the surface's first card, or on every
// card of the walk list (QA C1).
export const SEEN_MS = 1000;   // in view this long, in a tab that's in front, without a break: seen
// of a card (W-2, the lead's definition, 20 Dec): a sliver above the tabs isn't shown, a card resting 38–47% up is
// shortcut: a card taller than three times the space above the tabs could never count; measure the visible height
// instead if cards ever grow that tall (today's are 118–250 px over at least 480 px).
export const SHOWN = 1 / 3;

/**
 * seen() once one of `cards` (one surface's, side by side in the page) has been at least a third in view, clear of the bars
 * at the bottom (cover(card), in px), in a tab that's in front and under no page (Profile, the Feed, Log a past walk: inert)
 * or place card, for SEEN_MS without a break. A card leaving the view starts its own second again; the tab
 * hiding, or a page or place card opening or closing, starts every card's. Returns how to stop.
 */
export function watchOnScreen(cards, seen, { cover = () => 0, win = globalThis.window, doc = globalThis.document } = {}) {
  const timers = new Map(), inView = new Set();
  // shortcut: every <dialog> the app opens covers the list, a place's card beside a phone's map too; ask which one if one ever doesn't
  const isCovered = () => Boolean(cards[0].closest("[inert]") || doc.querySelector("dialog[open]"));
  let covered = isCovered(), margin = null, watch = null;
  const arm = card => {
    clearTimeout(timers.get(card));
    if (inView.has(card) && doc.visibilityState === "visible" && !covered) timers.set(card, setTimeout(seen, SEEN_MS));
  };
  const armAll = () => cards.forEach(arm);
  const observe = () => {   // the bars' height, again when the window changes (rotation, text size)
    const bars = cover(cards[0]);
    if (bars === margin) return;
    margin = bars;
    watch?.disconnect();
    watch = new win.IntersectionObserver(entries => {
      observe();                                                // a card that came in sideways may be under other bars now
      const now = new Map(entries.map(entry => [entry.target, entry.intersectionRatio >= SHOWN]));   // a batch is oldest first: the last is where it is now
      for (const [card, shown] of now) {
        if (shown === inView.has(card)) continue;               // a new observer's first report, the same: the second goes on
        if (shown) inView.add(card); else inView.delete(card);
        arm(card);
      }
    }, { threshold: [0, SHOWN], rootMargin: `0px 0px -${bars}px 0px` });
    for (const card of cards) watch.observe(card);
  };
  // a page opens over it, or closes (React sets inert); a place card (showModal and close set open, as a <details> does)
  const pages = new win.MutationObserver(() => { const now = isCovered(); if (now !== covered) { covered = now; armAll(); } });
  observe();
  pages.observe(doc.body, { attributes: true, attributeFilter: ["inert", "open"], subtree: true });
  win.addEventListener("resize", observe);
  doc.addEventListener("visibilitychange", armAll);
  return () => {
    for (const timer of timers.values()) clearTimeout(timer);
    watch.disconnect(); pages.disconnect();
    win.removeEventListener("resize", observe); doc.removeEventListener("visibilitychange", armAll);
  };
}
