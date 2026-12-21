import test from "node:test";
import assert from "node:assert/strict";
import { applyMotion, forcedMedia, readMotion } from "./motion-choice.mjs";

test("less motion turns the reduced rules on and the moving ones off, and gives them back", () => {
  assert.equal(forcedMedia("(min-width: 900px) and (prefers-reduced-motion: reduce)"), "(min-width: 900px) and (min-width: 0px)");
  const rule = text => ({ media: { mediaText: text } });
  const reduce = rule("(prefers-reduced-motion: reduce)"), moving = rule("(prefers-reduced-motion: no-preference)"), wide = rule("(min-width: 900px)");
  const doc = { documentElement: { dataset: {} }, styleSheets: [{ cssRules: [wide, { cssRules: [reduce] }, moving] }, { get cssRules() { throw new Error("SecurityError"); } }] };
  applyMotion("reduce", doc);
  assert.deepEqual([reduce, moving, wide].map(r => r.media.mediaText), ["(min-width: 0px)", "(max-width: 0px)", "(min-width: 900px)"]);
  assert.equal(doc.documentElement.dataset.motion, "reduce");
  applyMotion("system", doc);
  assert.deepEqual([reduce, moving].map(r => r.media.mediaText), ["(prefers-reduced-motion: reduce)", "(prefers-reduced-motion: no-preference)"]);
  assert.equal(readMotion({ getItem: () => { throw new Error("blocked"); } }), "system");
});
