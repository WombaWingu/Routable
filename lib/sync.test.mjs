// lib/sync.mjs: the cycle (sync spec §5.2), ordering and batches (§5.4), what the person is told (§5.5), every outcome
// (§4.1), a reset heard later (§8.2) and the delete (§8.1), against a scripted server: each test says what the server
// answers. supabase/tests/sync-contract.test.mjs runs the same module against the real SQL.
import test from "node:test";
import assert from "node:assert/strict";
import { createItemStore } from "./item-store.mjs";
import { createSync } from "./sync.mjs";

function memoryStorage() {
  const m = new Map();
  const s = { quota: Infinity, get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => (m.has(k) ? m.get(k) : null),
    setItem(k, v) { if (String(v).length > s.quota) throw Object.assign(new Error("quota"), { name: "QuotaExceededError" }); m.set(k, String(v)); },
    removeItem: k => m.delete(k) };
  return s;
}
const tick = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
function fakeTimers() {
  const t = { now: 1_766_000_000_000, queue: [], id: 0 };
  t.set = (fn, ms) => { const id = ++t.id; t.queue.push({ id, at: t.now + ms, fn }); return id; };
  t.clear = id => { t.queue = t.queue.filter(x => x.id !== id); };
  t.advance = async ms => {
    const until = t.now + ms;
    for (;;) {
      const next = t.queue.filter(x => x.at <= until).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      t.queue = t.queue.filter(x => x !== next);
      t.now = next.at;
      next.fn();
      await tick();
    }
    t.now = until;
    await tick();
  };
  return t;
}

/**
 * A scripted PostgREST: put applies everything unless a test says otherwise; pulls return srv.rows above the cursor.
 * Like supabase-js, rpc and from return a builder that runs when awaited and has only then: no catch, no finally (P5-1).
 */
function server() {
  const s = { version: 0, rows: [], calls: [], files: [], removed: [], rpc: {}, failing: new Map(), net: false, status: null, hang: null, hangPut: null };
  s.answer = it => ({ item_key: it.key, outcome: "applied", item_version: ++s.version, item_deleted: it.deleted, item_value: null, server_now: s.serverNow?.() });
  s.put = args => args.items.map(it => s.answer(it));
  const respond = async q => {
    s.calls.push(q);
    if (s.hang) await s.hang;
    if (q.name === "put_profile_items" && s.hangPut) await s.hangPut;
    if (s.net) return { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 };
    const status = s.status ?? s.failing.get(q.name ?? q.table);
    if (status) return { data: null, error: { message: "Server error", code: "XX000" }, status };
    if (q.name === "put_profile_items") return { data: s.put(q.args), error: null, status: 200 };
    if (q.name) return { data: s.rpc[q.name]?.(q.args) ?? null, error: null, status: 200 };
    if (q.table === "profile_items") return { data: s.rows.filter(r => r.version > q.gt).slice(0, q.limit), error: null, status: 200 };
    if (q.table === "file_deletions") return { data: s.files, error: null, status: 200 };
    return { data: null, error: null, status: 201 };
  };
  s.client = {
    from(table) {
      const q = { table };
      const b = { select: c => ((q.select = c), b), eq: (c, v) => ((q[c] = v), b), gt: (_c, v) => ((q.gt = v), b), order: () => b,
        limit: n => ((q.limit = n), b), upsert: (rows, o) => ((q.upsert = rows), (q.options = o), b), then: (res, rej) => respond(q).then(res, rej) };
      return b;
    },
    rpc: (name, args) => ({ then: (res, rej) => respond({ name, args }).then(res, rej) }),
    storage: { from: bucket => ({ remove: async paths => { s.removed.push([bucket, paths]); return { data: [], error: null }; } }) },
  };
  return s;
}
const puts = srv => srv.calls.filter(q => q.name === "put_profile_items");
const pulls = srv => srv.calls.filter(q => q.table === "profile_items");

function setup({ owner = "u1", uid = "u1", storage = memoryStorage(), srv = server(), clock = fakeTimers(), ...options } = {}) {
  const store = createItemStore({ owner, storage, now: () => clock.now });
  const net = { online: true };
  const win = new EventTarget(), doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const sync = createSync({ client: srv.client, owner, uid, store, now: () => clock.now, random: () => 0.5, timers: clock,
    online: () => net.online, win, doc, locks: null, serverOffset: () => null, ...options });
  return { sync, store, srv, clock, net, win, doc, storage };
}
const walk = extra => ({ status: "completed", walkId: "esplanade", title: "Esplanade", ...extra });

// ---- guests, order, batches ----------------------------------------------------------------------------------------------
test("a guest without guest sync is told 'device'; no item is sent, but the walk log and the other queues still go", async t => {
  let flushed = 0;
  const { sync, store, srv } = setup({ owner: "guest", uid: "g1", flushers: [async () => { flushed++; }] });
  store.write("walk:1", { value: walk() });
  sync.walkEvent({ session_id: "s1", walk_id: "esplanade", kind: "started", source: "premade", origin: null });
  sync.walkEvent({ session_id: "s1", walk_id: "esplanade", kind: "started", source: "premade", origin: null });
  await sync.syncOnce();
  assert.equal(sync.state(), "device");
  assert.equal(sync.walkState("walk:1"), "device");
  assert.deepEqual(srv.calls.map(q => q.name ?? q.table), ["walk_events"]);
  assert.deepEqual([srv.calls[0].upsert.length, srv.calls[0].options], [1, { onConflict: "session_id,kind", ignoreDuplicates: true }], "one row per walk and kind (L10)");
  assert.equal(flushed, 1);
});

