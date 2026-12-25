// Walks from our own list of places, where the walks we made ourselves give fewer than three. Every place here is invented.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hoursUnknownAt } from "./availability.mjs";
import { LIT } from "./daylight.mjs";
import { calculateScore, DEFAULTS } from "./itinerary.mjs";
import { placesFrom, walksFromStart } from "./itinerary-data.mjs";
import { addMore, listInput, moreWalks, pickNear, POLICIES, sayOf, thirdMore } from "./more-walks.mjs";
import { ourId } from "./open-places.mjs";
import { normalizeRoutePayload } from "./routes.mjs";
import { buildSuggestData } from "./suggest-data.mjs";
import { walkMinutes } from "./suggest.mjs";

const day = new Date("2027-01-16T16:00:00Z"), evening = new Date("2027-01-16T00:00:00Z"); // Saturday 11 am and Friday 7 pm in Boston
const data = buildSuggestData(normalizeRoutePayload(JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url), "utf8")), day));
const common = { point: [42.355, -71.0655] }, corner = { point: [42.3001, -71.0597] }; // the Common has walks of ours; Fields Corner has none
const daily = (open, close) => ({ periods: [0, 1, 2, 3, 4, 5, 6].map(d => ({ open: { day: d, hour: open, minute: 0 }, close: { day: d, hour: close, minute: 0 } })) });
const USUAL = { restaurant: daily(11, 22), cafe: daily(7, 17), bakery: daily(7, 17), ice_cream_shop: daily(12, 22), book_store: daily(11, 18) };
const KIND = { // as scripts/places/kinds.mjs writes them: what the kind can't say is missing
  restaurant: { nature: 0, food: .8, culture: .3, cost: 18, visitTime: 50 }, cafe: { nature: 0, food: .8, culture: .3, cost: 8, visitTime: 25 }, bakery: { nature: 0, food: .9, culture: .3, cost: 7, visitTime: 15 },
  ice_cream_shop: { nature: 0, food: .8, culture: .2, cost: 7, visitTime: 15 }, book_store: { nature: 0, food: 0, culture: .8, shopping: .9, cost: 0, visitTime: 30 }, library: { architecture: .5, nature: 0, food: 0, culture: .8, cost: 0, visitTime: 25 },
  park: { architecture: .2, nature: .7, food: 0, culture: .1, cost: 0, visitTime: 20 }, museum: { architecture: .5, nature: 0, food: 0, culture: .9, visitTime: 60 },
};
const TYPES = Object.keys(KIND);
let last = 0;
const spot = (type, north = 0, east = 0, more = {}) => { const n = ++last; return { placeId: ourId(n), name: `${type} ${n}`, lat: corner.point[0] + north / 111_195, lng: corner.point[1] + east / 82_300, primaryType: type, kind: type, say: type, trust: "checked",
  access: "walk-in", needsEvent: false, vague: false, hours: null, usual: USUAL[type] ?? null, facts: KIND[type], guess: Object.keys(KIND[type]), ...more }; };
const listOf = places => ({ places, byId: new Map(places.map(place => [place.placeId, place])), own: new Map() });
const random = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** A made-up quarter: count places up to so many meters from the corner. */
const quarter = (seed, count = 60, reach = 1500) => { const rand = random(seed); return listOf(Array.from({ length: count }, () => spot(TYPES[Math.floor(rand() * TYPES.length)], (rand() - .5) * 2 * reach, (rand() - .5) * 2 * reach))); };
const typeOf = (list, stop) => list.byId.get(stop.placeId)?.primaryType;
const count = (list, walk, ...types) => walk.stops.filter(stop => types.includes(typeOf(list, stop))).length;

test("without our list, and wherever ours give three already, the walks are the app's own, stop for stop", () => {
  const list = quarter(1);
  for (const when of [day, evening]) for (const start of [common, corner, { point: [42.3467, -71.0972] }]) for (const today of [{}, { minutes: 180, budget: 50 }, { mood: "nature" }]) {
    const own = walksFromStart(start, data, when, { today });
    assert.deepEqual(moreWalks(start, data, when, { today }, null, "preview"), own, "no list");
    assert.deepEqual(moreWalks(start, data, when, { today }, list, "off"), own, "switched off");
    if (own.length === 3) assert.deepEqual(moreWalks(start, data, when, { today }, list, "preview"), own, "three already");
  }
  assert.equal(walksFromStart(common, data, day).length, 3);
  assert.equal(walksFromStart(corner, data, day).length, 0);
});

