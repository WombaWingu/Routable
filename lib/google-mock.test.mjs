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
const { placesForView, autoNewCells, AUTO_NEW_CELLS } = await import("./nearby-places.mjs");
const { fetchPlaceProfile, knownPlace, placeAsked, fetchPlacePhoto, fetchPlaceType } = await import("./place-profile.mjs");
const { googlePlaceSuggestions } = await import("./place-search.mjs");
const { fetchDirections } = await import("./directions.mjs");
const { countCall, detailsKind, googleCalls, googleUsage, resetGoogleCalls, BudgetError, DEV_CAPS, LIVE_SESSION_MS } = await import("./api-budget.mjs");
const { decodeMockId } = await import("./google-mock.mjs");

test("mock is the default outside production, with no Google map", () => {
  assert.equal(googleMode, "mock");
  assert.equal(googleMapsConfigured, true);
  assert.equal(googleMapRenders, false);
});

test("a place you've looked at is known at once; one still being asked about, or refused, isn't", async () => {
  const id = "mock:42.30100:-71.10000:cafe:day:2:Looked%20at";
  assert.deepEqual([placeAsked(id), knownPlace(id)], [false, null]);
  const asking = fetchPlaceProfile(id);
  assert.deepEqual([placeAsked(id), knownPlace(id)], [true, null]);
  assert.equal(knownPlace(id) ?? await asking, knownPlace(id));
  assert.equal(knownPlace(id).name, "Looked at");
  await assert.rejects(fetchPlaceProfile("ChIJrefused"));
  assert.deepEqual([placeAsked("ChIJrefused"), knownPlace("ChIJrefused")], [false, null], "asked again next time");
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
  await assert.rejects(fetchPlaceProfile("ChIJreal-google-id"), /No details/);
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
  assert.ok(calls.details >= 2 && calls.ids >= 1 && calls.photos >= 1 && calls.autocomplete === 1 && calls.routes === 2);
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

test("the live session expires after 30 minutes", () => {
  resetGoogleCalls();
  countCall("routes", { capped: true, now: 0 });
  assert.throws(() => countCall("routes", { capped: true, now: LIVE_SESSION_MS + 1 }), /30-minute/);
  assert.equal(googleUsage().blocked, 1);
});

test("usage carries an estimated cost", () => {
  resetGoogleCalls();
  countCall("nearby"); countCall("photos");
  assert.equal(Math.round(googleUsage().cost * 1000), 39); // $0.032 + $0.007
});

// a part of town no other test has searched (cells are kept for the page)
const away = { north: 42.3405, south: 42.3365, east: -71.0975, west: -71.1035 }, awayCenter = [42.3385, -71.1005];

test("a settled map searches nothing on its own; Search this area fills the view", async () => {
  resetGoogleCalls();
  const first = await placesForView(away, awayCenter, { maxNew: autoNewCells() });
  assert.equal(AUTO_NEW_CELLS, 0, "pan and zoom never bill (Super Plan §5)");
  assert.equal(googleCalls().nearby ?? 0, 0);
  assert.ok(first.unsearched > 0, "the rest of the view waits for Search this area");
  const tapped = await placesForView(away, awayCenter); // Search this area
  assert.equal(tapped.unsearched, 0);
});

test("100 location and heading updates while navigating make no searches", async () => {
  resetGoogleCalls();
  for (let i = 0; i < 100; i++) {
    const center = [42.36 + i * 1e-4, -71.05];
    const view = { north: center[0] + 0.003, south: center[0] - 0.003, east: center[1] + 0.004, west: center[1] - 0.004 };
    await placesForView(view, center, { maxNew: autoNewCells({ navigating: i % 2 === 0, following: i % 2 === 1 }) });
  }
  assert.equal(googleCalls().nearby ?? 0, 0);
  assert.equal(googleCalls().photos ?? 0, 0);
});

test("one place in both of a cell's searches shows once", async () => {
  const { places } = await placesForView({ north: 42.3565, south: 42.3535, east: -71.064, west: -71.068 }, [42.355, -71.0656]);
  assert.equal(places.filter(place => place.name === "Mock Common").length, 1);
});

// The clock is pinned to fixed Boston times, so the test means the same thing at any hour it runs; it used to read the
// real time and failed from about 23:15 Boston time (the mock diner opened at 00:00, and 45 minutes on hit that).
for (const at of ["2026-12-19T12:00:00-05:00", "2026-12-19T23:30:00-05:00", "2026-12-20T03:00:00-05:00"]) {
  test(`a place closing within the hour says so (Boston ${at.slice(11, 16)})`, async t => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse(at) });
    const { places } = await placesForView({ north: 42.358, south: 42.353, east: -71.058, west: -71.066 }, [42.3555, -71.062]);
    const diner = places.find(place => place.name.startsWith("Mock Diner"));
    const fresh = await import(`./place-profile.mjs?at=${at}`); // its own profile cache: each time fetches anew
    assert.equal((await fresh.fetchPlaceProfile(diner.placeId)).status, "closes-soon");
  });
}

