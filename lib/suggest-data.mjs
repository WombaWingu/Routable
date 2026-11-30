import { groupOf, suggestRoutes } from "./suggest.mjs";

// Builds the inputs for lib/suggest.mjs from the walks already loaded (no network):
// places = every stop with a Google place id; transitions = "A, then B" pairs from the walks.
// There's no completion data yet, so popularity = how many walks include a place.

export function buildSuggestData(walks) {
  const places = new Map();
  const transitions = [];
  for (const walk of walks) {
    const stops = walk.stops.filter(stop => stop.placeId);
    stops.forEach((stop, index) => {
      const place = places.get(stop.placeId) ?? {
        placeId: stop.placeId, name: stop.name, lat: stop.point[0], lng: stop.point[1],
        primaryType: stop.primaryType ?? null, priceLevel: stop.priceLevel ?? null, hours: stop.hours ?? null,
        popularity: 0, note: stop.note, address: stop.address,
      };
      place.popularity += 1;
      places.set(stop.placeId, place);
      if (index > 0) transitions.push({ from: stops[index - 1].placeId, to: stop.placeId, people: 1 });
    });
  }
  return { places: [...places.values()], transitions };
}

// "Start here": up to 3 three-stop routes from any starting point (your location or a place you picked).
export function routesFromStart(start, data, when) {
  if (!start?.point || !data?.places?.length) return [];
  const routes = suggestRoutes({
    lat: start.point[0], lng: start.point[1], afterPlaceId: start.placeId ?? null, maxWalkMin: 20, when,
  }, data.places, data.transitions, { length: 3, routes: 6 });
  return onTheme(routes, start.placeId ? [start.placeId] : [], data.places, { maxWalkMin: 25 });
}

// Keep suggestions on theme: routes whose stops share the walk's kinds of places (bakery walk -> more food) come first,
// and long detours drop out when shorter ones exist. With no theme (just a location) the engine's order stands.
export function onTheme(routes, themePlaceIds, places, { limit = 3, maxWalkMin = 20 } = {}) {
  const byId = new Map(places.map(place => [place.placeId, place]));
  const kind = id => groupOf(byId.get(id)?.primaryType);
  const themes = new Set(themePlaceIds.filter(id => byId.get(id)?.primaryType).map(kind));
  const fit = route => route.stops.filter(stop => themes.has(kind(stop.placeId))).length;
  const short = routes.filter(route => route.walkMin <= maxWalkMin);
  return (short.length ? short : routes).map((route, index) => ({ route, index, fit: fit(route) }))
    .sort((a, b) => b.fit - a.fit || a.index - b.index).slice(0, limit).map(item => item.route);
}