test("where we have no walks, three from our own list: from the door, within every limit, and said to be put together", () => {
  const list = quarter(2), walks = moreWalks(corner, data, day, {}, list, "checked");
  assert.equal(walks.length, 3);
  for (const walk of walks) {
    assert.ok(walk.fromList, "nobody has walked it");
    assert.ok(walk.stops.length >= 2 && walk.cost <= 20 && walk.durationMin <= 120 && walk.walkMin <= 60, JSON.stringify([walk.cost, walk.durationMin, walk.walkMin]));
    assert.ok(walk.stops.every(stop => stop.walkMin <= 20 && list.byId.has(stop.placeId)));
    assert.equal(walk.stops[0].walkMin, walkMinutes(...corner.point, walk.stops[0].lat, walk.stops[0].lng));
  }
});

test("where ours give one or two, they stay first as they are, and the list only fills what's left, with other places", () => {
  let mixed = 0;
  for (let i = 0; i < 40; i++) {
    const start = { point: [42.3040 + i % 8 * .0025, -71.1200 + Math.floor(i / 8) * .0025] }, when = new Date("2027-01-16T18:00:00Z"), own = walksFromStart(start, data, when), list = quarter(200 + i, 80);
    for (const place of list.places) { place.lat += start.point[0] - corner.point[0]; place.lng += start.point[1] - corner.point[1]; }
    const walks = moreWalks(start, data, when, {}, list, "preview");
    assert.deepEqual(walks.slice(0, own.length), own);
    if (!own.length || own.length === 3) continue;
    mixed += 1;
    assert.equal(walks.length, 3);
    const ours = own.flatMap(walk => walk.stops.map(stop => stop.placeId)), added = walks.slice(own.length);
    assert.ok(added.every(walk => walk.fromList && walk.stops.every(stop => !ours.includes(stop.placeId))));
  }
  assert.ok(mixed > 3, `there are such corners (${mixed})`);
});

test("only places that may be suggested: with the switch at checked, somewhere two sources agree on isn't one", () => {
  const list = quarter(3); for (const place of list.places) place.trust = "confirmed";
  assert.deepEqual(moreWalks(corner, data, day, {}, list, "checked"), []);
  assert.equal(moreWalks(corner, data, day, {}, list, "preview").length, 3);
  for (const place of list.places) place.access = "outside";
  assert.deepEqual(moreWalks(corner, data, day, {}, list, "preview"), [], "a building to look at from the street is no stop");
});

test("a place that's closed on that day isn't in a walk for it, and is again the day after", () => {
  const list = quarter(5), open = moreWalks(corner, data, day, {}, list, "preview"), names = walks => new Set(walks.flatMap(walk => walk.stops.map(stop => stop.placeId)));
  const [shut] = names(open), closing = listOf(list.places.map(place => place.placeId === shut ? { ...place, closed: [["2027-01-10", "2027-01-16"]] } : place));
  assert.equal(names(moreWalks(corner, data, day, {}, closing, "preview")).has(shut), false, "Saturday the 16th is its last day");
  assert.deepEqual(names(moreWalks(corner, data, new Date("2027-01-23T16:00:00Z"), {}, closing, "preview")), names(moreWalks(corner, data, new Date("2027-01-23T16:00:00Z"), {}, list, "preview")));
});

test("after dark no walk from the list goes to a park, and our own walks are what they were", () => {
  const list = quarter(9), late = new Date("2027-01-15T23:30:00Z"), parks = walks => walks.flatMap(walk => walk.stops).filter(stop => typeOf(list, stop) === "park").length; // a Friday, 6:30 pm, two hours after sunset
  const noon = moreWalks(corner, data, new Date("2027-01-15T17:00:00Z"), {}, list, "preview"), dark = moreWalks(corner, data, late, { today: { budget: 60 } }, list, "preview");
  assert.ok(parks(noon) > 0, "by day there are parks in them"); assert.ok(dark.length > 0); assert.equal(parks(dark), 0);
  assert.deepEqual(moreWalks(common, data, late, {}, list, "preview").slice(0, walksFromStart(common, data, late).length), walksFromStart(common, data, late), "ours, with a park till nine where they had one");
});

