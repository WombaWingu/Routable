// The motion tokens for code that animates from JavaScript (Web Animations, GSAP, the replay's frames). They mirror the
// CSS tokens on :root in app/styles.css (DESIGN.md › Motion); keep the two in step.

export const EASE = {
  out: "cubic-bezier(0.23, 1, 0.32, 1)",      // arrivals and presses: fast start, soft landing
  inOut: "cubic-bezier(0.77, 0, 0.175, 1)",   // something moving across the screen
  thread: "cubic-bezier(0.35, 0.08, 0.24, 1)", // a line drawing itself: the logo, a walk's route
  drawer: "cubic-bezier(0.32, 0.72, 0, 1)",   // sheets
};
export const DUR = { answer: 100, instant: 150, exit: 150, quick: 160, base: 200, moderate: 280, large: 340, map: 420, moment: 900, stagger: 50 };

/** Whether to hold movement back: the phone's own setting, or "Less motion" in Settings (lib/motion-choice.mjs). */
export const reducedMotion = () => globalThis.document?.documentElement.dataset.motion === "reduce"
  || Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/** Run a DOM update as a view transition where the browser has them and motion is on; otherwise just run it. */
export function viewTransition(update) {
  if (typeof document === "undefined" || !document.startViewTransition || reducedMotion()) { update(); return null; }
  return document.startViewTransition(update);
}

/** How far down a transform has taken something from its place, at this moment. */
export const shifted = el => new DOMMatrix(getComputedStyle(el).transform).m42;
/** Where something will rest, asked while it may still be on its way there. Undefined when there's nothing to ask. */
export const restsAt = el => el ? el.getBoundingClientRect().top - shifted(el) : undefined;

let slid = -Infinity;
/** Safari slides the page itself when you swipe back, and says so in the event. For a moment, what we would move is then simply there. */
export const heedSwipe = event => { if (event.hasUAVisualTransition) slid = performance.now(); };
export const swiped = () => performance.now() - slid < 300;

const going = new WeakMap(); // element → its way out: the script's copies that show it
/** Plays a thing's way out (its .is-leaving styles), then does the rest. Asked again on the way, it does nothing. */
export function leave(el, then) {
  if (!el || going.has(el)) return false;
  if (swiped()) { then(); return true; }
  const way = [], done = () => { if (going.get(el) === way) then(); };
  going.set(el, way);
  el.classList.add("is-leaving");
  // Safari ends every transition that runs when its address bar opens or folds; a script's copy of each goes on.
  for (const run of el.getAnimations()) {
    if (!(run instanceof CSSTransition)) continue;
    const copy = el.animate(run.effect.getKeyframes(), run.effect.getTiming());
    if (run.currentTime) copy.currentTime = run.currentTime;
    way.push(copy);
  }
  Promise.allSettled(el.getAnimations().map(animation => animation.finished)).then(done);
  return true;
}
/** Wanted again after all: it turns round where it is. */
export function stay(el) {
  for (const copy of going.get(el) ?? []) copy.cancel();
  going.delete(el);
  el.classList.remove("is-leaving");
}

const moving = new WeakMap(); // element → { property: its running animation }
const TRAVELS = ["transform", "scale", "clipPath", "strokeDashoffset"];

/** Takes `el` to the styles in `to`, starting from what is on screen now, so the next call can take over at any moment.
 *  `from` counts only when it was at rest. With Less motion, what would travel is simply there (`fade`: it fades in),
 *  and colour and opacity still change. Resolves when it has arrived or something else took over. */
export function move(el, to, { from = {}, at = 0, ms = DUR.base, ease = EASE.out, fade = false } = {}) {
  const seen = getComputedStyle(el), mine = moving.get(el) ?? {}, less = reducedMotion(), runs = [];
  moving.set(el, mine);
  for (const [key, end] of Object.entries(to)) {
    const start = mine[key]?.playState === "running" ? seen[key] : from[key] ?? seen[key]; // read before it's cancelled
    mine[key]?.cancel();
    el.style[key] = end;
    if (less && TRAVELS.includes(key)) continue;
    const timing = less ? { duration: Math.min(ms, DUR.quick), easing: "ease" } : { duration: ms, delay: at, easing: ease };
    runs.push(mine[key] = el.animate({ [key]: [start, end] }, { ...timing, fill: "backwards" }));
  }
  if (less && fade) runs.push(el.animate({ opacity: [0, seen.opacity] }, { duration: DUR.quick, easing: "ease" }));
  return Promise.allSettled(runs.map(run => run.finished)); // asked for at once: cancelled first, it would never settle
}

