// profile_items: the write path, the cursor, isolation, the walk record, reset and the guest claim (sync spec §3–§8).
import { boot, actor, fails, ok, ids, migrationSql } from "./pglite.mjs";

const { A, B, G, H } = ids;
const db = await boot();
const again = await fails(() => db.exec(migrationSql("_profile_items.sql")));
ok("the profile_items migration applies again unchanged (idempotent)", again === null, again ?? "");
const as = actor(db);
const put = (user, items, seen = 0) => as(user, `select * from public.put_profile_items($1::jsonb, $2)`, [JSON.stringify(items), seen]).then(r => r.rows);
const pull = (user, cursor = 0) => as(user, `select key, value, deleted, version from public.profile_items where version > $1 order by version`, [cursor]).then(r => r.rows);
const one = rows => rows[0];
// Guests don't sync (decision 9), so the claim tests seed the items a guest would hold if SYNC_GUESTS were on
const seedItems = (user, items) => db.query(`insert into public.profile_items (user_id, key, kind, value)
  select $1, x.key, split_part(x.key, ':', 1), x.value from jsonb_to_recordset($2::jsonb) as x(key text, value jsonb)`, [user, JSON.stringify(items)]);

// --- P5-5: visited and skipped must be lists, or a device merging them would stall ---------------------------------
{
  const bad = await put(A, [{ key: "walk:p55-null", value: { status: "completed", visited: null } }, { key: "walk:p55-text", value: { skipped: "a" } },
    { key: "walk:p55-ok", value: { status: "completed", visited: ["a"], skipped: [] } }, { key: "walk:p55-none", value: { status: "completed" } }]);
  ok("P5-5: put refuses a visited or skipped that isn't a list (invalid); lists, or neither, land",
    bad.map(x => x.outcome).join() === "invalid,invalid,applied,applied", JSON.stringify(bad));
}

// --- create, retry, update, stale base ---------------------------------------------------------------------------
let r = one(await put(A, [{ key: "fav:esplanade", value: {} }]));
ok("create with no base lands", r.outcome === "applied" && Number(r.item_version) > 0, JSON.stringify(r));
const v1 = Number(r.item_version);
r = one(await put(A, [{ key: "fav:esplanade", value: {} }]));
ok("a retried create (ack lost) is a conflict carrying the server row, so the device can see it already landed",
  r.outcome === "conflict" && Number(r.item_version) === v1 && JSON.stringify(r.item_value) === "{}", JSON.stringify(r));
r = one(await put(A, [{ key: "fav:esplanade", deleted: true, base: v1 }]));
const v2 = Number(r.item_version);
ok("un-heart (delete) with the current base lands; version increases", r.outcome === "applied" && v2 > v1 && r.item_deleted === true);
const tomb = (await db.query(`select value, deleted from public.profile_items where user_id = $1 and key = 'fav:esplanade'`, [A])).rows[0];
ok("a deleted row keeps no content (value is null)", tomb.value === null && tomb.deleted === true);
r = one(await put(A, [{ key: "fav:esplanade", value: {}, base: v2 }]));
ok("D2/L3: heart again after a synced un-heart lands (re-add after delete)", r.outcome === "applied" && r.item_deleted === false);
const v3 = Number(r.item_version);
r = one(await put(A, [{ key: "fav:esplanade", deleted: true, base: v1 }]));
ok("stale device (base v1) can't overwrite: conflict returns the server's current row",
  r.outcome === "conflict" && Number(r.item_version) === v3 && r.item_deleted === false, JSON.stringify(r));

// --- simultaneous saves, T1 at the SQL level ----------------------------------------------------------------------
await put(A, [{ key: "list:L1", value: { name: "Rainy days" } }]);
const base = Number((await pull(A)).find(x => x.key === "list:L1").version);
const p1 = one(await put(A, [{ key: "list:L1", value: { name: "Rainy" }, base }]));
const p2 = one(await put(A, [{ key: "list:L1", value: { name: "Rain days" }, base }]));
ok("two devices from the same base: first lands, second gets a conflict with the first's value (nothing silently lost)",
  p1.outcome === "applied" && p2.outcome === "conflict" && p2.item_value.name === "Rainy");
