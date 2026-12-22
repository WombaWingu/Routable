// Who can see, do and change what, asked of the database itself as separate accounts (PGlite, every migration applied).
// The app hides nothing on its own: if a rule isn't enforced here, it isn't a rule.
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { actor, boot, ids } from "./pglite.mjs";

const { A, B, G } = ids; // A and B are friends; C, D, E are strangers to A; G is a guest
const C = "00000000-0000-4000-8000-00000000000c", D = "00000000-0000-4000-8000-00000000000d", E = "00000000-0000-4000-8000-00000000000e";
const PLACE = { name: "Copley Square", placeId: "p-copley", point: [42.3499, -71.0765] };
const PIER = { name: "Fan Pier", placeId: "p-fan", point: [42.353, -71.045] };
let db, as;
const sql = (text, params) => db.query(text, params);
const refused = async (promise, match) => { await assert.rejects(promise, error => { if (match) assert.match(error.message, match); return true; }); };
const share = async (who, audience, extra = {}) => (await as(who, `insert into public.walk_shares (source_key, title, area, stops, minutes, audience, caption)
  values ($1, $2, $3, $4, 40, $5, $6) returning id, created_at, public_at, shared_on`,
[uuid(), extra.title ?? "Copley loop", extra.area ?? "Back Bay", JSON.stringify(extra.stops ?? [PLACE]), audience, extra.caption ?? null])).rows[0];
const walks = async (who, scope, which = null) => (await as(who, "select * from public.shared_walks($1, $2)", [scope, which])).rows;
const community = on => sql("update private.app_switches set is_on = $1 where name = 'community'", [on]);

