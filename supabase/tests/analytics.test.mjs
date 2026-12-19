// analytics_events: the write path, privacy limits, and the metric views with their censoring (analytics spec), on
// synthetic timelines.
import { webcrypto } from "node:crypto";
import { boot, actor, fails, ok, ids, migrationSql, dayUuidV7 } from "./pglite.mjs";

const db = await boot();
const again = await fails(() => db.exec(migrationSql("_analytics_events.sql")));
ok("the analytics migration applies again unchanged (idempotent)", again === null, again ?? "");
const as = actor(db);
const { A, B, G } = ids;

const today = (await db.query(`select (now() at time zone 'America/New_York')::date::text d`)).rows[0].d;
const dayMinus = k => { const t = new Date(`${today}T12:00:00Z`); t.setUTCDate(t.getUTCDate() - k); return t.toISOString().slice(0, 10); };
const uuid = () => webcrypto.randomUUID();
const INSTALL = uuid(), SESSION = uuid();
const ev = (name, props = {}, extra = {}) => ({ event_id: dayUuidV7(today), install_id: INSTALL, session_id: SESSION, seq: 0, name, props, occurred_on: today, app_version: "2026.12.19", ...extra });
const insert = async (user, rows) => {
  const r = (await as(user, `select public.log_events($1::jsonb) j`, [JSON.stringify(rows)])).rows[0].j;
  if (r.invalid) throw new Error(`invalid ${r.invalid}`);
  return r;
};

// --- writes ------------------------------------------------------------------------------------------------------------------
const e1 = ev("app_opened", { entry: "direct", first_on_device: true });
await insert(null, [e1]);
await insert(null, [e1]);
const n1 = (await db.query(`select count(*)::int n from public.analytics_events where event_id = $1`, [e1.event_id])).rows[0].n;
ok("a browse-only visitor (no session, anon key) can log through log_events(); a retried event is one row", n1 === 1);
// Postgres 17's uuid_extract_timestamp() reads v1 only (v7 arrives in 18), so the timestamp is read as the first 48 bits
const ver = (await db.query(`select uuid_extract_version(event_id) v, ('x' || left(replace(event_id::text, '-', ''), 12))::bit(48)::bigint::text ms
  from public.analytics_events where event_id = $1`, [e1.event_id])).rows[0];
const verDay = new Date(Number(ver.ms)).toISOString();
ok("event_id is a valid UUIDv7 whose timestamp is midnight UTC of the day (no time of day)", ver.v === 7 && verDay === `${today}T00:00:00.000Z`, `${ver.v} ${verDay}`);
await insert(A, [ev("walk_opened", { walk_id: "esplanade", source: "catalogue", rank: 3 })]);
const aRow = (await db.query(`select user_id from public.analytics_events where name = 'walk_opened'`)).rows[0];
ok("a signed-in event carries the session's user id, set by the database", aRow.user_id === A);
const anonRead = await fails(() => as(null, `select * from public.analytics_events`));
const direct = await fails(() => as(null, `insert into public.analytics_events (event_id, install_id, session_id, seq, name, occurred_on, app_version) values ('${dayUuidV7(today)}', gen_random_uuid(), gen_random_uuid(), 0, 'feed_opened', current_date, 't')`));
ok("direct table writes are refused; log_events() is the only way in", /permission denied/.test(direct ?? ""), direct ?? "");
const authRead = await fails(() => as(A, `select * from public.analytics_events`));
const authUpd = await fails(() => as(A, `update public.analytics_events set name = 'x'`));
ok("insert-only: neither visitors nor accounts can read or change events", Boolean(anonRead) && Boolean(authRead) && Boolean(authUpd));
const spoofId = ev("feed_opened", {}, { user_id: B });
await insert(A, [spoofId]);
const anonSpoofId = ev("feed_opened", {}, { user_id: B });
await insert(null, [anonSpoofId]);
const owners = (await db.query(`select event_id, user_id from public.analytics_events where event_id in ($1, $2)`, [spoofId.event_id, anonSpoofId.event_id])).rows;
ok("nobody can log events as someone else: a user_id in the request is ignored, the session decides",
  owners.find(o => o.event_id === spoofId.event_id).user_id === A && owners.find(o => o.event_id === anonSpoofId.event_id).user_id === null);