const m = await put(A, [{ key: "member:list:L1|wA", value: { list: "list:L1", walk: "wA" } }]);
const m2 = await put(A, [{ key: "member:list:L1|wB", value: { list: "list:L1", walk: "wB" } }]);
const members = (await pull(A)).filter(x => x.key.startsWith("member:list:L1|") && !x.deleted).length;
ok("D7/L4: two phones adding different walks to one list both survive (one row per member)",
  m[0].outcome === "applied" && m2[0].outcome === "applied" && members === 2);

// --- versions, cursor, server authority ------------------------------------------------------------------------------
const dIns = await fails(() => as(A, `insert into public.profile_items (key, kind, value, version) values ('fav:x', 'fav', '{}', 999999999)`));
const dUpd = await fails(() => as(A, `update public.profile_items set value = '{"name":"blind"}' where key = 'list:L1'`));
const dDel = await fails(() => as(A, `delete from public.profile_items where key = 'list:L1'`));
ok("no side door: direct insert, blind update and hard delete by the owner are all refused", Boolean(dIns && dUpd && dDel), `${dIns} / ${dUpd} / ${dDel}`);
await put(A, [{ key: "fav:x", value: {}, version: 999999999 }]);
const forgedRow = (await db.query(`select version from public.profile_items where user_id = $1 and key = 'fav:x'`, [A])).rows[0];
ok("a client-supplied version is ignored: the server assigns it", Number(forgedRow.version) < 999999999, String(forgedRow?.version));
const all = await pull(A);
const versions = all.map(x => Number(x.version));
ok("pull is ordered by server version and strictly increasing", versions.every((v, i) => i === 0 || v > versions[i - 1]), versions.join(","));
const mid = versions[2];
const since = await pull(A, mid);
ok("incremental pull returns only rows after the cursor, tombstones included", since.length === all.length - 3 && since.every(x => Number(x.version) > mid));

// --- isolation (R1.8) ---------------------------------------------------------------------------------------------------
ok("B sees none of A's items", (await pull(B)).length === 0);
const bUpd = await as(B, `update public.profile_items set value = '{"x":1}' where user_id = $1 returning 1`, [A]);
ok("B's direct update of A's items touches 0 rows", bUpd.rows.length === 0);
const bIns = await fails(() => as(B, `insert into public.profile_items (user_id, key, kind, value) values ($1, 'fav:y', 'fav', '{}')`, [A]));
ok("B can't insert a row for A", Boolean(bIns), bIns ?? "");
r = one(await put(B, [{ key: "fav:esplanade", value: {}, base: v3 }]));
ok("B's put with A's key and version is B's own key: 'missing', A untouched", r.outcome === "missing");
const anonSel = await fails(() => as(null, `select * from public.profile_items`));
const anonPut = await fails(() => as(null, `select * from public.put_profile_items('[{"key":"fav:z","value":{}}]')`));
ok("anon has no SELECT and no EXECUTE", Boolean(anonSel) && Boolean(anonPut), `${anonSel} / ${anonPut}`);
const markerDirect = await fails(() => as(A, `insert into public.profile_items (key, kind, value) values ('reset:all', 'reset', '{}')`));
ok("a client can't write the reset marker directly", Boolean(markerDirect), markerDirect ?? "");

// --- validation -----------------------------------------------------------------------------------------------------------
const bad = await put(A, [
  { key: "walk:s1", value: { status: "finished" } },
  { key: "nonsense:1", value: {} },
  { key: "fav:big", value: { blob: "x".repeat(200000) } },
  { key: "reset:all", value: {} },
  { key: "walk:s2", value: { status: "in_progress", walkId: "esplanade" } },
]);
ok("invalid items are refused one by one ('invalid'), valid ones in the same batch land",
  bad.slice(0, 4).every(x => x.outcome === "invalid") && bad[4].outcome === "applied", bad.map(x => x.outcome).join(","));
const tooMany = await fails(() => put(A, Array.from({ length: 101 }, (_, i) => ({ key: `fav:n${i}`, value: {} }))));
ok("a batch over 100 items is refused whole", Boolean(tooMany), tooMany ?? "");
const nullValue = await put(A, [{ key: "fav:nv", value: null }]);
ok("a live item with no value is refused (deleted = no content, live = content)", nullValue[0].outcome === "invalid");
const statuses = await put(A, ["in_progress", "completed", "ended_early", "logged", "interrupted"].map(status => ({ key: `walk:st-${status}`, value: { status } })));
ok("a walk's status is in_progress, completed, ended_early or logged; 'interrupted' is refused (lead's decision, 19 Dec)",
  statuses.slice(0, 4).every(x => x.outcome === "applied") && statuses[4].outcome === "invalid", statuses.map(x => x.outcome).join(","));

