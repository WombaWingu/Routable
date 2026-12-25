import { cleanMyEvents } from "./my-events.mjs";

const storageKey = "routable-profile";
const coordinateLabel = /^\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*$/;

const thing = value => value !== null && typeof value === "object" && !Array.isArray(value), some = value => value != null, word = value => typeof value === "string";
/** The very same list when all of it will do, what's left of it when not, and `none` for what's no list at all; nothing stays nothing. */
export const sound = (list, ok, none = []) => list == null || Array.isArray(list) && list.every(ok) ? list : Array.isArray(list) ? list.filter(ok) : none;
const LISTS = { completions: thing, customWalks: thing, myEvents: thing, plans: thing, lists: thing, favorites: some, ranking: some, removed: word };
const WORDS = ["title", "name", "area", "comments", "tStation", "day"]; // shown, sorted or split as words
function readable(item) {
  const odd = WORDS.filter(key => item[key] && typeof item[key] === "object"), tLines = sound(item.tLines, word);
  return odd.length || tLines !== item.tLines ? { ...item, ...Object.fromEntries(odd.map(key => [key, null])), ...(tLines && { tLines }) } : item;
}
/**
 * A profile as it was kept, with every list a list, no empty or broken entry in one and no word that isn't one: what's broken costs itself and
 * never the rest. (What can't be opened at all opens as nothing, and the next change is saved over it.)
 */
export function whole(profile) {
  const lists = Object.fromEntries(Object.entries(LISTS).filter(([key]) => key in profile).map(([key, ok]) => [key, (sound(profile[key], ok) ?? []).map(item => ok === thing ? readable(item) : item)])), { taste } = profile;
  return { ...profile, ...lists,
    ...(lists.customWalks && { customWalks: lists.customWalks.map(walk => ({ ...walk, stops: (sound(walk.stops, thing) ?? []).map(readable) })) }),
    ...(lists.lists && { lists: lists.lists.map(list => ({ ...list, walkIds: sound(list.walkIds, some) ?? [] })) }),
    ...(taste && { taste: thing(taste) ? { ...taste, off: sound(taste.off, some), notFor: sound(taste.notFor, some) } : {} }) };
}

function hideRawCoordinates(profile) {
  return {
    ...profile,
    customWalks: (profile.customWalks ?? []).map(walk => ({
      ...walk,
      stops: (walk.stops ?? []).map(stop => !stop.placeId && coordinateLabel.test(stop.name ?? "")
        ? { ...stop, name: "Dropped pin" }
        : stop),
    })),
  };
}

export function guestDisplayName(name) {
  return (typeof name === "string" && name.trim()) || "Guest";
}

const hasKey = test => { try { return Object.keys(localStorage).some(key => test.test(key)); } catch { return false; } };
/** A guest has been here before: their things are kept here as one row, or as items (lib/item-store.mjs). */
export function hasStoredProfile() {
  try {
    const profile = JSON.parse(localStorage.getItem(storageKey));
    if (profile && typeof profile === "object" && !Array.isArray(profile)) return true;
  } catch { /* unreadable: the items may still say */ }
  return hasKey(/^rt2:guest:/);
}
/** An account's walks are kept in this browser, either way: it was signed in here and nobody signed it out. */
export const hasAccountCopy = () => Boolean(storedOwner()) || hasKey(/^rt2:(?!guest:)[^:]+:/);

/** The account whose history this browser's stored profile is, or null (a guest's, or none). */
export function storedOwner() {
  try { return JSON.parse(localStorage.getItem(storageKey))?.owner ?? null; } catch { return null; }
}

export function emptyProfile() {
  return { name: "You", completions: [], ranking: [], customWalks: [], favorites: [], myEvents: [], plans: [], removed: [], lists: [], taste: { off: [], notFor: [] } }; // lists: lib/lists.mjs; taste: what to forget (lib/discover.mjs); plans: walk days (lib/walk-days.mjs); removed: deleted ids (lib/profile-sync.mjs); favorites: walk ids, newest first; myEvents: lib/my-events.mjs
}

const opened = text => {
  const profile = hideRawCoordinates(whole({ ...emptyProfile(), ...JSON.parse(text) }));
  return { ...profile, myEvents: cleanMyEvents(profile.myEvents, new Date()) };
};
let seen = null; // the text this tab last loaded or saved: if there's another, another tab of this browser put it there
export function loadProfile() {
  try { return opened(seen = localStorage.getItem(storageKey)); } catch { return emptyProfile(); }
}

/** What another tab of this browser saved for this person since this one last loaded or saved, or null. Asking again gives it again. */
export function savedElsewhere(owner) {
  try {
    const text = localStorage.getItem(storageKey), other = text && text !== seen ? opened(text) : null;
    return other && (other.owner ?? null) === (owner ?? null) ? other : null;
  } catch { return null; }
}

/** False when this browser had no room for it (or keeps nothing): the session goes on, but nothing may say "saved". */
export function saveProfile(profile) {
  try {
    const text = JSON.stringify(profile);
    localStorage.setItem(storageKey, text);
    seen = text;
    return true;
  } catch {
    return false;
  }
}

// id: pass the walk session's id (its activityId) so finishing the same time through a walk twice (a retry, a reload
// mid-finish, another phone syncing) is one entry, never two; ids are merged by value (lib/profile-sync.mjs).
export function completionFor(walk, stats, date = new Date(), id = crypto.randomUUID()) {
  return {
    id,
    walkId: walk.id,
    title: walk.title,
    area: walk.area,
    category: walk.category,
    tStation: walk.tStation ?? null,
    tLines: walk.tLines ?? [],
    path: walk.path,
    stops: walk.stops.length,
    miles: Number(stats.miles),
    minutes: Number(stats.minutes),
    completedAt: date.toISOString(),
    priceCategory: walk.priceCategory,
    peopleWith: walk.peopleWith,
    comments: walk.comments,
    photoPaths: walk.photoPaths,
    activityId: walk.activityId,
  };
}

export function sampleActivity(walks, statsFor) {
  return {
    completions: walks.slice(0, 3).map((walk, index) =>
      completionFor(walk, statsFor(walk), new Date(Date.now() - index * 86400000))),
  };
}

/** Heart or un-heart a walk: returns the new favorites list (newest first). */
export function toggleFavorite(favorites = [], walkId) {
  return favorites.includes(walkId) ? favorites.filter(id => id !== walkId) : [walkId, ...favorites];
}

/** Add a completion once: the same id again is the same time through the walk, as it last ended (ended early, then finished). */
export const withCompletion = (completions = [], completion) =>
  [completion, ...completions.filter(item => item.id !== completion.id)];