/** Leaves a picture of `el` where it is, as it looks now, fading, so the real one can be taken away at once. Call it
 *  just before that. Its parent must be positioned. Returns the picture, which takes itself away. */
export function ghost(el, ms = DUR.answer) {
  const copy = el.cloneNode(true), { opacity, transform, translate, width, height } = getComputedStyle(el);
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  for (const named of [copy, ...copy.querySelectorAll("[id]")]) named.removeAttribute("id");
  Object.assign(copy.style, { position: "absolute", left: `${el.offsetLeft}px`, top: `${el.offsetTop}px`,
    width: `calc(${width} + .02px)`, height, // a browser cuts lengths to 1/64 px: any narrower, and its last word breaks into another line
    margin: "0", pointerEvents: "none", transition: "none", opacity, transform, translate });
  el.parentNode.append(copy);
  for (const run of copy.getAnimations({ subtree: true })) run.cancel(); // the entrances its styles give it were played long ago
  move(copy, { opacity: 0 }, { ms, ease: "ease" }).then(() => copy.remove());
  return copy;
}

/** A pin's old picture fades over its new one (lib/map-style.mjs › stopMarker). They're not the same size: each has the middle of its circle, its `anchor`, on the spot. */
export function crossPicture(img, { url, width, height, anchor: [x, y] }, now) {
  if (reducedMotion()) return;
  const copy = ghost(img, DUR.quick);
  Object.assign(copy, { src: url, width, height });
  Object.assign(copy.style, { left: `${now.anchor[0] - x}px`, top: `${now.anchor[1] - y}px`, width: `${width}px`, height: `${height}px`, transformOrigin: `${x}px ${y}px` });
}

/** Runs `change`, then lets each of `els` that's still there travel from where it stood to where it stands now. Interrupting is fine. */
export function slide(els, change, { at = 0, ms = DUR.base, ease = EASE.out } = {}) {
  const tops = () => els.map(el => el.getBoundingClientRect().top), was = tops();
  change();
  for (const el of els) moving.get(el)?.transform?.cancel();
  const now = tops();
  els.forEach((el, i) => { if (el.isConnected && Math.abs(was[i] - now[i]) > 1) move(el, { transform: "none" }, { from: { transform: `translateY(${was[i] - now[i]}px)` }, at, ms, ease }); });
}

// The thread curve, EASE.thread, for what CSS can't draw: a line on Google's map.
const along = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
const find = (a, b, value) => { let low = 0, high = 1; for (let i = 0; i < 24; i++) { const t = (low + high) / 2; if (along(a, b, t) < value) low = t; else high = t; } return high; };
const curve = (x1, y1, x2, y2) => time => along(y1, y2, find(x1, x2, time));
/** How much of the line is there after `time` of its run. Both 0 to 1. */
export const drawn = curve(.35, .08, .24, 1);
/** The same for what goes somewhere (--ease-drawer), where only a script can move it: our own map. */
export const drawer = curve(.32, .72, 0, 1);
/** When the line reaches `share` of its length, to light a stop as it gets there. Both 0 to 1. */
export const reaches = share => along(.35, .24, find(.08, 1, share));

/** Where a sheet goes when the finger leaves it at `y` with speed `v` (px per ms, over the last 80 ms), and how it gets there: `at` says
 *  how much of the way is done after `t` of the time, both 0 to 1. `up` and `low` are its two resting heights.
 *  It sets off at the finger's own speed and stops without passing its mark. */
export function release(y, v, up, low) {
  const to = y + v * 300 < (up + low) / 2 ? up : low, far = to - y;
  const ms = Math.min(DUR.map, Math.max(DUR.base, Math.abs(far) * 1.5));
  const start = far ? Math.max(-3, Math.min(14, v * ms / far)) : 0, w = 8; // speed in lengths per run
  return { to, ms, at: t => t < 1 ? 1 - Math.exp(-w * t) * (1 + (w - start) * t) : 1 };
}
