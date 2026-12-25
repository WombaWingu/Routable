import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { placeIconFor } from "./map-style.mjs";
import { fetchPlacePhoto, fetchPlaceProfile, fetchPlaceType, googlePlaceLink } from "./place-profile.mjs";
import { closedOn, isOurs, lightPoint, loadOpenPlaces, mayRecommend, ourId, ourNamed, ourOwn, ourProfile, ownPoint, readPlaces } from "./open-places.mjs";
import { groupOf } from "./suggest.mjs";
import { KINDS } from "../scripts/places/kinds.mjs";

const BAKERY = ourId(1), LIBRARY = ourId(2), STAGE = ourId(3), LISTED = ourId(4);
const FILE = { v: 2, built: "2026-12-24", credits: ["Made up"], kinds: {
  bakery: { type: "bakery", say: "Bakery", access: "walk-in", facts: { food: 0.6, cost: 7, visitTime: 20 } },
  library: { type: "library", access: "walk-in", facts: { culture: 0.6, cost: 0, visitTime: 25 } },
  stage: { type: "performing_arts_theater", access: "event", facts: { entertainment: 1, visitTime: 120 }, event: true },
}, places: [
  [1, "Made-up Bakery", 42.3, -71.06, "bakery", "Dorchester", "confirmed", 2007, { facts: { food: 0.8 } }],
  [2, "Made-up Library", 42.301, -71.061, "library", "Dorchester", "checked", 0, { checkedOn: "2026-12-22", facts: { culture: 0.7, cost: 0, visitTime: 30 } }],
  [3, "Made-up Stage", 42.302, -71.062, "stage", "Dorchester", "confirmed", 0],
  [4, "Made-up Corner", 42.303, -71.063, "bakery", "", "listed", 0, { access: null }],
], same: { "ChIJmadeUpGoogleId0000000": 2 }, lights: { ChIJmadeUpLongStreet000000: [42.31, -71.07, "Dorchester"] } };
const answer = body => async () => ({ ok: true, json: async () => body });

test("an id says whose it is", () => {
  assert.equal(isOurs(BAKERY), true);
  assert.equal(BAKERY, "otw_bos00000000000000001", "otw_ and twenty letters or digits (docs/architecture/places.md, rule 1)");
  for (const other of ["ChIJs0kxSjWo4okR6109vVboQ64", "", null, undefined, 7]) assert.equal(isOurs(other), false);
  assert.match(ourId(123456789), /^[A-Za-z0-9_-]{20,300}$/, "the shape the database asks of a place id (20261222120000_catalogue_limits)");
});

test("a place of ours is never asked about at Google: its card, its picture and its kind come from our own list", async () => {
  await loadOpenPlaces({ fetcher: answer(FILE) }); // no window and no key here: any Google call would throw
  const card = await fetchPlaceProfile(BAKERY);
  assert.equal(card.name, "Made-up Bakery");
  assert.deepEqual(card.point, [42.3, -71.06]);
  assert.deepEqual([card.hours, card.status, card.rating, card.photos, card.reviews], [[], null, null, [], []], "what we don't know is left empty, never filled in");
  assert.deepEqual([card.ours, card.type, card.access], [true, "Bakery", "walk-in"]);
  assert.equal(readPlaces(FILE).byId.get(LIBRARY).say, "Library", "a kind with nothing to call it is called by its name");
  assert.equal(await fetchPlacePhoto(BAKERY), null);
  assert.equal(await fetchPlaceType(BAKERY), "bakery");
  await assert.rejects(fetchPlaceProfile("otw_nobodyknowsthisone01"), /No details/);
});

test("a link to Google Maps names our place by its name and never by our id", () => {
  assert.ok(!googlePlaceLink(BAKERY, "Made-up Bakery").includes("otw_"));
  assert.ok(googlePlaceLink("ChIJabc", "X").includes("place_id:ChIJabc"));
});

