// The last few searches that led somewhere (a place or a walk was opened from them), on this device only.
// Never sent anywhere or attached to a shared walk.

import { ownKey, RECENTS } from "./own-storage.mjs";
export const RECENT_MAX = 5;

// Newest first, no blanks, no repeats (case-insensitive), at most RECENT_MAX.
export function addRecent(list, query) {
  const text = String(query ?? "").trim();
  if (!text) return list;
  return [text, ...list.filter(item => item.toLowerCase() !== text.toLowerCase())].slice(0, RECENT_MAX);
}

export function removeRecent(list, query) {
  return list.filter(item => item !== query);
}

export function loadRecent(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(ownKey(RECENTS)) ?? "[]");
    return Array.isArray(list) ? list.filter(item => typeof item === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function saveRecent(list, storage = globalThis.localStorage) {
  try { storage?.setItem(ownKey(RECENTS), JSON.stringify(list)); } catch {} // private mode / full: recents just don't stick
  return list;
}
