// SQL tests without a database server: PGlite (Postgres 17 compiled to WASM) with Supabase's stand-ins, then every
// migration in supabase/migrations in order. Stand-ins: the anon/authenticated/service_role roles, auth.uid() and
// auth.role() read from the request's JWT claims (as PostgREST sets them), a storage stub, and production's default
// privileges. Not covered here: lock contention (one connection; supabase/pg17 reuses this setup on a real Postgres 17),
// Auth, Storage and PostgREST themselves.
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = new URL("../migrations/", import.meta.url);
export const migrationFiles = () => readdirSync(MIGRATIONS).filter(f => f.endsWith(".sql")).sort();
// Not in production yet. Production applies them after everything there, the walk_events cap (stamped 20261219232505)
// included, though their files sort before it, and analytics first: it goes live first (O2). Order "production" (or
// MIGRATION_ORDER=production) replays that order. Once one is live, take it out of this list.
export const UNAPPLIED = ["_analytics_events.sql", "_profile_items.sql", "_catalogue_limits.sql", "_journey_photos.sql"];
export const ordered = order => order !== "production" ? migrationFiles()
  : [...migrationFiles().filter(f => !UNAPPLIED.some(u => f.includes(u))), ...UNAPPLIED.map(u => migrationFiles().find(f => f.includes(u))).filter(Boolean)];
export const migrationSql = name => readFileSync(new URL(migrationFiles().find(f => f.includes(name)), MIGRATIONS), "utf8");

export const BOOTSTRAP = `
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create schema auth; create schema storage; create schema extensions;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
create table auth.users (id uuid primary key, instance_id uuid, aud text, role text, updated_at timestamptz default now(), email text, raw_user_meta_data jsonb not null default '{}', is_anonymous boolean not null default false, created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
grant execute on all functions in schema auth to anon, authenticated, service_role;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[], owner uuid, created_at timestamptz default now(), updated_at timestamptz default now());
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid, created_at timestamptz default now(), metadata jsonb);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)] $$;
grant execute on function storage.foldername(text) to anon, authenticated;
create publication supabase_realtime;
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public grant truncate, references, trigger on tables to anon, authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public;
`;

/** Two accounts (A, B) and two guests (G, H, anonymous users). */
export const ids = {
  A: "00000000-0000-4000-8000-00000000000a", B: "00000000-0000-4000-8000-00000000000b",
  G: "00000000-0000-4000-8000-0000000000a1", H: "00000000-0000-4000-8000-0000000000a2",
};

/** A fresh database with every migration applied (or all but those whose name contains one of `except`), plus users A, B, G and H. */
export async function boot({ except = [], order = process.env.MIGRATION_ORDER } = {}) {
  const db = await PGlite.create();
  await db.exec(BOOTSTRAP);
  for (const file of ordered(order)) if (!except.some(name => file.includes(name))) await db.exec(readFileSync(new URL(file, MIGRATIONS), "utf8"));
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
      ('${ids.A}', 'a@example.invalid', '{"username":"alice_a"}'), ('${ids.B}', 'b@example.invalid', '{"username":"bob_b"}');
    insert into auth.users (id, is_anonymous) values ('${ids.G}', true), ('${ids.H}', true);`);
  return db;
}

/** Runs one statement as a user the way PostgREST does (role plus JWT claims, in its own transaction); null = anon. */
export function actor(db) {
  return async function as(user, sql, params = []) {
    const anonymous = Boolean(user && (await db.query(`select is_anonymous from auth.users where id = $1`, [user])).rows[0]?.is_anonymous);
    const claims = user ? JSON.stringify({ sub: user, role: "authenticated", is_anonymous: anonymous }) : JSON.stringify({ role: "anon" });
    await db.exec("begin");
    try {
      await db.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
      await db.exec(`set local role ${user ? "authenticated" : "anon"}`);
      const r = await db.query(sql, params);
      await db.exec("commit");
      return r;
    } catch (e) { await db.exec("rollback"); throw e; }
  };
}

/** Seeds analytics history as it arrived: each event received on its own day, with a session when it has a user. */
export const seedEvents = (db, rows) => db.query(`insert into public.analytics_events
  select * from jsonb_populate_recordset(null::public.analytics_events, $1::jsonb)`,
  [JSON.stringify(rows.map(r => ({ props: {}, internal: false, tester: null, received_on: r.occurred_on, had_session: r.user_id != null, guest_session: false, ...r })))]);   // history: outside today's guest pool

/** The error message, or null when fn succeeds. */
export const fails = async fn => { try { await fn(); return null; } catch (e) { return e.message; } };

/** One named check. The suites compute in order against one database, then each result is its own test. */
export const ok = (name, pass, detail = "") => test(name, () => assert.ok(pass, String(detail)));

/** UUIDv7 whose timestamp is the day only (midnight UTC of the Boston calendar day): ordered by day, no time of day. */
export function dayUuidV7(dayKey) {
  const [y, m, d] = dayKey.split("-").map(Number);
  let ms = BigInt(Date.UTC(y, m - 1, d));
  const b = webcrypto.getRandomValues(new Uint8Array(16));
  for (let i = 5; i >= 0; i--) { b[i] = Number(ms & 0xffn); ms >>= 8n; }
  b[6] = 0x70 | (b[6] & 0x0f); b[8] = 0x80 | (b[8] & 0x3f);
  const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
