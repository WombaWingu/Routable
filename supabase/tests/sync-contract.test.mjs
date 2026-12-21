// The device and the database can't drift apart: the real lib/sync.mjs, lib/item-store.mjs, lib/legacy-import.mjs and
// lib/guest-claim.mjs, driven through a thin PostgREST stand-in, against the real m1 functions (put_profile_items, the
// pull, reset_walk_history, confirm_file_deletions, begin/redeem_guest_claim) in PGlite. Every case of sync spec §4.4 the
// device can reach, the delete on both devices (§8), guest to account both ways (§7) and the import (§6).
// Not covered here: two connections at once (PGlite has one; supabase/pg17, `npm run test:pg17`), Auth itself, Storage's own API.
import { webcrypto } from "node:crypto";
import { boot, ok } from "./pglite.mjs";
import { createItemStore } from "../../lib/item-store.mjs";
import { createSync } from "../../lib/sync.mjs";
import { explodeLegacy, kindOf, same as eq } from "../../lib/items.mjs";
import { confirmImport, importLegacy, LEGACY_KEY } from "../../lib/legacy-import.mjs";
import { addGuestWalks, claimToken, finishUpgrade, redeemPending } from "../../lib/guest-claim.mjs";
import { bostonDay, createAnalytics } from "../../lib/analytics.mjs";

const db = await boot();
const uuid = () => webcrypto.randomUUID();
async function newUser({ anonymous = false } = {}) {
  const id = uuid();
  await db.query(`insert into auth.users (id, is_anonymous) values ($1, $2)`, [id, anonymous]);
  return id;
}
function memoryStorage() {
  const m = new Map();
  return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

// ---- a PostgREST stand-in: one transaction per request, the role and the JWT's claims as PostgREST sets them -------------
// session: { user, anonymous } — anonymous is the token's claim, which stays stale until the session is refreshed.
async function asSession(session, sql, params) {
  const claims = session.user ? { sub: session.user, role: "authenticated", is_anonymous: session.anonymous } : { role: "anon" };
  await db.exec("begin");
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await db.exec(`set local role ${session.user ? "authenticated" : "anon"}`);
    const r = await db.query(sql, params);
    await db.exec("commit");
    return r;
  } catch (e) { await db.exec("rollback"); throw e; }
}
const CAST = { events: "jsonb", items: "jsonb", seen_reset: "bigint", p_install: "uuid", p_token: "text", p_walks: "uuid[]", p_saved: "boolean" };
const SETOF = new Set(["put_profile_items"]);
const plain = v => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? Number(x) : x)));
function postgrest(session) {
  const client = { session, log: [], before: null, drop: null };
  async function run(what, sql, params, shape) {
    await client.before?.(what);
    let r;
    try { r = await asSession(session, sql, params); } catch (e) {
      client.log.push({ what, error: e.message });
      return { data: null, error: { message: e.message, code: e.code }, status: e.code === "42501" ? 403 : 400 };
    }
    const data = shape(plain(r.rows));
    client.log.push({ what, outcomes: what === "put_profile_items" ? data.map(x => x.outcome) : undefined });
    if (client.drop === what) { client.drop = null; return { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 }; }   // it ran; the answer was lost
    return { data, error: null, status: 200 };
  }
  client.rpc = (name, args = {}) => {
    const keys = Object.keys(args);
    const params = keys.map(k => (args[k] == null ? null : CAST[k] === "jsonb" ? JSON.stringify(args[k]) : CAST[k] === "uuid[]" ? `{${args[k].join(",")}}` : args[k]));
    const call = `public.${name}(${keys.map((k, i) => `${k} => $${i + 1}::${CAST[k]}`).join(", ")})`;
    // like supabase-js: a builder that runs when awaited and has only then (P5-1)
    return { then: (res, rej) => run(name, SETOF.has(name) ? `select * from ${call}` : `select ${call} as r`, params, rows => (SETOF.has(name) ? rows : rows[0]?.r ?? null)).then(res, rej) };
  };
  client.from = table => {
    const q = { where: [], params: [], order: "", limit: "" };
    const b = {
      select: cols => ((q.cols = cols), b),
      eq: (c, v) => (q.params.push(v), q.where.push(`${c} = $${q.params.length}`), b),
      gt: (c, v) => (q.params.push(v), q.where.push(`${c} > $${q.params.length}`), b),
      order: (c, { ascending = true } = {}) => ((q.order = ` order by ${c} ${ascending ? "asc" : "desc"}`), b),
      limit: n => ((q.limit = ` limit ${Number(n)}`), b),
      maybeSingle: () => ((q.single = true), b),
      upsert: (rows, { onConflict, ignoreDuplicates }) => ((q.upsert = { rows, onConflict, ignoreDuplicates }), b),
      then(resolve, reject) {
        if (q.upsert) {
          const cols = Object.keys(q.upsert.rows[0]).join(", ");
          if (!q.upsert.ignoreDuplicates) throw new Error("the device only upserts with ignoreDuplicates");
          return run(table, `insert into public.${table} (${cols}) select ${cols} from jsonb_populate_recordset(null::public.${table}, $1::jsonb)
            on conflict (${q.upsert.onConflict}) do nothing`, [JSON.stringify(q.upsert.rows)], () => null).then(resolve, reject);
        }
        const where = q.where.length ? ` where ${q.where.join(" and ")}` : "";
        return run(table, `select ${q.cols} from public.${table}${where}${q.order}${q.limit}`, q.params, rows => (q.single ? rows[0] ?? null : rows)).then(resolve, reject);
      },
    };
    return b;
  };
  client.storage = { from: bucket => ({ remove: paths => run("storage.remove",
    `delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name`, [bucket, `{${paths.map(p => `"${p}"`).join(",")}}`], rows => rows) }) };
  return client;
}