const rejects = {
  "unknown event": ev("screen_viewed", {}),
  "unknown prop": ev("walk_opened", { walk_id: "x", note: "hi" }),
  "free text (spaces)": ev("error_shown", { area: "couldn't load my secret" }),
  "coordinates (decimal)": ev("walk_opened", { walk_id: "x", rank: 42.3601 }),
  "oversized props": ev("walk_opened", { walk_id: "x".repeat(64), source: "y".repeat(64), rank: 1 }) && ev("api_usage", { details: 1, photos: 2, routes: 3, autocomplete: "z".repeat(3000) }),
  "a day in the future": ev("feed_opened", {}, { occurred_on: dayMinus(-5) }),
  "a bad app version": ev("feed_opened", {}, { app_version: "1.0 beta (mine)" }),
};
const refused = [];
for (const [what, row] of Object.entries(rejects)) if (await fails(() => insert(null, [row]))) refused.push(what);
ok("minimisation enforced by the database: unknown events/props, free text, decimals, oversize, future days refused",
  refused.length === Object.keys(rejects).length, refused.join(", "));
const designer = [ev("walk_ended", { walk_session: "s", status: "ended_early", stops_reached: 2, stops_total: 4, minutes: 31, kept: true, reason: "timeout" }),
  ev("signout_started", { unsynced_items: 1, browser_only_photos: 4, online: false }), ev("history_reset_applied", { removed_local: 3, kept_in_progress: 1 }),
  ev("prompt_acted", { prompt: "guest_durability", where: "finish", browser: "safari" })];
const dRes = (await as(G, `select public.log_events($1::jsonb) j`, [JSON.stringify(designer)])).rows[0].j; // walk events need a session (F4)
ok("the durability spec's events (§13) are accepted with their props", dRes.inserted === 4 && dRes.invalid === 0, JSON.stringify(dRes));
const mixed = (await as(null, `select public.log_events($1::jsonb) j`, [JSON.stringify([rejects["free text (spaces)"], ev("feed_opened", {})])])).rows[0].j;
ok("one invalid event is skipped and counted; the valid one in the same batch is kept", mixed.inserted === 1 && mixed.invalid === 1, JSON.stringify(mixed));
const msHex = (Date.parse(`${today}T00:00:00Z`) + 49_032_345).toString(16).padStart(12, "0"); // 13:37:12.345 UTC
const timeOfDayIds = [`${msHex.slice(0, 8)}-${msHex.slice(8)}${dayUuidV7(today).slice(13)}`, uuid()]; // a full-millisecond v7, a random v4
const timed = (await as(null, `select public.log_events($1::jsonb) j`, [JSON.stringify(timeOfDayIds.map(event_id => ev("feed_opened", {}, { event_id })))])).rows[0].j;
const timedKept = (await db.query(`select count(*)::int n from public.analytics_events where event_id = any($1::uuid[])`, [timeOfDayIds])).rows[0].n;
ok("an event_id whose first 48 bits aren't a midnight (a full-millisecond UUIDv7, a random v4) is skipped and counted",
  timed.invalid === 2 && timed.inserted === 0 && timedKept === 0, `${JSON.stringify(timed)}; kept ${timedKept}`);
const flood = { inserted: 0, capped: 0 };
for (let call = 0; call < 11; call++) {
  const r = (await as(null, `select public.log_events($1::jsonb) j`, [JSON.stringify(Array.from({ length: 100 }, () => ev("feed_opened")))])).rows[0].j;
  flood.inserted += r.inserted; flood.capped += r.capped;
}
const capped = (await db.query(`select count(*)::int n from public.analytics_events where install_id = $1`, [INSTALL])).rows[0].n;
ok("a flood from one install is capped at 1,000 a day; the rest come back as 'capped'", capped === 1000 && flood.capped === 1100 - flood.inserted,
  `${capped} kept; ${JSON.stringify(flood)}`);

