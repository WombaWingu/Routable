import { cleanMyEvents } from "./my-events.mjs";

const storageKey = "routable-profile";
const coordinateLabel = /^\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*$/;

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

export function hasStoredProfile() {
  try {
    const profile = JSON.parse(localStorage.getItem(storageKey));
    return Boolean(profile && typeof profile === "object" && !Array.isArray(profile));
  } catch {
    return false;
  }
}

export function emptyProfile() {
  return { name: "You", completions: [], ranking: [], customWalks: [], favorites: [], myEvents: [], plans: [], removed: [], lists: [], taste: { off: [], notFor: [] } }; // lists: lib/lists.mjs; taste: what to forget (lib/discover.mjs); plans: walk days (lib/walk-days.mjs); removed: deleted ids (lib/profile-sync.mjs); favorites: walk ids, newest first; myEvents: lib/my-events.mjs
}

export function loadProfile() {
  try {
    const profile = hideRawCoordinates({ ...emptyProfile(), ...JSON.parse(localStorage.getItem(storageKey)) });
    return { ...profile, myEvents: cleanMyEvents(profile.myEvents, new Date()) };
  } catch {
    return emptyProfile();
  }
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(profile));
  } catch {
    // The current session still works when browser storage is unavailable.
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

/** Add a completion once: a second write with the same id (a retried or replayed finish) changes nothing. */
export const withCompletion = (completions = [], completion) =>
  completions.some(item => item.id === completion.id) ? completions : [completion, ...completions];