test("a cycle pulls first, then sends changes oldest first, 100 a call, 3 calls a cycle; the rest go in the next one", async t => {
  const { sync, store, srv, clock } = setup();
  for (let i = 0; i < 350; i++) store.write(`fav:w${i}`, { value: {} });
  await sync.syncOnce();
  assert.deepEqual(srv.calls.slice(0, 2).map(q => q.name ?? q.table), ["profile_items", "put_profile_items"]);
  assert.deepEqual(puts(srv).map(q => q.args.items.length), [100, 100, 100]);
  assert.equal(puts(srv)[0].args.items[0].key, "fav:w0");
  assert.deepEqual(puts(srv)[0].args.items[0], { key: "fav:w0", value: {}, deleted: false, base: null });
  await clock.advance(1500);
  assert.deepEqual(puts(srv).map(q => q.args.items.length), [100, 100, 100, 50]);
  assert.equal(sync.state(), "synced");
});

test("a call carries at most 512 KB; an item bigger than that is refused on the device and never blocks the rest (T12)", async () => {
  const { sync, store, srv } = setup();
  const big = n => ({ title: "x".repeat(n * 1024) });
  store.write("custom:a", { value: big(200) });
  store.write("custom:huge", { value: big(600) });
  store.write("custom:b", { value: big(200) });
  store.write("custom:c", { value: big(200) });
  await sync.syncOnce();
  assert.deepEqual(puts(srv).map(q => q.args.items.map(i => i.key)), [["custom:a", "custom:b"], ["custom:c"]]);
  assert.ok(store.get("custom:huge").bad);
  assert.equal(sync.state(), "rejected");
  assert.equal(sync.walkState("custom:huge"), "rejected");
});

test("changes made during a walk coalesce: one item, its latest value", async () => {
  const { sync, store, srv } = setup();
  for (const visited of [["a"], ["a", "b"], ["a", "b", "c"]]) store.write("walk:1", { value: walk({ status: "in_progress", visited }) });
  await sync.syncOnce();
  assert.deepEqual(puts(srv).flatMap(q => q.args.items).map(i => i.value.visited), [["a", "b", "c"]]);
});

// ---- every outcome (§4.1) ------------------------------------------------------------------------------------------------
test("every outcome: conflict merges and resends on the server's version; an equal conflict is done (T10); missing resends as a create; parent_deleted drops the memory; invalid is set aside", async () => {
  const gone = [];
  const { sync, store, srv } = setup({ hooks: { memoriesGone: keys => gone.push(...keys) } });
  store.reconcile("plan:a", { value: { walkId: "a", day: "2026-12-24", with: null }, deleted: false, version: 5 });
  store.reconcile("custom:c", { value: { title: "old" }, deleted: false, version: 6 });
  store.write("plan:a", { value: { walkId: "a", day: "2026-12-24", with: "friends" } });
  store.write("fav:t10", { value: {} });
  store.write("custom:c", { value: { title: "new" } });
  store.write("memory:m", { value: { walk: "walk:gone", type: "note" } });
  store.write("event:e", { value: { name: "Gig" } });
  store.write("fav:ok", { value: {} });
  srv.version = 10;
  const first = {
    "plan:a": { outcome: "conflict", item_version: 9, item_deleted: false, item_value: { walkId: "a", day: "2026-12-26", with: null } },
    "fav:t10": { outcome: "conflict", item_version: 8, item_deleted: false, item_value: {} },
    "custom:c": { outcome: "missing", item_version: null, item_deleted: null, item_value: null },
    "memory:m": { outcome: "parent_deleted", item_version: null, item_deleted: null, item_value: null },
    "event:e": { outcome: "invalid", item_version: null, item_deleted: null, item_value: "This account holds 10 MB of walks and saves. Delete some to save more." },
  };
  srv.put = args => args.items.map(it => (puts(srv).length === 1 && first[it.key] ? { item_key: it.key, ...first[it.key] } : srv.answer(it)));
  await sync.syncOnce();
  const second = puts(srv)[1].args.items;
  assert.deepEqual(second.map(i => i.key).sort(), ["custom:c", "plan:a"]);
  assert.deepEqual(second.find(i => i.key === "plan:a"), { key: "plan:a", value: { walkId: "a", day: "2026-12-26", with: "friends" }, deleted: false, base: 9 });
  assert.equal(second.find(i => i.key === "custom:c").base, null);
  assert.deepEqual([store.get("fav:t10").dirty, store.get("fav:t10").b], [false, 8]);
  assert.deepEqual([store.get("memory:m"), gone], [null, ["memory:m"]]);
  assert.match(store.get("event:e").bad, /10 MB/);
  assert.equal(sync.state(), "rejected");
  await sync.syncOnce();
  assert.equal(puts(srv).length, 2, "a refused item is never resent");
});

test("applied while changed again in flight: it stays dirty and goes again on the version that landed", async () => {
  const { sync, store, srv } = setup();
  store.write("plan:a", { value: { walkId: "a", day: "2026-12-24" } });
  let release;
  srv.hang = new Promise(r => (release = r));
  const cycle = sync.syncOnce();
  await tick();
  store.write("plan:a", { value: { walkId: "a", day: "2026-12-25" } });   // pull is waiting: the first write isn't out yet
  srv.hang = null; release();
  await cycle;
  assert.deepEqual(puts(srv).map(q => q.args.items[0].value.day), ["2026-12-25"], "coalesced before it went");
  let release2;
  srv.hangPut = new Promise(r => (release2 = r));
  store.write("plan:a", { value: { walkId: "a", day: "2026-12-26" } });
  const cycle2 = sync.syncOnce();
  await tick();
  srv.hangPut = null;
  store.write("plan:a", { value: { walkId: "a", day: "2026-12-27" } });   // while the 26th is out
  release2();
  await cycle2;
  const sent = puts(srv).slice(1).map(q => [q.args.items[0].value.day, q.args.items[0].base]);
  assert.deepEqual(sent, [["2026-12-26", 1], ["2026-12-27", 2]]);
  assert.equal(store.get("plan:a").dirty, false);
});