test("the list as the app reads it: our own position, unknown stays unknown, a guess is marked as one", () => {
  const { places, byId, credits } = readPlaces(FILE), bakery = byId.get(BAKERY), library = byId.get(LIBRARY);
  assert.equal(places.length, 4);
  assert.deepEqual([bakery.placeId, bakery.lat, bakery.lng, bakery.primaryType, bakery.kind, bakery.hours, bakery.priceLevel, bakery.since], [BAKERY, 42.3, -71.06, "bakery", "bakery", null, null, 2007]);
  assert.deepEqual(bakery.facts, { food: 0.8, cost: 7, visitTime: 20 }, "what's known of this place, over what its kind usually is");
  assert.deepEqual(bakery.guess, ["cost", "visitTime"]);
  assert.deepEqual(library.guess, [], "a person gave every number");
  assert.equal("nature" in bakery.facts, false, "nobody said how much nature: not a zero");
  assert.deepEqual([library.since, library.checkedOn, byId.get(LISTED).area, byId.get(LISTED).access], [null, "2026-12-22", null, null], "no year, no neighborhood, no word on who may go in: unknown, said as nothing");
  assert.deepEqual(credits, ["Made up"]);
  assert.throws(() => readPlaces({ v: 1, places: [] }), /version/);
});

test("who may be recommended: only what a person has looked at, unless this is a private preview; a stage never without its event", () => {
  const [bakery, library, stage, listed] = readPlaces(FILE).places;
  assert.deepEqual([bakery, library, stage, listed].map(place => mayRecommend(place, "checked")), [false, true, false, false]);
  assert.deepEqual([bakery, library, stage, listed].map(place => mayRecommend(place, "preview")), [true, true, false, false]);
  assert.deepEqual([bakery, library, stage, listed].map(place => mayRecommend(place, "off")), [false, false, false, false]);
  assert.equal(stage.needsEvent, true);
});

