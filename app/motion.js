// The motion tokens for code that animates from JavaScript (Web Animations, GSAP, the replay's frames). They mirror the
// CSS tokens on :root in app/styles.css (DESIGN.md › Motion); keep the two in step.

export const EASE = {
  out: "cubic-bezier(0.23, 1, 0.32, 1)",      // arrivals and presses: fast start, soft landing
  inOut: "cubic-bezier(0.77, 0, 0.175, 1)",   // something moving across the screen
  thread: "cubic-bezier(0.35, 0.08, 0.24, 1)", // a line drawing itself: the logo, a walk's route
  drawer: "cubic-bezier(0.32, 0.72, 0, 1)",   // sheets
};
export const DUR = { instant: 150, exit: 150, quick: 160, base: 200, moderate: 280, large: 340, stagger: 50 };

/** Whether to hold movement back: the phone's own setting, or "Less motion" in Settings (lib/motion-choice.mjs). */
export const reducedMotion = () => globalThis.document?.documentElement.dataset.motion === "reduce"
  || Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/** Run a DOM update as a view transition where the browser has them and motion is on; otherwise just run it. */
export function viewTransition(update) {
  if (typeof document === "undefined" || !document.startViewTransition || reducedMotion()) { update(); return null; }
  return document.startViewTransition(update);
}
