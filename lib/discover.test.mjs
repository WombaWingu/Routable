import test from "node:test";
import assert from "node:assert/strict";
import { discoverPicks, minutesLeft, tasteOf } from "./discover.mjs";

const w = (id, extra = {}) => ({ id, title: id, area: "North End", category: "Food", durationMin: 60, tags: [], ...extra });
const noon = new Date("2026-12-19T17:00:00Z"); // noon in Boston

test("right now: never a closed walk, one you made, or one longer than the day has left", () => {
  const late = new Date("2026-12-19T01:30:00Z"); // 8:30 pm the day before: an hour left
  const list = [w("closed"), w("custom:1"), w("long", { durationMin: 150 }), w("ok")];
  const picks = discoverPicks(list, { availability: new Map([["closed", "closed"]]), now: late });
  assert.deepEqual(picks.map(pick => pick.walk.id), ["ok"]);
  assert.equal(minutesLeft(late), 60);
});

test("after midnight the evening is still the evening: an hour, not the whole of tomorrow", () => {
  assert.equal(minutesLeft(new Date("2026-12-19T06:00:00Z")), 60); // 1 am
  assert.equal(minutesLeft(new Date("2026-12-19T09:59:00Z")), 60); // 4:59 am
  assert.equal(minutesLeft(new Date("2026-12-19T10:00:00Z")), 16 * 60); // 5 am: a new day
  assert.equal(minutesLeft(new Date("2026-07-19T05:00:00Z")), 60); // 1 am in summer time
});

test("on a holiday nothing is said to be open when you'd get there: the hours are an ordinary week's", () => {
  const reason = now => discoverPicks([w("a")], { availability: new Map([["a", "good"]]), now })[0].reason;
  assert.match(reason(noon), /open when you’d get there/i);
  assert.doesNotMatch(reason(new Date("2026-12-25T17:00:00Z")), /open/i);
});

test("right now: company and taste lift a walk, and the reason says why; the three are distinct", () => {
  const list = [w("plain"), w("date-walk", { tags: ["Date"], category: "Art", area: "Back Bay" }), w("short", { durationMin: 45 }),
    w("far", { area: "Jamaica Plain", category: "Parks" })];
  const picks = discoverPicks(list, { company: "date", availability: new Map([["date-walk", "good"]]), now: noon });
  assert.equal(picks[0].walk.id, "date-walk");
  assert.match(picks[0].reason, /^Good with a date, open when/);
  assert.equal(new Set(picks.map(pick => pick.walk.id)).size, picks.length);
  assert.deepEqual(picks.map(pick => pick.label), ["Good for right now", "A shorter walk", "Something different"]);
});

test("taste needs two signals before it speaks", () => {
  const byId = new Map([["a", w("a", { category: "Books" })], ["b", w("b", { category: "Books" })]]);
  assert.equal(tasteOf({ completions: [{ walkId: "a" }] }, byId).size, 0);
  assert.equal(tasteOf({ favorites: ["b"] }, byId).get("Books"), 2);
});

test("taste: names what it's based on, forgets what you told it to, and hidden walks never come back", async () => {
  const { tasteDetail } = await import("./discover.mjs");
  const byId = new Map([["a", w("a", { category: "Books", title: "Harvard bookshops" })], ["b", w("b", { category: "Books" })]]);
  const detail = tasteDetail({ favorites: ["a"], completions: [{ walkId: "b" }] }, byId);
  assert.deepEqual(detail.get("Books"), { n: 3, hearts: 1, walks: 1, example: "Harvard bookshops" });
  assert.equal(tasteDetail({ favorites: ["a"], taste: { off: ["Books"] } }, byId).size, 0);
  const picks = discoverPicks([w("x", { category: "Books" }), w("y")], { taste: new Map([["Books", 3]]), examples: new Map([["Books", "Harvard bookshops"]]),
    hidden: new Set(["y"]), now: noon });
  assert.deepEqual(picks.map(pick => pick.walk.id), ["x"]);
  assert.match(picks[0].reason, /because you liked Harvard bookshops/i);
});

test("what you say you like lifts a walk and is the reason given, ahead of what your hearts suggest", () => {
  const picks = discoverPicks([w("plain"), w("old", { category: "Books" })], { liked: new Map([["old", "history"]]), taste: new Map([["Books", 3]]), now: noon });
  assert.equal(picks[0].walk.id, "old");
  assert.match(picks[0].reason, /^Mostly history, which you like/);
  assert.doesNotMatch(picks[0].reason, /books/i);
});
