import assert from "node:assert/strict";
import test from "node:test";
import { shortestDelta } from "./heading.mjs";
import { distanceM } from "./suggest.mjs";
import {
  FOLLOW_ZOOMS, cameraHeading, destination, easeCamera, followZoom, lookAheadCenter, markerAngle, metersPerPixel,
  nextQuality, settled, walkerCourse,
} from "./nav-camera.mjs";

const BOSTON = [42.3601, -71.0589];
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test("359° to 1° is a 2° turn, not 358°", () => {
  assert.equal(shortestDelta(359, 1), 2);
  assert.equal(shortestDelta(1, 359), -2);
  const eased = easeCamera({ center: BOSTON, heading: 359, zoom: 18 }, { center: BOSTON, heading: 1, zoom: 18 }, 10_000);
  assert.ok(near(eased.heading, 1, 1e-3), "goes the short way and arrives");
  const half = easeCamera({ center: BOSTON, heading: 359, zoom: 18 }, { center: BOSTON, heading: 1, zoom: 18 }, 1, { tau: 1 / Math.LN2 });
  assert.ok(near(half.heading, 0, 1e-6), "halfway is 0°, never 180°");
});

test("quality has hysteresis: rough above 35 m, good again only under 25 m", () => {
  assert.equal(nextQuality("good", 30), "good");
  assert.equal(nextQuality("good", 40), "rough");
  assert.equal(nextQuality("rough", 30), "rough", "no flicker back at 30 m");
  assert.equal(nextQuality("rough", 20), "good");
  assert.equal(nextQuality("good", null), "rough", "unknown accuracy is never trusted");
});

const walk = (heading, metersApart, { accuracy = 8, start = 0, step = 3000 } = {}) => [0, 1, 2].map(i => ({
  point: destination(BOSTON, heading, i * metersApart), accuracy, at: start + i * step,
}));

test("course: the browser's own course when moving, else three agreeing fixes", () => {
  const now = 10_000;
  assert.equal(walkerCourse([{ point: BOSTON, accuracy: 5, at: now, course: 370, speed: 1.3 }], now), 10, "normalized");
  assert.equal(walkerCourse([{ point: BOSTON, accuracy: 5, at: now, course: 90, speed: 0.2 }], now), null, "standing still: no course");
  const east = walkerCourse(walk(90, 12, { start: now - 6000 }), now);
  assert.ok(Math.abs(shortestDelta(east, 90)) < 1, `walking east reads east (${east})`);
  for (const heading of [0, 180, 270]) {
    const got = walkerCourse(walk(heading, 12, { start: now - 6000 }), now);
    assert.ok(Math.abs(shortestDelta(got, heading)) < 1, `cardinal ${heading}`);
  }
});

test("course: stationary jitter, vague fixes, stale fixes and zig-zags give no direction", () => {
  const now = 10_000;
  assert.equal(walkerCourse(walk(90, 2, { start: now - 6000 }), now), null, "2 m apart is noise");
  assert.equal(walkerCourse(walk(90, 12, { start: now - 6000, accuracy: 50 }), now), null, "vague fixes");
  assert.equal(walkerCourse(walk(90, 12, { start: 0 }), 60_000), null, "stale");
  const zig = [BOSTON, destination(BOSTON, 0, 15), destination(destination(BOSTON, 0, 15), 180, 12)]
    .map((point, i) => ({ point, accuracy: 5, at: now - 6000 + i * 3000 }));
  assert.equal(walkerCourse(zig, now), null, "a jump back is not a direction");
  assert.equal(walkerCourse([], now), null);
});

test("north up is 0; heading up uses the course, holds the last one, and never invents 0 over a held value", () => {
  assert.equal(cameraHeading("north", 120, 80), 0);
  assert.equal(cameraHeading("heading", 120, 80), 120);
  assert.equal(cameraHeading("heading", null, 80), 80);
  assert.equal(cameraHeading("heading", null, null), 0);
});

