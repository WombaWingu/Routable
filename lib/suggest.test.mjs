import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { normalizeRoutePayload } from "./routes.mjs";
import { bestInsertIndex, buildSuggestData, nearbyForDraft } from "./suggest-data.mjs";
import { bostonClock, groupOf, suggestRoutes } from "./suggest.mjs";

const saturday2pm = new Date("2026-11-21T19:00:00Z"); // Boston time; fixed so open-now checks don't depend on when tests run

async function keepGoingAfter(walkId) {
  const payload = JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8"));
  const walks = normalizeRoutePayload(payload);
  const walk = walks.find(item => item.id === walkId);
  const last = walk.stops.at(-1);
  const { places, transitions } = buildSuggestData(walks);
  const routes = suggestRoutes({
    lat: last.point[0], lng: last.point[1], afterPlaceId: last.placeId,
    exclude: walk.stops.map(stop => stop.placeId), maxWalkMin: 15, when: saturday2pm,
  }, places, transitions, { length: 2, routes: 3 });
  return { walk, last, routes, places };
}

test("suggest data keeps place types, hours and A-then-B transitions", async () => {
  const payload = JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8"));
  const { places, transitions } = buildSuggestData(normalizeRoutePayload(payload));
  assert.ok(places.length > 50);
  assert.ok(places.filter(place => place.primaryType).length > places.length / 2, "most places know their type");
  assert.ok(places.some(place => place.hours?.periods?.length), "some places know their hours");
  assert.ok(transitions.length > 50);
});

test("keep going gives three different two-stop routes, not the nearest places three ways", async () => {
  const { walk, routes } = await keepGoingAfter("freedom-trail-lite");
  assert.equal(routes.length, 3);
  assert.ok(routes.every(route => route.stops.length === 2));

  const inPlan = new Set(walk.stops.map(stop => stop.placeId));
  assert.ok(routes.every(route => route.stops.every(stop => !inPlan.has(stop.placeId))), "never suggests a stop already in the plan");

  const firsts = routes.map(route => route.stops[0].placeId);
  assert.equal(new Set(firsts).size, 3, "each route starts somewhere different");
  const inEvery = routes[0].stops.filter(stop => routes.every(route => route.stops.some(other => other.placeId === stop.placeId)));
  assert.equal(inEvery.length, 0, "no single place shows up in all three routes");

  assert.ok(routes.every(route => route.stops[0].reasons.length > 0), "each suggestion has reasons for its card");
});

test("keep going after a bakery doesn't start with another bakery", async () => {
  const { last, routes } = await keepGoingAfter("freedom-trail-lite"); // ends at Bova's Bakery
  assert.equal(groupOf(last.primaryType), "sweet");
  assert.ok(routes.every(route => route.stops.every(stop => stop.group)), "suggestions carry their category");
  assert.ok(routes.every(route => route.stops[0].group !== "sweet" || route.stops[0].reasons.some(r => r.includes("went here next"))),
    "a sweet stop right after a bakery only if people actually went there next");
});

test("start here gives up to three 3-stop routes from any point, and none from nowhere", async () => {
  const { routesFromStart } = await import("./suggest-data.mjs");
  const payload = JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8"));
  const data = buildSuggestData(normalizeRoutePayload(payload));
  const routes = routesFromStart({ point: [42.3601, -71.0589] }, data, saturday2pm); // near Government Center
  assert.ok(routes.length > 0 && routes.length <= 3);
  assert.ok(routes.every(route => route.stops.length === 3));
  assert.deepEqual(routesFromStart({ point: [42.0, -72.5] }, data, saturday2pm), [], "far from every stop: nothing to suggest");
  assert.deepEqual(routesFromStart(null, data), []);
});

test("suggestions stay on the walk's theme: a pastry walk's Keep going leads with food, and stays short", async () => {
  const { onTheme } = await import("./suggest-data.mjs");
  const payload = JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8"));
  const walks = normalizeRoutePayload(payload);
  const data = buildSuggestData(walks);
  const walk = walks.find(item => item.id === "cannoli-showdown");
  const last = walk.stops.at(-1);
  const routes = suggestRoutes({
    lat: last.point[0], lng: last.point[1], afterPlaceId: last.placeId,
    exclude: walk.stops.map(stop => stop.placeId), maxWalkMin: 15, when: saturday2pm,
  }, data.places, data.transitions, { length: 2, routes: 6 });
  const themed = onTheme(routes, walk.stops.map(stop => stop.placeId), data.places, { maxWalkMin: 15 });
  const kind = id => groupOf(data.places.find(place => place.placeId === id)?.primaryType);
  const food = route => route.stops.filter(stop => kind(stop.placeId) === kind(walk.stops[0].placeId)).length;
  assert.ok(themed.length > 0 && themed.length <= 3);
  assert.ok(themed.every(route => route.walkMin <= 15 || routes.every(r => r.walkMin > 15)), "drops long detours when short ones exist");
  assert.equal(food(themed[0]), Math.max(...routes.filter(r => r.walkMin <= 15).map(food)), "the best-matching route comes first");
});

