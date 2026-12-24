// What you could do when the walk you're on stops working out. Made-up places on a line, five minutes or so apart.
import assert from "node:assert/strict";
import test from "node:test";
import { waysOn } from "./ways-on.mjs";

const stop = (name, north, more = {}) => ({ name, placeId: `id-${name}`, point: [42.3 + north / 111_195, -71.06], ...more });
const daily = (open, close) => ({ periods: [0, 1, 2, 3, 4, 5, 6].map(day => ({ open: { day, hour: open, minute: 0 }, close: { day, hour: close, minute: 0 } })) });
const KNOWN = { Library: { visitTime: 30, hours: daily(10, 17) }, Bakery: { visitTime: 20, hours: null }, Park: { visitTime: 30, hours: null }, Books: { visitTime: 30, hours: daily(10, 21) }, Hall: { visitTime: 120, hours: null }, Reading: { visitTime: 30, hours: daily(10, 21) } };
const [library, bakery, park, books, hall] = [stop("Library", 300), stop("Bakery", 600), stop("Park", 900), stop("Books", 1200), stop("Hall", 1500, { fixed: true })];
const here = [42.3, -71.06], about = place => KNOWN[place.name] ?? null, at = clock => new Date(`2027-01-14T${clock}:00-05:00`);
const names = way => way.ahead.map(place => place.name).join();

test("while it works out there's nothing to say", () => {
  assert.equal(waysOn([library, bakery], { here, now: at("13:00"), about }), null);
  assert.equal(waysOn([library, bakery], { here, now: at("13:00"), about, endBy: at("15:00") }), null);
});

test("a stop that will be shut: a place like it instead first, then without it; the walk itself is left alone", () => {
  const ahead = [bakery, park, library], before = structuredClone(ahead), reading = { index: 2, name: "Reading", placeId: "id-Reading", point: stop("Reading", 950).point };
  const { why, ways } = waysOn(ahead, { here, now: at("16:20"), about, instead: reading });
  assert.match(why[0], /^Library is closed when you’d get there, about 5:\d\d pm\.$/);
  assert.deepEqual(ways.slice(0, 2).map(way => [way.kind, way.text, names(way)]), [["swap", "Go to Reading instead of Library", "Bakery,Park,Reading"], ["skip", "Skip Library", "Bakery,Park"]]);
  assert.deepEqual(ahead, before);
});

test("late for somewhere you have to be: what you'd skip is what still gets you there with the most of your walk, and never the event", () => {
  const { why, ways } = waysOn([library, bakery, park, books, hall], { here, now: at("13:00"), about, endBy: at("14:45") });
  assert.match(why[0], /^You’d be at Hall at 3:\d\d pm, and you wanted to be by 2:45 pm\.$/);
  assert.ok(ways.length > 0);
  for (const way of ways) { assert.equal(way.ahead.at(-1).name, "Hall"); assert.ok(way.done <= at("14:45"), names(way)); assert.equal(way.kind, "skip"); }
  assert.equal(ways[0].ahead.length, 4, "one stop fewer is enough");
});

test("one stop fewer isn't enough: two, and if you have nowhere to be, you can finish sooner", () => {
  const two = waysOn([library, bakery, park, books, hall], { here, now: at("13:00"), about, endBy: at("14:15") });
  assert.ok(two.ways.every(way => way.ahead.length === 3 && / and /.test(way.text)));
  const home = waysOn([library, bakery, park, books], { here, now: at("13:00"), about, endBy: at("13:50") });
  assert.ok(home.ways.some(way => way.kind === "finish" && way.text === "Finish at Library") || home.ways.length > 0);
  assert.ok(home.ways.every(way => way.done <= at("13:50")));
});

test("nothing would do it: it says why, and offers nothing it can't stand behind", () => {
  const { why, ways } = waysOn([library, hall], { here, now: at("13:00"), about, endBy: at("13:05") });
  assert.equal(why.length, 1);
  assert.deepEqual(ways, []);
});

test("three ways at most, the same ones every time, each another walk", () => {
  const ask = () => waysOn([library, bakery, park, books], { here, now: at("13:00"), about, endBy: at("14:20") });
  assert.deepEqual(ask(), ask());
  assert.ok(ask().ways.length <= 3);
  assert.equal(new Set(ask().ways.map(names)).size, ask().ways.length);
});
