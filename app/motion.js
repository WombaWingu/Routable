// The motion tokens for code that animates from JavaScript (Web Animations, GSAP, the replay's frames). They mirror the
// CSS tokens on :root in app/styles.css (DESIGN.md › Motion); keep the two in step.

export const EASE = {
  out: "cubic-bezier(0.23, 1, 0.32, 1)",      // arrivals and presses: fast start, soft landing
  inOut: "cubic-bezier(0.77, 0, 0.175, 1)",   // something moving across the screen
  thread: "cubic-bezier(0.35, 0.08, 0.24, 1)", // a line drawing itself: the logo, a walk's route
  drawer: "cubic-bezier(0.32, 0.72, 0, 1)",   // sheets
};
export const DUR = { instant: 150, exit: 150, quick: 160, base: 200, moderate: 280, large: 340, moment: 900, stagger: 50 };

/** Whether to hold movement back: the phone's own setting, or "Less motion" in Settings (lib/motion-choice.mjs). */
export const reducedMotion = () => globalThis.document?.documentElement.dataset.motion === "reduce"
  || Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/** Run a DOM update as a view transition where the browser has them and motion is on; otherwise just run it. */
export function viewTransition(update) {
  if (typeof document === "undefined" || !document.startViewTransition || reducedMotion()) { update(); return null; }
  return document.startViewTransition(update);
}

/** Where something will rest, asked while it may still be on its way there. Undefined when there's nothing to ask. */
export const restsAt = el => el ? el.getBoundingClientRect().top - new DOMMatrix(getComputedStyle(el).transform).m42 : undefined;

/** Plays a thing's way out (its .is-leaving styles), then does the rest. Asked again on the way, it does nothing. */
export function leave(el, then) {
  if (!el || el.classList.contains("is-leaving")) return false;
  el.classList.add("is-leaving");
  Promise.allSettled(el.getAnimations().map(animation => animation.finished)).then(then);
  return true;
}
