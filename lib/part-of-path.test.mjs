import test from "node:test";
import assert from "node:assert/strict";
import { partOfPath } from "./part-of-path.mjs";

test("a route drawn part of the way, by length and not by how many points it has", () => {
  const path = [[0, 0], [0, 1], [0, 2], [0, 10]];
  assert.deepEqual(partOfPath(path, 0), [[0, 0], [0, 0]]);
  assert.deepEqual(partOfPath(path, .5), [[0, 0], [0, 1], [0, 2], [0, 5]]);
  assert.equal(partOfPath(path, 1), path);
  assert.deepEqual(partOfPath([[1, 1], [1, 1]], .5), [[1, 1], [1, 1]]); // no length at all: nothing to divide by
});
