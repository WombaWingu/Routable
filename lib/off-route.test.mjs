import test from "node:test";
import assert from "node:assert/strict";
import { awayFrom, followRoute, OFF_M, startTrack } from "./off-route.mjs";
import { destination } from "./nav-camera.mjs";

// A leg on real streets' scale: 400 m north, then 400 m east. Points are placed in meters from the corner it starts at.
const START = [42.3554, -71.0655];
const at = (north, east) => destination(destination(START, 0, north), 90, east);
const steps = [
  { kind: "walk", instruction: "Head north", meters: 400, path: [at(0, 0), at(200, 0), at(400, 0)], end: at(400, 0) },
  { kind: "walk", instruction: "Turn right", meters: 400, path: [at(400, 0), at(400, 400)], end: at(400, 400) },
  { kind: "walk", instruction: "Turn left", meters: 200, path: [at(400, 400), at(600, 400)], end: at(600, 400) },
  { kind: "arrive", instruction: "Arrive", meters: 0, path: [], end: null },
];
/** Fixes 3 s apart: [north, east, accuracy]. Returns the track after each, following the steps as the page does. */
function walk(points, { track = startTrack(), index = 0, from = 0 } = {}) {
  const seen = [];
  points.forEach(([north, east, accuracy = 8], i) => {
    track = followRoute(track, { steps, index, fix: { point: at(north, east), accuracy, at: from + (i + 1) * 3000 } });
    index = track.index;
    seen.push(track);
  });
  return { track, seen, off: seen.map(item => item.off), index };
}
const line = (n, make) => Array.from({ length: n }, (_, i) => make(i));

test("how far a point is from a line: to its nearest stretch, not its nearest corner", () => {
  assert.ok(Math.abs(awayFrom(at(100, 30), steps[0].path) - 30) < 1);
  assert.ok(Math.abs(awayFrom(at(-40, 0), steps[0].path) - 40) < 1); // before its start
  assert.equal(awayFrom(at(0, 0), []), Infinity);
});

test("walking the route, with ordinary GPS wobble on either side, is never off it", () => {
  const wobble = [0, 18, -22, 30, -12, 25, -35, 8, 40, -15]; // meters off the line; downtown fixes are 7 to 13 m out on average
  const { off, index } = walk(line(40, i => [i * 10, wobble[i % 10], 12]));
  assert.ok(off.every(item => !item));
  assert.equal(index, 1); // and it turned at the corner
});

test("a missed turn: off the route after three good fixes in a row, not the first", () => {
  const { off, track } = walk([...line(20, i => [i * 20, 0]), [425, 0], [440, 0], [455, 0], [470, 0], [485, 0], [500, 0], [515, 0], [530, 0]]);
  const first = off.findIndex(Boolean);
  assert.ok(first >= 0, "it was noticed");
  assert.ok([425, 440, 455, 470, 485, 500, 515, 530][first - 20] <= 400 + 100, "within about 100 m of the turn");
  assert.ok(track.away > OFF_M);
});

test("one bad jump, or a run of vague fixes, says nothing", () => {
  const on = line(10, i => [i * 15, 0]);
  assert.ok(walk([...on, [150, 180], [165, 0], [180, 160], [195, 0]]).off.every(item => !item));
  assert.ok(walk([...on, ...line(10, i => [150 + i, 150, 90])]).off.every(item => !item)); // 90 m of doubt isn't 150 m off
});

test("a vague fix never takes back what good ones said, and never moves a step on", () => {
  const off = walk([...line(10, i => [i * 15, 0]), ...line(6, i => [150, 60 + i * 15])]);
  assert.equal(off.track.off, true);
  assert.equal(walk([[150, 0, 120], [150, 0, 200]], { ...off, from: 100_000 }).track.off, true);
  assert.equal(walk([[400, 0, 200]]).index, 0); // on the corner, give or take 200 m
});