const quiet = { set: () => 0, clear: () => {} };   // cycles run when a test says so
// skew: this phone's clock reads that many ms behind. serverOffset null: the browser can't read Date (Op 29)
function device(session, { owner = session.user, storage = memoryStorage(), skew = 0, hooks = {}, flushers = [], install = uuid() } = {}) {
  const client = postgrest(session);
  const now = () => Date.now() - skew;
  const store = createItemStore({ owner, storage, now });
  const sync = createSync({ client, owner, uid: session.user, store, install, hooks, flushers, now, timers: quiet, locks: null, online: () => true, win: null, doc: null, serverOffset: () => null });
  const keys = () => store.entries().filter(([, r]) => !r.d).map(([k]) => k).sort();
  const puts = () => client.log.filter(l => l.what === "put_profile_items").map(l => l.outcomes ?? l.error);
  return { client, store, sync, session, storage, keys, puts, value: k => store.get(k)?.v };
}
const account = async () => ({ user: await newUser(), anonymous: false });
const rows = async uid => (await db.query(`select key, value, deleted, version from public.profile_items where user_id = $1 order by key`, [uid])).rows;
const liveKeys = async uid => (await rows(uid)).filter(r => !r.deleted).map(r => r.key);
const serverValue = async (uid, key) => (await rows(uid)).find(r => r.key === key)?.value;
const walk = extra => ({ status: "completed", walkId: "esplanade", title: "Esplanade", ...extra });
// A write and a delete in the same millisecond tie, and a tie keeps the item (the product's >=: a memory is never lost to
// a clock that can't order them). A test that means "before the delete" waits past a coarse clock's tick (QA N1: 25 ms).
const apart = () => new Promise(r => setTimeout(r, 30));

// ---- T1: different items -----------------------------------------------------------------------------------------------
{
  const s = await account();
  const a = device(s), b = device(s);
  a.store.write("fav:a", { value: {} });
  b.store.write("fav:b", { value: {} });
  await a.sync.syncOnce(); await b.sync.syncOnce(); await a.sync.syncOnce();
  ok("T1: two devices save different items at once; both land, both devices see both, both say synced",
    eq(a.keys(), ["fav:a", "fav:b"]) && eq(b.keys(), ["fav:a", "fav:b"]) && eq(await liveKeys(s.user), ["fav:a", "fav:b"])
    && a.sync.state() === "synced" && b.sync.state() === "synced", JSON.stringify([a.keys(), b.keys(), a.puts(), b.puts()]));

  // the walk log: queued twice, one row; sent again, still one (L10)
  const sid = uuid();
  for (let i = 0; i < 2; i++) a.sync.walkEvent({ session_id: sid, walk_id: "esplanade", kind: "started", source: "premade", origin: "catalogue" });
  await a.sync.syncOnce();
  b.sync.walkEvent({ session_id: sid, walk_id: "esplanade", kind: "started", source: "premade", origin: "catalogue" });
  await b.sync.syncOnce();
  const logged = (await db.query(`select count(*)::int n from public.walk_events where user_id = $1 and session_id = $2`, [s.user, sid])).rows[0].n;
  ok("the walk log: queued, sent with the cycle, one row per walk and kind however often it's sent (L10)",
    logged === 1 && a.storage.getItem(`rt2:${s.user}:walkq`) === null && b.storage.getItem(`rt2:${s.user}:walkq`) === null, `rows ${logged}`);
}

// ---- T1/D6, T2: the same item ------------------------------------------------------------------------------------------
{
  const s = await account();
  const a = device(s), b = device(s);
  a.store.write("plan:x", { value: { walkId: "x", day: "2026-12-24", with: null } });
  await a.sync.syncOnce(); await b.sync.syncOnce();
  a.store.write("plan:x", { value: { ...a.value("plan:x"), day: "2026-12-26" } });
  b.store.write("plan:x", { value: { ...b.value("plan:x"), with: "friends" } });
  await a.sync.syncOnce(); await b.sync.syncOnce(); await a.sync.syncOnce();
  const want = { walkId: "x", day: "2026-12-26", with: "friends" };
  ok("T1/D6: the same plan edited on two phones (day here, company there) keeps both edits, on both phones and the server",
    eq(a.value("plan:x"), want) && eq(b.value("plan:x"), want) && eq(await serverValue(s.user, "plan:x"), want),
    JSON.stringify([a.value("plan:x"), b.value("plan:x"), await serverValue(s.user, "plan:x")]));

  // T2: another phone writes between this phone's pull and its push, so the push meets a stale base
  let once = true;
  b.client.before = async what => {
    if (what !== "put_profile_items" || !once) return;
    once = false;
    a.store.write("plan:x", { value: { ...a.value("plan:x"), day: "2026-12-28" } });
    await a.sync.syncOnce();
  };
  b.store.write("plan:x", { value: { ...b.value("plan:x"), with: "family" } });
  await b.sync.syncOnce(); await a.sync.syncOnce();
  const want2 = { walkId: "x", day: "2026-12-28", with: "family" };
  ok("T2: a stale phone's write can't overwrite: it gets a conflict with the server's row, merges once, and lands",
    eq(b.puts().slice(-2), [["conflict"], ["applied"]]) && eq(a.value("plan:x"), want2) && eq(b.value("plan:x"), want2) && eq(await serverValue(s.user, "plan:x"), want2),
    JSON.stringify([b.puts(), a.value("plan:x"), b.value("plan:x")]));
}

