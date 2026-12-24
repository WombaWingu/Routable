// Our own list of Boston's places: one file, made from open data and people's checks (docs/architecture/places.md), read once
// and only when something asks for it. No server, no key, and nothing of Google's in it but the ids, which may be kept.
// A place of ours is "otw_…" wherever a stop's placeId goes. Google is never asked about one (lib/place-profile.mjs).

const FILE = "/places/boston.json";

/** Whether an id is one of ours. Everything else with an id is Google's. */
export const isOurs = id => typeof id === "string" && id.startsWith("otw_");

const words = type => type ? type[0].toUpperCase() + type.slice(1).replaceAll("_", " ") : null;

/**
 * The file as the app reads it: { places, byId, own }. A place has the shape buildSuggestData gives (placeId, name, lat, lng,
 * primaryType, hours…), so whatever works with a stop of our walks works with it, and beside that:
 *   trust     "checked": a person looked (checkedOn says when). "confirmed": two sources agree it's there and lets people in.
 *   facts     for the recommender: attributes 0 to 1, cost (dollars), visitTime (minutes). What's missing nobody knows.
 *   guess     which of those come from the kind of place, not from anyone who knows this one.
 *   hours     only ever real ones; null: nobody has told us. usual: the kind's, to rule a stop out, never to promise one.
 */
export function readPlaces(file) {
  if (file?.v !== 1) throw new Error("A place list of another version.");
  const places = file.places.map(({ id, at: [lat, lng], type, ...rest }) => ({
    note: "", address: "", area: null, hours: null, usual: null, facts: {}, guess: [], checkedOn: null, since: null, googleId: null,
    ...rest, placeId: id, lat, lng, primaryType: type, priceLevel: null, popularity: 0,
  }));
  const byId = new Map(places.map(place => [place.placeId, place]));
  return { built: file.built, places, byId, own: new Map(Object.entries(file.same ?? {})) };
}

let asked = null, list = null;
/** Reads the list once; a failed try is forgotten, so the next one asks again. fresh: forget what's there (tests). */
export function loadOpenPlaces({ fetcher = globalThis.fetch, fresh = false } = {}) {
  if (fresh) asked = list = null;
  return asked ??= (async () => {
    const response = await fetcher(FILE);
    if (!response.ok) throw new Error(`Couldn’t load the list of places (${response.status}).`);
    return list = readPlaces(await response.json());
  })().catch(error => { asked = null; throw error; });
}
/** The list if it's here already, or null. */
export const openPlacesNow = () => list;

/** Whether a place may be in a walk we suggest. level: NEXT_PUBLIC_OPEN_PLACES (lib/features.mjs). */
export const mayRecommend = (place, level) => level === "preview" ? ["checked", "confirmed"].includes(place.trust) : level === "checked" && place.trust === "checked";

/**
 * Where a place is by our own list, whoever's id it goes by: [lat, lng], or null when we don't know. Only this may be put on
 * a map of ours or held against an outline: a position that came from Google may not (docs/architecture/google-cost.md).
 */
export function ownPoint(places, id) {
  const place = places?.byId.get(places.own.get(id) ?? id);
  return place ? [place.lat, place.lng] : null;
}

/** What the place card shows for one of ours: what we know, and nothing where we don't. */
export async function ourProfile(id) {
  const place = (list ?? await loadOpenPlaces()).byId.get(id);
  if (!place) throw new Error("No details for this place.");
  return { ours: true, placeId: id, name: place.name, address: place.address, point: [place.lat, place.lng], type: words(place.primaryType), primaryType: place.primaryType,
    trust: place.trust, area: place.area, minutes: place.facts.visitTime ?? null, cost: place.facts.cost ?? null, guess: place.guess,
    rating: null, ratingCount: null, price: null, status: null, hours: [], website: null, phone: null, summary: null, photos: [], reviews: [], attributions: [] };
}
