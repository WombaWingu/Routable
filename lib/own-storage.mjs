// What this browser keeps beside a person's walks: their photos, finds, recent searches and who they walk with. Each
// account has its own copy here and a guest has the plain key, so nobody who uses this browser later sees someone else's
// (sync spec §5.1). The planner says whose it is (setOwner) before anything reads.
export const PHOTOS = "routable.walkPhotos.v1", FINDS = "routable.finds.v1", RECENTS = "routable.recentSearches.v1", COMPANY = "routable.company.v1", YOUR_MAP = "routable.yourMap.v1";
const OWN = [PHOTOS, FINDS, RECENTS, COMPANY, YOUR_MAP];
const SESSION = "routable.walkSession.v1.", UNSENT = "routable.unsent.v1", PROFILE = "routable-profile";
const KEPT = "routable-kept:", MARK = "routable-synced:"; // + the account's id

let owner = null; // the account's id; null for a guest
export const setOwner = id => { owner = id ?? null; };
export const ownKey = (base, who = owner) => who ? `${base}:${who}` : base;

/** The account's photos that aren't in this browser, to show beside the ones that are (lib/kept-photos.mjs). Never stored here. */
let there = { who: null, shots: [], found: {} }, looks = 0;
const watching = new Set();
export const showAccountPhotos = ({ shots = [], found = {} }, who = owner) => {
  const same = there.who === who && JSON.stringify([there.shots, there.found]) === JSON.stringify([shots, found]);
  there = { who, shots, found };
  if (!same) photosChanged();
};
export const accountPhotos = () => there.who === owner ? there : { shots: [], found: {} };
/** The photos there are to show changed, here or in the account: whatever is showing them reads them again. */
export const photosChanged = () => { looks++; for (const look of watching) look(); };
export const photosVersion = () => looks;
export const onPhotos = look => { watching.add(look); return () => watching.delete(look); };

const read = (storage, key) => { try { return JSON.parse(storage.getItem(key) ?? "null"); } catch { return null; } };
const both = { // what's here and what comes, together
  [PHOTOS]: (here, more) => {
    const album = { ...here };
    for (const [walk, entry] of Object.entries(more)) {
      const had = album[walk]?.shots ?? [], seen = new Set(had.map(shot => shot.at + shot.run));
      album[walk] = { title: album[walk]?.title ?? entry.title, shots: [...had, ...(entry.shots ?? []).filter(shot => !seen.has(shot.at + shot.run))].sort((a, b) => String(a.at).localeCompare(String(b.at))) };
    }
    return album;
  },
  [FINDS]: (here, more) => ({ ...more, ...here }),
  [RECENTS]: here => here,
};

/**
 * What this phone remembers of the map in Me. unseen: the neighborhoods a finish here was the first to reach, until Me has set them
 * down: { name: that finish's id }. spots: where each neighborhood's picture last stood, from its place, in its own size, so the map
 * is there as you left it. Never in the profile: the account would carry it to other phones, and the moment would play there too.
 */
export const onYourMap = (storage = globalThis.localStorage) => { // only what can be one: a damaged entry mustn't keep Me from opening
  const kept = read(storage, ownKey(YOUR_MAP)), named = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return { unseen: named(kept?.unseen), spots: Object.fromEntries(Object.entries(named(kept?.spots)).filter(([, spot]) => Array.isArray(spot) && spot.length === 2 && spot.every(Number.isFinite))) };
};
export const keepOnMap = (change, storage = globalThis.localStorage) => {
  try { storage.setItem(ownKey(YOUR_MAP), JSON.stringify({ ...onYourMap(storage), ...change })); } catch {} // no room: it's worked out anew, and a new neighborhood is simply there
};
export const keepUnseen = (names, id, storage = globalThis.localStorage) => keepOnMap({ unseen: { ...onYourMap(storage).unseen, ...Object.fromEntries(names.map(name => [name, id])) } }, storage);

/** A guest's photos, finds and the rest into an account on this browser: they come with the walks. The account's stay. */
export function takeGuestThings(to, storage = globalThis.localStorage) {
  for (const base of OWN) {
    const from = ownKey(base, null), key = ownKey(base, to), raw = storage.getItem(from);
    if (raw == null) continue;
    const here = storage.getItem(key);
    const merged = here == null || !both[base] ? here ?? raw : JSON.stringify(both[base](read(storage, key) ?? {}, read(storage, from) ?? {}));
    // the old copy goes first: a browser full of photos has no room for both at once. If the new one doesn't fit, it's put back.
    storage.removeItem(from);
    try { storage.setItem(key, merged); } catch { storage.setItem(from, raw); return false; }
  }
  return true;
}

