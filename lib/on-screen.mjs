// Whether a surface was on screen (analytics spec §7.1, "On screen"; review M2, W-1, W-2): the rule behind walks_browsed,
// suggestions_shown and Next up's prompt_shown. app/usage.jsx's useOnScreen runs it on the surface's first card.
export const SEEN_MS = 1000;   // in view this long, in a tab that's in front, without a break: seen
// of the first card (W-2, the lead's definition, 20 Dec): a sliver above the tabs isn't shown, a card resting 38–47% up is
// shortcut: a card taller than three times the space above the tabs could never count; measure the visible height
// instead if cards ever grow that tall (today's are 118–250 px over at least 480 px).
export const SHOWN = 1 / 3;

/**
 * seen() once `card` has been at least a third in view, clear of the bars at the bottom (cover(), in px), in a tab that's in
 * front and not inside an inert page (Profile, the Feed, Log a past walk), for SEEN_MS without a break. Leaving the view,
 * the tab hiding, or a page opening or closing anywhere starts a fresh second. Returns how to stop.
 */
export function watchOnScreen(card, seen, { cover = () => 0, win = globalThis.window, doc = globalThis.document } = {}) {
  let timer, inView = false, margin = null, watch = null;
  const arm = () => {
    clearTimeout(timer);
    if (inView && doc.visibilityState === "visible" && !card.closest("[inert]")) timer = setTimeout(seen, SEEN_MS);
  };
  const observe = () => {   // the bars' height, again when the window changes (rotation, text size)
    const bars = cover();
    if (bars === margin) return;
    margin = bars;
    watch?.disconnect();
    watch = new win.IntersectionObserver(entries => {
      const was = inView;
      inView = entries.at(-1).intersectionRatio >= SHOWN;   // a batch is oldest first: the last is where it is now
      if (inView !== was) arm();                              // a new observer's first report, the same: the second goes on
    }, { threshold: [0, SHOWN], rootMargin: `0px 0px -${bars}px 0px` });
    watch.observe(card);
  };
  const pages = new win.MutationObserver(arm);   // a page opens over it, or closes (React sets inert)
  observe();
  pages.observe(doc.body, { attributes: true, attributeFilter: ["inert"], subtree: true });
  win.addEventListener("resize", observe);
  doc.addEventListener("visibilitychange", arm);
  return () => {
    clearTimeout(timer); watch.disconnect(); pages.disconnect();
    win.removeEventListener("resize", observe); doc.removeEventListener("visibilitychange", arm);
  };
}