test("reset: nothing landed; the device pulls, applies the reset, and sends again with the new marker (T5c)", async () => {
  const { sync, store, srv, clock } = setup();
  store.write("fav:x", { value: {} });
  srv.put = args => {
    if (puts(srv).length > 1) return args.items.map(it => srv.answer(it));
    srv.rows.push({ key: "reset:all", value: {}, deleted: false, version: 50, updated_at: new Date(clock.now - 60_000).toISOString() });
    return [{ item_key: "reset:all", outcome: "reset", item_version: 50, item_deleted: true, item_value: null }];
  };
  await sync.syncOnce();
  assert.deepEqual(puts(srv).map(q => q.args.seen_reset), [0, 50]);
  assert.equal(store.get("fav:x").dirty, false, "a never-synced item on a device with no server time is kept");
});

// ---- pull ---------------------------------------------------------------------------------------------------------------
test("pull: pages of 500 until fewer come back; the cursor moves on pulls only; rows from before a known reset are ignored", async () => {
  const { sync, store, srv } = setup();
  srv.rows = Array.from({ length: 1200 }, (_, i) => ({ key: `fav:p${i}`, value: {}, deleted: false, version: i + 1, updated_at: "2026-12-19T00:00:00Z" }));
  await sync.syncOnce();
  assert.deepEqual(pulls(srv).map(q => [q.gt, q.limit, q.user_id]), [[0, 500, "u1"], [500, 500, "u1"], [1000, 500, "u1"]]);
  assert.equal(store.meta().cursor, 1200);
  srv.version = 5000;
  store.write("fav:new", { value: {} });
  await sync.syncOnce();
  assert.equal(store.meta().cursor, 1200, "a push's version isn't a cursor");
  const late = setup();
  late.store.setMeta({ seenReset: 50 });
  late.srv.rows = [{ key: "fav:old", value: {}, deleted: false, version: 40 }, { key: "fav:new", value: {}, deleted: false, version: 60 }];
  await late.sync.syncOnce();
  assert.deepEqual(late.store.entries().map(([k]) => k), ["fav:new"]);
});

// ---- what the person is told (§5.5) and when it tries again (§5.2) ---------------------------------------------------------
test("offline at open: 'offline'; back online, a cycle runs at once and it's saved, with no reload (T5, T5b)", async t => {
  const { sync, store, srv, net, win } = setup();
  net.online = false; srv.net = true;
  store.write("walk:1", { value: walk() });
  t.after(await sync.start());
  assert.equal(sync.state(), "offline");
  assert.equal(sync.walkState("walk:1"), "offline");
  net.online = true; srv.net = false;
  win.dispatchEvent(new Event("online"));
  await tick();
  assert.equal(sync.state(), "synced");
  assert.equal(sync.walkState("walk:1"), "synced");
});

test("retries at 1, 4, 10, 30 and 60 s, then every 60 s, with ±20% jitter; success resets them; becoming visible skips the wait, focus doesn't", async t => {
  const { sync, store, srv, clock, doc, win } = setup();
  srv.status = 503;
  store.write("fav:x", { value: {} });
  t.after(await sync.start());
  const at = [];
  for (let i = 0; i < 6; i++) { const before = pulls(srv).length; const t0 = clock.now; while (pulls(srv).length === before) await clock.advance(250); at.push(clock.now - t0); }
  assert.deepEqual(at, [1000, 4000, 10000, 30000, 60000, 60000]);
  assert.equal(sync.state(), "failed");
  win.dispatchEvent(new Event("focus"));
  await tick();
  const n = pulls(srv).length;
  assert.equal(pulls(srv).length, n, "focus waits for the timer");
  srv.status = null;
  doc.dispatchEvent(new Event("visibilitychange"));
  await tick();
  assert.equal(pulls(srv).length, n + 1);
  assert.equal(sync.state(), "synced");
  srv.status = 503;
  store.write("fav:y", { value: {} });
  await sync.syncOnce();
  const t0 = clock.now, before = pulls(srv).length;
  while (pulls(srv).length === before) await clock.advance(250);
  assert.equal(clock.now - t0, 1000, "back to the first wait after a success");
  for (const [r, wait] of [[0, 800], [0.999, 1200]]) {
    const j = setup({ random: () => r });
    j.srv.status = 503; j.store.write("fav:x", { value: {} });
    await j.sync.syncOnce();
    await j.clock.advance(wait - 1);
    assert.equal(pulls(j.srv).length, 1, `random ${r}: not before ${wait} ms`);
    await j.clock.advance(1);
    assert.equal(pulls(j.srv).length, 2, `random ${r}: at ${wait} ms`);
  }
});

test("'saving' for 3 s, then 'slow' (\"Still saving to your account\", no buttons) for as long as it takes: a slow save that lands never reads 'failed' (D8, N9)", async () => {
  const { sync, store, srv, clock } = setup();
  const seen = [];
  sync.subscribe(s => seen.push(s));
  let release;
  srv.hang = new Promise(r => (release = r));
  store.write("walk:1", { value: walk() });
  sync.finished();
  await tick();
  assert.equal(sync.state(), "saving");
  await clock.advance(2999);
  assert.equal(sync.state(), "saving");
  await clock.advance(1);
  assert.equal(seen.at(-1), "slow");
  await clock.advance(60_000);                               // a very slow network: still slow, never a false failure
  assert.equal(sync.state(), "slow");
  srv.hang = null; release();
  await tick();
  assert.deepEqual([sync.state(), seen.at(-1), seen.includes("failed")], ["synced", "synced", false]);
});

