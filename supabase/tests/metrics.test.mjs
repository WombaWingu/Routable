// The measurement rules fixed before any data (decision 12; founder's D2-D4, 19 Dec; docs/memos/go-no-go-measurement.md):
// the north star with its three variants (review F5), switching analytics off (D4), tester codes (D3) and the
// 31 January gate (D2), on synthetic timelines.
import { webcrypto } from "node:crypto";
import { boot, actor, ok, dayUuidV7, seedEvents } from "./pglite.mjs";

const db = await boot();
const as = actor(db);
const uuid = () => webcrypto.randomUUID();
const today = (await db.query(`select (now() at time zone 'America/New_York')::date::text d`)).rows[0].d;
const dayMinus = k => { const t = new Date(`${today}T12:00:00Z`); t.setUTCDate(t.getUTCDate() - k); return t.toISOString().slice(0, 10); };
const people = {};
const person = async label => { const id = uuid(); await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@example.invalid`]); people[label] = id; return id; };
const ev = (user, name, ago, props = {}, tester = null) => ({ event_id: dayUuidV7(dayMinus(ago)), install_id: uuid(), user_id: user, session_id: uuid(), seq: 0,
  name, props, occurred_on: dayMinus(ago), app_version: "t", tester });
const walk = (user, ago, { walk_id = "esplanade", status = "completed", reached = 4, origin = "catalogue", prompt = null, tester = null } = {}) => {
  const s = uuid();
  return [ev(user, "walk_started", ago, { walk_session: s, walk_id, source_kind: "premade", origin, ...(prompt ? { prompt } : {}) }, tester),
    ...(status ? [ev(user, "walk_ended", ago, { walk_session: s, status, stops_reached: reached, stops_total: 4, ms_since_start: 3600000 }, tester)] : [])];
};
const insert = rows => seedEvents(db, rows);   // history, received on its own day (re-review F30)
const outcomes = async view => Object.fromEntries((await db.query(`select person_id, outcome from analytics.${view}`)).rows.map(r => [r.person_id, r.outcome]));

// --- F5: the north star and the three numbers reported beside it ----------------------------------------------------------
const V = {
  same: await person("same route again"), other: await person("a different route"), app: await person("second after an app prompt"),
  partial: await person("second ended early after 2 stops"), partial1: await person("second ended early after 1 stop"),
};
await insert([
  ...walk(V.same, 40), ...walk(V.same, 30),
  ...walk(V.other, 40), ...walk(V.other, 30, { walk_id: "harbor" }),
  ...walk(V.app, 40), ...walk(V.app, 30, { walk_id: "harbor", prompt: "next_up" }),   // a prompt the allowlist knows (re-review F31)
  ...walk(V.partial, 40), ...walk(V.partial, 30, { status: "ended_early", reached: 2 }),
  ...walk(V.partial1, 40), ...walk(V.partial1, 30, { status: "ended_early", reached: 1 }),
]);
const headline = await outcomes("north_star_30d"), route = await outcomes("north_star_30d_different_route");
const selfOnly = await outcomes("north_star_30d_self_only"), partial = await outcomes("north_star_30d_partial_2plus");
const table = Object.fromEntries(Object.entries(V).map(([k, id]) => [k, [headline[id], route[id], selfOnly[id], partial[id]].map(o => o === "succeeded" ? 1 : 0).join("")]));
ok("F5: headline / different route / self-prompted only / partial 2+ stops, per person, as decided (1 = succeeded)",
  JSON.stringify(table) === JSON.stringify({ same: "1011", other: "1111", app: "1101", partial: "0001", partial1: "0000" }), JSON.stringify(table));
const walkIds = (await db.query(`select distinct walk_id from analytics.walk_sessions order by 1`)).rows.map(r => r.walk_id);
ok("F5: walk_sessions carries walk_id, so 'a different route' can be computed", walkIds.join() === "esplanade,harbor", walkIds.join());
const metrics = (await db.query(`select metric from analytics.metric_summary`)).rows.map(r => r.metric);
ok("F5: metric_summary reports the three variants next to the north star", ["north_star_30d", "north_star_30d_different_route", "north_star_30d_self_only",
  "north_star_30d_partial_2plus", "second_start_30d"].every(m => metrics.includes(m)), metrics.join());
const comments = (await db.query(`select c.relname, obj_description(c.oid, 'pg_class') d from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'analytics' and c.relkind = 'v' and c.relname in ('north_star_30d', 'north_star_30d_different_route', 'north_star_30d_self_only',
  'north_star_30d_partial_2plus', 'second_start_30d', 'activation_7d', 'first_walk_completion', 'memory_retrieval_30d', 'social_conversion_14d',
  'recommendation_acceptance_weekly', 'decision_time_weekly', 'api_spend_weekly', 'gate_2027_01_31')`)).rows;
// each view is dated by the day its definition was settled: acceptance on 20 Dec (decision 28; review W-6), the rest on 19 Dec
const settled = c => `v1 ${c.relname === "recommendation_acceptance_weekly" ? "2026-12-20" : "2026-12-19"} (decided)`;
ok("F5: every metric view's comment says 'v1 <the day it was settled> (decided)'", comments.length === 13 && comments.every(c => c.d?.startsWith(settled(c))),
  comments.filter(c => !c.d?.startsWith(settled(c))).map(c => c.relname).join() || `${comments.length} views`);
const acceptance = comments.find(c => c.relname === "recommendation_acceptance_weekly")?.d ?? "";
ok("V-1: acceptance's own comment says it reads high where the layout hides the picks, and that via (tap) finds those app opens, to leave out on both sides",
  /reads high where the layout hides the picks/.test(acceptance) && /via tap/.test(acceptance) && /both sides of the ratio/.test(acceptance), acceptance);

// --- D4: switching analytics off is "not observed", never "not returning" -------------------------------------------------
const off = await (async () => {
  const before = await person("switched off inside the window"), after = await person("switched off after a success"), late = await person("switched off after the window");
  await insert([...walk(before, 40), ev(before, "analytics_off", 35), ...walk(after, 40), ...walk(after, 30), ev(after, "analytics_off", 20),
    ...walk(late, 40), ev(late, "analytics_off", 5)]);
  const ns = await outcomes("north_star_30d");
  return [ns[before], ns[after], ns[late]];
})();
const offLogged = (await as(null, `select public.log_events($1::jsonb) j`, [JSON.stringify([{ ...ev(null, "analytics_off", 0), user_id: undefined }])])).rows[0].j;
ok("D4: analytics_off (the day only) is accepted; switched off inside the window = 'switched_off' (not observed), a success before it stays a success, after the window changes nothing",
  offLogged.inserted === 1 && off.join() === "switched_off,succeeded,not_within_30_days", `${JSON.stringify(offLogged)}; ${off.join()}`);
const sum = Object.fromEntries((await db.query(`select * from analytics.metric_summary where population = 'all traffic'`)).rows.map(r => [r.metric, [Number(r.numerator), Number(r.denominator), Number(r.not_yet_observed)]]));
ok("D4: metric_summary counts the switched-off person as not observed, outside the denominator", JSON.stringify(sum.north_star_30d) === "[4,7,1]", JSON.stringify(sum.north_star_30d));

// --- D3: tester codes -----------------------------------------------------------------------------------------------------
const codes = (await as(null, `select public.log_events($1::jsonb) j`, [JSON.stringify([
  { ...ev(null, "app_opened", 0, { entry: "direct" }, "k7q2m9x4"), user_id: undefined },
  { ...ev(null, "app_opened", 0, { entry: "direct" }, "Bad Code"), user_id: undefined },
  { ...ev(null, "app_opened", 0, { entry: "direct" }, "alice@example.com"), user_id: undefined }])])).rows[0].j;
const enrolBad = await db.query(`insert into analytics.pilot_testers (code, joined_on) values ('Not A Code', current_date)`).then(() => null, e => e.message);
const enrolGuessable = await db.query(`insert into analytics.pilot_testers (code, joined_on) values ('pilot01', current_date)`).then(() => null, e => e.message);
ok("D3: a tester code on events is 6-12 lowercase letters or digits; an enrolled one is exactly 10 random lowercase letters (decision 19), so 'pilot01' is refused",
  codes.inserted === 1 && codes.invalid === 2 && /check constraint/.test(enrolBad ?? "") && /check constraint/.test(enrolGuessable ?? ""),
  `${JSON.stringify(codes)}; ${enrolBad}; ${enrolGuessable}`);

// --- D2: the 31 January gate (the memo's definition), testers only, all traffic secondary ---------------------------------
// The gate has a date. Once it's past, these people walked before it, not before today, or what they did wouldn't count.
const past = Math.max(0, Math.ceil((Date.now() - Date.parse("2027-01-31T12:00:00-05:00")) / 86_400_000)), before = n => n + past;
await db.query(`insert into analytics.pilot_testers (code, joined_on) values ('testercoda', $1), ('testercodb', $1), ('testercodc', $1), ('testercodd', $1), ('testercode', $1), ('testercodg', $1)`, [dayMinus(before(45))]);
const T = {};
for (const n of ["01", "02", "03", "04", "07", "08"]) T[n] = await person(`tester ${n}`);
const N1 = await person("not a tester");
const T1b = await person("tester 01 on a second device");
await insert([
  ...walk(T["01"], before(20), { tester: "testercoda" }), ...walk(T1b, before(10), { walk_id: "harbor", status: null, tester: "testercoda" }), // a different walk, started on another device
  ...walk(T["02"], before(40), { tester: "testercodb" }), ...walk(T["02"], before(10), { tester: "testercodb" }),                            // the same walk again
  ...walk(T["03"], before(5), { tester: "testercodc" }), ...walk(T["03"], before(2), { walk_id: "harbor", origin: "today", status: null, tester: "testercodc" }), // a day they picked
  ...walk(T["04"], before(20), { tester: "testercodd" }), ...walk(T["04"], before(10), { walk_id: "harbor", status: null, tester: "testercodd" }),  // after a team prompt
  ...walk(T["07"], before(20), { tester: "testercodg" }), ev(T["07"], "analytics_off", before(15), {}, "testercodg"),
  ...walk(T["08"], before(20), { tester: "notenrol" }), ...walk(T["08"], before(10), { walk_id: "harbor", status: null, tester: "notenrol" }), // a code nobody enrolled
  ...walk(N1, before(20)), ...walk(N1, before(10), { walk_id: "harbor", origin: "link", status: null }),
]);
// the team knows a tester only by code (review F13), so a prompt to a tester is logged by code
await db.query(`insert into analytics.tester_prompts (code, prompted_on) values ('testercodd', $1)`, [dayMinus(before(12))]);
// a different walk started after 31 January doesn't count (inserted as if received then)
await db.query(`insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, received_on, app_version, tester)
  values ($1, gen_random_uuid(), $2, gen_random_uuid(), 0, 'walk_started', $3, '2027-02-01', '2027-02-01', 't', 'testercodb')`,
  [dayUuidV7("2027-02-01"), T["02"], JSON.stringify({ walk_session: uuid(), walk_id: "harbor", source_kind: "premade", origin: "catalogue" })]);
const gate = Object.fromEntries((await db.query(`select * from analytics.gate_2027_01_31`)).rows.map(r => [r.population, r]));
const t = gate["enrolled testers"];
const got = t && [t.people, t.finished_a_walk, t.started_a_different_walk, t.of_which_after_own_cue_can_overlap, t.of_which_from_link_or_feed_can_overlap, t.finishers_inside_30_days, t.finishers_switched_off].map(Number);
ok("D2: the gate counts enrolled testers by code (6 enrolled, 5 finished, 2 started a different walk on a later day without a team prompt, 1 of them after a day they picked; 4 still inside 30 days; 1 switched off)",
  JSON.stringify(got) === "[6,5,2,1,0,4,1]" && /existence, not a rate/.test(t.reading), JSON.stringify(got));
const all = gate["all traffic"];
ok("D2: all traffic is reported too, as a secondary line (it includes the unenrolled code and the shared-link start)",
  Number(all?.started_a_different_walk) === (past > 30 ? 3 : 5) && // two are F5's people, whose second walk was 30 days ago: by March that's after the gate
  Number(all?.of_which_from_link_or_feed_can_overlap) === 1, JSON.stringify(all));

// --- F16: a pilot condition (H1 list vs intent path, H3 cameo on/off) is readable from events ---------------------------
const cond = (await as(null, `select public.log_events($1::jsonb) j`, [JSON.stringify([
  { ...ev(null, "app_opened", 0, { entry: "direct", condition: "h1_intent" }), user_id: undefined },
  { ...ev(null, "app_opened", 0, { entry: "direct", condition: "h3 cameo off" }), user_id: undefined }])])).rows[0].j;
const condStart = (await as(people["tester 01"], `select public.log_events($1::jsonb) j`, [JSON.stringify([{ ...ev(null, "walk_started", 0,
  { walk_session: uuid(), walk_id: "esplanade", source_kind: "premade", origin: "catalogue", condition: "h3_cameo_off" }), user_id: undefined }])])).rows[0].j;
ok("F16: app_opened and walk_started carry an optional condition token; free text is still refused",
  cond.inserted === 1 && cond.invalid === 1 && condStart.inserted === 1, `${JSON.stringify(cond)}; ${JSON.stringify(condStart)}`);

// --- P4-7: codes that aren't enrolled are visible to the team, as the code and its browsers, never a name ----------------
const typo = (await as(null, `select public.log_events($1::jsonb) j`, [JSON.stringify([
  { ...ev(null, "tester_code_entered", 0, { via: "profile" }, "testercodz"), user_id: undefined },     // one letter off an enrolled code
  { ...ev(null, "app_opened", 0, { entry: "direct" }, "testercodz"), user_id: undefined }])])).rows[0].j;   // a second browser
const unknown = Object.fromEntries((await db.query(`select code, browsers from analytics.unknown_codes`)).rows.map(r => [r.code, Number(r.browsers)]));
const enrolledShown = (await db.query(`select count(*)::int n from analytics.unknown_codes u join analytics.pilot_testers t using (code)`)).rows[0].n;
const columns = (await db.query(`select string_agg(column_name, ',' order by ordinal_position) c from information_schema.columns where table_schema = 'analytics' and table_name = 'unknown_codes'`)).rows[0].c;
const apiCanRead = (await db.query(`select has_table_privilege('anon', 'analytics.unknown_codes', 'select') or has_table_privilege('authenticated', 'analytics.unknown_codes', 'select') r`)).rows[0].r;
ok("P4-7: analytics.unknown_codes lists a mistyped code with its browsers (2), never an enrolled one; columns code and browsers only; the API can't read it",
  typo.inserted === 2 && unknown.testercodz === 2 && enrolledShown === 0 && columns === "code,browsers" && apiCanRead === false,
  JSON.stringify({ typo, unknown, enrolledShown, columns, apiCanRead }));

// --- P4-10 (re-check L5): "forgeable" is written where the numbers are read, not only in the spec ----------------------------
const labelled = (await db.query(`select c.relname, obj_description(c.oid, 'pg_class') d from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'analytics' and c.relname in ('api_spend_weekly', 'activation_7d', 'social_conversion_14d', 'recommendation_acceptance_weekly',
  'decision_time_weekly', 'north_star_30d', 'metric_summary')`)).rows;
const readings = Object.fromEntries((await db.query(`select population, reading from analytics.gate_2027_01_31`)).rows.map(r => [r.population, r.reading]));
ok("P4-10: api_spend_weekly, every all-traffic metric and metric_summary say 'forgeable' in their comments; so does the gate's all-traffic reading, and only that row",
  labelled.length === 7 && labelled.every(c => /forgeable/i.test(c.d ?? "") && /^v1 2026-12-(19|20) \(decided\)/.test(c.d))
  && /^forgeable/i.test(readings["all traffic"]) && !/forgeable/i.test(readings["enrolled testers"]),
  JSON.stringify({ missing: labelled.filter(c => !/forgeable/i.test(c.d ?? "")).map(c => c.relname), n: labelled.length, readings }));

// --- decision 3 (20 Dec): a walk made in the editor has origin made; a start after Next up or From here carries its prompt ------
{
  const M = await person("made a walk");
  const made = await as(M, `select public.log_events($1::jsonb) j`, [JSON.stringify([{ ...ev(M, "walk_started", 0, { walk_session: uuid(), walk_id: "custom:abcdefghabcdefgh",
    source_kind: "custom", origin: "made" }), user_id: undefined }])]);
  await insert([...walk(M, 2, { origin: "today", prompt: "next_up" }), ...walk(M, 2, { origin: "from_here", prompt: "finish_suggestion" })]);
  const after = Object.fromEntries((await db.query(`select origin || coalesce('+' || prompt, '') k, cue from analytics.walk_sessions
    where person_id = $1 group by 1, 2`, [M])).rows.map(r => [r.k, r.cue]));
  ok("decision 3: log_events takes origin made (a walk made in the editor), whose cue is self; Next up and From here starts with their prompt are app",
    made.rows[0].j.inserted === 1 && after.made === "self" && after["today+next_up"] === "app" && after["from_here+finish_suggestion"] === "app",
    JSON.stringify({ made: made.rows[0].j, after }));
}

// --- decision 28 (20 Dec): Right now picks count as recommendations, each walk once per app open ------------------------------
{
  const R = await person("recommendations"), install = uuid(), at = 3;
  const opened = (session, seq, walk_id, source) => ({ ...ev(R, "walk_opened", at, { walk_id, source }), install_id: install, session_id: session, seq });
  const began = (session, seq, walk_id) => ({ ...ev(R, "walk_started", at, { walk_session: uuid(), walk_id, source_kind: "premade", origin: "discover" }),
    install_id: install, session_id: session, seq });
  const shown = (session, seq, surface, count) => ({ ...ev(R, "suggestions_shown", at, { surface, count }), install_id: install, session_id: session, seq });
  const [s1, s2, s3] = [uuid(), uuid(), uuid()];
  await db.exec(`delete from public.analytics_events where name in ('walk_opened', 'suggestions_shown')`);
  await insert([
    shown(s1, 0, "right_now", 3), opened(s1, 1, "harbor", "discover"), opened(s1, 2, "harbor", "discover"), began(s1, 3, "harbor"),   // opened twice, started: 1
    shown(s2, 0, "pick_a_place", 3), opened(s2, 1, "preview:abcdefghabcdefgh", "suggestion"), began(s2, 2, "preview:abcdefghabcdefgh"), // 1
    opened(s2, 3, "north-end", "suggestion"),                                                       // opened, never started: 0
    shown(s3, 0, "near_me", 2), opened(s3, 1, "esplanade", "catalogue"), began(s3, 2, "esplanade"),  // not a recommendation: 0
    opened(s3, 3, "harborwalk", "discover"),                                                         // started in another app open only: 0
    { ...began(uuid(), 0, "harborwalk") },
  ]);
  const week = (await db.query(`select date_trunc('week', $1::date)::date::text w`, [dayMinus(at)])).rows[0].w;
  const row = (await db.query(`select numerator, denominator from analytics.recommendation_acceptance_weekly where week = $1`, [week])).rows[0];
  ok("decision 28: recommendation acceptance counts Right now (discover) and suggestion opens started in the same app open, each walk once per open, over every suggestion shown",
    Number(row?.numerator) === 2 && Number(row?.denominator) === 8, JSON.stringify(row));
}
