// O7 (docs/reviews/2026-12-19-p0-sync-rereview.md): the 31 January gate run on seeded tester timelines, with the expected
// rows written down before the first run. Pilot testers stay guests (decision 17); a unit is a tester code, and a person
// belongs to it once any of their events carried the code. Dates count back from the gate's own "today" (capped at
// 31 January 2027), so the rows hold whenever this runs; T7's start goes through log_events on the real day, so after
// 31 January it falls outside the gate (accounted for below).
import { webcrypto } from "node:crypto";
import { boot, actor, ok, dayUuidV7, seedEvents } from "./pglite.mjs";

const db = await boot();
const as = actor(db);
const uuid = () => webcrypto.randomUUID();
const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const today = (await q(`select (now() at time zone 'America/New_York')::date::text d`))[0].d;
const beforeGate = today <= "2027-01-31";
const gateDay = beforeGate ? today : "2027-01-31";
const day = k => { const t = new Date(`${gateDay}T12:00:00Z`); t.setUTCDate(t.getUTCDate() - k); return t.toISOString().slice(0, 10); };

// ---- the expected rows, written before the first run ----------------------------------------------------------------------
// enrolled testers: 13 codes; T13 never walked. Started a different walk: T1, T3, T4, T7, T8, T10, T11 (T7 only before
// 31 January). Own cue: T10. From a link: T11. Inside 30 days: all finishers but T2 and T12 (first walk 40 days back).
// Switched off without a second walk: T12.
// all traffic: 15 people (T4 and T8 are two people each; the non-tester N; the team device is excluded). Different walk:
// G1, A3, G7, G8b, A10, A11, N. Inside 30 days: all but A2 and A12.
const T7 = beforeGate ? 1 : 0;
const EXPECTED = {
  "enrolled testers": { people: 13, finished_a_walk: 12, started_a_different_walk: 6 + T7, of_which_after_own_cue_can_overlap: 1, of_which_from_link_or_feed_can_overlap: 1,
    finishers_inside_30_days: 10, finishers_switched_off: 1 },
  "all traffic": { people: 15, finished_a_walk: 15, started_a_different_walk: 6 + T7, of_which_after_own_cue_can_overlap: 1, of_which_from_link_or_feed_can_overlap: 1,
    finishers_inside_30_days: 13, finishers_switched_off: 1 },
};
const EXPECTED_CODE_ENTRIES = { link: 13, profile: 1 };   // pre-registered next to the gate (decision 17)

