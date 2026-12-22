// The proposed table for the recommender's inputs (supabase/proposed/place_facts.sql, applied here and nowhere else): it can feed every input, everyone may
// read it, nobody but the service role may write it, and a number out of range never gets in.
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placesFrom } from "../../lib/itinerary-data.mjs";
import { DEFAULTS, filterPlaces } from "../../lib/itinerary.mjs";
import { actor, boot, fails, ids } from "./pglite.mjs";

const PIER = "ChIJ_test_place_pier", OTHER = "ChIJ_test_place_other", NOWHERE = "ChIJ_test_place_nowhere"; // the shape catalogue_limits asks of an id
const ROW = { google_place_id: PIER, category: "park", architecture: 0.35, nature: 0.9, food: 0, culture: 0.4, entertainment: 0.2, history: 0.3, shopping: 0, lively: 0.6, typical_cost_cents: 450, visit_minutes: 25,
  hours: { periods: [{ open: { day: 0, hour: 0, minute: 0 } }] }, hours_checked_on: "2026-12-20", source: "Visited", checked_on: "2026-12-20" };
let db, as;
const insert = (row, run = (sql, params) => db.query(sql, params)) => run("insert into public.place_facts select * from jsonb_populate_record(null::public.place_facts, $1::jsonb)", [JSON.stringify(row)]);

before(async () => {
  db = await boot(); as = actor(db);
  await db.exec(readFileSync(new URL("../proposed/place_facts.sql", import.meta.url), "utf8"));
  await db.exec(`insert into public.places (google_place_id) values ('${PIER}'), ('${OTHER}')`);
  await insert(ROW);
});

test("a row supplies every input the algorithm needs from us, over the type Google gives the place", async () => {
  const { rows } = await as(null, `select google_place_id, category, architecture::float8, nature::float8, food::float8, culture::float8,
    entertainment::float8, history::float8, shopping::float8, lively::float8, typical_cost_cents / 100.0::float8 as cost, visit_minutes as "visitTime", hours from public.place_facts`);
  const facts = new Map(rows.map(({ google_place_id, hours, ...own }) => [google_place_id, own]));
  const [place] = placesFrom({ point: [42.36, -71.03] }, [{ placeId: PIER, name: "Piers Park", primaryType: "sports_school", lat: 42.361, lng: -71.031, hours: rows[0].hours }], new Date(), facts);
  const { architecture, nature, food, culture, entertainment, history, shopping, lively, category, cost, visitTime, isOpen } = place;
  assert.deepEqual({ architecture, nature, food, culture, entertainment, history, shopping, lively, category, cost, visitTime, isOpen },
    { architecture: 0.35, nature: 0.9, food: 0, culture: 0.4, entertainment: 0.2, history: 0.3, shopping: 0, lively: 0.6, category: "park", cost: 4.5, visitTime: 25, isOpen: true });
  assert.equal(filterPlaces([place], DEFAULTS.constraints).length, 1);
});

test("signed out, a guest and an account can read it and none of them can change it", async () => {
  for (const who of [null, ids.G, ids.A]) {
    assert.equal((await as(who, "select 1 from public.place_facts")).rows.length, 1);
    assert.match(await fails(() => insert({ ...ROW, google_place_id: OTHER }, (sql, params) => as(who, sql, params))), /permission denied/);
    assert.match(await fails(() => as(who, "update public.place_facts set food = 1")), /permission denied/);
    assert.match(await fails(() => as(who, "delete from public.place_facts")), /permission denied/);
  }
});

test("what doesn't make sense is refused", async () => {
  const bad = { "an attribute over 1": { nature: 1.2 }, "below 0": { food: -0.1 }, "a gap": { culture: null }, "a negative cost": { typical_cost_cents: -1 }, "no time there": { visit_minutes: 0 },
    "hours nobody dated": { hours_checked_on: null }, "a date for no hours": { hours: null }, "hours in another shape": { hours: { monday: "9 to 5" } }, "no source": { source: " " }, "a place we don't have": { google_place_id: NOWHERE } };
  for (const [what, change] of Object.entries(bad)) assert.ok(await fails(() => insert({ ...ROW, google_place_id: OTHER, ...change })), what);
  assert.equal(await fails(() => insert({ ...ROW, google_place_id: OTHER, hours: null, hours_checked_on: null })), null, "unknown hours are fine");
});
