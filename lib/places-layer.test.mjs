import assert from "node:assert/strict";
import test from "node:test";
import { clearOf, FIRST_LEVEL, project } from "../app/map-math.js";
import { around, GAP, kindGroup, layerPlaces, listOf, NAMES_FROM, spotsFor, wholeNames } from "./places-layer.mjs";

// A made-up city: places on a jittered grid, always the same ones. Every fifth is something other than food.
const seeded = seed => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const KINDS = ["restaurant", "cafe", "restaurant", "bar", "museum", "restaurant", "bakery", "restaurant", "pizza_restaurant", "park"];
function city(count = 900, seed = 7) {
  const random = seeded(seed);
  return Array.from({ length: count }, (_, i) => ({ placeId: `otw_made${String(i).padStart(16, "0")}`, name: `Made-up place ${i}`, lat: 42.30 + random() * .06, lng: -71.10 + random() * .06,
    primaryType: KINDS[i % KINDS.length], trust: "confirmed", facts: {}, guess: [] }));
}
const px = (place, level) => project(place.point, level);
const apart = (a, b, level) => { const [x1, y1] = px(a, level), [x2, y2] = px(b, level); return Math.hypot(x1 - x2, y1 - y2); };

test("one place known by two ids is one place on the map, and ours is the one with our position", () => {
  const curated = [{ placeId: "ChIJone", name: "Fields Corner Library", lat: 42.1, lng: -71.1, primaryType: "library", hours: { periods: [] } }];
  const open = { places: [{ placeId: "otw_library00000000001", name: "Fields Corner Library", lat: 42.3, lng: -71.06, primaryType: "library", trust: "checked", facts: {}, guess: [] }], own: new Map([["ChIJone", "otw_library00000000001"]]) };
  const [only, ...rest] = layerPlaces(curated, open);
  assert.equal(rest.length, 0);
  assert.equal(only.placeId, "ChIJone", "the id its walks go by, so it's the same stop everywhere");
  assert.deepEqual(only.point, [42.3, -71.06]);
  assert.equal(only.trust, "walks");
  assert.ok(only.keys.includes("otw_library00000000001"));
  assert.deepEqual(layerPlaces(curated, null).map(place => place.placeId), ["ChIJone"], "without our list, the places of our own walks");
  assert.deepEqual(layerPlaces(curated, null, new Map(), { ownMap: true }), [], "not on a map of our own: where Google says it is may not be drawn there");
  assert.deepEqual(layerPlaces(curated, open, new Map(), { ownMap: true }).map(place => place.point), layerPlaces(curated, open).map(place => place.point), "our list knows where it is");
});

test("a place we don't send people to isn't offered on the map either", () => {
  assert.deepEqual(layerPlaces([{ placeId: "ChIJgate", name: "A gate", lat: 42.3, lng: -71, primaryType: null }], null, new Map([["ChIJgate", null]])), []);
});

test("a place that's on our list only for where it is comes with the walk that has it, or not at all", () => {
  const listed = { placeId: "otw_listed0000000000001", name: "Tea Party", lat: 42.35, lng: -71.05, primaryType: "museum", trust: "listed", facts: {}, guess: [] }, open = { places: [listed], own: new Map([["ChIJtea", listed.placeId]]) };
  assert.deepEqual(layerPlaces([], open), []);
  assert.deepEqual(layerPlaces([{ placeId: "ChIJtea", name: "Tea Party", lat: 1, lng: 2, primaryType: "museum" }], open).map(place => place.point), [[42.35, -71.05]]);
});

test("the same pins whatever order the list came in", () => {
  const places = layerPlaces([], { places: city(), own: new Map() }), turned = layerPlaces([], { places: city().reverse(), own: new Map() });
  for (const zoom of [14, 15.7, 17]) assert.deepEqual(spotsFor(places, zoom).map(spot => spot.placeId), spotsFor(turned, zoom).map(spot => spot.placeId));
});

test("pins keep their distance at every zoom, and names never lie over a pin or another name", () => {
  const places = layerPlaces([], { places: city(), own: new Map() });
  for (let level = FIRST_LEVEL; level <= 19; level++) {
    const spots = spotsFor(places, level);
    assert.ok(spots.length > 5, `level ${level}: ${spots.length}`);
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
      if (Math.abs(spots[i].point[0] - spots[j].point[0]) > .02) continue;
      const far = apart(spots[i], spots[j], level);
      assert.ok(far >= GAP[level] - 1e-6, `level ${level}: ${far} px`);
      if (!spots[i].named) continue;
      const [x, y] = px(spots[i], level), [ox, oy] = px(spots[j], level);
      const over = ox + 14 > x + 16 && ox - 14 < x + 16 + spots[i].wide && Math.abs(oy - y) < 22;
      assert.ok(!over, `level ${level}: ${spots[i].name} lies over ${spots[j].name}`);
    }
  }
});

test("zooming in only ever adds places", () => {
  const places = layerPlaces([], { places: city(), own: new Map() });
  let before = [];
  for (let level = FIRST_LEVEL; level <= 19; level++) {
    const now = new Set(spotsFor(places, level).map(spot => spot.placeId));
    assert.ok(before.every(id => now.has(id)), `level ${level} lost one`);
    before = [...now];
  }
  assert.ok(before.length > places.length * .9, `close in, nearly every place has its pin: ${before.length} of ${places.length}`);
});

test("too far out there's nothing to tap, and the list says so", () => {
  const places = layerPlaces([], { places: city(), own: new Map() });
  assert.deepEqual(spotsFor(places, FIRST_LEVEL - .1), []);
  assert.ok(spotsFor(places, NAMES_FROM - .1).every(spot => !spot.named));
});