test("nor to a square or a park whose hours say it's open, unless somebody has said that one is fine after dark", () => {
  const late = new Date("2027-01-15T23:30:00Z"), square = spot("park", 150, 0, { primaryType: "plaza", kind: "square", usual: null }), open = spot("park", 200, 80, { usual: null, hours: daily(6, 23) });
  const list = listOf([spot("restaurant", 100, 0), spot("library", -120, 60, { usual: null, hours: daily(9, 21) }), square, open]), stops = when => new Set(moreWalks(corner, data, when, { today: { budget: 60 } }, list, "preview").flatMap(walk => walk.stops.map(stop => stop.placeId)));
  const noon = stops(new Date("2027-01-15T17:00:00Z")), dark = stops(late);
  assert.ok(noon.has(square.placeId) && noon.has(open.placeId)); assert.ok(dark.size > 0 && !dark.has(square.placeId) && !dark.has(open.placeId));
  LIT.add(square.placeId);
  try { const lit = stops(late); assert.ok(lit.has(square.placeId) && !lit.has(open.placeId)); } finally { LIT.delete(square.placeId); }
});

test("in one walk one meal, one café or something sweet, and one library; two of each to eat if you asked for food", () => {
  let two = 0;
  for (let seed = 10; seed < 30; seed++) {
    const list = quarter(seed);
    for (const walk of moreWalks(corner, data, day, { today: { minutes: 240, budget: Infinity } }, list, "preview")) {
      assert.ok(count(list, walk, "restaurant") <= 1 && count(list, walk, "cafe", "bakery", "ice_cream_shop") <= 1 && count(list, walk, "library") <= 1, walk.stops.map(stop => typeOf(list, stop)).join());
    }
    for (const walk of moreWalks(corner, data, day, { today: { minutes: 240, budget: Infinity, mood: "food" } }, list, "preview")) {
      assert.ok(count(list, walk, "restaurant") <= 2 && count(list, walk, "cafe", "bakery", "ice_cream_shop") <= 2);
      if (count(list, walk, "restaurant") === 2 || count(list, walk, "cafe", "bakery", "ice_cream_shop") === 2) two += 1;
    }
  }
  assert.ok(two > 0, "a food walk still can");
});

test("of an evening nothing is earned by something sweet straight before dinner; coffee before lunch still is", () => {
  const list = listOf([spot("ice_cream_shop", 100), spot("restaurant", 200, 0)]), order = (when, list) => moreWalks(corner, data, when, { today: { budget: 40 } }, list, "preview")[0].stops.map(stop => typeOf(list, stop));
  assert.deepEqual(order(evening, list), ["restaurant", "ice_cream_shop"], "though the ice cream is nearer");
  assert.deepEqual(order(day, listOf([spot("cafe", 100), spot("restaurant", 200, 0)])), ["cafe", "restaurant"]);
});

test("no place in two of the three, where that can be helped; where it can't, one may be", () => {
  let apart = 0;
  for (let seed = 40; seed < 60; seed++) {
    const walks = moreWalks(corner, data, day, {}, quarter(seed), "preview"), ids = walks.flatMap(walk => walk.stops.map(stop => stop.placeId));
    if (walks.length === 3 && new Set(ids).size === ids.length) apart += 1;
  }
  assert.equal(apart, 20);
  const few = moreWalks(corner, data, day, {}, listOf([spot("park", 200), spot("library", 300, 100), spot("bakery", 250, -100), spot("book_store", 100, 200)]), "preview");
  assert.equal(few.length, 3);
});

test("hours nobody told us are never passed off as open: a usual hour only rules a stop out", () => {
  const list = quarter(5);
  for (const when of [day, evening]) for (const walk of moreWalks(corner, data, when, { today: { budget: 50 } }, list, "preview")) {
    for (const stop of walk.stops) assert.equal(stop.status, "unknown", stop.name);
    const named = walk.stops.filter(stop => typeOf(list, stop) !== "park");
    if (named.length) for (const stop of named) assert.match(walk.check, new RegExp(`We don’t know the hours at .*${stop.name}`));
    assert.doesNotMatch(walk.why, /open/i);
    if (when === evening) assert.equal(count(list, walk, "bakery", "cafe", "book_store"), 0, "shut by seven, as such places are");
  }
  const open = listOf([spot("bakery", 100, 0, { hours: daily(6, 20) }), spot("park", 200)]);
  assert.equal(moreWalks(corner, data, day, {}, open, "preview")[0].stops.find(stop => typeOf(open, stop) === "bakery").status, "open", "but hours somebody has given us count");
});

