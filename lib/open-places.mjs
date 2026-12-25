// Our own list of Boston's places: one file, made from open data and people's checks (docs/architecture/places.md), read once
// and only when something asks for it. No server, no key, and nothing of Google's in it but the ids, which may be kept.
// A place of ours is "otw_…" wherever a stop's placeId goes. Google is never asked about one (lib/place-profile.mjs).

import { isOurs, ourId } from "./our-ids.mjs";

const FILE = "/places/boston.json";

export { isOurs, ourId }; // from a file of their own: what only asks whose an id is needn't carry the reader

const words = type => type ? type[0].toUpperCase() + type.slice(1).replaceAll("_", " ") : null;

/** A name as two people might write it: capitals, accents, "the", "&" and "Boston" at its end make no difference. */
const plainName = name => name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’‘`]/g, "").replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/^the /, "").replace(/ boston$/, "");
/**
 * The file as the app reads it: { built, credits, places, byId, own, lights, named: plainName -> our id, for a name nobody else round Boston goes by }. The file is packed (scripts/places/build.mjs): what a
 * kind of place has in common is said once, then a row a place. Unpacked, a place has the shape buildSuggestData gives
 * (placeId, name, lat, lng, primaryType, hours…), so whatever works with a stop of our walks works with it, and beside that:
 *   kind      ours, finer than primaryType ("burying_ground", "bookshop"); say: what to call it. primaryType: a word the map's icons and groups know.
 *   trust     "checked": a person looked (checkedOn says when). "confirmed": two sources that don't share an origin say it's
 *             there and lets people in. "listed": on one of our walks, and one source says where: for its position, never to suggest.
 *   access    "walk-in", "grounds" (open land), "outside" (to look at), "admission" (a ticket), "event" (only with one); null: unknown.
 *   needsEvent  a stage or a screen: never a stop on a night when nothing is on.
 *   facts     for the recommender: attributes 0 to 1, cost (dollars), visitTime (minutes). What's missing nobody knows.
 *   guess     which of those come from the kind of place, not from anyone who knows this one.
 *   hours     only ever real ones; null: nobody has told us. usual: the kind's, to rule a stop out, never to promise one.
 *   closed    dated closures we know of: [[first, last]] Boston days, both included (closedOn).
 *   minor     a green under an acre, or a park so long and thin that no one point of it is the stop: on the map, a stop only once a person has checked it.
 */
export function readPlaces(file) {
  if (file?.v !== 2) throw new Error("A place list of another version.");
  const places = file.places.map(([n, name, lat, lng, kindName, area, trust, since, more = {}]) => {
    const kind = file.kinds[kindName], own = more.facts ?? {};
    return { note: "", address: "", hours: null, checkedOn: null, googleId: null, closed: [], minor: false, ...more,
      placeId: ourId(n), name, lat, lng, primaryType: kind.type, kind: kindName, say: kind.say ?? words(kindName), area: area || null, trust, since: since || null,
      access: "access" in more ? more.access : kind.access ?? null, needsEvent: Boolean(kind.event), vague: Boolean(kind.vague), usual: kind.usual ?? null,
      facts: { ...kind.facts, ...own }, guess: Object.keys(kind.facts ?? {}).filter(key => !(key in own)), priceLevel: null, popularity: 0 };
  });
  const byId = new Map(places.map(place => [place.placeId, place]));
  const own = new Map(Object.entries(file.same ?? {}).map(([id, n]) => [id, ourId(n)])), shared = new Set((file.shared ?? []).map(ourId));
  const named = new Map(places.filter(place => !shared.has(place.placeId)).map(place => [plainName(place.name), place.placeId]));
  return { built: file.built, credits: file.credits ?? [], places, byId, own, lights: new Map(Object.entries(file.lights ?? {})), named };
}

let asked = null, list = null;
/** Reads the list once; a failed try is forgotten, so the next one asks again. fresh: forget what's there (tests). */
export function loadOpenPlaces({ fetcher = globalThis.fetch, fresh = false } = {}) {
  if (fresh) asked = list = null;
  return asked ??= (async () => {
    const response = await fetcher(FILE, { signal: globalThis.AbortSignal?.timeout?.(12_000) }); // on a signal that hangs, what there is without it is better than waiting
    if (!response.ok) throw new Error(`Couldn’t load the list of places (${response.status}).`);
    return list = readPlaces(await response.json());
  })().catch(error => { asked = null; throw error; });
}
/** The last day of the closure a Boston day (dayKey, "2026-12-24") falls in, or null when the place isn't known to be shut then. */
export const closedOn = (place, dayKey) => place.closed?.find(([from, to]) => dayKey >= from && dayKey <= to)?.[1] ?? null;

/** A dated closure in words, for a walk that would get there on that Boston day; null when there's none. */
export function closureWords(place, dayKey) {
  const last = closedOn(place, dayKey);
  return last && (last === dayKey ? "closed that day" : `closed through ${new Date(`${last}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}`);
}

/**
 * Whether a place may be in a walk we suggest. level: NEXT_PUBLIC_OPEN_PLACES (lib/features.mjs). A stage needs its event first;
 * a building you can only look at is something on the way, never a stop; a place no source can type is only drawn; a small green
 * or a strip needs a person's check. dayKey: the Boston day of the walk, when a known closure rules it out; without it, every day is alike.
 */
export const mayRecommend = (place, level, dayKey = null) => !place.needsEvent && !place.vague && place.access !== "outside"
  && !(place.minor && place.trust !== "checked") && !(dayKey && closedOn(place, dayKey))
  && (level === "preview" ? ["checked", "confirmed"].includes(place.trust) : level === "checked" && place.trust === "checked");

/**
 * Where a place is by our own list, whoever's id it goes by: [lat, lng], or null when we don't know. Only this may be put on
 * a map of ours or held against an outline: a position that came from Google may not (docs/architecture/google-cost.md).
 */
export function ownPoint(places, id) {
  const place = places?.byId.get(places.own.get(id) ?? id);
  return place ? [place.lat, place.lng] : null;
}
/**
 * Which of our places a stop is, by our id, or null: its own id if that's ours, the one we know its Google id as, or, for a stop somebody searched
 * for or typed, the one place on our list with that very name, where no other round Boston has it. Where Google says it is plays no part.
 */
export const ourOwn = (places, { placeId = null, name = "" }) => !places ? null : places.byId.has(placeId) ? placeId : places.own.get(placeId) ?? (places.lights.has(placeId) ? null : places.named.get(plainName(name)) ?? null);
/** Where its light goes on the map of your Boston: ownPoint, or about where it is, for a street, a mall or a square. Never to walk to or to measure from. */
export const lightPoint = (places, id) => ownPoint(places, id) ?? places?.lights.get(id)?.slice(0, 2) ?? null;

/** What the place card shows for one of ours: what we know, and nothing where we don't. */
export async function ourProfile(id) {
  const places = list ?? await loadOpenPlaces(), place = places.byId.get(places.own.get(id) ?? id); // an id merged into another opens that one
  if (!place) throw new Error("No details for this place.");
  return { ours: true, placeId: id, name: place.name, address: place.address, point: [place.lat, place.lng], type: place.say, primaryType: place.primaryType,
    trust: place.trust, area: place.area, access: place.access, minutes: place.facts.visitTime ?? null, cost: place.facts.cost ?? null, guess: place.guess,
    rating: null, ratingCount: null, price: null, status: null, hours: [], website: null, phone: null, summary: null, photos: [], reviews: [], attributions: [] };
}