test("with no theme (just a location) the engine's order is kept", async () => {
  const { onTheme } = await import("./suggest-data.mjs");
  const routes = [{ stops: [{ placeId: "a" }], walkMin: 5 }, { stops: [{ placeId: "b" }], walkMin: 6 }];
  assert.deepEqual(onTheme(routes, [], [{ placeId: "a", primaryType: "bakery" }]), routes);
});

test("who's with you: a date ranks dessert, drinks and views first; family ranks museums and parks", async () => {
  const { onTheme } = await import("./suggest-data.mjs");
  const places = [
    { placeId: "bakery", primaryType: "bakery" }, { placeId: "bar", primaryType: "bar" }, { placeId: "park", primaryType: "park" },
    { placeId: "museum", primaryType: "art_museum" }, { placeId: "diner", primaryType: "restaurant" }, { placeId: "game", primaryType: "bowling_alley" },
  ];
  const route = (...ids) => ({ walkMin: 10, stops: ids.map(placeId => ({ placeId })) });
  const routes = [route("museum", "park", "diner"), route("diner", "game", "bar"), route("bakery", "bar", "park")];
  assert.deepEqual(onTheme(routes, [], places, { company: "date" })[0].stops.map(s => s.placeId), ["bakery", "bar", "park"]);
  assert.deepEqual(onTheme(routes, [], places, { company: "family" })[0].stops.map(s => s.placeId), ["museum", "park", "diner"]);
  assert.deepEqual(onTheme(routes, [], places, { company: "friends" })[0].stops.map(s => s.placeId), ["diner", "game", "bar"]);
  assert.deepEqual(onTheme(routes, [], places, { company: "solo" })[0].stops.map(s => s.placeId), ["museum", "park", "diner"], "on your own: a museum and a view over a bar");
  assert.deepEqual(onTheme(routes, [], places)[0], routes[0], "no choice: the engine's order stands");
});

test("a new stop goes where it adds the least walking, never before stop 1", () => {
  const line = [[42.360, -71.060], [42.362, -71.060], [42.364, -71.060]];
  assert.equal(bestInsertIndex(line, [42.361, -71.060]), 1, "between the first two");
  assert.equal(bestInsertIndex(line, [42.366, -71.060]), 3, "past the end: last");
  assert.equal(bestInsertIndex(line, [42.358, -71.060]), 1, "before the start: still after stop 1");
  assert.equal(bestInsertIndex([line[0]], [42.361, -71.060]), 1);
});

test("nearby stops for the editor: close to any draft stop, not already in it, closest first", () => {
  const places = [
    { placeId: "in", lat: 42.360, lng: -71.060 },
    { placeId: "near", lat: 42.3640, lng: -71.060 },
    { placeId: "nearer", lat: 42.3601, lng: -71.060 },
    { placeId: "far", lat: 42.400, lng: -71.060 },
  ];
  const draft = [{ placeId: "in", name: "A", point: [42.360, -71.060] }];
  assert.deepEqual(nearbyForDraft(places, draft).map(item => item.place.placeId), ["nearer", "near"]);
  assert.equal(nearbyForDraft(places, draft)[0].from, "A");
});

test("Boston's clock is right in summer, in winter and at midnight, and builds nothing each time: the list asks it for every stop", () => {
  const { DateTimeFormat } = Intl;
  let built = 0;
  Intl.DateTimeFormat = function (...options) { built++; return new DateTimeFormat(...options); };
  try {
    assert.deepEqual(bostonClock(new Date("2026-07-04T03:59:00Z")), { day: 5, hour: 23, minute: 59, date: "2026-07-03" });
    assert.deepEqual(bostonClock(new Date("2026-12-23T05:00:00Z")), { day: 3, hour: 0, minute: 0, date: "2026-12-23" }); // midnight is 0, not 24
  } finally {
    Intl.DateTimeFormat = DateTimeFormat;
  }
  assert.equal(built, 0);
});
