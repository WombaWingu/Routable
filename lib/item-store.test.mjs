// lib/item-store.mjs: the per-owner local layout (sync spec §5.1), the outbox's ordering and coalescing (§5.4), the
// revision check between tabs (§5.3), results and pulls landing on records (§4.1, §4.2), and the guest's walks moving
// into an account (§7.2 step 3).
import test from "node:test";
import assert from "node:assert/strict";
import { createItemStore, moveNamespace } from "./item-store.mjs";

function memoryStorage() {
  const m = new Map();
  const s = {
    quota: Infinity, events: [],
    get length() { return m.size; },
    key: i => [...m.keys()][i] ?? null,
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem(k, v) { if (String(v).length > s.quota) { const e = new Error("quota"); e.name = "QuotaExceededError"; throw e; } m.set(k, String(v)); },
    removeItem: k => m.delete(k),
    keys: () => [...m.keys()],
  };
  return s;
}
const store = (owner = "u1", storage = memoryStorage(), extra = {}) => createItemStore({ owner, storage, now: () => 1_000, ...extra });
const walk = (extra = {}) => ({ status: "completed", walkId: "esplanade", title: "Esplanade", completedAt: "2026-12-19T15:00:00.000Z", ...extra });

test("owners on one browser never see each other's items, and clearing one leaves the other (D4, T8b)", () => {
  const storage = memoryStorage();
  const a = store("a", storage), b = store("guest", storage);
  a.write("fav:x", { value: {} }); b.write("fav:y", { value: {} });
  assert.deepEqual(a.entries().map(([k]) => k), ["fav:x"]);
  assert.deepEqual(b.entries().map(([k]) => k), ["fav:y"]);
  a.clear();
  assert.deepEqual([a.entries().length, b.entries().length], [0, 1]);
  assert.ok(storage.keys().every(k => k.startsWith("rt2:guest:")), storage.keys().join());
});

test("one entry per key: changes coalesce, keep their first-dirty place, and go out oldest first; rejected ones wait aside (§5.4)", () => {
  const s = store();
  s.write("walk:1", { value: walk({ status: "in_progress", visited: [] }) });
  s.write("memory:1", { value: { walk: "walk:1", type: "note" } });
  s.write("walk:1", { value: walk({ status: "in_progress", visited: ["a"] }) });
  s.write("walk:1", { value: walk({ status: "in_progress", visited: ["a", "b"] }) });
  s.write("fav:z", { value: {} });
  s.reject("fav:z", "too big");
  assert.deepEqual(s.pending().map(([k]) => k), ["walk:1", "memory:1"], "the walk goes before the memory made after it");
  assert.deepEqual(s.get("walk:1").v.visited, ["a", "b"]);
  assert.equal(s.get("walk:1").rev, 3);
  assert.deepEqual(s.rejected().map(([k]) => k), ["fav:z"]);
});

test("a write that changes nothing doesn't dirty a clean record", () => {
  const s = store();
  s.reconcile("fav:x", { value: {}, deleted: false, version: 4 });
  s.write("fav:x", { value: {} });
  assert.equal(s.pending().length, 0);
});

test("a stale tab's write merges with what the other tab wrote meanwhile (revision check, T11, D1)", () => {
  const storage = memoryStorage();
  const tabA = store("u1", storage), tabB = store("u1", storage);
  tabA.write("walk:1", { value: walk({ status: "in_progress", visited: ["a"] }) });
  const { basis } = tabA.load();                          // tab A's view
  tabB.write("walk:1", { value: walk({ status: "in_progress", visited: ["a", "b"] }) });   // tab B arrives at b
  tabA.write("walk:1", { value: walk({ status: "in_progress", visited: ["a", "c"], pick: "c" }) }, { basis });
  assert.deepEqual([...tabB.get("walk:1").v.visited].sort(), ["a", "b", "c"]);
  assert.equal(tabB.get("walk:1").v.pick, "c");
  // a tab whose view never had the key: the other tab created it meanwhile, so the two merge too
  tabB.write("plan:a", { value: { walkId: "a", day: "2026-12-24", with: "friends" } });
  tabA.write("plan:a", { value: { walkId: "a", day: "2026-12-26" } }, { basis });
  assert.deepEqual(tabB.get("plan:a").v, { walkId: "a", day: "2026-12-26", with: "friends" });
});

test("local storage full: the write reports it, the store says full, and nothing is claimed as saved (T12, §5.5)", () => {
  const storage = memoryStorage();
  const s = store("u1", storage);
  storage.quota = 10;
  assert.equal(s.write("fav:x", { value: {} }), false);
  assert.equal(s.full, true);
  assert.equal(s.get("fav:x"), null);
  storage.quota = Infinity;
  assert.equal(s.write("fav:x", { value: {} }), true);
  assert.equal(s.full, false);
});