// --- identity and erasure ----------------------------------------------------------------------------------------------------
const X = uuid(), Y = uuid();
await insert(null, [ev("app_opened", { entry: "direct" }, { install_id: X })]);               // browsing before signing in
await insert(A, [ev("app_opened", { entry: "direct" }, { install_id: X })]);
await insert(B, [ev("app_opened", { entry: "direct" }, { install_id: X })]);                  // a shared browser
await insert(null, [ev("app_opened", { entry: "direct" }, { install_id: Y })]);
await as(A, `insert into public.analytics_installs (install_id) values ($1)`, [X]);
const linkSpoof = await fails(() => as(A, `insert into public.analytics_installs (install_id, user_id) values ($1, $2)`, [Y, B]));
ok("an account links only its own installs", Boolean(linkSpoof));
const forgot = (await as(A, `select public.forget_my_analytics($1) n`, [X])).rows[0].n;
const leftX = (await db.query(`select coalesce(user_id::text, 'none') u from public.analytics_events where install_id = $1 order by 1`, [X])).rows.map(r => r.u);
ok("forget: my events and this browser's pre-sign-in events go; another person's events on the shared browser stay",
  forgot >= 3 && leftX.length === 1 && leftX[0] === B, `deleted ${forgot}; left ${leftX.join(",")}`);
const anonForget = (await as(null, `select public.forget_my_analytics($1) n`, [Y])).rows[0].n;
ok("a browse-only visitor can erase this install's events", anonForget === 1);
const Q = uuid(), V = uuid();
await insert(null, [ev("app_opened", { entry: "direct" }, { install_id: Q })]);               // B's browser before signing in
await insert(B, [ev("app_opened", { entry: "direct" }, { install_id: Q }), ev("feed_opened", {}, { install_id: V })]);
await insert(A, [ev("app_opened", { entry: "direct" }, { install_id: Q })]);                  // A on B's browser
await insert(null, [ev("app_opened", { entry: "direct" }, { install_id: V })]);               // V was never linked to B
await as(B, `insert into public.analytics_installs (install_id) values ($1)`, [Q]);
await as(B, `select public.reset_walk_history()`);
const afterReset = (await db.query(`select install_id = $1 as on_q, coalesce(user_id::text, 'none') u from public.analytics_events
  where install_id in ($1, $2) or user_id = $3 order by 1, 2`, [Q, V, B])).rows.map(r => `${r.on_q ? "Q" : "V"}:${r.u}`);
const bLinks = (await db.query(`select count(*)::int n from public.analytics_installs where user_id = $1`, [B])).rows[0].n;
ok("deleting walk history also erases the person's analytics (founder, 19 Dec): their events anywhere, their linked browser's pre-sign-in events, their install links; others' stay",
  afterReset.join() === `V:none,Q:${A}` && bLinks === 0, `${afterReset.join()}; links ${bLinks}`);

