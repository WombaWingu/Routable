// What Your Boston may show as a light: the times somebody stopped at a place, and nothing else. Everyone and everything here is made up.
import assert from "node:assert/strict";
import test from "node:test";
import { ourId } from "./open-places.mjs";
import { plainName } from "./place-names.mjs";
import { arrivalOf, placesVisited, putOnMap, unknownNames } from "./visits.mjs";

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

// Names nobody's list has, as findNames answers them. The Copper Kettle and Two Moons are two streets apart; the Lantern has a branch beside them and one across the river.
const [KETTLE, MOONS, LANTERN, FAR] = [[42.3503, -71.0809], [42.3521, -71.0744], [42.349, -71.0822], [42.3731, -71.1190]];
const looked = { ...list, found: new Map(Object.entries({ "copper kettle": { spots: [KETTLE] }, "two moons": { spots: [MOONS] }, lantern: { spots: [FAR, LANTERN] }, "distant drum": { spots: [[42.2551, -71.1263]] }, "tidewater": { n: 2 } }).map(([name, hit]) => [plainName(name), { about: false, ...hit }])) };
const byName = (stops, more) => { const id = `logged:${stops.map(one => one.name)}`; return placesVisited([{ id, walkId: id, title: "Sunday", category: "Logged excursion", completedAt: "2027-01-10T17:00:00Z", stops: stops.length }], [{ id, stops }], { ...looked, ...more }).map(({ name, point, by, maybe }) => [name, point, by, maybe]); };

test("two names on one walk that lead to one corner of Boston bear each other out; one by itself is a guess, for you to say", () => {
  assert.deepEqual(byName([stop("Copper Kettle", "google-a"), stop("Two Moons", "google-b"), stop("Viewpoint", "google-c")]), [["Copper Kettle", KETTLE, "name", null], ["Two Moons", MOONS, "name", null], ["Viewpoint", null, null, null]]);
  assert.deepEqual(byName([stop("Copper Kettle"), stop("Viewpoint")]), [["Copper Kettle", null, null, KETTLE], ["Viewpoint", null, null, null]]);
  assert.deepEqual(byName([stop("Copper Kettle"), stop("Distant Drum")]).map(([, point]) => point), [null, null], "eleven kilometres apart they say nothing for each other");
  assert.deepEqual(byName([stop("Copper Kettle"), stop("The Copper Kettle, Boston")]).map(([, point]) => point), [null, null], "nor does the same name twice");
});

test("of a name's branches it's the one beside the rest of the walk, or none; and a stop we know by its id speaks for them all", () => {
  assert.deepEqual(byName([stop("Lantern"), stop("Copper Kettle")]), [["Lantern", LANTERN, "name", null], ["Copper Kettle", KETTLE, "name", null]]);
  assert.deepEqual(byName([GARDEN, stop("Lantern")])[1], ["Lantern", LANTERN, "name", null]);
  assert.deepEqual(byName([stop("Lantern")]), [["Lantern", null, null, null]], "alone it could be either, and we don't pick");
  assert.deepEqual(byName([stop("Tidewater"), stop("Little Fern Garden", garden.placeId)])[0], ["Tidewater", [42.352, -71.041], "name", null], "a name that's one of ours is that place");
});