test("applied: clean at the new version; changed again in flight: still dirty, rebased on what landed (§4.1)", () => {
  const s = store();
  s.write("plan:a", { value: { walkId: "a", day: "2026-12-24" } });
  const sent = s.get("plan:a");
  s.settle("plan:a", sent, 7);
  assert.deepEqual([s.get("plan:a").dirty, s.get("plan:a").b], [false, 7]);
  s.write("plan:a", { value: { walkId: "a", day: "2026-12-25" } });
  const inFlight = s.get("plan:a");
  s.write("plan:a", { value: { walkId: "a", day: "2026-12-26" } });
  s.settle("plan:a", inFlight, 9);
  const r = s.get("plan:a");
  assert.deepEqual([r.dirty, r.b, r.bv.day, r.v.day], [true, 9, "2026-12-25", "2026-12-26"]);
});

test("pulled or conflicting rows: clean records take them, dirty ones merge once, old news is ignored (§4.2, §4.3)", () => {
  const s = store();
  s.reconcile("plan:a", { value: { walkId: "a", day: "2026-12-24", with: null }, deleted: false, version: 3 });
  s.write("plan:a", { value: { walkId: "a", day: "2026-12-24", with: "friends" } });
  s.reconcile("plan:a", { value: { walkId: "a", day: "2026-12-26", with: null }, deleted: false, version: 5 });
  assert.deepEqual(s.get("plan:a").v, { walkId: "a", day: "2026-12-26", with: "friends" });
  assert.deepEqual([s.get("plan:a").dirty, s.get("plan:a").b], [true, 5]);
  s.reconcile("plan:a", { value: { walkId: "a", day: "2026-12-01" }, deleted: false, version: 4 });
  assert.equal(s.get("plan:a").v.day, "2026-12-26", "a row older than the base changes nothing");
  // the server already holds what this device has (a retried create whose answer was lost, T10): clean
  s.write("fav:q", { value: {} });
  s.reconcile("fav:q", { value: {}, deleted: false, version: 8 });
  assert.deepEqual([s.get("fav:q").dirty, s.get("fav:q").b], [false, 8]);
});

test("an imported item that meets the server's row takes it: an import never merges (§4.3, O1)", () => {
  const s = store();
  s.write("fav:a", { value: {} }, { src: "legacy" });
  s.reconcile("fav:a", { value: null, deleted: true, version: 6 });
  assert.deepEqual([s.get("fav:a").d, s.get("fav:a").dirty], [true, false], "a deletion on the server isn't resurrected");
});

test("claimed creates resolve by kind: the account's plan, ranking and settings stay; flags union (§7.2 step 3, F11)", () => {
  const s = store();
  s.write("plan:a", { value: { walkId: "a", day: "2026-12-26", with: null } }, { src: "claim" });
  s.reconcile("plan:a", { value: { walkId: "a", day: "2026-12-24", with: "family" }, deleted: false, version: 3 });
  assert.deepEqual([s.get("plan:a").v.with, s.get("plan:a").dirty], ["family", false]);
  s.write("ranking:all", { value: { ids: ["g"] } }, { src: "claim" });
  s.reconcile("ranking:all", { value: { ids: ["a1", "a2"] }, deleted: false, version: 4 });
  assert.deepEqual(s.get("ranking:all").v.ids, ["a1", "a2"]);
  s.write("fav:x", { value: {} }, { src: "claim" });
  s.reconcile("fav:x", { value: null, deleted: true, version: 5 });
  assert.deepEqual([s.get("fav:x").d, s.get("fav:x").dirty, s.get("fav:x").b], [false, true, 5], "on if either side has it on");
});

test("load(): the view the app reads and the revisions its writes are checked against; a walk in progress isn't history", () => {
  const s = store();
  s.write("walk:1", { value: walk() });
  s.write("walk:2", { value: walk({ status: "in_progress", completedAt: undefined }) });
  s.write("fav:x", { value: {} });
  const { view, basis } = s.load();
  assert.deepEqual(view.completions.length, 1);
  assert.deepEqual(view.favorites, ["x"]);
  assert.deepEqual(basis.get("walk:2").rev, 1);
});

test("storage events for this owner's items reach the listener; another owner's don't (§5.3)", () => {
  const listeners = new Map();
  const win = { addEventListener: (t, f) => listeners.set(t, f), removeEventListener: t => listeners.delete(t) };
  const s = store("u1");
  let calls = 0;
  const off = s.onChange(() => calls++, win);
  listeners.get("storage")({ key: "rt2:u1:i:fav:x" });
  listeners.get("storage")({ key: "rt2:guest:i:fav:x" });
  listeners.get("storage")({ key: null });   // localStorage.clear() in another tab
  assert.equal(calls, 2);
  off();
  assert.equal(listeners.size, 0);
});