test("a closure we know the dates of rules a place out on those days, and only those", () => {
  const [bakery] = readPlaces({ ...FILE, places: [[1, "Made-up Bakery", 42.3, -71.06, "bakery", "Dorchester", "confirmed", 0, { closed: [["2026-12-21", "2027-01-01"], ["2027-01-11", "2027-01-11"]] }]] }).places;
  assert.deepEqual(["2026-12-20", "2026-12-21", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-11"].map(day => closedOn(bakery, day)), [null, "2027-01-01", "2027-01-01", "2027-01-01", null, "2027-01-11"]);
  assert.deepEqual([mayRecommend(bakery, "preview", "2026-12-24"), mayRecommend(bakery, "preview", "2027-01-02"), mayRecommend(bakery, "preview")], [false, true, true], "without a day, as before");
  assert.equal(closedOn(readPlaces(FILE).places[0], "2026-12-24"), null, "nothing known: never shut for that");
});

test("a green under an acre is on the map and isn't a stop until a person has checked it", () => {
  const row = (trust, extra) => [9, "Made-up Green", 42.3, -71.06, "bakery", "Dorchester", trust, 0, extra];
  const [small, checked, big] = readPlaces({ ...FILE, places: [row("confirmed", { minor: true }), row("checked", { minor: true, checkedOn: "2026-12-22" }), row("confirmed")] }).places;
  assert.deepEqual([small, checked, big].map(place => mayRecommend(place, "preview")), [false, true, true]);
  assert.equal(small.minor, true);
});

test("an id merged into another opens the other's card", async () => {
  await loadOpenPlaces({ fresh: true, fetcher: answer({ ...FILE, same: { ...FILE.same, [ourId(77)]: 1 } }) });
  assert.equal((await ourProfile(ourId(77))).name, "Made-up Bakery");
  assert.equal((await ourProfile("ChIJmadeUpGoogleId0000000")).name, "Made-up Library");
});

test("our own position for a place we know by Google's id; nothing for one we don't", () => {
  const list = readPlaces(FILE);
  assert.deepEqual(ownPoint(list, "ChIJmadeUpGoogleId0000000"), [42.301, -71.061]);
  assert.deepEqual(ownPoint(list, BAKERY), [42.3, -71.06]);
  assert.equal(ownPoint(list, "ChIJsomebodyElse"), null);
  assert.equal(ownPoint(null, "ChIJmadeUpGoogleId0000000"), null, "the list hasn't loaded: say nothing");
  // a name nobody else round Boston has, and one that two places share
  const two = readPlaces({ ...FILE, shared: [2] });
  assert.deepEqual([ourNamed(list, "the made-up BAKERY, Boston"), ourNamed(list, "Made-up Library"), ourNamed(two, "Made-up Library"), ourNamed(list, "Made-up"), ourNamed(null, "Made-up Bakery")], [BAKERY, ourId(2), null, null, null]);
  assert.deepEqual([ourOwn(list, BAKERY), ourOwn(list, "ChIJmadeUpGoogleId0000000"), ourOwn(list, "ChIJsomebodyElse"), ourOwn(list, null), ourOwn(null, BAKERY)], [BAKERY, ourId(2), null, null, null]);
  // about where a street is, for its light and for nothing else
  assert.deepEqual(lightPoint(list, "ChIJmadeUpLongStreet000000"), [42.31, -71.07]); assert.equal(ownPoint(list, "ChIJmadeUpLongStreet000000"), null);
  assert.deepEqual(lightPoint(list, BAKERY), ownPoint(list, BAKERY)); assert.equal(lightPoint(list, "ChIJsomebodyElse"), null); assert.equal(lightPoint(null, BAKERY), null);
});

test("a list that didn't load is asked for again, and isn't an empty city", async () => {
  await assert.rejects(loadOpenPlaces({ fresh: true, fetcher: async () => ({ ok: false, status: 503 }) }), /503/);
  assert.equal((await loadOpenPlaces({ fetcher: answer(FILE) })).places.length, 4);
});

test("every kind is one the map can draw and the suggestions can group: food, café, park, culture, shopping, things to do", () => {
  for (const [kind, { type, say, facts, vague }] of Object.entries(KINDS)) {
    if (vague) { assert.ok(["street", "place"].includes(kind)); continue; } // a stop of our walks no source types: drawn, never suggested
    assert.notEqual(placeIconFor(type), "place", `${kind}: ${type} has an icon`);
    assert.notEqual(groupOf(type), "other", `${kind}: ${type} has a group`);
    assert.ok(say && facts.visitTime > 0, kind);
    assert.ok(Object.entries(facts).every(([key, value]) => ["cost", "visitTime"].includes(key) || value >= 0 && value <= 1), `${kind}: attributes 0 to 1`);
  }
  assert.equal("cost" in KINDS.museum.facts, false, "a museum may be free or dear: its kind doesn't say");
});

test("the made-up Boston the tests and the map work run on reads like the real list", () => {
  const file = JSON.parse(readFileSync(new URL("../e2e/fixtures/places.json", import.meta.url), "utf8")), list = readPlaces(file);
  assert.deepEqual(file.kinds, KINDS, "the fixture has today's kinds: node scripts/places/fixture.mjs");
  assert.ok(list.places.length >= 50);
  assert.ok(new Set(list.places.map(place => place.area)).size >= 10, "several neighborhoods");
  assert.ok(new Set(list.places.map(place => groupOf(place.primaryType))).size >= 6, "several kinds");
  assert.ok(list.places.every(place => place.lat > 42.22 && place.lat < 42.4 && place.lng > -71.19 && place.lng < -70.99), "in Boston");
  assert.equal(new Set(list.places.map(place => place.placeId)).size, list.places.length, "an id once");
  assert.ok(list.own.size >= 3 && [...list.own.keys()].every(id => ownPoint(list, id)), "stops of our walks known by Google's id have a position of ours");
  assert.ok(list.places.filter(place => place.trust === "checked").every(place => place.checkedOn), "checked says when");
  const hall = list.places.find(place => place.kind === "landmark");
  assert.deepEqual([hall.access, mayRecommend(hall, "preview")], ["outside", false], "a building you can only look at is something on the way, never a stop");
});
