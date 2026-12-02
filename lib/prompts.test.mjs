import test from "node:test";
import assert from "node:assert/strict";
import { PROMPTS, promptFor } from "./prompts.mjs";

test("photo prompts: worded for who you're with, steady per stretch, varied down the walk", () => {
  assert.ok(PROMPTS.date.includes(promptFor("date", "market-to-harbor", 1)));
  assert.ok(PROMPTS.none.includes(promptFor(null, "market-to-harbor", 1)), "no choice yet: the general list");
  assert.equal(promptFor("friends", "w", 2), promptFor("friends", "w", 2));
  const walk = [1, 2, 3, 4].map(step => promptFor("family", "market-to-harbor", step));
  assert.ok(new Set(walk).size > 1);
});