// --- walk record (R7) and memories ----------------------------------------------------------------------------------------
const W = "walk:7b0c2a8e-0000-4000-8000-000000000001";
r = one(await put(A, [{ key: W, value: { status: "in_progress", walkId: "esplanade", stops: [{ id: "s1" }, { id: "s2" }, { id: "s3" }], visited: [], skipped: [] } }]));
let wv = Number(r.item_version);
r = one(await put(A, [{ key: W, value: { status: "in_progress", walkId: "esplanade", visited: ["s1"], skipped: [] }, base: wv }]));
wv = Number(r.item_version);
r = one(await put(A, [{ key: W, value: { status: "ended_early", walkId: "esplanade", visited: ["s1"], skipped: [], pick: "s1" }, base: wv }]));
ok("walk record: created at Start, updated at an arrival, closed as ended_early with its pick", r.outcome === "applied");
wv = Number(r.item_version);
const photo = one(await put(A, [{ key: "memory:p1", value: { walk: W, type: "photo", stored: "device", device: "install-1" } }]));
ok("a photo memory references its walk; the bytes stay on the device (only the fact is stored)", photo.outcome === "applied");
r = one(await put(A, [{ key: W, deleted: true, base: wv }]));
const late = one(await put(A, [{ key: "memory:p2", value: { walk: W, type: "photo", stored: "device" } }]));
ok("delete wins: a memory added by a stale device to a deleted walk is refused ('parent_deleted')", late.outcome === "parent_deleted");

// --- reset ("Delete my walk history") vs a device that hasn't heard ---------------------------------------------------------
await as(A, `insert into public.walk_events (session_id, walk_id, kind, source) values (gen_random_uuid(), 'esplanade', 'finished', 'premade')`);
await as(A, `insert into public.profile_state (data) values ('{"completions":[{"id":"x"}]}')`);
await put(A, [{ key: "setting:avatarPath", value: { v: "a/avatar.webp" } }]);
const before = (await pull(A)).length;
const marker = Number((await as(A, `select public.reset_walk_history() as m`)).rows[0].m);
const afterAll = await pull(A);
const kept = afterAll.filter(x => x.key === "setting:avatarPath");
ok("reset keeps settings (the avatar), as today's reset keeps avatarPath", kept.length === 1 && kept[0].value.v === "a/avatar.webp");
const afterRows = afterAll.filter(x => x.key !== "setting:avatarPath");
const ev = (await db.query(`select count(*)::int n from public.walk_events where user_id = $1`, [A])).rows[0].n;
const ps = (await db.query(`select count(*)::int n from public.profile_state where user_id = $1`, [A])).rows[0].n;
ok("reset deletes every walk-history item row (no tombstone list), the walk log and the legacy row; one marker remains",
  before > 5 && afterRows.length === 1 && afterRows[0].key === "reset:all" && Number(afterRows[0].version) === marker && ev === 0 && ps === 0,
  `${before} rows -> ${afterRows.length}; walk_events ${ev}; profile_state ${ps}`);
const staleCreate = await put(A, [{ key: "walk:offline-1", value: { status: "completed", walkId: "esplanade" } }], 0);
const leaked = (await db.query(`select count(*)::int n from public.profile_items where user_id = $1 and key = 'walk:offline-1'`, [A])).rows[0].n;
ok("D5/L2: a device that hasn't seen the reset writes nothing; it is told 'reset' with the marker version",
  staleCreate.length === 1 && staleCreate[0].outcome === "reset" && Number(staleCreate[0].item_version) === marker && leaked === 0);
const ackCreate = one(await put(A, [{ key: "walk:offline-1", value: { status: "completed", walkId: "esplanade" } }], marker));
ok("after acknowledging the reset, the device's kept walk lands (policy decided on the device)", ackCreate.outcome === "applied");
const marker2 = Number((await as(A, `select public.reset_walk_history() as m`)).rows[0].m);
ok("a second reset gets a newer marker", marker2 > marker);