test("an account that answers 503 has been asked four times by one failure (supabase-js): out of reach, and 'failed' with Try again, after one; a 500 has been asked once, and takes three", async () => {
  for (const [status, after] of [[503, 1], [500, 3]]) {
    const { sync, store, srv, clock } = setup();
    srv.status = status;
    store.write("walk:1", { value: walk() });
    for (let failures = 1; failures <= after; failures++) {
      if (failures === 1) await sync.syncOnce(); else await clock.advance(failures === 2 ? 1300 : 5000); // its own next try
      assert.deepEqual([sync.unreachable(), sync.state() === "failed"], [failures === after, failures === after], `${status}: ${failures}`);
    }
    srv.status = null;
    await sync.syncOnce();
    assert.deepEqual([sync.unreachable(), sync.state()], [false, "synced"]);
  }
});

test("a save that's answered 'busy' once has been asked once (supabase-js repeats reads, not writes): nothing is out of reach, and it goes up on the next try", async () => {
  const { sync, store, srv, clock } = setup();
  await sync.syncOnce();
  srv.failing.set("put_profile_items", 503);
  store.write("walk:1", { value: walk() });
  const said = [];
  sync.subscribe(state => said.push(state));
  await sync.syncOnce();
  assert.deepEqual([sync.unreachable(), sync.state()], [false, "saving"]);
  srv.failing.clear();
  await clock.advance(1300);
  assert.equal(sync.state(), "synced");
  assert.ok(!said.includes("failed"), said.join());
});

test("an error that isn't a failed fetch (a bug in the cycle) is a failed attempt, never 'offline'; 'failed' after 3 (P5-5)", async () => {
  const { sync, store, srv, clock } = setup();
  const from = srv.client.from;
  srv.client.from = () => { throw new TypeError("server is not iterable"); };
  store.write("walk:1", { value: walk() });
  await sync.syncOnce();
  assert.equal(sync.state(), "saving");
  await clock.advance(1000);
  await clock.advance(4000);
  assert.equal(sync.state(), "failed");
  srv.client.from = from;
  await sync.syncOnce();
  assert.equal(sync.state(), "synced");
});

test("a server walk whose visited isn't a list merges as an empty list: the device keeps syncing (P5-5)", async () => {
  const { sync, store, srv } = setup();
  srv.rows = [{ key: "walk:1", value: walk({ visited: ["a"] }), deleted: false, version: 1 }];
  await sync.syncOnce();
  store.write("walk:1", { value: walk({ visited: ["a", "b"] }) });
  srv.rows.push({ key: "walk:1", value: walk({ visited: null }), deleted: false, version: 2 }, { key: "fav:two", value: {}, deleted: false, version: 3 });
  await sync.syncOnce();
  assert.deepEqual([sync.state(), store.get("walk:1").v.visited, Boolean(store.get("fav:two")), store.meta().cursor], ["synced", ["b"], true, 3]);
});

test("'failed' (\"Couldn't reach your account yet\", Try again) only once 3 attempts have failed; 'Try again' runs a cycle (D8)", async () => {
  const { sync, store, srv, clock } = setup();
  srv.status = 500;
  store.write("walk:1", { value: walk() });
  sync.finished();
  await tick();                                              // attempt 1 fails at 0 s
  assert.equal(sync.state(), "saving");
  await clock.advance(1000);                                 // attempt 2 fails at 1 s
  assert.equal(sync.state(), "saving");
  await clock.advance(2000);                                 // 3 s, two failures: still the calm line
  assert.equal(sync.state(), "slow");
  await clock.advance(2000);                                 // attempt 3 fails at 5 s
  assert.equal(sync.state(), "failed");
  srv.status = null;
  await sync.syncOnce();                                     // Try again
  assert.equal(sync.state(), "synced");
});

test("an expired session: 'signed_out'; the changes stay, and nothing retries until the person signs in (§5.2)", async () => {
  const { sync, store, srv, clock } = setup();
  srv.status = 401;
  store.write("fav:x", { value: {} });
  await sync.syncOnce();
  assert.equal(sync.state(), "signed_out");
  assert.equal(store.get("fav:x").dirty, true);
  const n = srv.calls.length;
  await clock.advance(120_000);
  assert.equal(srv.calls.length, n);
});

test("storage full: 'full', loud, whatever the server says", async () => {
  const { sync, store, storage } = setup();
  storage.quota = 10;
  assert.equal(store.write("walk:1", { value: walk() }), false);
  assert.equal(sync.state(), "full");
});

test("a local change syncs 1.5 s after the last one; a finished walk syncs at once", async () => {
  const { sync, store, srv, clock } = setup();
  store.write("fav:x", { value: {} }); sync.changed();
  await clock.advance(1000);
  store.write("fav:y", { value: {} }); sync.changed();
  await clock.advance(1499);
  assert.equal(puts(srv).length, 0);
  await clock.advance(1);
  assert.deepEqual(puts(srv).map(q => q.args.items.length), [2]);
  store.write("walk:1", { value: walk() }); sync.finished();
  await tick();
  assert.equal(puts(srv).length, 2);
});

test("an injected queue (analytics, a pending claim) runs after the push; its failure doesn't change what the person is told", async () => {
  const order = [];
  const { sync, store, srv } = setup({ flushers: [async () => { order.push("analytics"); throw new Error("offline"); }] });
  const put = srv.put;
  srv.put = args => { order.push("push"); return put(args); };
  store.write("fav:x", { value: {} });
  await sync.syncOnce();
  assert.deepEqual(order, ["push", "analytics"]);
  assert.equal(sync.state(), "synced");
});

test("walks a queue brings here (a pending claim's redeem) go to the account 1.5 s later, with no other trigger (P6-3)", async () => {
  let claim = true;
  const { sync, store, srv, clock } = setup({ flushers: [async () => { if (claim) { claim = false; store.write("walk:g", { value: walk() }, { src: "claim" }); } }] });
  await sync.syncOnce();
  assert.deepEqual([sync.state(), puts(srv).length], ["saving", 0]);
  await clock.advance(1500);
  assert.deepEqual(puts(srv).map(q => q.args.items.map(i => i.key)), [["walk:g"]]);
  assert.equal(sync.state(), "synced");
  assert.equal(clock.queue.length, 0, "and nothing is left scheduled");
});

