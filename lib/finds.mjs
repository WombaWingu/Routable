// Finds between stops: which ones sit on a stretch of a walk, whether a photo counts, and how many you've found.
// Photos of finds are kept in this browser (localStorage), shrunk to a small JPEG, and in the account when the person asks
// for it (lib/kept-photos.mjs).

import { accountPhotos, FINDS, ownKey } from "./own-storage.mjs";
import { distanceM } from "./suggest.mjs";

export const FIND_RADIUS_M = 75;

const ready = find => Boolean(find?.name && find.hint && Array.isArray(find.point));

/** The finds on the stretch from one stop to the next (only finished entries, never empty placeholders). */
export function findsForLeg(finds, from, to) {
  if (!from?.placeId || !to?.placeId) return [];
  return finds.filter(find => ready(find) && find.from === from.placeId && find.to === to.placeId);
}

/** Every find along a walk, in walking order. */
export function findsForWalk(finds, walk) {
  const stops = walk?.stops ?? [];
  return stops.slice(1).flatMap((stop, index) => findsForLeg(finds, stops[index], stop));
}

/**
 * Whether a photo counts as finding it: within FIND_RADIUS_M of the find when we know where you are,
 * otherwise on the honor system. meters is null when location is unknown.
 */
export function checkFind(find, location) {
  if (!Array.isArray(location)) return { ok: true, meters: null };
  const meters = Math.round(distanceM(location[0], location[1], find.point[0], find.point[1]));
  return { ok: meters <= FIND_RADIUS_M, meters };
}

/** How many of these finds are in the found record ({ [findId]: { photo, foundAt } }). */
export function foundCount(finds, found) {
  return finds.filter(find => found?.[find.id]).length;
}

export const loadFound = () => ({ ...accountPhotos().found, ...foundInBrowser() });
export function foundInBrowser() {
  try {
    const stored = JSON.parse(localStorage.getItem(ownKey(FINDS)) ?? "{}");
    return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
  } catch {
    return {};
  }
}

/** Saves one find's photo; returns the new record. Throws if the browser's storage is full. */
export function saveFound(id, photo) {
  const next = { ...foundInBrowser(), [id]: { photo, foundAt: new Date().toISOString() } };
  // shortcut: localStorage holds ~5 MB, about 80 shrunk photos; move to IndexedDB if the album outgrows that.
  keepFound(next);
  return loadFound();
}

export const keepFound = found => localStorage.setItem(ownKey(FINDS), JSON.stringify(found));

/** A camera photo shrunk to a small JPEG data URL (longest side `size` px), so it fits in local storage. */
export async function shrinkPhoto(file, size = 640) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL("image/jpeg", 0.72);
}