// --- metric views: synthetic timelines --------------------------------------------------------------------------------------
await db.exec(`delete from public.analytics_events`);
const people = {};
const mk = async (label, user = null) => {
  const id = user ?? uuid();
  if (!user) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${label}@example.invalid`]);
  people[label] = id; return id;
};
const walk = (user, install, startedAgo, status, { origin = "catalogue", prompt = null, endedAgo = startedAgo, ms = 3600000, reached = 3 } = {}) => {
  const s = uuid();
  const start = { walk_session: s, walk_id: "esplanade", source_kind: "premade", origin, ...(prompt ? { prompt } : {}) };
  return [
    { event_id: dayUuidV7(dayMinus(startedAgo)), install_id: install, user_id: user, session_id: uuid(), seq: 1, name: "walk_started", props: start, occurred_on: dayMinus(startedAgo), app_version: "t" },
    ...(status ? [{ event_id: dayUuidV7(dayMinus(endedAgo)), install_id: install, user_id: user, session_id: uuid(), seq: 2, name: "walk_ended",
      props: { walk_session: s, status, stops_reached: reached, stops_total: 4, ms_since_start: ms }, occurred_on: dayMinus(endedAgo), app_version: "t" }] : []),
  ];
};
const rows = [];
const add = async (label, build) => { const u = await mk(label); rows.push(...build(u, uuid())); };
await add("P1 second walk day 10", (u, i) => [...walk(u, i, 40, "completed"), ...walk(u, i, 30, "completed")]);
await add("P2 no second walk", (u, i) => walk(u, i, 40, "completed"));
await add("P3 second walk, window open", (u, i) => [...walk(u, i, 10, "completed"), ...walk(u, i, 5, "completed")]);
await add("P4 window open", (u, i) => walk(u, i, 10, "completed"));
await add("P5 second same day", (u, i) => [...walk(u, i, 40, "completed"), ...walk(u, i, 40, "completed")]);
await add("P6 second on day 35", (u, i) => [...walk(u, i, 40, "completed"), ...walk(u, i, 5, "completed")]);
await add("P7 second only partial", (u, i) => [...walk(u, i, 40, "completed"), ...walk(u, i, 35, "ended_early", { reached: 2 })]);
await add("P8 second team-prompted", (u, i) => [...walk(u, i, 40, "completed"), ...walk(u, i, 37, "completed")]);
await add("P9 internal device", (u, i) => [...walk(u, i, 40, "completed"), ...walk(u, i, 30, "completed")].map(r => ({ ...r, internal: true })));
await add("P11 resumed: ended early, then completed", (u, i) => {
  const [s1, e1] = walk(u, i, 40, "ended_early", { reached: 1 });
  return [s1, e1, { ...e1, event_id: dayUuidV7(e1.occurred_on), props: { ...e1.props, status: "completed", stops_reached: 4 } }, ...walk(u, i, 32, "completed")];
});
// P10: first walk as a guest (anonymous id) on install Z, then the guest signs in to an account on Z and claims its
// walks (redeem_guest_claim moves the chosen walks' events; F6: without a claim they stay the guest's), then a second walk
const Z = uuid();
await db.query(`delete from public.analytics_installs`);
rows.push(...walk(G, Z, 40, "completed"), ...walk(A, Z, 35, "completed"));
people["P10 guest then account"] = A;
await db.query(`insert into public.analytics_installs (install_id, user_id) values ($1, $2)`, [Z, A]);
const claimP10 = () => db.query(`update public.analytics_events set user_id = $1 where user_id = $2`, [A, G]); // what the claim does
await db.query(`insert into analytics.team_prompts (person_id, prompted_on) values ($1, $2)`, [people["P8 second team-prompted"], dayMinus(38)]);
await db.query(`insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version, internal)
  select event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version, coalesce(internal, false)
  from jsonb_to_recordset($1::jsonb) as x(event_id uuid, install_id uuid, user_id uuid, session_id uuid, seq int, name text, props jsonb, occurred_on date, app_version text, internal boolean)`, [JSON.stringify(rows)]);
await claimP10();
// activation: first app open, then a first walk start within 7 days
const open = (user, ago) => ({ event_id: dayUuidV7(dayMinus(ago)), install_id: uuid(), user_id: user, session_id: uuid(), seq: 0, name: "app_opened", props: { entry: "direct" }, occurred_on: dayMinus(ago), app_version: "t" });
const P12 = await mk("P12 opened 3 days ago, no walk yet");
await db.query(`insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version)
  select event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version
  from jsonb_to_recordset($1::jsonb) as x(event_id uuid, install_id uuid, user_id uuid, session_id uuid, seq int, name text, props jsonb, occurred_on date, app_version text)`,
  [JSON.stringify([open(people["P1 second walk day 10"], 45), open(people["P2 no second walk"], 50), open(people["P4 window open"], 10), open(P12, 3)])]);
const act = Object.fromEntries((await db.query(`select person_id, outcome from analytics.activation_7d`)).rows.map(r => [r.person_id, r.outcome]));
ok("activation 7 d: start 5 days after first open succeeds, 10 days after doesn't, 3 days of follow-up is not yet observed",
  act[people["P1 second walk day 10"]] === "succeeded" && act[people["P2 no second walk"]] === "not_within_7_days"
  && act[people["P4 window open"]] === "succeeded" && act[P12] === "not_yet_observed", JSON.stringify(Object.values(act)));
const ns = Object.fromEntries((await db.query(`select person_id, outcome from analytics.north_star_30d`)).rows.map(r => [r.person_id, r.outcome]));
const label = Object.fromEntries(Object.entries(people).map(([k, v]) => [v, k]));
const want = {
  "P1 second walk day 10": "succeeded", "P2 no second walk": "not_within_30_days", "P3 second walk, window open": "succeeded_window_open",
  "P4 window open": "not_yet_observed", "P5 second same day": "not_within_30_days", "P6 second on day 35": "not_within_30_days",
  "P7 second only partial": "not_within_30_days", "P8 second team-prompted": "not_within_30_days", "P10 guest then account": "succeeded",
  "P11 resumed: ended early, then completed": "succeeded",
};
const got = Object.fromEntries(Object.keys(want).map(k => [k, ns[people[k]]]));
const wrong = Object.entries(want).filter(([k, v]) => got[k] !== v);
ok("north star per person: windows, same-day, partial, team prompts and censoring as defined", wrong.length === 0, JSON.stringify(wrong));
ok("an internal (team) device never appears", ns[people["P9 internal device"]] === undefined);
ok("a guest who claims their walks into the account is one person (guest walk + account walk)", Object.keys(ns).filter(p => p === G).length === 0);
const sum = Object.fromEntries((await db.query(`select * from analytics.metric_summary`)).rows.map(r => [r.metric, [Number(r.numerator), Number(r.denominator), Number(r.not_yet_observed)]]));
ok("north star summary: 3 / 8, with 2 people not yet observed (not counted as churn); activation 2 / 3 with 1 not yet observed",
  JSON.stringify(sum.north_star_30d) === "[3,8,2]" && JSON.stringify(sum.activation_7d) === "[2,3,1]", JSON.stringify(sum));
const fw = (await db.query(`select result, count(*)::int n from analytics.first_walk_completion group by 1 order by 1`)).rows;
ok("first-walk completion within 12 h uses the device-measured duration; the resumed walk counts as completed",
  fw.some(r => r.result === "completed_within_12h") && !fw.some(r => r.result === "partial"), JSON.stringify(fw));
// memory retrieval and social conversion: one success, one closed failure, one open window each
const ev2 = (user, name, ago, props = {}) => ({ event_id: dayUuidV7(dayMinus(ago)), install_id: uuid(), user_id: user, session_id: uuid(), seq: 0, name, props, occurred_on: dayMinus(ago), app_version: "t" });
const R1 = await mk("M1 viewed an old memory"), R2 = await mk("M2 never looked back"), R3 = await mk("M3 too recent");
const S1 = await mk("S1 link then walk"), S2 = await mk("S2 link, no walk"), S3 = await mk("S3 link 5 days ago");
const extra = [
  ev2(R1, "memory_created", 40, { kind: "photo", phase: "walking" }), ev2(R1, "memory_viewed", 30, { surface: "profile", age_bucket: "8_30" }),
  ev2(R2, "memory_created", 40, { kind: "photo", phase: "walking" }), ev2(R2, "memory_viewed", 39, { surface: "finish", age_bucket: "0_1" }),
  ev2(R3, "memory_created", 10, { kind: "note", phase: "finish" }),
  ev2(S1, "share_link_opened", 30, { kind: "walk", recipient_state: "guest" }), ...walk(S1, uuid(), 25, "completed"),
  ev2(S2, "share_link_opened", 30, { kind: "walk", recipient_state: "guest" }),
  ev2(S3, "share_link_opened", 5, { kind: "walk", recipient_state: "signed_in" }),
];
await db.query(`insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version)
  select event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version
  from jsonb_to_recordset($1::jsonb) as x(event_id uuid, install_id uuid, user_id uuid, session_id uuid, seq int, name text, props jsonb, occurred_on date, app_version text)`, [JSON.stringify(extra)]);
const sum2 = Object.fromEntries((await db.query(`select * from analytics.metric_summary`)).rows.map(r => [r.metric, [Number(r.numerator), Number(r.denominator), Number(r.not_yet_observed)]]));
ok("memory retrieval 1 / 2 with 1 not yet observed; social conversion 1 / 2 with 1 not yet observed",
  JSON.stringify(sum2.memory_retrieval_30d) === "[1,2,1]" && JSON.stringify(sum2.social_conversion_14d) === "[1,2,1]", JSON.stringify(sum2));
const spend = (await db.query(`select count(*)::int n from analytics.api_spend_weekly`)).rows[0].n;
await db.query(`insert into public.analytics_events (event_id, install_id, session_id, seq, name, props, occurred_on, app_version)
  values ($2, gen_random_uuid(), gen_random_uuid(), 9, 'api_usage', '{"details":10,"photos":20,"routes":4}', $1, 't')`, [dayMinus(25), dayUuidV7(dayMinus(25))]);
const others = await fails(async () => { await db.query(`select * from analytics.recommendation_acceptance_weekly`); await db.query(`select * from analytics.decision_time_weekly`); });
const perWalk = (await db.query(`select usd, completed_walks, usd_per_completed_walk from analytics.api_spend_weekly where usd > 0`)).rows[0];
ok("the weekly views run; spend per completed walk uses the api-budget prices (10 details + 20 photos + 4 routes = $0.33)",
  spend > 0 && others === null && Number(perWalk.usd) === 0.33, others ?? JSON.stringify(perWalk));
const priv = await fails(() => as(A, `select * from analytics.north_star_30d`));
ok("metric views aren't reachable with client roles", Boolean(priv), priv ?? "");
const pruned = (await db.query(`select private.analytics_prune() n`)).rows[0].n;
ok("retention prune runs (nothing here is 13 months old)", pruned === 0);


// --- the walking bar's events (docs/designs/2026-12-19-walking-bar.md §14): enums and counts only, anything else refused ---
const bar = (name, props) => ev(name, { walk_session: "s", ...props });
const barOk = [
  bar("walk_left", { via: "all_walks" }),
  bar("walk_resumed", { where: "bar", minutes_away: "2_7" }),
  bar("walk_resumed", { where: "reload", minutes_away: "31_plus" }),            // after a reload finds an ended walk (durability)
  bar("walk_end_opened", { where: "bar", stops_reached: 2, has_memories: false }),
  bar("walk_ended", { where: "bar", status: "ended_early", stops_reached: 2, stops_total: 5, reason: "user" }),
  bar("walk_ended", { status: "ended_early", stops_reached: 1, stops_total: 4, reason: "replaced" }),
  bar("walk_replace_asked", { via: "link", stops_reached: 2 }),
  bar("walk_replace_confirmed", { via: "walk_this", stops_reached: 0 }),
  bar("walk_replace_cancelled", { via: "lobby", stops_reached: 3 }),
  bar("walk_restored", { minutes_since_save: "0_1", landing: "link" })];
const barBad = {
  "via outside the enum": bar("walk_left", { via: "home" }),
  "via as a number": bar("walk_left", { via: 3 }),
  "where in another case": bar("walk_resumed", { where: "Bar" }),
  "reopen (one name: reload)": bar("walk_resumed", { where: "reopen" }),
  "raw minutes, not a bucket": bar("walk_resumed", { minutes_away: 45 }),
  "the old minutes_since_end": bar("walk_resumed", { minutes_since_end: 12 }),
  "end opened from elsewhere": bar("walk_end_opened", { where: "profile" }),
  "where: replace (reason says it)": bar("walk_ended", { where: "replace", reason: "replaced" }),
  "an unknown end reason": bar("walk_ended", { reason: "signout" }),
  "replace via the feed": bar("walk_replace_asked", { via: "feed", stops_reached: 1 }),
  "a stop name in a count": bar("walk_replace_confirmed", { via: "start", stops_reached: "Granary_Burying_Ground" }),
  "a landing outside the enum": bar("walk_restored", { minutes_since_save: "8_30", landing: "home" }),
  "a bucket outside the shape": bar("walk_restored", { minutes_since_save: "61_plus", landing: "walk" })};
const barRes = (await as(G, `select public.log_events($1::jsonb) j`, [JSON.stringify(barOk)])).rows[0].j;
const barLeaks = [];
for (const [what, row] of Object.entries(barBad)) {
  const r = (await as(G, `select public.log_events($1::jsonb) j`, [JSON.stringify([row])])).rows[0].j;
  if (r.invalid !== 1) barLeaks.push(`${what}: ${JSON.stringify(r)}`);
}
ok("walking bar: its 10 events are accepted with their enums and counts; 13 values outside them are refused",
  barRes.inserted === barOk.length && barRes.invalid === 0 && barLeaks.length === 0, `${JSON.stringify(barRes)}; accepted: ${barLeaks.join(" | ")}`);
