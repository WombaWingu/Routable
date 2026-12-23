// The re-review's scenarios (docs/reviews/2026-12-19-p0-sync-rereview.md, F24–F32, F35, F37; decision 17), kept as
// negative tests: each was reproduced on Postgres 17.5 before its fix. History is seeded as it arrived (each event
// received on its own day); the write path is exercised with dates the device can still send.
import { webcrypto } from "node:crypto";
import { boot, actor, ok, fails, dayUuidV7, seedEvents } from "./pglite.mjs";

const db = await boot();
const as = actor(db);
const uuid = () => webcrypto.randomUUID();
const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const today = (await q(`select (now() at time zone 'America/New_York')::date::text d`))[0].d;
const shift = (day, k) => { const t = new Date(`${day}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };
const dayMinus = k => shift(today, -k);
const gateDay = today < "2027-01-31" ? today : "2027-01-31";   // the gate stops counting on 31 January
const gateMinus = k => shift(gateDay, -k);
const account = async () => { const id = uuid(); await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@example.invalid`]); return id; };
const guest = async () => { const id = uuid(); await db.query(`insert into auth.users (id, is_anonymous) values ($1, true)`, [id]); return id; };
const log = (user, events) => as(user, `select public.log_events($1::jsonb) j`, [JSON.stringify(events)]).then(r => r.rows[0].j, e => ({ error: e.message }));
let seq = 0;
const ev = (name, props, day, { install = uuid(), user_id = null, tester = null, session = uuid() } = {}) =>
  ({ event_id: dayUuidV7(day), install_id: install, user_id, session_id: session, seq: seq++, name, props, occurred_on: day, app_version: "t", tester });
/** A walk: walk_started, plus walk_ended unless status is null. */
const walk = (day, walkId, opts = {}) => {
  const ws = opts.ws ?? uuid();
  return [ev("walk_started", { walk_session: ws, walk_id: walkId, source_kind: "premade", origin: opts.origin ?? "catalogue" }, day, opts),
    ...(opts.status === null ? [] : [ev("walk_ended", { walk_session: ws, status: opts.status ?? "completed", stops_reached: 4, stops_total: 4, ms_since_start: 3600000 }, day, opts)])];
};
const summary = async metric => (await q(`select numerator::int n, denominator::int d from analytics.metric_summary where metric = $1
  order by 1 desc limit 1`, [metric]))[0];
const gate = async () => (await q(`select people::int, finished_a_walk::int f, started_a_different_walk::int s from analytics.gate_2027_01_31
  where population = 'enrolled testers'`))[0];
const enrol = code => db.query(`insert into analytics.pilot_testers (code, joined_on) values ($1, $2)`, [code, gateMinus(30)]);

// --- F24: activation and social conversion per browser, so a guest isn't split in two ------------------------------------
{
  const I1 = uuid(), G1 = await guest(), I2 = uuid(), G2 = await guest();
  await seedEvents(db, [
    ev("app_opened", { entry: "direct", first_on_device: true }, dayMinus(40), { install: I1 }),        // before any session
    ...walk(dayMinus(40), "cannoli-showdown", { install: I1, user_id: G1 }),                          // the walk made the guest
    ev("app_opened", { entry: "share_link", first_on_device: true }, dayMinus(40), { install: I2 }),
    ev("share_link_opened", { kind: "walk", recipient_state: "new" }, dayMinus(40), { install: I2 }),
    ...walk(dayMinus(39), "share:" + uuid(), { install: I2, user_id: G2, origin: "link" })]);
  const act = await summary("activation_7d"), soc = await summary("social_conversion_14d");
  ok("F24: a visitor who opens the app and then walks as a guest is one browser: activation 2/2 and social conversion 1/1 (were 0/2 and 0/1)",
    act?.n === 2 && act?.d === 2 && soc?.n === 1 && soc?.d === 1, JSON.stringify({ act, soc }));
  await db.exec(`delete from public.analytics_events`);
}

