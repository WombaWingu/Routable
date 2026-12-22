// The waiting release on a restored copy of the live data (backup.mjs rehearse): every database change, every account's import
// through the app's own code, the switch, the way back, and forward again. Returns [{ ok, text }]; no names, only counts.
import { readFileSync } from "node:fs";
import pg from "pg";
import { orphans, differences, restore, waiting } from "./backup.mjs";
import { UNAPPLIED, migrationSql } from "../tests/pglite.mjs";
import { memoryStorage, postgrestOver } from "../tests/postgrest.mjs";
import { roomy } from "../../lib/roomy-storage.mjs";
import { createSaved } from "../../lib/saved.mjs";

const MISSING = readFileSync(new URL("../tests/import-check.sql", import.meta.url), "utf8");
const quiet = { set: () => 0, clear: () => {} };
// Which old tables each change may alter. Anything else that changes stops the release.
const MAY_CHANGE = { catalogue_limits: ["public.popular_routes"] };

export async function rehearse(db, backup) {
  pg.types.setTypeParser(20, Number); // as PostgREST answers
  const checks = [], check = (ok, text) => checks.push({ ok: Boolean(ok), text });
  const { different, alone } = await restore(db, backup);
  check(!different.length, `the backup restores: ${backup.header.tables.length} tables, ${different.length} different`);
  check(!alone.length, `every row has what it points at${alone.length ? `: ${alone.join("; ")}` : ""}`);

  const left = waiting(backup), order = [...UNAPPLIED.map(u => left.find(f => f.includes(u))).filter(Boolean), ...left.filter(f => !UNAPPLIED.some(u => f.includes(u)))];
  const allowed = new Set();
  for (const file of order) {
    for (const [name, tables] of Object.entries(MAY_CHANGE)) if (file.includes(name)) tables.forEach(t => allowed.add(t));
    const start = performance.now(), failed = await db.query(migrationSql(file)).then(() => null, e => e.message);
    if (failed) { check(false, `${file}: ${failed}`); return checks; }
    const changed = (await differences(db, backup)).map(t => t.name).filter(t => !allowed.has(t));
    check(!changed.length, `${file} applies in ${Math.round(performance.now() - start)} ms and changes no one's rows${changed.length ? `, except ${changed.join(", ")}` : ""}`);
  }
  if (!left.some(f => f.includes("_profile_items"))) return checks; // the sync release is behind us

  const api = postgrestOver({ exec: sql => db.query(sql), query: (sql, params) => db.query(sql, params) });
  const { rows: people } = await db.query("select user_id as id, data from public.profile_state order by 1");
  const phone = id => createSaved({ client: api.postgrest({ user: id, anonymous: false }), userId: id, storage: roomy(memoryStorage()), install: crypto.randomUUID(),
    timers: quiet, locks: null, win: null, doc: null, online: () => true, serverOffset: () => null });
  const inHistory = saved => saved.profile().completions.map(c => c.id).sort().join();
  const oldSave = async id => {
    try { await api.asSession({ user: id, anonymous: false }, `insert into public.profile_state (user_id, data) values ($1, '{"old":"tab"}')
      on conflict (user_id) do update set data = excluded.data`, [id]); return "saved"; } catch (e) { return e.code; }
  };
  const missing = async () => (await db.query(MISSING)).rows.length;

  const firsts = new Map();
  for (const { id } of people) { const saved = phone(id); await saved.sync.syncOnce(); firsts.set(id, saved); }
  check(await missing() === 0, `${people.length} accounts open the new version: ${await missing()} of their old things missing`);
  check(!(await differences(db, backup)).some(t => t.name === "public.profile_state"), "their old copies are as they were");
  const count = async () => (await db.query("select count(*) as n, max(version) as v from public.profile_items")).rows[0];
  const before = await count();
  let same = true;
  for (const { id } of people) { const second = phone(id); await second.sync.syncOnce(); same &&= inHistory(second) === inHistory(firsts.get(id)); }
  const after = await count();
  check(same && before.n === after.n && before.v === after.v, `a second device of each shows the same walks and adds nothing (${after.n} records)`);

  if (!people.length) return checks;
  const [{ id: one }] = people, walk = { id: crypto.randomUUID(), walkId: "rehearsal", title: "Rehearsal", completedAt: new Date().toISOString(), status: "completed" };
  await db.query("revoke insert, update on public.profile_state from authenticated");
  check(await oldSave(one) === "42501", "after the switch an old tab can't save the old way");
  check(!(await differences(db, backup)).some(t => t.name === "public.profile_state"), "and the old copies still are as they were");
  firsts.get(one).record(walk);
  await firsts.get(one).sync.syncOnce();
  await db.query("grant insert, update on public.profile_state to authenticated"); // the way back: the old version saves again
  const { rows: [{ data }] } = await db.query("select data from public.profile_state where user_id = $1", [one]);
  check(await oldSave(one) === "saved", "gone back, the old version saves again");
  await db.query("update public.profile_state set data = $2 where user_id = $1", [one, data]);
  await db.query("revoke insert, update on public.profile_state from authenticated"); // and forward again
  const again = phone(one);
  await again.sync.syncOnce();
  check(again.profile().completions.some(c => c.id === walk.id) && await missing() === 0, "forward again, the walk saved in between is there and nothing is missing");
  check(!(await orphans(db)).length, "and every row still has what it points at");
  return checks;
}