/** Deletes the photos, finds, unsent words and what's remembered of their map, for whoever is here (their history was deleted). keepRun: a walk that's on keeps its photos (or several: walks finished after the delete). */
export function forgetMemories({ who = owner, keepRun = null, storage = globalThis.localStorage } = {}) {
  const key = ownKey(PHOTOS, who), keep = [keepRun].flat().filter(Boolean), album = keep.length ? read(storage, key) ?? {} : {};
  const left = Object.fromEntries(Object.entries(album).map(([walk, entry]) => [walk, { ...entry, shots: (entry.shots ?? []).filter(shot => keep.includes(shot.run)) }]).filter(([, entry]) => entry.shots.length));
  if (Object.keys(left).length) storage.setItem(key, JSON.stringify(left)); else storage.removeItem(key);
  storage.removeItem(ownKey(FINDS, who));
  storage.removeItem(ownKey(YOUR_MAP, who));
  storage.removeItem(UNSENT);
  photosChanged();
}

/**
 * Sign-out: nothing of this account, or of a guest who used this browser before it, stays (decision 10; spec §7.3).
 * Theme, motion, the map's settings, the usage-data switch and this browser's own id are nobody's history: they stay.
 */
export function clearPerson(uid, storage = globalThis.localStorage) {
  // whole keys, not prefixes: the plain photo key begins every other account's
  const mine = new Set([KEPT + uid, MARK + uid, `${SESSION}${uid}`, `${SESSION}guest`, UNSENT, PROFILE, ...OWN.flatMap(base => [base, ownKey(base, uid)])]);
  const copy = read(storage, PROFILE)?.owner;
  if (copy && copy !== uid) mine.delete(PROFILE); // another account's walks, maybe not all in it yet: never ours to delete
  const all = storage.keysFrom ? storage.keysFrom() : Array.from({ length: storage.length }, (_, i) => storage.key(i));
  for (const key of all) if (mine.has(key) || key.startsWith(`rt2:${uid}:`) || key.startsWith("rt2:guest:")) storage.removeItem(key);
}

/**
 * The edit that's open in this tab, so a refresh, or a phone that dropped the page, comes back to it. In sessionStorage:
 * it goes with the tab, and another tab's edit is its own. It says whose it is; the planner opens it for nobody else.
 */
const EDIT = "routable.edit.v1";
const tab = () => { try { return globalThis.sessionStorage; } catch { return undefined; } };
export function keepEdit(open, storage = tab()) {
  try {
    if (open) storage?.setItem(EDIT, JSON.stringify(open)); else storage?.removeItem(EDIT);
  } catch {} // no room or no storage: the editor still works
}
export function openEdit(storage = tab()) {
  const open = storage && read(storage, EDIT);
  const stop = place => typeof place?.name === "string" && Number.isFinite(Number(place.latitude)) && Number.isFinite(Number(place.longitude));
  return open?.view === "edit" && Array.isArray(open.draftPlaces) && open.draftPlaces.every(stop) && typeof open.draftTitle === "string"
    && Array.isArray(open.editHistory) && open.editHistory.every(step => Array.isArray(step?.places) && step.places.every(stop)) ? open : null;
}

/** The photos kept only in this browser, as data URLs, for the sign-out step. */
export const photosHere = (who = owner, storage = globalThis.localStorage) => [
  ...Object.values(read(storage, ownKey(PHOTOS, who)) ?? {}).flatMap(entry => entry.shots ?? []),
  ...Object.values(read(storage, ownKey(FINDS, who)) ?? {})].map(item => item?.photo).filter(Boolean);

/** The account whose session this browser still holds, answered yet or not (supabase-js's key). Null for a guest's, or none. */
export function sessionHere(storage = globalThis.localStorage) {
  const key = Array.from({ length: storage.length }, (_, i) => storage.key(i)).find(name => /^sb-.+-auth-token$/.test(name));
  const user = key && read(storage, key)?.user;
  return user && !user.is_anonymous ? user.id ?? null : null;
}
/**
 * An account's copy of its walks, when that account isn't here any more and someone else is: they may not all have gone up,
 * so they wait for it, unseen, until it signs in here again. The copy moves: a full browser has no room for it twice.
 */
export function setAside(uid, profile, storage = globalThis.localStorage) {
  storage.removeItem(PROFILE);
  try { storage.setItem(KEPT + uid, JSON.stringify(profile)); } catch {}
}
export function takeBack(uid, storage = globalThis.localStorage) {
  const kept = read(storage, KEPT + uid);
  return kept && { profile: kept, clear: () => storage.removeItem(KEPT + uid) };
}
/** What the account was last known to hold (lib/profile-sync.mjs accountMark), so signing out offline can say what's not in it. */
export const loadMark = (uid, storage = globalThis.localStorage) => read(storage, MARK + uid);
export const saveMark = (uid, mark, storage = globalThis.localStorage) => { try { storage.setItem(MARK + uid, JSON.stringify(mark)); } catch {} };