test("zoom: closer near a turn, wider on a long straight, no hunting at a band edge", () => {
  const [far, mid, close] = FOLLOW_ZOOMS;
  assert.ok(close <= 17, "never past the app's street-level cap");
  assert.equal(followZoom(40, mid), close);
  assert.equal(followZoom(500, mid), far);
  assert.equal(followZoom(150, mid), mid);
  assert.equal(followZoom(85, close), close, "just past the 80 m edge: stays close");
  assert.equal(followZoom(120, close), mid, "clearly past: steps out");
  assert.equal(followZoom(null, far), far);
});

test("look-ahead: the walker lands 64% down the clear map, the camera center ahead along the heading", () => {
  assert.ok(near(metersPerPixel(42.36, 18), 0.4414, 1e-3), "about 0.44 m/px at Boston, zoom 18");
  const view = { height: 600, top: 0, bottom: 0 }; // 0.64 × 600 = 384 px, 84 px below the middle
  const center = lookAheadCenter(BOSTON, 0, 18, view);
  const meters = distanceM(BOSTON[0], BOSTON[1], center[0], center[1]);
  assert.ok(Math.abs(meters - 84 * metersPerPixel(BOSTON[0], 18)) < 0.2, `about 37 m ahead (${meters.toFixed(1)})`);
  assert.ok(center[0] > BOSTON[0] && near(center[1], BOSTON[1], 1e-9), "north up: straight north");
  const east = lookAheadCenter(BOSTON, 90, 18, view);
  assert.ok(east[1] > BOSTON[1], "heading east: ahead is east");
  const covered = lookAheadCenter(BOSTON, 0, 18, { height: 800, top: 150, bottom: 250 });
  // clear 400 px from y=150: walker at 150 + 256 = 406, 6 px below the middle
  const offset = distanceM(BOSTON[0], BOSTON[1], covered[0], covered[1]) / metersPerPixel(BOSTON[0], 18);
  assert.ok(Math.abs(offset - 6) < 0.1, `uneven banner and sheet are measured from the full map (${offset.toFixed(2)} px)`);
  // desktop: a 450 px panel on the left; clear width 550 of 1000, so the walker is 225 px right of the middle
  const desk = lookAheadCenter(BOSTON, 0, 18, { width: 1000, height: 600, left: 450 });
  const across = (BOSTON[1] - desk[1]) * 111320 * Math.cos(BOSTON[0] * Math.PI / 180) / metersPerPixel(BOSTON[0], 18);
  assert.ok(Math.abs(across - 225) < 0.5, `north up: the middle moves west so the walker lands right of it (${across.toFixed(1)} px)`);
  assert.ok(desk[0] > BOSTON[0], "and still ahead");
});

test("easing is per millisecond, settles, and jumps under reduced motion", () => {
  const from = { center: BOSTON, heading: 0, zoom: 17.5 };
  const to = { center: destination(BOSTON, 90, 40), heading: 90, zoom: 18.5 };
  const two = easeCamera(easeCamera(from, to, 8), to, 8), one = easeCamera(from, to, 16);
  assert.ok(near(two.heading, one.heading, 1e-9) && near(two.zoom, one.zoom, 1e-9), "two 8 ms frames = one 16 ms frame");
  assert.deepEqual(easeCamera(from, to, 16, { reduce: true }), to);
  let shown = from;
  for (let i = 0; i < 200; i++) shown = easeCamera(shown, to, 16);
  assert.ok(settled(shown, to));
  assert.ok(!settled(from, to));
});

test("the walker glyph turns relative to the camera, and is a dot without a course", () => {
  assert.equal(markerAngle(90, 90), 0, "heading up: the arrow points up the screen");
  assert.equal(markerAngle(90, 0), 90, "north up: walking east points right");
  assert.equal(markerAngle(1, 359), 2);
  assert.equal(markerAngle(null, 40), null);
});