test("the server's clock: its offset is kept, and a first write is stamped on server time (§5.2)", async () => {
  const { sync, store, clock } = setup({ serverOffset: () => 7_200_000 });
  await sync.syncOnce();
  assert.equal(store.meta().offset, 7_200_000);
  store.write("fav:x", { value: {} });
  assert.equal(store.get("fav:x").t, clock.now + 7_200_000);
});

// ---- stop: signed out, or another account signs in (P7-2) --------------------------------------------------------------
// The client keeps whoever is signed in, so anything a stopped cycle still sends would land in the next account.
test("stop ends a running cycle, the first one included: no push, no queue, no timer; it resolves once the cycle is over (P7-2)", async () => {
  let queues = 0;
  const { sync, store, srv, clock } = setup({ flushers: [async () => { queues++; }] });
  store.write("walk:private", { value: walk() });
  sync.walkEvent({ session_id: "s1", walk_id: "w", kind: "finished", source: "premade", origin: null });
  let release;
  srv.hang = new Promise(r => (release = r));
  const starting = sync.start();
  await tick();
  let over = false;
  const stopping = Promise.resolve(sync.stop()).then(() => { over = true; });
  await tick();
  assert.equal(over, false, "its pull is still out");
  srv.rows = [{ key: "walk:theirs", value: walk(), deleted: false, version: 4 }];   // answered after this account's copy may have been cleared
  srv.hang = null; release();
  await Promise.all([starting, stopping]);
  sync.changed(); sync.finished();
  await clock.advance(120_000);
  assert.deepEqual(srv.calls.map(q => q.name ?? q.table), ["profile_items"], "only the pull that was already out");
  assert.deepEqual([queues, clock.queue.length, store.get("walk:theirs"), store.pending().length], [0, 0, null, 1]);
  const stop = await sync.start();   // the same account again: the walk was kept, and goes now
  assert.deepEqual([puts(srv).length, sync.state()], [1, "synced"]);
  await stop();
});

test("stop between two push rounds, and while a request is failing: nothing more goes and no retry is left (P7-2)", async () => {
  for (const failing of [false, true]) {
    const { sync, store, srv, clock } = setup();
    for (let i = 0; i < 150; i++) store.write(`fav:w${i}`, { value: {} });
    let release;
    srv.hangPut = new Promise(r => (release = r));
    const cycle = sync.syncOnce();
    await tick();
    sync.stop();
    srv.net = failing;
    srv.hangPut = null; release();
    await cycle;
    srv.net = false;
    await clock.advance(120_000);
    assert.deepEqual([puts(srv).length, clock.queue.length], [1, 0], failing ? "failing" : "landed");
  }
});

// ---- tabs (T11, F20) ----------------------------------------------------------------------------------------------------
function lockManager() {
  const held = new Map();
  return {
    async request(name, options, cb) {
      if (typeof options === "function") { cb = options; options = {}; }
      if (options.ifAvailable && held.has(name)) return cb(null);
      while (held.has(name)) await held.get(name);
      let release;
      held.set(name, new Promise(r => (release = r)));
      try { return await cb({ name }); } finally { held.delete(name); release(); }
    },
  };
}

test("two tabs: one syncs while the other waits for it once, then runs; the change goes out once", async () => {
  const storage = memoryStorage(), srv = server(), locks = lockManager(), clock = fakeTimers();
  const a = setup({ storage, srv, locks, clock }), b = setup({ storage, srv, locks, clock });
  a.store.write("walk:1", { value: walk() });
  let release;
  srv.hang = new Promise(r => (release = r));
  const first = a.sync.syncOnce();
  await tick();
  const second = b.sync.syncOnce();
  await tick();
  assert.equal(pulls(srv).length, 1, "tab B waits");
  srv.hang = null; release();
  await Promise.all([first, second]);
  assert.deepEqual([pulls(srv).length, puts(srv).length], [2, 1]);
  assert.equal(b.sync.state(), "synced");
});

// ---- the delete, heard later (§8.2) -----------------------------------------------------------------------------------------
test("a reset heard later: what the server had goes, and so does what was started here before it; a walk in progress, later things and settings stay, on server time even with a clock 2 h slow (T5d)", async () => {
  const resets = [], forgot = [];
  const { sync, store, srv, clock } = setup({ install: "this-phone", hooks: { onReset: r => resets.push(r),
    forgetAnalytics: async options => { forgot.push(options); return () => forgot.push("resumed"); } } });
  const T = Date.parse("2026-12-19T17:00:00Z"), slow = 2 * 3_600_000;
  const device = serverMs => new Date(serverMs - slow).toISOString();   // this phone's clock reads 2 h behind
  // Date is hidden from the browser (serverOffset null): the first put's server_now teaches the offset (Op 29)
  srv.serverNow = () => new Date(clock.now + slow).toISOString();
  store.write("setting:units", { value: { v: "mi" } });
  await sync.syncOnce();
  assert.equal(store.meta().offset, slow);
  const taught = puts(srv).length;
  const row = (key, value, version) => store.reconcile(key, { value, deleted: false, version });
  row("walk:old", walk({ startedAt: device(T - 86_400_000) }), 10);
  row("fav:old", {}, 11);
  row("setting:avatarPath", { v: "preset:fox" }, 12);
  row("walk:going", walk({ status: "in_progress", startedAt: device(T - 3_600_000) }), 13);
  row("memory:going", { walk: "walk:going", type: "note" }, 14);
  row("walk:elsewhere", walk({ status: "in_progress", device: "another-phone", startedAt: device(T - 600_000) }), 15);   // that phone keeps it
  clock.now = T - slow - 30 * 60_000;
  store.write("walk:before", { value: walk({ startedAt: device(T - 30 * 60_000) }) });
  store.write("memory:before", { value: { walk: "walk:before", type: "note" } });
  store.write("fav:before", { value: {} });
  clock.now = T - slow + 10 * 60_000;
  store.write("walk:after", { value: walk({ startedAt: device(T + 5 * 60_000) }) });
  store.write("memory:after", { value: { walk: "walk:after", type: "find" } });
  store.write("fav:after", { value: {} });
  srv.rows = [{ key: "reset:all", value: {}, deleted: false, version: 90, updated_at: new Date(T).toISOString() }];
  srv.version = 100;
  await sync.syncOnce();
  assert.deepEqual(store.entries().map(([k]) => k).sort(),
    ["fav:after", "memory:after", "memory:going", "setting:avatarPath", "setting:units", "walk:after", "walk:going"]);
  assert.deepEqual(puts(srv).slice(taught).map(q => q.args.seen_reset), [90]);
  const sent = Object.fromEntries(puts(srv)[taught].args.items.map(i => [i.key, i.base]));
  assert.deepEqual(sent, { "walk:going": null, "memory:going": null, "walk:after": null, "memory:after": null, "fav:after": null }, "kept items go again as creates");
  assert.deepEqual([store.meta().seenReset, store.meta().resetNotice], [90, T]);
  assert.ok(srv.calls.some(q => q.name === "confirm_file_deletions"), "this device also looks for the files the delete queued");
  assert.deepEqual(resets.map(r => [r.R, r.T, r.local, [...r.kept].sort(), [...r.removed].sort()]),
    [[90, T, false, ["walk:after", "walk:going"], ["fav:before", "fav:old", "memory:before", "walk:before", "walk:elsewhere", "walk:old"]]]);
  await tick();
  assert.deepEqual(forgot, [{ keepWalkSession: "going", resetAt: T }, "resumed"], "P4-2: queued analytics from on or before the reset's day go");
});