test("a name with branches needs closer company, for the one you were at may be missing; and a guess is the one nearest the rest of the walk, or none", () => {
  const near = [42.3612, -71.0809], found = new Map([...looked.found, ["paper crane", { spots: [near, FAR], about: false }], ["lone lamp", { spots: [near], about: false }]]); // near: 1.2 km from the Kettle
  assert.deepEqual(byName([stop("Paper Crane"), stop("Copper Kettle")], { found })[0], ["Paper Crane", null, null, near], "no light, and the guess isn't the one across the river");
  assert.deepEqual(byName([stop("Lone Lamp"), stop("Copper Kettle")], { found })[0], ["Lone Lamp", near, "name", null], "with one place only, that's near enough");
  assert.deepEqual(byName([GARDEN, stop("Distant Drum")])[1], ["Distant Drum", null, null, null], "eleven kilometres from where you were it isn't even a guess");
  const hoods = new Map([...found, ["chinatown", { spots: [[42.3496, -71.0621]], about: true }], ["downtown", { spots: [[42.3555, -71.0605]], about: true }]]);
  assert.deepEqual(byName([stop("Chinatown"), stop("Downtown")], { found: hoods }).map(([, point]) => point), [null, null], "two neighborhoods say nothing for each other: every city has those");
  assert.deepEqual(byName([stop("Chinatown"), stop("Two Moons")], { found: hoods }).map(([, point]) => point), [[42.3496, -71.0621], MOONS], "a place and a neighborhood do");
  const beside = [42.3585, -71.0809], branches = new Map([...found, ["paper crane", { spots: [beside, FAR], about: false }]]), kettle = spot => ({ ...stop("Copper Kettle"), ...(spot && { spot: [...spot, 1] }) }); // beside: 0.9 km from the Kettle
  for (const spot of [null, [42.3468, -71.0809]]) assert.deepEqual(byName([stop("Paper Crane"), kettle(spot)], { found: branches })[0], ["Paper Crane", beside, "name", null], "and moving the Kettle 400 m by hand doesn't put it out");
});

test("a stop of our walks and the same place added by name are one light, with both times", () => {
  const found = new Map([...looked.found, ["frog rink", { spots: [[42.356, -71.066]], about: false }]]), logged = { id: "h", walkId: "logged:1", title: "Sunday", category: "Logged excursion", completedAt: "2027-01-09T17:00:00Z", stops: 2 };
  const places = placesVisited([walked("a", [GARDEN, stop("The frog pond", "google-frog")]), logged], [{ id: "logged:1", stops: [stop("Frog Rink", "google-other"), stop("Two Moons")] }], { ...looked, found });
  assert.deepEqual(places.map(({ name, visits }) => [name, visits.length]), [["Frog Rink", 2], ["Two Moons", 1], ["Little Fern Garden", 1]]);
  const corner = [42.3515, -71.0712], lights = new Map([...list.lights, ["name:any bakery", [...corner, "Back Bay", 1]]]), both = placesVisited([walked("a", [GARDEN, stop("Any bakery")]), walked("b", [GARDEN, stop("Any Bakery", "google-bakery")])], [], { ...looked, lights, found: new Map([["any bakery", { spots: [corner], about: true }]]) });
  assert.deepEqual(both.map(({ name, visits }) => [name, visits.length]), [["Little Fern Garden", 2], ["Any bakery", 2]], "also where the light is only about there");
});

test("what needs looking up is what nobody knows: not a stop with a place of ours, a light, or a spot you gave it", () => {
  assert.deepEqual(unknownNames([walked("a", [GARDEN, WHARF, KITCHEN, stop("Long Street", "google-long-street"), { ...stop("Viewpoint"), spot: [42.35, -71.05, 1] }, stop("Aunt Rosa’s kitchen ")])], [], list), ["Aunt Rosa’s kitchen"]);
});

