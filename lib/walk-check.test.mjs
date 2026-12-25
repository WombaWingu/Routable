import assert from "node:assert/strict";
import test from "node:test";
import { checkWalk } from "./walk-check.mjs";

const at = (name, lat, extra = {}) => ({ name, placeId: `id-${name}`, point: [lat, -71.06], ...extra });
const always = { periods: [0, 1, 2, 3, 4, 5, 6].map(day => ({ open: { day, hour: 9, minute: 0 }, close: { day, hour: 17, minute: 0 } })) };
const noon = new Date("2027-01-14T17:00:00Z"); // a Thursday, noon in Boston
const about = known => stop => known[stop.name] ?? null;
const KNOWN = { Library: { visitTime: 30, cost: 0, hours: always }, Bakery: { visitTime: 20, cost: 7, hours: null, guess: ["cost", "visitTime"] }, Park: { visitTime: 30, cost: 0, hours: null, open: true } };
const stops = [at("Library", 42.300), at("Bakery", 42.303), at("Park", 42.306)];

test("what a walk you've put together comes to: the walking, the stays, the money, when you'd get to each stop", () => {
  const walk = checkWalk(stops, { when: noon, about: about(KNOWN) });
  assert.equal(walk.arrive.length, 3);
  assert.deepEqual([walk.arrive[0], walk.stayMin, walk.cost], [0, 80, 7]);
  assert.equal(walk.totalMin, walk.walkMin + walk.stayMin);
  assert.equal(walk.arrive[1], 30 + walk.legs[0]);
  assert.deepEqual(walk.status, ["open", "unknown", "unknown"]);
  assert.equal(walk.guessed, true, "what it costs is a guess from the kind of place, and is said to be");
  assert.equal(checkWalk([stops[0]], { when: noon, about: about({ Library: { ...KNOWN.Library, guess: ["visitTime"] } }) }).guessed, false, "how long you'd stay is \"about\" anyway");
  assert.deepEqual(walk.notes, [], "nothing is in the way");
});

test("the walk to the first stop counts when you say where you set off", () => {
  const walk = checkWalk(stops, { start: [42.297, -71.06], when: noon, about: about(KNOWN) });
  assert.ok(walk.arrive[0] > 0);
});

test("a stop that's shut when you'd get there is said, by name and time, and stays in the walk", () => {
  const late = new Date("2027-01-14T21:50:00Z"); // 4:50 pm
  const [note] = checkWalk([stops[1], stops[0]], { when: late, about: about(KNOWN) }).notes;
  assert.deepEqual([note.kind, note.index], ["closed", 1]);
  assert.match(note.text, /^Library is closed when you’d get there, about 5:\d\d pm\.$/);
});

test("closing soon after you'd get there is a caution", () => {
  const [note] = checkWalk([stops[0]], { when: new Date("2027-01-14T21:40:00Z"), about: about(KNOWN) }).notes;
  assert.equal(note.kind, "closes-soon");
});

test("only a limit you set yourself can be broken, and the note says by how much", () => {
  const free = checkWalk(stops, { when: noon, about: about(KNOWN), limits: { minutes: 60, budget: 5 } });
  assert.deepEqual(free.notes.map(note => note.kind), ["time", "money"]);
  assert.match(free.notes[0].text, /^About 1 h \d+ min in all, longer than the 1 h you set\.$/);
  assert.match(free.notes[1].text, /^About \$7 a person, over the \$5 you set\.$/);
  assert.deepEqual(checkWalk(stops, { when: noon, about: about(KNOWN), limits: { minutes: null, budget: null } }).notes, []);
});

test("a price or a stay nobody knows isn't free and isn't zero minutes", () => {
  const walk = checkWalk([stops[0], at("Somewhere", 42.303)], { when: noon, about: about(KNOWN), limits: { budget: 0 } });
  assert.equal(walk.unpriced, 1);
  assert.equal(walk.cost, 0);
  assert.ok(walk.stayMin > 30);
  assert.match(walk.notes[0].text, /what Somewhere costs/);
});

test("a long way between two stops is said once, for the longest", () => {
  const walk = checkWalk([stops[0], at("Bakery", 42.340)], { when: noon, about: about(KNOWN), limits: { leg: 20 } });
  assert.deepEqual(walk.notes.map(note => [note.kind, note.index]), [["far", 1]]);
  assert.match(walk.notes[0].text, /^\d+ min on foot to Bakery, farther than you like to walk at one go\.$/);
});

test("one stop, or none", () => {
  assert.deepEqual(checkWalk([], { when: noon, about: () => null }), { walkMin: 0, stayMin: 0, totalMin: 0, cost: 0, unpriced: 0, guessed: false, legs: [], arrive: [], status: [], shut: [], notes: [] });
  assert.equal(checkWalk([stops[0]], { when: noon, about: about(KNOWN) }).totalMin, 30);
});

test("a closure with dates is said with its last day, whatever the hours say, and only on those days", () => {
  const shut = { ...KNOWN, Library: { ...KNOWN.Library, closed: [["2027-01-12", "2027-01-20"]] }, Park: { ...KNOWN.Park, closed: [["2027-01-14", "2027-01-14"]] } };
  const walk = checkWalk(stops, { when: noon, about: about(shut) });
  assert.deepEqual(walk.status, ["closed", "unknown", "closed"]);
  assert.deepEqual(walk.shut, ["closed through January 20", null, "closed that day"]);
  assert.deepEqual(walk.notes.map(note => note.text), ["Library is closed through January 20.", "Park is closed that day."]);
  const after = checkWalk(stops, { when: new Date("2027-01-21T17:00:00Z"), about: about(shut) });
  assert.deepEqual([after.status[0], after.shut[0], after.notes.length], ["open", null, 0]);
});
