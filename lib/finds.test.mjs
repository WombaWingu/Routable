import test from "node:test";
import assert from "node:assert/strict";
import { FIND_RADIUS_M, checkFind, findsForLeg, findsForWalk, foundCount } from "./finds.mjs";
import { FINDS } from "./walk-content.mjs";

const a = { placeId: "A", point: [42.36, -71.06] };
const b = { placeId: "B", point: [42.361, -71.059] };
const c = { placeId: "C", point: [42.362, -71.058] };
const finds = [
  { id: "ab1", from: "A", to: "B", name: "Bronze shoes", hint: "Look down", point: [42.3605, -71.0595] },
  { id: "ab2", from: "A", to: "B", name: "Old sign", hint: "Look up", point: [42.3606, -71.0594] },
  { id: "bc1", from: "B", to: "C", name: "Clock", hint: "Corner", point: [42.3615, -71.0585] },
  { id: "draft", from: "B", to: "C", name: null, hint: null, point: null }, // a placeholder slot
];

test("finds per leg: only that stretch, in its direction, and never placeholder slots", () => {
  assert.deepEqual(findsForLeg(finds, a, b).map(find => find.id), ["ab1", "ab2"]);
  assert.deepEqual(findsForLeg(finds, b, c).map(find => find.id), ["bc1"]);
  assert.deepEqual(findsForLeg(finds, b, a), []);
  assert.deepEqual(findsForLeg(finds, { name: "No place id", point: [0, 0] }, b), []);
});

test("finds per walk follow the walk's order; walks without finds get none", () => {
  assert.deepEqual(findsForWalk(finds, { stops: [a, b, c] }).map(find => find.id), ["ab1", "ab2", "bc1"]);
  assert.deepEqual(findsForWalk(finds, { stops: [c, a] }), []);
  assert.deepEqual(findsForWalk(finds, null), []);
});

test("a find counts within 75 m when location is known, and on the honor system without it", () => {
  const find = finds[0];
  const near = checkFind(find, [42.3605, -71.0598]); // ~25 m away
  assert.equal(near.ok, true);
  assert.ok(near.meters < FIND_RADIUS_M);
  const far = checkFind(find, [42.3625, -71.0595]); // ~220 m away
  assert.equal(far.ok, false);
  assert.ok(far.meters > FIND_RADIUS_M);
  assert.deepEqual(checkFind(find, null), { ok: true, meters: null });
});

test("the summary counts only this walk's finds that were found", () => {
  const walkFinds = findsForWalk(finds, { stops: [a, b, c] });
  assert.equal(foundCount(walkFinds, {}), 0);
  assert.equal(foundCount(walkFinds, { ab2: { photo: "x" }, other: { photo: "y" } }), 1);
  assert.equal(foundCount(walkFinds, { ab1: {}, ab2: {}, bc1: {} }), 3);
});

test("founder content: every find slot has a stretch and an area, and ids are unique", () => {
  assert.equal(new Set(FINDS.map(find => find.id)).size, FINDS.length);
  for (const find of FINDS) assert.ok(find.from && find.to && find.area, find.id);
});