// ---- T4, T4b, T3, T3b ------------------------------------------------------------------------------------------------------
{
  const s = await account();
  const gone = [];
  const a = device(s), b = device(s, { hooks: { memoriesGone: keys => gone.push(...keys) } });
  a.store.write("walk:w", { value: walk({ visited: [] }) });
  await a.sync.syncOnce(); await b.sync.syncOnce();
  a.store.write("walk:w", { deleted: true });
  await a.sync.syncOnce();
  b.store.write("walk:w", { value: { ...b.value("walk:w"), visited: ["s1"] } });
  b.store.write("memory:m", { value: { walk: "walk:w", type: "note", note: "hi" } });
  await b.sync.syncOnce();
  const server = await rows(s.user);
  ok("T4: delete beats an edit on another phone, and a memory made under the deleted walk is refused and dropped there",
    b.store.get("walk:w")?.d === true && b.store.get("memory:m") === null && eq(gone, ["memory:m"])
    && server.find(r => r.key === "walk:w")?.deleted === true && !server.some(r => r.key === "memory:m") && eq(b.puts().at(-1), ["parent_deleted"]),
    JSON.stringify([b.store.get("walk:w"), b.puts(), server.map(r => r.key)]));

  a.store.write("fav:z", { value: {} });
  await a.sync.syncOnce(); await b.sync.syncOnce();
  a.store.write("fav:z", { deleted: true });
  await a.sync.syncOnce(); await b.sync.syncOnce();
  const offOnB = b.store.get("fav:z")?.d;
  b.store.write("fav:z", { value: {} });
  await b.sync.syncOnce(); await a.sync.syncOnce();
  ok("T4b: hearting again after a synced un-heart lands, on the server and the other phone",
    offOnB === true && a.store.get("fav:z")?.d === false && (await liveKeys(s.user)).includes("fav:z"), JSON.stringify(a.store.get("fav:z")));

  a.store.write("list:list:l", { value: { name: "Rainy days", createdAt: "2026-12-01T00:00:00Z" } });
  await a.sync.syncOnce(); await b.sync.syncOnce();
  a.store.write("member:list:l|north-end", { value: { list: "list:l", walk: "north-end" } });
  b.store.write("member:list:l|seaport", { value: { list: "list:l", walk: "seaport" } });
  await a.sync.syncOnce(); await b.sync.syncOnce(); await a.sync.syncOnce();
  const listed = d => d.store.load().view.lists[0]?.walkIds.slice().sort();
  ok("T3: a list edited on two phones keeps both additions",
    eq(listed(a), ["north-end", "seaport"]) && eq(listed(b), ["north-end", "seaport"]), JSON.stringify([listed(a), listed(b)]));

  a.store.write("walk:s", { value: walk({ status: "in_progress", visited: [] }) });
  await a.sync.syncOnce(); await b.sync.syncOnce();
  a.store.write("walk:s", { value: { ...a.value("walk:s"), visited: ["p"] } });
  b.store.write("walk:s", { value: { ...b.value("walk:s"), visited: ["q"] } });
  await a.sync.syncOnce(); await b.sync.syncOnce(); await a.sync.syncOnce();
  const visited = d => d.value("walk:s").visited.slice().sort();
  ok("T3b: one walk on two phones arriving at different stops: the stops merge",
    eq(visited(a), ["p", "q"]) && eq(visited(b), ["p", "q"]) && eq((await serverValue(s.user, "walk:s")).visited.slice().sort(), ["p", "q"]));
}

// ---- T10: the answer is lost --------------------------------------------------------------------------------------------
{
  const s = await account();
  const a = device(s);
  a.store.write("fav:q", { value: {} });
  a.client.drop = "put_profile_items";
  await a.sync.syncOnce();
  const offline = a.sync.state();
  const v1 = (await rows(s.user)).find(r => r.key === "fav:q")?.version;
  await a.sync.syncOnce();
  a.store.write("plan:p", { value: { walkId: "p", day: "2026-12-24" } });
  await a.sync.syncOnce();
  a.store.write("plan:p", { value: { walkId: "p", day: "2026-12-25" } });
  a.client.drop = "put_profile_items";
  await a.sync.syncOnce(); await a.sync.syncOnce();
  const items = (await rows(s.user)).filter(r => r.key === "fav:q");
  ok("T10: a create and an update whose answers were lost converge on the retry, with no second row and nothing resent",
    offline === "offline" && items.length === 1 && items[0].version === v1 && a.store.get("fav:q").dirty === false
    && a.value("plan:p").day === "2026-12-25" && a.store.get("plan:p").dirty === false && a.sync.state() === "synced"
    && a.puts().length === 3, JSON.stringify([offline, items, a.puts()]));
}

