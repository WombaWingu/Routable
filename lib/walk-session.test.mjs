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
