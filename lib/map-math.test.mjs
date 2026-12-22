import assert from "node:assert/strict";
import test from "node:test";
import { anyInView } from "../app/map-math.js";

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
