import test from "node:test";
import assert from "node:assert/strict";
import { conversation, suggestion, unreadIn, withRow } from "./talk.mjs";
import { refreshedPage, storyLine } from "./social.mjs";

const row = (id, at, extra = {}) => ({ id, author: "a", created_at: `2026-12-20T12:0${at}:00Z`, ...extra });

test("a message on its way shows once: with the others when it arrives, last until then", () => {
  const rows = [row("1", 1)], mine = { ...row("2", 2), state: "sending" };
  assert.deepEqual(conversation(rows, [mine]).map(item => item.id), ["1", "2"]);
  assert.deepEqual(conversation(withRow(rows, row("2", 2)), [mine]).map(item => [item.id, item.state]), [["1", undefined], ["2", undefined]]);
  assert.deepEqual(withRow([row("1", 1), row("3", 3)], row("2", 2)).map(item => item.id), ["1", "2", "3"]);
});

test("unread counts other people's words since you last looked", () => {
  const rows = [row("1", 1), row("2", 2), row("3", 3, { author: "me" }), row("4", 4, { removed: true })];
  assert.equal(unreadIn(rows, "me", null), 2);
  assert.equal(unreadIn(rows, "me", "2026-12-20T12:01:00+00:00"), 1);
});

test("only a named Google place can be suggested", () => {
  assert.deepEqual(suggestion({ placeId: "p", name: "Fan Pier", lat: 42.3530001, lng: -71.045 }), { name: "Fan Pier", placeId: "p", point: [42.353, -71.045] });
  assert.equal(suggestion({ name: "A pin", point: [42, -71] }), null);
  assert.equal(suggestion({ placeId: "p", name: "Nowhere" }), null);
});

test("a walk's story in one line, and a long one stays one line", () => {
  const stops = ["A", "B", "C", "D", "E", "F"].map(name => ({ name }));
  assert.equal(storyLine(stops.slice(0, 1)), "A");
  assert.equal(storyLine(stops.slice(0, 2)), "From A to B.");
  assert.equal(storyLine(stops.slice(0, 4)), "From A to D, by way of B and C.");
  assert.equal(storyLine(stops), "From A to F, by way of B, C, and 2 more.");
});

test("refreshing the Feed keeps what you'd scrolled to, and drops what's gone from the top", () => {
  const item = (id, at) => ({ id, created_at: `2026-12-${at}` });
  const old = [item("c", "13"), item("gone", "12"), item("b", "11"), item("a", "10")];
  assert.deepEqual(refreshedPage(old, [item("d", "14"), item("c", "13"), item("b", "11")], 3).map(share => share.id), ["d", "c", "b", "a"]);
  assert.deepEqual(refreshedPage(old, [item("c", "13")], 3).map(share => share.id), ["c"]);
});
