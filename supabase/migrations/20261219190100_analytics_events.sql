-- First-party, insert-only usage events and versioned metric views (docs/designs/2026-12-19-p0-analytics-foundation.md).
-- Target: production Postgres 17.12; uses nothing newer than 17. Reads nothing from the profile_items migration, so it
-- applies with or without it (review F28, O5).
-- Tests: supabase/tests/analytics.test.mjs, attacks-analytics.test.mjs, metrics.test.mjs, rereview.test.mjs,
-- gate-dry-run.test.mjs, decision-18.test.mjs. Provisional version: renamed to production's when applied.
begin;

-- 1. What may be logged: event names and, per event, the prop keys allowed. Values are booleans, whole numbers or short
--    tokens with no spaces, so free text and coordinates (decimals) can't get in. Where a prop has a rule, its value must
--    also be one of the listed strings, or a whole number from 0 to the listed maximum (review F31). Some props are
--    required, so no metric reads a walk it can't place (review F26). Changing the lists = replacing this.
create or replace function private.analytics_event_ok(p_name text, p_props jsonb)
returns boolean language sql immutable set search_path = '' as $$
  with spec as (select '{
      "app_opened": ["entry", "first_on_device", "condition"],
      "walks_browsed": ["surface", "result_count", "filters_on"],
      "walk_opened": ["walk_id", "source", "rank"],
      "suggestions_shown": ["surface", "count", "via"],
      "walk_created": ["anchors", "stops"],
      "walk_started": ["walk_session", "walk_id", "source_kind", "origin", "prompt", "ms_since_open", "condition"],
      "walk_resume_offered": ["walk_session", "where"],
      "walk_resumed": ["walk_session", "where", "minutes_away"],
      "walk_end_opened": ["walk_session", "stops_reached", "has_memories", "where"],
      "walk_ended": ["walk_session", "status", "stops_reached", "stops_total", "ms_since_start", "minutes", "kept", "reason", "where"],
      "walk_left": ["walk_session", "via"],
      "walk_replace_asked": ["walk_session", "via", "stops_reached"],
      "walk_replace_confirmed": ["walk_session", "via", "stops_reached"],
      "walk_replace_cancelled": ["walk_session", "via", "stops_reached"],
      "walk_restored": ["walk_session", "minutes_since_save", "landing"],
      "walk_deleted": ["where", "status", "had_photos"],
      "walk_logged": ["walk_session", "days_ago", "has_photos"],
      "saved": ["what", "where", "walk_id"],
      "plan_saved": ["days_ahead", "walk_id"],
      "memory_created": ["kind", "phase", "walk_session"],
      "memory_viewed": ["surface", "age_bucket", "walk_session"],
      "share_created": ["kind"],
      "share_link_opened": ["kind", "recipient_state"],
      "feed_opened": [],
      "prompt_shown": ["prompt", "where", "browser"],
      "prompt_acted": ["prompt", "where", "browser"],
      "feedback_given": ["item", "value"],
      "api_usage": ["maps", "nearby", "details", "photos", "routes", "autocomplete"],
      "error_shown": ["area", "kind", "where"],
      "sync_recovered": ["after_seconds", "attempts"],
      "signout_started": ["unsynced_items", "browser_only_photos", "online"],
      "signout_confirm_shown": ["reason"],
      "signout_completed": ["removed_items", "removed_photos", "confirmed"],
      "signout_cancelled": ["reason"],
      "guest_claim_shown": ["walks", "favorites", "plans", "photos"],
      "guest_claim_added": ["walks"],
      "guest_claim_left": ["walks"],
      "guest_claim_failed": ["walks"],
      "account_created_from_guest": ["walks_kept", "photos_kept"],
      "history_delete_opened": ["scope"],
      "history_delete_download_tapped": ["scope"],
      "history_deleted": ["scope"],
      "history_delete_failed": ["scope", "kind"],
      "history_reset_applied": ["removed_local", "kept_in_progress"],
      "tester_code_entered": ["via"],
      "analytics_off": []
    }'::jsonb as allowed,
    -- enums for every prop a metric reads (review F31), the walking bar's (docs/designs/2026-12-19-walking-bar.md §14) and
    -- decision 17's; a maximum for every count. origin and source_kind match walk_events and lib/profile-sync.mjs walkSource,
    -- plus origin made, a walk made in the editor (decision 28.3), which walk_events never had. walk_opened's source takes the
    -- same nine (V-2). via: a surface shown counted by the on-screen rule or as it opened (view), or by a tap first (tap; V-1).
    '{
      "app_opened": {"entry": ["direct", "share_link", "invite", "home_screen"]},
      "walks_browsed": {"result_count": 1000},
      "walk_opened": {"source": ["catalogue", "suggestion", "from_here", "discover", "saved", "today", "link", "feed", "made"], "rank": 1000},
      "suggestions_shown": {"count": 50, "via": ["view", "tap"]},
      "walk_created": {"anchors": 50, "stops": 50},
      "walk_started": {"source_kind": ["premade", "custom", "shared_copy"],
                       "origin": ["catalogue", "suggestion", "from_here", "discover", "saved", "today", "link", "feed", "made"],
                       "prompt": ["next_up", "finish_suggestion", "guest_durability"], "ms_since_open": 86400000},
      "walk_resumed": {"where": ["bar", "list_card", "link", "reload", "finish", "walk_page"],
                       "minutes_away": ["0_1", "2_7", "8_30", "31_plus"]},
      "walk_end_opened": {"where": ["walk", "bar"], "stops_reached": 50},
      "walk_ended": {"status": ["completed", "ended_early"], "where": ["walk", "bar"], "reason": ["user", "timeout", "replaced"],
                     "stops_reached": 50, "stops_total": 50, "ms_since_start": 172800000, "minutes": 2880},
      "walk_left": {"via": ["all_walks", "back", "tab", "link", "other"]},
      "walk_replace_asked": {"via": ["start", "link", "walk_this", "lobby", "profile"], "stops_reached": 50},
      "walk_replace_confirmed": {"via": ["start", "link", "walk_this", "lobby", "profile"], "stops_reached": 50},
      "walk_replace_cancelled": {"via": ["start", "link", "walk_this", "lobby", "profile"], "stops_reached": 50},
      "walk_restored": {"minutes_since_save": ["0_1", "2_7", "8_30", "31_plus"], "landing": ["walk", "link"]},
      "walk_deleted": {"status": ["in_progress", "completed", "ended_early", "logged"]},
      "plan_saved": {"days_ahead": 400},
      "memory_viewed": {"age_bucket": ["0_1", "2_7", "8_30", "31_plus"]},
      "prompt_shown": {"prompt": ["next_up", "finish_suggestion", "guest_durability"]},
      "prompt_acted": {"prompt": ["next_up", "finish_suggestion", "guest_durability"]},
      "feedback_given": {"value": 5},
      "api_usage": {"maps": 1000, "nearby": 1000, "details": 1000, "photos": 1000, "routes": 1000, "autocomplete": 1000},
      "sync_recovered": {"after_seconds": 2592000, "attempts": 1000},
      "signout_started": {"unsynced_items": 5000, "browser_only_photos": 5000},
      "signout_completed": {"removed_items": 5000, "removed_photos": 5000},
      "guest_claim_shown": {"walks": 5000, "favorites": 5000, "plans": 5000, "photos": 5000},
      "guest_claim_added": {"walks": 5000}, "guest_claim_left": {"walks": 5000}, "guest_claim_failed": {"walks": 5000},
      "account_created_from_guest": {"walks_kept": 5000, "photos_kept": 5000},
      "history_reset_applied": {"removed_local": 5000, "kept_in_progress": 10},
      "tester_code_entered": {"via": ["link", "profile"]}
    }'::jsonb as rules,
    '{
      "walk_started": ["walk_session", "walk_id", "origin"],
      "walk_ended": ["walk_session", "status"],
      "tester_code_entered": ["via"]
    }'::jsonb as required)
  select coalesce(spec.allowed ? p_name, false)
     and jsonb_typeof(p_props) = 'object'
     and pg_column_size(p_props) <= 2048
     and not exists (
       select 1 from jsonb_each(p_props) e
       where not (spec.allowed -> p_name) ? e.key
          or not (jsonb_typeof(e.value) = 'boolean'
               or (jsonb_typeof(e.value) = 'number' and (e.value #>> '{}')::numeric = trunc((e.value #>> '{}')::numeric)
                   and abs((e.value #>> '{}')::numeric) < 1000000000)
               or (jsonb_typeof(e.value) = 'string' and (e.value #>> '{}') ~ '^[A-Za-z0-9_:.-]{1,64}$'
                   -- no clock inside a token, such as a Date.now() id (review F8); UUIDs are random, so set aside first
                   and regexp_replace(e.value #>> '{}', '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '', 'gi') !~ '[0-9]{10}'))
          or (spec.rules -> p_name) ? e.key and not case
               when jsonb_typeof(spec.rules -> p_name -> e.key) = 'array'
                 then jsonb_typeof(e.value) = 'string' and (spec.rules -> p_name -> e.key) ? (e.value #>> '{}')
               when jsonb_typeof(e.value) = 'number'
                 then (e.value #>> '{}')::numeric between 0 and (spec.rules -> p_name ->> e.key)::numeric
               else false end)
     and not exists (select 1 from jsonb_array_elements_text(coalesce(spec.required -> p_name, '[]')) k where not p_props ? k)
  from spec
$$;
revoke all on function private.analytics_event_ok(text, jsonb) from public, anon, authenticated;

-- 2. The events. No time of day anywhere: a Boston day, an order within the app open, and an event_id whose UUIDv7
--    timestamp the client sets to that day's midnight UTC (RFC 9562 §6.1 lets implementations alter it).
create table if not exists public.analytics_events (
  event_id uuid primary key,
  install_id uuid not null,                         -- random per browser install, analytics only; never a fingerprint
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  session_id uuid not null,                         -- one app open
  seq integer not null check (seq between 0 and 100000),
  name text not null,
  props jsonb not null default '{}'::jsonb,
  occurred_on date not null,                        -- the Boston day on the device
  received_on date not null default ((now() at time zone 'America/New_York')::date),
  app_version text not null check (app_version ~ '^[A-Za-z0-9._-]{1,40}$'),
  internal boolean not null default false,          -- a team device that opted in with ?internal=1
  tester text check (tester ~ '^[a-z0-9]{6,12}$'),  -- a pilot tester's code from their personal link or Profile (D3, decision 17); never a name
  -- logged under a guest or account session. Kept when a deleted guest's user_id goes null, so an account on the same
  -- browser never adopts that guest's events (review F32)
  had_session boolean not null default false,
  guest_session boolean not null default false,   -- logged under a guest (anonymous) session: the guests' daily pool (re-check M2)
  constraint analytics_events_allowed check (private.analytics_event_ok(name, props)),
  -- at most 7 days late (decision 18): the views' grace for offline queues, so nobody can send a finished history at
  -- once (review F30)
  constraint analytics_events_day check (occurred_on between received_on - 7 and received_on + 1),
  -- the id's timestamp (its first 48 bits, in ms) must be a midnight, so no time of day can arrive inside it
  constraint analytics_events_id_day_only check (('x' || left(replace(event_id::text, '-', ''), 12))::bit(48)::bigint % 86400000 = 0)
);
create index if not exists analytics_events_install_day on public.analytics_events (install_id, received_on);
create index if not exists analytics_events_user_day on public.analytics_events (user_id, received_on); -- erasure and the session cap
create index if not exists analytics_events_name_day on public.analytics_events (name, occurred_on);
create index if not exists analytics_events_visitor_day on public.analytics_events (received_on) where not had_session; -- the visitor cap
create index if not exists analytics_events_guest_day on public.analytics_events (received_on) where guest_session; -- the guests' pool
create index if not exists analytics_events_tester_day on public.analytics_events (tester, received_on) where tester is not null; -- a code's own cap

-- Clients never touch the table. One function writes it: user_id comes from the session, never from the request; a
-- retried event is ignored by event_id; an invalid event is skipped and counted, so it can't block the device's queue.
-- (A plain PostgREST upsert can't do this: "on conflict (event_id)" makes Postgres apply SELECT policies to the new
-- row, and an insert-only table has none.)
revoke all on public.analytics_events from anon, authenticated;
alter table public.analytics_events enable row level security;   -- and no policies: direct access is refused

-- What "Delete my walk history" erased, so an event queued before it on another device or tab can't come back
-- (decision 12; review F7, F28). Written by forget_my_analytics, the one call every delete path makes. The browser that
-- asked keeps the rest of that day, such as a walk kept on through the reset (decision 10; review F29). Accounts and
-- guests only: a visitor with no session keeps no row, so the publishable key can't grow this table (re-check M1, the
-- lead's call); a visitor's install is one browser, and that browser clears its own queue when it erases.
create table if not exists private.analytics_erasures (
  user_id uuid not null references auth.users(id) on delete cascade,   -- the account or guest
  install_id uuid,                                                       -- the browser that asked
  erased_on date not null default ((now() at time zone 'America/New_York')::date)
);
create unique index if not exists analytics_erasures_user on private.analytics_erasures (user_id) where user_id is not null;
create index if not exists analytics_erasures_install on private.analytics_erasures (install_id, erased_on);
revoke all on private.analytics_erasures from public, anon, authenticated;
alter table private.analytics_erasures enable row level security;

-- Caps, counted once per call (review F2, F3, F35; re-check M2): per day, 1,000 events per install; 2,000 per account
-- session and 300 per guest session (the spec estimates 10–30 KB, about 30–90 events, per person); 10,000 for all
-- browse-only visitors together and 30,000 for all guest sessions together (about 3 MB and 10 MB). At a cap the call
-- stops, and the rest of the batch comes back as 'capped' (always its tail), so the device keeps those events for a later
-- day, at most 7 days: a pool someone fills on purpose every day would cost those events. So events carrying an enrolled
-- tester code skip both shared pools, the visitors' (a tester's first link open has no session yet) and the guests', and
-- count against that code's own 3,000 a day instead, visitor and guest events together (pass 4, P4-3; Op 29, the lead's
-- calls): a troll can't stall the pilot, and a leaked code can't reopen the volume. Codes are 10 random letters.
-- Walk and memory events need a session; without one they come back as 'needs_session', and the device keeps them until
-- the guest session exists (review F4, F27).
create or replace function public.log_events(events jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  guest boolean := me is not null and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false);
  today date := (now() at time zone 'America/New_York')::date;
  erased_day date;        -- the caller's last erasure (by session, or for a visitor by browser)
  erased_by uuid;         -- the browser that asked for it
  x jsonb;
  e public.analytics_events;
  inserted integer := 0; ignored integer := 0; invalid integer := 0; capped integer := 0; needs_session integer := 0; n integer;
  used integer;           -- today's events so far: the session's, or all visitors' together
  pool integer := 0;      -- today's events from all guest sessions together
  inst uuid; inst_used integer;
  tcode text;             -- the tester code last looked up, enrolled or not
  enrolled boolean := false;
  code_used integer := 0; -- today's events carrying that enrolled code (P4-3)
begin
  if jsonb_typeof(events) is distinct from 'array' or jsonb_array_length(events) not between 1 and 100 then
    raise exception 'Send between 1 and 100 events.' using errcode = '22023';
  end if;
  -- one call at a time per caller (pass 4, P4-9): parallel calls each read the caps once, so without it one guest could
  -- pass 300 by about 100 per concurrent call. A visitor is keyed by the batch's first install. The shared pools can still
  -- overshoot: N calls from different callers at once can pass one by (N - 1) x min(what's left, 100). Measured on Postgres
  -- 17.12 (supabase/pg17, F17): 8 calls sent at once with 50 left went 350 over, the worst case.
  perform pg_advisory_xact_lock(hashtextextended('log_events:' || coalesce(me::text, events -> 0 ->> 'install_id', ''), 0));
  if me is null then
    select count(*) into used from public.analytics_events a where not a.had_session and a.received_on = today;
  else
    select count(*) into used from public.analytics_events a where a.user_id = me and a.received_on = today;
    select r.erased_on, r.install_id into erased_day, erased_by from private.analytics_erasures r where r.user_id = me;
    if guest then select count(*) into pool from public.analytics_events a where a.guest_session and a.received_on = today; end if;
  end if;
  for x in select v from jsonb_array_elements(events) v loop
    begin
      e := jsonb_populate_record(null::public.analytics_events, x); -- converted inside the block: a bad field fails this event only
      if me is null and e.name in ('walk_started', 'walk_ended', 'memory_created', 'memory_viewed') then
        needs_session := needs_session + 1; continue;
      end if;
      if e.install_id is distinct from inst then
        inst := e.install_id;
        select count(*) into inst_used from public.analytics_events a where a.install_id = inst and a.received_on = today;
        if me is null then   -- a visitor's events from a browser whose account or guest erased; that browser keeps the rest of its day
          select r.erased_on into erased_day from private.analytics_erasures r where r.install_id = inst order by r.erased_on desc limit 1;
          erased_by := inst;
        end if;
      end if;
      if e.tester is distinct from tcode then
        tcode := e.tester;
        enrolled := tcode is not null and exists (select 1 from analytics.pilot_testers t where t.code = tcode);
        if enrolled then select count(*) into code_used from public.analytics_events a where a.tester = tcode and a.received_on = today; end if;
      end if;
      -- erased means erased: days before the erasure, and its own day from any other browser
      if e.occurred_on < erased_day or (e.occurred_on = erased_day and e.install_id is distinct from erased_by) then
        ignored := ignored + 1; continue;
      end if;
      if inst_used >= 1000
         or (case when enrolled then code_used >= 3000      -- an enrolled code: its own cap, no shared pool (P4-3, Op 29)
                  when me is null then used >= 10000        -- the visitors' pool
                  else pool >= 30000 end)                   -- the guests' pool (0 for an account)
         or (me is not null and used >= (case when guest then 300 else 2000 end)) then
        capped := jsonb_array_length(events) - inserted - ignored - invalid - needs_session;
        exit;
      end if;
      insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, received_on, app_version, internal, tester, had_session, guest_session)
        values (e.event_id, e.install_id, me, e.session_id, e.seq, e.name, coalesce(e.props, '{}'::jsonb), e.occurred_on, today,
                e.app_version, coalesce(e.internal, false), e.tester, me is not null, guest)
        on conflict (event_id) do nothing;
      get diagnostics n = row_count;
      if n = 1 then
        inserted := inserted + 1; used := used + 1; inst_used := inst_used + 1; pool := pool + guest::int; code_used := code_used + enrolled::int;
      else ignored := ignored + 1; end if;
    exception when data_exception or integrity_constraint_violation then
      invalid := invalid + 1;
    end;
  end loop;
  return jsonb_build_object('inserted', inserted, 'ignored', ignored, 'invalid', invalid, 'capped', capped, 'needs_session', needs_session);
end $$;
revoke all on function public.log_events(jsonb) from public;
grant execute on function public.log_events(jsonb) to anon, authenticated;

-- 3. Which installs a person has signed in on: links browse-only history to the person without any fingerprint. Accounts
--    only (a guest's events carry its own id), and at most 20 browsers each (review F35).
create table if not exists public.analytics_installs (
  install_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  linked_on date not null default ((now() at time zone 'America/New_York')::date),
  primary key (install_id, user_id)
);
create index if not exists analytics_installs_user on public.analytics_installs (user_id);
revoke all on public.analytics_installs from anon, authenticated;
grant select, insert on public.analytics_installs to authenticated;
alter table public.analytics_installs enable row level security;
drop policy if exists "link own install" on public.analytics_installs;
drop policy if exists "see own installs" on public.analytics_installs;
create policy "link own install" on public.analytics_installs for insert to authenticated
  with check (user_id = (select auth.uid()) and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false));
-- reading your own links lets the client upsert with ignoreDuplicates (Postgres applies SELECT policies on conflict)
create policy "see own installs" on public.analytics_installs for select to authenticated
  using (user_id = (select auth.uid()));
-- per row, so one bulk statement can't get past it: a row-level BEFORE trigger sees the rows its statement already added
create or replace function private.analytics_installs_cap()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.analytics_installs i where i.user_id = new.user_id and i.install_id <> new.install_id) >= 20 then
    raise exception 'An account links at most 20 browsers.' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function private.analytics_installs_cap() from public, anon, authenticated;
drop trigger if exists analytics_installs_cap on public.analytics_installs;
create trigger analytics_installs_cap before insert on public.analytics_installs for each row execute function private.analytics_installs_cap();

-- 4. Erasure, with "Delete my walk history" (decision 12) or on its own: your events, plus the events this
--    browser logged before you signed in. Another person's signed-in events on a shared browser stay theirs. Recorded,
--    so log_events ignores what arrives later from before it (section 2).
create or replace function public.forget_my_analytics(p_install uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n integer;
begin
  if me is null and p_install is null then raise exception 'Nothing to forget.' using errcode = '22023'; end if;
  -- log_events' lock for this caller (P5-2): a batch in flight from another tab or device commits first and goes with
  -- the rest, and one arriving now waits, then meets the erasure record. reset_walk_history takes 7301 before this, and
  -- log_events never takes 7301, so the order can't deadlock. shortcut: a visitor browser linked to the account (locked
  -- by its install) isn't serialized with this; its events are erased if committed, else ignored only if dated before
  perform pg_advisory_xact_lock(hashtextextended('log_events:' || coalesce(me::text, p_install::text, ''), 0));
  delete from public.analytics_events e
   where (me is not null and e.user_id = me)
      or (e.user_id is null and (e.install_id = p_install
          or (me is not null and e.install_id in (select i.install_id from public.analytics_installs i where i.user_id = me))));
  get diagnostics n = row_count;
  delete from public.analytics_installs i where i.user_id = me;
  if me is not null then   -- a visitor keeps no row (re-check M1)
    insert into private.analytics_erasures as r (user_id, install_id) values (me, p_install)
      on conflict (user_id) where user_id is not null do update set install_id = excluded.install_id, erased_on = excluded.erased_on;
  end if;
  return n;
end $$;
revoke all on function public.forget_my_analytics(uuid) from public;
grant execute on function public.forget_my_analytics(uuid) to anon, authenticated;

-- 5. Retention: raw events 13 months, then gone. Erasure records 14 days: the last event one must refuse is dated
--    the erasure day and arrives at most 7 days later (decision 18), so 7 is the minimum; 14 keeps a full grace of
--    margin, so the two never meet at the boundary, for one id and a day per erasure.
--    Run monthly (pg_cron isn't installed; enabling it needs approval).
create or replace function private.analytics_prune()
returns integer language sql security definer set search_path = '' as $$
  with gone as (delete from public.analytics_events e
    where e.occurred_on < ((now() at time zone 'America/New_York')::date - interval '13 months')::date returning 1),
  moot as (delete from private.analytics_erasures r where r.erased_on < (now() at time zone 'America/New_York')::date - 14)
  select count(*)::integer from gone
$$;
revoke all on function private.analytics_prune() from public, anon, authenticated;

-- 6. The founder's side: exclusions and metric views, in a schema the API doesn't expose.
create schema if not exists analytics;
revoke all on schema analytics from public, anon, authenticated;
create table if not exists analytics.team_users (user_id uuid primary key);
create table if not exists analytics.team_installs (install_id uuid primary key);
-- the pilot's dated prompt log: a tester was nudged by the team on that day (no free text)
create table if not exists analytics.team_prompts (person_id uuid not null, prompted_on date not null, primary key (person_id, prompted_on));
-- enrolled pilot testers by code only (D3); which code is whose stays in the team's tester sheet, never here. A code is 10
-- random lowercase letters (decision 19; scripts/tester-codes.mjs), so nobody joins a tester by guessing one
create table if not exists analytics.pilot_testers (code text primary key check (code ~ '^[a-z]{10}$'), joined_on date not null);
-- the team knows a tester only by code, so a team prompt to a tester is logged by code (review F13)
create table if not exists analytics.tester_prompts (code text not null references analytics.pilot_testers (code) on delete cascade,
  prompted_on date not null, primary key (code, prompted_on));

-- One person per event: a permanent account if the event has one; for an event logged without any session, the single
-- account this install signed in to; else the guest's anonymous id; else the install. A guest session's events stay
-- the guest's until a claim moves them, so one browser shared by two people never merges them (review F6), and they
-- stay unadopted if the guest is later deleted (had_session, review F32).
create or replace view analytics.events_resolved as
with links as (
  select i.install_id, (array_agg(i.user_id))[1] as user_id, count(*) as accounts
  from public.analytics_installs i join auth.users u on u.id = i.user_id and not u.is_anonymous
  group by i.install_id)
select e.*,
  coalesce(case when u.is_anonymous is false then e.user_id end,
           case when e.user_id is null and not e.had_session and l.accounts = 1 then l.user_id end,
           e.user_id, e.install_id) as person_id
from public.analytics_events e
left join auth.users u on u.id = e.user_id
left join links l on l.install_id = e.install_id;

create or replace view analytics.events_eligible as
select r.* from analytics.events_resolved r
where not r.internal
  and not exists (select 1 from analytics.team_installs t where t.install_id = r.install_id)
  and not exists (select 1 from analytics.team_users t where t.user_id in (r.person_id, r.user_id));

-- One row per walk session: which walk, when it started, how it ended, where the start came from in the app (cue: social,
-- app or self). A friend's walk has one id whether walked from the link (share:) or the saved copy (saved:), review F26.
-- Whether the team prompted a start isn't a cue: it depends on the unit's first walk, so the metrics apply unit_prompts.
create or replace view analytics.walk_sessions as
with starts as (
  select distinct on (props ->> 'walk_session') props ->> 'walk_session' as walk_session, person_id, install_id,
    regexp_replace(props ->> 'walk_id', '^saved:', 'share:') as walk_id,
    occurred_on as started_on, props ->> 'origin' as origin, props ->> 'prompt' as prompt, tester
  from analytics.events_eligible where name = 'walk_started' and props ? 'walk_session'
  order by props ->> 'walk_session', occurred_on, seq),
ends as (
  select props ->> 'walk_session' as walk_session,
    min(occurred_on) filter (where props ->> 'status' = 'completed') as completed_on,
    min((props ->> 'ms_since_start')::bigint) filter (where props ->> 'status' = 'completed') as completed_after_ms,
    max(occurred_on) as last_end_on,
    max((props ->> 'stops_reached')::int) as stops_reached
  from analytics.events_eligible where name = 'walk_ended' and props ? 'walk_session' group by 1)
select s.*, e.completed_on, e.completed_after_ms, e.stops_reached, e.last_end_on as ended_on,
  case when e.completed_on is not null then 'completed' when e.walk_session is not null then 'partial' else 'open' end as outcome,
  case when s.origin in ('link', 'feed') then 'social'
       when s.prompt is not null then 'app'
       else 'self' end as cue
from starts s left join ends e using (walk_session);

-- Who a population counts (D2, D3, review F30): enrolled testers by code, so a tester's devices and sessions count once
-- (a person belongs to a code once any of their events carried it); all traffic by person. Which walks count for a
-- tester (decision 19, founder, 19 Dec; worded "guests and accounts" in the memo, P4-8): every walk started on or after
-- the code's enrolment day by any guest or account that carried the code. The enrolment day (counts_from) is the first
-- day any event carried it, the personal link's opening included: a new tester's browser records it just before its walk
-- makes the guest, and that browser has no walks of its own. All traffic counts every walk (counts_from null).
create or replace view analytics.units as
select distinct 'enrolled testers'::text as population, t.code as unit, r.person_id,
  min(r.occurred_on) over (partition by t.code) as counts_from
from analytics.pilot_testers t join analytics.events_eligible r on r.tester = t.code
union all
select distinct 'all traffic', r.person_id::text, r.person_id, null::date from analytics.events_eligible r;

-- Every team prompt that reaches a unit: logged by person for any of its people, or by code for any code its people carried
-- (review F25: whichever device or session the start came from). A start is prompted, and never counts as a return, when
-- a prompt is dated from the unit's first walk day through the start's day, both included: dates carry no time of day,
-- so any contact on either day counts (the memo's "unprompted", H1, the lead's call, 19 Dec). A prompt before the first
-- walk doesn't count; the message carrying a tester's personal link isn't a prompt and is never logged.
create or replace view analytics.unit_prompts as
select distinct u.population, u.unit, t.prompted_on from analytics.units u join analytics.team_prompts t using (person_id)
union
select distinct u.population, u.unit, t.prompted_on from analytics.units u
  join (select distinct person_id, tester as code from analytics.events_eligible where tester is not null) c using (person_id)
  join analytics.tester_prompts t on t.code = c.code;

-- D4: someone who switches analytics off sends one last analytics_off (the day only) and nothing after.
create or replace view analytics.switched_off as
select person_id, min(occurred_on) as off_on from analytics.events_eligible where name = 'analytics_off' group by 1;

-- One censoring rule for every windowed metric. A window closes `days` + 8 days after it opens: an event dated its last
-- day can still arrive 7 days later, so it is final from the 8th day after (re-check L1; 7 days' grace for events
-- queued offline, the most log_events accepts; decision 18); until then a unit is "not yet observed", never churn. A
-- success seen stays a success. Someone who switched analytics off inside the window is 'switched_off': not observed,
-- never "not returning" (D4).
create or replace function analytics.window_outcome(opened date, success date, days integer, off_on date)
returns text language sql stable set search_path = '' as $$
  select case
    when success is not null and success <= opened + days then
      case when (now() at time zone 'America/New_York')::date - opened >= days + 8 then 'succeeded' else 'succeeded_window_open' end
    when off_on is not null and off_on <= opened + days then 'switched_off'
    when (now() at time zone 'America/New_York')::date - opened >= days + 8 then 'not_within_' || days || '_days'
    else 'not_yet_observed' end
$$;
revoke all on function analytics.window_outcome(date, date, integer, date) from public, anon, authenticated;

-- The north star and the three numbers reported beside it, never instead of it (decision 12; founder, 19 Dec), for each
-- population (review F30). A unit's first meaningful walk day, then a walk on a later Boston day within 30 days that the
-- team didn't prompt (unit_prompts). The first day is a day, not a walk, so the result never depends on row order (F26).
--   headline: completed walks; the same route counts.   different_route: the second is a walk_id other than every walk
--   on the first day.   self_only: the second had no prompt of any kind (cue 'self').   partial_2plus: a walk ended early
--   after 2+ stops also counts, as the first or the second.
create or replace view analytics.north_star_30d_variants as
with today as (select (now() at time zone 'America/New_York')::date as d),
walks as (
  select u.population, u.unit, v.variant, w.walk_id, w.cue, w.started_on,
    coalesce(w.completed_on, case when v.variant = 'partial_2plus' and w.stops_reached >= 2 then w.ended_on end) as walked_on
  from analytics.units u join analytics.walk_sessions w using (person_id)
  cross join (values ('headline'), ('different_route'), ('self_only'), ('partial_2plus')) v(variant)
  where u.counts_from is null or w.started_on >= u.counts_from),
firsts as (
  select population, unit, variant, min(walked_on) as first_on from walks where walked_on is not null group by 1, 2, 3),
seconds as (
  select f.population, f.unit, f.variant, min(w.walked_on) as second_on
  from firsts f join walks w using (population, unit, variant)
  where w.walked_on > f.first_on and w.walked_on <= f.first_on + 30
    and not exists (select 1 from analytics.unit_prompts p where (p.population, p.unit) = (f.population, f.unit)
                    and p.prompted_on between f.first_on and w.started_on)
    and (f.variant <> 'different_route' or not exists (select 1 from walks d where (d.population, d.unit, d.variant) = (f.population, f.unit, f.variant)
         and d.walked_on = f.first_on and d.walk_id = w.walk_id))
    and (f.variant <> 'self_only' or w.cue = 'self')
  group by 1, 2, 3),
off as (select u.population, u.unit, min(o.off_on) as off_on from analytics.units u join analytics.switched_off o using (person_id) group by 1, 2)
select f.population, f.variant, f.unit, f.first_on, today.d - f.first_on as days_observed, s.second_on,
  analytics.window_outcome(f.first_on, s.second_on, 30, o.off_on) as outcome
from firsts f cross join today left join seconds s using (population, unit, variant) left join off o using (population, unit);

create or replace view analytics.north_star_30d as
select unit::uuid as person_id, first_on, days_observed, second_on, outcome from analytics.north_star_30d_variants
where population = 'all traffic' and variant = 'headline';
comment on view analytics.north_star_30d is 'v1 2026-12-19 (decided): first completed walk; a different walk session completed on a later Boston day within 30 days, the same route included; not prompted by the team from the first walk''s day through its start''s day; partial walks excluded. Decision 12. All traffic, per person; the enrolled-tester line is in north_star_30d_variants and metric_summary. Its all-traffic line is forgeable (re-check L5, P4-10): free guest sessions can add walks; the enrolled-tester line is what the gate reads.';
create or replace view analytics.north_star_30d_different_route as
select unit::uuid as person_id, first_on, days_observed, second_on, outcome from analytics.north_star_30d_variants
where population = 'all traffic' and variant = 'different_route';
comment on view analytics.north_star_30d_different_route is 'v1 2026-12-19 (decided): the north star, with a second walk whose walk_id differs from every walk on the first day. Reported beside the headline, never instead.';
create or replace view analytics.north_star_30d_self_only as
select unit::uuid as person_id, first_on, days_observed, second_on, outcome from analytics.north_star_30d_variants
where population = 'all traffic' and variant = 'self_only';
comment on view analytics.north_star_30d_self_only is 'v1 2026-12-19 (decided): the north star, with a second walk that had no prompt of any kind (cue self). Reported beside the headline, never instead.';
create or replace view analytics.north_star_30d_partial_2plus as
select unit::uuid as person_id, first_on, days_observed, second_on, outcome from analytics.north_star_30d_variants
where population = 'all traffic' and variant = 'partial_2plus';
comment on view analytics.north_star_30d_partial_2plus is 'v1 2026-12-19 (decided): the north star, where a walk ended early after 2+ stops also counts as the first or the second. Reported beside the headline, never instead.';

create or replace view analytics.second_start_30d as
with firsts as (select person_id, min(completed_on) as first_on from analytics.walk_sessions where completed_on is not null group by 1),
seconds as (
  select f.person_id, min(w.started_on) as second_on
  from firsts f join analytics.walk_sessions w on w.person_id = f.person_id
   and w.started_on > f.first_on and w.started_on <= f.first_on + 30
   and not exists (select 1 from analytics.unit_prompts p where p.population = 'all traffic' and p.unit = f.person_id::text
                   and p.prompted_on between f.first_on and w.started_on)
  group by f.person_id)
select f.person_id, f.first_on, (now() at time zone 'America/New_York')::date - f.first_on as days_observed, s.second_on,
  analytics.window_outcome(f.first_on, s.second_on, 30, o.off_on) as outcome
from firsts f left join seconds s using (person_id) left join analytics.switched_off o using (person_id);
comment on view analytics.second_start_30d is 'v1 2026-12-19 (decided): first completed walk; a start of any other walk session on a later Boston day within 30 days, not prompted by the team from the first walk''s day through its own.';

-- per browser (review F24, O4): a visitor opens the app without a session, and the walk makes them a guest, so the
-- same person is two ids until then; every event carries its install. A person on two browsers counts twice.
create or replace view analytics.activation_7d as
with opened as (select install_id, min(occurred_on) as first_open from analytics.events_eligible where name = 'app_opened' group by 1),
started as (select install_id, min(started_on) as first_start from analytics.walk_sessions group by 1),
off as (select install_id, min(occurred_on) as off_on from analytics.events_eligible where name = 'analytics_off' group by 1)
select o.install_id, o.first_open, (now() at time zone 'America/New_York')::date - o.first_open as days_observed, s.first_start,
  analytics.window_outcome(o.first_open, s.first_start, 7, f.off_on) as outcome
from opened o left join started s using (install_id) left join off f using (install_id);
comment on view analytics.activation_7d is 'v1 2026-12-19 (decided): first app open; a first walk started within 7 days. Per browser (install), review F24. Forgeable (re-check L5, P4-10): anyone with the publishable key can add the events it reads, so read it as a lower bound on trouble, never as evidence.';

-- first walk completed within 12 hours of its start, from the duration measured on the device (no clock times needed);
-- of two walks started on the first day, the better result, so row order never decides it (review F26). The 12 hours end
-- by the next day at the latest, and close on the 8th day after that (decision 18; re-check L1)
create or replace view analytics.first_walk_completion as
with today as (select (now() at time zone 'America/New_York')::date as d)
select distinct on (w.person_id) w.person_id, w.walk_session, w.started_on, w.outcome,
  case when w.completed_after_ms is not null and w.completed_after_ms <= 43200000 then 'completed_within_12h'
       when o.off_on is not null and o.off_on <= w.started_on + 1 then 'switched_off'
       when today.d - w.started_on >= 9 then case when w.outcome = 'partial' then 'partial' else 'not_within_12h' end
       else 'not_yet_observed' end as result
from analytics.walk_sessions w cross join today left join analytics.switched_off o using (person_id)
order by w.person_id, w.started_on, w.completed_after_ms nulls last, w.outcome, w.walk_session;
comment on view analytics.first_walk_completion is 'v1 2026-12-19 (decided): a person''s first walk, completed within 12 hours of its start (device-measured duration).';

-- memory retrieval: entry = first memory made; success = a memory 8+ days old viewed within 30 days of that
create or replace view analytics.memory_retrieval_30d as
with today as (select (now() at time zone 'America/New_York')::date as d),
firsts as (select person_id, min(occurred_on) as first_on from analytics.events_eligible where name = 'memory_created' group by 1),
views as (select f.person_id, min(e.occurred_on) as viewed_on from firsts f
  join analytics.events_eligible e on e.person_id = f.person_id and e.name = 'memory_viewed'
   and e.props ->> 'age_bucket' in ('8_30', '31_plus') and e.occurred_on <= f.first_on + 30 group by 1)
select f.person_id, f.first_on, today.d - f.first_on as days_observed, v.viewed_on,
  analytics.window_outcome(f.first_on, v.viewed_on, 30, o.off_on) as outcome
from firsts f cross join today left join views v using (person_id) left join analytics.switched_off o using (person_id);
comment on view analytics.memory_retrieval_30d is 'v1 2026-12-19 (decided): first memory made; a memory 8+ days old viewed within 30 days.';

-- social conversion: entry = first shared link opened; success = any walk started within 14 days. Per browser (review
-- F24): the link opens before the walk makes the guest.
create or replace view analytics.social_conversion_14d as
with today as (select (now() at time zone 'America/New_York')::date as d),
firsts as (select install_id, min(occurred_on) as first_on from analytics.events_eligible where name = 'share_link_opened' group by 1),
starts as (select f.install_id, min(w.started_on) as started_on from firsts f
  join analytics.walk_sessions w on w.install_id = f.install_id and w.started_on between f.first_on and f.first_on + 14 group by 1),
off as (select install_id, min(occurred_on) as off_on from analytics.events_eligible where name = 'analytics_off' group by 1)
select f.install_id, f.first_on, today.d - f.first_on as days_observed, s.started_on,
  analytics.window_outcome(f.first_on, s.started_on, 14, o.off_on) as outcome
from firsts f cross join today left join starts s using (install_id) left join off o using (install_id);
comment on view analytics.social_conversion_14d is 'v1 2026-12-19 (decided): first shared link opened; any walk started within 14 days. Per browser (install), review F24. Forgeable (re-check L5, P4-10): anyone with the publishable key can add the events it reads, so read it as a lower bound on trouble, never as evidence.';

-- recommendation acceptance, per Boston week: recommended walks opened and started in the same app open / suggestions shown.
-- Recommended: Near me's, Pick a place's, Find stops after it's and Build from here's suggestions (source suggestion) and
-- Right now's picks (source discover; decision 28, 20 Dec). Each walk counts once per app open, however often it was
-- opened before its start. A walk made from a start (Start with 2 stops) is origin made, never source suggestion (review
-- M-1). Shown: each surface's count, the picks it offered, recorded once a third of its first card has been on screen
-- for a second (review W-2, the lead's definition, 20 Dec), or at once by a tap on it. So it reads high where the layout
-- hides the picks (a small phone, or a Next up above them): people who only look add nothing to the denominator, people who
-- tap add the full count. suggestions_shown.via says which it was: leaving out the app opens (session_id) that have a
-- suggestions_shown with via tap, on both sides of the ratio, compares only app opens whose picks were seen (review V-1).
create or replace view analytics.recommendation_acceptance_weekly as
select date_trunc('week', e.occurred_on)::date as week,
  count(distinct (e.session_id, e.props ->> 'walk_id')) filter (where e.name = 'walk_opened' and e.props ->> 'source' in ('suggestion', 'discover') and exists (
    select 1 from analytics.events_eligible s where s.session_id = e.session_id and s.name = 'walk_started'
      and s.props ->> 'walk_id' = e.props ->> 'walk_id' and s.seq > e.seq)) as numerator,
  coalesce(sum((e.props ->> 'count')::int) filter (where e.name = 'suggestions_shown'), 0) as denominator
from analytics.events_eligible e where e.name in ('walk_opened', 'suggestions_shown') group by 1;
comment on view analytics.recommendation_acceptance_weekly is 'v1 2026-12-20 (decided): per Boston week, recommended walks (Near me, Pick a place, Find stops after it and Build from here suggestions, and Right now picks: decision 28, 20 Dec) opened and started in the same app open, each once per app open, over the picks offered on every surface shown (shown: a third of its first card on screen for a second, or a tap on it; review W-2). It reads high where the layout hides the picks: there only people who tap are counted. suggestions_shown.via says how each was counted, so leave the app opens with a via tap out on both sides of the ratio to compare layouts (review V-1). Forgeable (re-check L5, P4-10): anyone with the publishable key can add the events it reads, so read it as a lower bound on trouble, never as evidence.';

-- decision time: the first start of each app open, ms since the app opened (median and range, no target)
create or replace view analytics.decision_time_weekly as
with firsts as (select distinct on (session_id) session_id, occurred_on, (props ->> 'ms_since_open')::bigint as ms
  from analytics.events_eligible where name = 'walk_started' and props ? 'ms_since_open' order by session_id, seq)
select date_trunc('week', occurred_on)::date as week, count(*) as sessions,
  percentile_cont(0.5) within group (order by ms) as median_ms, min(ms) as min_ms, max(ms) as max_ms
from firsts group by 1;
comment on view analytics.decision_time_weekly is 'v1 2026-12-19 (decided): per Boston week, ms from app open to the first walk start (median and range, no target). Forgeable (re-check L5, P4-10): anyone with the publishable key can add the events it reads, so read it as a lower bound on trouble, never as evidence.';

-- Google spend per completed walk, per Boston week. Prices must match PRICE_USD in lib/api-budget.mjs.
create or replace view analytics.api_spend_weekly as
with spend as (select date_trunc('week', occurred_on)::date as week,
  sum(coalesce((props ->> 'maps')::numeric, 0) * 0.007 + coalesce((props ->> 'nearby')::numeric, 0) * 0.032 + coalesce((props ->> 'details')::numeric, 0) * 0.025
    + coalesce((props ->> 'photos')::numeric, 0) * 0.007 + coalesce((props ->> 'autocomplete')::numeric, 0) * 0.00283
    + coalesce((props ->> 'routes')::numeric, 0) * 0.005) as usd
  from analytics.events_eligible where name = 'api_usage' group by 1),
walks as (select date_trunc('week', completed_on)::date as week, count(*) as completed
  from analytics.walk_sessions where completed_on is not null group by 1)
select coalesce(s.week, w.week) as week, coalesce(s.usd, 0) as usd, coalesce(w.completed, 0) as completed_walks,
  round(coalesce(s.usd, 0) / nullif(w.completed, 0), 4) as usd_per_completed_walk
from spend s full join walks w using (week);
comment on view analytics.api_spend_weekly is 'v1 2026-12-19 (decided): per Boston week, Google spend at lib/api-budget.mjs prices per completed walk. Forgeable (re-check L5, P4-10): one publishable-key call adds about $7,883; check spend on Google''s billing page, never here.';

-- The 31 January 2027 gate (docs/memos/go-no-go-measurement.md; founder, D2 and D3; decision 17): by that day, enrolled
-- testers who finished a walk, and of them who then started a different walk (a walk_id other than every walk finished
-- on their first day) on a later Boston day with no team prompt. Cues they set up themselves and shared links are shown
-- as "of which", not removed; a tester whose different walks came from both counts under both, so the two can overlap
-- (decision 18). Events arrive up to 7 days late, so one dated 31 January can land on 7 February: the counts are final
-- from 8 February 2027 (re-check L1).
-- A tester is a code (one personal link), so a tester's devices count once. An existence
-- check with denominators, not a rate: window-open cases are included and shown. All traffic is the secondary line.
create or replace view analytics.gate_2027_01_31 as
with today as (select least((now() at time zone 'America/New_York')::date, date '2027-01-31') as d),
walks as (select u.population, u.unit, w.* from analytics.units u join analytics.walk_sessions w using (person_id)
  where w.started_on <= date '2027-01-31' and (u.counts_from is null or w.started_on >= u.counts_from)),
firsts as (select population, unit, min(completed_on) as first_on from walks where completed_on <= date '2027-01-31' group by 1, 2),
seconds as (
  select f.population, f.unit, bool_or(w.origin in ('today', 'from_here')) as own_cue, bool_or(w.cue = 'social') as social
  from firsts f join walks w using (population, unit)
  where w.started_on > f.first_on
    and not exists (select 1 from walks d where d.population = f.population and d.unit = f.unit and d.completed_on = f.first_on and d.walk_id = w.walk_id)
    and not exists (select 1 from analytics.unit_prompts p where (p.population, p.unit) = (f.population, f.unit)
                    and p.prompted_on between f.first_on and w.started_on)
  group by 1, 2),
off as (select u.population, u.unit, min(o.off_on) as off_on from analytics.units u join analytics.switched_off o using (person_id) group by 1, 2)
select p.population,
  case p.population when 'enrolled testers' then (select count(*) from analytics.pilot_testers)
       else (select count(distinct person_id) from analytics.events_eligible) end as people,   -- enrolled, or seen
  count(f.unit) as finished_a_walk,                                                             -- of people
  count(s.unit) as started_a_different_walk,                                                    -- of finished_a_walk
  count(s.unit) filter (where s.own_cue) as of_which_after_own_cue_can_overlap,                -- any such start
  count(s.unit) filter (where s.social) as of_which_from_link_or_feed_can_overlap,
  count(f.unit) filter (where today.d - f.first_on < 30) as finishers_inside_30_days,
  count(f.unit) filter (where s.unit is null and o.off_on is not null) as finishers_switched_off,
  -- pre-registered beside the gate (decision 17; re-check L3): codes entered from the personal link, and re-entered in Profile
  (select count(distinct e.tester) from analytics.events_eligible e where e.name = 'tester_code_entered' and e.props ->> 'via' = 'link'
     and e.occurred_on <= date '2027-01-31' and (p.population = 'all traffic' or e.tester in (select code from analytics.pilot_testers))) as codes_entered_from_link,
  (select count(distinct e.tester) from analytics.events_eligible e where e.name = 'tester_code_entered' and e.props ->> 'via' = 'profile'
     and e.occurred_on <= date '2027-01-31' and (p.population = 'all traffic' or e.tester in (select code from analytics.pilot_testers))) as codes_reentered_in_profile,
  case p.population when 'all traffic' then 'FORGEABLE (re-check L5, P4-10): anyone with the publishable key can add these events, so this '
    'row is a lower bound on trouble, never evidence; the enrolled-tester row is the gate. ' else '' end ||
  'existence, not a rate: counts with their denominators; window-open cases included; the two of_which counts can overlap '
    '(a tester counts under every cue they started from); a tester''s walks count from the enrolment day, the first day the '
    'code was carried, by any guest or account that carried it (decision 19); unprompted: no team prompt dated from the '
    'first walk''s day through the start''s day; final from 8 February 2027 (an event dated 31 January can arrive up to 7 February)' as reading
from (values ('enrolled testers'), ('all traffic')) p(population)
cross join today
left join firsts f on f.population = p.population
left join seconds s on s.population = f.population and s.unit = f.unit
left join off o on o.population = f.population and o.unit = f.unit
group by p.population, today.d;
comment on view analytics.gate_2027_01_31 is 'v1 2026-12-19 (decided): the memo''s gate (D2), enrolled testers by code (D3): finished a walk; then started a different walk on a later Boston day, unprompted (no team prompt dated from the first walk''s day through the start''s day), by 31 January 2027. A tester''s walks count from the enrolment day, the first day the code was carried, by any guest or account that carried it (decision 19). Existence, not a rate.';

-- Beside the gate (decision 19): per enrolled code, its enrolment day, how many people (accounts and guests) and browsers
-- it covers, and how often it was entered from the link or re-entered in Profile. A code covering more people than one
-- tester has devices is someone else's walk counting as the tester's. A browser without a session isn't a person here
-- (pass 4, P4-4, the lead's call): the personal link opens before the walk makes the guest, so the browser that opened it
-- would otherwise count as a second person for every tester; it shows under browsers. No names.
create or replace view analytics.gate_2027_01_31_codes as
select t.code, min(u.counts_from) as enrolled_on, count(distinct a.id) as people,
  (select count(distinct e.install_id) from analytics.events_eligible e where e.tester = t.code) as browsers,
  (select count(*) from analytics.events_eligible e where e.tester = t.code and e.name = 'tester_code_entered' and e.props ->> 'via' = 'link') as link_entries,
  (select count(*) from analytics.events_eligible e where e.tester = t.code and e.name = 'tester_code_entered' and e.props ->> 'via' = 'profile') as profile_entries
from analytics.pilot_testers t left join analytics.units u on u.population = 'enrolled testers' and u.unit = t.code
left join auth.users a on a.id = u.person_id
group by t.code;
comment on view analytics.gate_2027_01_31_codes is 'v1 2026-12-19 (decided): beside the gate, per enrolled code: enrolment day, people (accounts and guests, P4-4) and browsers covered, entries from the link and in Profile (decision 19; re-check L3). No names.';

-- Codes on events that aren't enrolled (P4-7): a mistyped code takes a tester out of the enrolled line without a sound,
-- so the team matches these against the tester sheet. The code and how many browsers carried it; no names.
create or replace view analytics.unknown_codes as
select e.tester as code, count(distinct e.install_id) as browsers
from analytics.events_eligible e
where e.tester is not null and not exists (select 1 from analytics.pilot_testers t where t.code = e.tester)
group by e.tester;
comment on view analytics.unknown_codes is 'v1 2026-12-19 (decided): codes carried by events but not in pilot_testers, with the browsers that carried each, to match typos against the tester sheet (P4-7). No names.';

-- numerator / denominator for each metric, with the units not yet observed (window open, or switched off) apart. The
-- north star has a line per population (review F30); the rest are all traffic (activation and social per browser).
create or replace view analytics.metric_summary as
select p.population, 'north_star_30d' || case v.variant when 'headline' then '' else '_' || v.variant end as metric,   -- a row each, even at 0
  count(n.unit) filter (where n.outcome = 'succeeded') as numerator,
  count(n.unit) filter (where n.outcome in ('succeeded', 'not_within_30_days')) as denominator,
  count(n.unit) filter (where n.outcome not in ('succeeded', 'not_within_30_days')) as not_yet_observed
from (values ('enrolled testers'), ('all traffic')) p(population)
cross join (values ('headline'), ('different_route'), ('self_only'), ('partial_2plus')) v(variant)
left join analytics.north_star_30d_variants n on n.population = p.population and n.variant = v.variant
group by p.population, v.variant
union all
select 'all traffic', 'second_start_30d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_30_days')),
  count(*) filter (where outcome not in ('succeeded', 'not_within_30_days'))
from analytics.second_start_30d
union all
select 'all traffic', 'activation_7d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_7_days')),
  count(*) filter (where outcome not in ('succeeded', 'not_within_7_days'))
from analytics.activation_7d
union all
select 'all traffic', 'first_walk_completion_12h', count(*) filter (where result = 'completed_within_12h'),
  count(*) filter (where result not in ('not_yet_observed', 'switched_off')), count(*) filter (where result in ('not_yet_observed', 'switched_off'))
from analytics.first_walk_completion
union all
select 'all traffic', 'memory_retrieval_30d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_30_days')),
  count(*) filter (where outcome not in ('succeeded', 'not_within_30_days'))
from analytics.memory_retrieval_30d
union all
select 'all traffic', 'social_conversion_14d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_14_days')),
  count(*) filter (where outcome not in ('succeeded', 'not_within_14_days'))
from analytics.social_conversion_14d;
comment on view analytics.metric_summary is 'v1 2026-12-19 (decided): numerator, denominator and not yet observed for each censored metric, by population. Every all-traffic row is forgeable (re-check L5, P4-10): anyone with the publishable key can add the events behind it, so read it as a lower bound on trouble, never as evidence; the enrolled-tester rows are what the gate reads.';

revoke all on all tables in schema analytics from public, anon, authenticated;

commit;
