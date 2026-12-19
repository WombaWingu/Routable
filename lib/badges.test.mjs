import test from "node:test";
import assert from "node:assert/strict";
import { earnedBadges } from "./badges.mjs";

const walk = (walkId, completedAt, extra = {}) => ({ walkId, title: walkId, completedAt, area: "Back Bay", category: "City", ...extra });

test("no history, no badges: nothing locked or counted", () => {
  assert.deepEqual(earnedBadges([], {}), []);
});

test("badges come from what happened, each once, dated by the walk that earned it", () => {
  const ids = list => list.map(badge => badge.id);
  const history = [
    walk("custom:1", "2026-12-10T12:30:00Z", { area: "Kendall", category: "Food" }),   // 7:30 am Boston, winter
    walk("lobby:L1", "2026-06-11T01:30:00Z", { category: "Waterfront" }),                // 9:30 pm Boston, June 10
    walk("custom:1", "2026-12-12T17:00:00Z"),                                            // same walk again, Boston side
  ];
  const list = earnedBadges(history, {});
  assert.deepEqual(ids(list), ["first", "friends", "early", "night", "winter", "water", "food", "river", "again", "maker"]);
  assert.equal(list.find(badge => badge.id === "first").earnedAt, "2026-06-11T01:30:00Z"); // oldest walk, not the list order
  assert.equal(list.find(badge => badge.id === "again").title, "custom:1");
  assert.equal(earnedBadges(history, { f1: { foundAt: "2026-12-12T17:05:00Z" } }).at(-1).id, "find");
});

test("ten walks is earned on the tenth, never shown before", () => {
  const nine = Array.from({ length: 9 }, (_, i) => walk(`w${i}`, `2026-07-0${i + 1}T16:00:00Z`));
  assert.ok(!earnedBadges(nine).some(badge => badge.id === "ten"));
  assert.ok(earnedBadges([...nine, walk("w9", "2026-07-10T16:00:00Z")]).some(badge => badge.id === "ten"));
});
