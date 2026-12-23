// The backup tool and the release it guards, on a real Postgres 17 standing in for production: the 27 changes it has today
// and made-up people. Part of `npm run test:pg17`.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { localPostgres } from "./local.mjs";
import { differences, fingerprint, pack, putBack, restore, take, unpack } from "./backup.mjs";
import { rehearse } from "./release.mjs";
import { BOOTSTRAP, UNAPPLIED, migrationFiles, migrationSql } from "../tests/pglite.mjs";

const [A, B, C, G] = Array.from({ length: 4 }, () => randomUUID());
let live, db, backup;
const walk = (title, extra = {}) => ({ id: randomUUID(), walkId: "esplanade-sunset-loop", title, area: "Back Bay", miles: 1.2, minutes: 41.5, stops: 3, path: [[42.355512345678901, -71.07]],
  completedAt: "2026-12-12T17:00:00.000Z", ...extra });
const fresh = async task => { const local = await localPostgres(); try { return await task(await local.connect(), local); } finally { await local.stop(); } };

before(async () => {
  live = await localPostgres();
  db = await live.connect();
  await db.query(BOOTSTRAP);
  // Supabase's own tables have more columns than the stand-ins, and one the database fills in
  await db.query(`alter table auth.users add column encrypted_password varchar(255), add column phone_change_sent_at timestamptz;
    create table auth.identities (id uuid primary key, user_id uuid references auth.users(id) on delete cascade, identity_data jsonb, email text generated always as (lower(identity_data ->> 'email')) stored);
    create type storage.buckettype as enum ('STANDARD', 'ANALYTICS'); alter table storage.buckets add column type storage.buckettype not null default 'STANDARD';
    alter table storage.objects add column path_tokens text[] generated always as (string_to_array(name, '/')) stored;
    create schema supabase_migrations; create table supabase_migrations.schema_migrations (version text primary key, statements text[], name text)`);
  for (const file of migrationFiles().filter(f => !UNAPPLIED.some(u => f.includes(u)))) {
    await db.query(migrationSql(file));
    await db.query("insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)", [file.split("_")[0], file.slice(15, -4)]);
  }
  const user = (id, email, name) => db.query(`insert into auth.users (id, email, raw_user_meta_data, is_anonymous, encrypted_password) values ($1, $2, $3, $4, 'not-a-hash')`,
    [id, email, name ? { username: name } : {}, !email]);
  await user(A, "a@example.invalid", "alice_a"); await user(B, "b@example.invalid", "bob_b"); await user(C, "c@example.invalid", "carol_c"); await user(G, null, null);
  await db.query("insert into auth.identities (id, user_id, identity_data) values ($1, $2, $3)", [randomUUID(), A, { email: "A@Example.invalid" }]);
  const custom = { id: `custom:${randomUUID()}`, title: "Café ☕ “loop”\nwith a line break", area: "Boston", stops: [{ id: "s", name: "O’Neill’s \\ bench", point: [42.35, -71.06] }] };
  await db.query("insert into public.profile_state (user_id, data) values ($1, $2), ($3, $4)", [
    A, { name: "A", completions: [walk("One"), walk("Two"), walk("Three")], customWalks: [custom], favorites: ["esplanade-sunset-loop", custom.id], ranking: ["esplanade-sunset-loop"],
      removed: ["fav:gone", randomUUID()], lists: [{ id: `list:${randomUUID()}`, name: "Rainy days", walkIds: [custom.id], createdAt: "2026-12-01T00:00:00Z" }],
      plans: [{ walkId: custom.id, day: "2026-12-24" }], taste: { off: ["Food & drink"], notFor: ["c"] }, myEvents: [], avatarPath: "preset:fox" },
    B, { completions: [walk("Bob's")], customWalks: [], favorites: [], removed: [] }]);
  const activity = randomUUID(), place = randomUUID(), share = randomUUID();
  await db.query("insert into public.places (id, google_place_id) values ($1, 'ChIJ_made_up_place_id_0001')", [place]);
  await db.query("insert into public.activities (id, user_id, name, status) values ($1, $2, 'Logged', 'completed')", [activity, A]);
  await db.query("insert into public.activity_stops (activity_id, position, place_id) values ($1, 1, $2)", [activity, place]);
  await db.query("insert into storage.objects (bucket_id, name, owner) values ('activity-photos', $1, $2)", [`${A}/${activity}/p.jpg`, A]);
  await db.query("insert into public.activity_photos (activity_id, storage_path) values ($1, $2)", [activity, `${A}/${activity}/p.jpg`]);
  await db.query(`insert into public.walk_shares (id, owner, activity_id, source_key, title, area, stops) values ($1, $2, $3, 'k', 'Shared', 'Back Bay', '[{"name":"s","placeId":"p","point":[42.36,-71.07]}]')`, [share, A, activity]);
  await db.query("insert into public.friendships (requester, addressee, status) values ($1, $2, 'accepted')", [A, B]);
  await db.query("insert into public.share_comments (share_id, author, body) values ($1, $2, 'Lovely')", [share, B]);
  await db.query("insert into public.blocks (blocker, blocked) values ($1, $2)", [B, C]);
  await db.query("insert into public.walk_events (user_id, session_id, walk_id, kind, source) values ($1, $2, 'esplanade-sunset-loop', 'finished', 'premade')", [G, randomUUID()]);
  backup = unpack(pack(await take(db)));
});
after(() => live?.stop());