// --- legacy row after the sync deploy (O1): the deploy's revoke, then old tabs can't write; the import can still read ---
const L = "00000000-0000-4000-8000-0000000000c1"; // an account of its own: it gets reset here
await db.query(`insert into auth.users (id, email) values ($1, 'l@example.invalid')`, [L]);
await as(L, `insert into public.profile_state (data) values ('{"completions":[{"id":"before-deploy"}]}')`);
await db.exec(`revoke insert, update on public.profile_state from authenticated`); // sync spec §11, the deploy step
const oldTab = await fails(() => as(L, `insert into public.profile_state (data) values ('{"completions":[]}') on conflict (user_id) do update set data = excluded.data`));
const imported = (await as(L, `select data -> 'completions' -> 0 ->> 'id' id from public.profile_state`)).rows[0]?.id;
await as(L, `select public.reset_walk_history()`);
const legacyLeft = (await db.query(`select count(*)::int n from public.profile_state where user_id = $1`, [L])).rows[0].n;
ok("after the deploy's revoke an old tab can't write the legacy row, the new build can still read it to import, and a reset still deletes it",
  /permission denied/.test(oldTab ?? "") && imported === "before-deploy" && legacyLeft === 0, `${oldTab}; read ${imported}; left ${legacyLeft}`);
await db.exec(`grant insert, update on public.profile_state to authenticated`); // the rollback, so later tests see today's grants

// --- guest -> existing account claim -----------------------------------------------------------------------------------------
await db.exec(`insert into storage.buckets (id, name) values ('activity-photos', 'activity-photos') on conflict do nothing`);
const gAct = (await as(G, `insert into public.activities (name, status) values ('Harbor loop', 'completed') returning id`)).rows[0].id;
await as(G, `insert into public.activities (name, status) values ('Sunday plan', 'planned')`);
await as(B, `insert into public.activities (name, status) values ('Sunday plan', 'planned')`);
const path = `${G}/${gAct}/p.jpg`;
await as(G, `insert into storage.objects (bucket_id, name) values ('activity-photos', $1)`, [path]);
await as(G, `insert into public.activity_photos (activity_id, storage_path) values ($1, $2)`, [gAct, path]);
await as(G, `insert into public.walk_events (session_id, walk_id, kind, source) values (gen_random_uuid(), 'esplanade', 'started', 'premade')`);
await seedItems(G, [{ key: "fav:castle-island", value: {} }]);
const bBefore = (await as(B, `select count(*)::int n from storage.objects where name = $1`, [path])).rows[0].n;
ok("before the claim, the account can't read the guest's photo (the L8 orphaning)", bBefore === 0);
const token = "ab".repeat(32);
const notGuest = await fails(() => as(B, `select public.begin_guest_claim($1)`, [token]));
ok("only a guest session can register a hand-over", Boolean(notGuest));
await as(G, `select public.begin_guest_claim($1)`, [token]);
const guestRedeem = await fails(() => as(H, `select public.redeem_guest_claim($1)`, [token]));
ok("a guest can't redeem (must be signed in to an account)", Boolean(guestRedeem));
const wrong = await fails(() => as(B, `select public.redeem_guest_claim($1)`, ["cd".repeat(32)]));
ok("a wrong code moves nothing", Boolean(wrong));
const moved = (await as(B, `select public.redeem_guest_claim($1) as j`, [token])).rows[0].j;
const again2 = (await as(B, `select public.redeem_guest_claim($1) as j`, [token])).rows[0].j;
const thief = await fails(() => as(A, `select public.redeem_guest_claim($1)`, [token]));
const bAfter = (await as(B, `select count(*)::int n from storage.objects where name = $1`, [path])).rows[0].n;
const bActs = (await as(B, `select name from public.activities order by name`)).rows.map(x => x.name);
const bPhotos = (await as(B, `select count(*)::int n from public.activity_photos`)).rows[0].n;
const bEvents = (await as(B, `select count(*)::int n from public.walk_events`)).rows[0].n;
const bItems = (await pull(B)).map(x => x.key);
const gLeft = (await db.query(`select (select count(*) from public.activities where user_id = $1) + (select count(*) from public.walk_events where user_id = $1) + (select count(*) from public.profile_items where user_id = $1) as n`, [G])).rows[0].n;
ok("claim moves walk_events, activities (+stops, photo rows) and items to the account",
  moved.walk_events === 1 && moved.activities === 2 && moved.items === 1 && bEvents === 1 && bPhotos === 1 && bItems.includes("fav:castle-island") && Number(gLeft) === 0,
  JSON.stringify(moved));
