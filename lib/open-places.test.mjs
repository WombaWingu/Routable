import assert from "node:assert/strict";
import test from "node:test";
import { fetchPlacePhoto, fetchPlaceProfile, fetchPlaceType, googlePlaceLink } from "./place-profile.mjs";
import { isOurs, loadOpenPlaces, mayRecommend, ownPoint, readPlaces } from "./open-places.mjs";

const FILE = { v: 1, built: "2026-12-24", places: [
  { id: "otw_madeupbakery00000001", name: "Made-up Bakery", at: [42.3, -71.06], type: "bakery", area: "Dorchester", trust: "confirmed", facts: { food: 0.8, cost: 7, visitTime: 20 }, guess: ["cost", "visitTime"] },
  { id: "otw_madeuplibrary0000002", name: "Made-up Library", at: [42.301, -71.061], type: "library", area: "Dorchester", trust: "checked", checkedOn: "2026-12-22", facts: { culture: 0.7, cost: 0, visitTime: 30 } },
], same: { "ChIJmadeUpGoogleId0000000": "otw_madeuplibrary0000002" } };
const answer = body => async () => ({ ok: true, json: async () => body });

test("an id says whose it is", () => {
  assert.equal(isOurs("otw_madeupbakery00000001"), true);
  for (const other of ["ChIJs0kxSjWo4okR6109vVboQ64", "", null, undefined, 7]) assert.equal(isOurs(other), false);
  assert.match("otw_madeupbakery00000001", /^[A-Za-z0-9_-]{20,300}$/, "the shape the database asks of a place id (20261222120000_catalogue_limits)");
});

test("a place of ours is never asked about at Google: its card, its picture and its kind come from our own list", async () => {
  await loadOpenPlaces({ fetcher: answer(FILE) }); // no window and no key here: any Google call would throw
  const card = await fetchPlaceProfile("otw_madeupbakery00000001");
  assert.equal(card.name, "Made-up Bakery");
  assert.deepEqual(card.point, [42.3, -71.06]);
  assert.deepEqual([card.hours, card.status, card.rating, card.photos, card.reviews], [[], null, null, [], []], "what we don't know is left empty, never filled in");
  assert.equal(card.ours, true);
  assert.equal(await fetchPlacePhoto("otw_madeupbakery00000001"), null);
  assert.equal(await fetchPlaceType("otw_madeupbakery00000001"), "bakery");
  await assert.rejects(fetchPlaceProfile("otw_nobodyknowsthisone01"), /No details/);
});

test("a link to Google Maps names our place by its name and never by our id", () => {
  assert.ok(!googlePlaceLink("otw_madeupbakery00000001", "Made-up Bakery").includes("otw_"));
  assert.ok(googlePlaceLink("ChIJabc", "X").includes("place_id:ChIJabc"));
});

test("the list as the app reads it: our own position, unknown stays unknown, a guess is marked as one", () => {
  const { places, byId } = readPlaces(FILE), bakery = byId.get("otw_madeupbakery00000001");
  assert.equal(places.length, 2);
  assert.deepEqual([bakery.placeId, bakery.lat, bakery.lng, bakery.primaryType, bakery.hours, bakery.priceLevel], ["otw_madeupbakery00000001", 42.3, -71.06, "bakery", null, null]);
  assert.deepEqual(bakery.guess, ["cost", "visitTime"]);
  assert.equal("nature" in bakery.facts, false, "nobody said how much nature: not a zero");
  assert.throws(() => readPlaces({ v: 2 }), /version/);
});

test("who may be recommended: only what a person has looked at, unless this is a private preview", () => {
  const [bakery, library] = readPlaces(FILE).places;
  assert.deepEqual([bakery, library].map(place => mayRecommend(place, "checked")), [false, true]);
  assert.deepEqual([bakery, library].map(place => mayRecommend(place, "preview")), [true, true]);
  assert.deepEqual([bakery, library].map(place => mayRecommend(place, "off")), [false, false]);
});

test("our own position for a place we know by Google's id; nothing for one we don't", () => {
  const list = readPlaces(FILE);
  assert.deepEqual(ownPoint(list, "ChIJmadeUpGoogleId0000000"), [42.301, -71.061]);
  assert.deepEqual(ownPoint(list, "otw_madeupbakery00000001"), [42.3, -71.06]);
  assert.equal(ownPoint(list, "ChIJsomebodyElse"), null);
  assert.equal(ownPoint(null, "ChIJmadeUpGoogleId0000000"), null, "the list hasn't loaded: say nothing");
});

test("a list that didn't load is asked for again, and isn't an empty city", async () => {
  await assert.rejects(loadOpenPlaces({ fresh: true, fetcher: async () => ({ ok: false, status: 503 }) }), /503/);
  assert.equal((await loadOpenPlaces({ fetcher: answer(FILE) })).places.length, 2);
});
