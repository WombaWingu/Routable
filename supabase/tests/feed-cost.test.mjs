// The Feed's rule about who sees what, written for speed (20261222024601_feed_cost.sql), against the helpers it's made of.
import test from "node:test";
import assert from "node:assert/strict";
import { actor, boot } from "./pglite.mjs";

const person = n => `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`;
const PEOPLE = 14, WALKS = 60, STOPS = JSON.stringify([{ name: "Copley Square", placeId: "p-copley", point: [42.3499, -71.0765] }]);

/** Friends, blocks, hidden things and walks in every combination, the same on every run. */
async function world(db) {
  let seed = 7;
  const dice = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let n = 1; n <= PEOPLE; n += 1) await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [person(n), `u${n}@example.invalid`, JSON.stringify({ username: `user_${n}` })]);
  await db.exec("set session_replication_role = replica"); // the triggers would undo some of what's wanted here, such as friends who've blocked each other
  for (let a = 1; a <= PEOPLE; a += 1) for (let b = a + 1; b <= PEOPLE; b += 1) {
    const [one, two] = dice(2) ? [a, b] : [b, a];
    if (dice(3) === 0) await db.query("insert into public.friendships (requester, addressee, status) values ($1, $2, $3)", [person(one), person(two), dice(4) ? "accepted" : "pending"]);
    if (dice(7) === 0) await db.query("insert into public.blocks (blocker, blocked) values ($1, $2)", [person(one), person(two)]);
  }
  const walks = [];
  for (let n = 1; n <= WALKS; n += 1) {
    const open = dice(2) === 0, at = new Date(Date.UTC(2026, 11, 1, 0, Math.floor(n / 2))); // two at each moment, so the id has to settle the order
    walks.push((await db.query("insert into public.walk_shares (owner, source_key, title, stops, audience, created_at, public_at) values ($1, $2, $3, $4, $5, $6, $7) returning id",
      [person(1 + dice(PEOPLE)), `k${n}`, `Walk ${n}`, STOPS, open ? "public" : "friends", at, open ? at : null])).rows[0].id);
    for (let k = 0; k < 3; k += 1) await db.query("insert into public.share_comments (share_id, author, body) values ($1, $2, 'x')", [walks.at(-1), person(1 + dice(PEOPLE))]);
  }
  for (const walk of walks) if (dice(9) === 0) await db.query("insert into private.hidden_content (kind, id, reason) values ('share', $1, 'x')", [walk]);
  await db.query("insert into private.hidden_content (kind, id, reason) values ('person', $1, 'x')", [person(3)]);
  await db.exec("insert into private.hidden_content (kind, id, reason) select 'comment', id, 'x' from public.share_comments order by id limit 15; set session_replication_role = origin");
}
const RULE = `(s.owner = u.id or (not private.is_hidden('share', s.id) and not private.is_hidden('person', s.owner) and not private.blocked_between(s.owner, u.id)
  and (private.are_friends(s.owner, u.id) or (s.audience = 'public' and private.switched_on('community')))))`;

for (const community of [true, false]) test(`who sees which walk and comment is what the helpers say, Community ${community ? "open" : "closed"}`, async () => {
  const db = await boot(), as = actor(db);
  await world(db);
  await db.query("update private.app_switches set is_on = $1 where name = 'community'", [community]);
  const walks = (await db.query(`select count(*)::int as pairs, count(*) filter (where ${RULE})::int as seen,
    count(*) filter (where ${RULE} is distinct from private.can_see_share(s.id, u.id))::int as wrong from public.walk_shares s, auth.users u`)).rows[0];
  assert.equal(walks.wrong, 0);
  assert.ok(walks.seen > 50 && walks.seen < walks.pairs - 50, `both answers happen: ${walks.seen} of ${walks.pairs}`);
  const comments = (await db.query(`select count(*) filter (where (c.author = u.id or ((private.can_see_share(c.share_id, c.author)
      or exists (select 1 from public.walk_shares s where s.id = c.share_id and s.owner = u.id and (private.is_hidden('share', s.id) or private.is_hidden('person', s.owner)))) and not private.blocked_between(c.author, u.id)
    and not private.is_hidden('comment', c.id) and not private.is_hidden('person', c.author))) is distinct from private.comment_shows(c.id, c.share_id, c.author, u.id))::int as wrong from public.share_comments c, auth.users u`)).rows[0];
  assert.equal(comments.wrong, 0);

  // every list, read a page at a time, is exactly the walks the rule allows, newest first, none twice
  for (let n = 1; n <= PEOPLE; n += 1) for (const [scope, which, at, belongs] of [["community", null, "public_at", "s.audience = 'public' and private.switched_on('community')"],
    ["friends", null, "created_at", "(s.owner = u.id or private.are_friends(s.owner, u.id))"], ["person", person(1 + (n % PEOPLE)), "created_at", "s.owner = $2"]]) {
    const wanted = (await db.query(`select s.id from public.walk_shares s join auth.users u on u.id = $1 where ($2::uuid is null or true) and ${belongs} and ${RULE} order by s.${at} desc, s.id desc`, [person(n), which])).rows.map(row => row.id);
    const got = [];
    for (let page = [], turns = 0; turns < 20; turns += 1) {
      page = (await as(person(n), "select id, at from public.shared_walks($1, $2, $3, $4, 7)", [scope, which, page.at(-1)?.at ?? null, page.at(-1)?.id ?? null])).rows;
      got.push(...page.map(row => row.id));
      if (page.length < 7) break;
    }
    assert.deepEqual(got, wanted, `${scope} for person ${n}`);
  }
});