// ---- T12: refused items --------------------------------------------------------------------------------------------------
{
  const s = await account();
  const a = device(s);
  const bytes = new Uint8Array(200_000);
  for (let i = 0; i < bytes.length; i += 65_536) webcrypto.getRandomValues(bytes.subarray(i, i + 65_536));
  a.store.write("event:big", { value: { blob: [...bytes].map(x => x.toString(16).padStart(2, "0")).join("") } });
  a.store.write("walk:odd", { value: { status: "wandering" } });
  a.store.write("fav:fine", { value: {} });
  await a.sync.syncOnce();
  const sentBefore = a.puts().length;
  await a.sync.syncOnce();
  ok("T12: an item over 128 KB and a walk with an unknown status are refused alone, kept here as rejected and never resent; the rest land",
    eq(await liveKeys(s.user), ["fav:fine"]) && Boolean(a.store.get("event:big").bad) && Boolean(a.store.get("walk:odd").bad)
    && a.sync.state() === "rejected" && a.sync.walkState("walk:odd") === "rejected" && a.puts().length === sentBefore,
    JSON.stringify([await liveKeys(s.user), a.puts(), a.store.get("walk:odd").bad]));
}

// ---- the pull pages --------------------------------------------------------------------------------------------------------
{
  const s = await account();
  const a = device(s), b = device(s);
  for (let i = 0; i < 600; i++) a.store.write(`fav:p${i}`, { value: {} });
  await a.sync.syncOnce(); await a.sync.syncOnce();
  await b.sync.syncOnce();
  const pulls = b.client.log.filter(l => l.what === "profile_items").length;
  ok("a new phone pulls 600 items in pages of 500 and holds them all; its cursor is the newest version",
    b.keys().length === 600 && pulls === 2 && b.store.meta().cursor === Math.max(...(await rows(s.user)).map(r => Number(r.version))),
    `${b.keys().length} items, ${pulls} pulls`);
}

// ---- §8: the delete, the race, and the phone that hears later ------------------------------------------------------------
{
  const s = await account();
  const resets = [];
  const a = device(s), c = device(s);
  const b = device(s, { install: "b", skew: 2 * 3_600_000, hooks: { onReset: r => resets.push(r) } });   // this phone's clock is 2 h slow
  a.store.write("walk:old", { value: walk({ startedAt: "2026-12-01T15:00:00Z" }) });
  a.store.write("fav:old", { value: {} });
  a.store.write("setting:avatarPath", { value: { v: "preset:fox" } });
  await a.sync.syncOnce();
  b.store.write("walk:going", { value: walk({ status: "in_progress", startedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(), device: "b" }) });
  await b.sync.syncOnce(); await c.sync.syncOnce(); await a.sync.syncOnce();
  const taught = b.store.meta().offset;   // from the put's server_now, less half the round trip
  const slow = ms => new Date(ms - 2 * 3_600_000).toISOString();
  b.store.write("walk:before", { value: walk({ startedAt: slow(Date.now() - 30 * 60_000) }) });   // b goes offline with it unsent; the delete comes next
  // a logged walk with a photo in the person's folder, and the walk log
  const act = (await asSession(s, `insert into public.activities (name, status) values ('Harbor loop', 'completed') returning id`)).rows[0].id;
  const path = `${s.user}/${act}/1-harbor.jpg`;
  await asSession(s, `insert into storage.objects (bucket_id, name) values ('activity-photos', $1)`, [path]);
  await asSession(s, `insert into public.activity_photos (activity_id, storage_path) values ($1, $2)`, [act, path]);
  await asSession(s, `insert into public.walk_events (session_id, walk_id, kind, source) values ($1, 'esplanade', 'finished', 'premade')`, [uuid()]);

  // phone c pushes just as phone a deletes: nothing of c's lands until c has heard the reset; what c made before the
  // delete goes with it, what it made after lands (c learned its clock from its earlier put; Date is hidden)
  let once = true;
  c.client.before = async what => {
    if (what !== "put_profile_items" || !once) return;
    once = false;
    await apart();   // fav:c was written before the delete: in an earlier millisecond than the reset, as the test means (N1)
    await a.sync.deleteHistory();
    await new Promise(r => setTimeout(r, 20));
    c.store.write("fav:late", { value: {} });
  };
  c.store.write("fav:c", { value: {} });
  await c.sync.syncOnce();
  const T = new Date((await db.query(`select updated_at from public.profile_items where user_id = $1 and key = 'reset:all'`, [s.user])).rows[0].updated_at).getTime();
  const afterDelete = await liveKeys(s.user);
  const left = (await db.query(`select (select count(*) from public.walk_events where user_id = $1) + (select count(*) from public.activities where user_id = $1)
    + (select count(*) from storage.objects where name = $2) + (select count(*) from public.file_deletions where user_id = $1) n`, [s.user, path])).rows[0].n;
  ok("§8.1: delete clears the server in one call, then this phone (settings stay), then the photo files at once (removed and confirmed)",
    eq(a.keys(), ["setting:avatarPath"]) && Number(left) === 0 && afterDelete.includes("reset:all") && !afterDelete.includes("walk:old"),
    JSON.stringify([a.keys(), Number(left), afterDelete]));
  const live = await liveKeys(s.user);
  ok("T5c: a phone pushing as the delete lands is refused whole (reset), hears the reset, drops what it made before it, then lands what it made after it",
    eq(c.puts(), [["reset"], ["applied"]]) && live.includes("fav:late") && !live.includes("fav:c") && eq(c.keys(), ["fav:late", "setting:avatarPath"]),
    JSON.stringify([c.puts(), c.keys(), live]));

  // phone b was offline through all of it, its clock 2 h slow; it made one walk before the delete and one after
  b.store.write("walk:after", { value: walk({ startedAt: slow(T + 60_000) }) });
  await b.sync.syncOnce();
  const server = await liveKeys(s.user);
  ok("§8.2: the phone that hears later drops what the server had and what it started before the delete; its walk in progress and a walk started after stay, even on a clock 2 h slow it learned from a put, not from Date (T5d, Op 29)",
    Math.abs(taught - 2 * 3_600_000) < 5_000 && eq(b.keys(), ["fav:late", "setting:avatarPath", "walk:after", "walk:going"])
    && ["walk:going", "walk:after"].every(k => server.includes(k)) && !server.includes("walk:before") && !server.includes("fav:old")
    && resets[0]?.T === T && b.store.meta().resetNotice === T,
    JSON.stringify([taught, b.keys(), server, resets[0]?.removed]));
}

