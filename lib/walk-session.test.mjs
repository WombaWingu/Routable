import test from "node:test";
import assert from "node:assert/strict";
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

test("walk session: a suggested walk is kept as its title and stops, never Google's route or hours", () => {
  const kept = sessionWalk(suggestion);
  assert.deepEqual(kept, { id: "preview:1797", title: "Boston Common to Faneuil Hall", area: "Suggested for you", category: "Custom walk",
    symbol: "route", description: "Stops picked from where you are.",
    stops: [{ id: "google:a", placeId: "a", name: "Boston Common", point: [42.355, -71.065], address: "139 Tremont St", note: "Start" },
      { id: "google:b", placeId: "b", name: "Faneuil Hall", point: [42.36, -71.056], address: "4 S Market St", note: "" }] });
  const walk = restoredWalk(kept); // drawn stop to stop, timed the same way its card was
  assert.deepEqual(walk.path, [[42.355, -71.065], [42.36, -71.056]]);
  assert.equal(walk.straightEstimate, true);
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
