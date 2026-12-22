// The app's places as inputs for lib/itinerary.mjs, and its picks as the walks "Walks from here" shows. No network.
// Which field feeds which input, and what's missing: docs/designs/2026-12-21-itinerary-recommender.md.
import { stopStatus, VISIT_MIN } from "./availability.mjs";
import { recommendItineraries } from "./itinerary.mjs";
import { distanceM, groupOf, walkMinutes } from "./suggest.mjs";

const METERS_PER_MILE = 1609.344;

// PLACEHOLDERS, one row per kind, until each place has numbers of our own (public.place_facts, proposed). The park and the
// neighborhood are the founder's two sample places; the other four rows are guesses nobody has checked. While they're in
// use, every place of a kind scores the same, so only pairing and walking tell two cafes apart.
export const PLACEHOLDER_FACTS = Object.freeze({
  restaurant: { architecture: 0.3, nature: 0.1, food: 1, culture: 0.4, cost: 20, visitTime: 60 },
  cafe: { architecture: 0.3, nature: 0.1, food: 0.9, culture: 0.3, cost: 8, visitTime: 30 },
  museum: { architecture: 0.7, nature: 0.1, food: 0.1, culture: 1, cost: 20, visitTime: 75 },
  park: { architecture: 0.3, nature: 1, food: 0.1, culture: 0.5, cost: 0, visitTime: 30 },
  theater: { architecture: 0.6, nature: 0, food: 0.1, culture: 0.9, cost: 15, visitTime: 120 },
  neighborhood: { architecture: 0.9, nature: 0.2, food: 1, culture: 0.8, cost: 30, visitTime: 45 },
});

const KIND_OF_GROUP = { food: "restaurant", sweet: "cafe", outdoors: "park" };

/** The algorithm's kind for a Google place type; null when it has none (shops, bars, landmarks) or the type is missing. */
export function categoryOf(primaryType) {
  if (/theat(er|re)$/.test(primaryType ?? "")) return "theater";
  if (/museum$|^art_gallery$/.test(primaryType ?? "")) return "museum";
  return KIND_OF_GROUP[groupOf(primaryType)] ?? null;
}

/**
 * places: from buildSuggestData. facts: Map of Google place id -> our own { category, architecture, nature, food, culture,
 * cost (dollars a person), visitTime (minutes) }, any part of it; what's missing falls back to the placeholders of its kind.
 */
export function placesFrom(start, places, when, facts = new Map()) {
  const [lat, lng] = start.point;
  return places.filter(place => place.placeId !== start.placeId).map(place => {
    const own = facts.get(place.placeId), category = own?.category ?? categoryOf(place.primaryType);
    return { visitTime: VISIT_MIN, ...PLACEHOLDER_FACTS[category], ...own, category, id: place.placeId, name: place.name, lat: place.lat, lng: place.lng,
      distance: distanceM(lat, lng, place.lat, place.lng) / METERS_PER_MILE,
      isOpen: stopStatus(place.hours, when, walkMinutes(lat, lng, place.lat, place.lng)) !== "closed" }; // unknown hours aren't a closed door
  });
}

/**
 * Up to 3 walks from a starting point, shaped like routesFromStart's. options: { facts } and anything in DEFAULTS.
 * walkMin and durationMin include getting to the first stop, which the algorithm itself doesn't count.
 */
export function walksFromStart(start, data, when = new Date(), { facts, ...options } = {}) {
  if (!start?.point || !data?.places?.length) return [];
  const byId = new Map(data.places.map(place => [place.placeId, place]));
  const { itineraries } = recommendItineraries(placesFrom(start, data.places, when, facts), (a, b) => walkMinutes(a.lat, a.lng, b.lat, b.lng), options);
  return itineraries.map(({ stops: picks, score, totalVisitingTime }) => {
    let at = { lat: start.point[0], lng: start.point[1] };
    const stops = picks.map(({ id }) => {
      const { name, primaryType, lat, lng } = byId.get(id), walkMin = walkMinutes(at.lat, at.lng, lat, lng);
      at = { lat, lng };
      return { placeId: id, name, group: groupOf(primaryType), lat, lng, walkMin };
    });
    const walkMin = stops.reduce((sum, stop) => sum + stop.walkMin, 0);
    return { stops, walkMin, durationMin: walkMin + totalVisitingTime, score };
  });
}
