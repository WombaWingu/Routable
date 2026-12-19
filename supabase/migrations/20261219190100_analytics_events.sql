-- First-party, insert-only usage events and versioned metric views (docs/designs/2026-12-19-p0-analytics-foundation.md).
-- Target: production Postgres 17.12; uses nothing newer than 17. Applies after the profile_items migration.
-- Tests: supabase/tests/analytics.test.mjs. Provisional version: renamed to production's when applied.
begin;

-- 1. What may be logged: event names and, per event, the prop keys allowed. Values are booleans, whole numbers or short
--    tokens with no spaces, so free text and coordinates (decimals) can't get in. Changing the list = replacing this.
create or replace function private.analytics_event_ok(p_name text, p_props jsonb)
returns boolean language sql immutable set search_path = '' as $$
  with spec as (select '{
      "app_opened": ["entry", "first_on_device"],
      "walks_browsed": ["surface", "result_count", "filters_on"],
      "walk_opened": ["walk_id", "source", "rank"],
      "suggestions_shown": ["surface", "count"],
      "walk_created": ["anchors", "stops"],
      "walk_started": ["walk_session", "walk_id", "source_kind", "origin", "prompt", "ms_since_open"],
      "walk_resume_offered": ["walk_session", "where"],
      "walk_resumed": ["walk_session", "where", "minutes_since_end"],
      "walk_end_opened": ["walk_session", "stops_reached", "has_memories"],
      "walk_ended": ["walk_session", "status", "stops_reached", "stops_total", "ms_since_start", "minutes", "kept", "reason"],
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
      "history_reset_applied": ["removed_local", "kept_in_progress"]
    }'::jsonb as allowed)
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
                   and regexp_replace(e.value #>> '{}', '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '', 'gi') !~ '[0-9]{10}')))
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
      insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, received_on, app_version, internal)
        values (e.event_id, e.install_id, me, e.session_id, e.seq, e.name, coalesce(e.props, '{}'::jsonb), e.occurred_on, today,
                e.app_version, coalesce(e.internal, false))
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

-- 4. Erasure, with "Delete my walk history" (if the founder says so) or on its own: your events, plus the events this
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

-- One row per walk session: when it started, how it ended, where the start came from.
create or replace view analytics.walk_sessions as
with starts as (
  select distinct on (props ->> 'walk_session') props ->> 'walk_session' as walk_session, person_id,
    occurred_on as started_on, props ->> 'origin' as origin, props ->> 'prompt' as prompt
  from analytics.events_eligible where name = 'walk_started' and props ? 'walk_session'
  order by props ->> 'walk_session', occurred_on, seq),
ends as (
  select props ->> 'walk_session' as walk_session,
    min(occurred_on) filter (where props ->> 'status' = 'completed') as completed_on,
    min((props ->> 'ms_since_start')::bigint) filter (where props ->> 'status' = 'completed') as completed_after_ms,
    max(occurred_on) as last_end_on,
    max((props ->> 'stops_reached')::int) as stops_reached
  from analytics.events_eligible where name = 'walk_ended' and props ? 'walk_session' group by 1)
select s.*, e.completed_on, e.completed_after_ms, e.stops_reached,
  case when e.completed_on is not null then 'completed' when e.walk_session is not null then 'partial' else 'open' end as outcome,
  case when exists (select 1 from analytics.team_prompts t where t.person_id = s.person_id
                    and t.prompted_on between s.started_on - 7 and s.started_on) then 'team'
       when s.origin in ('link', 'feed') then 'social'
       when s.prompt is not null then 'app'
       else 'self' end as cue
from starts s left join ends e using (walk_session);

