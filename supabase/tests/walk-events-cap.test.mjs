// today's walk_events log: a daily cap per person (re-review F35, risk 10), counted by the server's insert time, since a
// caller can set on_date. The app's own write (lib/profile-sync.mjs recordWalkEvent) is a PostgREST upsert with
// ignoreDuplicates, which is the insert … on conflict (session_id, kind) do nothing below.
import { webcrypto } from "node:crypto";
import { boot, actor, ok, fails, ids } from "./pglite.mjs";

const db = await boot();
const as = actor(db);
const { A, G, H } = ids;
const uuid = () => webcrypto.randomUUID();
const count = async user => (await db.query(`select count(*)::int n from public.walk_events where user_id = $1`, [user])).rows[0].n;
const appWrite = (user, sessionId, kind) => as(user, `insert into public.walk_events (session_id, walk_id, kind, source, origin)
  values ($1, 'esplanade', $2, 'premade', 'catalogue') on conflict (session_id, kind) do nothing`, [sessionId, kind]);

// a normal day, through the app's write path: a start and a finish land, and a retry is ignored, not an error
const s = uuid();
const normal = await fails(async () => { await appWrite(A, s, "started"); await appWrite(A, s, "finished"); await appWrite(A, s, "finished"); });
ok("a normal day's start and finish go in through the app's upsert, and a retried finish is ignored", normal === null && await count(A) === 2, normal ?? await count(A));

// a guest's bulk insert, one statement (one PostgREST request)
const bulk = await fails(() => as(G, `insert into public.walk_events (session_id, walk_id, kind, source)
  select gen_random_uuid(), 'x', 'started', 'premade' from generate_series(1, 10000)`));
ok("a guest's bulk insert of 10,000 rows is refused whole (it would pass the 200-a-day cap)", Boolean(bulk) && await count(G) === 0, bulk ?? `${await count(G)} rows`);

// up to the cap, then one more; a row dated back (on_date, created_at) doesn't get around it
const upTo = await fails(() => as(H, `insert into public.walk_events (session_id, walk_id, kind, source)
  select gen_random_uuid(), 'x', 'started', 'premade' from generate_series(1, 199)`));
const backdated = await fails(() => as(H, `insert into public.walk_events (session_id, walk_id, kind, source, on_date, created_at)
  values (gen_random_uuid(), 'x', 'started', 'premade', '2020-01-01', '2020-01-01')`));
const stamped = (await db.query(`select (created_at at time zone 'America/New_York')::date = (now() at time zone 'America/New_York')::date as today
  from public.walk_events where user_id = $1 and on_date = '2020-01-01'`, [H])).rows[0]?.today;
const past = await fails(() => appWrite(H, uuid(), "started"));
const pastOld = await fails(() => as(H, `insert into public.walk_events (session_id, walk_id, kind, source, on_date, created_at)
  values (gen_random_uuid(), 'x', 'started', 'premade', '2020-01-02', '2020-01-02')`));
ok("200 rows a day per person: the 200th lands (its created_at is the server's, not the caller's 2020), the 201st is refused, dated back or not",
  upTo === null && backdated === null && stamped === true && /200/.test(past ?? "") && /200/.test(pastOld ?? "") && await count(H) === 200,
  JSON.stringify({ upTo, backdated, stamped, past, pastOld, n: await count(H) }));

// per person, per day: someone else isn't held back, and yesterday's rows don't count today
const other = await fails(() => appWrite(A, uuid(), "started"));
await db.query(`update public.walk_events set created_at = created_at - interval '1 day' where user_id = $1`, [H]);
const nextDay = await fails(() => appWrite(H, uuid(), "started"));
ok("the cap is per person and per day: another person still writes, and the next day starts at 0", other === null && nextDay === null, JSON.stringify({ other, nextDay }));
