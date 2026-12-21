// QA, R11 fixes (docs/reviews/2026-12-20-qa-analytics-fixes.md): what analytics.recommendation_acceptance_weekly reads from
// rows QA writes, on PGlite with every migration (supabase/tests/pglite.mjs, as the repo's SQL tests run), independent of
// supabase/tests/metrics.test.mjs. No browser, no server: a database in this process. Result kind: "mocked" (PGlite, not
// production).
import { webcrypto } from "node:crypto";
import { actor, boot, dayUuidV7, seedEvents } from "../supabase/tests/pglite.mjs";
import { expect, test } from "@playwright/test";

const uuid = () => webcrypto.randomUUID();
let db;
test.beforeAll(async () => { db = await boot(); });
test.afterAll(async () => { await db?.close(); });

/** One event as the client records it; `day` is its Boston day, `session` its app open. */
const event = (name, props, { day, session, seq, install, internal = false }) => ({ event_id: dayUuidV7(day), install_id: install, user_id: null,
  session_id: session, seq, name, props, occurred_on: day, app_version: "qa", tester: null, internal });
const week = async day => (await db.query(`select date_trunc('week', $1::date)::date::text w`, [day])).rows[0].w;
const row = async day => (await db.query(`select numerator::int n, denominator::int d from analytics.recommendation_acceptance_weekly where week = $1::date`, [await week(day)])).rows[0];

test("V1 recommendation acceptance: each surface's shown counts in the denominator; opens from suggestion or discover started later in the same app open, once per walk, in the numerator", async () => {
  test.setTimeout(60_000);
  const install = uuid(), SUN = "2026-12-13", MON = "2026-12-14", at = (session, day = SUN) => ({ day, session, install });
  const [s1, s2, s3, s4, s5, s6, s7, s8, s9] = Array.from({ length: 9 }, uuid);
  const opened = (walk_id, source, o) => event("walk_opened", { walk_id, source }, o);
  const began = (walk_id, origin, o) => event("walk_started", { walk_session: uuid(), walk_id, source_kind: "premade", origin }, o);
  const shown = (surface, count, o) => event("suggestions_shown", { surface, count }, o);
  await seedEvents(db, [
    shown("right_now", 3, { ...at(s1), seq: 0 }), opened("harbor", "discover", { ...at(s1), seq: 1 }), began("harbor", "discover", { ...at(s1), seq: 2 }),   // 1
    opened("north-end", "discover", { ...at(s1), seq: 3 }),                                                                         // opened, never started: 0
    shown("pick_a_place", 3, { ...at(s2), seq: 0 }), opened("preview:aaaaaaaaaaaaaaaa", "suggestion", { ...at(s2), seq: 1 }),
    began("preview:aaaaaaaaaaaaaaaa", "suggestion", { ...at(s2), seq: 2 }), opened("preview:aaaaaaaaaaaaaaaa", "suggestion", { ...at(s2), seq: 3 }),
    began("preview:aaaaaaaaaaaaaaaa", "suggestion", { ...at(s2), seq: 4 }),                                                         // opened and started twice: 1
    shown("near_me", 2, { ...at(s3), seq: 0 }), opened("esplanade", "catalogue", { ...at(s3), seq: 1 }), began("esplanade", "catalogue", { ...at(s3), seq: 2 }),   // not recommended: 0
    began("common", "discover", { ...at(s4), seq: 0 }), opened("common", "discover", { ...at(s4), seq: 1 }),                      // started before the open: 0
    opened("fenway", "suggestion", { ...at(s5), seq: 0 }), began("fenway", "suggestion", { ...at(s6), seq: 0 }),                  // started in another app open: 0
    shown("build_from_here", 1, { ...at(s7), seq: 0 }), opened("preview:bbbbbbbbbbbbbbbb", "suggestion", { ...at(s7), seq: 1 }),
    began("preview:bbbbbbbbbbbbbbbb", "suggestion", { ...at(s7), seq: 2 }),                                                         // 1
    shown("after_event", 2, { ...at(s8), seq: 0 }), opened("preview:cccccccccccccccc", "suggestion", { ...at(s8), seq: 1 }),
    began("custom:cccccccccccccccc", "suggestion", { ...at(s8), seq: 2 }),                                                          // a different walk_id at the start: 0
    // the team's own (internal): in neither count
    shown("right_now", 5, { ...at(uuid()), seq: 0, internal: true }),
    // an app open across Sunday midnight: shown and opened on Sunday, started on Monday. Counted in the open's week
    shown("right_now", 3, { ...at(s9), seq: 0 }), opened("castle-island", "discover", { ...at(s9), seq: 1 }), began("castle-island", "discover", { ...at(s9, MON), seq: 2 }),
  ]);
  const internalOpen = uuid();
  await seedEvents(db, [opened("harbor", "discover", { ...at(internalOpen), seq: 0, internal: true }), began("harbor", "discover", { ...at(internalOpen), seq: 1, internal: true })]);
  expect(await row(SUN)).toEqual({ n: 4, d: 14 });             // harbor, the pick twice-opened once, the build, castle-island; 3+3+2+1+2+3
  expect(await row(MON)).toBeUndefined();                       // a start alone makes no row for its week
  expect(await week(SUN)).not.toBe(await week(MON));
});

test("V2 log_events, as the client sends them: the new surfaces, origin made and a count-free history_deleted are taken; a history_deleted with the old counts is refused whole, never stored", async () => {
  const as = actor(db);
  const me = uuid();
  await db.query(`insert into auth.users (id, email) values ($1, $2)`, [me, `${me}@example.invalid`]);
  const today = (await db.query(`select (now() at time zone 'America/New_York')::date::text d`)).rows[0].d;
  const install = uuid(), session = uuid();
  const o = seq => ({ day: today, session, seq, install });
  const strip = e => { const { user_id, ...rest } = e; return rest; };
  const events = [
    event("suggestions_shown", { surface: "after_event", count: 2 }, o(0)),
    event("suggestions_shown", { surface: "build_from_here", count: 1 }, o(1)),
    event("walk_started", { walk_session: uuid(), walk_id: "custom:abcdefghabcdefgh", source_kind: "custom", origin: "made" }, o(2)),
    event("walk_started", { walk_session: uuid(), walk_id: "esplanade", source_kind: "premade", origin: "today", prompt: "next_up" }, o(3)),
    event("history_deleted", { scope: "account" }, o(4)),
    event("history_deleted", { scope: "account", walks: 3, photos: 2 }, o(5)),
  ].map(strip);
  const answer = (await as(me, `select public.log_events($1::jsonb) j`, [JSON.stringify(events)])).rows[0].j;
  const stored = (await db.query(`select name, props from public.analytics_events where session_id = $1 order by seq`, [session])).rows;
  test.info().annotations.push({ type: "log_events answer", description: JSON.stringify(answer) });
  expect(answer).toMatchObject({ inserted: 5, invalid: 1 });                         // the old shape (seq 5) is the one refused
  expect(stored.map(r => r.name)).toEqual(["suggestions_shown", "suggestions_shown", "walk_started", "walk_started", "history_deleted"]);
  expect(stored.filter(r => r.name === "walk_started").map(r => [r.props.origin, r.props.prompt ?? null])).toEqual([["made", null], ["today", "next_up"]]);
  for (const r of stored.filter(r => r.name === "history_deleted")) expect(r.props).toEqual({ scope: "account" });
  expect(stored.filter(r => r.name === "suggestions_shown").map(r => r.props.surface)).toEqual(["after_event", "build_from_here"]);
});