test("a profile already loaded gives its photo without another call", async () => {
  const { places } = await placesForView({ north: 42.358, south: 42.353, east: -71.058, west: -71.066 }, [42.3555, -71.062]);
  const cafe = places.find(place => place.name === "Mock Corner Café");
  await fetchPlaceProfile(cafe.placeId);
  resetGoogleCalls();
  assert.ok(await fetchPlacePhoto(cafe.placeId, 640));
  assert.equal((googleCalls().details ?? 0) + (googleCalls().ids ?? 0), 0);
});

test("a place's photos are looked up once, whatever sizes the screens ask for", async () => {
  const id = "mock:42.36100:-71.05500:bakery:day:2:Mock Size Bakery";
  resetGoogleCalls();
  const card = await fetchPlacePhoto(id); // walk list card
  const cover = await fetchPlacePhoto(id, 800); // walk page
  await fetchPlacePhoto(id, 900); // arrival screen
  assert.ok(card.src && cover.src);
  assert.equal(googleCalls().ids, 1);
  assert.equal(googleCalls().details ?? 0, 0, "photos alone never cost a full details call");
});

test("a failed photo lookup is forgotten, so the next screen tries again", async t => {
  t.after(() => { globalThis.routableMockScenario = undefined; });
  const id = "mock:42.36200:-71.05600:cafe:day:2:Mock Retry Cafe";
  globalThis.routableMockScenario = "429";
  await assert.rejects(fetchPlacePhoto(id, 300), /RESOURCE_EXHAUSTED/);
  globalThis.routableMockScenario = undefined;
  resetGoogleCalls();
  assert.ok((await fetchPlacePhoto(id, 300)).src, "same size retries");
  assert.ok((await fetchPlacePhoto(id, 800)).src, "other sizes share the retried lookup");
  assert.equal(googleCalls().ids, 1);
});

test("failure scenarios fail like Google and callers recover", async t => {
  t.after(() => { globalThis.routableMockScenario = undefined; });
  globalThis.routableMockScenario = "429";
  const quota = await placesForView({ north: 42.33, south: 42.327, east: -71.08, west: -71.084 }, [42.3285, -71.082]);
  assert.equal(quota.failed, true);
  assert.deepEqual(quota.places, []);
  globalThis.routableMockScenario = "offline";
  await assert.rejects(fetchDirections([42.31, -71.1], [42.32, -71.09], "BICYCLING"), /Failed to fetch/);
  globalThis.routableMockScenario = "403";
  await assert.rejects(fetchPlaceProfile("mock:42.30000:-71.10000:cafe:day:2:Refused"), /PERMISSION_DENIED/);
  globalThis.routableMockScenario = "empty";
  assert.deepEqual(await googlePlaceSuggestions("zzz nothing"), []);
  await assert.rejects(buildWalkingRoute([{ point: [42.3, -71.1] }, { point: [42.31, -71.1] }]), /No walking route/);
  assert.deepEqual(attempts, [], "failures never reach the network either");
});

test("a photo-only lookup is counted as the free kind, full details as the dear one", () => {
  assert.equal(detailsKind(["photos"]), "ids");
  assert.equal(detailsKind(["id", "photos"]), "ids");
  assert.equal(detailsKind(["primaryType"]), "details");
  assert.equal(detailsKind(["id", "photos", "reviews"]), "details");
  assert.equal(detailsKind(undefined), "details", "unknown: the dearer one");
  resetGoogleCalls();
  countCall("ids"); countCall("details"); countCall("maps");
  assert.equal(Math.round(googleUsage().cost * 1000), 32); // free + $0.025 + $0.007
});
