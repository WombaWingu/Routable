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