// --- F25: a team prompt logged by code counts whether or not the start carried the code ----------------------------------
{
  await enrol("tstaaaaaaa");
  const A = await account(), I = uuid(), I2 = uuid();
  await seedEvents(db, walk(gateMinus(15), "freedom-trail", { install: I, user_id: A, tester: "tstaaaaaaa" }));
  await db.query(`insert into analytics.tester_prompts (code, prompted_on) values ('tstaaaaaaa', $1)`, [gateMinus(6)]);
  await seedEvents(db, walk(gateMinus(5), "harborwalk", { install: I2, user_id: A }));   // second device, or after a sign-out: no code
  // (H1: the team's prompt is no longer a walk_sessions cue; it reaches every unit of the person through unit_prompts)
  const reach = (await q(`select population, unit, prompted_on::text d from analytics.unit_prompts order by 1`)).map(r => `${r.population}:${r.unit === A ? "A" : r.unit}:${r.d}`);
  const g = await gate();
  ok("F25: a start without the code, after a team prompt logged by that tester's code, is the team's (unit_prompts and the gate)",
    reach.join() === `all traffic:A:${gateMinus(6)},enrolled testers:tstaaaaaaa:${gateMinus(6)}` && g.f === 1 && g.s === 0, JSON.stringify({ reach, g }));
  await db.exec(`delete from public.analytics_events; delete from analytics.tester_prompts; delete from analytics.pilot_testers`);
}

// --- F26: one walk, one id; a start needs its walk_id; "different" doesn't depend on row order ------------------------------
{
  await enrol("aaaaaaaaab");
  const A = await account(), shareId = uuid();
  await seedEvents(db, [...walk(gateMinus(20), `share:${shareId}`, { user_id: A, tester: "aaaaaaaaab", origin: "link" }),
    ...walk(gateMinus(10), `saved:${shareId}`, { user_id: A, tester: "aaaaaaaaab", origin: "saved" })]);
  const ids = (await q(`select distinct walk_id from analytics.walk_sessions`)).map(r => r.walk_id);
  const a = await gate();
  const route = (await q(`select outcome from analytics.north_star_30d_different_route where person_id = $1`, [A]))[0]?.outcome;
  ok("F26(a): a friend's walk from the link and from the saved copy is one walk: one id, not 'a different walk'",
    ids.join() === `share:${shareId}` && a.f === 1 && a.s === 0 && !/succeeded/.test(route ?? ""), JSON.stringify({ ids, a, route }));
  const G = await guest();
  const noId = await log(G, [ev("walk_started", { walk_session: uuid(), source_kind: "premade", origin: "catalogue" }, today)]);
  const noOrigin = await log(G, [ev("walk_started", { walk_session: uuid(), walk_id: "esplanade", source_kind: "premade" }, today)]);
  const noStatus = await log(G, [ev("walk_ended", { walk_session: uuid(), stops_reached: 2 }, today)]);
  ok("F26(b): walk_started needs walk_session, walk_id and origin, and walk_ended its status, or the event is refused",
    [noId, noOrigin, noStatus].every(r => r.invalid === 1 && r.inserted === 0), JSON.stringify({ noId, noOrigin, noStatus }));
  await db.exec(`delete from public.analytics_events; delete from analytics.pilot_testers`);
  // (c) two walks finished on the first day, then the first of them again; only the walk_session order differs
  await enrol("cccccccccc"); await enrol("dddddddddd");
  const C = await account(), D = await account();
  const lo = "00000000-0000-4000-8000-000000000001", hi = "ffffffff-ffff-4fff-bfff-ffffffffffff";
  const lo2 = "00000000-0000-4000-8000-000000000002", hi2 = "fffffffe-ffff-4fff-bfff-ffffffffffff";
  await seedEvents(db, [
    ...walk(gateMinus(20), "freedom-trail", { user_id: C, tester: "cccccccccc", ws: lo }), ...walk(gateMinus(20), "harborwalk", { user_id: C, tester: "cccccccccc", ws: hi }),
    ...walk(gateMinus(10), "freedom-trail", { user_id: C, tester: "cccccccccc" }),
    ...walk(gateMinus(20), "freedom-trail", { user_id: D, tester: "dddddddddd", ws: hi2 }), ...walk(gateMinus(20), "harborwalk", { user_id: D, tester: "dddddddddd", ws: lo2 }),
    ...walk(gateMinus(10), "freedom-trail", { user_id: D, tester: "dddddddddd" })]);
  const per = async p => (await q(`select outcome from analytics.north_star_30d_different_route where person_id = $1`, [p]))[0]?.outcome;
  const oc = await per(C), od = await per(D), c = await gate();
  ok("F26(c): a later walk is 'different' only if it differs from every walk finished on the first day: both timelines read the same, and neither is a different walk",
    oc === od && !/succeeded/.test(oc ?? "") && c.f === 2 && c.s === 0, JSON.stringify({ C: oc, D: od, gate: c }));
  await db.exec(`delete from public.analytics_events; delete from analytics.pilot_testers`);
}