test("a phone's screen never fills with pins, in the densest streets either", () => {
  const dense = city(1500, 3).map(place => ({ ...place, lat: 42.35 + (place.lat - 42.30) / 3.5, lng: -71.06 + (place.lng + 71.10) / 3.5 })); // twelve times as dense as the city
  const places = layerPlaces([], { places: dense, own: new Map() });
  for (const zoom of [14, 15, 16, 17]) {
    const seen = listOf(spotsFor(places, zoom), { view: { center: [42.35, -71.06], zoom, width: 390, height: 420 } });
    assert.ok(seen.length >= 1 && seen.length <= 32, `zoom ${zoom}: ${seen.length} on the screen`); // with the real list the most is 23, in the North End, and 4 to 9 on average (24 Dec 2026)
  }
});

test("where there's room for one, something other than food goes first, and what people have checked before both", () => {
  const at = [42.31, -71.06], here = (id, primaryType, trust = "confirmed") => ({ placeId: `otw_${id.padStart(20, "0")}`, name: id, lat: at[0], lng: at[1], primaryType, trust, facts: {}, guess: [] });
  const first = list => spotsFor(layerPlaces([], { places: list, own: new Map() }), 15)[0].name;
  assert.equal(first([here("a pizza", "pizza_restaurant"), here("b library", "library")]), "b library");
  assert.equal(first([here("a library", "library"), here("b pizza", "pizza_restaurant", "checked")]), "b pizza");
});

test("the stops of your walk have the map first: no pin on top of one, none for a place that's already in it", () => {
  const places = layerPlaces([], { places: city(), own: new Map([["ChIJx", city()[4].placeId]]) }), all = spotsFor(places, 16), taken = all[10];
  const left = spotsFor(places, 16, [{ placeId: taken.placeId, point: taken.point }]);
  assert.ok(!left.some(spot => spot.placeId === taken.placeId));
  assert.ok(left.every(spot => apart(spot, taken, 16) >= 34));
  const ids = left.map(spot => spot.placeId), before = all.map(spot => spot.placeId);
  assert.deepEqual(ids, before.filter(id => ids.includes(id)), "the others stay as they were");
  assert.ok(before.length - ids.length < 6, "and only what's in the way goes");
});

test("the same rule for the pins only a map knows of, like the stops of popular walks", () => {
  const places = layerPlaces([], { places: city(), own: new Map() }), stops = [{ placeId: "mine", point: places[3].point }];
  assert.deepEqual(clearOf(spotsFor(places, 17), stops, 17), spotsFor(places, 17, stops));
});

test("the list beside the map has the same places, the nearest to where you'd come from first", () => {
  const places = layerPlaces([], { places: city(), own: new Map() }), view = { center: [42.33, -71.07], zoom: 16, width: 390, height: 420 }, from = [42.33, -71.07];
  const list = listOf(spotsFor(places, 16), { view, from });
  assert.ok(list.length > 3);
  for (let i = 1; i < list.length; i++) assert.ok(list[i].walkMin >= list[i - 1].walkMin);
  assert.ok(list.every(spot => { const [x, y] = px(spot, 16), [cx, cy] = project(view.center, 16); return Math.abs(x - cx) <= 195 && Math.abs(y - cy) <= 210; }), "only what's on the screen");
  const half = listOf(spotsFor(places, 16), { view: { ...view, bottom: 210, left: 100 } });
  assert.ok(half.length < list.length && half.every(spot => { const [x, y] = px(spot, 16), [cx, cy] = project(view.center, 16); return y <= cy && x >= cx - 95; }), "not what the sheet or the panel covers");
});

test("every kind has a group with an icon of its own, so color is never the only sign", () => {
  assert.deepEqual(["restaurant", "bakery", "bar", "park", "library", "museum", "book_store", "performing_arts_theater", "church", null].map(type => kindGroup(type, "")),
    ["food", "food", "food", "park", "culture", "culture", "shop", "play", "sight", "other"]);
});

test("a name that would run off the side of the map waits; its pin doesn't", () => {
  const view = { center: [42.33, -71.07], zoom: 16, width: 390, height: 420 }, near = around(spotsFor(layerPlaces([], { places: city(), own: new Map() }), 16), view), whole = wholeNames(near, view);
  const [cx] = project(view.center, 16), at = spot => project(spot.point, 16)[0] - cx + 195;
  assert.equal(whole.length, near.length);
  assert.ok(near.some(spot => spot.named && at(spot) < 390 && at(spot) + 16 + spot.wide > 390), "some would have");
  assert.ok(whole.every(spot => !spot.named || at(spot) >= 390 || at(spot) + 16 + spot.wide <= 390));
  assert.ok(whole.some(spot => spot.named), "and the others are there");
});

test("a name waits, too, where a stop of your walk would stand on it, or something lies on its pin", () => {
  const view = { center: [42.33, -71.07], zoom: 17, width: 390, height: 600 }, spot = { point: [42.33, -71.07], named: true, wide: 90, name: "Made-up Bakery" }; // its pin in the middle, its name to the right
  const right = px => [42.33, -71.07 + px / (256 * 2 ** 17 / 360)], named = (stops, over) => wholeNames([spot], { ...view, over }, stops)[0].named;
  assert.equal(named([]), true);
  assert.equal(named([{ point: right(60) }]), false, "in the middle of its name");
  assert.equal(named([{ point: right(-60) }]), true, "on its other side"); assert.equal(named([{ point: right(160) }]), true, "past its end");
  assert.equal(named([], [{ left: 150, top: 280, right: 240, bottom: 324 }]), false, "under the switch"); assert.equal(named([], [{ left: 12, top: 64, right: 106, bottom: 108 }]), true);
});
