// The sync clients against the real supabase-js (a stub fetch plays PostgREST and Storage; no network): every rpc, table
// and storage call they make, so a difference between the test fakes and the real builders shows here. P5-1: the real
// builder has then but no catch, and a guest's delete threw after the local delete. Analytics' one supabase-js call,
// linkInstall, has its own real-client test in lib/analytics.test.mjs (P4-5); its batches use fetch directly.
import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { createItemStore } from "./item-store.mjs";
import { createSync } from "./sync.mjs";
import { addGuestWalks } from "./guest-claim.mjs";
import { importLegacy } from "./legacy-import.mjs";
import { pullProfile } from "./profile-sync.mjs";

function memoryStorage() {
  const m = new Map();
  return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}
const JSON_HEADERS = { "content-type": "application/json" };
/** routes: "METHOD rest:<path>" or "METHOD storage:<path>" → ({ query, body }) => [status, data] or an Error (the fetch fails). */
function stub(routes) {
  const requests = [];
  const fetch = async (input, init = {}) => {
    const url = new URL(String(input?.url ?? input));
    const method = init.method ?? "GET";
    const route = `${method} ${url.pathname.replace(/^\/(rest|storage)\/v1\//, "$1:")}`;
    const body = typeof init.body === "string" && init.body ? JSON.parse(init.body) : null;
    requests.push(route);
    const answer = await routes[route]?.({ query: Object.fromEntries(url.searchParams), body });
    if (answer instanceof Error) throw answer;
    const [status, data] = answer ?? [404, { message: `no route ${route}` }];
    return new Response(data === undefined ? null : JSON.stringify(data), { status, headers: JSON_HEADERS });
  };
  const client = createClient("https://stub.invalid", "publishable-key", { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch } });
  return { client, requests };
}
const quiet = { set: () => 0, clear: () => {} };
const device = (client, { owner = "u1", uid = "u1", install = "6f0c4a3e-5b1d-4c2e-9a7f-0d1e2f3a4b5c", storage = memoryStorage() } = {}) => {
  const store = createItemStore({ owner, storage });
  const sync = createSync({ client, owner, uid, store, install, timers: quiet, locks: null, win: null, doc: null, online: () => true, serverOffset: () => null });
  return { store, sync, storage };
};
const walk = extra => ({ status: "completed", walkId: "esplanade", title: "Esplanade", startedAt: "2026-12-19T15:00:00Z", completedAt: "2026-12-19T16:00:00Z", ...extra });
const applied = body => body.items.map((it, i) => ({ item_key: it.key, outcome: "applied", item_version: 10 + i, item_deleted: it.deleted, item_value: null, server_now: new Date().toISOString() }));

test("real client: one cycle pulls, puts, sends the walk log and clears the photo files, in that order", async () => {
  const rows = [{ key: "fav:from-laptop", value: {}, deleted: false, version: 3, updated_at: "2026-12-19T15:00:00Z" }];
  const { client, requests } = stub({
    "GET rest:profile_items": ({ query }) => [200, rows.filter(r => r.version > Number(query.version.slice(3)))],
    "POST rest:rpc/put_profile_items": ({ body }) => [200, applied(body)],
    "POST rest:walk_events": () => [201, undefined],
    "GET rest:file_deletions": () => [200, [{ bucket: "activity-photos", path: "u1/a/1.jpg" }]],
    "DELETE storage:object/activity-photos": () => [200, [{ name: "u1/a/1.jpg" }]],
    "POST rest:rpc/confirm_file_deletions": () => [200, 0],
  });
  const { store, sync } = device(client);
  store.setMeta({ files: true });
  store.write("walk:w1", { value: walk() });
  sync.walkEvent({ session_id: "w1", walk_id: "esplanade", kind: "finished", source: "premade" });
  await sync.syncOnce();
  assert.deepEqual(requests, ["GET rest:profile_items", "POST rest:rpc/put_profile_items", "POST rest:walk_events",
    "GET rest:file_deletions", "DELETE storage:object/activity-photos", "POST rest:rpc/confirm_file_deletions"]);
  assert.equal(sync.state(), "synced");
  assert.deepEqual([store.get("walk:w1").dirty, store.get("walk:w1").b, Boolean(store.get("fav:from-laptop")), store.meta().cursor, store.meta().files],
    [false, 10, true, 3, false]);
  assert.ok(Math.abs(store.meta().offset) < 5_000, "the offset comes from the put's server_now");
});

test("real client: what its errors mean: a failed fetch is offline, 500 is a failed attempt, 401 is signed out", async () => {
  let put = () => new TypeError("fetch failed");
  const { client } = stub({ "GET rest:profile_items": () => [200, []], "POST rest:rpc/put_profile_items": () => put() });
  const { store, sync } = device(client);
  store.write("walk:w1", { value: walk() });
  await sync.syncOnce();
  assert.equal(sync.state(), "offline");
  put = () => [500, { code: "XX000", message: "boom" }];
  await sync.syncOnce();
  assert.equal(sync.state(), "saving");
  put = () => [401, { code: "PGRST301", message: "JWT expired" }];
  await sync.syncOnce();
  assert.equal(sync.state(), "signed_out");
});

