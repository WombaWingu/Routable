// Who may do what, tried rather than described: every kind of account attempts every social action against the real
// migrations, each attempt undone. "yes" means it returned or changed something; "no" means refused or nothing there.
// Print it as a table for the report: MATRIX=1 node --test supabase/tests/access-matrix.test.mjs
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { actor, boot, ids } from "./pglite.mjs";

const { A, B, G, H } = ids, id = n => `00000000-0000-4000-8000-0000000002${String(n).padStart(2, "0")}`;
const [STRANGER, BLOCKED, INVITED, REMOVED, MOD, HELD, SUGGESTER, HELD_MATE] = [1, 2, 3, 4, 5, 6, 7, 8].map(id);
const STOPS = JSON.stringify([{ name: "Copley Square", placeId: "p-copley", point: [42.3499, -71.0765] }]);
const GARDEN = { name: "Public Garden", placeId: "p-garden", point: [42.3541, -71.0704] };
const at = {}; // what's there to try things on
let db;

before(async () => {
  db = await boot();
  const as = actor(db), sql = (text, params) => db.query(text, params), first = async promise => Object.values((await promise).rows[0])[0];
  for (const [who, username] of Object.entries({ [STRANGER]: "stranger", [BLOCKED]: "blocked", [INVITED]: "invited", [REMOVED]: "removed", [MOD]: "moderator", [HELD]: "heldback", [SUGGESTER]: "suggester", [HELD_MATE]: "heldmate" }))
    await sql("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [who, `${username}@example.invalid`, JSON.stringify({ username })]);
  await sql("update private.app_switches set is_on = true where name = 'community'");
  await sql("insert into private.moderators (user_id) values ($1)", [MOD]);
  await sql("alter table public.friendships disable trigger user"); // friendships made directly: how they're made is tested elsewhere
  for (const friend of [B, BLOCKED, INVITED, REMOVED, SUGGESTER, HELD_MATE]) await sql("insert into public.friendships (requester, addressee, status) values ($1, $2, 'accepted')", [A, friend]);
  await sql("alter table public.friendships enable trigger user");
  for (const audience of ["friends", "public"]) {
    const share = at[audience] = await first(as(A, "insert into public.walk_shares (source_key, title, stops, audience) values ($1, $1, $2, $1) returning id", [audience, STOPS]));
    await as(A, "insert into storage.objects (bucket_id, name) values ('share-photos', $1)", [`${A}/${share}/one.jpg`]);
    await as(A, "update public.walk_shares set photo_path = $2 where id = $1", [share, `${A}/${share}/one.jpg`]);
  }
  await as(A, "insert into public.profile_state (user_id, data) values ($1, '{\"completions\": []}')", [A]);
  at.comment = await first(as(B, "insert into public.share_comments (share_id, body) values ($1, 'Lovely') returning id", [at.public]));
  await as(STRANGER, "insert into public.reports (reported_user, comment_id, reason) values ($1, $2, 'offensive')", [B, at.comment]);
  at.lobby = await first(as(A, "select (public.create_lobby('Saturday', null, $1)).id", [STOPS]));
  for (const who of [B, BLOCKED, INVITED, REMOVED, SUGGESTER, HELD_MATE]) await as(A, "select public.invite_to_lobby($1, $2)", [at.lobby, who]);
  for (const who of [B, BLOCKED, REMOVED, SUGGESTER, HELD_MATE]) await as(who, "select public.accept_lobby_invite($1)", [at.lobby]);
  await as(A, "select public.set_lobby_editing($1, $2, false)", [at.lobby, SUGGESTER]);
  at.link = await first(as(A, "select token from public.set_lobby_link($1, true)", [at.lobby]));
  await as(G, "select public.join_lobby_by_link($1)", [at.link]);
  at.place = await first(as(B, "select (public.send_lobby_message(gen_random_uuid(), $1, null, $2)).id", [at.lobby, JSON.stringify(GARDEN)]));
  await as(A, "select public.remove_from_lobby($1, $2)", [at.lobby, REMOVED]);
  at.link = await first(sql("select token from public.lobby_links where lobby_id = $1", [at.lobby])); // removing someone renews it
  await as(A, "select public.leave_lobby($1)", [await first(as(A, "select (public.create_lobby('Spare', null, $1)).id", [STOPS]))]);
  await as(A, "insert into public.blocks (blocked) values ($1)", [BLOCKED]);
  await sql("insert into private.hidden_content (kind, id) values ('person', $1), ('person', $2)", [HELD, HELD_MATE]);
});

async function can(who, sql, params = []) {
  const guest = who === G || who === H;
  await db.exec("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(who ? { sub: who, role: "authenticated", is_anonymous: guest } : { role: "anon" })]);
    await db.exec(`set local role ${who ? "authenticated" : "anon"}`);
    const { rows, affectedRows } = await db.query(sql, params);
    return rows.length > 0 || affectedRows > 0 ? "yes" : "no";
  } catch (error) {
    if (!["42501", "23514", "23505"].includes(error.code)) throw error; // not a refusal (nor "you already are"): the attempt itself is broken
    return "no";
  } finally { await db.exec("rollback"); }
}

const WALKS = { owner: A, friend: B, stranger: STRANGER, blocked: BLOCKED, moderator: MOD, "held back": HELD, guest: H, "signed out": null };
const PLANS = { owner: A, "may edit": B, "may only suggest": SUGGESTER, "guest by link": G, "held back": HELD_MATE, invited: INVITED, removed: REMOVED, blocked: BLOCKED, stranger: STRANGER, moderator: MOD, "signed out": null };
const see = share => ["select 1 from public.shared_walks('one', $1)", () => [at[share]]];
const photo = share => ["select 1 from storage.objects where name = $1", () => [`${A}/${at[share]}/one.jpg`]];
const comment = share => ["insert into public.share_comments (share_id, body) values ($1, 'Hi') returning id", () => [at[share]]];

// one letter a column, in the order above: y may, - may not
const walkRules = [
  ["Read the walks someone finished (their history)", "y-------", "select 1 from public.profile_state where user_id = $1", () => [A]],
  ["See a walk for friends", "yy------", ...see("friends")],
  ["See its photo", "yy------", ...photo("friends")],
  ["Comment on it", "yy------", ...comment("friends")],
  ["See a walk for everyone", "yyy-yy--", ...see("public")],
  ["See its photo", "yyy-yy--", ...photo("public")],
  ["Comment on it", "yyy-y---", ...comment("public")],
  ["Say \"I'd walk this\"", "yyy-yy--", "insert into public.share_reactions (share_id) values ($1) returning share_id", () => [at.public]],
  ["Change who sees it", "y-------", "update public.walk_shares set audience = 'friends' where id = $1 returning id", () => [at.public]],
  ["Take it down", "y-------", "delete from public.walk_shares where id = $1 returning id", () => [at.public]],
  ["Remove a friend's comment from it", "yy------", "delete from public.share_comments where id = $1 returning id", () => [at.comment]],
  ["Report it", "-yy-yy--", "insert into public.reports (reported_user, share_id, reason) values ($1, $2, 'spam')", () => [A, at.public]],
  ["Find the owner by username", "-yy-yy--", "select 1 from public.search_people('alice_a')"],
  ["Ask to be friends", "--y-y---", "insert into public.friendships (addressee) values ($1) returning addressee", () => [A]],
  ["Start planning a walk with friends", "yyyyy---", "select public.create_lobby('Sunday', null, $1)", () => [STOPS]],
  ["Join a walk planned together by its link", "yyy-y-y-", "select public.join_lobby_by_link($1)", () => [at.link]],
  ["Read reports", "----y---", "select 1 from public.report_cases('open')"],
  ["Decide a report", "----y---", "select public.decide_report('comment', $1, true)", () => [at.comment]],
  ["Add yourself as a moderator", "--------", "insert into private.moderators (user_id) values (auth.uid()) returning user_id"],
];
const planRules = [
  ["Open a walk planned together", "yyyyyy-----", "select 1 from public.lobbies where id = $1", () => [at.lobby]],
  ["Change its stops or name", "yy-y-------", "select public.edit_lobby($1, (select version from public.lobbies where id = $1), 'New name', null, $2)", () => [at.lobby, STOPS]],
  ["Read its conversation", "yyyyy------", "select 1 from public.lobby_messages where lobby_id = $1", () => [at.lobby]],
  ["Write in it", "yyyy-------", "select public.send_lobby_message(gen_random_uuid(), $1, 'Hello')", () => [at.lobby]],
  ["Suggest a place", "yyyy-------", "select public.send_lobby_message(gen_random_uuid(), $1, null, $2)", () => [at.lobby, JSON.stringify(GARDEN)]],
  ["Add a suggested place", "yy-y-------", "select public.decide_lobby_place($1, true)", () => [at.place]],
  ["Decide who may edit", "y----------", "select public.set_lobby_editing($1, $2, false)", () => [at.lobby, B]],
  ["Accept an invitation to it", "-----y-----", "select public.accept_lobby_invite($1)", () => [at.lobby]],
  ["Take someone off it", "y----------", "select public.remove_from_lobby($1, $2)", () => [at.lobby, B]],
];

const tried = async (rules, people) => {
  const rows = [];
  for (const [what, , sql, params = () => []] of rules) {
    const row = [what];
    for (const who of Object.values(people)) row.push(await can(who, sql, params()));
    rows.push(row);
  }
  return rows;
};
for (const [name, rules, people] of [["walks", walkRules, WALKS], ["plans", planRules, PLANS]]) test(`who may do what: ${name}`, async () => {
  const rows = await tried(rules, people), head = Object.keys(people);
  if (process.env.MATRIX) console.log([`| | ${head.join(" | ")} |`, `|---|${head.map(() => "---|").join("")}`, ...rows.map(([what, ...cells]) => `| ${what} | ${cells.map(cell => cell === "yes" ? "yes" : "·").join(" | ")} |`)].join("\n"));
  assert.deepEqual(rows.map(([what, ...cells]) => `${what}: ${cells.map(cell => cell === "yes" ? "y" : "-").join("")}`), rules.map(([what, expected]) => `${what}: ${expected}`));
});