test("a price nobody knows is never within a budget, ours or yours", () => {
  const list = listOf([spot("museum", 100), spot("park", 200), spot("library", 300)]);
  for (const today of [{}, { budget: 0 }, { budget: 50 }, { budget: Infinity }]) for (const walk of moreWalks(corner, data, day, { today }, list, "preview")) assert.equal(count(list, walk, "museum"), 0);
});

test("what you'd spend is never raised on your behalf; asked for by name, our own guess of an evening is $30, and one you set stays as you set it", () => {
  const list = listOf([spot("restaurant", 100, 0, { facts: { ...KIND.restaurant, cost: 26 } }), spot("library", 200, 0, { usual: null, hours: daily(6, 23) })]), eats = (when, today, policies = Object.keys(POLICIES)) => moreWalks(corner, data, when, { today }, list, "preview", policies).some(walk => count(list, walk, "restaurant"));
  assert.equal(eats(evening, {}, undefined), true);
  assert.equal(moreWalks(corner, data, evening, {}, list, "preview").some(walk => count(list, walk, "restaurant")), false, "unasked: $20, as everywhere");
  assert.equal(eats(evening, { budget: 20 }), false);
  assert.equal(eats(day, {}), false);
});

test("each rule has a name and can be left out by itself", () => {
  assert.deepEqual(Object.keys(POLICIES), ["near", "once", "sweetLast", "apart", "evening"]);
  const list = quarter(12), wants = { today: { minutes: 240, budget: Infinity } }, all = Object.keys(POLICIES);
  const two = policies => moreWalks(corner, data, day, wants, list, "preview", policies).some(walk => count(list, walk, "restaurant") > 1 || count(list, walk, "cafe", "bakery", "ice_cream_shop") > 1);
  assert.equal(two(all), false);
  assert.equal(two(all.filter(name => name !== "once")), true);
});

test("the forty: liked and near, no more than twelve of a kind, and three parts of one park are one place", () => {
  const list = quarter(7, 400, 1500), { places, facts } = listInput(list.places), all = placesFrom(corner, places, day, facts, { horizon: 120 }).filter(place => place.isOpen), forty = pickNear(all, DEFAULTS.preferences);
  assert.equal(forty.length, 40);
  const kinds = Object.values(Object.groupBy(forty, place => place.category)).map(group => group.length);
  assert.ok(Math.max(...kinds) <= 12, kinds.join());
  assert.ok(forty.every(place => place.fromStart <= 20), "twenty minutes is plenty here");
  const same = place => all.filter(other => other.category === place.category && calculateScore(other, DEFAULTS.preferences) === calculateScore(place, DEFAULTS.preferences));
  for (const place of forty) for (const other of same(place)) assert.ok(forty.includes(other) || other.fromStart >= place.fromStart, "of two you'd like as much, the nearer");
  const parks = [0, 1, 2].map(i => ({ ...all[0], id: `park${i}`, name: "Ronan  Park" }));
  assert.equal(pickNear([...parks, ...all.slice(1, 5)], DEFAULTS.preferences).filter(place => /Ronan/.test(place.name)).length, 1);
});

test("where little is near it looks further, up to forty-five minutes", () => {
  const far = listOf(Array.from({ length: 30 }, (_, i) => spot(TYPES[i % TYPES.length], 1900 + i))), { places, facts } = listInput(far.places);
  const all = placesFrom(corner, places, day, facts, { horizon: 240 }).filter(place => place.isOpen);
  assert.ok(all.every(place => place.fromStart > 20 && place.fromStart <= 45));
  assert.ok(pickNear(all, DEFAULTS.preferences).length > 10);
});

test("the same answer whatever order the list arrives in", () => {
  const list = quarter(9), back = listOf([...list.places].reverse());
  assert.deepEqual(moreWalks(corner, data, day, {}, back, "preview"), moreWalks(corner, data, day, {}, list, "preview"));
});

test("a place you start from is your first stop, whether it's ours, on the list or only a point", () => {
  const list = quarter(6), first = list.places.find(place => place.primaryType === "library"), [walk] = moreWalks({ placeId: first.placeId, name: first.name, point: [first.lat, first.lng] }, data, day, {}, list, "preview");
  assert.ok(walk.stops.every(stop => stop.placeId !== first.placeId), "it isn't offered back");
  assert.equal(count(list, walk, "library"), 0, "one library, and you've chosen it");
  assert.ok(walk.durationMin >= 25 + 15, "its visit counts");
});