// ---- §7.2: a guest signs in to an account that has walks ---------------------------------------------------------------
{
  const s = await account();
  const G = await newUser({ anonymous: true });
  const acct = device(s);
  acct.store.write("plan:p", { value: { walkId: "p", day: "2026-12-24", with: "family" } });
  acct.store.write("list:list:acc", { value: { name: "Rainy days", createdAt: "2026-11-01T00:00:00Z" } });
  acct.store.write("fav:seaport", { value: {} });
  await acct.sync.syncOnce();
  acct.store.write("fav:seaport", { deleted: true });
  await acct.sync.syncOnce();
  const guest = createItemStore({ owner: "guest", storage: acct.storage });   // the same browser
  const w1 = uuid(), w2 = uuid(), m1 = uuid();
  guest.write(`walk:${w1}`, { value: walk({ title: "One", completedAt: "2026-12-18T15:00:00Z" }) });
  guest.write(`memory:${m1}`, { value: { walk: `walk:${w1}`, type: "note", note: "the bakery" } });
  guest.write(`walk:${w2}`, { value: walk({ title: "Two", completedAt: "2026-12-19T15:00:00Z" }) });
  guest.write("plan:p", { value: { walkId: "p", day: "2026-12-26", with: null } });
  guest.write("fav:seaport", { value: {} });
  guest.write("fav:esplanade", { value: {} });
  guest.write("list:list:g", { value: { name: " rainy DAYS ", createdAt: "2026-12-05T00:00:00Z" } });
  guest.write("member:list:g|esplanade", { value: { list: "list:g", walk: "esplanade" } });
  const gs = { user: G, anonymous: true };
  for (const sid of [w1, w2]) await asSession(gs, `insert into public.walk_events (session_id, walk_id, kind, source) values ($1, 'esplanade', 'finished', 'premade')`, [sid]);
  const token = claimToken();
  const r = await addGuestWalks({ guestClient: postgrest(gs), client: acct.client, guest, account: acct.store, walks: [w1], saved: true, token });
  await acct.sync.syncOnce();
  const live = await liveKeys(s.user);
  const events = (await db.query(`select session_id::text sid, user_id::text uid from public.walk_events where session_id = any($1::uuid[])`, [`{${w1},${w2}}`])).rows;
  ok("§7.2 Add, one walk: its log moves on the server, it and its memory move here and land; the rest stays the guest's",
    eq(r.redeemed, { walk_events: 1, activities: 0, items: 0 }) && live.includes(`walk:${w1}`) && live.includes(`memory:${m1}`) && !live.includes(`walk:${w2}`)
    && events.find(e => e.sid === w1)?.uid === s.user && events.find(e => e.sid === w2)?.uid === G && eq(guest.entries().map(([k]) => k), [`walk:${w2}`]),
    JSON.stringify([r, live, events, guest.entries().map(([k]) => k)]));
  ok("§7.2 clashes (F11): the account's plan stays, hearts union, a same-name list merges and the guest's list isn't written",
    eq((await serverValue(s.user, "plan:p")), { walkId: "p", day: "2026-12-24", with: "family" }) && live.includes("fav:seaport") && live.includes("fav:esplanade")
    && live.includes("member:list:acc|esplanade") && !live.includes("list:list:g") && acct.sync.state() === "synced",
    JSON.stringify(live));
  acct.store.setMeta({ claim: { token, walks: [w1], saved: true } });
  const retried = await redeemPending({ client: acct.client, store: acct.store, guest });
  const again = await addGuestWalks({ guestClient: postgrest(gs), client: acct.client, guest, account: acct.store, walks: [w1], saved: true });
  ok("§7.2 retries: the same code again is a no-op ({already: true}); a second Add moves nothing",
    eq(retried, { moved: 0, redeemed: { already: true } }) && again.moved === 0 && eq(again.redeemed, { walk_events: 0, activities: 0, items: 0 }), JSON.stringify([retried, again]));
}

