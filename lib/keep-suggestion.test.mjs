import assert from "node:assert/strict";
import test from "node:test";
import { withSuggestion } from "./keep-suggestion.mjs";

const stops = [{ id: "google:a", placeId: "a", name: "Long Wharf", point: [42.3601, -71.0505], hours: { mon: [] } }, { id: "google:b", placeId: "b", name: "Paul Revere Mall", point: [42.3657, -71.0526] }];
const walk = { id: "preview:1", title: "Long Wharf to Paul Revere Mall", area: "Suggested for you", category: "Custom walk", symbol: "route", description: "", durationMin: 40, straightEstimate: true, stops, path: stops.map(stop => stop.point) };
const mine = { id: "custom:9" };
const nobody = { favorites: [], plans: [], customWalks: [mine], removed: [] };

test("a suggestion you heart is kept whole, without Google's hours; the walks you had stay", () => {
  const { favorites, customWalks, removed } = withSuggestion(nobody, { favorites: ["preview:1"], removed: [] }, walk);
  assert.deepEqual(favorites, ["preview:1"]);
  assert.deepEqual(customWalks.map(item => item.id), ["custom:9", "preview:1"]);
  assert.equal(customWalks[1].title, walk.title);
  assert.deepEqual(customWalks[1].path, walk.path);
  assert.equal(customWalks[1].stops[0].hours, undefined);
  assert.deepEqual(removed, []);
});

test("so is one you give a day; it goes once it has neither, and says so to your other phones", () => {
  const planned = { ...nobody, ...withSuggestion(nobody, { plans: [{ walkId: "preview:1", day: "2026-12-26" }] }, walk) };
  assert.equal(planned.customWalks.length, 2);
  const both = { ...planned, ...withSuggestion(planned, { favorites: ["preview:1"] }, walk) };
  assert.equal(both.customWalks.length, 2); // never twice
  const hearted = { ...both, ...withSuggestion(both, { plans: [], removed: ["plan:preview:1"] }, walk) };
  assert.equal(hearted.customWalks.length, 2); // your heart still holds it
  const none = { ...hearted, ...withSuggestion(hearted, { favorites: [], removed: ["plan:preview:1", "fav:preview:1"] }, walk) };
  assert.deepEqual(none.customWalks, [mine]);
  assert.deepEqual(none.removed, ["plan:preview:1", "fav:preview:1", "preview:1"]);
  const again = withSuggestion(none, { favorites: ["preview:1"], removed: ["plan:preview:1", "preview:1"] }, walk);
  assert.deepEqual(again.removed, ["plan:preview:1"]); // kept again: no longer gone
  assert.equal(again.customWalks.length, 2);
});

test("every other walk is in a list already: nothing is added to the change", () => {
  for (const id of ["acorn-street-photo-walk", "custom:9", "saved:8a6f", "logged:3"]) {
    const change = { favorites: [id] };
    assert.equal(withSuggestion(nobody, change, { ...walk, id }), change);
  }
});
