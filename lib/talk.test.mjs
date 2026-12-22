import test from "node:test";
import assert from "node:assert/strict";
import { conversation, suggestion, unreadIn, withRow } from "./talk.mjs";
import { pageOf, sameAgain, storyLine } from "./social.mjs";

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

// a Feed of these walks, three to a page; `bad` ones have no stop that can be drawn
const feedOf = (ids, bad = []) => {
  const rows = ids.map((id, i) => ({ id, created_at: `2026-12-${30 - i}`, stops: bad.includes(id) ? [{ name: " ", placeId: "x", point: [0, 0] }] : [{ name: id, placeId: id, point: [42, -71] }] }));
  let asked = 0;
  return { page: async after => { asked++; const from = after ? rows.findIndex(row => row.id === after.id) + 1 : 0; return pageOf(rows.slice(from, from + 3), 3); }, get asked() { return asked; } };
};
test("refreshing the Feed asks again as far as you'd scrolled, so what's gone is gone from any page", async () => {
  const feed = feedOf(["new", "a", "b", "c", "d", "e", "f", "g"]);
  const five = await sameAgain(feed.page, 5);
  assert.deepEqual([five.items.map(share => share.id), five.next.id, feed.asked], [["new", "a", "b", "c", "d", "e"], "e", 2]);
  const all = await sameAgain(feedOf(["a", "b"]).page, 40);
  assert.deepEqual([all.items.length, all.next], [2, null]);
  assert.deepEqual(await sameAgain(feedOf([]).page, 40), { items: [], next: null });
});
test("a walk that can't be drawn is left out and the Feed goes on past it, even when a whole page is like that", async () => {
  const feed = feedOf(["a", "b", "x", "y", "z", "w", "c"], ["x", "y", "z", "w"]);
  const first = await feed.page(null), second = await feed.page(first.next), third = await feed.page(second.next);
  assert.deepEqual([first, second, third].map(page => [page.items.map(share => share.id), page.next?.id ?? null]), [[["a", "b"], "x"], [[], "w"], [["c"], null]]);
});
