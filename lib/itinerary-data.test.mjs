// The app's places turned into the recommender's inputs, and its picks turned back into the walks "Walks from here" shows.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { categoryOf, placesFrom, PLACEHOLDER_FACTS, walksFromStart } from "./itinerary-data.mjs";
import { DEFAULTS } from "./itinerary.mjs";
import { normalizeRoutePayload } from "./routes.mjs";
import { buildSuggestData } from "./suggest-data.mjs";
import { walkMinutes } from "./suggest.mjs";

const saturday2pm = new Date("2026-11-21T19:00:00Z");
const common = { name: "your location", point: [42.355, -71.0655] };
const daily = (from, to) => ({ periods: [0, 1, 2, 3, 4, 5, 6].map(day => ({ open: { day, hour: from, minute: 0 }, close: { day, hour: to, minute: 0 } })) });
const place = (placeId, primaryType, extra = {}) => ({ placeId, name: placeId, primaryType, lat: 42.356, lng: -71.066, hours: null, ...extra });
const data = buildSuggestData(normalizeRoutePayload(JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url), "utf8")), saturday2pm));

test("place types become the algorithm's kinds; one it has no kind for stays unknown, never guessed", () => {
  const kinds = { italian_restaurant: "restaurant", bakery: "cafe", cafe: "cafe", art_museum: "museum", art_gallery: "museum", city_park: "park",
    movie_theater: "theater", performing_arts_theater: "theater", amphitheatre: "theater", book_store: null, bar: null, church: null, hotel: null };
  for (const [type, kind] of Object.entries(kinds)) assert.equal(categoryOf(type), kind, type);
  assert.equal(categoryOf(null), null);
});

test("the placeholder numbers cover each kind in the table; the park and the neighborhood are the founder's own samples", () => {
  assert.deepEqual(Object.keys(PLACEHOLDER_FACTS).sort(), Object.keys(DEFAULTS.compatibility).sort());
  assert.deepEqual(PLACEHOLDER_FACTS.park, { architecture: 0.3, nature: 1, food: 0.1, culture: 0.5, cost: 0, visitTime: 30 });
  assert.deepEqual(PLACEHOLDER_FACTS.neighborhood, { architecture: 0.9, nature: 0.2, food: 1, culture: 0.8, cost: 30, visitTime: 45 });
});

test("distance is in miles from the start, and the place you start from isn't offered back", () => {
  const [far] = placesFrom({ point: [42.355, -71.066] }, [place("a", "park", { lat: 42.355 + 1609.344 / 111194.93 })], saturday2pm);
  assert.ok(Math.abs(far.distance - 1) < 0.001, String(far.distance));
  assert.deepEqual(placesFrom({ ...common, placeId: "a" }, [place("a", "park"), place("b", "park")], saturday2pm).map(item => item.id), ["b"]);
});

test("open is judged when you'd get there: shut by then is out, unknown hours stay in", () => {
  const open = hours => placesFrom({ point: [42.355, -71.066] }, [place("a", "park", { lat: 42.365, hours })], saturday2pm)[0].isOpen; // 19 minutes away
  assert.equal(open(daily(9, 17)), true);
  assert.equal(open(daily(17, 22)), false, "opens at 5");
  assert.equal(open({ periods: [{ open: { day: 6, hour: 9, minute: 0 }, close: { day: 6, hour: 14, minute: 10 } }] }), false, "open now, shut at 2:10");
  assert.equal(open(null), true, "nobody knows a park's hours, and it isn't shut for that");
});

test("our own facts about a place win over its type and the placeholders", () => {
  const facts = new Map([["pier", { category: "park", nature: 0.9, cost: 4 }], ["street", { category: "neighborhood", visitTime: 20 }], ["shop", { category: "shop", cost: 0 }]]);
  const [pier, street, shop, unknown] = placesFrom(common, [place("pier", "sports_school"), place("street", null), place("shop", "book_store"), place("unknown", "hotel")], saturday2pm, facts);
  assert.deepEqual([pier.category, pier.nature, pier.cost, pier.visitTime], ["park", 0.9, 4, 30]);
  assert.deepEqual([street.category, street.food, street.visitTime], ["neighborhood", 1, 20]);
  assert.deepEqual([shop.cost, shop.visitTime], [0, 45], "the stay the rest of the app assumes");
  assert.deepEqual([unknown.category, unknown.cost], [null, undefined], "nothing known, so the filter leaves it out");
});

test("real walks from Boston Common: within every limit, no place twice, minutes that add up", () => {
  const walks = walksFromStart(common, data, saturday2pm);
  assert.equal(walks.length, 3);
  assert.equal(new Set(walks.map(walk => walk.stops.map(stop => stop.placeId).sort().join())).size, 3, "three different walks");
  for (const walk of walks) {
    const ids = walk.stops.map(stop => stop.placeId), legs = walk.stops.slice(1).reduce((sum, stop) => sum + stop.walkMin, 0);
    assert.ok(ids.length >= 2 && ids.length <= 5 && new Set(ids).size === ids.length);
    assert.equal(walk.stops[0].walkMin, walkMinutes(...common.point, walk.stops[0].lat, walk.stops[0].lng), "the first leg is from where you are");
    assert.equal(walk.walkMin, walk.stops[0].walkMin + legs);
    assert.ok(walk.durationMin <= 120 && walk.walkMin <= 60, `${walk.durationMin} min, ${walk.walkMin} on foot, counted from where you are`);
    for (const stop of walk.stops) assert.ok(stop.name && stop.group && Number.isFinite(stop.lat) && Number.isFinite(stop.lng));
  }
});

test("of two walks just as good, the one that starts nearer comes first", () => {
  const pair = (name, lat) => [place(`${name} cafe`, "cafe", { lat }), place(`${name} park`, "park", { lat: lat + 0.001 })];
  const [first] = walksFromStart(common, { places: [...pair("far", 42.369), ...pair("near", 42.357)] }, saturday2pm, { constraints: { maxStops: 2 } }); // the far pair is found first
  assert.deepEqual(first.stops.map(stop => stop.name).sort(), ["near cafe", "near park"]);
});

test("options reach the search: another taste, another walk; and nothing near means nothing offered", () => {
  const kinds = preferences => walksFromStart(common, data, saturday2pm, { preferences })[0].stops.map(stop => stop.group);
  assert.ok(kinds({ nature: 1 }).filter(kind => kind === "outdoors").length > kinds({ food: 1 }).filter(kind => kind === "outdoors").length);
  assert.deepEqual(walksFromStart({ point: [42, -72.5] }, data, saturday2pm), []);
  assert.deepEqual(walksFromStart(null, data), []);
  assert.deepEqual(walksFromStart(common, { places: [] }), []);
});