ok("after the claim the account reads the photo file left in the guest's folder (ownership, not folder)", bAfter === 1);
ok("a clashing planned name gets a suffix instead of failing the claim", bActs.length === 3 && bActs.some(n => /\(guest /.test(n)), bActs.join(" | "));
ok("redeeming twice by the same account is a no-op; another account can't redeem it", again2.already === true && Boolean(thief));
const oldToken = "ef".repeat(32);
await as(H, `select public.begin_guest_claim($1)`, [oldToken]);
const ttl = (await db.query(`select round(extract(epoch from expires_at - now()) / 3600) h from private.guest_claims where guest_id = $1`, [H])).rows[0].h;
await db.query(`update private.guest_claims set expires_at = now() - interval '1 second' where guest_id = $1`, [H]);
const expired = await fails(() => as(A, `select public.redeem_guest_claim($1)`, [oldToken]));
const hLeft = (await db.query(`select count(*)::int n from private.guest_claims where guest_id = $1 and claimed_by is null`, [H])).rows[0].n;
ok("a hand-over lasts 24 hours; an expired one moves nothing", Number(ttl) === 24 && Boolean(expired) && hLeft === 1, `${ttl} h; ${expired}`);
// P6-1: the redeem landed but its answer was lost, and the phone's retry comes after the 24 h expiry
await db.query(`update private.guest_claims set expires_at = now() - interval '1 hour' where token_hash = sha256(convert_to($1, 'UTF8'))`, [token]);
const lateRetry = await fails(() => as(B, `select public.redeem_guest_claim($1) as j`, [token]).then(x => { if (x.rows[0].j?.already !== true) throw new Error(JSON.stringify(x.rows[0].j)); }));
const lateThief = await fails(() => as(A, `select public.redeem_guest_claim($1)`, [token]));
ok("P6-1: the account that redeemed hears 'already' even after the expiry; another account still hears 'expired'",
  lateRetry === null && /expired/.test(lateThief ?? ""), `${lateRetry}; ${lateThief}`);
const gNow = (await as(H, `select count(*)::int n from storage.objects where name = $1`, [path])).rows[0].n;
ok("another guest still can't read the moved photo", gNow === 0);

// --- a chosen subset (the founder's 3B: see what would move, then choose) ------------------------------------------------
const s1 = "5e550000-0000-4000-8000-000000000001", s2 = "5e550000-0000-4000-8000-000000000002";
for (const sid of [s1, s2]) await as(H, `insert into public.walk_events (session_id, walk_id, kind, source) values ($1, 'esplanade', 'finished', 'premade')`, [sid]);
await as(H, `insert into public.activities (id, name, status) values ($1, 'Logged loop', 'completed')`, [s2]);
await as(H, `insert into public.activities (name, status) values ('Saved outing', 'planned')`);
await seedItems(H, [{ key: `walk:${s1}`, value: { status: "completed" } }, { key: `walk:${s2}`, value: { status: "logged" } },
  { key: "memory:m2", value: { walk: `walk:${s2}`, type: "photo", stored: "device" } }, { key: "fav:harbor", value: {} }]);
const subToken = "12".repeat(32);
await as(H, `select public.begin_guest_claim($1)`, [subToken]);
const sub = (await as(A, `select public.redeem_guest_claim($1, $2::uuid[], false) j`, [subToken, [s2]])).rows[0].j;
const hasA = (await db.query(`select
  (select string_agg(session_id::text, ',') from public.walk_events where user_id = $1 and session_id in ($3, $4)) a_events,
  (select string_agg(session_id::text, ',') from public.walk_events where user_id = $2) h_events,
  (select string_agg(name, ',' order by name) from public.activities where user_id = $2) h_acts,
  (select string_agg(key, ',' order by key) from public.profile_items where user_id = $1 and key in ($5, 'memory:m2', $6, 'fav:harbor')) a_items,
  (select string_agg(key, ',' order by key) from public.profile_items where user_id = $2) h_items`, [A, H, s1, s2, `walk:${s2}`, `walk:${s1}`])).rows[0];
const subAgain = (await as(A, `select public.redeem_guest_claim($1, $2::uuid[], false) j`, [subToken, [s1]])).rows[0].j;
ok("a chosen subset moves only that walk (its log, logged walk and memory); the rest stays with the guest; a second tap is a no-op",
  sub.walk_events === 1 && sub.activities === 1 && sub.items === 2 && hasA.a_events === s2 && hasA.h_events === s1
  && hasA.h_acts === "Saved outing" && hasA.a_items === `memory:m2,walk:${s2}` && hasA.h_items === `fav:harbor,walk:${s1}` && subAgain.already === true,
  JSON.stringify({ sub, ...hasA }));

// --- reset reaches logged walks, shares and files (the designer's 4A scope) ------------------------------------------------
const bAct = (await as(B, `insert into public.activities (name, status) values ('Fort Point', 'completed') returning id`)).rows[0].id;
const bPath = `${B}/${bAct}/q.jpg`;
await as(B, `insert into storage.objects (bucket_id, name) values ('activity-photos', $1)`, [bPath]);
await as(B, `insert into public.activity_photos (activity_id, storage_path) values ($1, $2)`, [bAct, bPath]);
const share = (await as(B, `insert into public.walk_shares (activity_id, source_key, title, stops) values ($1, 'c-1', 'Fort Point', '[{"name":"A","placeId":"p","point":[42.36,-71.06]}]') returning id`, [bAct])).rows[0].id;
const sPath = `${B}/${share}/s.jpg`;
await as(B, `insert into storage.objects (bucket_id, name) values ('share-photos', $1)`, [sPath]);
await db.query(`insert into storage.objects (bucket_id, name) values ('activity-photos', $1)`, [`${A}/x/a.jpg`]); // someone else's
await put(B, [{ key: "setting:avatarPath", value: { v: "b.webp" } }, { key: "walk:b1", value: { status: "completed" } }]);
const bMarker = Number((await as(B, `select public.reset_walk_history() m`)).rows[0].m);
const left = (await db.query(`select
  (select count(*) from public.activities where user_id = $1)::int acts,
  (select count(*) from public.activity_photos p join public.activities a on a.id = p.activity_id where a.user_id = $1)::int photo_rows,
  (select count(*) from public.walk_shares where owner = $1)::int shares,
  (select count(*) from public.walk_events where user_id = $1)::int events,
  (select string_agg(key, ',' order by key) from public.profile_items where user_id = $1) items`, [B])).rows[0];
const queued = (await as(B, `select bucket || ':' || split_part(path, '/', 3) f from public.file_deletions order by 1`)).rows.map(r => r.f);
ok("reset also deletes logged walks (with the claimed ones), their photo rows, shares and the walk log; settings and the marker stay",
  left.acts === 0 && left.photo_rows === 0 && left.shares === 0 && left.events === 0 && left.items === "reset:all,setting:avatarPath" && bMarker > 0,
  JSON.stringify(left));
ok("reset queues every photo file: own, claimed (in the guest's folder) and share photos; nobody else's",
  JSON.stringify(queued) === JSON.stringify(["activity-photos:p.jpg", "activity-photos:q.jpg", "share-photos:s.jpg"]), queued.join(", "));
const aSteal = await as(A, `delete from storage.objects where name in ($1, $2) returning 1`, [path, bPath]);
const bGone = await as(B, `delete from storage.objects where (bucket_id, name) in (select bucket, path from public.file_deletions) returning 1`);
const aKept = (await db.query(`select count(*)::int n from storage.objects where name = $1`, [`${A}/x/a.jpg`])).rows[0].n;
const waiting = (await as(B, `select public.confirm_file_deletions() n`)).rows[0].n;
ok("the person removes exactly their queued files (even in the guest's folder), others can't; confirming empties the queue",
  aSteal.rows.length === 0 && bGone.rows.length === 3 && aKept === 1 && waiting === 0, `others ${aSteal.rows.length}; removed ${bGone.rows.length}; waiting ${waiting}`);

