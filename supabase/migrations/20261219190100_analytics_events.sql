-- First-party, insert-only usage events and versioned metric views (docs/designs/2026-12-19-p0-analytics-foundation.md).
-- Target: production Postgres 17.12; uses nothing newer than 17. Applies after the profile_items migration.
-- Tests: supabase/tests/analytics.test.mjs, attacks-analytics.test.mjs, metrics.test.mjs. Provisional version: renamed to production's when applied.
begin;

-- 1. What may be logged: event names and, per event, the prop keys allowed. Values are booleans, whole numbers or short
--    tokens with no spaces, so free text and coordinates (decimals) can't get in. Where a prop has a rule, its value must
--    also be one of the listed strings, or a whole number ("int"). Changing the list = replacing this.
create or replace function private.analytics_event_ok(p_name text, p_props jsonb)
returns boolean language sql immutable set search_path = '' as $$
  with spec as (select '{
      "app_opened": ["entry", "first_on_device", "condition"],
      "walks_browsed": ["surface", "result_count", "filters_on"],
      "walk_opened": ["walk_id", "source", "rank"],
      "suggestions_shown": ["surface", "count"],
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
      "memory_viewed": ["surface", "age_bucket"],
      "share_created": ["kind"],
      "share_link_opened": ["kind", "recipient_state"],
      "feed_opened": [],
      "prompt_shown": ["prompt", "where", "browser"],
      "prompt_acted": ["prompt", "where", "browser"],
      "feedback_given": ["item", "value"],
      "api_usage": ["nearby", "details", "photos", "routes", "autocomplete"],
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
      "history_deleted": ["scope", "walks", "photos"],
      "history_delete_failed": ["scope", "kind"],
      "history_reset_applied": ["removed_local", "kept_in_progress"],
      "analytics_off": []
    }'::jsonb as allowed,
    -- the walking bar's props (docs/designs/2026-12-19-walking-bar.md §14); minutes use memory_viewed's age_bucket shape
    '{
      "walk_left": {"via": ["all_walks", "back", "tab", "link", "other"]},
      "walk_resumed": {"where": ["bar", "list_card", "link", "reload", "finish", "walk_page"],
                       "minutes_away": ["0_1", "2_7", "8_30", "31_plus"]},
      "walk_end_opened": {"where": ["walk", "bar"]},
      "walk_ended": {"where": ["walk", "bar"], "reason": ["user", "timeout", "replaced"]},
      "walk_replace_asked": {"via": ["start", "link", "walk_this", "lobby", "profile"], "stops_reached": "int"},
      "walk_replace_confirmed": {"via": ["start", "link", "walk_this", "lobby", "profile"], "stops_reached": "int"},
      "walk_replace_cancelled": {"via": ["start", "link", "walk_this", "lobby", "profile"], "stops_reached": "int"},
      "walk_restored": {"minutes_since_save": ["0_1", "2_7", "8_30", "31_plus"], "landing": ["walk", "link"]}
    }'::jsonb as rules)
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
          or (spec.rules -> p_name) ? e.key and not case jsonb_typeof(spec.rules -> p_name -> e.key)
               when 'array' then jsonb_typeof(e.value) = 'string' and (spec.rules -> p_name -> e.key) ? (e.value #>> '{}')
               else jsonb_typeof(e.value) = 'number' end)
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
  tester text check (tester ~ '^[a-z0-9]{6,12}$'),  -- a pilot tester's code from their personal ?tester= link (D3); never a name
  constraint analytics_events_allowed check (private.analytics_event_ok(name, props)),
  constraint analytics_events_day check (occurred_on between received_on - 400 and received_on + 1),
  -- the id's timestamp (its first 48 bits, in ms) must be a midnight, so no time of day can arrive inside it
  constraint analytics_events_id_day_only check (('x' || left(replace(event_id::text, '-', ''), 12))::bit(48)::bigint % 86400000 = 0)
);
create index if not exists analytics_events_install_day on public.analytics_events (install_id, received_on);
create index if not exists analytics_events_user_day on public.analytics_events (user_id, received_on); -- erasure and the session cap
create index if not exists analytics_events_name_day on public.analytics_events (name, occurred_on);
create index if not exists analytics_events_visitor_day on public.analytics_events (received_on) where user_id is null; -- the visitor cap