test("a walk in progress at the time of the delete stays though it ended before this phone heard: ended at or after T, with its photo (P5-4)", async () => {
  const resets = [];
  const { sync, store, srv } = setup({ install: "this-phone", hooks: { onReset: r => resets.push(r) } });
  const T = Date.parse("2026-12-19T17:00:00Z"), slow = 2 * 3_600_000;
  const device = serverMs => new Date(serverMs - slow).toISOString();   // this phone's clock reads 2 h behind, and knows it
  store.setMeta({ offset: slow });
  const row = (key, value, version) => store.reconcile(key, { value, deleted: false, version });
  const going = { device: "this-phone", startedAt: device(T - 3_600_000) };
  row("walk:through", walk({ ...going, status: "in_progress" }), 10);   // synced while walking
  row("walk:early", walk({ ...going, status: "in_progress" }), 11);
  row("walk:earlier", walk({ ...going, completedAt: device(T - 600_000) }), 12);
  row("walk:theirs", walk({ status: "in_progress", device: "another-phone", startedAt: device(T - 3_600_000) }), 13);
  // offline, after the delete on the laptop: both walks end here, and one gets a photo
  store.write("walk:through", { value: walk({ ...going, completedAt: device(T + 20 * 60_000) }) });
  store.write("memory:photo", { value: { walk: "walk:through", type: "photo" } });
  store.write("walk:early", { value: walk({ ...going, status: "ended_early", endedAt: device(T + 60_000) }) });
  srv.rows = [{ key: "reset:all", value: {}, deleted: false, version: 90, updated_at: new Date(T).toISOString() }];
  srv.version = 100;
  await sync.syncOnce();
  assert.deepEqual(store.entries().map(([k]) => k).sort(), ["memory:photo", "walk:early", "walk:through"]);
  assert.deepEqual(Object.fromEntries(puts(srv)[0].args.items.map(i => [i.key, i.base])), { "walk:through": null, "memory:photo": null, "walk:early": null });
  assert.deepEqual(resets.map(r => [[...r.kept].sort(), [...r.removed].sort()]), [[["walk:early", "walk:through"], ["walk:earlier", "walk:theirs"]]]);
});

test("never-synced walks and a reset heard later: one made here counts from when it was written, so a past walk logged after the delete stays; an import, even edited since, counts from its start (P6-5)", async () => {
  const { sync, store, srv, clock } = setup({ install: "this-phone" });
  const T = Date.parse("2026-12-19T17:00:00Z"), day = 86_400_000;
  const past = { startedAt: new Date(T - 7 * day).toISOString(), completedAt: new Date(T - 7 * day + 3_600_000).toISOString() };
  clock.now = T - 60_000;
  store.write("walk:logged-before", { value: walk({ ...past, status: "logged" }) });
  clock.now = T + 60_000;
  store.write("walk:logged-after", { value: walk({ ...past, status: "logged" }) });
  store.write("memory:note", { value: { walk: "walk:logged-after", type: "note" } });
  store.write("walk:added", { value: walk(past) }, { src: "claim" });   // a guest's walk, added to the account after the delete
  for (const key of ["walk:imported", "walk:import-edited"]) store.write(key, { value: walk(past) }, { src: "legacy" });
  store.write("fav:import-edited", { value: { note: "a" } }, { src: "legacy" });
  store.write("walk:import-edited", { value: walk({ ...past, title: "Renamed" }) });   // the person's own edit, so no longer marked an import
  store.write("fav:import-edited", { value: { note: "b" } });
  // this phone's copy of another phone's walk, gone from the server, so to be sent again as a create: not made here
  store.reconcile("walk:theirs", { value: walk({ ...past, device: "another-phone" }), deleted: false, version: 3 });
  store.rebase("walk:theirs");
  srv.rows = [{ key: "reset:all", value: {}, deleted: false, version: 90, updated_at: new Date(T).toISOString() }];
  srv.version = 100;
  await sync.syncOnce();
  assert.deepEqual(store.entries().map(([k]) => k).sort(), ["memory:note", "walk:added", "walk:logged-after"]);
});

