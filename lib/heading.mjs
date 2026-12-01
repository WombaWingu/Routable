// Compass mode for the walking banner: which way the needle points, how the phone's heading is read and smoothed,
// and when to buzz. Pure functions; the sensors live in app/compass-dial.jsx. Design: docs/designs/compass-haptics.md.

import { distanceM } from "./suggest.mjs";
import { maneuverIcon } from "./legs.mjs";

// shortcut: fixed for Boston (about 14° W in 2026); compute per walk if walks ever leave New England.
export const DECLINATION = -14;
export const HEADS_UP_M = 60;
export const READY_M = 30;
export const ROUGH_FIX_M = 35;   // a fix this vague dims the needle and can't trigger "wrong way"
export const TURN_SETTLE_MS = 15_000;

export const BUZZ = Object.freeze({
  "heads-up": [40],
  ready: [40, 80, 40],
  left: [60, 60, 60],
  right: [200],
  ahead: [40],
  arrive: [80, 60, 80, 60, 200],
  wrong: [30, 40, 30, 40, 30],
});

// iPhone can only play identical light taps, so cues are told apart by count (and by when they come: heads-up and
// get-ready come before the turn, left/right at it).
export const TAPS = Object.freeze({ "heads-up": 1, ready: 2, left: 2, right: 3, ahead: 1, arrive: 4, wrong: 5 });

const rad = d => d * Math.PI / 180;
const deg = r => r * 180 / Math.PI;
const meters = (a, b) => distanceM(a[0], a[1], b[0], b[1]);
export const norm = d => ((d % 360) + 360) % 360;

/** Initial compass bearing from a to b ([lat, lng]), degrees clockwise from true north. */
export function bearing([lat1, lng1], [lat2, lng2]) {
  const φ1 = rad(lat1), φ2 = rad(lat2), Δ = rad(lng2 - lng1);
  return norm(deg(Math.atan2(Math.sin(Δ) * Math.cos(φ2), Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δ))));
}

/** The signed turn (−180…180) from one angle to another, the short way round. */
export const shortestDelta = (from, to) => (((to - from) % 360) + 540) % 360 - 180;

/** Low-pass the heading as a unit vector, so 359° and 1° average to 0°, never 180°. */
export function smoothHeading(state, heading, k = 0.2) {
  const x = Math.cos(rad(heading)), y = Math.sin(rad(heading));
  const next = state ? { x: state.x + (x - state.x) * k, y: state.y + (y - state.y) * k } : { x, y };
  return { ...next, heading: norm(deg(Math.atan2(next.y, next.x))) };
}

/**
 * True heading of the top of the screen from a deviceorientation event, or null if the event can't give one.
 * Only absolute readings count: Android's plain deviceorientation is relative to where the phone started.
 */
export function deviceHeading(event, screenAngle = 0) {
  let magnetic;
  if (typeof event?.webkitCompassHeading === "number" && event.webkitCompassHeading >= 0) magnetic = event.webkitCompassHeading;
  else if (event?.absolute === true && typeof event.alpha === "number") magnetic = 360 - event.alpha;
  else return null;
  return norm(magnetic + DECLINATION + (Number(screenAngle) || 0));
}

/** Which way a step heads: from its start to the first path point at least 15 m along (path points can be 2 m apart). */
export function stepDirection(step) {
  const path = step?.path ?? [];
  if (!path.length) return null;
  const far = path.find(point => meters(path[0], point) >= 15) ?? step.end ?? path.at(-1);
  return meters(path[0], far) > 0 ? bearing(path[0], far) : null;
}

/**
 * Where the needle points while walking a leg: at the end of the current step (the stop, for the last one). Close to
 * the turn, where downtown GPS can't be trusted, it points along the next step instead, so it swings early.
 */
export function compassTarget(steps, index, location, accuracy, destination) {
  const step = steps?.[index];
  if (!location || !step) return null;
  const end = step.end ?? destination;
  if (!end) return null;
  const rough = accuracy != null && accuracy > ROUGH_FIX_M;
  const next = steps[index + 1];
  if (next && next.kind !== "arrive" && meters(location, end) < Math.max(READY_M, 2 * (accuracy ?? 0))) {
    const along = stepDirection(next);
    if (along != null) return { bearing: along, rough, turning: true };
  }
  return { bearing: bearing(location, end), rough, turning: false };
}

/**
 * The heads-up or get-ready cue due at this distance, once per step (it records what fired in `fired`). Short steps
 * skip what would come too late to help.
 */
export function takeCue(metersLeft, stepMeters, fired) {
  if (metersLeft == null) return null;
  if (metersLeft < READY_M && stepMeters >= READY_M && !fired.has("ready")) {
    fired.add("ready").add("heads-up");
    return "ready";
  }
  if (metersLeft < HEADS_UP_M && stepMeters >= HEADS_UP_M && !fired.has("heads-up")) {
    fired.add("heads-up");
    return "heads-up";
  }
  return null;
}

/** The cue for reaching the start of a step: which way it turns, or arriving at the stop. */
export function turnCue(step) {
  const icon = maneuverIcon(step);
  if (icon === "arrive") return "arrive";
  if (/Left$/.test(icon)) return "left";
  if (/Right$/.test(icon)) return "right";
  return "ahead";
}

/** Walking the wrong way: the turn got 25 m further away over the last 3 trustworthy fixes, well after the last turn. */
export function wrongWay(history, sinceTurnMs) {
  if (sinceTurnMs < TURN_SETTLE_MS) return false;
  const good = history.filter(fix => fix.metersLeft != null && (fix.accuracy ?? 0) <= ROUGH_FIX_M).slice(-3);
  return good.length === 3 && good[1].metersLeft > good[0].metersLeft && good[2].metersLeft > good[1].metersLeft
    && good[2].metersLeft - good[0].metersLeft > 25;
}
