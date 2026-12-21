// Decision 18 (founder, 19 Dec; the memo's dated section): events may arrive up to 7 days late, so every window closes 7
// days after it ends and an erasure outlives the latest event it must refuse; the gate counts a tester under every cue,
// and its "of which" columns say the counts can overlap. Activation and social conversion per browser stand as built.
import { webcrypto } from "node:crypto";
import { boot, actor, ok, dayUuidV7, seedEvents } from "./pglite.mjs";

const db = await boot();
const as = actor(db);
const uuid = () => webcrypto.randomUUID();
const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const today = (await q(`select (now() at time zone 'America/New_York')::date::text d`))[0].d;
const shift = (day, k) => { const t = new Date(`${day}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };
const dayMinus = k => shift(today, -k);
const gateMinus = k => shift(today < "2027-01-31" ? today : "2027-01-31", -k);
const account = async () => { const id = uuid(); await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@example.invalid`]); return id; };
const guest = async () => { const id = uuid(); await db.query(`insert into auth.users (id, is_anonymous) values ($1, true)`, [id]); return id; };
const log = (user, events) => as(user, `select public.log_events($1::jsonb) j`, [JSON.stringify(events)]).then(r => r.rows[0].j, e => ({ error: e.message }));
let seq = 0;
const ev = (name, props, day, { install = uuid(), user_id = null, tester = null } = {}) =>
  ({ event_id: dayUuidV7(day), install_id: install, user_id, session_id: uuid(), seq: seq++, name, props, occurred_on: day, app_version: "t", tester });
const walk = (day, walkId, opts = {}) => {
  const ws = uuid();
  return [ev("walk_started", { walk_session: ws, walk_id: walkId, source_kind: walkId.includes(":") ? "shared_copy" : "premade", origin: opts.origin ?? "catalogue" }, day, opts),
    ...(opts.status === null ? [] : [ev("walk_ended", { walk_session: ws, status: "completed", stops_reached: 4, stops_total: 4, ms_since_start: 3600000 }, day, opts)])];
};

// --- rule 3: up to 7 days late ----------------------------------------------------------------------------------------------
const G = await guest();
const week = await log(G, walk(dayMinus(7), "harborwalk")), eight = await log(G, walk(dayMinus(8), "north-end"));
ok("a walk queued offline 7 days ago is accepted; 8 days ago is refused", week.inserted === 2 && eight.invalid === 2 && eight.inserted === 0, JSON.stringify({ week, eight }));

const outcome = async (ago, success, days) => (await q(`select analytics.window_outcome($1::date, $2::date, $3, null) o`, [dayMinus(ago), success, days]))[0].o;
// re-check L1: an event dated the window's last day can arrive 7 days later, so a window is final from its 8th day after
const closing = [await outcome(37, dayMinus(30), 30), await outcome(38, dayMinus(30), 30), await outcome(37, null, 30), await outcome(38, null, 30),
  await outcome(14, null, 7), await outcome(15, null, 7)];
ok("a window closes 8 days after it ends (L1): a 30-day window at 38 days, a 7-day window at 15; until then a success is 'window open' and a miss is not yet observed",
  closing.join() === "succeeded_window_open,succeeded,not_yet_observed,not_within_30_days,not_yet_observed,not_within_7_days", closing.join());

const A7 = await account(), A8 = await account();   // (named for the days before L1; now 8 and 9 days)
await seedEvents(db, [...walk(dayMinus(8), "freedom-trail", { user_id: A7, status: null }), ...walk(dayMinus(9), "freedom-trail", { user_id: A8, status: null })]);
const fw = Object.fromEntries((await q(`select person_id::text p, result from analytics.first_walk_completion where person_id in ($1, $2)`, [A7, A8])).map(r => [r.p, r.result]));
ok("first-walk completion (a window that ends the day after the start): unfinished 8 days on is not yet observed; 9 days on, not within 12 hours (L1)",
  fw[A7] === "not_yet_observed" && fw[A8] === "not_within_12h", JSON.stringify(fw));

// erasures: the last event one must refuse is dated the erasure day and arrives 7 days later; records are kept 14 days
const E = await account(), X = uuid(), E14 = await account(), E15 = await account();
await db.query(`insert into private.analytics_erasures (user_id, install_id, erased_on) values ($1, $2, $3), ($4, $2, $5), ($6, $2, $7)`,
  [E, X, dayMinus(7), E14, dayMinus(14), E15, dayMinus(15)]);
await q(`select private.analytics_prune()`);
const kept = (await q(`select user_id::text u from private.analytics_erasures where user_id in ($1, $2, $3)`, [E, E14, E15])).map(r => r.u);
const queued = await log(E, [ev("feed_opened", {}, dayMinus(7))]), after = await log(E, [ev("feed_opened", {}, dayMinus(6))]);
ok("after the prune, an event queued on another browser on the erasure day and sent 7 days later is still ignored; the next day's is kept; records go after 14 days",
  queued.ignored === 1 && after.inserted === 1 && kept.includes(E) && kept.includes(E14) && !kept.includes(E15), JSON.stringify({ queued, after, kept: kept.length }));

// --- rule 2: the gate counts a tester under every cue, and says so ----------------------------------------------------------
await db.query(`insert into analytics.pilot_testers (code, joined_on) values ('bothcuesaa', $1)`, [gateMinus(30)]);
const B = await account(), cB = { user_id: B, tester: "bothcuesaa" };
await seedEvents(db, [...walk(gateMinus(20), "freedom-trail", cB), ...walk(gateMinus(15), "harborwalk", { ...cB, origin: "today" }),
  ...walk(gateMinus(10), `share:${uuid()}`, { ...cB, origin: "link" })]);
const row = (await q(`select * from analytics.gate_2027_01_31 where population = 'enrolled testers'`))[0];
const ofWhich = (await q(`select column_name c from information_schema.columns where table_schema = 'analytics' and table_name = 'gate_2027_01_31'
  and column_name like 'of_which%'`)).map(r => r.c);
ok("the gate counts a tester once as a different walk and under both cues; its 'of which' columns and reading say the counts can overlap, and that the reading is final from 8 February (L1)",
  Number(row.started_a_different_walk) === 1 && Number(row.of_which_after_own_cue_can_overlap) === 1 && Number(row.of_which_from_link_or_feed_can_overlap) === 1
  && ofWhich.length === 2 && ofWhich.every(c => c.endsWith("_can_overlap")) && /can overlap/.test(row.reading) && /final from 8 February 2027/.test(row.reading),
  JSON.stringify({ row, ofWhich }));