// ---- P6-2: Add tapped twice. PGlite has one connection, so the calls run whole, in the order two connections would commit them:
// begin t1, begin t2 (which replaces t1), redeem t1 (refused), redeem t2
for (const dropped of [false, true]) {
  const s = await account();
  const G = await newUser({ anonymous: true }), gs = { user: G, anonymous: true };
  const acct = device(s);
  const guest = createItemStore({ owner: "guest", storage: acct.storage });
  const w = uuid();
  guest.write(`walk:${w}`, { value: walk({ completedAt: "2026-12-18T15:00:00Z" }) });
  await asSession(gs, `insert into public.walk_events (session_id, walk_id, kind, source) values ($1, 'esplanade', 'finished', 'premade')`, [w]);
  const guestClient = postgrest(gs), real = { guest: guestClient.rpc, account: acct.client.rpc };
  let chain = Promise.resolve(), redeems = 0;
  const serial = rpc => (name, args) => ({ then: (res, rej) => {
    const p = chain.then(() => (name === "redeem_guest_claim" && ++redeems === 2 && dropped ? { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 } : rpc(name, args)));
    chain = p.catch(() => {});
    return p.then(res, rej);
  } });
  guestClient.rpc = serial(real.guest); acct.client.rpc = serial(real.account);
  const add = () => addGuestWalks({ guestClient, client: acct.client, guest, account: acct.store });
  const [first, second] = await Promise.all([add(), add()]);
  const { claim, claimNotice } = acct.store.meta();
  if (!dropped) {
    ok("P6-2: two taps on Add: the first code is refused, the second brings the walks, and no refusal line is left",
      /expired/.test(first.error ?? "") && second.moved === 1 && claim === null && claimNotice === null && guest.entries().length === 0, JSON.stringify([first, second, claim, claimNotice]));
    continue;
  }
  const waiting = Boolean(claim);
  acct.client.rpc = real.account;
  const later = await redeemPending({ client: acct.client, store: acct.store, guest });
  ok("P6-2: the second tap's redeem lost at the network: the first's refusal leaves its claim pending and says nothing; the next sync brings the walks",
    /expired/.test(first.error ?? "") && eq(second, { moved: 0, redeemed: null }) && waiting && claimNotice === null && later?.moved === 1 && acct.store.meta().claim === null
    && guest.entries().length === 0, JSON.stringify([first, second, claim, claimNotice, later]));
}

// ---- P7-1: "Delete my walk history" while an Add is still waiting -------------------------------------------------------
// redeem: what happened to the Add's own redeem ("lost": it landed, the answer didn't; "unsent": it never got there)
async function waitingAdd(redeem, { before } = {}) {
  const s = await account();
  const G = await newUser({ anonymous: true }), gs = { user: G, anonymous: true };
  const storage = memoryStorage(), guest = createItemStore({ owner: "guest", storage });
  const w = uuid(), key = `walk:${w}`;
  guest.write(key, { value: walk({ startedAt: "2026-12-18T14:00:00Z", completedAt: "2026-12-18T15:00:00Z" }) });
  await asSession(gs, `insert into public.walk_events (session_id, walk_id, kind, source) values ($1, 'esplanade', 'finished', 'premade')`, [w]);
  const laptop = device(s), phone = device(s, { storage, flushers: [() => redeemPending({ client: phone.client, store: phone.store, guest })] });
  phone.store.write("fav:seen", { value: {} });
  await phone.sync.syncOnce();
  if (before) { await before(laptop); await apart(); }   // the delete before the Add, by the clock too (V-5)
  const real = phone.client.rpc;
  phone.client.rpc = (name, args) => (name !== "redeem_guest_claim" ? real(name, args) : { then: (res, rej) => (async () => {
    if (redeem === "lost") await real(name, args);
    return { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 };
  })().then(res, rej) });
  const add = () => addGuestWalks({ guestClient: postgrest(gs), client: phone.client, guest, account: phone.store });
  const added = await add();
  phone.client.rpc = real;
  await apart();   // the Add before any delete that follows, by the clock too (N1)
  const now = async () => ({ onAccount: (await liveKeys(s.user)).includes(key), onPhone: Boolean(phone.store.get(key)), guest: guest.entries().length, claim: phone.store.meta().claim ?? null,
    log: (await db.query(`select count(*)::int n from public.walk_events where user_id = $1`, [s.user])).rows[0].n });
  return { phone, laptop, add, added, now };
}
for (const redeem of ["lost", "unsent"]) for (const where of ["laptop", "phone"]) {
  const t = await waitingAdd(redeem);
  await t[where].sync.deleteHistory();
  await t.phone.sync.syncOnce(); await t.phone.sync.syncOnce();
  const after = await t.now(), again = await t.add();
  ok(`P7-1: a delete on ${where === "phone" ? "the same phone" : "another device"} cancels an Add still waiting (its redeem ${redeem}): nothing comes back, the walk stays the guest's and can be added again`,
    eq(t.added, { moved: 0, redeemed: null }) && eq(after, { onAccount: false, onPhone: false, guest: 1, claim: null, log: 0 }) && again.moved === 1, JSON.stringify([t.added, after, again]));
}
{
  const t = await waitingAdd("unsent", { before: laptop => laptop.sync.deleteHistory() });   // the phone hasn't heard it when Add is tapped
  const waiting = Boolean(t.phone.store.meta().claim);
  await t.phone.sync.syncOnce(); await t.phone.sync.syncOnce();
  const after = await t.now();
  ok("P7-1: an Add tapped after the delete still lands, though this phone hears of the delete only later (it counts from the Add, P6-5)",
    waiting && eq(after, { onAccount: true, onPhone: true, guest: 0, claim: null, log: 1 }), JSON.stringify([waiting, after]));
}
{
  const t = await waitingAdd("unsent");
  const real = t.phone.client.rpc;
  t.phone.client.rpc = (name, args) => (name !== "redeem_guest_claim" ? real(name, args)
    : { then: (res, rej) => real(name, args).then(async r => { await t.phone.sync.deleteHistory(); return r; }).then(res, rej) });
  await t.phone.sync.syncOnce();
  t.phone.client.rpc = real;
  await t.phone.sync.syncOnce();
  const after = await t.now();
  ok("P7-1: the delete lands while the redeem's answer is on its way: the walk still isn't brought here",
    eq(after, { onAccount: false, onPhone: false, guest: 1, claim: null, log: 0 }), JSON.stringify(after));
}

