// Ways round the social rules found by the release-hardening audit of 21 Dec 2026, each asked of the database itself as
// separate accounts (PGlite, every migration applied). Every one of these failed before 20261222020000_social_safety.sql.
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { actor, boot, ids } from "./pglite.mjs";

const { A, B, G } = ids; // A is friends with B and C, B with C; D is a stranger; G is a guest
const C = "00000000-0000-4000-8000-00000000000c", D = "00000000-0000-4000-8000-00000000000d";
const PLACE = { name: "Copley Square", placeId: "p-copley", point: [42.3499, -71.0765] };
let db, as;
const sql = (text, params) => db.query(text, params);
const refused = (promise, match) => assert.rejects(promise, error => { if (match) assert.match(error.message, match); return true; });
const share = async (who, audience, key = uuid()) => (await as(who, `insert into public.walk_shares (source_key, title, stops, audience)
  values ($1, 'Copley loop', $2, $3) returning id`, [key, JSON.stringify([PLACE]), audience])).rows[0].id;
const say = (who, walk, body) => as(who, "insert into public.share_comments (share_id, body) values ($1, $2)", [walk, body]);
const talk = async (who, walk) => (await as(who, "select body from public.share_talk($1)", [walk])).rows.map(row => row.body);
const count = async (who, walk) => Number((await as(who, "select comments from public.shared_walks('one', $1)", [walk])).rows[0].comments);
const friends = (a, b) => sql("insert into public.friendships (requester, addressee, status) values ($1, $2, 'accepted')", [a, b]);
const lobbyOf = async (owner, ...people) => {
  const { id } = (await as(owner, "select * from public.create_lobby('Saturday', null, $1)", [JSON.stringify([PLACE])])).rows[0];
  for (const person of people) await sql("insert into public.lobby_members (lobby_id, user_id, status) values ($1, $2, 'joined')", [id, person]);
  return id;
};
const status = async (lobby, who) => (await sql("select status from public.lobby_members where lobby_id = $1 and user_id = $2", [lobby, who])).rows[0]?.status ?? null;

before(async () => {
  db = await boot();
  as = actor(db);
  for (const [id, name] of [[C, "cara_c"], [D, "dev_d"]]) await sql("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [id, `${name}@example.invalid`, JSON.stringify({ username: name })]);
  await sql("update private.app_switches set is_on = true where name = 'community'");
  await friends(A, B); await friends(A, C); await friends(B, C);
});

test("blocking someone takes their comments off your walk for everyone, not only for you", async () => {
  const walk = await share(A, "public");
  await say(D, walk, "cruel"); await say(B, walk, "Lovely");
  assert.deepEqual([await talk(B, walk), await count(B, walk)], [["cruel", "Lovely"], 2]);
  await as(A, "insert into public.blocks (blocked) values ($1)", [D]);
  assert.deepEqual([await talk(B, walk), await count(B, walk)], [["Lovely"], 1]);
  assert.equal((await as(B, "select 1 from public.share_comments where share_id = $1", [walk])).rows.length, 1, "nor through the table");
  await sql("delete from public.blocks"); await sql("delete from public.walk_shares");
});

test("a comment shows only while its author can see the walk; its author can always take it back", async () => {
  const walk = await share(A, "public");
  await say(D, walk, "From a stranger"); await say(C, walk, "From a friend");
  await as(A, "update public.walk_shares set audience = 'friends' where id = $1", [walk]);
  assert.deepEqual([await talk(B, walk), await count(B, walk)], [["From a friend"], 1]);
  await as(A, "delete from public.friendships where addressee = $1", [C]); // unfriended
  assert.deepEqual([await talk(B, walk), await count(A, walk)], [[], 0]);
  assert.equal((await as(D, "delete from public.share_comments where share_id = $1", [walk])).affectedRows, 1);
  assert.equal((await as(D, "delete from public.share_comments where author = $1", [C])).affectedRows, 0, "never someone else's");
  await friends(A, C);
  assert.deepEqual(await talk(B, walk), ["From a friend"], "friends again: it's back");
  await sql("delete from public.walk_shares");
});

test("a reported walk stays the walk that was reported after its owner deletes it, and holding it back stops it returning", async () => {
  const walk = await share(A, "public", "the-walk");
  await as(D, "insert into public.reports (reported_user, share_id, reason) values ($1, $2, 'offensive')", [A, walk]);
  await as(A, "delete from public.walk_shares where id = $1", [walk]);
  const [open] = (await sql("select kind, id, content ->> 'title' as title from private.moderation_queue")).rows;
  assert.deepEqual(open, { kind: "share", id: walk, title: "Copley loop" }, "it used to read as a report on the person");
  await sql("select private.moderate('share', $1, true, 'hate')", [walk]);
  await refused(share(A, "public", "the-walk"), /reported/);
  await sql("select private.moderate('share', $1, false)", [walk]);
  await share(A, "public", "the-walk");
  await sql("delete from public.walk_shares"); await sql("delete from public.reports");
});

test("someone taken off a walk stays off: not by another member's invitation, nor a new link; only the owner brings them back", async () => {
  const lobby = await lobbyOf(A, B, C, G);
  await as(A, "select public.remove_from_lobby($1, $2)", [lobby, C]);
  await refused(as(B, "select public.invite_to_lobby($1, $2)", [lobby, C]), /Only the person who started this walk/);
  const { token } = (await as(A, "select * from public.set_lobby_link($1, true)", [lobby])).rows[0];
  await refused(as(C, "select public.join_lobby_by_link($1)", [token]), /taken off this walk/);
  assert.equal(await status(lobby, C), null);
  for (const read of ["select * from public.lobbies where id = $1", "select * from public.lobby_people($1)", "select * from public.lobby_messages where lobby_id = $1"])
    assert.equal((await as(C, read, [lobby])).rows.length, 0, read);
  await refused(as(C, "select public.edit_lobby($1, 1, 'Mine', null, '[]')", [lobby]), /Join to change/);
  await as(A, "select public.invite_to_lobby($1, $2)", [lobby, C]);
  await as(C, "select public.accept_lobby_invite($1)", [lobby]);
  assert.equal(await status(lobby, C), "joined");
  // leaving by yourself isn't being removed
  await as(C, "select public.leave_lobby($1)", [lobby]);
  await as(B, "select public.invite_to_lobby($1, $2)", [lobby, C]);
  assert.equal(await status(lobby, C), "invited");
  await refused(as(B, "select * from private.lobby_removed"), /permission denied/);
});

test("a deleted seat on a walk names nobody: Realtime sends a deleted row's key to every listener, whoever they are", async () => {
  const keys = (await sql(`select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where i.indrelid = 'public.lobby_members'::regclass and i.indisprimary`)).rows.map(row => row.attname);
  assert.deepEqual(keys, ["id"]);
  const lobby = await lobbyOf(A, B), people = (await as(A, "select user_id, seat from public.lobby_people($1)", [lobby])).rows;
  assert.equal(new Set(people.map(person => person.seat)).size, 2, "the people on it can tell whose seat went");
  await refused(sql("insert into public.lobby_members (lobby_id, user_id, status) values ($1, $2, 'joined')", [lobby, B]), /duplicate/);
});
