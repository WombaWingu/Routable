// The re-check's findings (docs/reviews/2026-12-19-p0-sync-recheck.md, M1, M2, L1, L6), kept as negative tests: each
// failed on the migrations before its fix. The write path uses dates the device can still send.
import { webcrypto } from "node:crypto";
import { boot, actor, ok, dayUuidV7 } from "./pglite.mjs";

const db = await boot();
const as = actor(db);
const uuid = () => webcrypto.randomUUID();
const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const today = (await q(`select (now() at time zone 'America/New_York')::date::text d`))[0].d;
const log = (user, events) => as(user, `select public.log_events($1::jsonb) j`, [JSON.stringify(events)]).then(r => r.rows[0].j, e => ({ error: e.message }));
const forget = (user, install) => as(user, `select public.forget_my_analytics($1::uuid) n`, [install]).then(r => r.rows[0].n);
let seq = 0;
const ev = (name, props, { install = uuid(), day = today } = {}) =>
  ({ event_id: dayUuidV7(day), install_id: install, session_id: uuid(), seq: seq++, name, props, occurred_on: day, app_version: "t" });
const erasures = async () => (await q(`select count(*)::int n from private.analytics_erasures`))[0].n;

// --- M1: the publishable key can't grow private.analytics_erasures (the lead's call: no rows for visitors) -------------------
{
  const before = await erasures();
  const X = uuid();
  let erased = 0;
  for (let i = 0; i < 200; i++) { await log(null, [ev("app_opened", { entry: "direct" }, { install: X })]); erased += await forget(null, X); }
  for (let k = 0; k < 3; k++) {
    const installs = Array.from({ length: 100 }, () => uuid());
    await log(null, installs.map(install => ev("app_opened", { entry: "direct" }, { install })));
    for (const install of installs) erased += await forget(null, install);
  }
  ok("M1: the anon key's log-then-forget loop (200 times one install, then 300 installs) erases each event and adds 0 erasure rows",
    erased === 500 && await erasures() === before, JSON.stringify({ erased, rows: (await erasures()) - before }));
}

