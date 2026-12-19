import test from "node:test";
import assert from "node:assert/strict";
import { nextStopIdeas } from "./suggest-data.mjs";

// a line of places running east from A; B is pinned after A, so "west" (back toward A) should come last
const place = (placeId, lng, primaryType = "cafe") => ({ placeId, name: placeId, lat: 42.36, lng, primaryType, hours: null, popularity: 1, priceLevel: null });
const data = { places: [place("A", -71.060, "bakery"), place("B", -71.056, "bakery"), place("west", -71.0585, "museum"),
  place("east", -71.053, "museum"), place("east-bakery", -71.0535, "bakery")], transitions: [] };
const draft = [{ placeId: "A", name: "A", point: [42.36, -71.060] }, { placeId: "B", name: "B", point: [42.36, -71.056] }];

test("next stops: never what's pinned, never back toward the start first, variety says so", () => {
  const ideas = nextStopIdeas(data, draft, { when: new Date("2026-12-19T17:00:00Z") });
  const ids = ideas.map(idea => idea.place.placeId);
  assert.ok(!ids.includes("A") && !ids.includes("B"));
  assert.equal(ids.at(-1), "west");
  assert.equal(ids[0], "east");
  assert.match(ideas[0].reason, /^\d+ min from B · something to see for a change/);
});

test("next stops: nothing pinned, nothing suggested", () => {
  assert.deepEqual(nextStopIdeas(data, []), []);
});
