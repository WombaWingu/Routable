import assert from "node:assert/strict";
import test from "node:test";
import { laidOver, sketchRoute, touches } from "./route-sketch.mjs";

const stop = (lat, lng) => ({ point: [lat, lng] });

test("a route fits inside the box, north up, with its stops", () => {
  const path = [[42.36, -71.06], [42.362, -71.058], [42.365, -71.055]];
  const sketch = sketchRoute(path, [stop(42.36, -71.06), stop(42.365, -71.055)], 72, 9);
  assert.match(sketch.d, /^M[\d.]+ [\d.]+L/);
  for (const [x, y] of sketch.stops) {
    assert.ok(x >= 0 && x <= 72 && y >= 0 && y <= 72);
  }
  const [first, last] = sketch.stops;
  assert.ok(last[1] < first[1], "the northern stop is drawn higher");
  assert.ok(last[0] > first[0], "the eastern stop is drawn to the right");
});

test("no path: draws straight lines between the stops; nothing to draw: null", () => {
  assert.ok(sketchRoute([], [stop(42.36, -71.06), stop(42.37, -71.05)]).d.includes("L"));
  assert.equal(sketchRoute([], [stop(42.36, -71.06)]), null);
});

test("a drawing knows how much of its line is there when it touches each stop", () => {
  const at = share => [42.36, -71.06 + share * .01], line = [0, .1, .2, .5, 1].map(at); // straight east, 100 units long in a box of 100
  const seen = (stops, r) => touches(sketchRoute(line, stops.map(share => ({ point: at(share) })), 100, 0), r).map(share => +share.toFixed(2));
  assert.deepEqual(seen([0, .2, 1], 0), [0, .2, 1]);
  assert.deepEqual(seen([0, .2, 1], 5), [0, .15, .95]); // the circle's edge, 5 units before its middle; never before the line sets off
  assert.deepEqual(seen([.2, 1], 0), [.2, 1]); // the first stop was skipped: the line still comes from there
});

test("a line that passes a stop twice touches it on the way that counts", () => {
  const there = [42.36, -71.06], out = [42.36, -71.05], back = [42.36, -71.06];
  assert.deepEqual(touches(sketchRoute([there, out, back], [there, out, back].map(point => ({ point })), 100, 0), 0), [0, .5, 1]);
});

test("a drawing laid over the same line somewhere else: one move, one size", () => {
  const path = [[42.36, -71.06], [42.362, -71.052], [42.365, -71.055]], { line } = sketchRoute(path, [], 44, 3);
  const { x, y, scale } = laidOver(line, line.map(([left, top]) => [120 + left * 7, 60 + top * 7]));
  assert.deepEqual([x, y, scale].map(Math.round), [120, 60, 7]);
});

test("a walk straight north, or with one place in it, has a size too", () => {
  const north = [[42.36, -71.06], [42.37, -71.06]], { line } = sketchRoute(north, [], 44, 3);
  assert.equal(Math.round(laidOver(line, [[200, 300], [200, 110]]).scale), 5);
  assert.ok(Number.isFinite(laidOver([[22, 22], [22, 22]], [[200, 300], [200, 300]]).scale));
});

test("a stop nobody knows the whereabouts of isn't drawn, and the rest is", () => {
  const line = [[42.35, -71.07], [42.36, -71.06]], sketch = sketchRoute(line, [{ point: line[0] }, { name: "Somewhere" }, null, { point: line[1] }]);
  assert.equal(sketch.stops.length, 2); assert.deepEqual(sketch.line, sketchRoute(line, []).line);
  assert.equal(sketchRoute([], [{ name: "Somewhere" }, { point: line[0] }]), null, "one point is no picture");
});
