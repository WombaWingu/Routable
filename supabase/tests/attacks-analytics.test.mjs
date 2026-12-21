// The independent review's attacks on the analytics migration (docs/reviews/2026-12-19-p0-specs-review.md, F2–F4, F6–F8,
// F10), kept as negative tests: each was reproduced on Postgres 17.5 before its fix.
import { webcrypto } from "node:crypto";
import { boot, actor, ok, ids, dayUuidV7, seedEvents } from "./pglite.mjs";

const { A, B, G } = ids;
const db = await boot();
const as = actor(db);
const uuid = () => webcrypto.randomUUID();
const today = (await db.query(`select (now() at time zone 'America/New_York')::date::text d`)).rows[0].d;
const dayMinus = k => { const t = new Date(`${today}T12:00:00Z`); t.setUTCDate(t.getUTCDate() - k); return t.toISOString().slice(0, 10); };
const log = (user, events) => as(user, `select public.log_events($1::jsonb) j`, [JSON.stringify(events)]).then(r => r.rows[0].j, e => ({ error: e.message }));
const ev = (name, props = {}, extra = {}) => {
  const day = extra.occurred_on ?? today;
  return { event_id: dayUuidV7(day), install_id: uuid(), session_id: uuid(), seq: 0, name, props, occurred_on: day, app_version: "t", ...extra };
};
const walk = (install, ago, { walk_id = "esplanade", session = uuid() } = {}) => [
  ev("walk_started", { walk_session: session, walk_id, source_kind: "premade", origin: "catalogue" }, { install_id: install, occurred_on: dayMinus(ago) }),
  ev("walk_ended", { walk_session: session, status: "completed", stops_reached: 4, stops_total: 4, ms_since_start: 60000 }, { install_id: install, occurred_on: dayMinus(ago) })];
const northStar = async person => (await db.query(`select outcome from analytics.north_star_30d where person_id = $1`, [person])).rows[0]?.outcome ?? "none";

// --- F10: one malformed field fails only its event ----------------------------------------------------------------------
const f10 = await log(null, [ev("feed_opened"), { ...ev("feed_opened"), seq: 1.5 }, { ...ev("feed_opened"), occurred_on: "19/12/2026" }, ev("feed_opened")]);
ok("F10: a fractional seq or a malformed day makes only that event invalid; the rest of the batch is kept",
  f10.inserted === 2 && f10.invalid === 2, JSON.stringify(f10));

// --- F4(a): no walks without a session ----------------------------------------------------------------------------------
const summary = async () => (await db.query(`select numerator::int n, denominator::int d from analytics.metric_summary where metric = 'north_star_30d' and population = 'all traffic'`)).rows[0];
const before = await summary();
const fakes = [];
for (let i = 0; i < 5; i++) { const install = uuid(); fakes.push(await log(null, [...walk(install, 40), ...walk(install, 35)])); }
const guestWalk = await log(G, walk(uuid(), 1));
// re-review F27: refused as 'needs_session' (the device keeps them until the session exists), no longer 'invalid'
ok("F4(a): walk_started and walk_ended need a session; the 5 invented people (anon key only) are refused and the north star doesn't move",
  fakes.every(r => r.needs_session === 4 && r.inserted === 0) && JSON.stringify(await summary()) === JSON.stringify(before) && guestWalk.inserted === 2,
  JSON.stringify({ fakes: fakes[0], before, after: await summary(), guestWalk }));

// --- F8: no time of day inside props ------------------------------------------------------------------------------------
const ms = String(Date.UTC(2026, 11, 19, 18, 42, 7, 512));
const leaks = await log(G, [ev("walk_opened", { walk_id: `preview:${ms}`, source: "suggestion", rank: 0 }),
  ev("walk_started", { walk_session: uuid(), walk_id: `custom:${ms}`, source_kind: "custom", origin: "saved" }),
  ev("walk_opened", { walk_id: `x${ms.slice(0, 10)}`, source: "catalogue", rank: 1 })]);
const fine = await log(G, [ev("walk_opened", { walk_id: "logged:5e550000-0000-4000-8000-123456789012", source: "catalogue", rank: 2 }),
  ev("walk_started", { walk_session: "5e550000-0000-4000-8000-123456789012", walk_id: "custom:2a0c6d1e-77aa-4b1f-9c3d-0e1f2a3b4c5d", source_kind: "custom", origin: "saved" }),
  ev("walk_opened", { walk_id: "route-123456789", source: "catalogue", rank: 3 })]);
ok("F8: a string prop with 10+ digits in a row (a Date.now() or Unix time) is refused; UUIDs and shorter numbers aren't",
  leaks.invalid === 3 && leaks.inserted === 0 && fine.inserted === 3, JSON.stringify({ leaks, fine }));

// --- F6: a guest's events on a shared browser are the guest's, until claimed --------------------------------------------
const Z = uuid();
const asSent = (user, events) => events.map(e => ({ ...e, user_id: user }));   // history, received on its day (re-review F30)
await seedEvents(db, asSent(A, walk(Z, 40)));                 // the account's first walk on browser Z
await as(A, `insert into public.analytics_installs (install_id) values ($1)`, [Z]);
await seedEvents(db, asSent(G, walk(Z, 35)));                 // a guest session on Z later, never claimed
const aOutcome = await northStar(A), gOutcome = await northStar(G);
// G's window (35 days back) closes at 30 + 7 days (decision 18), so it is still open: the walk is the guest's either way
ok("F6: a guest session's walk on the account's browser isn't credited to the account (S5); it stays the guest's",
  aOutcome === "not_within_30_days" && gOutcome === "not_yet_observed", `A ${aOutcome}; G ${gOutcome}`);
