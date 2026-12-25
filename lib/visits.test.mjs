// What Your Boston may show as a light: the times somebody stopped at a place, and nothing else. Everyone and everything here is made up.
import assert from "node:assert/strict";
import test from "node:test";
import { ourId } from "./open-places.mjs";
import { arrivalOf, placesVisited } from "./visits.mjs";

const garden = { placeId: ourId(1), name: "Little Fern Garden", lat: 42.351, lng: -71.071, area: "Back Bay", kind: "park", primaryType: "park", trust: "confirmed" };
const wharf = { placeId: ourId(2), name: "Tidewater Wharf", lat: 42.352, lng: -71.041, area: "South Boston Waterfront", kind: "square", primaryType: "plaza", trust: "listed" };
const list = { places: [garden, wharf], byId: new Map([garden, wharf].map(place => [place.placeId, place])), own: new Map([["google-wharf", wharf.placeId]]),
  lights: new Map([["google-long-street", [42.349, -71.085, "Back Bay", 1]], ["google-frog", [42.356, -71.066, "Downtown"]]]), // the street about where it is, the pond just there
  named: new Map([["little fern garden", garden.placeId]]) }; // the wharf's name has another place, too
const stop = (name, placeId, point = [42.9, -70.9]) => ({ name, note: "", point, ...(placeId && { placeId }) }); // where Google says it is: never read
const [GARDEN, WHARF, KITCHEN] = [stop("Little Fern Garden", garden.placeId), stop("The wharf", "google-wharf"), stop("Aunt Rosa’s kitchen")];
const walked = (id, stops, more = {}) => ({ id, walkId: `walk-${id}`, title: `Walk ${id}`, status: "completed", completedAt: "2027-01-10T23:30:00Z", endedAt: "2027-01-10T23:30:00Z", stops: stops.length, walked: stops, ...more });

test("one visit is one time you stopped there; the place is known by our own list, whichever id the walk had for it", () => {
  const places = placesVisited([walked("a", [GARDEN, WHARF])], [], list);
  assert.deepEqual(places.map(({ name, point, area, visits }) => [name, point, area, visits.length]), [["Little Fern Garden", [42.351, -71.071], "Back Bay", 1], ["The wharf", [42.352, -71.041], "Seaport", 1]]);
  assert.deepEqual(places[0].visits, [{ id: "a", walkId: "walk-a", title: "Walk a", day: "2027-01-10", part: "evening", byHand: false, early: false }]);
});

test("a position that isn't ours is never used: the place is kept by its name, with no point and no neighborhood", () => {
  const [place] = placesVisited([walked("a", [stop("Copper Kettle", "google-kettle", [42.35, -71.06])])], [], list);
  assert.deepEqual([place.name, place.point, place.area], ["Copper Kettle", null, null]);
  assert.deepEqual(placesVisited([walked("a", [GARDEN])], [], null).map(({ name, point }) => [name, point]), [["Little Fern Garden", null]], "no list yet: words only");
});

test("a long street has a light about where it is; a neighborhood is the one the rest of Me calls it by, whatever the city's outlines say", () => {
  const common = { ...garden, placeId: ourId(3), name: "The Common", lat: 42.355, lng: -71.0655, area: "Beacon Hill" };
  const places = placesVisited([walked("a", [stop("Long Street", "google-long-street"), stop("The Common", common.placeId)])], [], { ...list, byId: new Map([...list.byId, [common.placeId, common]]) });
  assert.deepEqual(places.map(({ name, point, area }) => [name, point, area]), [["Long Street", [42.349, -71.085], "Back Bay"], ["The Common", [42.355, -71.0655], "Downtown"]]);
});

test("a light is a stop you reached: not one you skipped, not one ahead when you ended early, not one you only planned, hearted or were shown", () => {
  const early = walked("a", [GARDEN], { status: "ended_early", visited: [0], skipped: [], stops: 3 });
  assert.deepEqual(placesVisited([early], [{ id: "walk-a", stops: [GARDEN, WHARF, KITCHEN] }], list).map(place => [place.name, place.visits[0].early]), [["Little Fern Garden", true]]);
  assert.deepEqual(placesVisited([walked("b", [], { status: "ended_early", stops: 3 })], [{ id: "walk-b", stops: [GARDEN] }], list), [], "ended before the first stop");
  assert.deepEqual(placesVisited([], [{ id: "saved", stops: [GARDEN, WHARF] }], list), [], "a walk you saved is no visit");
});

test("back at the same place: another visit, and the first time stays the first; twice in one walk is one", () => {
  const places = placesVisited([walked("later", [GARDEN], { completedAt: "2027-02-01T15:00:00Z", endedAt: "2027-02-01T15:00:00Z" }), walked("first", [GARDEN, WHARF, GARDEN])], [], list);
  assert.deepEqual(places.map(place => [place.name, place.visits.map(visit => visit.id)]), [["Little Fern Garden", ["first", "later"]], ["The wharf", ["first"]]]);
  assert.equal(places[0].visits[1].part, "morning", "10 am in Boston");
});