-- Censoring: a window closes window + 2 days after it opens (2 days' grace for events queued offline). Until then a
-- person is "not yet observed": in neither the numerator nor the denominator, never counted as churn.
create or replace view analytics.north_star_30d as
with today as (select (now() at time zone 'America/New_York')::date as d),
firsts as (
  select distinct on (person_id) person_id, walk_session, completed_on as first_on
  from analytics.walk_sessions where completed_on is not null order by person_id, completed_on, walk_session),
seconds as (
  select f.person_id, min(w.completed_on) as second_on
  from firsts f join analytics.walk_sessions w on w.person_id = f.person_id and w.walk_session <> f.walk_session
   and w.completed_on > f.first_on and w.completed_on <= f.first_on + 30 and w.cue <> 'team'
  group by f.person_id)
select f.person_id, f.first_on, today.d - f.first_on as days_observed, s.second_on,
  case when today.d - f.first_on >= 32 then case when s.second_on is not null then 'succeeded' else 'not_within_30_days' end
       when s.second_on is not null then 'succeeded_window_open' else 'not_yet_observed' end as outcome
from firsts f cross join today left join seconds s using (person_id);
comment on view analytics.north_star_30d is 'v1 2026-12-19 (draft): first completed walk; a different walk session completed on a later Boston day within 30 days; any cue but team; partial walks excluded. Definitions are the founder''s to confirm.';

create or replace view analytics.second_start_30d as
with today as (select (now() at time zone 'America/New_York')::date as d),
firsts as (
  select distinct on (person_id) person_id, walk_session, completed_on as first_on
  from analytics.walk_sessions where completed_on is not null order by person_id, completed_on, walk_session),
seconds as (
  select f.person_id, min(w.started_on) as second_on
  from firsts f join analytics.walk_sessions w on w.person_id = f.person_id and w.walk_session <> f.walk_session
   and w.started_on > f.first_on and w.started_on <= f.first_on + 30 and w.cue <> 'team'
  group by f.person_id)
select f.person_id, f.first_on, today.d - f.first_on as days_observed, s.second_on,
  case when today.d - f.first_on >= 32 then case when s.second_on is not null then 'succeeded' else 'not_within_30_days' end
       when s.second_on is not null then 'succeeded_window_open' else 'not_yet_observed' end as outcome
from firsts f cross join today left join seconds s using (person_id);

create or replace view analytics.activation_7d as
with today as (select (now() at time zone 'America/New_York')::date as d),
opened as (select person_id, min(occurred_on) as first_open from analytics.events_eligible where name = 'app_opened' group by 1),
started as (select person_id, min(started_on) as first_start from analytics.walk_sessions group by 1)
select o.person_id, o.first_open, today.d - o.first_open as days_observed, s.first_start,
  case when s.first_start is not null and s.first_start <= o.first_open + 7
         then case when today.d - o.first_open >= 9 then 'succeeded' else 'succeeded_window_open' end
       when today.d - o.first_open >= 9 then 'not_within_7_days' else 'not_yet_observed' end as outcome
from opened o cross join today left join started s using (person_id);

-- first walk completed within 12 hours of its start, from the duration measured on the device (no clock times needed)
create or replace view analytics.first_walk_completion as
with today as (select (now() at time zone 'America/New_York')::date as d)
select distinct on (w.person_id) w.person_id, w.walk_session, w.started_on, w.outcome,
  case when w.completed_after_ms is not null and w.completed_after_ms <= 43200000 then 'completed_within_12h'
       when today.d - w.started_on >= 3 then case when w.outcome = 'partial' then 'partial' else 'not_within_12h' end
       else 'not_yet_observed' end as result
from analytics.walk_sessions w cross join today
order by w.person_id, w.started_on, w.walk_session;

-- memory retrieval: entry = first memory made; success = a memory 8+ days old viewed within 30 days of that
create or replace view analytics.memory_retrieval_30d as
with today as (select (now() at time zone 'America/New_York')::date as d),
firsts as (select person_id, min(occurred_on) as first_on from analytics.events_eligible where name = 'memory_created' group by 1),
views as (select f.person_id, min(e.occurred_on) as viewed_on from firsts f
  join analytics.events_eligible e on e.person_id = f.person_id and e.name = 'memory_viewed'
   and e.props ->> 'age_bucket' in ('8_30', '31_plus') and e.occurred_on <= f.first_on + 30 group by 1)
select f.person_id, f.first_on, today.d - f.first_on as days_observed, v.viewed_on,
  case when today.d - f.first_on >= 32 then case when v.viewed_on is not null then 'succeeded' else 'not_within_30_days' end
       when v.viewed_on is not null then 'succeeded_window_open' else 'not_yet_observed' end as outcome
from firsts f cross join today left join views v using (person_id);

-- social conversion: entry = first shared link opened; success = any walk started within 14 days
create or replace view analytics.social_conversion_14d as
with today as (select (now() at time zone 'America/New_York')::date as d),
firsts as (select person_id, min(occurred_on) as first_on from analytics.events_eligible where name = 'share_link_opened' group by 1),
starts as (select f.person_id, min(w.started_on) as started_on from firsts f
  join analytics.walk_sessions w on w.person_id = f.person_id and w.started_on between f.first_on and f.first_on + 14 group by 1)
select f.person_id, f.first_on, today.d - f.first_on as days_observed, s.started_on,
  case when today.d - f.first_on >= 16 then case when s.started_on is not null then 'succeeded' else 'not_within_14_days' end
       when s.started_on is not null then 'succeeded_window_open' else 'not_yet_observed' end as outcome
from firsts f cross join today left join starts s using (person_id);

-- recommendation acceptance, per Boston week: suggestion-sourced opens started in the same app open / suggestions shown
create or replace view analytics.recommendation_acceptance_weekly as
select date_trunc('week', e.occurred_on)::date as week,
  count(*) filter (where e.name = 'walk_opened' and e.props ->> 'source' = 'suggestion' and exists (
    select 1 from analytics.events_eligible s where s.session_id = e.session_id and s.name = 'walk_started'
      and s.props ->> 'walk_id' = e.props ->> 'walk_id' and s.seq > e.seq)) as numerator,
  coalesce(sum((e.props ->> 'count')::int) filter (where e.name = 'suggestions_shown'), 0) as denominator
from analytics.events_eligible e where e.name in ('walk_opened', 'suggestions_shown') group by 1;

-- decision time: the first start of each app open, ms since the app opened (median and range, no target)
create or replace view analytics.decision_time_weekly as
with firsts as (select distinct on (session_id) session_id, occurred_on, (props ->> 'ms_since_open')::bigint as ms
  from analytics.events_eligible where name = 'walk_started' and props ? 'ms_since_open' order by session_id, seq)
select date_trunc('week', occurred_on)::date as week, count(*) as sessions,
  percentile_cont(0.5) within group (order by ms) as median_ms, min(ms) as min_ms, max(ms) as max_ms
from firsts group by 1;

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

-- numerator / denominator for each metric, with the people still inside their window shown separately
create or replace view analytics.metric_summary as
select 'north_star_30d' as metric, count(*) filter (where outcome = 'succeeded') as numerator,
  count(*) filter (where outcome in ('succeeded', 'not_within_30_days')) as denominator,
  count(*) filter (where outcome in ('not_yet_observed', 'succeeded_window_open')) as not_yet_observed
from analytics.north_star_30d
union all
select 'second_start_30d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_30_days')),
  count(*) filter (where outcome in ('not_yet_observed', 'succeeded_window_open'))
from analytics.second_start_30d
union all
select 'activation_7d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_7_days')),
  count(*) filter (where outcome in ('not_yet_observed', 'succeeded_window_open'))
from analytics.activation_7d
union all
select 'first_walk_completion_12h', count(*) filter (where result = 'completed_within_12h'),
  count(*) filter (where result <> 'not_yet_observed'), count(*) filter (where result = 'not_yet_observed')
from analytics.first_walk_completion
union all
select 'memory_retrieval_30d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_30_days')),
  count(*) filter (where outcome in ('not_yet_observed', 'succeeded_window_open'))
from analytics.memory_retrieval_30d
union all
select 'social_conversion_14d', count(*) filter (where outcome = 'succeeded'),
  count(*) filter (where outcome in ('succeeded', 'not_within_14_days')),
  count(*) filter (where outcome in ('not_yet_observed', 'succeeded_window_open'))
from analytics.social_conversion_14d;

revoke all on all tables in schema analytics from public, anon, authenticated;

commit;