// --- F27: a walk started before its guest session exists is kept on the device, not dropped ---------------------------------
{
  const G = await guest(), I = uuid(), ws = uuid();
  const start = ev("walk_started", { walk_session: ws, walk_id: "cannoli-showdown", source_kind: "premade", origin: "catalogue" }, today, { install: I });
  const end = ev("walk_ended", { walk_session: ws, status: "completed", stops_reached: 4, stops_total: 4, ms_since_start: 3600000 }, today, { install: I });
  const memory = ev("memory_created", { kind: "photo", phase: "walking", walk_session: ws }, today, { install: I });
  const offline = await log(null, [start, memory, ev("feed_opened", {}, today, { install: I })]);
  const later = await log(G, [start, end, memory]);   // the device sends what it kept, once the session exists
  const n = (await q(`select count(*)::int n from analytics.walk_sessions where walk_session = $1 and outcome = 'completed'`, [ws]))[0].n;
  ok("F27: walk and memory events without a session come back 'needs_session' (kept by the device, like 'capped'), then land with the session",
    offline.needs_session === 2 && offline.invalid === 0 && offline.inserted === 1 && later.inserted === 3 && n === 1, JSON.stringify({ offline, later, n }));
}

// --- F28: an erasure is recorded by forget_my_analytics itself, so late events can't return (and m2 needs nothing from m1) ----
{
  const A = await account(), phone = uuid(), laptop = uuid();
  const laptopQueue = walk(dayMinus(1), "cannoli-showdown", { install: laptop });   // walked yesterday, still queued on the laptop
  await log(A, walk(dayMinus(1), "freedom-trail", { install: phone }));
  await as(A, `select public.forget_my_analytics($1::uuid)`, [phone]);               // today's delete before the sync client (O2)
  const late = await log(A, laptopQueue);
  const left = (await q(`select count(*)::int n from public.analytics_events where user_id = $1`, [A]))[0].n;
  ok("F28: after forget_my_analytics(install), another device's queued events from before the delete are ignored (decision 12)",
    late.ignored === 2 && late.inserted === 0 && left === 0, JSON.stringify({ late, left }));
  const solo = await boot({ except: ["_profile_items.sql", "_journey_photos.sql"] });
  const soloLog = await actor(solo)("00000000-0000-4000-8000-00000000000a", `select public.log_events($1::jsonb) j`, [JSON.stringify([ev("feed_opened", {}, today)])])
    .then(r => r.rows[0].j, e => ({ error: e.message }));
  ok("F28/O5: the analytics migration works without the profile_items one (log_events for a signed-in user)", soloLog.inserted === 1, JSON.stringify(soloLog));
  await solo.close();
}

// --- F29: a reset blanks its day only for the other browsers; a walk kept through it shows (decision 10) ----------------------
{
  const C = await account(), phone = uuid(), laptop = uuid(), ws = uuid();
  const started = walk(today, "freedom-trail", { install: phone, ws, status: null });
  await log(C, started);                                                              // a walk is on when the reset happens
  const reset = await fails(() => as(C, `select public.reset_walk_history($1::uuid)`, [phone]));
  const restart = { ...started[0], event_id: dayUuidV7(today), seq: seq++ };            // the device re-records the kept walk's start
  const end = ev("walk_ended", { walk_session: ws, status: "completed", stops_reached: 4, stops_total: 4, ms_since_start: 3600000 }, today, { install: phone });
  const kept = await log(C, [restart, end, ...walk(today, "harborwalk", { install: phone })]);
  const other = await log(C, [ev("feed_opened", {}, today, { install: laptop }), ev("feed_opened", {}, dayMinus(-1), { install: laptop })]);
  const walks = (await q(`select walk_id, outcome from analytics.walk_sessions where person_id = $1 order by walk_id`, [C])).map(r => `${r.walk_id}:${r.outcome}`);
  ok("F29: after a reset on this phone, its walk in progress and a new walk the same day count; the other browser's same-day events don't, the next day's do",
    reset === null && kept.inserted === 4 && other.ignored === 1 && other.inserted === 1 && walks.join() === "freedom-trail:completed,harborwalk:completed",
    JSON.stringify({ reset, kept, other, walks }));
  const V = uuid();
  await log(null, [ev("feed_opened", {}, dayMinus(1), { install: V })]);
  await as(null, `select public.forget_my_analytics($1::uuid)`, [V]);
  const visitor = await log(null, [ev("feed_opened", {}, dayMinus(1), { install: V }), ev("feed_opened", {}, today, { install: V })]);
  const rows = (await q(`select count(*)::int n from private.analytics_erasures where install_id = $1`, [V]))[0].n;
  // re-check M1 (the lead's call): a visitor keeps no erasure row; its browser clears its own queue, so nothing is resent
  ok("F29 after M1: a visitor's erasure (no session) keeps no row, so an earlier day resent would land: the browser's cleared queue is the guard",
    rows === 0 && visitor.ignored === 0 && visitor.inserted === 2, JSON.stringify({ rows, visitor }));
}

