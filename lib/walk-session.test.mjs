import test from "node:test";
import assert from "node:assert/strict";
import { RULES } from "./analytics-allowlist.mjs";
import { loadWalkSession, saveWalkSession, walkSessionKey } from "./walk-session.mjs";

const memory = () => {
  const store = new Map();
  return { store, getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) };
};
const snap = { walkId: "cannoli", step: 2, arrived: true, skipped: [1], run: { activityId: "a1", startedAt: "2026-12-13T14:00:00Z" }, at: 1000 };

test("walk session: round trip, kept per account", () => {
  const storage = memory();
  saveWalkSession(walkSessionKey("u1"), snap, storage);
  assert.deepEqual(loadWalkSession(walkSessionKey("u1"), storage, 2000), snap);
  assert.equal(loadWalkSession(walkSessionKey("u2"), storage, 2000), null); // another account never sees it
  assert.equal(walkSessionKey(null), "routable.walkSession.v1.guest");
});

test("walk session: clearing, stale, junk and missing storage read as nothing", () => {
  const storage = memory();
  const key = walkSessionKey("u1");
  saveWalkSession(key, snap, storage);
  assert.equal(loadWalkSession(key, storage, snap.at + 13 * 60 * 60 * 1000), null); // over 12 hours old
  saveWalkSession(key, null, storage);
  assert.equal(storage.store.size, 0);
  for (const junk of ["{", "[]", '{"walkId":"x","step":-1,"skipped":[],"at":1}', '{"walkId":"x","step":0,"at":1}'])
    assert.equal(loadWalkSession(key, { getItem: () => junk }, 2), null);
  assert.equal(loadWalkSession(key, undefined), null);
  assert.doesNotThrow(() => saveWalkSession(key, snap, { setItem() { throw new Error("QuotaExceededError"); } }));
});

// H2 (review 2026-12-19): a walk that isn't in the catalogue or your walks (a suggestion, a friend's link) is kept
// whole in the session, so a reload or a reopened tab can bring it back.
import { restoredWalk, sessionWalk } from "./walk-session.mjs";
const suggestion = { id: "preview:1797", title: "Boston Common to Faneuil Hall", area: "Suggested for you", category: "Custom walk",
  symbol: "route", description: "Stops picked from where you are.", straightEstimate: true, path: [[42.355, -71.065], [42.357, -71.06], [42.36, -71.056]],
  legs: [{ steps: [{ instruction: "Head north on Tremont St" }] }], warnings: [],
  stops: [{ id: "google:a", placeId: "a", name: "Boston Common", point: [42.355, -71.065], address: "139 Tremont St", note: "Start", hours: { periods: [] }, primaryType: "park" },
    { id: "google:b", placeId: "b", name: "Faneuil Hall", point: [42.36, -71.056], address: "4 S Market St", note: "", hours: null, primaryType: null }] };

// N2, N3, N10 (re-review 2026-12-19): what a resumed walk records must match what it would have without the reload: its
// route's distance and time, its line, and whether it's a friend's walk. Never its steps, hours or who sent it.
test("walk session: a suggested walk keeps its route's distance, time and line; never Google's steps or hours", () => {
  const kept = sessionWalk({ ...suggestion, meters: 1931, minutes: 24.5 });
  assert.deepEqual(kept, { id: "preview:1797", title: "Boston Common to Faneuil Hall", area: "Suggested for you", category: "Custom walk",
    symbol: "route", description: "Stops picked from where you are.", meters: 1931, minutes: 24.5, durationMin: null, shareId: null,
    straightEstimate: true, path: [[42.355, -71.065], [42.357, -71.06], [42.36, -71.056]],
    stops: [{ id: "google:a", placeId: "a", name: "Boston Common", point: [42.355, -71.065], address: "139 Tremont St", note: "Start" },
      { id: "google:b", placeId: "b", name: "Faneuil Hall", point: [42.36, -71.056], address: "4 S Market St", note: "" }] });
  const walk = restoredWalk(kept);
  assert.deepEqual(walk.path, kept.path); // its own line, not stop to stop
  assert.equal(walk.meters, 1931);
  assert.equal(walk.straightEstimate, true); // timed the same way its card was
});

test("walk session: a friend's walk keeps its share id and length, never who sent it", () => {
  const friends = { id: "share:8a6f", shareId: "8a6f", title: "Harbor afternoon", area: "Downtown", category: "Friend’s walk", symbol: "route",
    description: "Shared by Sam.", sharedBy: "Sam", durationMin: 25, straightEstimate: true, path: [[42.3601, -71.0505], [42.3615, -71.051]],
    stops: [{ id: "google:p1", placeId: "p1", name: "Long Wharf", point: [42.3601, -71.0505], address: "", note: "Sam started here." },
      { id: "google:p2", placeId: "p2", name: "Columbus Park", point: [42.3615, -71.051], address: "", note: "A stop on Sam’s walk." }] };
  const kept = sessionWalk(friends);
  assert.equal(kept.shareId, "8a6f");
  assert.equal(kept.durationMin, 25);
  assert.equal("sharedBy" in kept, false);
});