// ---- the timelines ----------------------------------------------------------------------------------------------------------
const account = async () => { const id = uuid(); await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@example.invalid`]); return id; };
const guest = async () => { const id = uuid(); await db.query(`insert into auth.users (id, is_anonymous) values ($1, true)`, [id]); return id; };
let seq = 0;
const ev = (who, name, props, on, { install, tester = null, internal = false }) =>
  ({ event_id: dayUuidV7(on), install_id: install, user_id: who, session_id: uuid(), seq: seq++, name, props, occurred_on: on, app_version: "t", tester, internal });
const walk = (who, on, walkId, opt) => {
  const ws = opt.ws ?? uuid();
  return [ev(who, "walk_started", { walk_session: ws, walk_id: walkId, source_kind: walkId.includes(":") ? "shared_copy" : "premade", origin: opt.origin ?? "catalogue" }, on, opt),
    ...(opt.completed === false ? [] : [ev(who, "walk_ended", { walk_session: ws, status: "completed", stops_reached: 4, stops_total: 4, ms_since_start: 3600000 }, on, opt)])];
};
const codes = Array.from({ length: 13 }, (_, i) => `pilot${String(i + 1).padStart(2, "0")}`);
await db.query(`insert into analytics.pilot_testers (code, joined_on) select unnest($1::text[]), $2`, [codes, day(45)]);
const enter = (who, on, opt, via = "link") => ev(who, "tester_code_entered", { via }, on, opt);
const rows = [];
const timeline = (...events) => rows.push(...events.flat());

// T1 guest: a different walk 5 days later
const G1 = await guest(), i1 = uuid(), c1 = { install: i1, tester: codes[0] };
timeline(enter(G1, day(25), c1), walk(G1, day(25), "freedom-trail", c1), walk(G1, day(20), "harborwalk", c1));
// T2 account: the same walk again (not different), first walk 40 days back
const A2 = await account(), c2 = { install: uuid(), tester: codes[1] };
timeline(enter(A2, day(40), c2), walk(A2, day(40), "freedom-trail", c2), walk(A2, day(35), "freedom-trail", c2));
// T3 sign-out: signs out (rt2:tester cleared) and back in to the same account; the different walk has no code
const A3 = await account(), i3 = uuid(), c3 = { install: i3, tester: codes[2] };
timeline(enter(A3, day(25), c3), walk(A3, day(25), "freedom-trail", c3), walk(A3, day(15), "harborwalk", { install: i3 }));
// T4 second device: the phone's guest finishes; the laptop's guest (opened the personal link) walks something else
const G4a = await guest(), G4b = await guest(), c4a = { install: uuid(), tester: codes[3] }, c4b = { install: uuid(), tester: codes[3] };
timeline(enter(G4a, day(25), c4a), walk(G4a, day(25), "freedom-trail", c4a), enter(G4b, day(18), c4b), walk(G4b, day(18), "north-end", c4b));
// T5 link, then the saved copy: one friend's walk, not a different one
const A5 = await account(), c5 = { install: uuid(), tester: codes[4] }, share = uuid();
timeline(enter(A5, day(25), c5), walk(A5, day(25), `share:${share}`, { ...c5, origin: "link" }), walk(A5, day(15), `saved:${share}`, { ...c5, origin: "saved" }));
// T6 two walks on day one, then one of them again: not different, whatever the walk_session order
const A6 = await account(), c6 = { install: uuid(), tester: codes[5] };
timeline(enter(A6, day(25), c6), walk(A6, day(25), "freedom-trail", { ...c6, ws: "ffffffff-ffff-4fff-bfff-ffffffffffff" }),
  walk(A6, day(25), "harborwalk", { ...c6, ws: "00000000-0000-4000-8000-000000000001" }), walk(A6, day(15), "harborwalk", c6));
// T7 offline start: below, through log_events
const G7 = await guest(), i7 = uuid(), c7 = { install: i7, tester: codes[6] };
timeline(enter(G7, day(10), c7), walk(G7, day(10), "freedom-trail", c7));
// T8 code re-entered in Profile (decision 17): Safari cleared the guest; the new guest walks without the code, enters it
// in Profile, then walks with it. The new guest joins the unit, so its walk before the entry counts too
const G8a = await guest(), G8b = await guest(), c8a = { install: uuid(), tester: codes[7] }, i8 = uuid(), c8b = { install: i8, tester: codes[7] };
timeline(enter(G8a, day(25), c8a), walk(G8a, day(25), "freedom-trail", c8a), walk(G8b, day(12), "harborwalk", { install: i8 }),
  enter(G8b, day(10), c8b, "profile"), walk(G8b, day(8), "north-end", c8b));
// T9 team prompt logged by code: the next start, without the code, is the team's
const A9 = await account(), i9 = uuid(), c9 = { install: i9, tester: codes[8] };
timeline(enter(A9, day(25), c9), walk(A9, day(25), "freedom-trail", c9), walk(A9, day(10), "harborwalk", { install: i9 }));
await db.query(`insert into analytics.tester_prompts (code, prompted_on) values ($1, $2)`, [codes[8], day(12)]);
// T10 own cue (a plan for today) and T11 from a link: counted, and shown as "of which"
const A10 = await account(), c10 = { install: uuid(), tester: codes[9] };
timeline(enter(A10, day(25), c10), walk(A10, day(25), "freedom-trail", c10), walk(A10, day(10), "harborwalk", { ...c10, origin: "today" }));
const A11 = await account(), c11 = { install: uuid(), tester: codes[10] };
timeline(enter(A11, day(25), c11), walk(A11, day(25), "freedom-trail", c11), walk(A11, day(10), `share:${uuid()}`, { ...c11, origin: "link" }));
// T12 switched analytics off two days after the first walk
const A12 = await account(), c12 = { install: uuid(), tester: codes[11] };
timeline(enter(A12, day(40), c12), walk(A12, day(40), "freedom-trail", c12), ev(A12, "analytics_off", {}, day(38), c12));
// T13 enrolled, never opened the link. N: not a tester, two different walks. A team device with a tester code: excluded
const N = await account(), cN = { install: uuid() };
timeline(walk(N, day(20), "freedom-trail", cN), walk(N, day(10), "harborwalk", cN));
const team = await account(), cT = { install: uuid(), tester: codes[0], internal: true };
timeline(walk(team, day(25), "freedom-trail", cT), walk(team, day(20), "harborwalk", cT));
await seedEvents(db, rows);

// T7's second walk starts offline, before the guest session exists: kept as needs_session, sent once the session exists
const ws7 = uuid();
const start7 = ev(null, "walk_started", { walk_session: ws7, walk_id: "harborwalk", source_kind: "premade", origin: "catalogue" }, today, c7);
const end7 = ev(null, "walk_ended", { walk_session: ws7, status: "completed", stops_reached: 4, stops_total: 4, ms_since_start: 3600000 }, today, c7);
const log = (who, events) => as(who, `select public.log_events($1::jsonb) j`, [JSON.stringify(events)]).then(r => r.rows[0].j);
const offline = await log(null, [start7]);
const online = await log(G7, [start7, end7]);

// ---- the run ----------------------------------------------------------------------------------------------------------------
const cols = Object.keys(EXPECTED["all traffic"]);
const got = Object.fromEntries((await q(`select * from analytics.gate_2027_01_31`)).map(r => [r.population, Object.fromEntries(cols.map(c => [c, Number(r[c])]))]));
const entries = Object.fromEntries((await q(`select props ->> 'via' via, count(*)::int n from analytics.events_eligible where name = 'tester_code_entered' group by 1`)).map(r => [r.via, r.n]));
ok("O7: T7's offline start comes back needs_session, then lands with the guest session", offline.needs_session === 1 && online.inserted === 2, JSON.stringify({ offline, online }));
for (const population of Object.keys(EXPECTED)) {
  const wrong = cols.filter(c => got[population]?.[c] !== EXPECTED[population][c]).map(c => `${c}: want ${EXPECTED[population][c]}, got ${got[population]?.[c]}`);
  ok(`O7: the gate's ${population} row matches the rows written before the run`, wrong.length === 0, wrong.join("; "));
}
ok("O7: tester codes entered, by where (pre-registered beside the gate): 13 from the personal link, 1 re-entered in Profile",
  JSON.stringify(entries) === JSON.stringify(EXPECTED_CODE_ENTRIES), JSON.stringify(entries));
