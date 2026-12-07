// The walking camera: where the map looks while you follow a leg. Pure functions, no Google or DOM; the camera loop
// lives in app/use-navigation-camera.js. Design: New features/Routable_Navigation_Camera_Design_and_Build_Report.docx.
//
// Three directions are kept apart: the phone's compass (where the screen points, app/compass-dial.jsx), the walker's
// course (where they're actually going, from GPS) and the route's own bearing. Only the course turns the camera.
// A missing heading is null, never 0.

import { bearing, norm, shortestDelta } from "./heading.mjs";
import { distanceM } from "./suggest.mjs";

// First guesses for a device field test, not tuned constants.
export const ROUGH_ENTER_M = 35; // a fix vaguer than this makes the position "approximate"…
export const ROUGH_EXIT_M = 25;  // …until one is better than this (hysteresis, so it can't flicker)
export const STALE_MS = 10_000;  // older than this, a fix can't steer
export const MIN_SPEED_MPS = 0.8; // slower than a stroll, the GPS course is noise
export const MIN_MOVE_M = 8;     // fixes closer than this (or than their accuracy) don't make a direction
export const MARKER_Y = 0.64;    // the walker sits 64% of the way down the clear map, the route ahead above
// Long straight, normal, near a turn. Never past 17: closer, the map fills with house numbers you can't read walking
// (the same cap as fitPoints in app/google-boston-map.jsx). A raster map rounds these to whole levels.
export const FOLLOW_ZOOMS = [16, 16.5, 17];
const ZOOM_CLOSE_M = 80, ZOOM_FAR_M = 300, ZOOM_SLACK_M = 30;

/** "good" or "rough", with hysteresis: rough above 35 m, good again only below 25 m. Unknown accuracy is rough. */
export function nextQuality(previous, accuracy) {
  if (!Number.isFinite(accuracy)) return "rough";
  if (previous === "rough") return accuracy < ROUGH_EXIT_M ? "good" : "rough";
  return accuracy > ROUGH_ENTER_M ? "rough" : "good";
}

/**
 * The walker's measured course in degrees, or null when it can't be trusted. `fixes` is oldest first:
 * { point: [lat, lng], accuracy, at (ms), course?, speed? }.
 * 1. The browser's own course, when the walker is moving fast enough for it to mean something.
 * 2. Otherwise the last 3 to 5 fresh, good fixes, when they moved further than their noise and agree on a direction.
 */
export function walkerCourse(fixes, now) {
  const fresh = (fixes ?? []).filter(fix => fix && Number.isFinite(fix.at) && now - fix.at <= STALE_MS);
  const last = fresh.at(-1);
  if (!last) return null;
  if (Number.isFinite(last.course) && Number.isFinite(last.speed) && last.speed >= MIN_SPEED_MPS
    && (last.accuracy ?? Infinity) <= ROUGH_ENTER_M) return norm(last.course);
  const good = fresh.filter(fix => Number.isFinite(fix.accuracy) && fix.accuracy <= ROUGH_ENTER_M).slice(-5);
  if (good.length < 3) return null;
  const a = good[0], c = good.at(-1);
  const moved = distanceM(a.point[0], a.point[1], c.point[0], c.point[1]);
  if (moved < Math.max(MIN_MOVE_M, a.accuracy, c.accuracy)) return null;
  const overall = bearing(a.point, c.point);
  // each step must roughly agree with the whole (a GPS jump sideways is not a turn)
  for (const [from, to] of good.slice(1).map((fix, i) => [good[i], fix])) {
    if (distanceM(from.point[0], from.point[1], to.point[0], to.point[1]) < 2) continue;
    if (Math.abs(shortestDelta(overall, bearing(from.point, to.point))) > 45) return null;
  }
  return overall;
}

/** Map heading for the chosen orientation: north up is 0; heading up uses the course, else holds the last one. */
export function cameraHeading(orientation, course, held) {
  if (orientation !== "heading") return 0;
  return course ?? held ?? 0;
}