// ---- §7.1: a new account keeps the guest's user id -----------------------------------------------------------------------
{
  const G = await newUser({ anonymous: true });
  const session = { user: G, anonymous: true };
  const browser = memoryStorage();
  const guest = createItemStore({ owner: "guest", storage: browser });
  const w = uuid();
  guest.write(`walk:${w}`, { value: walk({ title: "First walk" }) });
  guest.write("fav:esplanade", { value: {} });
  await asSession(session, `insert into public.walk_events (session_id, walk_id, kind, source) values ($1, 'esplanade', 'finished', 'premade')`, [w]);
  const acct = device(session, { storage: browser });   // the namespace for the same id
  acct.client.auth = { refreshSession: async () => {
    session.anonymous = (await db.query(`select is_anonymous from auth.users where id = $1`, [G])).rows[0].is_anonymous;   // the new token's claim
    return { data: { user: { id: G, is_anonymous: session.anonymous } }, error: null };
  } };
  acct.store.write("fav:early", { value: {} });
  await acct.sync.syncOnce();
  const refused = acct.client.log.find(l => l.what === "put_profile_items")?.error ?? "";
  const waiting = await finishUpgrade({ client: acct.client, storage: browser, guest, account: acct.store });
  await db.query(`update auth.users set is_anonymous = false, email = 'new@example.invalid' where id = $1`, [G]);   // the email was confirmed
  const stale = { ...session };   // a token from before the refresh still says anonymous
  const done = await finishUpgrade({ client: acct.client, storage: browser, guest, account: acct.store });
  await acct.sync.syncOnce();
  const ownEvents = (await db.query(`select count(*)::int n from public.walk_events where user_id = $1`, [G])).rows[0].n;
  ok("§7.1: a guest's token is refused until the session is refreshed; once confirmed, the guest's walks land under the same user id, and its walk log never moves",
    /Guests keep their walks/.test(refused) && waiting.ready === false && stale.anonymous === true && done.ready === true && done.userId === G
    && eq(await liveKeys(G), ["fav:early", "fav:esplanade", `walk:${w}`]) && ownEvents === 1 && guest.entries().length === 0,
    JSON.stringify([refused, waiting, done, await liveKeys(G), ownEvents]));
}

