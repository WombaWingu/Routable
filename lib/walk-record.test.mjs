import test from "node:test";
import assert from "node:assert/strict";
import { endPanel, endedAs, factsOf, keepable, walkRecord, legible } from "./walk-record.mjs";

const stops = ["Paul Revere House", "Old North Church", "Copp’s Hill", "Long Wharf"].map((name, i) => ({ name, note: "", placeId: `p${i}`, point: [42.36 + i / 1000, -71.05] }));
const path = Array.from({ length: 31 }, (_, i) => [42.36 + i / 10000, -71.05]);
const walk = { id: "north-end", title: "North End", area: "North End", category: "History", stops, path };
const stats = { miles: 1.4, minutes: 38 };
const run = { activityId: "run-1", startedAt: "2026-12-20T18:00:00.000Z" };
const at = "2026-12-20T19:10:00.000Z";
const record = more => walkRecord(walk, stats, { run, step: 3, arrived: true, skipped: [], endedAt: at, ...more });

test("a finished walk: how long it really took beside what the route said, and the stops reached", () => {
  const done = record({ finished: true, skipped: [1] });
  assert.equal(done.id, "run-1");
  assert.equal(done.status, "completed");
  assert.deepEqual([done.startedAt, done.completedAt, done.took], [run.startedAt, at, 70]);
  assert.deepEqual(done.planned, { miles: 1.4, minutes: 38, stops: 4 });
  assert.deepEqual(done.walked.map(stop => stop.name), ["Paul Revere House", "Copp’s Hill", "Long Wharf"]);
  assert.deepEqual([done.visited, done.skipped], [[0, 2, 3], [1]]);
  assert.equal(done.miles, 1.4);
  assert.equal(done.path.length, 31);
});

test("ended early: only the stops reached, the line only that far, and no distance, which nobody measured", () => {
  const early = record({ step: 2, arrived: false });
  assert.equal(early.status, "ended_early");
  assert.deepEqual(early.walked.map(stop => stop.name), ["Paul Revere House", "Old North Church"]);
  assert.equal(early.miles, null);
  assert.deepEqual(early.path.at(-1), [42.361, -71.05]);
  assert.equal(endedAs(early), "Ended at Old North Church");
  assert.equal(endedAs(record({ step: 0, arrived: false })), "Ended before the first stop");
  assert.equal(endedAs(record({ finished: true })), null);
  assert.equal(record({ step: 2, arrived: true }).walked.length, 3, "at a stop: reached");
});

test("ended before the first stop: nothing to keep, unless something was made on the way", () => {
  const none = record({ step: 0, arrived: false });
  assert.equal(keepable(none, 0), false);
  assert.equal(keepable(none, 2), true);
  assert.deepEqual([none.walked, none.path], [[], []]);
  assert.equal(keepable(record({ step: 0, arrived: true }), 0), true);
});

test("a time nobody measured is never made up", () => {
  assert.equal(record({ run: { activityId: "x" } }).took, null);
  assert.equal(record({ run: { activityId: "x", startedAt: "2026-12-20T20:00:00.000Z" } }).took, null, "a clock set back");
});

test("a walk's facts say which numbers are the route's and which are yours", () => {
  assert.equal(factsOf(record({ finished: true })), "1.4 mi route · 4 stops · 1 h 10 min");
  assert.equal(factsOf(record({ step: 1, arrived: false })), "1 stop · 1 h 10 min");
  assert.equal(factsOf({ miles: 1.43, minutes: 38, stops: 4 }), "1.4 mi route · 4 stops · about 38 min", "before times were kept");
});

test("End says exactly what will be kept", () => {
  const say = (step, arrived, photos, skipped = []) => endPanel(walk, { step, arrived, skipped, photos });
  assert.equal(say(0, false, 0), "You haven’t reached a stop yet, so this walk won’t go to your Boston.");
  assert.equal(say(0, false, 2), "You haven’t reached a stop yet. Your 2 photos go to your Boston with this walk.");
  assert.equal(say(0, true, 0), "Paul Revere House goes to your Boston.");
  assert.equal(say(1, true, 1), "Paul Revere House and Old North Church go to your Boston, with your photo.");
  assert.equal(say(2, true, 3), "Paul Revere House, Old North Church and 1 other stop go to your Boston, with your 3 photos.");
  assert.equal(say(2, true, 0, [0]), "Old North Church and Copp’s Hill go to your Boston.");
});

test("what Me can show of the walks it has: an unreadable day or an empty stop costs that record, not the page, and nothing kept is changed", () => {
  const fine = { id: "a", completedAt: "2027-01-10T20:00:00Z", walked: [{ name: "One" }] }, hole = { id: "b", completedAt: "2027-01-11T20:00:00Z", walked: [null, { name: "Two" }] }, kept = [fine, hole, { id: "c", completedAt: "soon" }, null, { id: "d" }];
  const shown = legible(kept);
  assert.deepEqual(shown.map(item => item.id), ["a", "b", "d"]);
  assert.equal(shown[0], fine); assert.deepEqual(shown[1].walked, [{ name: "Two" }]); assert.equal(hole.walked.length, 2);
  for (const none of ["three", "", 3, 0, true, false, {}, { length: 1 }]) assert.deepEqual([legible([{ ...fine, walked: none }])[0].walked, legible([{ ...fine, path: none }])[0].path], [undefined, []], `${JSON.stringify(none)} is no list`);
  assert.deepEqual(legible([{ ...fine, path: "a line" }, { ...fine, path: [null, [42.3, -71.06], ["x", 1]] }]).map(item => item.path), [[], [[42.3, -71.06]]]);
  assert.deepEqual(legible([{ ...fine, title: {}, area: [{}] }]).map(({ title, area }) => [title, area]), [[undefined, undefined]], "words that are none can't be shown");
  const whole = { ...fine, title: "Three", area: null, path: [[42.3, -71.06], [42.31, -71.05]] }; assert.equal(legible([whole])[0], whole, "a sound one is the very same");
});
