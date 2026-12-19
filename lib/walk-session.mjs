// The walk in progress, kept on this phone so a reload or a killed tab can offer Resume instead of starting over.
// Same shape as the in-memory "ended" snapshot in app/page.jsx: { walkId, step, arrived, skipped, run, at, walk? }.
// walk: only for a walk that isn't in the catalogue or your walks (a suggestion, a friend's link), so it can come back.

const MAX_AGE_MS = 12 * 60 * 60 * 1000; // an older walk is yesterday's, not one to pick back up

export const walkSessionKey = account => `routable.walkSession.v1.${account || "guest"}`;

export function loadWalkSession(key, storage = globalThis.localStorage, now = Date.now()) {
  try {
    const saved = JSON.parse(storage?.getItem(key) ?? "null");
    const valid = saved && typeof saved.walkId === "string" && Number.isInteger(saved.step) && saved.step >= 0
      && Array.isArray(saved.skipped) && Number.isFinite(saved.at) && now - saved.at < MAX_AGE_MS
      && (saved.walk === undefined || keptWalkFits(saved.walk, saved.walkId));
    return valid ? { ...saved, arrived: Boolean(saved.arrived), run: saved.run ?? null } : null;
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

// The walk as kept in the session: what its page and Resume need, without Google's route, steps or opening hours.
// shortcut: a restored walk is drawn stop to stop (as when the route can't be built); keep its path if that reads as broken.
export function sessionWalk(walk) {
  const { id, title, area, category, symbol, description, stops } = walk;
  return { id, title, area, category, symbol, description,
    stops: stops.map(({ id: stopId, placeId = null, name, point: at, address = "", note = "" }) => ({ id: stopId, placeId, name, point: at, address, note })) };
}
export const restoredWalk = walk => ({ ...walk, path: walk.stops.map(stop => stop.point), straightEstimate: true });
