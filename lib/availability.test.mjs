import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { arrivalMinutes, closedLast, mostlyClosed, stopStatus, walkAvailability } from "./availability.mjs";
import { normalizeRoutePayload } from "./routes.mjs";
import { buildSuggestData, thirdStops } from "./suggest-data.mjs";

const daily = (open, close) => ({ periods: [0, 1, 2, 3, 4, 5, 6].map(day => ({ open: { day, hour: open, minute: 0 }, close: { day, hour: close, minute: 0 } })) });
const at = (hour, minute = 0) => new Date(Date.UTC(2026, 10, 21, hour + 5, minute)); // Saturday, Boston time (EST)

test("a stop is open, closes soon, closed, or unknown — never closed for missing hours", () => {
  const shop = daily(9, 17);
  assert.equal(stopStatus(shop, at(12)), "open");
  assert.equal(stopStatus(shop, at(16, 30)), "closes-soon");
  assert.equal(stopStatus(shop, at(18)), "closed");
  assert.equal(stopStatus(shop, at(8), 90), "open", "checked at arrival, not now");
  assert.equal(stopStatus(null, at(3)), "unknown");
  assert.equal(stopStatus({ periods: [] }, at(3)), "unknown");
});

test("a walk takes its worst known stop; all-unknown stays unknown", () => {
  const stop = (hours, point) => ({ hours, point });
  const near = [42.36, -71.06], next = [42.361, -71.06];
  assert.equal(walkAvailability({ stops: [stop(daily(9, 22), near), stop(null, next)] }, at(12)).status, "good");
  assert.equal(walkAvailability({ stops: [stop(daily(9, 22), near), stop(daily(9, 13), next)] }, at(12)).status, "closes-soon",
    "second stop is reached after a 45-minute stay");
  assert.equal(walkAvailability({ stops: [stop(daily(9, 12), near), stop(null, next)] }, at(13)).status, "closed");
  assert.equal(walkAvailability({ stops: [stop(null, near), stop(null, next)] }, at(13)).status, "unknown");
  assert.deepEqual(arrivalMinutes([stop(null, near), stop(null, near)]), [0, 45]);
});

