// The queue itself is tested against the real database rules: supabase/tests/journey-photos.test.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { fileOf, keptLine, photosToKeep } from "./kept-photos.mjs";
import { photoFiles } from "./sign-out.mjs";

test("the line never says a photo is in the account before it is", () => {
  const say = state => keptLine({ answer: true, ...state });
  assert.match(say({ kept: 3, waiting: 1 }).text, /^Saving/);
  assert.match(say({ kept: 3, waiting: 1, offline: true }).text, /back online/);
  assert.equal(say({ waiting: 1, failed: true }).again, true);
  assert.equal(say({ waiting: 1, failed: true, offline: true }).again, undefined, "nothing to try with no signal");
  assert.equal(say({ kept: 3 }).done, true);
  assert.equal(say({}).done, undefined, "none yet");
  assert.match(keptLine({ answer: false, kept: 2 }).text, /stay in this browser/);
});

test("a photo belongs to the time it was taken on, and one with no finished walk isn't sent", () => {
  const at = "2026-12-20T15:01:00.000Z", album = { w: { title: "Esplanade", shots: [{ photo: "x", at, point: [42, -71], run: "r1" }, { photo: "y", at: "2026-12-21T15:01:00.000Z", run: "still-on" }] } };
  const [only, ...rest] = photosToKeep({ album, completions: [{ id: "r1", walkId: "w", completedAt: "2026-12-20T15:30:00.000Z" }] });
  assert.equal(rest.length, 0);
  assert.equal(only.key, `memory:r1-${Date.parse(at)}-0`);
  assert.equal(only.value.point, undefined);
  assert.equal(fileOf(only.key), `r1/${Date.parse(at)}-0.jpg`);
});

test("a photo that's a file already is saved as it is", () => {
  const file = new File(["x"], "ontheway-1.jpg", { type: "image/jpeg" });
  assert.equal(photoFiles([file])[0], file);
});
