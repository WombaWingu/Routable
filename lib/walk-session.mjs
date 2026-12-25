// The walk in progress, kept on this phone so a reload or a killed tab can offer Resume instead of starting over.
// Same shape as the in-memory "ended" snapshot in app/page.jsx: { walkId, step, arrived, skipped, run, at, origin?, walk? }.
// walk: the walk itself, so it comes back before the premade walks load; not for one of your own, which is here anyway.
import { RULES } from "./analytics-allowlist.mjs";
import { isOurs } from "./our-ids.mjs";

export const RESUME_MS = 12 * 60 * 60 * 1000; // an older walk is yesterday's: not one to pick back up, but the stops reached are kept
// where the walk was opened from, for walk_started.origin in usage data (N10): the values the database accepts (review W-3)
const ORIGINS = new Set(RULES.walk_started.origin);

export const walkSessionKey = account => `routable.walkSession.v1.${account || "guest"}`;

/** The walk to offer back, or null. expired: instead, the one nobody came back to in time, to be kept as it ended. */
export function loadWalkSession(key, storage = globalThis.localStorage, now = Date.now(), { expired = false } = {}) {
  try {
    const saved = JSON.parse(storage?.getItem(key) ?? "null");
    const valid = saved && typeof saved.walkId === "string" && Number.isInteger(saved.step) && saved.step >= 0
      && Array.isArray(saved.skipped) && Number.isFinite(saved.at) && (now - saved.at >= RESUME_MS) === expired
      && (saved.walk === undefined || keptWalkFits(saved.walk, saved.walkId));
    const { origin, ...rest } = valid ? saved : {};
    return valid ? { ...rest, ...(ORIGINS.has(origin) && { origin }), arrived: Boolean(saved.arrived), run: saved.run ?? null } : null;
  } catch {
    return null;
  }
}

export function saveWalkSession(key, snapshot, storage = globalThis.localStorage) {
  try {
    if (snapshot) storage?.setItem(key, JSON.stringify(snapshot));
    else storage?.removeItem(key);
  } catch {} // private mode or full storage: the walk still works, it just can't come back after a reload
}

const point = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
const keptWalkFits = (walk, walkId) => walk?.id === walkId && typeof walk.title === "string" && Array.isArray(walk.stops)
  && walk.stops.length > 0 && walk.stops.every(stop => typeof stop?.name === "string" && point(stop.point));

// The walk as kept in the session: what its page, Resume and its finish need (N2, N3), without Google's steps or
// Google's opening hours, or who sent it. Its line is kept as the finish records it; one past MAX_PATH points is drawn stop to stop.
const MAX_PATH = 2000; // about 50 KB: a walk's route line is a few hundred points
export function sessionWalk(walk) {
  const { id, title, area, category, symbol, description, stops, meters, minutes, durationMin = null, shareId = null, path, straightEstimate, arriveMin, fromList, event, leaveAt, thereAt } = walk;
  return { id, title, area, category, symbol, description, durationMin, shareId, straightEstimate: Boolean(straightEstimate),
    ...(fromList && { fromList }), ...(event && { event, leaveAt, thereAt }), // that nobody has walked it, and what it's in time for
    ...(Array.isArray(arriveMin) && { arriveMin }), ...(Number.isFinite(meters) && { meters }), ...(Number.isFinite(minutes) && { minutes }),
    ...(Array.isArray(path) && path.length <= MAX_PATH && { path }),
    stops: stops.map(({ id: stopId, placeId = null, name, point: at, address = "", note = "", primaryType, hours }) => ({ id: stopId, placeId, name, point: at, address, note,
      ...(isOurs(placeId) && { ...(primaryType && { primaryType }), ...(hours && { hours }) }) })) }; // from our own list, so ours to keep: what the page says of its hours stays the same
}
// timed as it was before the reload; a line drawn stop to stop (none kept), or a session kept without the flag, is an estimate
export function restoredWalk(walk) {
  const kept = Array.isArray(walk.path) && walk.path.length > 1 && walk.path.every(point);
  return { ...walk, straightEstimate: !kept || (walk.straightEstimate ?? true), path: kept ? walk.path : walk.stops.map(stop => stop.point) };
}