-- Clients never touch the table. One function writes it: user_id comes from the session, never from the request; a
-- retried event is ignored by event_id; an invalid event is skipped and counted, so it can't block the device's queue.
-- (A plain PostgREST upsert can't do this: "on conflict (event_id)" makes Postgres apply SELECT policies to the new
-- row, and an insert-only table has none.)
revoke all on public.analytics_events from anon, authenticated;
alter table public.analytics_events enable row level security;   -- and no policies: direct access is refused

-- Caps, counted once per call (review F2, F3): per day, 1,000 events per install, 2,000 per session and 100,000 for all
-- browse-only visitors together. At a cap the call stops, and the rest of the batch comes back as 'capped' (always its
-- tail), so the device keeps those events for a later day instead of taking them as delivered.
create or replace function public.log_events(events jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  today date := (now() at time zone 'America/New_York')::date;
  reset_on date;          -- the day of the caller's last "Delete my walk history"
  x jsonb;
  e public.analytics_events;
  inserted integer := 0; ignored integer := 0; invalid integer := 0; capped integer := 0; n integer;
  used integer;           -- today's events so far: the session's, or all visitors' together
  inst uuid; inst_used integer;
begin
  if jsonb_typeof(events) is distinct from 'array' or jsonb_array_length(events) not between 1 and 100 then
    raise exception 'Send between 1 and 100 events.' using errcode = '22023';
  end if;
  if me is null then
    select count(*) into used from public.analytics_events a where a.user_id is null and a.received_on = today;
  else
    select count(*) into used from public.analytics_events a where a.user_id = me and a.received_on = today;
    select (p.updated_at at time zone 'America/New_York')::date into reset_on
      from public.profile_items p where p.user_id = me and p.key = 'reset:all';
  end if;
  for x in select v from jsonb_array_elements(events) v loop
    begin
      e := jsonb_populate_record(null::public.analytics_events, x); -- converted inside the block: a bad field fails this event only
      -- a walk always starts a guest session (app/page.jsx), so a walk logged without one is invented (review F4)
      if me is null and e.name in ('walk_started', 'walk_ended') then
        raise exception 'A walk needs a session.' using errcode = '22023';
      end if;
      -- queued before "Delete my walk history", on this or another device: erased means erased (review F7)
      if e.occurred_on <= reset_on then ignored := ignored + 1; continue; end if;
      if e.install_id is distinct from inst then
        inst := e.install_id;
        select count(*) into inst_used from public.analytics_events a where a.install_id = inst and a.received_on = today;
      end if;
      if inst_used >= 1000 or used >= (case when me is null then 100000 else 2000 end) then
        capped := jsonb_array_length(events) - inserted - ignored - invalid;
        exit;
      end if;
      insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, received_on, app_version, internal, tester)
        values (e.event_id, e.install_id, me, e.session_id, e.seq, e.name, coalesce(e.props, '{}'::jsonb), e.occurred_on, today,
                e.app_version, coalesce(e.internal, false), e.tester)
        on conflict (event_id) do nothing;
      get diagnostics n = row_count;
      if n = 1 then inserted := inserted + 1; used := used + 1; inst_used := inst_used + 1; else ignored := ignored + 1; end if;
    exception when data_exception or integrity_constraint_violation then
      invalid := invalid + 1;
    end;
  end loop;
  return jsonb_build_object('inserted', inserted, 'ignored', ignored, 'invalid', invalid, 'capped', capped);
end $$;
revoke all on function public.log_events(jsonb) from public;
grant execute on function public.log_events(jsonb) to anon, authenticated;

