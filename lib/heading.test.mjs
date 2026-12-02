import assert from "node:assert/strict";
import test from "node:test";
import { BUZZ, TAPS, bearing, nearStop, compassTarget, deviceHeading, shortestDelta, smoothHeading, stepDirection, takeCue, turnCue, wrongWay } from "./heading.mjs";

const near = (actual, expected, tolerance = 1) => assert.ok(Math.abs(shortestDelta(expected, actual)) <= tolerance, `${actual} ≉ ${expected}`);

// Around Faneuil Hall; 0.001° of latitude ≈ 111 m, of longitude ≈ 82 m here.
const HALL = [42.3600, -71.0560];
const north = [42.3610, -71.0560], east = [42.3600, -71.0548], south = [42.3590, -71.0560], west = [42.3600, -71.0572];

test("bearing: north, east, south and west of a Boston point", () => {
  near(bearing(HALL, north), 0);
  near(bearing(HALL, east), 90);
  near(bearing(HALL, south), 180);
  near(bearing(HALL, west), 270);
});

test("shortestDelta goes the short way round north", () => {
  assert.equal(shortestDelta(350, 10), 20);
  assert.equal(shortestDelta(10, 350), -20);
  assert.equal(Math.abs(shortestDelta(0, 180)), 180);
});

test("smoothHeading averages 359° and 1° to about 0°, never 180°", () => {
  let state = null;
  for (let i = 0; i < 20; i++) state = smoothHeading(state, i % 2 ? 1 : 359);
  near(state.heading, 0, 2);
});

test("deviceHeading: iOS compass and Android absolute, corrected to true north and for landscape", () => {
  near(deviceHeading({ webkitCompassHeading: 14 }), 0);                // facing magnetic 14° in Boston is true north
  near(deviceHeading({ webkitCompassHeading: 14 }, 90), 90);           // screen turned sideways
  near(deviceHeading({ absolute: true, alpha: 360 - 104 }), 90);       // Android: heading = 360 − alpha
  assert.equal(deviceHeading({ absolute: false, alpha: 30 }), null);  // relative orientation is never a compass
  assert.equal(deviceHeading({ webkitCompassHeading: -1 }), null);
  assert.equal(deviceHeading({}), null);
});

const turnLeft = { kind: "walk", maneuver: "TURN_LEFT", instruction: "Turn left", meters: 120, path: [east, [42.3600, -71.0549], north], end: north };
const steps = [
  { kind: "walk", maneuver: "DEPART", instruction: "Head east", meters: 100, path: [west, HALL, east], end: east },
  turnLeft,
  { kind: "arrive", maneuver: "ARRIVE", instruction: "Arrive at the stop", meters: 0, path: [], end: null },
];

test("stepDirection skips path points closer than 15 m", () => {
  near(stepDirection(turnLeft), bearing(east, north));
  assert.equal(stepDirection({ path: [] }), null);
});

test("compassTarget points at the turn, then along the next street once close", () => {
  const far = compassTarget(steps, 0, west, 10, north);
  near(far.bearing, 90);
  assert.equal(far.turning, false);

  const close = compassTarget(steps, 0, [42.3600, -71.0550], 10, north); // ~16 m from the turn
  near(close.bearing, bearing(east, north));
  assert.equal(close.turning, true);
});

test("compassTarget: a vague fix widens the close-in zone and dims the needle", () => {
  const target = compassTarget(steps, 0, [42.3600, -71.0554], 40, north); // ~50 m out, ±40 m
  assert.equal(target.turning, true);
  assert.equal(target.rough, true);
});

test("compassTarget: the last step points at the stop; nothing without a location or steps", () => {
  near(compassTarget(steps, 1, east, 10, north).bearing, bearing(east, north));
  near(compassTarget(steps, 2, east, 10, south).bearing, bearing(east, south)); // arrive has no end: use the stop
  assert.equal(compassTarget(steps, 0, null, 10, north), null);
  assert.equal(compassTarget([], 0, east, 10, north), null);
});

test("takeCue fires heads-up then get-ready once each per step", () => {
  const fired = new Set();
  assert.equal(takeCue(80, 120, fired), null);
  assert.equal(takeCue(55, 120, fired), "heads-up");
  assert.equal(takeCue(50, 120, fired), null);
  assert.equal(takeCue(25, 120, fired), "ready");
  assert.equal(takeCue(45, 120, fired), null); // backing off doesn't fire heads-up again
  assert.equal(takeCue(20, 120, fired), null);
});

test("takeCue: a first fix already close skips heads-up; short steps get nothing early", () => {
  const close = new Set();
  assert.equal(takeCue(20, 120, close), "ready");
  assert.equal(takeCue(55, 120, close), null);
  assert.equal(takeCue(40, 45, new Set()), null);   // under 60 m: no heads-up
  assert.equal(takeCue(10, 25, new Set()), null);   // under 30 m: only the turn itself
  assert.equal(takeCue(null, 120, new Set()), null);
});

test("turnCue tells left from right, and arriving from both", () => {
  assert.equal(turnCue(turnLeft), "left");
  assert.equal(turnCue({ maneuver: "TURN_SLIGHT_RIGHT" }), "right");
  assert.equal(turnCue({ maneuver: "STRAIGHT" }), "ahead");
  assert.equal(turnCue({ maneuver: "ARRIVE" }), "arrive");
});

test("one buzz means look now: turns, arrival and wrong way buzz the same; the rest are silent", () => {
  for (const name of Object.keys(TAPS)) assert.ok(BUZZ[name], name);
  for (const name of ["left", "right", "arrive", "wrong"]) {
    assert.deepEqual(BUZZ[name], [400], name);
    assert.equal(TAPS[name], 3, name);
  }
  for (const name of ["heads-up", "ready", "ahead"]) {
    assert.deepEqual(BUZZ[name], [], name);
    assert.equal(TAPS[name], 0, name);
  }
});

test("wrongWay needs 3 trustworthy fixes growing 25 m, well after the last turn", () => {
  const away = [{ metersLeft: 60, accuracy: 10 }, { metersLeft: 75, accuracy: 10 }, { metersLeft: 90, accuracy: 10 }];
  assert.equal(wrongWay(away, 20_000), true);
  assert.equal(wrongWay(away, 5_000), false);
  assert.equal(wrongWay([...away.slice(0, 2), { metersLeft: 90, accuracy: 60 }], 20_000), false);
  assert.equal(wrongWay([{ metersLeft: 60, accuracy: 10 }, { metersLeft: 70, accuracy: 10 }, { metersLeft: 80, accuracy: 10 }], 20_000), false);
  assert.equal(wrongWay([{ metersLeft: 60, accuracy: 10 }, { metersLeft: 95, accuracy: 10 }, { metersLeft: 90, accuracy: 10 }], 20_000), false);
});

test("You're here needs a good fix within 30 m, then holds until 50 m away", () => {
  assert.equal(nearStop(false, 25, 10), true);
  assert.equal(nearStop(false, 25, 40), false, "a vague fix can't call it early");
  assert.equal(nearStop(false, 35, 5), false);
  assert.equal(nearStop(true, 45, 60), true, "GPS wobble doesn't flicker it off");
  assert.equal(nearStop(true, 55, 5), false);
  assert.equal(nearStop(false, NaN, 5), false);
});
