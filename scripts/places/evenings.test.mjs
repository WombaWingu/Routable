import assert from "node:assert/strict";
import test from "node:test";
import { lateHour } from "./evenings.mjs";

test("a licence's closing time, as hours of its evening: after midnight still counts as that night", () => {
  assert.deepEqual(["11:00 PM", "12:00 AM", "1:30 AM", "2:00 AM", "10:00 PM", "8:00 AM", "24 HOURS", "", null].map(lateHour), [23, 24, 25.5, 26, 22, 8, 48, null, null]);
});
