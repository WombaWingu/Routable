import test from "node:test";
import assert from "node:assert/strict";
import { cameoFor, HUNT_COLORS, PROMPTS, dareFor, hereLabel, isQuiet, promptFor } from "./prompts.mjs";

test("photo prompts: worded for who you're with, steady per stretch, varied down the walk", () => {
  assert.ok(PROMPTS.date.includes(promptFor("date", "market-to-harbor", 1)));
  assert.ok(PROMPTS.none.includes(promptFor(null, "market-to-harbor", 1)), "no choice yet: the general list");
  assert.equal(promptFor("friends", "w", 2), promptFor("friends", "w", 2));
});

test("photo prompts: no repeats on a walk until the list runs out", () => {
  for (const walk of ["freedom-trail-lite", "market-to-harbor", "north-end-cannoli"]) {
    for (const company of ["date", "friends", "family", null]) {
      const list = PROMPTS[company] ?? PROMPTS.none;
      const seen = list.map((_, step) => promptFor(company, walk, step));
      assert.equal(new Set(seen).size, list.length, `${walk}/${company}: ${seen.join(" | ")}`);
    }
  }
});

test("photo prompts: quiet places get a quiet dare; color hunts ask for the color", () => {
  const granary = { name: "Granary Burying Ground" };
  assert.ok(isQuiet(granary) && !isQuiet({ name: "Mike’s Pastry" }));
  const prompt = promptFor("friends", "w", 2, { to: granary });
  assert.ok(!PROMPTS.friends.includes(prompt), prompt);
  assert.match(promptFor("friends", "w", 1, { hunt: "red" }), /red/i);
  assert.equal(dareFor("date"), "You two");
  assert.equal(dareFor(null), null);
});

test("arriving: I on a solo walk, we with company, plain Here when nobody said", () => {
  assert.deepEqual(["solo", "date", "friends", "family", null].map(hereLabel), ["I’m here", "We’re here", "We’re here", "We’re here", "I’m here"]);
});

test("color cameo: one stretch per walk, never the way to stop 1, same every time", () => {
  assert.equal(cameoFor("w", 1), null);
  for (const id of ["a", "b", "c", "harbor"]) {
    const cameo = cameoFor(id, 4);
    assert.ok(cameo.step >= 1 && cameo.step <= 3, id);
    assert.ok(HUNT_COLORS.includes(cameo.color));
    assert.deepEqual(cameoFor(id, 4), cameo);
  }
});
