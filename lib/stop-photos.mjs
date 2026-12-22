// Photos along the way: snapped from the walking strip on the stretch between two stops (not at the stops, where
// people photograph the food and the view anyway). Kept on this device; shown on the finish card and in Profile's
// Your Boston album. They go to the person's account only when they ask for it (lib/kept-photos.mjs). Shape: { [walkId]: { title, shots: [{ photo, at, point, from, to, run, prompt }] } }.
// run: which time you walked it (so "Walk it again" starts an empty roll); prompt: the dare the photo answered.

import { accountPhotos, ownKey, PHOTOS } from "./own-storage.mjs"; // each account's own album in this browser

/** The album with one more shot on this walk (pure, so it can be tested without storage). */
export function withShot(album, walk, shot) {
  const entry = album[walk.id] ?? { title: walk.title, shots: [] };
  return { ...album, [walk.id]: { title: walk.title ?? entry.title, shots: [...entry.shots, shot] } };
}

/** One shot: when, where (if location was on), the stretch it was taken on, the run and the dare. */
export const makeShot = (photo, { from, to, point = null, at = new Date().toISOString(), run = null, prompt = null, cameo = null }) =>
  ({ photo, at, point, from: from?.name ?? null, to: to?.name ?? null, run, prompt, ...(cameo ? { cameo } : {}) }); // cameo: its color

/** This walk's shots, oldest first; with a run, only the ones from that time you walked it. */
export const shotsFor = (album, walkId, run = null) =>
  (album[walkId]?.shots ?? []).filter(shot => !run || shot.run === run);

// The full-size photos of a run, kept in memory only, so "Share" can send the real photos to the group chat.
// The stored copies are small (localStorage); these are gone after a reload, and sharing falls back to the link.
const originals = new Map();
export function keepOriginal(run, file, at = null) {
  if (run && file) originals.set(run, [...(originals.get(run) ?? []), { file, at }]);
}
export const originalsFor = run => (originals.get(run) ?? []).map(({ file }) => file);
export const originalOf = (run, at) => originals.get(run)?.find(kept => kept.at === at)?.file ?? null;

/** Every walk with shots, most recent walk first: [{ id, title, shots }]. */
export function albumWalks(album) {
  return Object.entries(album)
    .map(([id, entry]) => ({ id, title: entry.title, shots: entry.shots ?? [] }))
    .filter(walk => walk.shots.length)
    .sort((a, b) => b.shots.at(-1).at.localeCompare(a.shots.at(-1).at));
}

/** Every photo there is to show: this browser's, and the account's that aren't here (marked inAccount, their photo a link). */
export function loadWalkPhotos(storage = globalThis.localStorage) {
  const album = photosInBrowser(storage), all = { ...album };
  for (const { walkId, title, shot } of accountPhotos().shots) all[walkId] = { title: all[walkId]?.title ?? title, shots: [...(all[walkId]?.shots ?? []), shot] };
  for (const { walkId } of accountPhotos().shots) all[walkId].shots.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return all;
}
export function photosInBrowser(storage = globalThis.localStorage) {
  try {
    const album = JSON.parse(storage?.getItem(ownKey(PHOTOS)) ?? "{}");
    return album && typeof album === "object" && !Array.isArray(album) ? album : {};
  } catch {
    return {};
  }
}

/** Saves and returns the new album. Throws QuotaExceededError when the browser's storage is full. */
export function saveWalkPhotos(album, storage = globalThis.localStorage) {
  // shortcut: localStorage holds ~5 MB (about 100 photos at 480 px); move to IndexedDB if people keep more.
  const own = Object.entries(album).map(([walk, entry]) => [walk, { ...entry, shots: entry.shots.filter(shot => !shot.inAccount) }]).filter(([, entry]) => entry.shots.length);
  storage.setItem(ownKey(PHOTOS), JSON.stringify(Object.fromEntries(own)));
  return album;
}