test("the same finish twice (a second device, a retry) is one time", () => {
  const once = walked("a", [GARDEN]);
  assert.equal(placesVisited([once, { ...once }], [], list)[0].visits.length, 1);
});

test("a walk added by hand has a day and no hour; one nobody came back to ended with the last thing they did", () => {
  const logged = { id: "h", walkId: "logged:1", title: "Sunday", category: "Logged excursion", completedAt: "2027-01-10T17:00:00Z", stops: 2 };
  const [place] = placesVisited([logged], [{ id: "logged:1", stops: [WHARF, KITCHEN] }], list);
  assert.deepEqual(place.visits[0], { id: "h", walkId: "logged:1", title: "Sunday", day: "2027-01-10", part: null, byHand: true, early: false });
  const [left] = placesVisited([walked("t", [GARDEN], { status: "ended_early", endReason: "timeout" })], [], list);
  assert.deepEqual([left.visits[0].part, left.visits[0].byHand], ["evening", false]);
});

test("where nobody knows which stops were reached there's no light: a finish that kept only a count, a friends' walk only marked as walked", () => {
  const walks = [{ id: "w", stops: [GARDEN, WHARF] }, { id: "lobby:1", stops: [GARDEN, WHARF] }];
  for (const walkId of ["w", "lobby:1"]) assert.deepEqual(placesVisited([{ id: "o", walkId, title: "Old", completedAt: "2026-12-01T17:00:00Z", stops: 2, path: [[42, -71]] }], walks, list), [], walkId);
  assert.equal(placesVisited([walked("live", [GARDEN], { walkId: "lobby:1" })], walks, list).length, 1, "one you walked with friends in the app says which");
});

test("two stops with the same name and no id are one place; nothing is guessed from a likeness", () => {
  const places = placesVisited([walked("a", [KITCHEN]), walked("b", [stop("Aunt Rosa's kitchen"), stop("Aunt Rosa’s kitchen ")], { completedAt: "2027-01-11T17:00:00Z", endedAt: "2027-01-11T17:00:00Z" })], [], list);
  assert.deepEqual(places.map(place => [place.name, place.visits.length]), [["Aunt Rosa’s kitchen", 2]]);
});

test("deleted is gone, and the order things arrive in changes nothing", () => {
  const all = [walked("a", [GARDEN]), walked("b", [WHARF], { completedAt: "2027-01-11T17:00:00Z", endedAt: "2027-01-11T17:00:00Z" }), walked("c", [GARDEN, WHARF], { completedAt: "2027-01-12T17:00:00Z", endedAt: "2027-01-12T17:00:00Z" })];
  assert.deepEqual(placesVisited([...all].reverse(), [], list), placesVisited(all, [], list));
  assert.deepEqual(placesVisited(all.filter(item => item.id !== "a"), [], list).map(place => place.visits.map(visit => visit.id)), [["b", "c"], ["c"]]);
  assert.deepEqual(placesVisited([], [], list), []);
});

test("what the end of a replay may say about a walk: only what's known, once each", () => {
  const a = walked("a", [GARDEN]), b = walked("b", [WHARF], { completedAt: "2027-01-12T17:00:00Z", endedAt: "2027-01-12T17:00:00Z" });
  const kind = (one, all) => arrivalOf(one, all, [], list);
  assert.deepEqual([kind(a, [a]).kind, kind(a, [a]).fresh], ["first", ["Back Bay"]]);
  assert.deepEqual([kind(b, [a, b]).kind, kind(b, [a, b]).fresh], ["new", ["Seaport"]]);
  assert.deepEqual([kind(a, [b, a]).kind, kind(a, [b, a]).fresh], ["first", ["Back Bay"]], "watched again later, it was still the first");
  const again = walked("c", [GARDEN], { walkId: a.walkId, completedAt: "2027-02-12T17:00:00Z", endedAt: "2027-02-12T17:00:00Z" });
  assert.deepEqual([kind(again, [a, b, again]).kind, kind(again, [a, b, again]).time], ["known", 2]);
  const more = walked("d", [GARDEN], { completedAt: "2027-02-13T17:00:00Z", endedAt: "2027-02-13T17:00:00Z" });
  assert.equal(kind(more, [a, b, more]).kind, "more");
  const early = walked("e", [GARDEN], { status: "ended_early", completedAt: "2027-02-14T17:00:00Z", endedAt: "2027-02-14T17:00:00Z" });
  assert.equal(kind(early, [a, early]).kind, "early");
  assert.equal(kind(walked("f", [KITCHEN], { completedAt: "2027-02-15T17:00:00Z" }), [a]).kind, "nowhere");
  assert.deepEqual(kind(b, [a, b]).places.map(place => place.name), ["The wharf"]);
});