/** Follow zoom, by how far the next turn is. Holds the current level within ZOOM_SLACK_M of a band edge. */
export function followZoom(metersToTurn, current = FOLLOW_ZOOMS[1]) {
  if (!Number.isFinite(metersToTurn)) return current;
  const pick = m => m < ZOOM_CLOSE_M ? FOLLOW_ZOOMS[2] : m > ZOOM_FAR_M ? FOLLOW_ZOOMS[0] : FOLLOW_ZOOMS[1];
  const wanted = pick(metersToTurn);
  if (wanted === current) return current;
  // only move when the distance is clearly inside the new band
  const lo = pick(metersToTurn - ZOOM_SLACK_M), hi = pick(metersToTurn + ZOOM_SLACK_M);
  return lo === wanted && hi === wanted ? wanted : current;
}

/** Meters per screen pixel at this latitude and (fractional) zoom, on Google's 256 px tiles. */
export const metersPerPixel = (lat, zoom) => 156543.03392 * Math.cos(lat * Math.PI / 180) / 2 ** zoom;

/** The point `meters` from `point` along `heading` (degrees from true north). */
export function destination([lat, lng], heading, meters) {
  const R = 6371008.8, δ = meters / R, θ = heading * Math.PI / 180;
  const φ1 = lat * Math.PI / 180, λ1 = lng * Math.PI / 180;
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return [φ2 * 180 / Math.PI, ((λ2 * 180 / Math.PI) + 540) % 360 - 180];
}

/**
 * The camera center that puts the walker centered across, and MARKER_Y down, the clear map (what the banner and the
 * sheet leave), so the route ahead gets the room. Flat (tilt 0) only: a tilted camera needs projection, not this.
 * view, in CSS px: { width, height } of the map and what covers its { top, bottom, left, right }.
 */
export function lookAheadCenter(point, heading, zoom, { width = 0, height, top = 0, bottom = 0, left = 0, right = 0 }) {
  const mpp = metersPerPixel(point[0], zoom);
  const markerY = top + Math.max(0, height - top - bottom) * MARKER_Y;
  const markerX = left + Math.max(0, width - left - right) / 2;
  // where the walker sits relative to the middle of the map: down (along the heading) and right (90° clockwise of it)
  const down = markerY - height / 2, across = markerX - width / 2;
  const ahead = destination(point, heading, down * mpp); // the middle is `down` px ahead of the walker…
  return across ? destination(ahead, heading + 90, -across * mpp) : ahead; // …and `across` px to their left
}

/**
 * One step of time-based easing toward the target, the short way round for heading. tau is the time constant in ms:
 * about 63% of the way in tau, regardless of frame rate. Reduced motion jumps.
 */
export function easeCamera(shown, target, dt, { tau = 280, reduce = false } = {}) {
  if (!shown || reduce) return { ...target };
  const k = 1 - Math.exp(-Math.max(0, dt) / tau);
  return {
    center: [shown.center[0] + (target.center[0] - shown.center[0]) * k, shown.center[1] + (target.center[1] - shown.center[1]) * k],
    heading: norm(shown.heading + shortestDelta(shown.heading, target.heading) * k),
    zoom: shown.zoom + (target.zoom - shown.zoom) * k,
  };
}

/** Close enough that writing to the map again would change nothing you could see. */
export function settled(shown, target) {
  return Math.abs(shortestDelta(shown.heading, target.heading)) < 0.3 && Math.abs(shown.zoom - target.zoom) < 0.005
    && distanceM(shown.center[0], shown.center[1], target.center[0], target.center[1]) < 0.15;
}

/** How the walker glyph turns on screen: its course relative to the camera, or null (show a dot, not an arrow). */
export const markerAngle = (course, heading) => course == null ? null : norm(shortestDelta(heading, course));