test("a backup restores into an empty database with every row the same, what Supabase and the database fill in too", () => fresh(async copy => {
  assert.deepEqual(await restore(copy, backup), { different: [], alone: [] });
  const users = backup.header.tables.find(t => t.name === "auth.users");
  assert.equal(users.rows, 4);
  assert.ok(backup.header.tables.length > 25 && backup.header.tables.every(t => /^[0-9a-f]{32}$/.test(t.sum)));
  assert.equal((await copy.query("select encrypted_password p from auth.users limit 1")).rows[0].p, "not-a-hash");
  // a comparison that can't fail proves nothing
  await copy.query("update public.share_comments set body = 'Lovely.'");
  await copy.query("delete from public.blocks");
  assert.deepEqual((await differences(copy, backup)).map(t => t.name), ["public.blocks", "public.share_comments"]);
}));

test("the counter phones ask by never goes backwards", () => fresh(async copy => {
  await db.query("select nextval('private.share_order') from generate_series(1, 40)");
  await restore(copy, unpack(pack(await take(db))));
  assert.ok(Number((await copy.query("select nextval('private.share_order') n")).rows[0].n) > 40);
}));

test("a damaged file is refused, and so is a server with changes this checkout doesn't know", async () => {
  const bytes = pack(await take(db));
  assert.throws(() => unpack(bytes.subarray(0, bytes.length - 40)));
  const odd = { ...backup, rows: new Map(backup.rows).set("supabase_migrations.schema_migrations", ['{"version":"20990101000000"}']) };
  await assert.rejects(() => fresh(copy => restore(copy, odd)), /doesn't: 20990101000000/);
});

test("rows that are gone come back, only when asked, and nothing that's there is touched", async () => {
  const shares = () => fingerprint(db, backup.header.tables.find(t => t.name === "public.walk_shares"));
  const was = await shares(), names = ["public.walk_shares", "public.share_comments"];
  await db.query("delete from public.walk_shares");                                   // its comments go with it
  await db.query("update public.profile_state set data = data || '{\"name\":\"newer\"}' where user_id = $1", [A]);
  assert.equal((await putBack(db, backup, names)).written, false);
  assert.equal((await shares()).rows, 0, "counting writes nothing");
  assert.deepEqual((await putBack(db, backup, ["public.share_comments"], { write: true })).alone, ["1 in share_comments without their walk_shares"], "half of it is refused");
  assert.deepEqual((await putBack(db, backup, [...names, "public.profile_state"], { write: true })).put.map(t => t.rows), [0, 1, 1]);
  assert.deepEqual(await shares(), was);
  assert.equal((await db.query("select data ->> 'name' n from public.profile_state where user_id = $1", [A])).rows[0].n, "newer");
  await db.query("update public.profile_state set data = data || '{\"name\":\"A\"}' where user_id = $1", [A]);
});

test("the waiting release, rehearsed on a copy: every change, every account's import, the switch, back, and forward again", () => fresh(async copy => {
  const checks = await rehearse(copy, backup);
  if (process.env.SHOW) for (const c of checks) console.log(c.ok ? "ok" : "NOT OK", c.text);
  assert.deepEqual(checks.filter(c => !c.ok), []);
  assert.ok(checks.length >= 13, `only ${checks.length} checks ran`);
}));

test("the rehearsal says no when something of someone's wouldn't make it across", () => fresh(async copy => {
  const rows = new Map(backup.rows), name = "public.profile_state";
  rows.set(name, rows.get(name).map(row => { const it = JSON.parse(row); if (it.user_id === B) it.data.completions.push(walk("Too big", { note: "x".repeat(300_000) })); return JSON.stringify(it); }));
  const failed = (await rehearse(copy, { ...backup, rows })).filter(c => !c.ok).map(c => c.text);
  assert.ok(failed.some(text => /old things missing/.test(text)), failed.join("\n"));
}));