// --- M2: guest sessions, 300 events a day each and 30,000 a day for all of them together (the lead's call) --------------------
{
  const guest = async () => { const id = uuid(); await db.query(`insert into auth.users (id, is_anonymous) values ($1, true)`, [id]); return id; };
  const account = async () => { const id = uuid(); await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@example.invalid`]); return id; };
  const batch = (n, install = uuid()) => Array.from({ length: n }, () => ev("feed_opened", {}, { install }));
  const sum = rs => rs.reduce((t, r) => ({ inserted: t.inserted + r.inserted, capped: t.capped + r.capped }), { inserted: 0, capped: 0 });
  const G1 = await guest(), A1 = await account();
  const g = sum([await log(G1, batch(100)), await log(G1, batch(100)), await log(G1, batch(99)), await log(G1, batch(3))]);
  const a = sum([await log(A1, batch(100)), await log(A1, batch(100)), await log(A1, batch(99)), await log(A1, batch(3))]);
  ok("M2: one guest session logs at most 300 events a day, the rest 'capped' (they wait on the device); an account still 2,000",
    g.inserted === 300 && g.capped === 2 && a.inserted === 302 && a.capped === 0, JSON.stringify({ g, a }));

  // the pool: seed today's guest-session events up to 29,950, as many guests would
  const guestsToday = (await q(`select count(*)::int n from public.analytics_events e join auth.users u on u.id = e.user_id
    where u.is_anonymous and e.received_on = $1`, [today]))[0].n;
  const filler = await guest();
  await db.query(`insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version, had_session, guest_session)
    select overlay(gen_random_uuid()::text placing $1 from 1 for 13)::uuid, gen_random_uuid(), $2, gen_random_uuid(), 0, 'feed_opened', '{}', $3, 'seed', true, true
    from generate_series(1, $4)`, [dayUuidV7(today).slice(0, 13), filler, today, 29950 - guestsToday]);
  const near = await log(await guest(), batch(100)), at = await log(await guest(), batch(100));
  const others = [await log(await account(), batch(10)), await log(null, batch(10))];
  ok("M2: all guest sessions together log at most 30,000 events a day: the batch that crosses it is 'capped' from there; accounts and visitors aren't",
    near.inserted === 50 && near.capped === 50 && at.inserted === 0 && at.capped === 100 && others.every(r => r.inserted === 10),
    JSON.stringify({ near, at, others }));

  // P4-3 (the lead's call): with the pool full, an enrolled tester's walk still gets in; each code has its own 3,000 a day
  await db.query(`insert into analytics.pilot_testers (code, joined_on) values ('poolcodeaa', $1), ('poolcodebb', $1)`, [today]);
  const testerWalk = code => { const s = uuid(), install = uuid();
    return [{ ...ev("walk_started", { walk_session: s, walk_id: "esplanade", source_kind: "premade", origin: "catalogue" }, { install }), tester: code },
      { ...ev("walk_ended", { walk_session: s, status: "completed", stops_reached: 4, stops_total: 4, ms_since_start: 3600000 }, { install }), tester: code }]; };
  const enrolled = await log(await guest(), testerWalk("poolcodeaa"));
  const typo = await log(await guest(), testerWalk("poolcodeax"));            // not enrolled: still the pool's
  await db.query(`insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version, tester, had_session, guest_session)
    select overlay(gen_random_uuid()::text placing $1 from 1 for 13)::uuid, gen_random_uuid(), $2, gen_random_uuid(), 0, 'feed_opened', '{}', $3, 'seed', 'poolcodebb', true, true
    from generate_series(1, 2999)`, [dayUuidV7(today).slice(0, 13), filler, today]);
  const lastOne = await log(await guest(), testerWalk("poolcodebb"));         // the code's 3,000th event lands, the 3,001st waits
  const otherCode = await log(await guest(), testerWalk("poolcodeaa"));       // another code's own cap is untouched
  ok("P4-3: with the 30,000 guest pool full, an enrolled tester's walk is inserted (a typo'd code's is capped); a code's own cap is 3,000 events a day",
    enrolled.inserted === 2 && typo.capped === 2 && lastOne.inserted === 1 && lastOne.capped === 1 && otherCode.inserted === 2,
    JSON.stringify({ enrolled, typo, lastOne, otherCode }));

  // the lead's follow-up (Op 29): a tester's first link open is a visitor's event, so enrolled codes skip the 10,000 visitor
  // pool too, within the same 3,000 a day per code across visitor and guest events
  const visitorsToday = (await q(`select count(*)::int n from public.analytics_events where not had_session and received_on = $1`, [today]))[0].n;
  await db.query(`insert into public.analytics_events (event_id, install_id, session_id, seq, name, props, occurred_on, app_version, had_session)
    select overlay(gen_random_uuid()::text placing $1 from 1 for 13)::uuid, gen_random_uuid(), gen_random_uuid(), 0, 'app_opened', '{"entry":"direct"}', $2, 'seed-visitors', false
    from generate_series(1, $3)`, [dayUuidV7(today).slice(0, 13), today, 10000 - visitorsToday]);
  await db.query(`insert into analytics.pilot_testers (code, joined_on) values ('poolcodecc', $1)`, [today]);
  const linkOpen = code => { const install = uuid();
    return [{ ...ev("app_opened", { entry: "direct" }, { install }), tester: code }, { ...ev("tester_code_entered", { via: "link" }, { install }), tester: code }]; };
  const visitorFull = await log(null, [ev("app_opened", { entry: "direct" })]);
  const enrolledOpen = await log(null, linkOpen("poolcodecc"));
  const typoOpen = await log(null, linkOpen("poolcodecx"));
  const codeSoFar = (await q(`select count(*)::int n from public.analytics_events where tester = 'poolcodecc' and received_on = $1`, [today]))[0].n;
  await db.query(`insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version, tester, had_session, guest_session)
    select overlay(gen_random_uuid()::text placing $1 from 1 for 13)::uuid, gen_random_uuid(), $2, gen_random_uuid(), 0, 'feed_opened', '{}', $3, 'seed', 'poolcodecc', true, true
    from generate_series(1, $4)`, [dayUuidV7(today).slice(0, 13), filler, today, 2998 - codeSoFar]);
  const lastVisitor = await log(null, [{ ...ev("app_opened", { entry: "direct" }), tester: "poolcodecc" }]);   // the 2,999th
  const thenGuest = await log(await guest(), testerWalk("poolcodecc"));                                       // the 3,000th, then capped
  const thenVisitor = await log(null, [{ ...ev("app_opened", { entry: "direct" }), tester: "poolcodecc" }]);
  await db.query(`delete from public.analytics_events where app_version = 'seed-visitors'`);   // the later checks need room
  ok("Op 29: with the 10,000 visitor pool full, an enrolled code's link open is inserted (a typo'd code's is capped); the code's 3,000 a day spans its visitor and guest events",
    visitorFull.capped === 1 && enrolledOpen.inserted === 2 && typoOpen.capped === 2 && lastVisitor.inserted === 1
    && thenGuest.inserted === 1 && thenGuest.capped === 1 && thenVisitor.capped === 1,
    JSON.stringify({ visitorFull, enrolledOpen, typoOpen, lastVisitor, thenGuest, thenVisitor }));
}

// --- L1: a window is final from the 8th day after its last day, when nothing dated inside it can still arrive -------------
{
  const shift = (day, k) => { const t = new Date(`${day}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };
  const L = await (async () => { const id = uuid(); await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@example.invalid`]); return id; })();
  const I = uuid(), ws = uuid(), first = shift(today, -37);
  await db.query(`insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, received_on, app_version, had_session)
    values ($1, $2, $3, $4, 0, 'walk_started', $5, $6, $6, 't', true), ($7, $2, $3, $4, 1, 'walk_ended', $8, $6, $6, 't', true)`,
    [dayUuidV7(first), I, L, uuid(), { walk_session: ws, walk_id: "freedom-trail", source_kind: "premade", origin: "catalogue" }, first,
     dayUuidV7(first), { walk_session: ws, status: "completed", stops_reached: 4, stops_total: 4, ms_since_start: 3600000 }]);
  const north = async () => (await q(`select outcome from analytics.north_star_30d where person_id = $1`, [L]))[0]?.outcome;
  const before = await north();
  const ws2 = uuid(), day30 = shift(first, 30);   // the window's last day, 7 days ago: still accepted today
  const late = await log(L, [{ ...ev("walk_started", { walk_session: ws2, walk_id: "harborwalk", source_kind: "premade", origin: "catalogue" }, { install: I, day: day30 }) },
    { ...ev("walk_ended", { walk_session: ws2, status: "completed", stops_reached: 4, stops_total: 4, ms_since_start: 3600000 }, { install: I, day: day30 }) }]);
  const after = await north();
  ok("L1: a first walk 37 days ago without a second is not yet a 'no', because a walk dated its window's last day can still arrive, and does",
    before === "not_yet_observed" && late.inserted === 2 && after === "succeeded_window_open", JSON.stringify({ before, late, after }));
}

// --- L6: restoring many deleted items in one call stops at 5,000 live items (it could overshoot by 99) ---------------------
{
  const R = await (async () => { const id = uuid(); await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@example.invalid`]); return id; })();
  await db.query(`insert into public.profile_items (user_id, key, kind, value) select $1, 'memory:live-' || g, 'memory', '{"kind":"note"}' from generate_series(1, 4999) g`, [R]);
  const dead = (await db.query(`insert into public.profile_items (user_id, key, kind, value, deleted) select $1, 'fav:gone-' || g, 'fav', null, true
    from generate_series(1, 100) g returning key, version`, [R])).rows;
  const back = (await as(R, `select outcome from public.put_profile_items($1::jsonb, 0)`,
    [JSON.stringify(dead.map(d => ({ key: d.key, value: {}, base: Number(d.version) })))])).rows.map(r => r.outcome);
  const live = (await q(`select count(*)::int n from public.profile_items where user_id = $1 and not deleted`, [R]))[0].n;
  const off = (await as(R, `select outcome from public.put_profile_items($1::jsonb, 0)`,   // a delete in the same call frees a place
    [JSON.stringify([{ key: "memory:live-1", deleted: true, base: Number((await q(`select version from public.profile_items where user_id = $1 and key = 'memory:live-1'`, [R]))[0].version) },
      { key: dead[1].key, value: {}, base: Number((await q(`select version from public.profile_items where user_id = $1 and key = $2`, [R, dead[1].key]))[0].version) }])])).rows.map(r => r.outcome);
  ok("L6: 100 restores in one call at 4,999 live items: 1 applied, 99 refused, 5,000 live; a delete in the same call frees a place for the next",
    back.filter(o => o === "applied").length === 1 && back.filter(o => o === "invalid").length === 99 && live === 5000 && off.join() === "applied,applied",
    JSON.stringify({ applied: back.filter(o => o === "applied").length, live, off }));
}

