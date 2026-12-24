import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { filterRoutesByCategory, loadRoutes, normalizeRoutePayload, perPersonCost, routesForMap, walkIsGone } from "./routes.mjs";

test("per-person cost only when the note gives a total for a group", () => {
  assert.equal(perPersonCost("About $18 for three"), "~$6 each");
  assert.equal(perPersonCost("about $25 for 2"), "~$13 each");
  assert.equal(perPersonCost("Free unless you go inside the Aquarium"), null);
  assert.equal(perPersonCost("About $12 entry plus $18 skate rental"), null);
  assert.equal(perPersonCost(null), null);
});

test("normalizes the attached enriched plans in itinerary order", async () => {
  const payload = JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8"));
  const routes = normalizeRoutePayload(payload, new Date("2026-08-01T12:00:00Z")); // summer: no seasonal walk is on

  assert.equal(routes.length, 43, "every active walk has located stops (36 original + 7 active restaurant walks)");
  assert.ok(routes.every(route => route.id && route.title && route.category && route.description));
  assert.ok(routes.every(route => route.stops.length >= 2));
  assert.ok(routes.every(route => route.stops.every(stop => Number.isFinite(stop.point[0]) && Number.isFinite(stop.point[1]))));
  assert.ok(routes.every(route => route.stops.every(stop => stop.point[0] !== 0 && stop.point[1] !== 0)));

  const cannoli = routes.find(route => route.id === "cannoli-showdown");
  assert.deepEqual(cannoli.stops.map(stop => stop.name), ["Mike's Pastry", "Modern Pastry", "Bova's Bakery"]);
  assert.ok(cannoli.path.length > cannoli.stops.length);
  assert.deepEqual(cannoli.path[0], [42.36416, -71.05419]);
  assert.equal(routes.find(route => route.id === "market-to-harbor").category, "Waterfront");
  assert.equal(routes.find(route => route.id === "arboretum-winter-walk").category, "Nature");
  assert.equal(routes.find(route => route.id === "chinatown-dessert-run").category, "Food");
});

test("loads routes through the replaceable fetch boundary", async () => {
  const payload = { plans: [{
    slug: "test-walk", name: "Test Walk", neighborhood: "Boston", status: "active",
    stops: [
      { name: "Second", lat: 42.2, lng: -71.2, order: 2 },
      { name: "First", lat: 42.1, lng: -71.1, order: 1 },
    ],
  }] };
  const calls = [];
  const { routes } = await loadRoutes({ fetcher: async (...args) => {
    calls.push(args);
    return { ok: true, json: async () => payload };
  } });

  assert.equal(calls[0][0], "/routes.json");
  assert.deepEqual(routes[0].stops.map(stop => stop.name), ["First", "Second"]);
});

// B2 (review of pass 5): a past walk said its walk was "no longer in Routable" when that wasn't known, or wasn't so.
test("a walk you took is only called gone when it is: the walks have loaded, and it was a catalogue walk or one you saved", async () => {
  const stops = [{ name: "First", lat: 42.1, lng: -71.1 }, { name: "Second", lat: 42.2, lng: -71.2 }];
  const payload = { plans: [
    { slug: "harbor-loop", name: "Harbor Loop", status: "active", stops },
    { slug: "holiday-market", name: "Holiday Market", status: "seasonal", season: { start: "2000-11-06", end: "2000-12-27" }, stops },
  ] };
  const { routes, ids } = await loadRoutes({ fetcher: async () => ({ ok: true, json: async () => payload }) });
  assert.deepEqual(routes.map(route => route.id), ["harbor-loop"]); // out of season: not shown now

  for (const id of ["retired-walk", "custom:1"]) {
    assert.equal(walkIsGone(id, ids), true, id);
    assert.equal(walkIsGone(id, null), false, `${id}, before the walks have loaded`);
  }
  // one that's out of season comes back; a friend's (saved and then let go, too), a link's or a friends walk, or a
  // suggestion, isn't ours to call gone
  for (const id of ["holiday-market", "saved:8a6f", "share:8a6f", "preview:8a6f", "lobby:8a6f", "logged:8a6f"]) assert.equal(walkIsGone(id, ids), false, id);
});

