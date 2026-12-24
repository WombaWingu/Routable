import assert from "node:assert/strict";
import test from "node:test";
import { cleanMyEvents, eventEnd, eventsOnDay, lateNight, makeMyEvent } from "./my-events.mjs";

const now = new Date("2026-12-06T15:00:00Z"); // Sun 6 Dec, 10:00 Boston
const place = { name: "Laugh Boston", point: [42.3505, -71.0446], placeId: "laugh" };
const event = (over = {}) => ({ id: "e1", source: "mine", name: "Comedy night", kind: "comedy", startsAt: "2026-12-13T01:00:00.000Z",
  endsAt: null, allDay: false, venueName: "Laugh Boston", point: [42.3505, -71.0446], placeId: "laugh", url: null, priceNote: null, ...over });

test("an event ends at its end time, else two hours after a show starts, else when you set off on festival days", () => {
  assert.equal(eventEnd(event(), now).toISOString(), "2026-12-13T03:00:00.000Z"); // 8 pm show → 10 pm
  const late = event({ startsAt: "2026-12-13T04:00:00.000Z", endsAt: "2026-12-13T06:00:00.000Z" }); // 11 pm to 1 am
  assert.equal(eventEnd(late, now).toISOString(), "2026-12-13T06:00:00.000Z");
  const when = new Date("2026-12-12T17:00:00Z");
  assert.equal(eventEnd(event({ kind: "festival", allDay: true, startsAt: "2026-12-12T05:00:00.000Z" }), when), when);
});

test("late night is 11 pm to 5 am in Boston", () => {
  assert.equal(lateNight(new Date("2026-12-13T04:30:00Z")), true);  // 11:30 pm
  assert.equal(lateNight(new Date("2026-12-13T06:00:00Z")), true);  // 1:00 am
  assert.equal(lateNight(new Date("2026-12-13T03:59:00Z")), false); // 10:59 pm
});

test("a day's events: all-day first, then soonest, nothing from the next day", () => {
  const festival = event({ id: "f", kind: "festival", allDay: true, startsAt: "2026-12-12T05:00:00.000Z" });
  const show = event({ id: "s", startsAt: "2026-12-12T23:00:00.000Z" });  // Sat 6 pm
  const early = event({ id: "e", startsAt: "2026-12-12T18:00:00.000Z" }); // Sat 1 pm
  const sunday = event({ id: "n", startsAt: "2026-12-13T15:00:00.000Z" });
  assert.deepEqual(eventsOnDay([show, sunday, early, festival], "2026-12-12").map(e => e.id), ["f", "e", "s"]);
});

test("your own event needs a name, a place and a time", () => {
  assert.throws(() => makeMyEvent({ name: " ", place, dayKey: "2026-12-12", startMin: 1200 }, now), /Give your event a name\./);
  assert.throws(() => makeMyEvent({ name: "Show", place: null, dayKey: "2026-12-12", startMin: 1200 }, now), /Pick where it is\./);
  assert.throws(() => makeMyEvent({ name: "Show", place, dayKey: null, startMin: 1200 }, now), /Pick a day and a time\./);
  const made = makeMyEvent({ name: " Comedy night ", place, dayKey: "2026-12-12", startMin: 1200 }, now);
  assert.equal(made.source, "mine");
  assert.equal(typeof made.id, "string");
  assert.equal(made.name, "Comedy night");
  assert.equal(made.startsAt, "2026-12-13T01:00:00.000Z");
  assert.equal(made.endsAt, null);
  assert.deepEqual(made.point, place.point);
  // ends after midnight: 11 pm to 1 am lands on the next day
  const late = makeMyEvent({ name: "Late show", place, dayKey: "2026-12-12", startMin: 1380, endMin: 60 }, now);
  assert.equal(late.endsAt, "2026-12-13T06:00:00.000Z");
});

test("saved events: old profiles and broken entries load cleanly, past days drop out", () => {
  assert.deepEqual(cleanMyEvents(undefined, now), []);
  const keep = event();
  const yesterday = event({ id: "old", startsAt: "2026-12-05T23:00:00.000Z" });
  assert.deepEqual(cleanMyEvents([keep, { name: 5 }, null, yesterday], now), [keep]);
  assert.deepEqual(cleanMyEvents([event({ id: "bad-end", endsAt: "junk" })], now), []); // would crash the card
  const today = event({ id: "today", startsAt: "2026-12-06T23:00:00.000Z" });
  assert.deepEqual(cleanMyEvents([today], now), [today]);
});

test("the profile keeps your events, and an old profile without them loads with none", async () => {
  const { emptyProfile, loadProfile } = await import("./profile-store.mjs");
  assert.deepEqual(emptyProfile().myEvents, []);
  const future = event({ id: "later", startsAt: "2030-06-01T23:00:00.000Z" });
  const saved = { name: "You", myEvents: [future, { name: 5 }] };
  globalThis.localStorage = { getItem: () => JSON.stringify(saved) };
  try {
    assert.deepEqual(loadProfile().myEvents, [future]);
    globalThis.localStorage = { getItem: () => JSON.stringify({ name: "You" }) };
    assert.deepEqual(loadProfile().myEvents, []);
  } finally { delete globalThis.localStorage; }
});

test("what the card and the stops after it say: the time in Boston, and after the show, game or festival", async () => {
  const { afterWord, eventTimeLabel } = await import("./my-events.mjs");
  assert.equal(eventTimeLabel(event()), "8:00 pm");
  assert.equal(eventTimeLabel(event({ endsAt: "2026-12-13T06:00:00.000Z" })), "8:00 pm to 1:00 am");
  assert.equal(eventTimeLabel(event({ allDay: true })), "All day");
  assert.equal(afterWord(event()), "After the show");
  assert.equal(afterWord(event({ kind: "sports" })), "After the game");
  assert.equal(afterWord(event({ kind: "festival" })), "After the festival");
});

test("a walk suggested after an event is judged at the event's end; any other walk at the time you picked", async () => {
  const { walkWhen } = await import("./my-events.mjs");
  const picked = new Date("2026-12-12T17:00:00Z");
  assert.equal(walkWhen({ id: "w" }, picked), picked);
  assert.equal(walkWhen(null, picked), picked);
  assert.equal(walkWhen({ id: "p", afterEventAt: "2026-12-13T06:00:00.000Z" }, picked).toISOString(), "2026-12-13T06:00:00.000Z");
  assert.equal(walkWhen({ id: "p", afterEventAt: "2026-11-29T03:00:00.000Z" }, picked), picked, "kept since a show two weeks ago: that evening is over");
});

// Events copy (review 2026-12-19): "Kept on this phone only." was false for accounts, whose profile (myEvents with it)
// is copied to profile_state. Where the sheet says your event is kept follows what sync does.
import { eventKeptLine } from "./my-events.mjs";
import { remoteShape } from "./profile-sync.mjs";
test("the events sheet says truly where your event is kept: an account's goes with it, a guest's stays in this browser", () => {
  assert.ok(remoteShape({ name: "Pat", myEvents: [{ id: "e1" }] }).myEvents.length === 1); // what an account syncs
  assert.equal(eventKeptLine(true), "Kept in your account, so it’s on every phone you sign in on.");
  assert.equal(eventKeptLine(false), "Kept in this browser only."); // guests never sync (no account id)
});
