// The walk in progress, kept on this phone so a reload or a killed tab can offer Resume instead of starting over.
// Same shape as the in-memory "ended" snapshot in app/page.jsx: { walkId, step, arrived, skipped, run, at }.

const MAX_AGE_MS = 12 * 60 * 60 * 1000; // an older walk is yesterday's, not one to pick back up

export const walkSessionKey = account => `routable.walkSession.v1.${account || "guest"}`;

export function loadWalkSession(key, storage = globalThis.localStorage, now = Date.now()) {
  try {
    const saved = JSON.parse(storage?.getItem(key) ?? "null");
    const valid = saved && typeof saved.walkId === "string" && Number.isInteger(saved.step) && saved.step >= 0
      && Array.isArray(saved.skipped) && Number.isFinite(saved.at) && now - saved.at < MAX_AGE_MS;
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
