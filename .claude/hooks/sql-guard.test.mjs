import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verdict } from "./sql-guard.mjs";

test("sql guard lets reads and rolled-back checks through", () => {
  for (const sql of [
    "select * from pg_policies where tablename = 'places'",
    "with x as (select 1) select * from x",
    "select updated_at, created_at, deleted from walk_events",
    "select 'please update me' as note",
    "explain select 1",
    "begin; insert into places(name) values ('t'); select count(*) from places; rollback;",
    "BEGIN;\n-- create a throwaway user\nINSERT INTO auth.users(id) VALUES (gen_random_uuid());\nROLLBACK",
    "select pg_get_functiondef('public.walk_share_by_link'::regproc)",
    "select case when count(*) > 0 then 'yes' else 'no' end;",
  ]) assert.equal(verdict(sql), "allow", sql);
});

test("sql guard blocks anything that could commit a write", () => {
  for (const sql of [
    "insert into places(name) values ('x')",
    "update profile_state set data = '{}'",
    "delete from walk_events",
    "alter table places enable row level security",
    "revoke execute on function public.create_profile_for_new_user() from anon",
    "create policy p on places for insert with check (true)",
    "begin; delete from walk_events; commit;",
    "begin; delete from walk_events; end;",
    "begin; delete from walk_events;",
    "with gone as (delete from walk_events returning *) select count(*) from gone",
    "do $$ begin perform 1; end $$",
    "truncate walk_events",
  ]) assert.equal(verdict(sql), "block", sql);
});

test("sql guard script exits 2 to block and 0 to allow", () => {
  const script = fileURLToPath(new URL("./sql-guard.mjs", import.meta.url));
  const run = (query) => spawnSync("node", [script], { input: JSON.stringify({ tool_input: { query } }) }).status;
  assert.equal(run("drop table places"), 2);
  assert.equal(run("select 1"), 0);
});

test("sql guard fails closed on input it can't read", () => {
  const script = fileURLToPath(new URL("./sql-guard.mjs", import.meta.url));
  for (const input of ["not json", "{}", JSON.stringify({ tool_input: { sql: "drop table places" } })])
    assert.equal(spawnSync("node", [script], { input }).status, 2, input);
});

test("sql guard still blocks when run through a symlink", () => {
  const link = join(mkdtempSync(join(tmpdir(), "sql-guard-")), "sql-guard.mjs");
  symlinkSync(fileURLToPath(new URL("./sql-guard.mjs", import.meta.url)), link);
  const status = spawnSync("node", [link], { input: JSON.stringify({ tool_input: { query: "drop table places" } }) }).status;
  assert.equal(status, 2);
});
