import assert from "node:assert/strict";
import test from "node:test";
import { assignNumbers, EMPTY_LEDGER, mergedInto } from "./ledger.mjs";

const place = (keys, name, at = [42.3, -71.06]) => ({ keys, name, at });
const first = assignNumbers([place(["overture:a"], "Made-up Bakery"), place(["overture:b", "licence:7"], "Made-up Diner", [42.31, -71.07]), place(["park:Made-up Park"], "Made-up Park", [42.32, -71.08])], EMPTY_LEDGER, "2026-12-24");

test("the first build counts from one, in the order of the places' own keys", () => {
  assert.deepEqual(first.numbers, [1, 2, 3]);
  assert.deepEqual([first.born, first.retired, first.merged, first.ledger.next], [[1, 2, 3], [], [], 4]);
});

test("next month, the same places keep their numbers, whatever order they come in", () => {
  const again = assignNumbers([place(["park:Made-up Park"], "Made-up Park", [42.32, -71.08]), place(["overture:b", "licence:7"], "Made-up Diner", [42.31, -71.07]), place(["overture:a"], "Made-up Bakery")], first.ledger, "2027-01-24");
  assert.deepEqual(again.numbers, [3, 2, 1]);
  assert.deepEqual([again.born, again.retired, again.merged], [[], [], []]);
});

test("an Overture id that changed: the place is found by its licence, or by its name where it was", () => {
  const moved = assignNumbers([place(["overture:a2"], "Made-up Bakery", [42.3003, -71.0601]), place(["overture:b2", "licence:7"], "Made-up Diner", [42.31, -71.07]), place(["park:Made-up Park"], "Made-up Park", [42.32, -71.08])], first.ledger, "2027-01-24");
  assert.deepEqual(moved.numbers, [1, 2, 3]);
  assert.deepEqual(moved.ledger.ids[1].keys, ["overture:a", "overture:a2"], "both ids remembered");
  const far = assignNumbers([place(["overture:a3"], "Made-up Bakery", [42.35, -71.06])], first.ledger, "2027-01-24");
  assert.deepEqual(far.numbers, [4], "the same name across town is another place until a person says it moved");
});

test("two places that were one: the older number stays, the other is merged into it and still says where it went", () => {
  const one = assignNumbers([place(["overture:a", "overture:b", "licence:7"], "Made-up Bakery"), place(["park:Made-up Park"], "Made-up Park", [42.32, -71.08])], first.ledger, "2027-01-24");
  assert.deepEqual(one.numbers, [1, 3]);
  assert.deepEqual(one.merged, [[2, 1]]);
  assert.deepEqual(one.retired, []);
  assert.deepEqual([one.ledger.ids[2].state, one.ledger.ids[2].into], ["merged", 1]);
  assert.deepEqual(mergedInto(one.ledger), { 2: 1 });
});

test("a place that's gone is retired, its number never given to another, and it comes back as itself", () => {
  const gone = assignNumbers([place(["overture:a"], "Made-up Bakery"), place(["overture:new"], "Made-up Bookshop", [42.33, -71.09])], first.ledger, "2027-01-24");
  assert.deepEqual(gone.retired, [2, 3]);
  assert.deepEqual(gone.numbers, [1, 4], "a new place gets a new number, not a free one");
  assert.deepEqual([gone.ledger.ids[2].state, gone.ledger.ids[2].name, gone.ledger.ids[2].retired], ["retired", "Made-up Diner", "2027-01-24"]);
  const back = assignNumbers([place(["overture:a"], "Made-up Bakery"), place(["overture:new"], "Made-up Bookshop", [42.33, -71.09]), place(["overture:b"], "Made-up Diner", [42.31, -71.07])], gone.ledger, "2027-02-24");
  assert.deepEqual([back.numbers, back.back, back.retired, back.ledger.ids[3].state], [[1, 4, 2], [2], [], "retired"], "retired is what went this time");
  assert.equal(back.ledger.next, 5);
});

test("the ledger itself is the same bytes for the same places", () => {
  const twice = assignNumbers([place(["overture:a"], "Made-up Bakery"), place(["overture:b", "licence:7"], "Made-up Diner", [42.31, -71.07]), place(["park:Made-up Park"], "Made-up Park", [42.32, -71.08])], EMPTY_LEDGER, "2026-12-24");
  assert.equal(JSON.stringify(twice.ledger), JSON.stringify(first.ledger));
});