test("filters disabled route categories without changing the source list", () => {
  const routes = [
    { id: "food", category: "Food" },
    { id: "nature", category: "Nature" },
    { id: "water", category: "Waterfront" },
  ];

  assert.deepEqual(filterRoutesByCategory(routes, ["Nature"]).map(route => route.id), ["food", "water"]);
  assert.equal(routes.length, 3);
});

test("shows all visible routes until one route is selected", () => {
  const routes = [
    { id: "food", path: [[1, 1]] },
    { id: "nature", path: [[2, 2]] },
  ];
  const calculated = { nature: { path: [[3, 3]], legs: [{ minutes: 5 }] } };

  assert.deepEqual(routesForMap(routes, null).map(route => route.id), ["food", "nature"]);
  assert.deepEqual(routesForMap(routes, "nature", calculated), [{
    id: "nature", path: [[3, 3]], legs: [{ minutes: 5 }],
  }]);
});

test("does not turn missing coordinates into a route through zero zero", () => {
  const routes = normalizeRoutePayload({ plans: [{
    id: "missing-point",
    stops: [
      { name: "Missing", latitude: null, longitude: null, order: 1 },
      { name: "First", latitude: 42.35, longitude: -71.06, order: 2 },
      { name: "Second", latitude: 42.36, longitude: -71.07, order: 3 },
    ],
  }] });

  assert.deepEqual(routes[0].path, [[42.35, -71.06], [42.36, -71.07]]);
});

test("normalizes GeoJSON road geometry from longitude latitude order", () => {
  const routes = normalizeRoutePayload({ plans: [{
    id: "road-following",
    stops: [
      { name: "First", lat: 42.35, lng: -71.06 },
      { name: "Second", lat: 42.36, lng: -71.07 },
    ],
    route: { type: "LineString", coordinates: [
      [-71.06, 42.35], [-71.065, 42.352], [-71.07, 42.36],
    ] },
  }] });

  assert.deepEqual(routes[0].path, [
    [42.35, -71.06], [42.352, -71.065], [42.36, -71.07],
  ]);
});

test("a market's last day is the last day of every walk that goes there", async () => {
  // The Holiday Market at Snowport: 6 November to 27 December 2026 (bostonseaport.xyz/places/the-holiday-market, read 24 December).
  // "Tea Party to Snowport" had no season, so it would have gone on sending people to a market that's gone.
  const payload = JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8"));
  const market = payload.plans.flatMap(plan => plan.stops).find(stop => stop.name === "Snowport Holiday Market").placeId;
  const there = day => normalizeRoutePayload(payload, new Date(day)).filter(walk => walk.stops.some(stop => stop.placeId === market)).map(walk => walk.id);
  assert.ok(there("2026-12-27T17:00:00Z").includes("tea-party-to-snowport"), "on its last day the walk is still there");
  assert.deepEqual(there("2026-12-28T17:00:00Z"), [], "the day after, no walk goes there");
  assert.deepEqual(there("2026-11-05T17:00:00Z"), [], "nor before it opens");
});

test("a seasonal walk shows only inside its season; no known start keeps it hidden", () => {
  const stops = [{ name: "A", lat: 42.35, lng: -71.06, order: 1 }, { name: "B", lat: 42.36, lng: -71.05, order: 2 }];
  const plans = [
    { slug: "lights", status: "seasonal", season: { start: "2026-12-03", end: "2027-01-03" }, stops },
    { slug: "rink", status: "seasonal", season: { start: null, end: "2027-03-07" }, stops },
    { slug: "soon", status: "coming_soon", season: { start: "2026-12-01", end: "2026-12-31" }, stops },
  ];
  const ids = day => normalizeRoutePayload({ plans }, new Date(day)).map(route => route.id);
  assert.deepEqual(ids("2026-12-10T17:00:00Z"), ["lights"]);
  assert.deepEqual(ids("2026-12-03T05:00:00Z"), ["lights"], "starts on its first day, Boston time");
  assert.deepEqual(ids("2026-12-03T04:00:00Z"), [], "11 pm Dec 2 in Boston is still before the season");
  assert.deepEqual(ids("2027-01-04T17:00:00Z"), [], "over after its last day");
});