test("third stops: the same B ranks differently after a different A", async () => {
  const walks = normalizeRoutePayload(JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8")));
  const data = buildSuggestData(walks);
  const when = at(14);
  const anchor = place => ({ placeId: place.placeId, name: place.name, point: [place.lat, place.lng] });
  // find a B with neighbours of several kinds, and two A's of different kinds
  const kinds = new Map();
  for (const place of data.places) if (place.primaryType) kinds.set(place.placeId, place);
  let result = null;
  for (const b of data.places) {
    const others = data.places.filter(p => p.placeId !== b.placeId && p.primaryType);
    const sweet = others.find(p => /bakery|pastry|dessert|ice_cream|cafe/.test(p.primaryType));
    const park = others.find(p => /park|garden/.test(p.primaryType));
    if (!sweet || !park) continue;
    const afterSweet = thirdStops(anchor(sweet), anchor(b), data, { when });
    const afterPark = thirdStops(anchor(park), anchor(b), data, { when });
    if (afterSweet.length === 3 && afterPark.length === 3 && afterSweet[0].placeId !== afterPark[0].placeId) { result = { afterSweet, afterPark, b }; break; }
  }
  assert.ok(result, "some B gets a different first pick after a bakery than after a park");
  for (const pick of [...result.afterSweet, ...result.afterPark]) {
    assert.notEqual(pick.placeId, result.b.placeId);
    assert.notEqual(pick.status, "closed");
    assert.ok(pick.walkMin <= 15);
    assert.match(pick.reason, /·/);
  }
  assert.equal(new Set(result.afterSweet.map(pick => pick.kind)).size, 3, "three different kinds of stop");
});

test("build from here chains nearby places on foot, varying the kind, never the start", async () => {
  const { chainNearby } = await import("./suggest-data.mjs");
  const start = { placeId: "s", point: [42.30, -71.06] };
  const places = [
    { placeId: "s", icon: "cafe", point: [42.3001, -71.06] },
    { placeId: "a", icon: "cafe", point: [42.3010, -71.06] },
    { placeId: "b", icon: "cafe", point: [42.3015, -71.06] },
    { placeId: "c", icon: "park", point: [42.3020, -71.06] },
    { placeId: "far", icon: "bar", point: [42.40, -71.06] },
  ];
  assert.deepEqual(chainNearby(start, places).map(place => place.placeId), ["a", "c", "b"]);
  assert.deepEqual(chainNearby(start, places.slice(4)), [], "nothing within walking distance: no walk");
});

test("walks you can do now come before closed ones, keeping the order otherwise", () => {
  const status = { a: "closed", b: "good", c: "unknown", d: "closed", e: "closes-soon" };
  const walks = ["a", "b", "c", "d", "e"].map(id => ({ id }));
  assert.deepEqual(closedLast(walks, id => status[id]).map(walk => walk.id), ["b", "c", "e", "a", "d"]);
  assert.equal(mostlyClosed(walks, id => status[id]), false, "2 of 5 closed: say it per card");
  assert.equal(mostlyClosed(walks, () => "closed"), true);
  assert.equal(mostlyClosed(walks.slice(0, 2), () => "closed"), false, "a short list says it per card");
});

test("labels name the picked day", async () => {
  const { availabilityLabel } = await import("./availability.mjs");
  assert.equal(availabilityLabel("good", null), "Good now");
  assert.equal(availabilityLabel("good", "2026-12-12"), "Good on Sat");
  assert.equal(availabilityLabel("closes-soon", "2026-12-12"), "Closes soon on Sat");
  assert.equal(availabilityLabel("closed", "2026-12-12"), "A stop is closed on Sat");
  assert.equal(availabilityLabel("closed", null), "A stop is closed");
  assert.equal(availabilityLabel("unknown", "2026-12-12"), "Hours unknown");
});

test("hours say when they were checked, and nothing when that's unknown", async () => {
  const { hoursCheckedNote } = await import("./availability.mjs");
  assert.equal(hoursCheckedNote("2026-11-20"), "Hours checked Nov 20");
  assert.equal(hoursCheckedNote(null), null);
});

test("overnight hours: open Saturday 8pm until 2am is open at 1am Sunday and closed at 3am", () => {
  const late = { periods: [{ open: { day: 6, hour: 20, minute: 0 }, close: { day: 0, hour: 2, minute: 0 } }] };
  // Boston is UTC-5 in December: 06:00Z = 1am, 08:00Z = 3am
  assert.notEqual(stopStatus(late, new Date("2026-12-20T06:00:00Z")), "closed");
  assert.equal(stopStatus(late, new Date("2026-12-20T08:00:00Z")), "closed");
  assert.equal(stopStatus({}, new Date("2026-12-20T08:00:00Z")), "unknown"); // no hours is never "closed"
});

// P3-2 (re-check of pass 3): Freedom Trail Lite's "Boston Common" stop carried the Visitor Information Center's hours
// (08:30-16:45), so the flagship walk said Boston Common was closed every evening and early morning. A park stop has
// the park's hours: City of Boston parks rules, section 1(f), no entering or staying in a park 11:30 p.m.-6:00 a.m.
test("every stop called Boston Common has the park's hours, 06:00-23:30", async () => {
  const walks = normalizeRoutePayload(JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8")));
  const common = walks.flatMap(walk => walk.stops.filter(stop => stop.name === "Boston Common").map(stop => [walk.id, stop]));
  assert.ok(common.length >= 2);
  for (const [id, stop] of common) {
    assert.equal(stopStatus(stop.hours, at(6, 30)), "open", `${id} at 06:30`);
    assert.equal(stopStatus(stop.hours, at(21)), "open", `${id} at 21:00`);
    assert.equal(stopStatus(stop.hours, at(23, 45)), "closed", `${id} at 23:45`);
  }
});

// M1 (re-check of pass 4): the holiday walk's "Boston Common Holiday Tree" kept the visitor centre's hours on the same
// place as Freedom Trail Lite's Boston Common, which had the park's: 8c26be8 compared stop names, not places. One place,
// one set of hours, across every walk.
test("one place id never carries two different sets of hours", async () => {
  const { plans } = JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8"));
  const seen = new Map();
  for (const plan of plans) for (const stop of plan.stops ?? []) {
    if (!stop.placeId || !stop.hours) continue;
    const hours = JSON.stringify(stop.hours.periods ?? []);
    const first = seen.get(stop.placeId);
    if (!first) seen.set(stop.placeId, { hours, where: `${plan.slug}: ${stop.name}` });
    else assert.equal(hours, first.hours, `${plan.slug}: ${stop.name} and ${first.where} are the same place with different hours`);
  }
});
