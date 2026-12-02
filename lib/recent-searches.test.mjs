import test from "node:test";
import assert from "node:assert/strict";
import { RECENT_MAX, addRecent, loadRecent, removeRecent, saveRecent } from "./recent-searches.mjs";

test("recent searches: newest first, trimmed, no blanks or repeats, capped", () => {
  let list = [];
  list = addRecent(list, "  cannoli ");
  list = addRecent(list, "");
  list = addRecent(list, "harbor");
  list = addRecent(list, "Cannoli");
  assert.deepEqual(list, ["Cannoli", "harbor"]);
  for (const q of ["a", "b", "c", "d", "e"]) list = addRecent(list, q);
  assert.equal(list.length, RECENT_MAX);
  assert.equal(list[0], "e");
  assert.deepEqual(removeRecent(["x", "y"], "x"), ["y"]);
});

test("recent searches: storage round trip, and junk or no storage gives an empty list", () => {
  const store = new Map();
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  saveRecent(["one", "two"], storage);
  assert.deepEqual(loadRecent(storage), ["one", "two"]);
  store.set("routable.recentSearches.v1", "{oops");
  assert.deepEqual(loadRecent(storage), []);
  assert.deepEqual(loadRecent(undefined), []);
});