before(async () => {
  db = await boot();
  as = actor(db);
  for (const [id, name] of [[C, "cara_c"], [D, "dev_d"], [E, "eve_e"]]) await sql("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [id, `${name}@example.invalid`, JSON.stringify({ username: name, display_name: name.slice(0, -2) })]);
  await sql("insert into public.friendships (requester, addressee, status) values ($1, $2, 'accepted')", [A, B]);
});

test("while the community switch is off, nothing can be made public and nothing public can be read", async () => {
  await refused(share(A, "public"), /isn’t open yet/);
  const { id } = await share(A, "friends");
  await refused(as(A, "update public.walk_shares set audience = 'public' where id = $1", [id]), /isn’t open yet/);
  await community(true);
  const open = await share(A, "public");
  assert.equal((await walks(C, "community")).length, 1);
  await community(false); // the way to close it again in a hurry
  assert.equal((await walks(C, "community")).length, 0);
  assert.equal((await walks(C, "one", open.id)).length, 0);
  assert.equal((await as(null, "select * from public.walk_share_by_link($1)", [open.id])).rows.length, 0);
  await as(A, "delete from public.walk_shares");
  await community(true);
});

test("audiences: a stranger sees public walks only, a friend sees friends' too, a guest and a signed-out visitor see none", async () => {
  const friends = await share(A, "friends", { title: "For friends" }), link = await share(A, "link", { title: "By link" }), open = await share(A, "public", { title: "For everyone", caption: "  Snow on the river.  " });
  assert.deepEqual((await walks(C, "community")).map(row => row.title), ["For everyone"]);
  assert.equal((await walks(C, "community"))[0].caption, "Snow on the river.");
  assert.equal((await walks(C, "community"))[0].audience, null, "how far it went is the owner's to know");
  assert.deepEqual((await walks(B, "friends")).map(row => row.title).sort(), ["By link", "For everyone", "For friends"]);
  assert.deepEqual((await walks(C, "person", A)).map(row => row.title), ["For everyone"]);
  for (const { id } of [friends, link]) assert.equal((await walks(C, "one", id)).length, 0);
  assert.equal((await as(C, "select * from public.walk_shares")).rows.length, 0, "strangers can't read the table, public or not");
  assert.equal((await walks(G, "community")).length, 0);
  await refused(as(null, "select * from public.shared_walks('community')"), /permission denied/);
  await as(A, "update public.walk_shares set audience = 'friends' where id = $1", [open.id]); // taken back
  assert.equal((await walks(C, "community")).length, 0);
  await as(A, "delete from public.walk_shares");
});

test("a public walk holds named places only, can't be dated ahead, and is only its owner's to change", async () => {
  for (const stops of [[{ name: "Home", point: PLACE.point }], [{ ...PLACE, placeId: "" }], [{ ...PLACE, note: "my door code" }], []]) await refused(share(A, "public", { stops }));
  const { id } = await share(A, "public");
  await as(A, "update public.walk_shares set created_at = '2099-01-01', public_at = '2099-01-01', shared_on = '2099-01-01' where id = $1", [id]);
  const row = (await sql("select * from public.walk_shares where id = $1", [id])).rows[0];
  for (const key of ["created_at", "public_at", "shared_on"]) assert.ok(new Date(row[key]) < new Date("2090-01-01"), key);
  await refused(as(A, "update public.walk_shares set stops = $2 where id = $1", [id, JSON.stringify([{ name: "Home", point: PLACE.point }])]), /named places/);
  assert.equal((await as(C, "update public.walk_shares set title = 'mine now' where id = $1", [id])).affectedRows, 0);
  assert.equal((await as(B, "delete from public.walk_shares where id = $1", [id])).affectedRows, 0);
  await refused(as(C, "insert into public.walk_shares (owner, source_key, title, stops, audience) values ($1, 'x', 'forged', $2, 'friends')", [A, JSON.stringify([PLACE])]), /row-level security/);
  await as(A, "delete from public.walk_shares");
});

test("a photo is readable exactly as far as its walk is", async () => {
  const { id } = await share(A, "public"), path = `${A}/${id}/one.jpg`;
  await as(A, "insert into storage.objects (bucket_id, name) values ('share-photos', $1)", [path]);
  const sees = async who => (await as(who, "select 1 from storage.objects where name = $1", [path])).rows.length;
  assert.equal(await sees(C), 0, "uploaded, but no walk points at it yet");
  await as(A, "update public.walk_shares set photo_path = $2 where id = $1", [id, path]);
  assert.deepEqual([await sees(A), await sees(B), await sees(C), await sees(G)], [1, 1, 1, 0]);
  await as(A, "update public.walk_shares set audience = 'friends' where id = $1", [id]);
  assert.deepEqual([await sees(B), await sees(C)], [1, 0]);
  await as(A, "insert into storage.objects (bucket_id, name) values ('activity-photos', $1)", [`${A}/private/two.jpg`]);
  assert.equal((await as(B, "select 1 from storage.objects where bucket_id = 'activity-photos'")).rows.length, 0, "a friend never sees the private originals");
  await refused(as(C, "insert into storage.objects (bucket_id, name) values ('share-photos', $1)", [`${A}/${id}/three.jpg`]), /row-level security/);
  await sql("delete from storage.objects");
  await as(A, "delete from public.walk_shares");
});

test("reactions and comments follow the walk; who reacted stays private; an owner can clear their own walk's comments", async () => {
  const open = await share(A, "public"), friends = await share(A, "friends");
  await as(C, "insert into public.share_reactions (share_id) values ($1)", [open.id]);
  await refused(as(C, "insert into public.share_reactions (share_id) values ($1)", [open.id]), /duplicate/);
  await refused(as(C, "insert into public.share_reactions (share_id) values ($1)", [friends.id]), /row-level security/);
  assert.equal((await as(A, "select * from public.share_reactions")).rows.length, 0);
  const seen = (await walks(D, "one", open.id))[0];
  assert.deepEqual([Number(seen.reactions), seen.reacted], [1, false]);
  const said = uuid();
  await as(C, "insert into public.share_comments (id, share_id, body) values ($1, $2, 'Lovely light.')", [said, open.id]);
  await refused(as(C, "insert into public.share_comments (id, share_id, body) values ($1, $2, 'Hello')", [uuid(), friends.id]), /row-level security/);
  await refused(as(C, "insert into public.share_comments (id, share_id, author, body) values ($1, $2, $3, 'As someone else')", [uuid(), open.id, D]), /permission denied/);
  await refused(as(G, "insert into public.share_comments (share_id, body) values ($1, 'Guest')", [open.id]), /row-level security/);
  assert.equal((await as(D, "update public.share_comments set body = 'changed' where id = $1", [said])).affectedRows, 0);
  await as(C, "update public.share_comments set body = 'Lovely evening light.' where id = $1", [said]);
  assert.deepEqual((await as(D, "select body, edited, username from public.share_talk($1)", [open.id])).rows, [{ body: "Lovely evening light.", edited: true, username: "cara_c" }]);
  assert.equal((await as(D, "delete from public.share_comments where id = $1", [said])).affectedRows, 0);
  assert.equal((await as(A, "delete from public.share_comments where id = $1", [said])).affectedRows, 1);
  // made friends-only: a stranger's way in closes, talk included
  await as(A, "update public.walk_shares set audience = 'friends' where id = $1", [open.id]);
  await refused(as(C, "insert into public.share_comments (share_id, body) values ($1, 'Still here')", [open.id]), /row-level security/);
  assert.equal((await as(C, "select * from public.share_talk($1)", [open.id])).rows.length, 0);
  await as(A, "delete from public.walk_shares");
});

test("a person's page is made of what they shared with you, never their history", async () => {
  assert.equal((await as(C, "select * from public.person_page($1)", [A])).rows.length, 0, "a stranger with nothing public has no page");
  await share(A, "friends", { area: "Fenway" }); await share(A, "public", { area: "Back Bay" });
  const [stranger] = (await as(C, "select * from public.person_page($1)", [A])).rows, [friend] = (await as(B, "select * from public.person_page($1)", [A])).rows;
  assert.deepEqual([Number(stranger.walks), stranger.areas, stranger.friend], [1, ["Back Bay"], false]);
  assert.deepEqual([Number(friend.walks), friend.areas, friend.friend], [2, ["Back Bay", "Fenway"], true]);
  assert.deepEqual(Object.keys(stranger).sort(), ["areas", "avatar_path", "display_name", "friend", "id", "username", "walks"]);
  assert.equal((await as(C, "select * from public.profiles where id = $1", [A])).rows.length, 0, "the profile row itself stays closed to strangers");
  assert.equal((await as(G, "select * from public.person_page($1)", [A])).rows.length, 0);
  await as(A, "delete from public.walk_shares");
});

test("a block closes everything both ways, and the blocker can list and undo it", async () => {
  const mine = await share(A, "public"), theirs = await share(C, "public");
  await as(C, "insert into public.share_comments (share_id, body) values ($1, 'Hi')", [mine.id]);
  await as(A, "insert into public.blocks (blocked) values ($1)", [C]);
  for (const [who, other, walk] of [[A, C, theirs], [C, A, mine]]) {
    assert.equal((await walks(who, "one", walk.id)).length, 0);
    assert.equal((await as(who, "select * from public.person_page($1)", [other])).rows.length, 0);
    await refused(as(who, "insert into public.share_reactions (share_id) values ($1)", [walk.id]), /row-level security/);
  }
  assert.equal((await as(A, "select * from public.share_talk($1)", [mine.id])).rows.length, 0, "what they said goes too");
  assert.deepEqual((await as(A, "select id, username from public.my_blocked_people()")).rows, [{ id: C, username: "cara_c" }]);
  assert.equal((await as(C, "select * from public.my_blocked_people()")).rows.length, 0, "they aren't told");
  await as(A, "delete from public.blocks where blocked = $1", [C]);
  assert.equal((await walks(C, "one", mine.id)).length, 1);
  await sql("delete from public.walk_shares");
});

test("reports keep a copy, only of what you can see; three people hide it, and the owner decides", async () => {
  const open = await share(A, "public", { title: "Reported" }), hidden = await share(A, "friends");
  await sql("update auth.users set created_at = now() - interval '9 days'"); // accounts made today no longer count toward hiding (20261222030000)
  const report = (who, extra) => as(who, "insert into public.reports (reported_user, share_id, comment_id, reason) values ($1, $2, $3, 'offensive')", [extra.user ?? A, extra.share ?? null, extra.comment ?? null]);
  await refused(report(C, { share: hidden.id }), /can’t be reported/);
  await refused(report(C, { share: open.id, user: B }), /can’t be reported/); // not theirs: can't pin it on someone else
  await report(C, { share: open.id }); await report(C, { share: open.id }); await report(D, { share: open.id });
  assert.equal((await walks(E, "community")).length, 1, "one person reporting twice counts once");
  await as(A, "update public.walk_shares set title = 'Innocent' where id = $1", [open.id]);
  await report(E, { share: open.id });
  assert.equal((await walks(E, "community")).length, 0);
  assert.equal((await as(B, "select * from public.walk_shares where id = $1", [open.id])).rows.length, 0, "friends neither");
  assert.equal((await walks(A, "one", open.id))[0].held, true, "its owner is told");
  assert.ok((await sql("select snapshot ->> 'title' as title from public.reports where reporter = $1", [D])).rows[0].title === "Reported");
  assert.equal((await sql("select * from private.moderation_queue")).rows[0].reporters, 3);
  await sql("select private.moderate('share', $1, false)", [open.id]);
  assert.equal((await walks(E, "community")).length, 1);
  assert.equal((await sql("select * from private.moderation_queue")).rows.length, 0);
  // a person held back can't post, and nothing of theirs shows
  await sql("select private.moderate('person', $1, true, 'spam')", [A]);
  assert.equal((await walks(E, "community")).length, 0);
  await refused(share(A, "public"), /right now/);
  await sql("select private.moderate('person', $1, false)", [A]);
  for (const text of ["select * from private.hidden_content", "select private.moderate('share', gen_random_uuid(), true)", "select * from private.moderation_queue", "update private.app_switches set is_on = true", "select * from public.reports"])
    await refused(as(C, text), /permission denied/);
  await sql("delete from public.walk_shares"); await sql("delete from public.reports");
});

test("rate limits hold, and deleting what you posted doesn't reset them", async () => {
  const { id } = await share(A, "public");
  const say = () => as(D, "insert into public.share_comments (share_id, body) values ($1, 'again')", [id]);
  for (let i = 0; i < 6; i++) await say();
  await as(D, "delete from public.share_comments");
  await refused(say(), /short time/);
  await sql("delete from private.action_counts"); await sql("delete from public.walk_shares");
  for (let i = 0; i < 10; i++) await share(E, "public");
  await refused(share(E, "public"), /short time/);
  await share(E, "friends"); // friends still work
  await sql("delete from private.action_counts"); await sql("delete from public.walk_shares");
});

// ---------- the conversation on a walk ----------
const lobbyWith = async (owner, ...people) => {
  const { id } = (await as(owner, "select * from public.create_lobby('Saturday', null, $1)", [JSON.stringify([PLACE])])).rows[0];
  for (const [person, status] of people) await sql("insert into public.lobby_members (lobby_id, user_id, status) values ($1, $2, $3)", [id, person, status]);
  return id;
};
const send = async (who, lobby, { body = null, place = null, id = uuid() } = {}) => (await as(who, "select * from public.send_lobby_message($1, $2, $3, $4)", [id, lobby, body, place && JSON.stringify(place)])).rows[0];
const reads = async (who, lobby) => (await as(who, "select * from public.lobby_messages where lobby_id = $1 order by created_at", [lobby])).rows;
const plan = async lobby => (await sql("select * from public.lobbies where id = $1", [lobby])).rows[0];

test("a walk's conversation is its members': not an invitee's, a stranger's or a removed person's", async () => {
  const lobby = await lobbyWith(A, [B, "joined"], [C, "invited"], [G, "joined"]), id = uuid();
  await send(A, lobby, { body: "Ten o’clock?", id });
  assert.equal((await send(A, lobby, { body: "Ten o’clock?", id })).id, id, "sent again after a lost answer: still one");
  await refused(send(B, lobby, { body: "mine", id }), /couldn’t be sent/);
  assert.deepEqual([(await reads(B, lobby)).length, (await reads(G, lobby)).length, (await reads(C, lobby)).length, (await reads(D, lobby)).length], [1, 1, 0, 0]);
  for (const who of [C, D]) await refused(send(who, lobby, { body: "let me in" }), /not on this walk/);
  await refused(as(B, "insert into public.lobby_messages (id, lobby_id, author, body) values ($1, $2, $3, 'forged')", [uuid(), lobby, A]), /permission denied/);
  await refused(send(A, lobby, { body: "   " })); await refused(send(A, lobby, { body: "x".repeat(501) }));
  await as(A, "select public.remove_from_lobby($1, $2)", [lobby, B]);
  assert.equal((await reads(B, lobby)).length, 0);
  await refused(send(B, lobby, { body: "hello?" }), /not on this walk/);
  await refused(as(G, "select public.remove_lobby_message($1)", [id]), /your own/);
  await as(A, "select public.remove_lobby_message($1)", [id]);
  assert.deepEqual((await reads(G, lobby)).map(row => [row.body, row.removed]), [[null, true]]);
});

test("a suggested place is a suggestion until someone who may edit adds it; adding twice, or two people at once, adds it once", async () => {
  const lobby = await lobbyWith(A, [B, "joined"], [D, "joined"]);
  const asked = await send(B, lobby, { place: PIER });
  assert.equal(asked.status, "suggested");
  assert.equal((await plan(lobby)).stops.length, 1);
  assert.equal((await send(D, lobby, { place: PIER })).id, asked.id, "the same place suggested by two people is one suggestion");
  await refused(send(D, lobby, { place: PLACE }), /already in the walk/);
  await refused(send(D, lobby, { place: { name: "My flat", point: [42, -71] } }));
  await as(A, "select public.set_lobby_editing($1, $2, false)", [lobby, B]);
  await refused(as(B, "select public.set_lobby_editing($1, $2, true)", [lobby, B]), /Only the person who started/);
  await refused(as(B, "select public.decide_lobby_place($1, true)", [asked.id]), /can change this walk/);
  await refused(as(B, "select public.edit_lobby($1, 1, 'Mine', null, '[]')", [lobby]), /suggest places/);
  const added = (await as(D, "select public.decide_lobby_place($1, true) as r", [asked.id])).rows[0].r;
  assert.deepEqual([added.applied, added.lobby.stops.map(stop => stop.placeId), added.lobby.version], [true, ["p-copley", "p-fan"], 2]);
  assert.equal((await as(A, "select public.decide_lobby_place($1, true) as r", [asked.id])).rows[0].r.applied, false);
  assert.equal((await plan(lobby)).stops.length, 2);
  // someone still holding the plan as it was gets the new one back instead of overwriting it
  const late = (await as(A, "select public.edit_lobby($1, 1, 'Saturday', null, $2) as r", [lobby, JSON.stringify([PLACE])])).rows[0].r;
  assert.deepEqual([late.applied, late.lobby.stops.length], [false, 2]);
  const other = n => ({ name: `Stop ${n}`, placeId: `p-${n}`, point: [42.35, -71.06] });
  for (const n of [1, 2, 3]) await as(A, "select public.decide_lobby_place($1, true)", [(await send(D, lobby, { place: other(n) })).id]);
  const sixth = await send(D, lobby, { place: other(4) });
  await refused(as(A, "select public.decide_lobby_place($1, true)", [sixth.id]), /five stops/);
  assert.equal((await reads(A, lobby)).at(-1).status, "suggested", "a refusal leaves it open");
  await as(D, "select public.decide_lobby_place($1, false)", [sixth.id]);
});

test("blocking someone you're planning with ends the conversation between you", async () => {
  const lobby = await lobbyWith(A, [E, "joined"]);
  await send(E, lobby, { body: "Hey" });
  await as(A, "insert into public.blocks (blocked) values ($1)", [E]);
  assert.equal((await reads(E, lobby)).length, 0);
  await refused(send(E, lobby, { body: "Hey?" }), /not on this walk/);
  await sql("delete from public.blocks");
});

// ---------- found by the independent review, 2026-12-20: each was a way round a rule above ----------
test("a profile picture is read only as its own person's: naming someone else's file doesn't open it", async () => {
  const path = `${A}/me.jpg`, sees = async who => (await as(who, "select 1 from storage.objects where name = $1", [path])).rows.length;
  await sql("insert into storage.objects (bucket_id, name) values ('profile-avatars', $1)", [path]);
  await sql("update public.profiles set avatar_path = $2 where id = $1", [A, path]);
  assert.deepEqual([await sees(A), await sees(B), await sees(E)], [1, 1, 0]);
  await as(E, "update public.profiles set avatar_path = $2 where id = $1", [E, path]);
  assert.equal(await sees(E), 0);
  await as(E, "update public.profiles set avatar_path = null where id = $1", [E]);
  await share(A, "public"); // now E may see who A is, picture included
  assert.equal(await sees(E), 1);
  await as(A, "insert into public.blocks (blocked) values ($1)", [E]);
  await as(E, "update public.profiles set avatar_path = $2 where id = $1", [E, path]);
  assert.equal(await sees(E), 0);
  await sql("update public.profiles set avatar_path = null"); await sql("delete from public.blocks"); await sql("delete from storage.objects"); await sql("delete from public.walk_shares");
});

test("someone who can only suggest stays that way through leaving and coming back, and can't bring an editor", async () => {
  const lobby = await lobbyWith(A, [B, "joined"]);
  const canEdit = async who => (await sql("select can_edit from public.lobby_members where lobby_id = $1 and user_id = $2", [lobby, who])).rows[0]?.can_edit;
  await as(A, "select public.set_lobby_editing($1, $2, false)", [lobby, B]);
  const { token } = (await as(A, "select * from public.set_lobby_link($1, true)", [lobby])).rows[0];
  await as(B, "select public.leave_lobby($1)", [lobby]);
  await as(B, "select public.join_lobby_by_link($1)", [token]);
  assert.equal(await canEdit(B), false);
  await sql("insert into public.friendships (requester, addressee, status) values ($1, $2, 'accepted')", [B, D]);
  await as(B, "select public.invite_to_lobby($1, $2)", [lobby, D]);
  await as(D, "select public.accept_lobby_invite($1)", [lobby]);
  assert.equal(await canEdit(D), false);
  await as(D, "select public.leave_lobby($1)", [lobby]); await as(D, "select public.join_lobby_by_link($1)", [token]);
  assert.equal(await canEdit(D), false);
  await as(A, "select public.set_lobby_editing($1, $2, true)", [lobby, D]); // the owner's say
  await as(D, "select public.leave_lobby($1)", [lobby]); await as(D, "select public.join_lobby_by_link($1)", [token]);
  assert.equal(await canEdit(D), true);
  await sql("delete from public.friendships where requester = $1", [B]);
});

test("nothing oversized or impossible is stored: names, titles, comments, coordinates", async () => {
  await as(D, "update public.profiles set display_name = $2 where id = $1", [D, "x".repeat(200000)]);
  assert.equal((await sql("select char_length(display_name) as n from public.profiles where id = $1", [D])).rows[0].n, 40);
  await sql("update public.profiles set display_name = 'dev' where id = $1", [D]);
  const pad = " ".repeat(100000);
  const open = await share(A, "public", { title: `Loop${pad}`, caption: `Hi${pad}` });
  await as(D, "insert into public.share_comments (share_id, body) values ($1, $2)", [open.id, `Nice${pad}`]);
  const row = (await sql("select char_length(title) as t, char_length(caption) as c, (select char_length(body) from public.share_comments) as b from public.walk_shares")).rows[0];
  assert.deepEqual([row.t, row.c, row.b], [4, 2, 4]);
  for (const audience of ["friends", "public"])
    for (const stops of [[null, 7], [{ ...PLACE, point: [1e300, 1e300] }], [{ ...PLACE, point: [91, 0] }], [{ ...PLACE, name: `x${pad}` }]]) await refused(share(A, audience, { stops }), /named places/);
  const lobby = await lobbyWith(A);
  await refused(send(A, lobby, { place: { ...PIER, point: [1e300, 0] } }));
  await sql("delete from public.walk_shares");
});

test("a walk held back can't be taken down and put up again; once cleared it can", async () => {
  const put = () => as(A, "insert into public.walk_shares (source_key, title, area, stops, audience) values ('same-walk', 'Loop', 'Back Bay', $1, 'public') returning id", [JSON.stringify([PLACE])]);
  const { id } = (await put()).rows[0];
  await sql("select private.moderate('share', $1, true)", [id]);
  await as(A, "update public.walk_shares set title = 'Still mine to edit' where id = $1", [id]);
  await as(A, "delete from public.walk_shares where id = $1", [id]);
  await refused(put(), /reported/);
  await refused(as(A, "insert into public.walk_shares (source_key, title, stops, audience) values ('same-walk', 'Loop', $1, 'friends')", [JSON.stringify([PLACE])]), /reported/);
  await sql("select private.moderate('share', $1, false)", [id]);
  await put();
  await sql("delete from public.walk_shares");
});

test("a block hides the conversation on someone else's walk too, and you can take back your words after leaving", async () => {
  const lobby = await lobbyWith(B, [A, "joined"], [E, "joined"]);
  const said = await send(A, lobby, { body: "I live by the pier" });
  assert.equal((await reads(E, lobby)).length, 1);
  await as(A, "insert into public.blocks (blocked) values ($1)", [E]);
  assert.equal((await reads(E, lobby)).length, 0);
  assert.equal((await reads(B, lobby)).length, 1);
  await as(A, "select public.leave_lobby($1)", [lobby]);
  await as(A, "select public.remove_lobby_message($1)", [said.id]);
  assert.deepEqual((await reads(B, lobby)).map(row => [row.body, row.removed]), [[null, true]]);
  await sql("delete from public.blocks");
});

test("a share says its day and never its time, and still sorts newest first", async () => {
  await sql("delete from private.action_counts");
  const midnight = (await sql("select date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' as day")).rows[0].day;
  for (const title of ["First", "Second", "Third"]) await share(A, "public", { title });
  for (const [who, scope] of [[D, "community"], [B, "friends"]]) {
    const rows = await walks(who, scope);
    assert.deepEqual(rows.map(row => row.title), ["Third", "Second", "First"]);
    for (const row of rows) assert.ok(row.at - midnight < 1000, String(row.at));
  }
  assert.ok((await as(B, "select created_at from public.walk_shares")).rows.every(row => row.created_at - midnight < 1000));
  await sql("delete from public.walk_shares");
});

test("updating a public walk doesn't use up the day's shares; its id opens nothing signed out, and can't be reused", async () => {
  await sql("delete from private.action_counts");
  const put = title => as(E, "insert into public.walk_shares (source_key, title, stops, audience) values ('one', $1, $2, 'public') on conflict (owner, source_key) do update set title = excluded.title, audience = excluded.audience returning id", [title, JSON.stringify([PLACE])]);
  let id;
  for (let i = 0; i < 12; i++) id = (await put(`Take ${i}`)).rows[0].id;
  assert.equal((await as(null, "select * from public.walk_share_by_link($1)", [id])).rows.length, 0);
  await as(E, "update public.walk_shares set audience = 'link' where id = $1", [id]);
  assert.equal((await as(null, "select * from public.walk_share_by_link($1)", [id])).rows.length, 1);
  await as(E, "delete from public.walk_shares");
  await as(D, "insert into public.walk_shares (id, source_key, title, stops, audience) values ($1, 'mine', 'Not theirs', $2, 'link')", [id, JSON.stringify([PLACE])]);
  assert.equal((await as(null, "select * from public.walk_share_by_link($1)", [id])).rows.length, 0);
  await sql("delete from public.walk_shares"); await sql("delete from private.action_counts");
});

test("a long comment thread shows its latest, in order", async () => {
  const { id } = await share(A, "friends");
  await sql("insert into public.share_comments (share_id, author, body, created_at) select $1, $2, 'n' || n, now() + n * interval '1 second' from generate_series(1, 201) n", [id, B]);
  const said = (await as(A, "select body from public.share_talk($1)", [id])).rows.map(row => row.body);
  assert.deepEqual([said.length, said[0], said.at(-1)], [200, "n2", "n201"]);
  await sql("delete from public.walk_shares");
});

test("deleting an account takes everything of theirs with it, and nobody else's; photos have to go first", async () => {
  const mine = await share(C, "public"), lobby = await lobbyWith(A, [C, "joined"]), theirPlan = await lobbyWith(C, [A, "joined"]);
  const kept = await share(A, "public");
  await send(C, lobby, { body: "Bye" }); await send(A, lobby, { body: "Bye!" });
  await as(C, "insert into public.share_comments (share_id, body) values ($1, 'Nice')", [kept.id]);
  await as(C, "insert into storage.objects (bucket_id, name) values ('share-photos', $1)", [`${C}/${mine.id}/one.jpg`]);
  await refused(as(null, "select public.delete_my_account()"), /permission denied/);
  await refused(as(C, "select public.delete_my_account()"), /photos are still there/);
  await sql("delete from storage.objects");
  await as(C, "select public.delete_my_account()");
  for (const [table, column] of [["public.profiles", "id"], ["public.walk_shares", "owner"], ["public.share_comments", "author"], ["public.lobby_messages", "author"], ["public.lobbies", "owner"], ["public.lobby_members", "user_id"], ["private.action_counts", "user_id"], ["auth.users", "id"]])
    assert.equal((await sql(`select 1 from ${table} where ${column} = $1`, [C])).rows.length, 0, table);
  assert.equal((await reads(A, lobby)).length, 1);
  assert.equal((await walks(A, "one", kept.id)).length, 1);
  assert.equal((await sql("select 1 from public.lobbies where id = $1", [theirPlan])).rows.length, 0);
});

test("every new table has row level security, and signed-out visitors can call only what a link needs", async () => {
  const open = (await sql(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`)).rows;
  assert.deepEqual(open, []);
  const callable = (await sql(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute') and p.prorettype <> 'trigger'::regtype order by 1`)).rows.map(row => row.proname);
  // the two usage-data ones take a visitor's events before any session (supabase/tests/attacks-analytics.test.mjs)
  assert.deepEqual(callable, ["forget_my_analytics", "log_events", "username_available", "walk_share_by_link"]);
});
