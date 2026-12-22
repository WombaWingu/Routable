// A backup of the live database that has been restored once, before anyone relies on it, and the release rehearsed on that
// copy. Nothing here changes production except `put-back … --write`. How and when: docs/architecture/deploy-and-rollback.md.
//
//   node supabase/pg17/backup.mjs save                      everything in one moment, to ~/ontheway-backups, then restored here and compared
//   node supabase/pg17/backup.mjs rehearse <file>           the waiting release on a copy of that backup, on this machine
//   node supabase/pg17/backup.mjs compare <file>            what's gone or different on the server since
//   node supabase/pg17/backup.mjs put-back <file> <table>…  rows of these tables that are gone, put back (add --write; without it, only counted)
//
// Why not `supabase db dump`: it runs pg_dump in Docker, which this Mac doesn't have, and a file nobody has restored isn't a backup.
// The connection comes from PGHOST, PGUSER, PGPASSWORD and PGSSLROOTCERT. In the file: people's walks, emails and password
// hashes. Not in it: photo files (only their list), and sign-in sessions (they're keys).
import { gunzipSync, gzipSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { localPostgres } from "./local.mjs";
import { BOOTSTRAP, migrationFiles, migrationSql } from "../tests/pglite.mjs";

const REPO = fileURLToPath(new URL("../../", import.meta.url));
const SCHEMAS = ["public", "private", "analytics", "supabase_migrations"];
const ALSO = ["auth.users", "auth.identities", "storage.buckets", "storage.objects"]; // of Supabase's own, what the app's rows hang on
const quoted = name => name.split(".").map(part => `"${part.replaceAll('"', '""')}"`).join(".");

const tablesOf = async db => (await db.query(`select format('%s.%s', n.nspname, c.relname) as name,
    (select json_agg(json_build_object('name', a.attname, 'type', format_type(a.atttypid, a.atttypmod), 'made', a.attgenerated <> '') order by a.attnum)
     from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped) as columns
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p') and (n.nspname = any($1) or n.nspname || '.' || c.relname = any($2)) order by 1`, [SCHEMAS, ALSO])).rows;
const picked = columns => columns.map(c => quoted(c.name)).join(", ");
/** How many rows, and one number for all their contents: the same here and there, or something differs. */
export const fingerprint = async (db, { name, columns }) => (await db.query(`select count(*)::int as rows, md5(coalesce(string_agg(h, '' order by h), '')) as sum
  from (select md5(to_jsonb(r)::text) as h from (select ${picked(columns)} from ${quoted(name)}) r) x`)).rows[0];

/** Every row as Postgres writes it (never through JavaScript's numbers), all from the same moment. */
export async function take(db) {
  await db.query("begin isolation level repeatable read, read only");
  try {
    await db.query("set local row_security = off"); // a row we may not see is an error, not a gap in the backup
    await db.query("set local timezone = 'UTC'");
    const { rows: [about] } = await db.query("select now() as at, current_setting('server_version') as server");
    const lines = [], tables = [];
    for (const table of await tablesOf(db)) {
      const { rows } = await db.query(`select to_jsonb(r)::text as row from (select ${picked(table.columns)} from ${quoted(table.name)}) r`);
      const print = await fingerprint(db, table);
      if (print.rows !== rows.length) throw new Error(`${table.name}: counted ${print.rows} rows and read ${rows.length}`);
      tables.push({ ...table, ...print });
      lines.push(...rows.map(r => r.row));
    }
    // last: a counter doesn't wait for the moment above, and must never be behind the rows that used it
    const { rows: counters } = await db.query(`select format('%s.%s', schemaname, sequencename) as name, last_value::text as value
      from pg_sequences where schemaname = any($1) and last_value is not null order by 1`, [SCHEMAS]);
    return { header: { format: 1, ...about, counters, tables }, lines };
  } finally { await db.query("rollback"); }
}
export const pack = ({ header, lines }) => gzipSync([JSON.stringify(header), ...lines].join("\n"));
export function unpack(bytes) {
  const [first, ...lines] = gunzipSync(bytes).toString("utf8").split("\n"), header = JSON.parse(first);
  if (header.format !== 1) throw new Error("not a backup this version can read");
  let at = 0;
  const rows = new Map(header.tables.map(t => [t.name, lines.slice(at, at += t.rows)]));
  if (at !== lines.length) throw new Error(`the file is damaged: ${at} rows expected, ${lines.length} in it`);
  return { header, rows };
}

/** Puts in the rows that aren't there, and never touches one that is. Returns how many per table. The caller owns the transaction. */
async function insertMissing(db, backup, names) {
  const there = new Map((await tablesOf(db)).map(t => [t.name, t.columns])), put = [];
  await db.query("set local session_replication_role = replica"); // as they were: no trigger stamps, counts or refuses them
  for (const table of backup.header.tables.filter(t => names.includes(t.name))) {
    const live = there.get(table.name);
    const missing = table.columns.filter(c => !live?.some(l => l.name === c.name)).map(c => c.name);
    if (missing.length) throw new Error(`${table.name} has no ${missing.join(", ")} here`);
    const into = picked(table.columns.filter(c => !live.find(l => l.name === c.name).made));
    const { rowCount } = await db.query(`insert into ${quoted(table.name)} (${into}) overriding system value
      select ${into} from jsonb_populate_recordset(null::${quoted(table.name)}, $1::jsonb) on conflict do nothing`, [`[${backup.rows.get(table.name).join(",")}]`]);
    put.push({ name: table.name, rows: rowCount });
  }
  for (const { name, value } of backup.header.counters) // never backwards: phones ask for what's newer than the last number they saw
    await db.query(`select setval($1::regclass, greatest($2::bigint, (select last_value from ${quoted(name)})))`, [quoted(name), value]);
  return put;
}
/** Rows that point at a row that isn't there, which the way back above can't notice by itself. */
export async function orphans(db) {
  const { rows } = await db.query(`select conrelid::regclass::text as child, confrelid::regclass::text as parent, conname as name,
      (select string_agg(format('p.%I = c.%I', pa.attname, ca.attname), ' and ') from unnest(conkey, confkey) k(c, p)
        join pg_attribute ca on ca.attrelid = conrelid and ca.attnum = k.c join pg_attribute pa on pa.attrelid = confrelid and pa.attnum = k.p) as match,
      (select string_agg(format('c.%I is not null', ca.attname), ' and ') from unnest(conkey) k(c) join pg_attribute ca on ca.attrelid = conrelid and ca.attnum = k.c) as present
    from pg_constraint where contype = 'f' and connamespace::regnamespace::text = any($1)`, [SCHEMAS]);
  const found = [];
  for (const key of rows) {
    const { rows: [{ n }] } = await db.query(`select count(*)::int as n from ${key.child} c where ${key.present} and not exists (select 1 from ${key.parent} p where ${key.match})`);
    if (n) found.push(`${n} in ${key.child} without their ${key.parent}`);
  }
  return found;
}
export async function putBack(db, backup, names, { write = false } = {}) {
  await db.query("begin");
  try {
    const put = await insertMissing(db, backup, names), alone = await orphans(db);
    await db.query(write && !alone.length ? "commit" : "rollback");
    return { put, alone, written: write && !alone.length };
  } catch (error) { await db.query("rollback"); throw error; }
}

/** What isn't as it was in the backup, table by table. */
export async function differences(db, backup) {
  const there = new Set((await tablesOf(db)).map(t => t.name)), out = [];
  for (const table of backup.header.tables) {
    const now = there.has(table.name) ? await fingerprint(db, table).catch(e => ({ rows: 0, sum: e.message })) : { rows: 0, sum: "no such table" };
    if (now.rows !== table.rows || now.sum !== table.sum) out.push({ name: table.name, was: table.rows, now: now.rows });
  }
  return out;
}

const versionOf = file => file.split("_")[0];
export const waiting = backup => {
  const live = new Set(backup.rows.get("supabase_migrations.schema_migrations").map(row => JSON.parse(row).version));
  const files = migrationFiles(), unknown = [...live].filter(v => !files.some(f => versionOf(f) === v));
  if (unknown.length) throw new Error(`the server has database changes this checkout doesn't: ${unknown.join(", ")}`);
  return files.filter(f => !live.has(versionOf(f)));
};
/** The backup, restored into an empty database made from this repository's own files, as far as production has them. */
export async function restore(db, backup) {
  await db.query("set timezone = 'UTC'");
  await db.query(BOOTSTRAP);
  const later = new Set(waiting(backup));
  for (const file of migrationFiles()) if (!later.has(file)) await db.query(migrationSql(file));
  // Supabase's own tables are stand-ins here: they take the shape they have there. Ours must have it already.
  const own = backup.header.tables.filter(t => ALSO.includes(t.name) || t.name.startsWith("supabase_migrations."));
  await db.query("create schema if not exists supabase_migrations");
  for (const { name, columns } of own) {
    await db.query(`create table if not exists ${quoted(name)} ()`);
    for (const c of columns) { // a type only Supabase has (storage.buckettype) is text here: it reads the same
      const { rows: [{ known }] } = await db.query("select to_regtype($1) is not null as known", [c.type]);
      await db.query(`alter table ${quoted(name)} add column if not exists ${quoted(c.name)} ${known ? c.type : "text"}`);
    }
  }
  await db.query("begin");
  try {
    await db.query(`truncate ${backup.header.tables.map(t => quoted(t.name)).join(", ")} cascade`); // the rows the files themselves bring
    await insertMissing(db, backup, backup.header.tables.map(t => t.name));
    await db.query("commit");
  } catch (error) { await db.query("rollback"); throw error; }
  return { different: await differences(db, backup), alone: await orphans(db) };
}

// ---------- by hand ----------
async function server() {
  const { PGHOST: host, PGSSLROOTCERT: cert } = process.env;
  if (!host || !process.env.PGUSER || !process.env.PGPASSWORD) throw new Error("Set PGHOST, PGUSER and PGPASSWORD first.");
  if (!cert) throw new Error("Set PGSSLROOTCERT to Supabase's certificate, so this can't be talking to someone else.");
  const db = new pg.Client({ database: "postgres", ssl: { ca: readFileSync(cert, "utf8") } });
  await db.connect();
  return db;
}
async function locally(task) {
  const local = await localPostgres();
  try { return await task(await local.connect(), local); } finally { await local.stop(); }
}
const say = line => console.log(line);
const total = tables => tables.reduce((n, t) => n + t.rows, 0);

async function main([command, path, ...rest]) {
  if (command === "save") {
    const file = resolve(path ?? join(homedir(), "ontheway-backups", `${new Date().toISOString().slice(0, 16).replaceAll(":", "")}.jsonl.gz`));
    if (!relative(REPO, file).startsWith("..")) throw new Error("Not inside the project: it's public on GitHub.");
    const db = await server();
    let bytes;
    try { bytes = pack(await take(db)); } finally { await db.end(); }
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(file, bytes, { mode: 0o600, flag: "wx" });
    const backup = unpack(readFileSync(file)), { different, alone } = await locally(copy => restore(copy, backup));
    say(`${file}\n${backup.header.tables.length} tables, ${total(backup.header.tables)} rows, taken ${backup.header.at}`);
    for (const t of different) say(`NOT THE SAME after restoring: ${t.name}, ${t.was} rows there, ${t.now} here`);
    for (const line of alone) say(`Points at nothing: ${line}`);
    if (different.length) throw new Error("This backup can't be relied on.");
    say("Restored on this Mac and compared: every row the same. It holds people's private data. Delete it when it's no longer needed.");
  } else if (command === "rehearse") {
    const { rehearse } = await import("./release.mjs"), backup = unpack(readFileSync(path));
    const checks = await locally(copy => rehearse(copy, backup));
    for (const { ok, text } of checks) say(`${ok ? "ok     " : "NOT OK "} ${text}`);
    if (checks.some(c => !c.ok)) throw new Error("Don't release.");
  } else if (command === "compare" || command === "put-back") {
    const backup = unpack(readFileSync(path)), names = rest.filter(a => a !== "--write"), write = rest.includes("--write");
    if (command === "put-back" && !names.length) throw new Error("Which tables? Name each one. Rows someone deleted on purpose would come back too.");
    const known = backup.header.tables.map(t => t.name), wrong = names.filter(n => !known.includes(n));
    if (wrong.length) throw new Error(`Not in this backup: ${wrong.join(", ")}`);
    const db = await server();
    try {
      if (command === "compare") for (const t of await differences(db, backup)) say(`${t.name}: ${t.was} rows then, ${t.now} now, and not all the same`);
      else {
        const { put, alone, written } = await putBack(db, backup, names, { write });
        for (const t of put) say(`${t.name}: ${t.rows} ${written ? "put back" : "are gone"}`);
        for (const line of alone) say(`Nothing written: ${line}`);
        if (!written && !alone.length) say("Nothing written. Add --write to put them back.");
      }
    } finally { await db.end(); }
  } else throw new Error("save · rehearse <file> · compare <file> · put-back <file> <table>… [--write]");
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