test("real client: Delete my walk history on an account erases on the server first, then here", async () => {
  const { client, requests } = stub({
    "POST rest:rpc/reset_walk_history": ({ body }) => (assert.deepEqual(body, { p_install: "6f0c4a3e-5b1d-4c2e-9a7f-0d1e2f3a4b5c" }), [200, 12]),
    "GET rest:file_deletions": () => [200, []],
    "POST rest:rpc/confirm_file_deletions": () => [200, 0],
  });
  const { store, sync } = device(client);
  store.write("walk:w1", { value: walk() });
  store.write("setting:avatarPath", { value: { v: "preset:fox" } });
  assert.deepEqual(await sync.deleteHistory(), { analyticsForgotten: true });
  assert.deepEqual(requests, ["POST rest:rpc/reset_walk_history", "GET rest:file_deletions", "POST rest:rpc/confirm_file_deletions"]);
  assert.deepEqual([store.entries().map(([k]) => k), store.meta().seenReset], [["setting:avatarPath"], 12]);
});

test("real client: a guest with no session deletes: this browser's walks go, then its visitor events; no throw either way (P5-1)", async () => {
  for (const [answer, forgotten] of [[[200, 3], true], [new TypeError("fetch failed"), false], [[500, { message: "boom" }], false]]) {
    let asked = null;
    const { client, requests } = stub({ "POST rest:rpc/forget_my_analytics": ({ body }) => ((asked = body), answer) });
    const { store, sync } = device(client, { owner: "guest", uid: null });
    store.write("walk:w1", { value: walk() });
    store.write("fav:esplanade", { value: {} });
    assert.deepEqual(await sync.deleteHistory(), { analyticsForgotten: forgotten });
    assert.deepEqual([store.entries(), requests, asked], [[], ["POST rest:rpc/forget_my_analytics"], { p_install: "6f0c4a3e-5b1d-4c2e-9a7f-0d1e2f3a4b5c" }]);
  }
});

test("real client: a guest's walks into an account: begin as the guest, redeem as the account", async () => {
  const token = "ab".repeat(32);
  const guestSide = stub({ "POST rest:rpc/begin_guest_claim": ({ body }) => (assert.deepEqual(body, { p_token: token }), [204, undefined]) });
  const accountSide = stub({ "POST rest:rpc/redeem_guest_claim": ({ body }) =>
    (assert.deepEqual(body, { p_token: token, p_walks: ["w1"], p_saved: true }), [200, { walk_events: 1, activities: 0, items: 0 }]) });
  const storage = memoryStorage();
  const guest = createItemStore({ owner: "guest", storage }), account = createItemStore({ owner: "u1", storage });
  guest.write("walk:w1", { value: walk() });
  const r = await addGuestWalks({ guestClient: guestSide.client, client: accountSide.client, guest, account, walks: ["w1"], saved: true, token });
  assert.deepEqual(r.redeemed, { walk_events: 1, activities: 0, items: 0 });
  assert.deepEqual([guestSide.requests, accountSide.requests], [["POST rest:rpc/begin_guest_claim"], ["POST rest:rpc/redeem_guest_claim"]]);
  assert.deepEqual([guest.entries(), account.entries().map(([k]) => k), account.meta().claim], [[], ["walk:w1"], null]);
});

test("real client: a save the server never answers is cancelled, so it can't hang or land after a newer one", async t => {
  const soon = AbortSignal.timeout.bind(AbortSignal), asked = [];
  t.mock.method(AbortSignal, "timeout", ms => { asked.push(ms); return soon(30); });
  const silent = (_url, { signal } = {}) => new Promise((_, no) => signal?.addEventListener("abort", () => no(signal.reason)));
  const client = createClient("https://real-client.supabase.co", "key", { global: { fetch: silent }, auth: { persistSession: false } });
  const alive = setTimeout(() => {}, 5000); // the signal's own timer doesn't keep node up
  await assert.rejects(Promise.race([pullProfile(client, "me"), new Promise((_, no) => setTimeout(() => no("hung"), 1000))]), error => error !== "hung");
  assert.deepEqual(asked, [8000]);
  clearTimeout(alive);
});

test("real client: the legacy import reads profile_state once (maybeSingle)", async () => {
  const { client, requests } = stub({ "GET rest:profile_state": ({ query }) =>
    (assert.deepEqual([query.user_id, query.select], ["eq.u1", "data"]), [200, [{ data: { favorites: ["esplanade"] } }]]) });
  const { store } = device(client);
  assert.equal(await importLegacy({ store, client, uid: "u1" }), 1);
  assert.deepEqual([requests, store.entries().map(([k]) => k)], [["GET rest:profile_state"], ["fav:esplanade"]]);
});