test("an iPhone with Precise Location off: after three such fixes it's no location to follow, until a real one comes", () => {
  const { seen, track } = walk(line(4, () => [100, 0, 2500]));
  assert.deepEqual(seen.map(item => item.vague), [false, false, true, true]);
  assert.equal(walk([[100, 0, 12]], { track, from: 60_000 }).track.vague, false);
  assert.equal(walk([[100, 0, null], [100, 0, NaN], [100, 0, null]]).track.vague, true); // unknown is vague
});

test("back on the line for two good fixes and it's over", () => {
  const off = walk([...line(10, i => [i * 15, 0]), ...line(6, i => [150, 60 + i * 15])]);
  const back = walk([[150, 60], [155, 20], [165, 5]], { ...off, from: 60_000 });
  assert.deepEqual(back.off, [true, true, false]);
});

test("cut across to a later part of the route: the directions pick up there, and it isn't off", () => {
  const { off, index } = walk([...line(12, i => [i * 20, 0]), [260, 40], [300, 80], [340, 120], [380, 160], [398, 200], [400, 220], [400, 240]]);
  assert.equal(index, 1);          // Turn right was missed, and is behind you: you're on the street it leads to
  assert.equal(off.at(-1), false);
});

test("starting away from the line (inside the place you just left) isn't off it, until it's plainly somewhere else", () => {
  assert.ok(walk(line(6, () => [0, -70])).off.every(item => !item));
  assert.ok(walk(line(6, i => [-150, -100 - i * 10])).off.at(-1));
});

test("near the stop it's arriving, not off", () => {
  const near = walk([...line(5, i => [400 + i * 30, 400]), ...line(5, i => [590, 460 + i])], { index: 2 });
  assert.ok(near.off.every(item => !item)); // the door is around the corner from where the line ends
});

test("Keep going: quiet for the rest of that detour, and it speaks again only after you've been back on the route", () => {
  const off = walk([...line(10, i => [i * 15, 0]), ...line(6, i => [150, 60 + i * 15])]);
  const quiet = { ...off, track: { ...off.track, quiet: true } };
  const on = walk(line(10, i => [160 + i * 10, 200]), { ...quiet, from: 60_000 });
  assert.ok(on.seen.every(item => item.quiet));
  const back = walk([[250, 0], [260, 0], [270, 0]], { index: on.index, track: on.track, from: 120_000 });
  assert.deepEqual([back.track.off, back.track.quiet], [false, false]);
  const again = walk(line(6, i => [280, 60 + i * 15]), { index: back.index, track: back.track, from: 180_000 });
  assert.deepEqual([again.track.off, again.track.quiet], [true, false]);
});

test("an old fix (the phone was asleep) decides nothing", () => {
  const { track, index } = walk(line(10, i => [i * 15, 0]));
  const next = followRoute(track, { steps, index, fix: { point: at(150, 300), accuracy: 8, at: 1000 } }); // older than the last
  assert.equal(next, track);
});

test("no steps, or no fix: nothing to say", () => {
  const track = startTrack();
  assert.equal(followRoute(track, { steps: [], index: 0, fix: { point: START, accuracy: 5, at: 1 } }), track);
  assert.equal(followRoute(track, { steps, index: 0, fix: null }), track);
});

// Whatever the GPS does, a walker who's within 35 m of the line is never told they're off it, and the step never goes back.
test("property: 300 noisy walks along the route raise no false alarm, and the steps only go forward", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 300; run++) {
    let track = startTrack(), index = 0;
    for (let m = 0, t = 0; m < 1000; m += 5 + random() * 12) {
      const [north, east] = m < 400 ? [m, 0] : m < 800 ? [400, m - 400] : [m - 400, 400];
      const accuracy = 5 + random() * 30, noise = () => (random() - 0.5) * 2 * Math.min(accuracy, 24);
      track = followRoute(track, { steps, index, fix: { point: at(north + noise(), east + noise()), accuracy, at: (t += 3000) } });
      assert.equal(track.off, false, `run ${run}, ${Math.round(m)} m along`);
      assert.ok(track.index >= index);
      index = track.index;
    }
  }
});