test("a stop you searched for or typed is the place on our list with that very name, when a stop beside it on the same walk is one we know by its id", () => {
  const lantern = { ...garden, placeId: ourId(4), name: "Paper Lantern Library", lat: 42.353, lng: -71.069, kind: "library" }, all = { ...list, byId: new Map([...list.byId, [lantern.placeId, lantern]]), named: new Map([...list.named, ["paper lantern library", lantern.placeId]]) };
  const lit = (...walks) => placesVisited(walks, [], all).map(({ name, key, point, visits }) => [name, key === lantern.placeId && Boolean(point), visits.length]);
  assert.deepEqual(lit(walked("a", [GARDEN, stop("The Paper Lantern Library", "google-nobody-knows")])), [["Little Fern Garden", false, 1], ["The Paper Lantern Library", true, 1]]);
  assert.deepEqual(lit(walked("a", [GARDEN, stop("paper lantern library, Boston")]))[1], ["paper lantern library, Boston", true, 1], "typed, too");
  assert.deepEqual(lit(walked("a", [GARDEN, stop("Lantern Library")]))[1], ["Lantern Library", false, 1], "never by a likeness");
  assert.deepEqual(lit(walked("a", [stop("Tidewater Wharf", "google-another"), GARDEN]))[0], ["Tidewater Wharf", false, 1], "nor by a name two places share");
});

test("a name alone could be anywhere: a walk in another city lights nothing here, however ordinary its names", () => {
  const away = [stop("Little Fern Garden", "google-in-new-york", [40.73, -73.99]), stop("Aunt Rosa’s kitchen", "google-rosa", [40.74, -73.98])];
  assert.deepEqual(placesVisited([walked("a", away)], [], list).map(place => place.point), [null, null]);
  assert.deepEqual(placesVisited([walked("a", [stop("Little Fern Garden")])], [], list).map(place => place.point), [null], "nor one typed by itself");
  const far = { ...wharf, placeId: ourId(5), lat: 42.255, lng: -71.12 }; // in Hyde Park, eleven kilometres off: no walk goes from one to the other
  assert.equal(placesVisited([walked("a", [stop("Far Mill", far.placeId), stop("Little Fern Garden")])], [], { ...list, byId: new Map([...list.byId, [far.placeId, far]]) })[1].point, null);
});

test("what one walk got wrong stays on that walk: a stop known by its company there is only a name where it stands alone", () => {
  const same = stop("Little Fern Garden", "google-fern");
  const places = placesVisited([walked("a", [WHARF, same], { completedAt: "2027-01-08T20:00:00Z", endedAt: "2027-01-08T20:00:00Z" }), walked("b", [same])], [], list);
  assert.deepEqual(places.map(({ key, point, visits }) => [key, Boolean(point), visits.length]), [[wharf.placeId, true, 1], [garden.placeId, true, 1], ["google-fern", false, 1]]);
});

test("a light that's only about where a place is says so: a street, a strip, a big park", () => {
  const strip = { ...garden, placeId: ourId(6), name: "Made-up Path", minor: true }, big = { ...garden, placeId: ourId(7), name: "Great Woods", kind: "big_park" }, all = { ...list, byId: new Map([...list.byId, [strip.placeId, strip], [big.placeId, big]]) };
  const places = placesVisited([walked("a", [GARDEN, stop("Long Street", "google-long-street"), stop("Made-up Path", strip.placeId), stop("Great Woods", big.placeId), KITCHEN, stop("The frog pond", "google-frog")])], [], all);
  assert.deepEqual(places.map(({ about }) => about), [false, true, true, true, false, false]);
});

test("a record with something missing costs itself, not the map: no name, no stop, no time", () => {
  const odd = [walked("a", [GARDEN, { point: [42.3, -71], placeId: "x" }, null, stop("  ")]), walked("b", [WHARF], { completedAt: undefined, endedAt: undefined }), walked("c", [WHARF], { completedAt: "soon", endedAt: undefined })];
  assert.deepEqual(placesVisited(odd, [], list).map(place => [place.name, place.visits.length]), [["Little Fern Garden", 1]]);
  assert.equal(arrivalOf(odd[1], odd, [], list).kind, "nowhere");
});

test("a walk ended early the first time isn't one you know when you finish it: what it reached is new", () => {
  const first = walked("a", [GARDEN], { walkId: "long", status: "ended_early", completedAt: "2027-01-09T20:00:00Z", endedAt: "2027-01-09T20:00:00Z" }), second = walked("b", [GARDEN, WHARF], { walkId: "long" }), third = walked("c", [GARDEN, WHARF], { walkId: "long", completedAt: "2027-01-11T20:00:00Z", endedAt: "2027-01-11T20:00:00Z" });
  const said = arrivalOf(second, [first], [], list);
  assert.deepEqual([said.kind, said.fresh, said.time], ["new", ["Seaport"], 2]);
  assert.equal(arrivalOf(third, [first, second], [], list).kind, "known", "nothing new, and the third time");
});
