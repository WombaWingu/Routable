import test from "node:test";
import assert from "node:assert/strict";
import { whatNowLine } from "./what-now.mjs";

const route = {
  walkMin: 12,
  stops: [{ name: "Modern Pastry", group: "sweet", walkMin: 4 }, { name: "Giacomo's", group: "food", walkMin: 3 }, { name: "Long Wharf", group: "outdoors", walkMin: 5 }],
};

test("the what-now line names the first stop and its minutes, worded for who you're with", () => {
  assert.equal(whatNowLine(route, "date"), "Dessert at Modern Pastry, 4 minutes away");
  assert.equal(whatNowLine(route, "friends"), "Modern Pastry and two more, all within 12 minutes");
  assert.equal(whatNowLine(route, "family"), "An easy one: Modern Pastry, 4 minutes away");
  assert.equal(whatNowLine(route, "solo"), "At your own pace: Modern Pastry, 4 minutes away");
  assert.equal(whatNowLine(route, null), "Modern Pastry first, 4 minutes away");
});

test("the what-now line handles one stop, an unknown kind, one minute and no suggestions", () => {
  const one = { walkMin: 1, stops: [{ name: "Paul Revere Mall", group: "landmark", walkMin: 0.6 }] };
  assert.equal(whatNowLine(one, "date"), "Paul Revere Mall, 1 minute away");
  assert.equal(whatNowLine(one, "friends"), "Paul Revere Mall, 1 minute away");
  assert.equal(whatNowLine(null, "date"), null);
  assert.equal(whatNowLine({ stops: [] }, "family"), null);
});