// --- P4-9: one call at a time per caller, so parallel calls can't each read the caps before the others count ------------------
// PGlite has one connection, so this shows the lock is taken with the right key; the race itself: supabase/pg17 (npm run test:pg17).
{
  const lockHeld = async (user, events, key) => {
    await db.exec("begin");
    try {
      const anonymous = Boolean(user && (await q(`select is_anonymous from auth.users where id = $1`, [user]))[0]?.is_anonymous);
      await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(user ? { sub: user, role: "authenticated", is_anonymous: anonymous } : { role: "anon" })]);
      await db.exec(`set local role ${user ? "authenticated" : "anon"}`);
      const r = (await db.query(`select public.log_events($1::jsonb) j`, [JSON.stringify(events)])).rows[0].j;
      await db.exec("reset role");
      // PGlite runs single-user, so pg_locks shows no pid: the one transaction is this one
      const held = (await q(`select count(*)::int n from pg_locks l where l.locktype = 'advisory'
        and ((l.classid::bigint << 32) | l.objid::bigint) = hashtextextended($1, 0)`, [key]))[0].n;
      return { inserted: r.inserted, held };
    } finally { await db.exec("rollback"); }
  };
  const A = uuid(), install = uuid();
  await db.query(`insert into auth.users (id, email) values ($1, $2)`, [A, `${A}@example.invalid`]);
  const account = await lockHeld(A, [ev("feed_opened", {})], `log_events:${A}`);
  const visitor = await lockHeld(null, [ev("feed_opened", {}, { install }), ev("feed_opened", {})], `log_events:${install}`);
  ok("P4-9: log_events holds a per-caller transaction lock while it counts and inserts: the account or guest, or a visitor's first install",
    account.inserted === 1 && account.held === 1 && visitor.inserted === 2 && visitor.held === 1, JSON.stringify({ account, visitor }));
}
