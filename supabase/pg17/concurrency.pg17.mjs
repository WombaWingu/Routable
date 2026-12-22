// Opt-in: `npm run test:pg17`, after `npm --prefix supabase/pg17 ci --ignore-scripts` (never part of `npm test`). What
// PGlite's one connection can't show: transactions that overlap. A real Postgres 17.12 (embedded-postgres; no network at
// run time) in a temporary folder on a free port, set up as supabase/tests/pglite.mjs does, every migration in production
// order. Each case holds one transaction open and asks pg_stat_activity whether the next one waits on a lock, so no case
// depends on timing.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { randomUUID, randomBytes } from "node:crypto";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { BOOTSTRAP, ordered, migrationSql, dayUuidV7 } from "../tests/pglite.mjs";

const dir = await mkdtemp(join(tmpdir(), "routable-pg17-"));
const password = randomBytes(12).toString("hex");
const conns = [], guests = new Set();
let server, port, admin, today, seq = 0;

const freePort = () => new Promise((resolve, reject) => {
  const s = createServer().once("error", reject).listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
async function connect() {
  const c = new pg.Client({ host: "127.0.0.1", port, user: "postgres", password, database: "postgres" });
  c.on("error", () => {});
  await c.connect();
  conns.push(c);
  return c;
}

before(async () => {
  port = await freePort();
  server = new EmbeddedPostgres({ databaseDir: join(dir, "data"), port, password, persistent: false,
    initdbFlags: ["--encoding=UTF8", "--no-locale"],
    postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", `unix_socket_directories=${dir}`],
    onLog: () => {}, onError: () => {} });
  await server.initialise();
  await server.start();
  admin = await connect();
  const { rows: [{ server_version: version }] } = await admin.query("show server_version");
  assert.match(version, /^17\.12/);
  await admin.query(BOOTSTRAP);
  for (const file of ordered("production")) await admin.query(migrationSql(file));
  today = (await admin.query(`select (now() at time zone 'America/New_York')::date::text d`)).rows[0].d;
});
// runs when a case fails too: open transactions end with their connections, then the server stops and its folder goes
after(async () => {
  await Promise.all(conns.map(c => c.end().catch(() => {})));
  await server?.stop().catch(() => {});
  await rm(dir, { recursive: true, force: true });
});

const newUser = async ({ anonymous = false } = {}) => {
  const id = randomUUID();
  await admin.query(`insert into auth.users (id, is_anonymous) values ($1, $2)`, [id, anonymous]);
  if (anonymous) guests.add(id);
  return id;
};
/** Opens a transaction on c as `user` the way PostgREST does (role and JWT claims; null = anon) and runs sql in it. It stays open. */
async function open(c, user, sql, params = []) {
  await c.query("begin");
  await c.query(`select set_config('request.jwt.claims', $1, true)`,
    [JSON.stringify(user ? { sub: user, role: "authenticated", is_anonymous: guests.has(user) } : { role: "anon" })]);
  await c.query(`set local role ${user ? "authenticated" : "anon"}`);
  return c.query(sql, params);
}
const commit = c => c.query("commit");
const once = async (c, user, sql, params) => { const r = await open(c, user, sql, params); await commit(c); return r; };
/** Whether c's running statement p waits on another transaction's lock; false if it finishes first. */
async function waits(c, p) {
  let settled = false;
  p.then(() => (settled = true), () => (settled = true));
  for (const start = Date.now(); Date.now() - start < 5000; await new Promise(r => setTimeout(r, 10))) {
    if (settled) return false;
    const { rows } = await admin.query(`select wait_event_type from pg_stat_activity where pid = $1`, [c.processID]);
    if (rows[0]?.wait_event_type === "Lock") return true;
  }
  throw new Error("the statement neither finished nor waited on a lock");
}

const put = (c, user, items, seen = 0) => open(c, user,
  `select item_key, outcome, item_version::text v from public.put_profile_items($1::jsonb, $2::bigint)`, [JSON.stringify(items), seen]).then(r => r.rows);
const create = key => ({ key, value: {}, base: null });
const serverKeys = async user => (await admin.query(`select key from public.profile_items where user_id = $1 order by key`, [user])).rows.map(r => r.key);

const ev = (install, app_version = "pg17") => ({ event_id: dayUuidV7(today), install_id: install, session_id: randomUUID(), seq: seq++,
  name: "app_opened", props: { entry: "direct" }, occurred_on: today, app_version });
const events = (n, install = randomUUID(), version) => Array.from({ length: n }, () => ev(install, version));
const logSql = `select public.log_events($1::jsonb) j`;
const log = (c, user, batch) => open(c, user, logSql, [JSON.stringify(batch)]).then(r => r.rows[0].j);
const seed = (n, { user = null, guest = false }) => admin.query(`insert into public.analytics_events
    (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version, had_session, guest_session)
  select overlay(gen_random_uuid()::text placing $1 from 1 for 13)::uuid, gen_random_uuid(), $2::uuid, gen_random_uuid(), 0, 'app_opened',
    '{"entry":"direct"}', $3::date, 'pg17-seed', $2::uuid is not null, $4 from generate_series(1, $5::int)`,
  [dayUuidV7(today).slice(0, 13), user, today, guest, n]);
const countToday = async where => Number((await admin.query(`select count(*) n from public.analytics_events where received_on = $1 and ${where}`, [today])).rows[0].n);

test("P4-9: two log_events calls from one guest at once stay within its 300 a day (the second waits for the first)", async () => {
  const G = await newUser({ anonymous: true });
  await seed(250, { user: G, guest: true });
  const install = randomUUID();
  const [a, b] = [await connect(), await connect()];
  const first = await log(a, G, events(40, install));
  const pending = log(b, G, events(40, install));
  const waited = await waits(b, pending);
  await commit(a);
  const second = await pending;
  await commit(b);
  assert.deepEqual({ waited, first: first.inserted, second: [second.inserted, second.capped], total: await countToday(`user_id = '${G}'`) },
    { waited: true, first: 40, second: [10, 30], total: 300 });
});

test("puts on one account take turns (the second waits for the first to commit); another account's put doesn't wait", async () => {
  const X = await newUser(), Y = await newUser();
  const [a, b, c] = [await connect(), await connect(), await connect()];
  const first = await put(a, X, [create("fav:a")]);
  const pending = put(b, X, [create("fav:b")]);
  const waited = await waits(b, pending);
  const other = put(c, Y, [create("fav:y")]);
  const otherWaited = await waits(c, other);
  await other; await commit(c);
  await commit(a);
  const second = await pending;
  await commit(b);
  assert.deepEqual({ waited, otherWaited, outcomes: [first[0].outcome, second[0].outcome] },
    { waited: true, otherWaited: false, outcomes: ["applied", "applied"] });
});

test("a pull while a put is uncommitted never skips the version that commits late", async () => {
  const X = await newUser();
  const [a, b, reader] = [await connect(), await connect(), await connect()];
  const seen = [];
  let cursor = 0;
  const pull = async () => {
    const { rows } = await once(reader, X, `select key, version::text v from public.profile_items where user_id = $1 and version > $2::bigint order by version`, [X, cursor]);
    for (const r of rows) { seen.push(r.key); cursor = Math.max(cursor, Number(r.v)); }
  };
  await put(a, X, [create("fav:first")]);                      // takes the lower version now
  const pending = put(b, X, [create("fav:second")]);
  if (await waits(b, pending)) { await commit(a); await pending; await pull(); await commit(b); }
  else { await pending; await commit(b); await pull(); await commit(a); }   // what happens if nothing makes it wait
  await pull();
  assert.deepEqual(seen.sort(), ["fav:first", "fav:second"]);
});

test("two creates of one key at once: one 'applied', one 'conflict' carrying the winner's version", async () => {
  const X = await newUser();
  const [a, b] = [await connect(), await connect()];
  const first = await put(a, X, [create("fav:same")]);
  const pending = put(b, X, [create("fav:same")]);
  const waited = await waits(b, pending);
  await commit(a);
  const second = await pending;
  await commit(b);
  assert.deepEqual([waited, first[0].outcome, second[0].outcome, second[0].v === first[0].v], [true, "applied", "conflict", true]);
});

test("a reset while a put is open waits for it, then removes what the put landed (no item survives below the marker)", async () => {
  const X = await newUser();
  const [a, r] = [await connect(), await connect()];
  const landed = await put(a, X, [create("fav:during")]);
  const pending = open(r, X, `select public.reset_walk_history(null)::text m`);
  const waited = await waits(r, pending);
  await commit(a);
  const marker = (await pending).rows[0].m;
  await commit(r);
  assert.deepEqual({ waited, landed: landed[0].outcome, left: await serverKeys(X), markerAfter: BigInt(marker) > BigInt(landed[0].v) },
    { waited: true, landed: "applied", left: ["reset:all"], markerAfter: true });
});

test("a put arriving while a reset is open waits, then is refused whole ('reset'): a device that hasn't heard it lands nothing", async () => {
  const X = await newUser();
  const [r, a] = [await connect(), await connect()];
  await open(r, X, `select public.reset_walk_history(null)`);
  const pending = put(a, X, [create("fav:stale")], 0);
  const waited = await waits(a, pending);
  await commit(r);
  const answer = await pending;
  await commit(a);
  assert.deepEqual({ waited, outcomes: answer.map(x => x.outcome), left: await serverKeys(X) },
    { waited: true, outcomes: ["reset"], left: ["reset:all"] });
});

// P5-2 (the reviewer's probes): the erasure takes the caller's log_events lock, so a batch from the same person on
// another tab or device is either erased with the rest or refused as dated before the erasure
const yesterday = async () => (await admin.query(`select ((now() at time zone 'America/New_York')::date - 1)::text d`)).rows[0].d;
const datedBatch = (n, day, install = randomUUID()) => events(n, install).map(e => ({ ...e, event_id: dayUuidV7(day), occurred_on: day }));
const theirs = async user => Number((await admin.query(`select count(*) n from public.analytics_events where user_id = $1`, [user])).rows[0].n);

test("P5-2: an erasure waits for the same guest's log_events batch in flight, then removes it with the rest", async () => {
  const G = await newUser({ anonymous: true });
  const [a, b] = [await connect(), await connect()];
  const first = await log(a, G, datedBatch(3, await yesterday()));        // another tab's batch: open, not committed
  const erasing = open(b, G, `select public.forget_my_analytics($1::uuid) n`, [randomUUID()]);
  const waited = await waits(b, erasing);
  if (waited) { await commit(a); await erasing; await commit(b); } else { await erasing; await commit(b); await commit(a); }
  assert.deepEqual({ waited, sent: first.inserted, left: await theirs(G) }, { waited: true, sent: 3, left: 0 });
});

test("P5-2: a log_events call arriving while the erasure is open waits, then ignores what's dated before it", async () => {
  const G = await newUser({ anonymous: true });
  const [a, b] = [await connect(), await connect()];
  await open(b, G, `select public.forget_my_analytics($1::uuid) n`, [randomUUID()]);   // open, not committed
  const logging = log(a, G, datedBatch(2, await yesterday()));
  const waited = await waits(a, logging);
  let answer;
  if (waited) { await commit(b); answer = await logging; await commit(a); } else { answer = await logging; await commit(a); await commit(b); }
  assert.deepEqual({ waited, ignored: answer.ignored, left: await theirs(G) }, { waited: true, ignored: 2, left: 0 });
});

// A known limit (m2's comment): each call reads the shared pool once, and different callers don't take turns, so
// concurrent calls can pass it. Worst case: every call reads the pool before any commits, each inserting up to what was
// left (at most a batch, 100): overshoot (calls - 1) x min(left, 100). Measured here at 50 left, 8 calls.
test("the shared pools' overshoot, measured: (calls - 1) x what was left at worst, never more", async t => {
  const N = 8, LEFT = 50;
  const pools = [
    { name: "guests' 30,000", cap: 30000, where: "guest_session", caller: () => newUser({ anonymous: true }),
      fill: async n => seed(n, { user: await newUser({ anonymous: true }), guest: true }) },
    { name: "visitors' 10,000", cap: 10000, where: "not had_session", caller: async () => null, fill: n => seed(n, {}) },
  ];
  const cs = await Promise.all(Array.from({ length: N }, () => connect()));
  for (const pool of pools) {
    await pool.fill(pool.cap - LEFT - await countToday(pool.where));
    const callers = await Promise.all(cs.map(() => pool.caller()));
    // worst case: all N transactions open together before any commits
    await Promise.all(cs.map((c, i) => log(c, callers[i], events(100, undefined, "pg17-pool"))));
    await Promise.all(cs.map(commit));
    const worst = await countToday(pool.where) - pool.cap;
    await admin.query(`delete from public.analytics_events where app_version = 'pg17-pool' and received_on = $1`, [today]);   // this case's own
    // as it happens: N calls sent at once, each committing as soon as it's done
    await Promise.all(cs.map((c, i) => once(c, callers[i], logSql, [JSON.stringify(events(100, undefined, "pg17-pool"))])));
    const natural = await countToday(pool.where) - pool.cap;
    await admin.query(`delete from public.analytics_events where app_version in ('pg17-pool', 'pg17-seed') and received_on = $1`, [today]);
    t.diagnostic(`${pool.name}: ${N} calls at ${LEFT} left: worst case ${worst} over, sent at once ${natural} over`);
    assert.equal(worst, (N - 1) * LEFT, pool.name);
    assert.ok(natural >= 0 && natural <= (N - 1) * LEFT, `${pool.name}: ${natural}`);
  }
});

// ---------- looking after Community (20261222024546_moderation_workflow.sql) ----------
/** A walk anyone can see, and people old enough for their reports to count. */
async function reported(people) {
  const [owner, ...rest] = await Promise.all(Array.from({ length: people + 1 }, () => newUser()));
  await admin.query("update auth.users set created_at = now() - interval '9 days'");
  await admin.query("update public.profiles set username = 'u' || left(replace(id::text, '-', ''), 12) where username is null");
  await admin.query("update private.app_switches set is_on = true where name = 'community'");
  const { rows: [{ id: walk }] } = await once(await connect(), owner, `insert into public.walk_shares (source_key, title, stops, audience) values ('k', 'Copley loop', $1, 'public') returning id`,
    [JSON.stringify([{ name: "Copley Square", placeId: "p-copley", point: [42.3499, -71.0765] }])]);
  const report = (c, who) => open(c, who, "insert into public.reports (reported_user, share_id, reason) values ($1, $2, 'spam')", [owner, walk]);
  const hidden = async () => (await admin.query("select 1 from private.hidden_content where id = $1", [walk])).rows.length === 1;
  return { walk, people: rest, report, hidden };
}

test("the second and third report at the same moment count each other, so the walk is hidden", async () => {
  const { people: [R1, R2, R3], report, hidden } = await reported(3);
  const [a, b] = [await connect(), await connect()];
  await report(a, R1); await commit(a);
  await report(a, R2);
  const pending = report(b, R3), waited = await waits(b, pending);
  await commit(a); await pending; await commit(b);
  assert.deepEqual({ waited, hidden: await hidden() }, { waited: true, hidden: true });
});

test("two moderators deciding at the same moment: the first counts, the second is told it changed", async () => {
  const { walk, people: [R1, M1, M2], report, hidden } = await reported(3);
  await admin.query("insert into private.moderators (user_id) values ($1), ($2)", [M1, M2]);
  const [a, b] = [await connect(), await connect()], decide = (c, who, hide) => open(c, who, "select public.decide_report('share', $1, $2)", [walk, hide]);
  await report(a, R1); await commit(a);
  await decide(a, M1, true);
  const pending = decide(b, M2, false).then(() => "decided", error => error.code), waited = await waits(b, pending);
  await commit(a);
  const second = await pending;
  await b.query("rollback");
  assert.deepEqual({ waited, second, hidden: await hidden() }, { waited: true, second: "PT409", hidden: true });
});
