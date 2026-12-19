// Every migration replays from empty on Postgres 17 (production runs 17.12), and the repo's RLS check holds after them.
import { readFileSync } from "node:fs";
import { boot, fails, migrationFiles, ok } from "./pglite.mjs";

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
