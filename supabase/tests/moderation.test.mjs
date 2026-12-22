// Looking after Community: who may, what they see, what reports can and can't do by themselves, and undoing it
// (20261222030000_moderation_workflow.sql), asked of the database as separate accounts.
import test, { before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { actor, boot, ids } from "./pglite.mjs";

const { A, B, G } = ids, id = n => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;
const [MOD, R1, R2, R3, R4, NEW1, NEW2] = [1, 2, 3, 4, 5, 6, 7].map(id);
const PLACE = { name: "Copley Square", placeId: "p-copley", point: [42.3499, -71.0765] };
let db, as;
const sql = (text, params) => db.query(text, params);
const one = async (text, params) => (await sql(text, params)).rows[0];
const refused = (promise, match) => assert.rejects(promise, error => { if (match) assert.match(error.message, match); return true; });
const share = async (who, { title = "Copley loop", audience = "public", key = uuid() } = {}) => (await as(who, `insert into public.walk_shares (source_key, title, stops, audience)
  values ($1, $2, $3, $4) returning id`, [key, title, JSON.stringify([PLACE]), audience])).rows[0].id;
const report = (who, about, reason = "offensive") => as(who, "insert into public.reports (reported_user, share_id, comment_id, message_id, reason) values ($1, $2, $3, $4, $5)",
  [about.user ?? A, about.share ?? null, about.comment ?? null, about.message ?? null, reason]);
const cases = async (which = "open", who = MOD) => (await as(who, "select * from public.report_cases($1)", [which])).rows;
const decide = (what, hide, { who = MOD, note = null, seen = null } = {}) => as(who, "select public.decide_report($1, $2, $3, $4, $5)", [what.kind, what.target, hide, note, seen]);
const inCommunity = async who => (await as(who, "select title from public.shared_walks('community')")).rows.map(row => row.title);

before(async () => {
  db = await boot(); as = actor(db);
  const names = { [MOD]: "mod_m", [R1]: "rep_1", [R2]: "rep_2", [R3]: "rep_3", [R4]: "rep_4", [NEW1]: "new_1", [NEW2]: "new_2" };
  for (const [who, username] of Object.entries(names)) await sql("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [who, `${username}@example.invalid`, JSON.stringify({ username })]);
  await sql("update auth.users set created_at = now() - interval '9 days' where id <> all($1)", [[NEW1, NEW2]]);
  await sql("update private.app_switches set is_on = true where name = 'community'");
  await sql("insert into private.moderators (user_id) values ($1)", [MOD]);
});
beforeEach(async () => {
  for (const table of ["public.reports", "public.walk_shares", "public.lobbies", "private.hidden_content", "private.moderation_log", "private.action_counts"]) await sql(`delete from ${table}`);
});

test("only someone the owner put on the list can look or decide, and nobody can put themselves there", async () => {
  const walk = await share(A);
  await report(R1, { share: walk });
  for (const who of [A, B, R1, G]) {
    await refused(cases("open", who), /look after/);
    await refused(decide({ kind: "share", target: walk }, true, { who }), /look after/);
    assert.equal((await as(who, "select public.open_reports() as n")).rows[0].n, null);
  }
  await refused(as(null, "select * from public.report_cases('open')")); await refused(as(null, "select public.open_reports()"));
  for (const text of ["insert into private.moderators (user_id) values (auth.uid())", "select * from private.moderators", "select * from private.moderation_log", "delete from private.moderation_log",
    "select private.settle('share', gen_random_uuid(), true, null, null, now())", "select * from public.reports", "update public.reports set outcome = 'kept'"]) {
    await refused(as(B, text)); await refused(as(MOD, text));
  }
  assert.equal((await as(MOD, "select public.open_reports() as n")).rows[0].n, 1);
  assert.equal((await one("select count(*)::int as n from private.moderators")).n, 1);
});

test("a report can't arrive already settled", async () => {
  const walk = await share(A);
  await as(R1, "insert into public.reports (reported_user, share_id, reason, outcome, handled_at) values ($1, $2, 'spam', 'kept', now())", [A, walk]);
  assert.deepEqual(await one("select outcome, handled_at from public.reports"), { outcome: null, handled_at: null });
});

test("a case says what was reported, why, by how many, and where; never who reported it", async () => {
  const walk = await share(A, { title: "Reported walk" });
  const comment = (await as(B, "insert into public.share_comments (share_id, body) values ($1, 'cruel') returning id", [walk])).rows[0].id;
  await report(R1, { user: B, comment }, "harassment"); await report(R2, { user: B, comment }, "spam");
  const [found, ...rest] = await cases();
  assert.equal(rest.length, 0);
  assert.deepEqual([found.kind, found.target, found.person, found.username, Number(found.reporters), found.reasons, found.content, found.place, found.hidden, found.state], ["comment", comment, B, "bob_b", 2, ["harassment", "spam"], { body: "cruel" }, "Reported walk", false, "same"]);
  assert.ok(!JSON.stringify(found).includes(R1) && !JSON.stringify(found).includes("rep_1"));
});

test("of a conversation, only the reported message is shown, also to a moderator asking the table", async () => {
  await sql("insert into public.friendships (requester, addressee, status) values ($1, $2, 'accepted') on conflict do nothing", [A, B]);
  const lobby = (await as(A, "select id from public.create_lobby('Saturday', null, $1)", [JSON.stringify([PLACE])])).rows[0].id;
  await sql("insert into public.lobby_members (lobby_id, user_id, status) values ($1, $2, 'joined')", [lobby, B]);
  const [bad, other] = [uuid(), uuid()];
  await as(A, "select public.send_lobby_message($1, $2, 'cruel')", [bad, lobby]); await as(A, "select public.send_lobby_message($1, $2, 'my address is private')", [other, lobby]);
  await report(B, { message: bad });
  const found = await cases();
  assert.deepEqual([found.length, found[0].kind, found[0].content.body, found[0].place], [1, "message", "cruel", null]);
  assert.ok(!JSON.stringify(found).includes("address"));
  assert.equal((await as(MOD, "select * from public.lobby_messages")).rows.length, 0);
  assert.equal((await as(MOD, "select * from public.lobbies")).rows.length, 0);
});

test("hiding it hides it for everyone else, says so to its owner, and is written down; putting it back undoes it", async () => {
  const walk = await share(A);
  await report(R1, { share: walk });
  await decide({ kind: "share", target: walk }, true, { note: "Someone’s home address" });
  assert.deepEqual([await inCommunity(B), await cases()], [[], []]);
  assert.equal((await as(A, "select held from public.shared_walks('one', $1)", [walk])).rows[0].held, true);
  const [done] = await cases("decided");
  assert.deepEqual([done.action, done.note, done.hidden, done.content.title], ["hidden", "Someone’s home address", true, "Copley loop"]);
  assert.equal((await one("select outcome from public.reports")).outcome, "hidden");
  await decide({ kind: "share", target: walk }, false, { note: "Looked again" });
  assert.deepEqual(await inCommunity(B), ["Copley loop"]);
  assert.deepEqual((await sql("select action, note, moderator, kind from private.moderation_log order by id")).rows.map(row => [row.action, row.note, row.moderator === MOD, row.kind]),
    [["hidden", "Someone’s home address", true, "share"], ["kept", "Looked again", true, "share"]]);
  assert.equal((await cases("decided")).length, 1, "one line per thing, its latest decision");
});

test("a person can be held back and let go; what nobody reported can't be touched", async () => {
  const walk = await share(A), quiet = await share(B, { title: "Quiet" });
  await report(R1, { share: walk });
  await refused(decide({ kind: "share", target: quiet }, true), /hasn’t been reported/);
  await refused(decide({ kind: "person", target: B }, true), /hasn’t been reported/);
  await refused(decide({ kind: "everyone", target: A }, true));
  await decide({ kind: "person", target: A }, true);
  assert.deepEqual(await inCommunity(R2), ["Quiet"]);
  await refused(share(A));
  assert.equal((await cases()).length, 1, "the walk itself is still to be decided");
  await decide({ kind: "person", target: A }, false);
  assert.equal((await inCommunity(R2)).length, 2);
});

test("someone held back can't go looking for people either: no new friend requests, no invitations", async () => {
  await sql("insert into public.friendships (requester, addressee, status) values ($1, $2, 'accepted') on conflict do nothing", [A, B]);
  const plan = (await as(A, "select (public.create_lobby('Saturday', null, $1)).id", [JSON.stringify([PLACE])])).rows[0].id;
  await report(R1, { share: await share(A) }); await decide({ kind: "person", target: A }, true);
  await refused(as(A, "insert into public.friendships (addressee) values ($1)", [R2]), /can’t add or invite people right now/);
  await refused(as(A, "select public.invite_to_lobby($1, $2)", [plan, B]), /can’t add or invite people right now/);
  await decide({ kind: "person", target: A }, false);
  await as(A, "insert into public.friendships (addressee) values ($1)", [R2]); await as(A, "select public.invite_to_lobby($1, $2)", [plan, B]);
  await sql("delete from public.friendships where addressee = $1", [R2]);
});

test("three accounts hide something until it's looked at, but new accounts, guests and one person repeating don't", async () => {
  const walk = await share(A);
  await report(R1, { share: walk }); await report(R1, { share: walk }, "spam"); await report(R1, { share: walk });
  assert.equal((await one("select count(*)::int as n from public.reports")).n, 1, "the same report again is one report");
  await report(NEW1, { share: walk }); await report(NEW2, { share: walk });
  assert.equal((await inCommunity(B)).length, 1, "accounts made today don't count toward hiding");
  assert.equal(Number((await cases())[0].reporters), 3, "but they are all there to be looked at");
  await report(R2, { share: walk });
  assert.equal((await inCommunity(B)).length, 1);
  await report(R3, { share: walk });
  assert.equal((await inCommunity(B)).length, 0);
  assert.equal((await cases())[0].hidden, true);
  assert.equal((await one("select action from private.moderation_log")).action, "hidden by reports");
});

test("what a moderator kept can't be hidden again by more reports, until it changes", async () => {
  const walk = await share(A);
  await report(R1, { share: walk });
  await decide({ kind: "share", target: walk }, false);
  await report(R1, { share: walk }); // already answered
  assert.equal((await cases()).length, 0);
  for (const who of [R2, R3, R4]) await report(who, { share: walk });
  assert.equal((await inCommunity(B)).length, 1);
  assert.equal(Number((await cases())[0].reporters), 3, "it still reaches the list");
  await as(A, "update public.walk_shares set caption = 'something else entirely' where id = $1", [walk]);
  await report(R1, { share: walk });
  assert.equal((await inCommunity(B)).length, 1, "reports on what was kept don't count against what it says now");
  await report(R2, { share: walk }); await report(R3, { share: walk });
  assert.equal((await inCommunity(B)).length, 0);
});

test("someone whose reports keep being dismissed stops counting toward hiding; one who's often right doesn't", async () => {
  for (let i = 0; i < 3; i++) { const walk = await share(A, { title: `Fine ${i}` }); await report(R1, { share: walk }); await decide({ kind: "share", target: walk }, false); }
  const walk = await share(A, { title: "Target" });
  for (const who of [R1, R2, R3]) await report(who, { share: walk });
  assert.ok((await inCommunity(B)).includes("Target"));
  await report(R4, { share: walk });
  assert.ok(!(await inCommunity(B)).includes("Target"));
});

test("taking a walk down and sharing it again neither clears its reports nor escapes a decision", async () => {
  const first = await share(A, { key: "same" });
  await report(R1, { share: first }); await report(R2, { share: first });
  await as(A, "delete from public.walk_shares where id = $1", [first]);
  assert.equal((await cases())[0].state, "gone");
  const second = await share(A, { key: "same" });
  assert.equal((await cases())[0].state, "same");
  await decide({ kind: "share", target: first }, true); // the case was opened before it was shared again
  assert.equal((await inCommunity(B)).length, 0);
  await decide({ kind: "share", target: first }, false);
  assert.equal((await inCommunity(B)).length, 1);
  await report(R3, { share: second });
  assert.equal((await cases()).length, 1);
});

test("a report that came in while you were deciding stays open, and a case says when its words have changed", async () => {
  const walk = await share(A);
  await report(R1, { share: walk });
  const [seen] = (await as(MOD, "select last_at::text as at from public.report_cases('open')")).rows;
  await as(A, "update public.walk_shares set caption = 'now it is worse' where id = $1", [walk]);
  assert.deepEqual([(await cases())[0].state, (await cases())[0].now_says.caption], ["changed", "now it is worse"]);
  await report(R2, { share: walk });
  await decide({ kind: "share", target: walk }, false, { seen: seen.at });
  const [left] = await cases();
  assert.deepEqual([Number(left.reporters), left.content.caption], [1, "now it is worse"]);
});

test("a guest planning with you can report a message, and nothing else; it never counts toward hiding", async () => {
  const lobby = (await as(A, "select id from public.create_lobby('Saturday', null, $1)", [JSON.stringify([PLACE])])).rows[0].id;
  await sql("insert into public.lobby_members (lobby_id, user_id, status) values ($1, $2, 'joined')", [lobby, G]);
  const message = uuid(), walk = await share(A);
  await as(A, "select public.send_lobby_message($1, $2, 'cruel')", [message, lobby]);
  await report(G, { message });
  assert.equal((await cases())[0].kind, "message");
  await refused(report(G, { share: walk })); await refused(report(G, {}));
});

test("a moderator sees a reported photo while its case is open or hidden, and no other", async () => {
  const walk = await share(A, { audience: "friends" }), other = await share(A, { audience: "friends" });
  const photo = async on => { const name = `${A}/${on}/${uuid()}.jpg`; await sql("insert into storage.objects (bucket_id, name) values ('share-photos', $1)", [name]); await as(A, "update public.walk_shares set photo_path = $1 where id = $2", [name, on]); return name; };
  const [reported] = [await photo(walk), await photo(other)];
  await sql("insert into public.friendships (requester, addressee, status) values ($1, $2, 'accepted') on conflict do nothing", [A, B]);
  await report(B, { share: walk });
  const files = async who => (await as(who, "select name from storage.objects where bucket_id = 'share-photos'")).rows.map(row => row.name);
  assert.deepEqual([await files(MOD), await files(R1)], [[reported], []]);
  await decide({ kind: "share", target: walk }, false);
  assert.deepEqual(await files(MOD), []);
});

test("deleting an account takes its cases and decisions with it; a moderator who leaves doesn't take the record", async () => {
  const LEAVER = id(9), MOD2 = id(10);
  for (const [who, username] of [[LEAVER, "leaver_x"], [MOD2, "mod_two"]]) await sql("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [who, `${username}@example.invalid`, JSON.stringify({ username })]);
  await sql("insert into private.moderators (user_id) values ($1)", [MOD2]);
  const theirs = await share(LEAVER), walk = await share(A);
  await report(R1, { user: LEAVER, share: theirs }); await report(R1, { share: walk });
  await decide({ kind: "share", target: theirs }, true, { who: MOD2 }); await decide({ kind: "share", target: walk }, true, { who: MOD2 });
  await as(LEAVER, "select public.delete_my_account()"); await as(MOD2, "select public.delete_my_account()");
  assert.deepEqual((await sql("select target, moderator from private.moderation_log")).rows, [{ target: walk, moderator: null }]);
  assert.equal((await one("select count(*)::int as n from private.hidden_content")).n, 1);
});

test("hidden by reports whose reporters have since left is still on a list, so it can be put back", async () => {
  const walk = await share(A);
  for (const who of [R1, R2, R3]) await report(who, { share: walk });
  await sql("delete from public.reports"); // their accounts are gone
  assert.equal((await cases()).length, 0);
  const [left] = await cases("decided");
  assert.deepEqual([left.target, left.hidden, left.action], [walk, true, "hidden by reports"]);
  await decide({ kind: "share", target: walk }, false);
  assert.equal((await inCommunity(B)).length, 1);
});

test("the SQL editor's own commands still work, and are written down too", async () => {
  const walk = await share(A);
  await report(R1, { share: walk });
  await sql("select private.moderate('share', $1, true, 'from the editor')", [walk]);
  assert.deepEqual(await one("select action, note, moderator from private.moderation_log"), { action: "hidden", note: "from the editor", moderator: null });
  assert.equal((await sql("select * from private.moderation_queue")).rows.length, 0);
  await sql("select private.moderate('share', $1, false)", [walk]);
  assert.equal((await inCommunity(B)).length, 1);
});