// --- F30: an enrolled-tester line beside the north star, and backdating only as far as the views' grace -----------------------
{
  const before = await summary("north_star_30d");
  const forged = [];
  for (let i = 0; i < 5; i++) {
    const G = await guest(), I = uuid();
    forged.push(await log(G, [...walk(dayMinus(80), "freedom-trail", { install: I }), ...walk(dayMinus(70), "harborwalk", { install: I })]));
  }
  const after = await summary("north_star_30d");
  ok("F30: events dated 70–80 days back are refused, so free guest sessions can't add people who 'succeeded'",
    forged.every(r => r.invalid === 4 && r.inserted === 0) && JSON.stringify(after) === JSON.stringify(before), JSON.stringify({ forged: forged[0], before, after }));
  const G = await guest();
  const edge = await log(G, [ev("feed_opened", {}, dayMinus(7)), ev("feed_opened", {}, dayMinus(8))]);
  ok("F30, decision 18: an event up to 7 days late is accepted (the views' grace for offline queues); 8 days is refused", edge.inserted === 1 && edge.invalid === 1, JSON.stringify(edge));
  const cols = async view => (await q(`select column_name from information_schema.columns where table_schema = 'analytics' and table_name = $1`, [view])).map(r => r.column_name);
  const pops = (await q(`select distinct population from analytics.metric_summary where metric like 'north_star%' order by 1`).catch(() => [])).map(r => r.population);
  ok("F30: north_star_30d_variants and metric_summary carry a population (enrolled testers by code, all traffic), as the gate does",
    (await cols("north_star_30d_variants")).includes("population") && pops.join() === "all traffic,enrolled testers", JSON.stringify({ pops }));
}

