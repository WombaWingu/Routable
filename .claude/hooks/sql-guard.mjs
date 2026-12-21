#!/usr/bin/env node
// PreToolUse(execute_sql) guard for team agents: production SQL must be read-only, or a
// BEGIN … ROLLBACK check. Anything that writes and could commit goes through the lead.
// shortcut: a SELECT that calls a writing function (e.g. an RPC) still passes; the charter rule covers it.
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function verdict(sql) {
  const q = sql
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, "''")
    .toLowerCase()
    .trim();
  if (/\bcommit\b|(^|;)\s*end\s*(;|$)/.test(q)) return "block"; // END alone is COMMIT; CASE … END is not
  const writes = /\b(insert|update|delete|merge|alter|drop|create|grant|revoke|truncate|comment\s+on|copy|vacuum|reindex|cluster|refresh|call|do|lock|security\s+label|import)\b/;
  if (!writes.test(q)) return "allow";
  const rolledBack = /^(begin|start\s+transaction)\b/.test(q) && /\brollback\s*;?$/.test(q);
  return rolledBack ? "allow" : "block";
}

// realpath: the hook may run through a symlinked .claude/hooks folder
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let sql;
  try {
    sql = JSON.parse(readFileSync(0, "utf8")).tool_input?.query;
  } catch {}
  // fail closed: input the guard can't read counts as a write
  if (typeof sql !== "string" || verdict(sql) === "block") {
    process.stderr.write(
      "Blocked for team agents: production SQL must be read-only or wrapped in BEGIN … ROLLBACK with no COMMIT. Return the change to the lead as a decision for the user.\n",
    );
    process.exit(2);
  }
}