-- 3. Which installs a person has signed in on: links browse-only history to the person without any fingerprint.
create table if not exists public.analytics_installs (
  install_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  linked_on date not null default ((now() at time zone 'America/New_York')::date),
  primary key (install_id, user_id)
);
revoke all on public.analytics_installs from anon, authenticated;
grant select, insert on public.analytics_installs to authenticated;
alter table public.analytics_installs enable row level security;
drop policy if exists "link own install" on public.analytics_installs;
drop policy if exists "see own installs" on public.analytics_installs;
create policy "link own install" on public.analytics_installs for insert to authenticated
  with check (user_id = (select auth.uid()));
-- reading your own links lets the client upsert with ignoreDuplicates (Postgres applies SELECT policies on conflict)
create policy "see own installs" on public.analytics_installs for select to authenticated
  using (user_id = (select auth.uid()));

-- 4. Erasure, with "Delete my walk history" (decision 12) or on its own: your events, plus the events this
--    browser logged before you signed in. Another person's signed-in events on a shared browser stay theirs.
create or replace function public.forget_my_analytics(p_install uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n integer;
begin
  if me is null and p_install is null then raise exception 'Nothing to forget.' using errcode = '22023'; end if;
  delete from public.analytics_events e
   where (me is not null and e.user_id = me)
      or (e.user_id is null and (e.install_id = p_install
          or (me is not null and e.install_id in (select i.install_id from public.analytics_installs i where i.user_id = me))));
  get diagnostics n = row_count;
  delete from public.analytics_installs i where i.user_id = me;
  return n;
end $$;
revoke all on function public.forget_my_analytics(uuid) from public;
grant execute on function public.forget_my_analytics(uuid) to anon, authenticated;

-- 5. Retention: raw events 13 months, then gone. Run monthly (pg_cron isn't installed; enabling it needs approval).
create or replace function private.analytics_prune()
returns integer language sql security definer set search_path = '' as $$
  with gone as (delete from public.analytics_events e
    where e.occurred_on < ((now() at time zone 'America/New_York')::date - interval '13 months')::date returning 1)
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
-- enrolled pilot testers by code only (D3); which code is whose stays in the team's tester sheet, never here
create table if not exists analytics.pilot_testers (code text primary key check (code ~ '^[a-z0-9]{6,12}$'), joined_on date not null);
-- the team knows a tester only by code, so a team prompt to a tester is logged by code (review F13)
create table if not exists analytics.tester_prompts (code text not null references analytics.pilot_testers (code) on delete cascade,
  prompted_on date not null, primary key (code, prompted_on));

-- One person per event: a permanent account if the event has one; for an event logged without a session, the single
-- account this install signed in to; else the guest's anonymous id; else the install. A guest session's events stay
-- the guest's until a claim moves them, so one browser shared by two people never merges them (review F6).
create or replace view analytics.events_resolved as
with links as (
  select i.install_id, (array_agg(i.user_id))[1] as user_id, count(*) as accounts
  from public.analytics_installs i join auth.users u on u.id = i.user_id and not u.is_anonymous
  group by i.install_id)
select e.*,
  coalesce(case when u.is_anonymous is false then e.user_id end,
           case when e.user_id is null and l.accounts = 1 then l.user_id end,
           e.user_id, e.install_id) as person_id
from public.analytics_events e
left join auth.users u on u.id = e.user_id
left join links l on l.install_id = e.install_id;

create or replace view analytics.events_eligible as
select r.* from analytics.events_resolved r
where not r.internal
  and not exists (select 1 from analytics.team_installs t where t.install_id = r.install_id)
  and not exists (select 1 from analytics.team_users t where t.user_id in (r.person_id, r.user_id));

-- One row per walk session: which walk, when it started, how it ended, where the start came from.
create or replace view analytics.walk_sessions as
with starts as (
  select distinct on (props ->> 'walk_session') props ->> 'walk_session' as walk_session, person_id, props ->> 'walk_id' as walk_id,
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
  case when exists (select 1 from analytics.team_prompts t where t.person_id = s.person_id
                    and t.prompted_on between s.started_on - 7 and s.started_on)
         or exists (select 1 from analytics.tester_prompts t where t.code = s.tester
                    and t.prompted_on between s.started_on - 7 and s.started_on) then 'team'
       when s.origin in ('link', 'feed') then 'social'
       when s.prompt is not null then 'app'
       else 'self' end as cue
from starts s left join ends e using (walk_session);

-- D4: someone who switches analytics off sends one last analytics_off (the day only) and nothing after.
create or replace view analytics.switched_off as
select person_id, min(occurred_on) as off_on from analytics.events_eligible where name = 'analytics_off' group by 1;

-- One censoring rule for every windowed metric. A window closes `days` + 2 days after it opens (2 days' grace for events
-- queued offline); until then a person is "not yet observed", never churn. A success seen stays a success. Someone who
-- switched analytics off inside the window is 'switched_off': not observed, never "not returning" (D4).
create or replace function analytics.window_outcome(opened date, success date, days integer, off_on date)
returns text language sql stable set search_path = '' as $$
  select case
    when success is not null and success <= opened + days then
      case when (now() at time zone 'America/New_York')::date - opened >= days + 2 then 'succeeded' else 'succeeded_window_open' end
    when off_on is not null and off_on <= opened + days then 'switched_off'
    when (now() at time zone 'America/New_York')::date - opened >= days + 2 then 'not_within_' || days || '_days'
    else 'not_yet_observed' end
$$;
revoke all on function analytics.window_outcome(date, date, integer, date) from public, anon, authenticated;

-- The north star and the three numbers reported beside it, never instead of it (decision 12; founder, 19 Dec). A
-- person's first meaningful walk, then a second on a later Boston day within 30 days, any cue but the team's.
--   headline: completed walks; the same route counts.   different_route: the second is another walk_id.
--   self_only: the second had no prompt of any kind (cue 'self').   partial_2plus: a walk ended early after 2+ stops
--   also counts, as the first or the second.
create or replace view analytics.north_star_30d_variants as
with today as (select (now() at time zone 'America/New_York')::date as d),
walks as (
  select v.variant, w.person_id, w.walk_session, w.walk_id, w.cue,
    coalesce(w.completed_on, case when v.variant = 'partial_2plus' and w.stops_reached >= 2 then w.ended_on end) as walked_on
  from analytics.walk_sessions w
  cross join (values ('headline'), ('different_route'), ('self_only'), ('partial_2plus')) v(variant)),
firsts as (
  select distinct on (variant, person_id) variant, person_id, walk_session, walk_id, walked_on as first_on
  from walks where walked_on is not null order by variant, person_id, walked_on, walk_session),
seconds as (
  select f.variant, f.person_id, min(w.walked_on) as second_on
  from firsts f join walks w on w.variant = f.variant and w.person_id = f.person_id and w.walk_session <> f.walk_session
   and w.walked_on > f.first_on and w.walked_on <= f.first_on + 30 and w.cue <> 'team'
   and (f.variant <> 'different_route' or w.walk_id is distinct from f.walk_id)
   and (f.variant <> 'self_only' or w.cue = 'self')
  group by 1, 2)
select f.variant, f.person_id, f.first_on, today.d - f.first_on as days_observed, s.second_on,
  analytics.window_outcome(f.first_on, s.second_on, 30, o.off_on) as outcome
from firsts f cross join today left join seconds s using (variant, person_id) left join analytics.switched_off o using (person_id);

create or replace view analytics.north_star_30d as
select person_id, first_on, days_observed, second_on, outcome from analytics.north_star_30d_variants where variant = 'headline';
comment on view analytics.north_star_30d is 'v1 2026-12-19 (decided): first completed walk; a different walk session completed on a later Boston day within 30 days, the same route included; any cue but the team''s; partial walks excluded. Decision 12.';
create or replace view analytics.north_star_30d_different_route as
select person_id, first_on, days_observed, second_on, outcome from analytics.north_star_30d_variants where variant = 'different_route';
comment on view analytics.north_star_30d_different_route is 'v1 2026-12-19 (decided): the north star, with a second walk whose walk_id differs from the first''s. Reported beside the headline, never instead.';
create or replace view analytics.north_star_30d_self_only as
select person_id, first_on, days_observed, second_on, outcome from analytics.north_star_30d_variants where variant = 'self_only';
comment on view analytics.north_star_30d_self_only is 'v1 2026-12-19 (decided): the north star, with a second walk that had no prompt of any kind (cue self). Reported beside the headline, never instead.';
create or replace view analytics.north_star_30d_partial_2plus as
select person_id, first_on, days_observed, second_on, outcome from analytics.north_star_30d_variants where variant = 'partial_2plus';
comment on view analytics.north_star_30d_partial_2plus is 'v1 2026-12-19 (decided): the north star, where a walk ended early after 2+ stops also counts as the first or the second. Reported beside the headline, never instead.';

create or replace view analytics.second_start_30d as
with firsts as (
  select distinct on (person_id) person_id, walk_session, completed_on as first_on
  from analytics.walk_sessions where completed_on is not null order by person_id, completed_on, walk_session),
seconds as (
  select f.person_id, min(w.started_on) as second_on
  from firsts f join analytics.walk_sessions w on w.person_id = f.person_id and w.walk_session <> f.walk_session
   and w.started_on > f.first_on and w.started_on <= f.first_on + 30 and w.cue <> 'team'
  group by f.person_id)
select f.person_id, f.first_on, (now() at time zone 'America/New_York')::date - f.first_on as days_observed, s.second_on,
  analytics.window_outcome(f.first_on, s.second_on, 30, o.off_on) as outcome
from firsts f left join seconds s using (person_id) left join analytics.switched_off o using (person_id);
comment on view analytics.second_start_30d is 'v1 2026-12-19 (decided): first completed walk; a start of any other walk session on a later Boston day within 30 days, any cue but the team''s.';

create or replace view analytics.activation_7d as
with opened as (select person_id, min(occurred_on) as first_open from analytics.events_eligible where name = 'app_opened' group by 1),
started as (select person_id, min(started_on) as first_start from analytics.walk_sessions group by 1)
select o.person_id, o.first_open, (now() at time zone 'America/New_York')::date - o.first_open as days_observed, s.first_start,
  analytics.window_outcome(o.first_open, s.first_start, 7, f.off_on) as outcome
from opened o left join started s using (person_id) left join analytics.switched_off f using (person_id);
comment on view analytics.activation_7d is 'v1 2026-12-19 (decided): first app open; a first walk started within 7 days.';

-- first walk completed within 12 hours of its start, from the duration measured on the device (no clock times needed)
create or replace view analytics.first_walk_completion as
with today as (select (now() at time zone 'America/New_York')::date as d)
select distinct on (w.person_id) w.person_id, w.walk_session, w.started_on, w.outcome,
  case when w.completed_after_ms is not null and w.completed_after_ms <= 43200000 then 'completed_within_12h'
       when o.off_on is not null and o.off_on <= w.started_on + 1 then 'switched_off'
       when today.d - w.started_on >= 3 then case when w.outcome = 'partial' then 'partial' else 'not_within_12h' end
       else 'not_yet_observed' end as result
from analytics.walk_sessions w cross join today left join analytics.switched_off o using (person_id)
order by w.person_id, w.started_on, w.walk_session;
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

-- social conversion: entry = first shared link opened; success = any walk started within 14 days
create or replace view analytics.social_conversion_14d as
with today as (select (now() at time zone 'America/New_York')::date as d),
firsts as (select person_id, min(occurred_on) as first_on from analytics.events_eligible where name = 'share_link_opened' group by 1),
starts as (select f.person_id, min(w.started_on) as started_on from firsts f
  join analytics.walk_sessions w on w.person_id = f.person_id and w.started_on between f.first_on and f.first_on + 14 group by 1)
select f.person_id, f.first_on, today.d - f.first_on as days_observed, s.started_on,
  analytics.window_outcome(f.first_on, s.started_on, 14, o.off_on) as outcome
from firsts f cross join today left join starts s using (person_id) left join analytics.switched_off o using (person_id);
comment on view analytics.social_conversion_14d is 'v1 2026-12-19 (decided): first shared link opened; any walk started within 14 days.';

-- recommendation acceptance, per Boston week: suggestion-sourced opens started in the same app open / suggestions shown
create or replace view analytics.recommendation_acceptance_weekly as
select date_trunc('week', e.occurred_on)::date as week,
  count(*) filter (where e.name = 'walk_opened' and e.props ->> 'source' = 'suggestion' and exists (
    select 1 from analytics.events_eligible s where s.session_id = e.session_id and s.name = 'walk_started'
      and s.props ->> 'walk_id' = e.props ->> 'walk_id' and s.seq > e.seq)) as numerator,
  coalesce(sum((e.props ->> 'count')::int) filter (where e.name = 'suggestions_shown'), 0) as denominator
from analytics.events_eligible e where e.name in ('walk_opened', 'suggestions_shown') group by 1;
comment on view analytics.recommendation_acceptance_weekly is 'v1 2026-12-19 (decided): per Boston week, suggestion-sourced opens started in the same app open, over suggestions shown.';

-- decision time: the first start of each app open, ms since the app opened (median and range, no target)
create or replace view analytics.decision_time_weekly as
with firsts as (select distinct on (session_id) session_id, occurred_on, (props ->> 'ms_since_open')::bigint as ms
  from analytics.events_eligible where name = 'walk_started' and props ? 'ms_since_open' order by session_id, seq)
select date_trunc('week', occurred_on)::date as week, count(*) as sessions,
  percentile_cont(0.5) within group (order by ms) as median_ms, min(ms) as min_ms, max(ms) as max_ms
from firsts group by 1;
comment on view analytics.decision_time_weekly is 'v1 2026-12-19 (decided): per Boston week, ms from app open to the first walk start (median and range, no target).';

-- Google spend per completed walk, per Boston week. Prices must match PRICE_USD in lib/api-budget.mjs.
create or replace view analytics.api_spend_weekly as
with spend as (select date_trunc('week', occurred_on)::date as week,
  sum(coalesce((props ->> 'nearby')::numeric, 0) * 0.032 + coalesce((props ->> 'details')::numeric, 0) * 0.017
    + coalesce((props ->> 'photos')::numeric, 0) * 0.007 + coalesce((props ->> 'autocomplete')::numeric, 0) * 0.00283
    + coalesce((props ->> 'routes')::numeric, 0) * 0.005) as usd
  from analytics.events_eligible where name = 'api_usage' group by 1),
walks as (select date_trunc('week', completed_on)::date as week, count(*) as completed
  from analytics.walk_sessions where completed_on is not null group by 1)
select coalesce(s.week, w.week) as week, coalesce(s.usd, 0) as usd, coalesce(w.completed, 0) as completed_walks,
  round(coalesce(s.usd, 0) / nullif(w.completed, 0), 4) as usd_per_completed_walk
from spend s full join walks w using (week);
comment on view analytics.api_spend_weekly is 'v1 2026-12-19 (decided): per Boston week, Google spend at lib/api-budget.mjs prices per completed walk.';

-- The 31 January 2027 gate (docs/memos/go-no-go-measurement.md; founder, D2 and D3): by that day, enrolled testers who
-- finished a walk, and of them who then started a different walk (another walk_id) on a later Boston day with no team
-- prompt. Cues they set up themselves and shared links are shown as "of which", not removed. A tester is a code (one
-- personal link), so a tester's devices count once. An existence check with denominators, not a rate: window-open
-- cases are included and shown. All traffic is the secondary line.
create or replace view analytics.gate_2027_01_31 as
with today as (select least((now() at time zone 'America/New_York')::date, date '2027-01-31') as d),
units as (
  select distinct 'enrolled testers' as population, t.code as unit, r.person_id
  from analytics.pilot_testers t join analytics.events_eligible r on r.tester = t.code
  union all
  select distinct 'all traffic', r.person_id::text, r.person_id from analytics.events_eligible r),
walks as (select u.population, u.unit, w.* from units u join analytics.walk_sessions w using (person_id) where w.started_on <= date '2027-01-31'),
firsts as (
  select distinct on (population, unit) population, unit, walk_session, walk_id, completed_on as first_on
  from walks where completed_on <= date '2027-01-31' order by population, unit, completed_on, walk_session),
seconds as (
  select distinct on (f.population, f.unit) f.population, f.unit, w.cue, w.origin
  from firsts f join walks w on w.population = f.population and w.unit = f.unit and w.walk_id is distinct from f.walk_id
   and w.started_on > f.first_on and w.cue <> 'team'
  order by f.population, f.unit, w.started_on, w.walk_session),
off as (select u.population, u.unit, min(o.off_on) as off_on from units u join analytics.switched_off o using (person_id) group by 1, 2)
select p.population,
  case p.population when 'enrolled testers' then (select count(*) from analytics.pilot_testers)
       else (select count(distinct person_id) from analytics.events_eligible) end as people,   -- enrolled, or seen
  count(f.unit) as finished_a_walk,                                                             -- of people
  count(s.unit) as started_a_different_walk,                                                    -- of finished_a_walk
  count(s.unit) filter (where s.origin in ('today', 'from_here')) as of_which_after_own_cue,
  count(s.unit) filter (where s.cue = 'social') as of_which_from_link_or_feed,
  count(f.unit) filter (where today.d - f.first_on < 30) as finishers_inside_30_days,
  count(f.unit) filter (where s.unit is null and o.off_on is not null) as finishers_switched_off,
  'existence, not a rate: counts with their denominators; window-open cases included' as reading
from (values ('enrolled testers'), ('all traffic')) p(population)
cross join today
left join firsts f on f.population = p.population
left join seconds s on s.population = f.population and s.unit = f.unit
left join off o on o.population = f.population and o.unit = f.unit
group by p.population, today.d;
comment on view analytics.gate_2027_01_31 is 'v1 2026-12-19 (decided): the memo''s gate (D2), enrolled testers by code (D3): finished a walk; then started a different walk on a later Boston day with no team prompt, by 31 January 2027. Existence, not a rate.';

-- numerator / denominator for each metric, with the people not yet observed (window open, or switched off) apart
create or replace view analytics.metric_summary as
select 'north_star_30d' || case v.variant when 'headline' then '' else '_' || v.variant end as metric,   -- a row each, even at 0
  count(*) filter (where n.outcome = 'succeeded') as numerator,
  count(*) filter (where n.outcome in ('succeeded', 'not_within_30_days')) as denominator,
  count(*) filter (where n.outcome not in ('succeeded', 'not_within_30_days')) as not_yet_observed
from (values ('headline'), ('different_route'), ('self_only'), ('partial_2plus')) v(variant)
left join analytics.north_star_30d_variants n using (variant) group by v.variant
union all
select 'second_start_30d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_30_days')),
  count(*) filter (where outcome not in ('succeeded', 'not_within_30_days'))
from analytics.second_start_30d
union all
select 'activation_7d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_7_days')),
  count(*) filter (where outcome not in ('succeeded', 'not_within_7_days'))
from analytics.activation_7d
union all
select 'first_walk_completion_12h', count(*) filter (where result = 'completed_within_12h'),
  count(*) filter (where result not in ('not_yet_observed', 'switched_off')), count(*) filter (where result in ('not_yet_observed', 'switched_off'))
from analytics.first_walk_completion
union all
select 'memory_retrieval_30d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_30_days')),
  count(*) filter (where outcome not in ('succeeded', 'not_within_30_days'))
from analytics.memory_retrieval_30d
union all
select 'social_conversion_14d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_14_days')),
  count(*) filter (where outcome not in ('succeeded', 'not_within_14_days'))
from analytics.social_conversion_14d;

revoke all on all tables in schema analytics from public, anon, authenticated;

commit;
