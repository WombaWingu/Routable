// Every migration replays from empty on Postgres 17 (production runs 17.12), and the repo's RLS check holds after them.
import { readFileSync } from "node:fs";
import { boot, fails, migrationFiles, ok, UNAPPLIED } from "./pglite.mjs";

const db = await boot();
const files = migrationFiles();
const version = (await db.query("select current_setting('server_version_num')::int v")).rows[0].v;
ok("PGlite runs Postgres 17, as production does (no newer features can slip into a migration)", version >= 170000 && version < 180000, version);
ok(`all ${files.length} migrations replay from empty, in version order`, files.length >= 19, `${files[0]} … ${files.at(-1)}`);

// rls-check.sql ends in an error on purpose (so it keeps nothing); the error message is the result list
const message = (await fails(() => db.exec(readFileSync(new URL("./rls-check.sql", import.meta.url), "utf8")))) ?? "";
const lines = message.replace(/^RLS RESULTS[^:]*: /, "").split(/ \| |\n/).filter(Boolean);
const counted = lines.filter(line => /\(want \d+\): \d+$/.test(line));
const wrong = counted.filter(line => { const [, want, got] = line.match(/\(want (\d+)\): (\d+)$/); return want !== got; });
ok("rls-check.sql: 23 results, every count as wanted and nothing allowed that shouldn't be",
  lines.length === 23 && wrong.length === 0 && !lines.some(line => line.includes("ALLOWED (bad)")), [...wrong, message.slice(0, 300)].join(" | "));

// Production applied the walk_events cap alone, before m1 and m2, whose files sort before it: both orders must build the same thing
const catalog = d => d.query(`select string_agg(x, E'\n' order by x) s from (
    select 'fn ' || p.oid::regprocedure || ' ' || md5(pg_get_functiondef(p.oid)) || ' ' || coalesce(p.proacl::text, '') x
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private', 'analytics') and p.prokind = 'f'
    union all select 'rel ' || c.oid::regclass || ' ' || c.relkind::text || ' ' || c.relrowsecurity || ' ' || coalesce(c.relacl::text, '')
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private', 'analytics') and c.relkind in ('r', 'v', 'i')
    union all select 'trg ' || tgrelid::regclass || ' ' || tgname || ' ' || md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal
    union all select 'pol ' || schemaname || '.' || tablename || ' ' || policyname || ' ' || cmd || ' ' || roles::text || ' ' || md5(coalesce(qual, '') || coalesce(with_check, '')) from pg_policies
  ) t`).then(r => r.rows[0].s);
const production = await boot({ order: "production" }), [inFileOrder, inProductionOrder] = [await catalog(db), await catalog(production)];
ok(`production's order (the cap, then ${UNAPPLIED.join(" and ")}) builds the same functions, tables, grants, triggers and policies as file order`,
  inFileOrder === inProductionOrder && inFileOrder.includes("walk_events_daily_cap") && inFileOrder.includes("log_events"),
  inFileOrder.split("\n").filter(l => !inProductionOrder.includes(l)).slice(0, 5).join(" | "));