// ---- the guest's walks into an account (§7.2 step 3) --------------------------------------------------------------------
function guestAndAccount() {
  const storage = memoryStorage();
  const guest = store("guest", storage), account = store("acc", storage);
  guest.write("walk:w1", { value: walk({ title: "One" }) });
  guest.write("memory:m1", { value: { walk: "walk:w1", type: "note" } });
  guest.write("walk:w2", { value: walk({ title: "Two" }) });
  guest.write("memory:m2", { value: { walk: "walk:w2", type: "photo" } });
  guest.write("fav:esplanade", { value: {} });
  guest.write("fav:seaport", { value: {} });
  guest.write("plan:a", { value: { walkId: "a", day: "2026-12-26" } });
  guest.write("list:list:g", { value: { name: " Rainy Days ", createdAt: "2026-12-01" } });
  guest.write("member:list:g|esplanade", { value: { list: "list:g", walk: "esplanade" } });
  guest.write("list:list:g2", { value: { name: "Guest only", createdAt: "2026-12-02" } });
  guest.write("setting:avatarPath", { value: { v: "preset:owl" } });
  account.reconcile("plan:a", { value: { walkId: "a", day: "2026-12-24", with: "family" }, deleted: false, version: 3 });
  account.reconcile("list:list:acc", { value: { name: "rainy days", createdAt: "2026-11-01" }, deleted: false, version: 4 });
  account.reconcile("fav:seaport", { value: null, deleted: true, version: 5 });
  account.reconcile("setting:avatarPath", { value: { v: "preset:fox" }, deleted: false, version: 6 });
  return { storage, guest, account };
}

test("Add, everything: every walk and memory moves as a claimed create; the account's plan and avatar stay; hearts union; a same-name list merges", () => {
  const { guest, account } = guestAndAccount();
  const moved = moveNamespace(guest, account, { walks: null, saved: true });
  assert.equal(guest.entries().length, 0);
  assert.equal(moved, 8);
  assert.equal(account.get("walk:w1").src, "claim");
  assert.equal(account.get("plan:a").v.with, "family");
  assert.equal(account.get("setting:avatarPath").v.v, "preset:fox");
  assert.deepEqual([account.get("fav:seaport").d, account.get("fav:seaport").b], [false, 5], "the guest's heart comes back on, as an update");
  assert.equal(account.get("list:list:g"), null, "the guest's list isn't written");
  assert.deepEqual(account.get("member:list:acc|esplanade").v, { list: "list:acc", walk: "esplanade" });
  assert.ok(account.get("list:list:g2"));
  const order = account.pending().map(([k]) => k);
  assert.ok(order.indexOf("walk:w1") < order.indexOf("memory:m1"), order.join());
  assert.equal(moveNamespace(guest, account, { walks: null, saved: true }), 0, "a second tap moves nothing");
});

test("Add, a chosen walk only: that walk and its memory move; the rest stays with the guest (3B)", () => {
  const { guest, account } = guestAndAccount();
  moveNamespace(guest, account, { walks: ["w1"], saved: false });
  assert.ok(account.get("walk:w1") && account.get("memory:m1"));
  assert.equal(account.get("walk:w2"), null);
  assert.equal(account.get("fav:esplanade"), null);
  assert.deepEqual(guest.entries().map(([k]) => k).sort(),
    ["fav:esplanade", "fav:seaport", "list:list:g", "list:list:g2", "member:list:g|esplanade", "memory:m2", "plan:a", "setting:avatarPath", "walk:w2"]);
});

test("P5-7 (F11): a guest list claimed before this browser pulled the account's lists merges into the account's list of that name when it arrives", () => {
  const storage = memoryStorage();
  const guest = createItemStore({ owner: "guest", storage }), account = createItemStore({ owner: "a1", storage });
  guest.write("list:list:g", { value: { name: " rainy DAYS ", createdAt: "2026-12-05T00:00:00Z" } });
  guest.write("member:list:g|esplanade", { value: { list: "list:g", walk: "esplanade" } });
  guest.write("member:list:g|seaport", { value: { list: "list:g", walk: "seaport" } });
  moveNamespace(guest, account, { walks: null, saved: true });   // nothing pulled here yet: the list is written as a claimed create
  account.reconcile("member:list:acc|seaport", { value: { list: "list:acc", walk: "seaport" }, deleted: false, version: 6 });
  account.reconcile("list:list:acc", { value: { name: "Rainy days", createdAt: "2026-11-01T00:00:00Z" }, deleted: false, version: 5 });
  assert.deepEqual(account.entries().map(([k]) => k).sort(), ["list:list:acc", "member:list:acc|esplanade", "member:list:acc|seaport"]);
  assert.deepEqual(account.pending().map(([k]) => k), ["member:list:acc|esplanade"], "only the new membership goes; the guest's list never does");
  account.reconcile("list:list:other", { value: { name: "Sunny days" }, deleted: false, version: 7 });
  assert.equal(account.entries().length, 4, "a list of another name changes nothing");
});