test("an imported walk's start is read on server time: on a clock 2 h fast, one from an hour before the delete goes though it reads as after it (P7-4)", async () => {
  const { sync, store, srv } = setup();
  const T = Date.parse("2026-12-19T17:00:00Z"), hour = 3_600_000;
  store.setMeta({ offset: -2 * hour });   // learned from an earlier put
  const at = serverMs => new Date(serverMs + 2 * hour).toISOString();
  store.write("walk:before", { value: walk({ startedAt: at(T - hour), completedAt: at(T - hour / 2) }) }, { src: "legacy" });
  store.write("walk:after", { value: walk({ startedAt: at(T + hour / 2), completedAt: at(T + hour) }) }, { src: "legacy" });
  srv.rows = [{ key: "reset:all", value: {}, deleted: false, version: 90, updated_at: new Date(T).toISOString() }];
  srv.version = 100;
  await sync.syncOnce();
  assert.deepEqual(store.entries().map(([k]) => k), ["walk:after"]);
});

test("after Delete my walk history here, a setting another device changed before this one pulled it still arrives (settings survive a reset, P5-8)", async () => {
  const { sync, store, srv } = setup();
  store.reconcile("setting:avatarPath", { value: { v: "old.jpg" }, deleted: false, version: 2 });
  store.reconcile("fav:old", { value: {}, deleted: false, version: 3 });
  store.setMeta({ cursor: 3 });
  srv.rpc.reset_walk_history = () => 10;
  await sync.deleteHistory();
  srv.rows = [{ key: "fav:old", value: {}, deleted: false, version: 4 }, { key: "setting:avatarPath", value: { v: "new.jpg" }, deleted: false, version: 5 },
    { key: "reset:all", value: {}, deleted: false, version: 10, updated_at: "2026-12-19T17:00:00Z" }];
  await sync.syncOnce();
  assert.deepEqual([store.get("setting:avatarPath").v, store.get("fav:old"), store.meta().cursor], [{ v: "new.jpg" }, null, 10],
    "the setting from before the reset is taken; a favourite from before it stays gone");
});

test("no server time learned yet (Date hidden, nothing put): the device clock as it is; what was made here before the reset goes, after it stays (Op 29)", async () => {
  const { sync, store, srv, clock } = setup();
  const T = Date.parse("2026-12-19T17:00:00Z");
  clock.now = T - 3_600_000;
  store.write("walk:before", { value: walk({ startedAt: new Date(clock.now).toISOString() }) });
  store.write("fav:before", { value: {} });
  store.write("fav:imported", { value: {} }, { src: "legacy" });
  store.write("walk:imported", { value: walk({ completedAt: "2026-01-01T00:00:00Z" }) }, { src: "legacy" });
  clock.now = T + 60_000;
  store.write("walk:after", { value: walk({ startedAt: new Date(clock.now).toISOString() }) });
  store.write("fav:after", { value: {} });
  srv.rows = [{ key: "reset:all", value: {}, deleted: false, version: 9, updated_at: new Date(T).toISOString() }];
  await sync.syncOnce();
  assert.equal(store.meta().offset, null, "nothing taught it: no Date header, no server_now");
  assert.deepEqual(store.entries().map(([k]) => k).sort(), ["fav:after", "walk:after"]);
});

test("server time from a put when Date is hidden: server_now less half the round trip; the Date header wins when the browser can read it", async () => {
  const { sync, store, srv, clock } = setup();
  let release;
  srv.hangPut = new Promise(r => (release = r));
  srv.serverNow = () => new Date(clock.now + 5_000).toISOString();   // answered when the request arrives: 400 ms after sending
  store.write("fav:x", { value: {} });
  const cycle = sync.syncOnce();
  await tick();
  await clock.advance(400);
  const arrived = srv.serverNow();
  await clock.advance(400);                                         // the answer takes as long to come back
  srv.serverNow = () => arrived;
  srv.hangPut = null; release();
  await cycle;
  assert.equal(store.meta().offset, 5_000);
  const header = setup({ serverOffset: () => 7_200_000 });
  header.srv.serverNow = () => new Date(header.clock.now + 5_000).toISOString();
  header.store.write("fav:y", { value: {} });
  await header.sync.syncOnce();
  assert.equal(header.store.meta().offset, 7_200_000);
});

// ---- the delete, on this device (§8.1) ----------------------------------------------------------------------------------------
test("delete my walk history: the server first; then everything here but settings and a walk in progress; then the files, at once", async () => {
  const resets = [];
  const { sync, store, srv } = setup({ install: "6f0c4a3e-5b1d-4c2e-9a7f-0d1e2f3a4b5c", hooks: { onReset: r => resets.push(r) } });
  store.reconcile("walk:1", { value: walk(), deleted: false, version: 5 });
  store.reconcile("setting:avatarPath", { value: { v: "preset:fox" }, deleted: false, version: 6 });
  store.write("walk:live", { value: walk({ status: "in_progress", device: "6f0c4a3e-5b1d-4c2e-9a7f-0d1e2f3a4b5c" }) });
  store.reconcile("walk:theirs", { value: walk({ status: "in_progress", device: "another-phone" }), deleted: false, version: 7 });   // comes back when that phone hears
  store.write("fav:x", { value: {} });
  let asked;
  srv.rpc.reset_walk_history = args => { asked = args; return 77; };
  srv.files = [{ bucket: "activity-photos", path: "u1/a/1.jpg" }, { bucket: "share-photos", path: "u1/s.jpg" }, { bucket: "activity-photos", path: "g1/a/2.jpg" }];
  let waiting = 1;
  srv.rpc.confirm_file_deletions = () => waiting;
  await sync.deleteHistory();
  assert.deepEqual(asked, { p_install: "6f0c4a3e-5b1d-4c2e-9a7f-0d1e2f3a4b5c" });
  assert.deepEqual(store.entries().map(([k]) => k).sort(), ["setting:avatarPath", "walk:live"]);
  assert.equal(store.meta().seenReset, 77);
  assert.deepEqual(srv.removed, [["activity-photos", ["u1/a/1.jpg", "g1/a/2.jpg"]], ["share-photos", ["u1/s.jpg"]]]);
  assert.deepEqual([resets[0].local, resets[0].kept], [true, ["walk:live"]]);
  assert.equal(store.meta().files, true, "one file still waiting: tried again at the next sync");
  waiting = 0;
  await sync.syncOnce();
  assert.equal(srv.removed.length, 4);
  assert.equal(store.meta().files, false);
});

