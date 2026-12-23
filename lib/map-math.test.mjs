import assert from "node:assert/strict";
import test from "node:test";
import { anyInView, roomFor, screenOf, zoomAt } from "../app/map-math.js";

// Whether the map still shows any of the walks: if it does, a filter leaves the camera alone.
const boston = { center: [42.355, -71.07], zoom: 14, width: 390, height: 600 };
const walk = (...path) => ({ path });
test("a walk with one point on the screen counts, one just outside doesn't", () => {
  assert.equal(anyInView([walk([42.5, -71.07], [42.355, -71.07])], boston), true);
  assert.equal(anyInView([walk([42.5, -71.07], [42.4, -71.07])], boston), false);
  assert.equal(anyInView([], boston), false);
});
test("what the sheet covers isn't seen: the strip at the bottom of a phone, the panel at the left of a wide screen", () => {
  const south = [walk([42.345, -71.07])], west = [walk([42.355, -71.078])];
  assert.equal(anyInView(south, boston), true);
  assert.equal(anyInView(south, boston, { bottom: 300 }), false);
  assert.equal(anyInView(west, boston), true);
  assert.equal(anyInView(west, boston, { left: 150 }), false);
});

// Room for the chosen pin beside a place's card. The card's top edge is 292 px down a map 390 px wide; a pin keeps 44 px clear of it.
const beside = { width: 390, edge: 292 }, room = (y, ...others) => roomFor([195, y], beside, others.map(y => [195, y]));
test("a pin that's clear of the card leaves the map alone; a covered one comes up until it is", () => {
  assert.deepEqual(room(200), [0, 0]);
  assert.deepEqual(room(20), [0, 0], "high up, but in sight");
  assert.deepEqual(room(248), [0, 0]);
  assert.deepEqual(room(249), [0, 1]);
  assert.deepEqual(room(330), [0, 82]);
  assert.deepEqual([room(248.3), room(329.6)], [[0, 0], [0, 82]], "whole pixels: nothing sets off for a third of one");
});
test("as the card comes, one move makes room for all of the walk's pins when it can", () => {
  assert.deepEqual(room(96, 96, 280, 198, 276), [0, 32], "the chosen one was clear already");
  assert.deepEqual(room(280, 96, 280, 198, 276), [0, 32]);
  assert.deepEqual(room(96, 96, 120), [0, 0], "all of them clear");
  assert.deepEqual(room(100, 76, 280), [0, 32], "the highest one keeps 44 px to the top");
});
test("when that would push the walk's highest pin off the top, only the chosen one counts", () => {
  assert.deepEqual(room(100, 75, 280), [0, 0]);
  assert.deepEqual(room(60, 60, 400), [0, 0]);
  assert.deepEqual(room(400, 60, 400), [0, 152]);
});
test("a pin that's out of sight comes in, 44 px from the edge it was behind", () => {
  assert.deepEqual(roomFor([-30, 200], beside), [-74, 0]);
  assert.deepEqual(roomFor([500, 200], beside), [154, 0]);
  assert.deepEqual(roomFor([195, -10], beside), [0, -54]);
  assert.deepEqual(roomFor([4, 200], beside), [0, 0], "at the edge is in sight");
});

// The arithmetic both maps share: where a point shows, and the view after a pan or a zoom.
const near = (actual, expected, message) => actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < 1e-6, `${message}: ${actual} instead of ${expected}`));
test("a view's centre shows in the middle of the map, and the map goes as far as it's told", () => {
  near(screenOf(boston)(boston.center), [195, 300], "the centre");
  const moved = { ...boston, ...zoomAt(boston, 0, 0, 0, 20, -90) };
  near(screenOf(moved)(boston.center), [215, 210], "what was in the middle went right and up");
});
test("zooming keeps the spot it's about where it is", () => {
  const spot = [42.36, -71.075], was = screenOf(boston)(spot);
  const closer = { ...boston, ...zoomAt(boston, 2, was[0] - 195, was[1] - 300) };
  assert.equal(closer.zoom, 16);
  near(screenOf(closer)(spot), was, "the spot");
});
