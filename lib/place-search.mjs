// Finding places by name from the search bar: stops on our walks first (instant, no API call), then Google's
// Places Autocomplete suggestions near Boston. Picking one opens its place card (app/place-profile.jsx).

import { loadGoogleMaps } from "./google-maps.mjs";
import { mayRecommend } from "./open-places.mjs";

export const MIN_GOOGLE_CHARS = 3;  // don't call Google for one or two letters
export const MAX_RESULTS = 6;
// Boston, Cambridge, Somerville, Brookline. South to the city's own southern tip (42.2279 near Readville, by the City of Boston's
// outline, public domain): at 42.29 it stopped short of Mattapan, Hyde Park and much of Dorchester.
export const BOSTON_AREA = { north: 42.43, south: 42.225, east: -70.99, west: -71.19 };
// Google takes one rectangle, so the one that holds Hyde Park also holds the towns south of the city: what they send isn't ours.
// shortcut: by the town Google names in a result, the one thing it gives before a place is picked; a polygon when it takes one.
const SOUTH_OF_THE_CITY = /\b(Milton|Dedham|Quincy|Needham|Westwood|Canton|Braintree), MA\b/;
/** Whether a suggestion is somewhere a Boston walk could start, by the town it names. */
export const inOurArea = result => !SOUTH_OF_THE_CITY.test(result.detail ?? "");

const norm = text => String(text ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "");

/** Stops on our walks whose name has every word of the query ("mikes pastry" finds "Mike's Pastry"). */
export function localPlaceMatches(places, query, limit = 4) {
  const words = norm(query).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return places
    .filter(place => words.every(word => norm(place.name).includes(word)))
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0) || a.name.length - b.name.length)
    .slice(0, limit)
    .map(place => ({
      // addresses on our stops often start with the name again ("Modern Pastry, 257 Hanover St"): drop it
      placeId: place.placeId, name: place.name, point: [place.lat, place.lng],
      detail: String(place.address || "").replace(new RegExp(`^${place.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")},\\s*`, "i"), ""),
      primaryType: place.primaryType, onWalks: place.popularity ?? 1, source: "walks",
    }));
}

/** The places of our own list (lib/open-places.mjs; null while there's none) that match: after the stops of our walks, before Google's. Nothing is asked for them. */
export function listMatches(list, query, level, limit = 3) {
  if (!list || level === "off") return [];
  const twins = new Set(list.own.values()), may = new Map(list.places.filter(place => mayRecommend(place, level) && !twins.has(place.placeId)).map(place => [place.placeId, place]));
  return localPlaceMatches([...may.values()], query, limit).map(({ onWalks, ...result }) => {
    const { say, area } = may.get(result.placeId);
    return { ...result, detail: area ? `${say} in ${area}` : say, source: "list" };
  });
}

/** Our stops first, then Google's, without repeats, at most MAX_RESULTS. */
export function mergePlaceResults(local, google) {
  const seen = new Set(local.map(item => item.placeId));
  return [...local, ...google.filter(item => !seen.has(item.placeId))].slice(0, MAX_RESULTS);
}

let sessionToken = null; // Google bills a typing session as one when the same token is reused
const cache = new Map();

/** Google's place suggestions for what's typed, biased to Boston. Cached per query. */
export async function googlePlaceSuggestions(query) {
  const input = query.trim();
  if (input.length < MIN_GOOGLE_CHARS) return [];
  const key = norm(input);
  if (cache.has(key)) return cache.get(key);
  const maps = await loadGoogleMaps();
  const { AutocompleteSuggestion, AutocompleteSessionToken } = await maps.importLibrary("places");
  sessionToken ??= new AutocompleteSessionToken();
  const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input, sessionToken, includedRegionCodes: ["us"],
    // only places you could walk a Boston walk from (Weymouth and Natick were coming up for "cannoli")
    locationRestriction: BOSTON_AREA,
  });
  const results = (suggestions ?? []).map(item => item.placePrediction).filter(Boolean).map(prediction => ({
    placeId: prediction.placeId,
    name: prediction.mainText?.text ?? prediction.text?.text ?? "Place",
    detail: prediction.secondaryText?.text ?? "",
    point: null,
    source: "google",
  })).filter(inOurArea);
  cache.set(key, results);
  return results;
}

/** Call after a place is picked: the next search starts a new billing session. */
export function endPlaceSearchSession() {
  sessionToken = null;
}
