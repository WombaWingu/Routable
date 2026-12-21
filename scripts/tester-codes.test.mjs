import test from "node:test";
import assert from "node:assert/strict";
import { testerCode } from "./tester-codes.mjs";

test("tester codes are 10 random lowercase letters, never repeated in 20,000, every letter used, no letter favoured", () => {
  const codes = Array.from({ length: 20_000 }, testerCode);
  assert.ok(codes.every(c => /^[a-z]{10}$/.test(c)));
  assert.equal(new Set(codes).size, codes.length);
  const counts = new Map();
  for (const ch of codes.join("")) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  const expected = 200_000 / 26, max = Math.max(...counts.values()), min = Math.min(...counts.values());
  assert.equal(counts.size, 26);
  // byte % 26 without rejection gives w–z 8.6% too few; ±6% is over 5 standard deviations of chance (about 86 letters)
  assert.ok(max < expected * 1.06 && min > expected * 0.94, `letters from ${min} to ${max}, expected ${Math.round(expected)}`);
});