test("delete fails on the server: nothing is deleted anywhere, and the message says so", async () => {
  const { sync, store, srv } = setup({ install: "6f0c4a3e-5b1d-4c2e-9a7f-0d1e2f3a4b5c" });
  store.write("fav:x", { value: {} });
  srv.failing.set("reset_walk_history", 500);
  await assert.rejects(sync.deleteHistory(), /nothing was deleted/);
  assert.ok(store.get("fav:x"));
});

test("P4-2: the analytics queue is forgotten before the server erases, keeping this device's walk in progress; resumed after, even when the delete fails", async () => {
  const order = [];
  const forgetAnalytics = async options => { order.push(["forget", options]); return () => order.push(["resume"]); };
  const { sync, store, srv } = setup({ install: "here", hooks: { forgetAnalytics } });
  store.write("walk:live-1", { value: walk({ status: "in_progress", device: "here" }) });
  store.reconcile("walk:theirs", { value: walk({ status: "in_progress", device: "another-phone" }), deleted: false, version: 7 });
  srv.rpc.reset_walk_history = () => { order.push(["server"]); return 5; };
  await sync.deleteHistory();
  assert.deepEqual(order, [["forget", { keepWalkSession: "live-1" }], ["server"], ["resume"]]);
  order.length = 0;
  srv.failing.set("reset_walk_history", 500);
  await assert.rejects(sync.deleteHistory(), /nothing was deleted/);
  assert.deepEqual(order.map(([step]) => step), ["forget", "resume"]);
  const guest = setup({ owner: "guest", uid: null, install: "here", hooks: { forgetAnalytics } });
  order.length = 0;
  guest.srv.rpc.forget_my_analytics = () => { order.push(["server"]); return 1; };
  await guest.sync.deleteHistory();
  assert.deepEqual(order, [["forget", { keepWalkSession: null }], ["server"], ["resume"]]);
});

test("a guest with no session: this browser's walks go, and its visitor events are forgotten", async () => {
  const { sync, store, srv } = setup({ owner: "guest", uid: null, install: "6f0c4a3e-5b1d-4c2e-9a7f-0d1e2f3a4b5c" });
  store.write("walk:1", { value: walk() });
  let asked;
  srv.rpc.forget_my_analytics = args => { asked = args; return 3; };
  await sync.deleteHistory();
  assert.equal(store.entries().length, 0);
  assert.deepEqual(asked, { p_install: "6f0c4a3e-5b1d-4c2e-9a7f-0d1e2f3a4b5c" });
});

test("a guest's delete asks through the analytics client when there is one (it remembers and asks again): once the walks are gone, before the queue resumes, its answer reported", async () => {
  for (const [answer, forgotten] of [[async () => true, true], [async () => false, false], [async () => { throw new Error("boom"); }, false]]) {
    const order = [];
    const { sync, store, srv } = setup({ owner: "guest", uid: null, install: "here", hooks: {
      forgetAnalytics: async () => { order.push("forget"); return () => order.push("resume"); },
      eraseAnalytics: () => { order.push(`erase, ${store.entries().length} walks left`); return answer(); } } });
    srv.rpc.forget_my_analytics = () => { order.push("rpc"); return 1; };
    store.write("walk:1", { value: walk() });
    assert.deepEqual(await sync.deleteHistory(), { analyticsForgotten: forgotten });
    assert.deepEqual(order, ["forget", "erase, 0 walks left", "resume"]);
  }
});

test("the walk log queue keeps what fails at the network and drops what the server can never take", async () => {
  const { sync, srv } = setup();
  srv.net = true;
  sync.walkEvent({ session_id: "s1", walk_id: "w", kind: "started", source: "premade", origin: null });
  await sync.syncOnce();
  srv.net = false;
  await sync.syncOnce();
  const sent = srv.calls.filter(q => q.table === "walk_events");
  assert.equal(sent.at(-1).upsert.length, 1);
  srv.failing.set("walk_events", 400);
  sync.walkEvent({ session_id: "s2", walk_id: "w", kind: "started", source: "bogus", origin: null });
  await sync.syncOnce();
  srv.failing.delete("walk_events");
  const n = srv.calls.filter(q => q.table === "walk_events").length;
  await sync.syncOnce();
  assert.equal(srv.calls.filter(q => q.table === "walk_events").length, n, "nothing left to send");
});

test("the copy here is wiped while a pull is on its way (signed out in another tab): its place isn't written back, so the next sign-in gets every walk", async () => {
  const { sync, store, srv, storage } = setup();
  const row = (key, version) => ({ key, value: walk(), deleted: false, version, updated_at: "2026-12-20T12:00:00Z" });
  srv.rows = [row("walk:a", 1), row("walk:b", 2)];
  await sync.syncOnce();
  srv.rows.push(row("walk:c", 3));
  let release;
  srv.hang = new Promise(r => { release = r; });
  const cycle = sync.syncOnce();
  await tick();
  for (const key of Array.from({ length: storage.length }, (_, i) => storage.key(i))) storage.removeItem(key);
  release();
  srv.hang = null;
  await cycle;
  assert.deepEqual([store.meta().cursor, store.entries()], [0, []]);
  await sync.syncOnce();
  assert.deepEqual(store.entries().map(([key]) => key), ["walk:a", "walk:b", "walk:c"]);
});
