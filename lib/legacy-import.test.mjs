// lib/legacy-import.mjs: the legacy profile into items on the device (sync spec §6.2): the account's profile_state row
// once, the local routable-profile whenever it exists, as creates that never merge; the local key goes once synced.
import test from "node:test";
import assert from "node:assert/strict";
import { createItemStore } from "./item-store.mjs";
import { confirmImport, importLegacy, importLocal, LEGACY_KEY } from "./legacy-import.mjs";

function memoryStorage() {
  const m = new Map();
  return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}
// like supabase-js: maybeSingle returns a builder that runs when awaited and has only then (P5-1)
function profileState(data, error = null) {
  const c = { reads: 0 };
  const run = async (table, col, uid) => { c.reads++; c.asked = [table, col, uid]; return { data: data && { data }, error }; };
  c.from = table => ({ select: () => ({ eq: (col, uid) => ({ maybeSingle: () => ({ then: (res, rej) => run(table, col, uid).then(res, rej) }) }) }) });
  return c;
}
const uuid = i => `5d1c0000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const completion = (i, extra = {}) => ({ id: uuid(i), walkId: "esplanade", title: `Walk ${i}`, completedAt: `2026-12-${10 + i}T15:00:00.000Z`, ...extra });

test("an account's first open: the server row and this browser's copy, unioned, become legacy creates; the row is read once", async () => {
  const storage = memoryStorage();
  storage.setItem(LEGACY_KEY, JSON.stringify({ owner: "u1", completions: [completion(2)], favorites: ["a"], avatarPath: "preset:fox" }));
  const store = createItemStore({ owner: "u1", storage });
  const client = profileState({ completions: [completion(1)], favorites: ["b"], removed: ["notfor:x"] });
  assert.equal(await importLegacy({ store, client, uid: "u1" }), 6);
  assert.deepEqual(client.asked, ["profile_state", "user_id", "u1"]);
  assert.deepEqual(store.pending().map(([k, r]) => [k, r.src]).sort(),
    [["fav:a", "legacy"], ["fav:b", "legacy"], ["notfor:x", "legacy"], ["setting:avatarPath", "legacy"], [`walk:${uuid(1)}`, "legacy"], [`walk:${uuid(2)}`, "legacy"]]);
  assert.equal(store.get("notfor:x").d, true);
  assert.equal(confirmImport({ store }), false, "not until the sync confirms every imported item");
  for (const [key, r] of store.pending()) store.settle(key, r, 1);
  assert.equal(confirmImport({ store }), true);
  assert.equal(storage.getItem(LEGACY_KEY), null, "the account's old history doesn't stay on a shared device (F15)");
  assert.equal(store.meta().legacyImported, true);
  await importLegacy({ store, client, uid: "u1" });
  assert.equal(client.reads, 1);
});

test("the local copy comes back (an old tab wrote it): imported again, as creates only; nothing here is overwritten or brought back", async () => {
  const storage = memoryStorage();
  const store = createItemStore({ owner: "u1", storage });
  store.setMeta({ legacyImported: true });
  store.reconcile("fav:a", { value: null, deleted: true, version: 4 });          // un-hearted since the import
  store.reconcile(`walk:${uuid(1)}`, { value: { ...completion(1), status: "completed", note: "edited" }, deleted: false, version: 5 });
  storage.setItem(LEGACY_KEY, JSON.stringify({ owner: "u1", completions: [completion(1), completion(3)], favorites: ["a"] }));
  assert.equal(await importLegacy({ store, client: profileState(null), uid: "u1" }), 1);
  assert.deepEqual(store.pending().map(([k]) => k), [`walk:${uuid(3)}`]);
  assert.equal(store.get("fav:a").d, true);
  assert.equal(store.get(`walk:${uuid(1)}`).v.note, "edited");
});

test("this browser's copy is the older one: a heart given again on another phone comes in, one taken back there goes", async () => {
  const storage = memoryStorage(), store = createItemStore({ owner: "u1", storage });
  storage.setItem(LEGACY_KEY, JSON.stringify({ owner: "u1", favorites: ["b"], removed: ["fav:a"], turnedAt: { "fav:a": 1, "fav:b": 1 } }));
  importLocal({ store });
  await importLegacy({ store, client: profileState({ favorites: ["a"], removed: ["fav:b"], turnedAt: { "fav:a": 2, "fav:b": 2 } }), uid: "u1" });
  assert.deepEqual([store.get("fav:a").d, store.get("fav:b").d], [false, true]);
});

test("another account's copy isn't imported; a guest's (no owner) goes to the guest's items and its key at once", async () => {
  const storage = memoryStorage();
  storage.setItem(LEGACY_KEY, JSON.stringify({ owner: "someone-else", favorites: ["a"] }));
  const mine = createItemStore({ owner: "u1", storage });
  assert.equal(await importLegacy({ store: mine, client: profileState(null), uid: "u1" }), 0);
  assert.ok(storage.getItem(LEGACY_KEY));
  storage.setItem(LEGACY_KEY, JSON.stringify({ name: "Ana", favorites: ["a"], completions: [null, completion(1)] })); // an empty one doesn't stop it
  const guest = createItemStore({ owner: "guest", storage });
  assert.equal(await importLegacy({ store: guest }), 2);
  assert.equal(confirmImport({ store: guest }), true);
  assert.equal(storage.getItem(LEGACY_KEY), null);
});

test("what was imported is wiped before it was sent (signed out in another tab): not called done, so the next sign-in reads the row again", async () => {
  const storage = memoryStorage(), store = createItemStore({ owner: "u1", storage });
  const client = profileState({ completions: [completion(1)] });
  assert.equal(await importLegacy({ store, client, uid: "u1" }), 1);
  for (const key of Array.from({ length: storage.length }, (_, i) => storage.key(i))) storage.removeItem(key);
  assert.equal(confirmImport({ store }), false);
  assert.equal(await importLegacy({ store, client, uid: "u1" }), 1);
  assert.deepEqual(store.pending().map(([key]) => key), [`walk:${uuid(1)}`]);
});

test("the server read fails: nothing is written, and the next open tries again", async () => {
  const store = createItemStore({ owner: "u1", storage: memoryStorage() });
  await assert.rejects(importLegacy({ store, client: profileState(null, { message: "offline" }), uid: "u1" }));
  assert.deepEqual([store.entries().length, store.meta().legacyImported], [0, undefined]);
});

test("nothing to import: recorded, so the row isn't read again", async () => {
  const store = createItemStore({ owner: "u1", storage: memoryStorage() });
  const client = profileState(null);
  assert.equal(await importLegacy({ store, client, uid: "u1" }), 0);
  assert.equal(store.meta().legacyImported, true);
  await importLegacy({ store, client, uid: "u1" });
  assert.equal(client.reads, 1);
});