const s1 = uuid(), s2 = uuid();
await log(G, [ev("walk_started", { walk_session: s1, walk_id: "harbor", source_kind: "premade", origin: "catalogue" }),
  ev("walk_started", { walk_session: s2, walk_id: "north-end", source_kind: "premade", origin: "catalogue" }), ev("feed_opened"),
  // a memory viewed carries its walk's session, so it moves with that walk (re-check L6)
  ev("memory_viewed", { surface: "album", age_bucket: "2_7", walk_session: s1 }), ev("memory_viewed", { surface: "album", age_bucket: "2_7", walk_session: s2 })]);
await as(G, `select public.begin_guest_claim($1)`, ["9a".repeat(32)]);
await as(B, `select public.redeem_guest_claim($1, $2::uuid[], false)`, ["9a".repeat(32), [s2]]);
const owners = (await db.query(`select coalesce(props ->> 'walk_id', name) w, case user_id when $1 then 'B' when $2 then 'G' end who
  from public.analytics_events where user_id in ($1, $2) and (props ->> 'walk_session' in ($3, $4) or name = 'feed_opened') order by 1, 2`, [B, G, s1, s2])).rows;
ok("F6: a claim of one chosen walk moves only that walk's events (S7), its memories viewed included (L6); the rest stay with the guest",
  JSON.stringify(owners) === JSON.stringify([{ w: "feed_opened", who: "G" }, { w: "harbor", who: "G" }, { w: "memory_viewed", who: "B" }, { w: "memory_viewed", who: "G" },
    { w: "north-end", who: "B" }]), JSON.stringify(owners));

// --- F7: a late flush after "Delete my walk history" ----------------------------------------------------------------------
await as(A, `select public.reset_walk_history()`);
const tomorrow = dayMinus(-1);
const late = await log(A, [...walk(uuid(), 1), ev("feed_opened"), ev("feed_opened", {}, { occurred_on: tomorrow })]);   // 2 days at most (re-review F30)
const aLeft = (await db.query(`select string_agg(occurred_on::text, ',') d from public.analytics_events where user_id = $1`, [A])).rows[0].d;
ok("F7: after a reset, events dated on or before the reset day (queued on another device) are ignored; later days are kept",
  late.inserted === 1 && late.ignored === 3 && aLeft === tomorrow, `${JSON.stringify(late)}; left ${aLeft}`);

// --- F2 and F3: caps counted once per call, returned as 'capped', never confused with delivered ----------------------------
const seed = (n, { user = null, install = null } = {}) => db.query(`insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version, had_session)
  select overlay(gen_random_uuid()::text placing $1 from 1 for 13)::uuid, coalesce($2, gen_random_uuid()), $3, gen_random_uuid(), 0, 'app_opened', '{"entry":"direct"}', $4, 'seed', $3::uuid is not null
  from generate_series(1, $5)`, [dayUuidV7(today).slice(0, 13), install, user, today, n]);
const triggers = (await db.query(`select count(*)::int n from pg_trigger where tgrelid = 'public.analytics_events'::regclass and not tgisinternal`)).rows[0].n;
await db.exec(`alter table public.analytics_events disable trigger user`); // seeding only (the old per-row cap trigger, if any)
const X = uuid();
await seed(999, { install: X });
const gToday = (await db.query(`select count(*)::int n from public.analytics_events where user_id = $1 and received_on = $2`, [G, today])).rows[0].n;
await seed(299 - gToday, { user: G });   // a guest session: 300 a day since the re-check's M2 (was 2,000, which accounts keep)
const bToday = (await db.query(`select count(*)::int n from public.analytics_events where user_id = $1 and received_on = $2`, [B, today])).rows[0].n;
await seed(1999 - bToday, { user: B });
await db.exec(`alter table public.analytics_events enable trigger user`);
const perInstall = await log(null, [ev("feed_opened", {}, { install_id: X }), ev("feed_opened", {}, { install_id: X })]);
const perGuest = await log(G, [ev("feed_opened"), ev("feed_opened")]);
const perAccount = await log(B, [ev("feed_opened"), ev("feed_opened")]);
const visitorsToday = (await db.query(`select count(*)::int n from public.analytics_events where not had_session and received_on = $1`, [today])).rows[0].n;
await db.exec(`alter table public.analytics_events disable trigger user`);
await seed(9950 - visitorsToday);   // the visitor cap is 10,000 since re-review F35 (was 100,000)
await db.exec(`alter table public.analytics_events enable trigger user`);
const t0 = performance.now();
const nearCap = await log(null, Array.from({ length: 100 }, () => ev("app_opened", { entry: "direct" })));
const atCap = await log(null, Array.from({ length: 100 }, () => ev("app_opened", { entry: "direct" })));
const ms2 = Math.round(performance.now() - t0);
ok("F2: an account session logs at most 2,000 events a day, a guest session 300 (M2) and one install 1,000, counted once per call; the rest come back as 'capped'",
  perInstall.inserted === 1 && perInstall.capped === 1 && perGuest.inserted === 1 && perGuest.capped === 1 && perAccount.inserted === 1 && perAccount.capped === 1,
  JSON.stringify({ perInstall, perGuest, perAccount }));
ok("F3: at the 10,000 visitor cap a batch comes back 'capped', not 'ignored' (which the device treats as delivered); no per-row trigger counts",
  nearCap.inserted === 50 && nearCap.capped === 50 && atCap.inserted === 0 && atCap.capped === 100 && atCap.ignored === 0 && triggers === 0,
  `${JSON.stringify({ nearCap, atCap })}; per-row triggers ${triggers}; two calls ${ms2} ms`);