test("a place you put on the map is there for every time you were at it, on any walk; the last hand counts; and it goes with its walks", () => {
  const view = stop("Viewpoint", "google-view"), logged = { id: "h", walkId: "logged:1", title: "Sunday", category: "Logged excursion", completedAt: "2027-01-09T17:00:00Z", stops: 2 }, walk = { id: "logged:1", stops: [KITCHEN, view] };
  const before = { completions: [walked("a", [GARDEN, view]), logged, walked("b", [GARDEN])], customWalks: [walk, { id: "logged:2", stops: [KITCHEN] }] }, once = putOnMap(before, "google-view", [42.36, -71.05, 100], [], list);
  assert.equal(once.completions[2], before.completions[2], "a walk that wasn't there is the very same record"); assert.equal(once.customWalks[1], before.customWalks[1]);
  assert.equal(before.completions[0].walked[1].spot, undefined, "and what was isn't changed in place");
  const seen = ({ completions, customWalks }) => placesVisited(completions, customWalks, list).find(place => place.key === "google-view");
  assert.deepEqual([seen(once).point, seen(once).by, seen(once).area, seen(once).visits.length], [[42.36, -71.05], "you", "Downtown", 2]);
  const twice = putOnMap(once, "google-view", [42.352, -71.043, 200], [], list);
  assert.deepEqual(seen(twice).point, [42.352, -71.043]);
  const older = { ...twice, customWalks: once.customWalks }; // one phone has the first spot still
  assert.deepEqual(seen(older).point, [42.352, -71.043], "whichever record it's in, the later one");
  assert.deepEqual(seen({ ...twice, completions: twice.completions.slice(2) }), undefined, "both walks deleted: nothing of it is left");
  assert.doesNotMatch(JSON.stringify({ completions: twice.completions.slice(2), customWalks: [] }), /42\.352,/);
});

test("moved by hand, a place found by its name stays the one it was: under the same key, every time at it, whatever id each walk had for it", () => {
  const wharves = [stop("Tidewater"), stop("Tidewater", "google-other"), WHARF], before = { completions: wharves.map((one, i) => walked("abc"[i], [one, GARDEN])), customWalks: [] };
  const seen = ({ completions }) => placesVisited(completions, [], looked).filter(({ name }) => name !== GARDEN.name).map(({ key, point, by, visits }) => [key, point, by, visits.length]);
  assert.deepEqual(seen(before), [[wharf.placeId, [42.352, -71.041], "name", 3]]);
  const moved = putOnMap(before, wharf.placeId, [42.3535, -71.0405, 100], [], looked), again = putOnMap(moved, wharf.placeId, [42.3541, -71.0399, 200], [], looked);
  assert.deepEqual(seen(moved), [[wharf.placeId, [42.3535, -71.0405], "you", 3]]);
  assert.deepEqual(seen(again), [[wharf.placeId, [42.3541, -71.0399], "you", 3]]);
  assert.deepEqual(seen({ completions: [...again.completions, walked("d", [stop("Tidewater", "google-third"), GARDEN])] }), [[wharf.placeId, [42.3541, -71.0399], "you", 4]], "and the next time you're there it's that place, too");
  const found = new Map([...looked.found, ["frog rink", { spots: [[42.356, -71.066]], about: false }]]), rink = [walked("a", [stop("Frog Rink", "google-rink"), GARDEN])]; // a stop of our own walks by another name
  const [{ key }] = placesVisited(rink, [], { ...looked, found }), after = putOnMap({ completions: rink }, key, [42.357, -71.067, 100], [], { ...looked, found });
  assert.deepEqual([key, placesVisited(after.completions, [], { ...looked, found })[0].key], ["google-frog", "google-frog"]);
});

test("your own spot outranks a name and what's only about there; a broken one is none", () => {
  const spot = [42.3505, -71.0811, 5];
  assert.deepEqual(byName([{ ...stop("Copper Kettle"), spot }, stop("Two Moons")])[0], ["Copper Kettle", [42.3505, -71.0811], "you", null]);
  const [street] = placesVisited([walked("a", [{ ...stop("Long Street", "google-long-street"), spot }])], [], list);
  assert.deepEqual([street.point, street.about], [[42.3505, -71.0811], false]);
  for (const broken of [null, "here", [42.35], [NaN, -71], ["42", "-71"]]) assert.equal(placesVisited([walked("a", [{ ...KITCHEN, spot: broken }])], [], list)[0].point, null);
});

test("a stop of our walks that has no id of anybody's has its light by its name", () => {
  const [rink] = placesVisited([walked("a", [stop("Skate at the Yard")])], [], { ...list, lights: new Map([...list.lights, ["name:skate at the yard", [42.364, -71.081, ""]]]) });
  assert.deepEqual([rink.point, rink.by], [[42.364, -71.081], null]);
});