test("a third stop, and one more for a walk that has some, where our own places have too few", () => {
  const list = quarter(8), [a, b] = [list.places.find(place => place.primaryType === "bakery"), list.places.find(place => place.primaryType === "park")].map(place => ({ placeId: place.placeId, name: place.name, point: [place.lat, place.lng] }));
  const thirds = thirdMore(a, b, data, day, {}, list, "preview");
  assert.equal(thirds.length, 3);
  assert.ok(thirds.every(stop => ![a.placeId, b.placeId].includes(stop.placeId) && !["bakery", "cafe", "ice_cream_shop"].includes(typeOf(list, stop)) && stop.walkMin <= 15));
  assert.ok(thirds.every(stop => /hours unknown/.test(stop.reason) || typeOf(list, stop) === "park"));
  const more = addMore([a, b], data, day, {}, list, "preview");
  assert.ok(more.length >= 3 && more.every(({ place }) => list.byId.has(place.placeId)));
  assert.ok([...thirds, ...more].every(({ reason }) => !/we haven’t been there/.test(reason)), "a person has checked these");
  for (const place of list.places) place.trust = "confirmed";
  assert.ok([...thirdMore(a, b, data, day, {}, list, "preview"), ...addMore([a, b], data, day, {}, list, "preview")].every(({ reason }) => /we haven’t been there$/.test(reason)));
  assert.deepEqual(addMore([a, b], data, day, {}, null, "preview"), []);
});

test("one of our own that's on the list too is offered once, as ours", () => {
  const twin = data.places.find(place => place.name === "Public Garden"), list = listOf([spot("park", 0, 0, { lat: twin.lat, lng: twin.lng })]); list.own.set(twin.placeId, list.places[0].placeId);
  assert.ok(!listInput(list.places, { taken: list.own }).places.length);
});

test("somewhere found through Google that's on the list too isn't offered back as the first stop", () => {
  const library = spot("library", 0, 0, { name: "Fields Corner Library" }), list = listOf([library, ...quarter(14).places]);
  for (const name of ["Fields Corner Library", "Boston Public Library – Fields Corner"]) {
    const walks = moreWalks({ placeId: "google-id", name, point: [library.lat + .0001, library.lng] }, data, day, {}, list, "preview");
    assert.equal(walks.length, 3);
    assert.ok(walks.every(walk => walk.stops.every(stop => stop.placeId !== library.placeId)), name);
  }
  assert.ok(moreWalks({ name: "your location", point: [library.lat, library.lng] }, data, day, {}, list, "preview").some(walk => walk.stops.some(stop => stop.placeId === library.placeId)), "standing beside it, it's a fine first stop");
});

test("a name nobody has heard says what sort of place it is, unless it says so itself", () => {
  const say = (name, say) => sayOf({ name, say });
  assert.deepEqual([say("Bambu", "Bubble tea"), say("Fields Corner Library", "Library"), say("One Family Diner", "Breakfast and lunch"), say("Sweet Teez Bakery", "Bakery"), sayOf(null)], ["Bubble tea", null, "Breakfast and lunch", null, null]);
  assert.equal(hoursUnknownAt([]), null);
  assert.equal(hoursUnknownAt(["A", "B", "C"]), "We don’t know the hours at A, B or C");
});

test("300 starts in made-up quarters: every limit kept, whatever was asked", () => {
  const rand = random(77);
  for (let i = 0; i < 300; i++) {
    const list = quarter(1000 + i % 12, 20 + Math.floor(rand() * 120), 700 + rand() * 1500), start = { point: [corner.point[0] + (rand() - .5) * .02, corner.point[1] + (rand() - .5) * .02] };
    const today = { minutes: [60, 120, 180, 240, null][Math.floor(rand() * 5)], budget: [0, 20, 50, null][Math.floor(rand() * 4)], company: [null, "family", "date"][Math.floor(rand() * 3)] }, when = rand() < .5 ? day : evening;
    const saved = { likes: rand() < .5 ? [] : ["nature", "food"], walking: ["short", "usual", "long"][Math.floor(rand() * 3)], pace: "usual" }, limits = { short: [30, 12], usual: [60, 20], long: [90, 40] }[saved.walking];
    for (const walk of moreWalks(start, data, when, { saved, today }, list, "preview")) {
      assert.ok(walk.durationMin <= (today.minutes ?? 120) && walk.cost <= (today.budget ?? 20) && walk.walkMin <= limits[0] && walk.stops.every(stop => stop.walkMin <= limits[1]), `start ${i}`);
      assert.equal(new Set(walk.stops.map(stop => stop.placeId)).size, walk.stops.length);
    }
  }
});
