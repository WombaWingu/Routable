import test from "node:test";
import assert from "node:assert/strict";
import { addList, listsWith, removeList, toggleInList } from "./lists.mjs";

test("lists: same name is the same list, blank names add nothing, toggling adds then removes", () => {
  let { lists, id } = addList([], "  Water front ", new Date("2026-12-18T12:00:00Z"), "list:1");
  assert.equal(lists[0].name, "Water front");
  assert.equal(addList(lists, "water FRONT").id, "list:1");
  assert.equal(addList(lists, "   ").id, null);
  lists = toggleInList(lists, id, "cannoli");
  assert.deepEqual(listsWith(lists, "cannoli").map(list => list.id), ["list:1"]);
  lists = toggleInList(lists, id, "cannoli");
  assert.deepEqual(listsWith(lists, "cannoli"), []);
  assert.deepEqual(removeList(lists, id), []);
});