// ---- §6: the import ---------------------------------------------------------------------------------------------------------
{
  const s = await account();
  const id = i => `5d1c0000-0000-4000-8000-${String(i).padStart(12, "0")}`;
  const backup = {
    completions: [1, 2, 3].map(i => ({ id: id(i), walkId: i === 3 ? `logged:${id(9)}` : "esplanade", title: `Walk ${i}`, completedAt: `2026-12-0${i}T15:00:00.000Z` })),
    customWalks: [{ id: `custom:${id(20)}`, title: "Mine" }], favorites: ["x", "y"], ranking: ["esplanade", "seaport"],
    plans: [{ walkId: "esplanade", day: "2026-12-24", with: "friends" }], lists: [{ id: `list:${id(30)}`, name: "Rainy", walkIds: ["x"], createdAt: "2026-12-01" }],
    taste: { off: ["Food"], notFor: ["seaport"] }, myEvents: [{ id: id(40), name: "Gig" }], removed: ["notfor:back-bay"], avatarPath: "preset:fox",
  };
  await db.query(`insert into public.profile_state (user_id, data) values ($1, $2)`, [s.user, JSON.stringify(backup)]);
  const a = device(s);
  a.storage.setItem(LEGACY_KEY, JSON.stringify({ owner: s.user, completions: [{ id: id(4), walkId: "north-end", title: "Walk 4", completedAt: "2026-12-04T15:00:00.000Z" }, ...backup.completions], favorites: ["z", "x", "y"] }));
  const written = await importLegacy({ store: a.store, client: a.client, uid: s.user });
  await a.sync.syncOnce();
  const confirmed = confirmImport({ store: a.store });
  const missing = (await db.query(`
    with s as (select user_id, data from public.profile_state where user_id = $1),
    legacy as (
      select user_id, 'walk:' || (c ->> 'id') k from s, jsonb_array_elements(coalesce(data -> 'completions', '[]')) c
      union all select user_id, 'custom:' || (w ->> 'id') from s, jsonb_array_elements(coalesce(data -> 'customWalks', '[]')) w
      union all select user_id, 'fav:' || (f #>> '{}') from s, jsonb_array_elements(coalesce(data -> 'favorites', '[]')) f
      union all select user_id, 'plan:' || (p ->> 'walkId') from s, jsonb_array_elements(coalesce(data -> 'plans', '[]')) p
      union all select user_id, 'list:' || (l ->> 'id') from s, jsonb_array_elements(coalesce(data -> 'lists', '[]')) l
      union all select user_id, 'member:' || (l ->> 'id') || '|' || (m #>> '{}') from s, jsonb_array_elements(coalesce(data -> 'lists', '[]')) l, jsonb_array_elements(coalesce(l -> 'walkIds', '[]')) m
      union all select user_id, 'taste:' || (t #>> '{}') from s, jsonb_array_elements(coalesce(data #> '{taste,off}', '[]')) t
      union all select user_id, 'notfor:' || (t #>> '{}') from s, jsonb_array_elements(coalesce(data #> '{taste,notFor}', '[]')) t
      union all select user_id, 'event:' || (e ->> 'id') from s, jsonb_array_elements(coalesce(data -> 'myEvents', '[]')) e
      union all select user_id, 'ranking:all' from s where jsonb_array_length(coalesce(data -> 'ranking', '[]')) > 0
      union all select user_id, 'setting:' || k from s, jsonb_object_keys(data) k
        where k not in ('completions','customWalks','favorites','ranking','plans','lists','taste','myEvents','removed','resetAt','name','owner'))
    select l.k from legacy l where not exists (select 1 from public.profile_items i where i.user_id = l.user_id and i.key = l.k)`, [s.user])).rows;
  const expected = explodeLegacy(backup).length + 2;   // plus this browser's walk 4 and favourite z
  const statuses = (await rows(s.user)).filter(r => kindOf(r.key) === "walk").map(r => r.value.status).sort();
  ok("§6: the backup row and this browser's copy import through the normal path; the zero-loss check finds nothing missing; the local key goes",
    written === expected && (await rows(s.user)).length === expected && missing.length === 0 && confirmed && a.storage.getItem(LEGACY_KEY) === null
    && a.store.meta().legacyImported === true && eq(statuses, ["completed", "completed", "completed", "logged"]),
    JSON.stringify([written, expected, (await rows(s.user)).length, missing, statuses]));

  // later the person un-hearts x; then another browser that still has the old copy opens the new build
  a.store.write("fav:x", { deleted: true });
  await a.sync.syncOnce();
  const other = device(s);
  other.storage.setItem(LEGACY_KEY, JSON.stringify({ owner: s.user, favorites: ["x"], completions: [] }));
  await importLegacy({ store: other.store, client: other.client, uid: s.user });
  await other.sync.syncOnce();
  ok("§6/O1: a second import never resurrects a deletion: its creates meet the server's rows and take them",
    (await rows(s.user)).find(r => r.key === "fav:x")?.deleted === true && other.store.get("fav:x")?.d === true && other.store.pending().length === 0,
    JSON.stringify([other.store.get("fav:x"), other.puts()]));
}

// ---- P4-2: the analytics queue and the delete, through the real log_events and forget_my_analytics --------------------
// A visitor keeps no erasure row (re-check M1), so only the device can keep its queue out: what's queued, and a batch
// already in flight when the person taps delete. The control runs the same steps without the hook.
async function visitorDeletes(withHook) {
  const install = uuid(), storage = memoryStorage();
  storage.setItem("rt2:install", install); storage.setItem("rt2:analytics:told", "1");
  let analytics, gate = null, day = bostonDay(new Date(Date.now() - 86_400_000));
  const visitor = device({ user: null }, { owner: "guest", install, hooks: withHook ? { forgetAnalytics: o => analytics.forgetQueued(o) } : {} });
  analytics = createAnalytics({ storage, enabled: () => true, today: () => day, session: async () => null, link: async () => {}, warn: () => {},
    send: async events => { await gate; const { data, error } = await visitor.client.rpc("log_events", { events }); if (error) throw new Error(error.message); return data; } });
  analytics.track("app_opened", { entry: "direct" });                       // yesterday
  day = bostonDay();
  analytics.track("walks_browsed", { surface: "list" });
  await analytics.flush();                                                  // both landed
  analytics.track("feed_opened"); analytics.track("app_opened", { entry: "direct" });
  let release;
  gate = new Promise(resolve => { release = resolve; });
  const flushing = analytics.flush();                                       // in flight when the person taps delete
  const deleting = visitor.sync.deleteHistory();
  for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
  release();
  await Promise.all([flushing, deleting]);
  await analytics.flush();
  return Number((await db.query(`select count(*) from public.analytics_events where install_id = $1`, [install])).rows[0].count);
}
{
  const left = await visitorDeletes(true), control = await visitorDeletes(false);
  ok("P4-2: after a visitor's \"Delete my walk history\", none of that browser's events are left, a batch in flight included (without the hook: 2 come back)",
    left === 0 && control === 2, JSON.stringify({ left, control }));
}
