// Where you are against the leg you're following: which step you're on, and whether you've left the route (R6). Pure: the
// page keeps the track and hands it each fix. What it does about it is the walker's choice (app/nav-banner.jsx), and new
// directions are asked for only by a tap: they're billed, and most detours in a city are on purpose.
//
// First guesses from published city GPS error (7 to 13 m on average: docs/research/2026-12-19-mobbin-later-journeys.md §8),
// not tuned on real walks yet: replay recorded ones before trusting the numbers (docs/reviews, device checklist).
import { ARRIVE_M } from "./legs.mjs";
import { ROUGH_FIX_M } from "./heading.mjs";
import { distanceM } from "./suggest.mjs";

export const OFF_M = 50;        // this far from the line, for OFF_FIXES good fixes in a row, is off the route…
export const OFF_FIXES = 3;
export const BACK_M = 30;       // …and within this for BACK_FIXES is back on it
export const BACK_FIXES = 2;
const FAR_M = 120;              // before you've been on the line at all: a place's door can be a block from where its route starts
const NEAR_END_M = 80;          // this close to the stop you're arriving, whatever the line does
const AHEAD_M = 20;             // on a later step's line within this, while clearly off this one's, is having cut across to it
const STEP_FIX_M = 65;          // a phone's Wi-Fi fix still moves the steps on; anything vaguer doesn't
const VAGUE_M = 100, VAGUE_FIXES = 3; // this vague, this often, is no location to follow (an iPhone with Precise Location off)

const meters = (a, b) => distanceM(a[0], a[1], b[0], b[1]);

/** Meters from a point to the nearest stretch of a path; Infinity when there is none. */
export function awayFrom([lat, lng], path) {
  if (!path?.length) return Infinity;
  // flat around the point: exact to centimeters at walking distances
  const kx = 111_320 * Math.cos(lat * Math.PI / 180), ky = 110_574;
  const xy = path.map(([a, b]) => [(b - lng) * kx, (a - lat) * ky]);
  let best = Math.hypot(...xy[0]);
  for (let i = 1; i < xy.length; i++) {
    const [ax, ay] = xy[i - 1], [bx, by] = xy[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, dx || dy ? -(ax * dx + ay * dy) / (dx * dx + dy * dy) : 0));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

/** off: left the route. quiet: you said you meant to. vague: the fixes are too rough to follow you by. */
export const startTrack = () => ({ index: 0, off: false, quiet: false, vague: false, away: null, joined: false, rough: 0, out: 0, back: 0, ahead: null, at: 0 });

/** The track after one more fix { point, accuracy, at }. index is the step the banner shows (‹ › can move it by hand). */
export function followRoute(track, { steps, index, fix }) {
  if (!fix?.point || !steps?.length || (fix.at ?? 0) <= track.at) return track;
  const accuracy = Number.isFinite(fix.accuracy) ? fix.accuracy : Infinity; // unknown is vague
  const next = { ...track, index, at: fix.at, ahead: null, rough: accuracy > VAGUE_M ? track.rough + 1 : 0 };
  next.vague = next.rough >= VAGUE_FIXES;
  // past the end of this step (and of any after it)
  while (accuracy <= STEP_FIX_M && next.index < steps.length - 1 && steps[next.index].end && meters(fix.point, steps[next.index].end) <= ARRIVE_M) next.index++;
  if (accuracy > ROUGH_FIX_M) return next; // too vague to say whether you're on the route: whatever it said last stands
  const own = steps[next.index].path?.length ? awayFrom(fix.point, steps[next.index].path) : Infinity;
  const later = steps.findIndex((step, i) => i > next.index && awayFrom(fix.point, step.path) <= AHEAD_M);
  if (later > 0 && Number.isFinite(own) && own > OFF_M) {
    if (track.ahead === later) next.index = later; // twice running, so one stray fix can't skip a turn
    else next.ahead = later;
  }

  next.away = Math.min(...steps.map(step => awayFrom(fix.point, step.path)));
  if (!Number.isFinite(next.away)) return next; // no line to be off
  const end = steps.findLast(step => step.end)?.end;
  const arriving = end && meters(fix.point, end) <= NEAR_END_M;
  const on = next.away <= BACK_M;
  next.joined ||= on;
  // the fix's own doubt counts for the walker: 60 m away give or take 30 may well be on the route
  next.out = !arriving && next.away - accuracy / 2 > (next.joined ? OFF_M : FAR_M) ? track.out + 1 : 0;
  next.back = on || arriving ? track.back + 1 : 0;
  if (next.out >= OFF_FIXES) next.off = true;
  if (next.back >= BACK_FIXES) next.off = next.quiet = false;
  return next;
}