// --- F31: counts have maximums, the props the metrics read have enums, memories need a session --------------------------------
{
  const G = await guest(), ws = uuid();
  const bad = {
    "Google spend of $49 million": ev("api_usage", { nearby: 999999999, details: 999999999 }, today),
    "a negative count": ev("api_usage", { nearby: -500 }, today),
    "999,999,999 suggestions": ev("suggestions_shown", { surface: "near_me", count: 999999999 }, today),
    "origin shared_link": ev("walk_started", { walk_session: ws, walk_id: "harborwalk", source_kind: "premade", origin: "shared_link" }, today),
    "status complete": ev("walk_ended", { walk_session: ws, status: "complete", stops_reached: 4, stops_total: 4 }, today),
    "source_kind friend": ev("walk_started", { walk_session: ws, walk_id: "harborwalk", source_kind: "friend", origin: "catalogue" }, today),
    "age_bucket 9_99": ev("memory_viewed", { surface: "profile", age_bucket: "9_99" }, today),
    "prompt typo": ev("prompt_acted", { prompt: "guest_durabilty", where: "finish", browser: "safari" }, today),
    "entry typo": ev("app_opened", { entry: "sharelink" }, today),
    "a decision time of 11 days": ev("walk_started", { walk_session: ws, walk_id: "harborwalk", origin: "catalogue", ms_since_open: 999999999 }, today),
    "a stop count of 500": ev("walk_ended", { walk_session: ws, status: "completed", stops_reached: 500, stops_total: 500 }, today),
    "a walk deleted in status done": ev("walk_deleted", { where: "finish", status: "done", had_photos: false }, today),
    "a tester code entered from email": ev("tester_code_entered", { via: "email" }, today),
    "source shared_link (round 3, V-2)": ev("walk_opened", { walk_id: "harborwalk", source: "shared_link" }, today),
    "suggestions shown via scroll (round 3, V-1)": ev("suggestions_shown", { surface: "near_me", count: 3, via: "scroll" }, today)};
  const leaks = [];
  for (const [what, row] of Object.entries(bad)) { const r = await log(G, [row]); if (r.invalid !== 1) leaks.push(`${what}: ${JSON.stringify(r)}`); }
  const good = await log(G, [ev("api_usage", { nearby: 12, details: 3, photos: 20, routes: 2, autocomplete: 40 }, today),
    ev("suggestions_shown", { surface: "near_me", count: 6 }, today),
    ev("walk_started", { walk_session: ws, walk_id: "harborwalk", source_kind: "shared_copy", origin: "link", prompt: "next_up", ms_since_open: 42000 }, today),
    ev("walk_ended", { walk_session: ws, status: "ended_early", stops_reached: 2, stops_total: 5, ms_since_start: 5400000, minutes: 90 }, today),
    ev("memory_viewed", { surface: "profile", age_bucket: "31_plus" }, today), ev("app_opened", { entry: "home_screen", first_on_device: false }, today),
    ev("walk_deleted", { where: "finish", status: "in_progress", had_photos: true }, today),
    ev("tester_code_entered", { via: "profile" }, today), ev("tester_code_entered", { via: "link" }, today),
    ...["view", "tap"].map(via => ev("suggestions_shown", { surface: "right_now", count: 3, via }, today)),
    ...["catalogue", "suggestion", "from_here", "discover", "saved", "today", "link", "feed", "made"].map(source => ev("walk_opened", { walk_id: "harborwalk", source }, today))]);
  const anonMemory = await log(null, [ev("memory_created", { kind: "photo", phase: "walking" }, today), ev("memory_viewed", { surface: "profile", age_bucket: "8_30" }, today)]);
  ok("F31: out-of-range counts and values outside the metric props' enums are refused (15 cases); in-range values, both vias, the nine walk_opened sources and decision 17's tester_code_entered land",
    leaks.length === 0 && good.inserted === 20 && good.invalid === 0, `${leaks.join(" | ")}; good ${JSON.stringify(good)}`);
  ok("F31: memory events need a session, like walks", anonMemory.needs_session === 2 && anonMemory.inserted === 0, JSON.stringify(anonMemory));
}

// --- F32: an account adopts only events that never had a session ------------------------------------------------------------
{
  const A = await account(), G = await guest(), Z = uuid();
  await seedEvents(db, walk(dayMinus(140), "freedom-trail", { install: Z, user_id: A }));       // the parent's walk on browser Z
  await as(A, `insert into public.analytics_installs (install_id) values ($1)`, [Z]);
  await seedEvents(db, walk(dayMinus(135), "harborwalk", { install: Z, user_id: G }));          // the child, a guest on Z
  await db.query(`delete from auth.users where id = $1`, [G]);                                   // the optional idle-guest cleanup
  const aNow = (await q(`select outcome from analytics.north_star_30d where person_id = $1`, [A]))[0]?.outcome;
  ok("F32: after an idle guest is deleted, its walks aren't credited to the account that signed in on the same browser",
    aNow === "not_within_30_days", aNow);
  const Gs = await guest(), W = uuid();
  await log(Gs, [ev("feed_opened", {}, today, { install: W })]); await log(null, [ev("feed_opened", {}, today, { install: W })]);
  const flags = (await q(`select had_session from public.analytics_events where install_id = $1 order by had_session`, [W]).catch(e => [{ error: e.message }]));
  ok("F32: log_events records whether each event had a session", JSON.stringify(flags) === '[{"had_session":false},{"had_session":true}]', JSON.stringify(flags));
}