test("walk session: where the walk was opened from comes back, if it's one walk_started.origin accepts (N10; every listed value, made included: review W-3)", () => {
  const storage = memory();
  const key = walkSessionKey(null);
  for (const origin of RULES.walk_started.origin) {
    saveWalkSession(key, { ...snap, origin }, storage);
    assert.equal(loadWalkSession(key, storage, 2000).origin, origin);
  }
  saveWalkSession(key, { ...snap, origin: "elsewhere" }, storage);
  assert.equal("origin" in loadWalkSession(key, storage, 2000), false);
});

test("walk session: a line too long to keep, or one that isn't a line, comes back drawn stop to stop", () => {
  const long = Array.from({ length: 2001 }, (_, index) => [42.35 + index / 1e5, -71.06]);
  assert.equal(sessionWalk({ ...suggestion, path: long }).path, undefined);
  for (const path of [undefined, [[42.3, "x"]], [[42.355, -71.065]]]) {
    assert.deepEqual(restoredWalk({ ...sessionWalk(suggestion), path }).path, [[42.355, -71.065], [42.36, -71.056]]);
  }
});

test("walk session: a kept walk survives the round trip; one that doesn't match its session is dropped", () => {
  const storage = memory();
  const key = walkSessionKey(null);
  const session = { ...snap, walkId: suggestion.id, step: 1, walk: sessionWalk(suggestion) };
  saveWalkSession(key, session, storage);
  assert.deepEqual(loadWalkSession(key, storage, 2000), session);
  for (const walk of [{ ...session.walk, id: "preview:other" }, { ...session.walk, stops: [] }, { ...session.walk, stops: [{ name: "x", point: ["a", 1] }] }, "junk"]) {
    saveWalkSession(key, { ...session, walk }, storage);
    assert.equal(loadWalkSession(key, storage, 2000), null);
  }
});

// N2 residual (re-check of pass 3): a restored walk was always timed stop to stop, even when it kept a routed line of its
// own and wasn't an estimate before the reload. It's timed as it was; only a line drawn stop to stop is an estimate.
test("walk session: a restored walk is timed the way it was before the reload", () => {
  const routed = { ...suggestion, id: "custom:gone", straightEstimate: undefined }; // yours, removed on another device mid-walk
  assert.equal(restoredWalk(sessionWalk(routed)).straightEstimate, false, "its own routed line, split at its stops");
  assert.equal(restoredWalk(sessionWalk(suggestion)).straightEstimate, true, "a suggestion, as its card timed it");
  assert.equal(restoredWalk({ ...sessionWalk(routed), path: undefined }).straightEstimate, true, "no line kept: stop to stop");
  const { straightEstimate, ...older } = sessionWalk(routed); // kept before this change
  assert.equal(restoredWalk(older).straightEstimate, true);
});

test("a walk nobody has walked, or one in time for an event, still says so after a reload", () => {
  const event = { id: "e", source: "manual", name: "Quartet", startsAt: "2027-01-23T00:30:00.000Z", venueName: "Hall" }, times = { leaveAt: "2027-01-22T22:00:00.000Z", thereAt: "2027-01-23T00:15:00.000Z" };
  const walk = { id: "preview:1", title: "Before Quartet", stops: [{ id: "a", name: "A", point: [42, -71] }, { id: "b", name: "B", point: [42.1, -71] }], path: [[42, -71], [42.1, -71]] };
  const kept = restoredWalk(JSON.parse(JSON.stringify(sessionWalk({ ...walk, fromList: true, event, ...times }))));
  assert.deepEqual([kept.fromList, kept.event, kept.leaveAt, kept.thereAt], [true, event, times.leaveAt, times.thereAt]);
  assert.ok(!("fromList" in sessionWalk(walk)) && !("event" in sessionWalk(walk)));
});

test("walk session: a stop from our own list keeps what our list says of it, so its page reads the same after a reload", () => {
  const hours = { periods: [{ open: { day: 1, hour: 10, minute: 0 }, close: { day: 1, hour: 18, minute: 0 } }] };
  const stop = (id, more) => ({ id: `google:${id}`, placeId: id, name: id, point: [42.3, -71.06], address: "", note: "", ...more });
  const [library, park, googles] = sessionWalk({ id: "preview:w", title: "W", stops: [stop("otw_library", { primaryType: "library", hours }), stop("otw_park", { primaryType: "park", hours: null }), stop("ChIJx", { primaryType: "cafe", hours })] }).stops;
  assert.deepEqual([library.primaryType, library.hours], ["library", hours]);
  assert.equal(park.primaryType, "park"); assert.ok(!("hours" in park));
  assert.ok(!("hours" in googles) && !("primaryType" in googles), "never Google's");
});
