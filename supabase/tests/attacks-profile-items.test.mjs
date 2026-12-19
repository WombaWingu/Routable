// The independent review's attacks on the profile_items migration (docs/reviews/2026-12-19-p0-specs-review.md, F1, F2,
// F10), kept as negative tests: each was reproduced on Postgres 17.5 before its fix.
import { webcrypto, randomBytes } from "node:crypto";
import { boot, actor, fails, ok, ids } from "./pglite.mjs";

const { A, B, G, H } = ids;
const db = await boot();
const as = actor(db);
const uuid = () => webcrypto.randomUUID();
const put = (user, items, seen = 0) => as(user, `select * from public.put_profile_items($1::jsonb, $2)`, [JSON.stringify(items), seen]).then(r => r.rows);
const blob = n => randomBytes(n).toString("base64").slice(0, n); // incompressible, so stored size = sent size
const newAccount = async () => { const id = uuid(); await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@example.invalid`]); return id; };

// --- F1: a photo row can't point at another person's file ---------------------------------------------------------------
await db.exec(`insert into storage.buckets (id, name) values ('activity-photos', 'activity-photos'), ('share-photos', 'share-photos') on conflict do nothing`);
const actA = (await as(A, `insert into public.activities (name, status) values ('Fort Point', 'completed') returning id`)).rows[0].id;
const victim = [1, 2].map(n => `${A}/${actA}/${uuid()}-IMG_204${n}.jpg`); // the path lib/log-excursion.mjs builds
for (const path of victim) {
  await as(A, `insert into storage.objects (bucket_id, name) values ('activity-photos', $1)`, [path]);
  await as(A, `insert into public.activity_photos (activity_id, storage_path) values ($1, $2)`, [actA, path]);
}
const actH = (await as(H, `insert into public.activities (name, status) values ('mine', 'completed') returning id`)).rows[0].id;
const ownH = `${H}/${actH}/${uuid()}-mine.jpg`;
await as(H, `insert into storage.objects (bucket_id, name) values ('activity-photos', $1)`, [ownH]);
const ownRow = await fails(() => as(H, `insert into public.activity_photos (activity_id, storage_path) values ($1, $2)`, [actH, ownH]));
const pointed = await fails(() => as(H, `insert into public.activity_photos (activity_id, storage_path) values ($1, $2)`, [actH, victim[0]]));
const repointed = await fails(() => as(H, `update public.activity_photos set storage_path = $1 where storage_path = $2`, [victim[1], ownH]));
const otherWalk = await fails(() => as(A, `insert into public.activity_photos (activity_id, storage_path) values ($1, $2)`, [actA, `${A}/${uuid()}/x.jpg`]));
ok("F1: a photo row must sit in the caller's own folder for that walk; pointing at another person's file or another walk's folder is refused",
  ownRow === null && [pointed, repointed, otherWalk].every(e => /own folder/.test(e ?? "")), [ownRow, pointed, repointed, otherWalk].join(" | "));
const read = (await as(H, `select name from storage.objects where name = any($1::text[])`, [victim])).rows.length;
const removed = (await as(H, `delete from storage.objects where name = any($1::text[]) returning 1`, [victim])).rows.length;
await as(H, `select public.reset_walk_history()`);
const queued = (await as(H, `select path from public.file_deletions`)).rows.map(r => r.path);
const viaQueue = (await as(H, `delete from storage.objects where (bucket_id, name) in (select bucket, path from public.file_deletions) returning name`)).rows.map(r => r.name);
const victimFiles = (await db.query(`select count(*)::int n from storage.objects where name = any($1::text[])`, [victim])).rows[0].n;
ok("F1 replayed: the guest reads 0 of the victim's 2 photos, deletes 0, queues none of them, and both files remain",
  read === 0 && removed === 0 && !queued.some(p => victim.includes(p)) && !viaQueue.some(p => victim.includes(p)) && victimFiles === 2,
  JSON.stringify({ read, removed, queued, viaQueue, victimFiles }));

// --- F2: no unbounded writes --------------------------------------------------------------------------------------------
const guestPut = await fails(() => put(G, [{ key: "fav:x", value: {} }]));
ok("F2: a guest session can't write items while guests don't sync (decision 9)", /guest/i.test(guestPut ?? ""), guestPut ?? "allowed");
const sizeBefore = Number((await db.query(`select pg_total_relation_size('public.profile_items') b`)).rows[0].b);
const attack = await fails(() => put(A, Array.from({ length: 100 }, (_, i) => ({ key: `fav:junk-${i}`, value: { b: blob(126000) } })))); // 12.7 MB
const sizeAfter = Number((await db.query(`select pg_total_relation_size('public.profile_items') b`)).rows[0].b);
const big = await fails(() => put(A, Array.from({ length: 6 }, (_, i) => ({ key: `fav:big-${i}`, value: { b: blob(110000) } }))));   // ~660 KB
const fits = await put(A, Array.from({ length: 4 }, (_, i) => ({ key: `fav:fits-${i}`, value: { b: blob(110000) } })));               // ~440 KB
ok("F2: a batch over 600 KB is refused whole (the 12.7 MB attack call writes nothing); one under it lands",
  /600 KB/.test(attack ?? "") && sizeAfter === sizeBefore && /600 KB/.test(big ?? "") && fits.every(r => r.outcome === "applied"),
  `${attack ?? "attack allowed"}; grew ${sizeAfter - sizeBefore} bytes; ${big ?? "660 KB allowed"}`);
// seeded directly (no JWT, so the write-path rule doesn't apply)
const C = await newAccount();
await db.query(`insert into public.profile_items (user_id, key, kind, value) select $1, 'fav:seed-' || g, 'fav', '{}' from generate_series(1, 4999) g`, [C]);
const seedVersion = Number((await db.query(`select version from public.profile_items where user_id = $1 and key = 'fav:seed-1'`, [C])).rows[0].version);
const count = await put(C, [{ key: "fav:the-5000th", value: {} }, { key: "fav:the-5001st", value: {} }, { key: "fav:seed-1", value: { note: "edited" }, base: seedVersion }]);
ok("F2: an account holds at most 5,000 items: the 5,000th lands, the next is refused alone, and edits still land",
  count.map(r => r.outcome).join() === "applied,invalid,applied" && /5,000/.test(JSON.stringify(count[1].item_value)), JSON.stringify(count));
const D = await newAccount();
await db.query(`insert into public.profile_items (user_id, key, kind, value)
  select $1, 'custom:seed-' || g, 'custom', jsonb_build_object('b', (select string_agg(md5(g::text || '-' || h), '') from generate_series(1, 4000) h))
  from generate_series(1, 81) g`, [D]); // 81 values of 128,000 incompressible characters: 10.4 MB
const bytes = await put(D, [{ key: "custom:one-more", value: { b: blob(128000) } }, { key: "fav:small", value: {} }]);
ok("F2: an account holds at most 10 MB (5,000 items of 128 KB would be 640 MB): a write past it is refused alone; a small one lands",
  bytes.map(r => r.outcome).join() === "invalid,applied" && /10 MB/.test(JSON.stringify(bytes[0].item_value)), JSON.stringify(bytes.map(r => [r.outcome, r.item_value])));

// --- F10: one malformed field fails only its item -----------------------------------------------------------------------
const mixed = await put(B, [{ key: "fav:ok", value: {} }, { key: "fav:bad-deleted", value: {}, deleted: "maybe" }, { key: "fav:bad-base", value: {}, base: 1.5 }, { key: "fav:ok-2", value: {} }])
  .catch(e => [{ outcome: `whole call failed: ${e.message}` }]);
ok("F10: a malformed 'deleted' or 'base' makes only that item invalid; the rest of the batch lands",
  mixed.map(r => r.outcome).join() === "applied,invalid,invalid,applied", JSON.stringify(mixed.map(r => r.outcome)));
