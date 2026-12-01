// A photo at every stop: taken on the arrival card, kept on this device, shown on the finish card and in
// Profile's Your Boston album. Never uploaded. Shape: { [walkId]: { title, stops: { [stopKey]: { name, photo, at } } } }.

const KEY = "routable.stopPhotos.v1";

export const stopKey = stop => stop.placeId ?? stop.name;

/** The album with one stop's photo added or replaced (pure, so it can be tested without storage). */
export function withStopPhoto(album, walk, stop, photo, at = new Date().toISOString()) {
  const entry = album[walk.id] ?? { title: walk.title, stops: {} };
  return { ...album, [walk.id]: { title: walk.title ?? entry.title, stops: { ...entry.stops, [stopKey(stop)]: { name: stop.name, photo, at } } } };
}

/** This walk's photos, keyed by stop. */
export const photosFor = (album, walkId) => album[walkId]?.stops ?? {};

/** Every walk with photos, newest first: [{ id, title, photos: [{ name, photo, at }] }]. */
export function albumWalks(album) {
  return Object.entries(album)
    .map(([id, entry]) => ({ id, title: entry.title, photos: Object.values(entry.stops ?? {}).sort((a, b) => a.at.localeCompare(b.at)) }))
    .filter(walk => walk.photos.length)
    .sort((a, b) => b.photos.at(-1).at.localeCompare(a.photos.at(-1).at));
}

export function loadStopPhotos(storage = globalThis.localStorage) {
  try {
    const album = JSON.parse(storage?.getItem(KEY) ?? "{}");
    return album && typeof album === "object" && !Array.isArray(album) ? album : {};
  } catch {
    return {};
  }
}

/** Saves and returns the new album. Throws QuotaExceededError when the browser's storage is full. */
export function saveStopPhotos(album, storage = globalThis.localStorage) {
  // shortcut: localStorage holds ~5 MB (about 100 photos at 480 px); move to IndexedDB if people keep more.
  storage.setItem(KEY, JSON.stringify(album));
  return album;
}
