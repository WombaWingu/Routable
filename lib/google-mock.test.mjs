import assert from "node:assert/strict";
import test from "node:test";

// Force mock mode whatever the shell says, before anything reads the env.
process.env.NEXT_PUBLIC_GOOGLE_MODE = "mock";
process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY = "not-a-real-key";

// Any network attempt or script tag from here on is a failure.
const attempts = [];
globalThis.fetch = async url => { attempts.push(`fetch ${url}`); throw new Error("network blocked in mock tests"); };
globalThis.XMLHttpRequest = class { open(method, url) { attempts.push(`xhr ${url}`); throw new Error("network blocked"); } };
globalThis.document = { createElement: tag => { attempts.push(`<${tag}>`); return {}; }, head: { append() {} } };

const { googleMode, googleMapsConfigured, googleMapRenders, buildWalkingRoute, loadGoogleMaps } = await import("./google-maps.mjs");
const { placesForView } = await import("./nearby-places.mjs");
const { fetchPlaceProfile, fetchPlacePhoto, fetchPlaceType } = await import("./place-profile.mjs");
const { googlePlaceSuggestions } = await import("./place-search.mjs");
const { fetchDirections } = await import("./directions.mjs");
const { countCall, googleCalls, resetGoogleCalls, BudgetError, DEV_CAPS } = await import("./api-budget.mjs");
const { decodeMockId } = await import("./google-mock.mjs");

test("mock is the default outside production, with no Google map", () => {
  assert.equal(googleMode, "mock");
  assert.equal(googleMapsConfigured, true);
  assert.equal(googleMapRenders, false);
});

test("every Google feature works in mock mode with zero network requests", async () => {
  resetGoogleCalls();
  const { places, failed } = await placesForView({ north: 42.358, south: 42.353, east: -71.058, west: -71.066 }, [42.3555, -71.062]);
  assert.equal(failed, false);
  assert.ok(places.length > 0, "nearby search gives places");
  assert.ok(places.some(place => place.name === "Mock Park Street"), "a T station fixture shows up");

  const profile = await fetchPlaceProfile(places[0].placeId);
  assert.ok(profile.name && profile.point && profile.photos.length);
  assert.match(profile.photos[0].src, /^data:image\/svg/);
  assert.equal(await fetchPlaceType(places[0].placeId), decodeMockId(places[0].placeId).type);
  assert.match((await fetchPlacePhoto(places[0].placeId)).src, /^data:/);

  // a real Google id (from a saved walk) has no mock details: callers fall back, as offline
  // (this branch's place-profile returns an empty profile instead of throwing; either way, no invented location)
  const realProfile = await fetchPlaceProfile("ChIJreal-google-id").catch(() => null);
  assert.equal(realProfile?.point ?? null, null);
  assert.match((await fetchPlacePhoto("ChIJreal-google-id")).src, /^data:/, "but its photo slot still fills");

  const suggestions = await googlePlaceSuggestions("cannoli");
  assert.ok(suggestions.some(item => item.name === "Mock cannoli"));

  const route = await buildWalkingRoute([{ point: [42.35, -71.08] }, { point: [42.352, -71.07] }, { point: [42.355, -71.06] }]);
  assert.equal(route.legs.length, 2);
  assert.ok(route.minutes > 0 && route.meters > 0);
  const directions = await fetchDirections([42.35, -71.08], [42.355, -71.06], "WALKING");
  assert.ok(directions.segments[0].steps.length);

  assert.deepEqual(attempts, [], "mock mode made a network request or added a script");
  const calls = googleCalls();
  // today's baseline: this small view spans 4 grid cells x 2 searches each (the P1 discovery work should lower it)
  assert.equal(calls.nearby, 8);
  assert.ok(calls.details >= 3 && calls.photos >= 1 && calls.autocomplete === 1 && calls.routes === 2);
});

test("mock has no map library, so map callers take their fallback", async () => {
  const maps = await loadGoogleMaps();
  await assert.rejects(maps.importLibrary("maps"), /Mock mode/);
});

test("a capped method stops before the call goes out", () => {
  resetGoogleCalls();
  for (let i = 0; i < DEV_CAPS.nearby; i++) countCall("nearby", { capped: true });
  assert.throws(() => countCall("nearby", { capped: true }), BudgetError);
  assert.equal(googleCalls().nearby, DEV_CAPS.nearby, "the refused call isn't counted");
  countCall("nearby"); // uncapped (production, mock) just counts
  assert.equal(googleCalls().nearby, DEV_CAPS.nearby + 1);
});