// --- F35: volume limits at pilot scale ---------------------------------------------------------------------------------------
{
  const G = await guest();
  const bulk = await fails(() => as(G, `insert into public.analytics_installs (install_id) select gen_random_uuid() from generate_series(1, 10000)`));
  const A = await account();
  const many = await fails(() => as(A, `insert into public.analytics_installs (install_id) select gen_random_uuid() from generate_series(1, 25)`));
  const twenty = await fails(() => as(A, `insert into public.analytics_installs (install_id) select gen_random_uuid() from generate_series(1, 20)`));
  const known = (await q(`select install_id from public.analytics_installs where user_id = $1 limit 1`, [A]))[0]?.install_id;
  const relink = await fails(() => as(A, `insert into public.analytics_installs (install_id) values ($1) on conflict do nothing`, [known]));
  const one = await fails(() => as(A, `insert into public.analytics_installs (install_id) values (gen_random_uuid())`));
  const links = (await q(`select count(*)::int n from public.analytics_installs where user_id in ($1, $2)`, [G, A]))[0].n;
  ok("F35: a guest can't link installs (10,000 in one statement refused); an account links at most 20, a re-link of a known one still works",
    Boolean(bulk) && Boolean(many) && twenty === null && relink === null && Boolean(one) && links === 20, JSON.stringify({ bulk, many, twenty, relink, one, links }));
  const visitors = (await q(`select count(*)::int n from public.analytics_events where not had_session and received_on = $1`, [today]).catch(() => [{ n: 0 }]))[0].n;
  await db.query(`insert into public.analytics_events (event_id, install_id, session_id, seq, name, props, occurred_on, app_version)
    select overlay(gen_random_uuid()::text placing $1 from 1 for 13)::uuid, gen_random_uuid(), gen_random_uuid(), 0, 'app_opened', '{"entry":"direct"}', $2, 'seed'
    from generate_series(1, $3)`, [dayUuidV7(today).slice(0, 13), today, 9950 - visitors]);
  const atCap = await log(null, Array.from({ length: 100 }, () => ev("app_opened", { entry: "direct" }, today)));
  ok("F35: browse-only visitors together log at most 10,000 events a day (about 3 MB)", atCap.inserted === 50 && atCap.capped === 50, JSON.stringify(atCap));
}

// --- F37: the 5,000-item cap counts what the account holds, not what it deleted ------------------------------------------------
{
  const E = await account();
  const put = items => as(E, `select item_key, outcome, item_version, item_value from public.put_profile_items($1::jsonb, 0)`, [JSON.stringify(items)]).then(r => r.rows);
  await db.query(`insert into public.profile_items (user_id, key, kind, value) select $1, 'memory:' || g, 'memory', '{"kind":"note"}' from generate_series(1, 5000) g`, [E]);
  const full = await put([{ key: `walk:${uuid()}`, value: { status: "completed" } }]);
  const rows = await q(`select key, version from public.profile_items where user_id = $1 and kind = 'memory' order by key limit 100`, [E]);
  const del = await put(rows.map(r => ({ key: r.key, deleted: true, base: Number(r.version) })));
  const after = await put([{ key: `walk:${uuid()}`, value: { status: "completed" } }]);
  ok("F37: at 5,000 items a new walk is refused; after deleting 100 it lands (deleted rows don't count)",
    full[0].outcome === "invalid" && del.every(r => r.outcome === "applied") && after[0].outcome === "applied", JSON.stringify({ full: full[0], after: after[0] }));
  await db.query(`insert into public.profile_items (user_id, key, kind, value) select $1, 'memory:more-' || g, 'memory', '{"kind":"note"}' from generate_series(1, 98) g`, [E]);
  const back = await put([{ key: rows[0].key, value: { kind: "note" }, base: Number(del[0].item_version) }]);   // 4,999 live: this makes 5,000
  const back2 = await put([{ key: rows[1].key, value: { kind: "note" }, base: Number(del[1].item_version) }]);
  ok("F37: bringing a deleted item back counts toward 5,000 too", back[0].outcome === "applied" && back2[0].outcome === "invalid", JSON.stringify({ back: back[0].outcome, back2: back2[0] }));
  const F = await account();
  await db.query(`insert into public.profile_items (user_id, key, kind, value, deleted) select $1, 'fav:' || g, 'fav', null, true from generate_series(1, 20000) g`, [F]);
  const tomb = await as(F, `select outcome, item_value from public.put_profile_items($1::jsonb, 0)`, [JSON.stringify([{ key: "fav:new", value: {} }])]).then(r => r.rows[0]);
  ok("F37: deleted rows stay bounded (20,000 rows in all), so create-and-delete can't grow the table without end", tomb.outcome === "invalid", JSON.stringify(tomb));
}
