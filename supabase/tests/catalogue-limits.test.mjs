// The shared catalogue: what a session may add to places, and who counts towards "Walked by"
// (20261222120000_catalogue_limits.sql).
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { actor, boot, ids } from "./pglite.mjs";

const { A, B, G, H } = ids;
const google = n => `ChIJ${String(n).padStart(23, "0")}`;
let db, as;
before(async () => { db = await boot(); as = actor(db); });
// what lib/activity-stops.mjs sends: every stop of the walk, the ones already there skipped
const add = (who, list) => as(who, `insert into public.places (google_place_id) select unnest($1::text[]) on conflict (google_place_id) do nothing`, [list]);

test("a place is a Google place id's shape, whoever adds it", async () => {
  await add(G, [google(1), "Ei1bc3Rvbl9hZGRyZXNz".padEnd(206, "x")]); // an address id is long
  for (const bad of ["", "short", "x".repeat(301), "ChIJ<script>alert(1)</script>", `${google(1)} `]) await assert.rejects(add(A, [bad]), /check constraint/, JSON.stringify(bad));
  await assert.rejects(add(null, [google(2)]), /permission denied/);
});

test("200 new places a day each; places already there never use it up", async () => {
  const mine = Array.from({ length: 200 }, (_, n) => google(1000 + n));
  await add(A, mine);
  for (let n = 0; n < 3; n += 1) await add(A, mine.slice(0, 25)); // saving walks among known places
  await assert.rejects(add(A, [google(5000)]), /That’s a lot in a short time/);
  assert.equal((await db.query("select count(*)::int as n from public.places where google_place_id = $1", [google(5000)])).rows[0].n, 0);
  await add(B, [google(5000)]); // someone else's day is their own
});

test("Walked by counts accounts once each, and never guests", async () => {
  const route = randomUUID();
  await db.query("insert into public.popular_routes (id, name) values ($1, 'Harbor')", [route]);
  await db.query("insert into public.popular_route_stops (popular_route_id, position, place_id) select $1, 1, id from public.places limit 1", [route]);
  const walkedBy = async () => (await db.query("select completed_users as n from public.popular_routes where id = $1", [route])).rows[0].n;
  const finish = who => as(who, "select public.complete_shared_route($1, $2, now())", [randomUUID(), route]);
  await finish(G); await finish(H);
  assert.equal(await walkedBy(), 0);
  await finish(A); await finish(A); await finish(B);
  assert.equal(await walkedBy(), 2);
  await as(B, "delete from public.activities where popular_route_id = $1", [route]);
  assert.equal(await walkedBy(), 1);
});
