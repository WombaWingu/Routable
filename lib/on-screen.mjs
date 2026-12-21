// Whether a surface was on screen (analytics spec §7.1, "On screen"; review M2): the rule behind walks_browsed,
// suggestions_shown and Next up's prompt_shown. app/usage.jsx's useOnScreen runs it on the surface's element.
export const SEEN_MS = 1000;   // in view this long, in a tab that's in front, without a break: seen

/**
 * seen() once `el` has been at least partly in view, clear of the bars at the bottom (cover(), in px), in a tab that's in
 * front and not inside an inert page (Profile, the Feed), for SEEN_MS. Returns how to stop.
 */
export function watchOnScreen(el, seen, { cover = () => 0, win = globalThis.window, doc = globalThis.document } = {}) {
  let timer, inView = false;
  const check = () => { if (el.closest("[inert]")) timer = setTimeout(check, SEEN_MS); else seen(); };
  const arm = () => { clearTimeout(timer); if (inView && doc.visibilityState === "visible") timer = setTimeout(check, SEEN_MS); };
  // shortcut: any part on screen counts, so a row's top edge above the tabs is "shown"; ask for half of it in view if
  // the shown counts read high against the opens
  const watch = new win.IntersectionObserver(([entry]) => { inView = entry.isIntersecting; arm(); }, { rootMargin: `0px 0px -${cover()}px 0px` });
  watch.observe(el);
  doc.addEventListener("visibilitychange", arm);
  return () => { clearTimeout(timer); watch.disconnect(); doc.removeEventListener("visibilitychange", arm); };
}
