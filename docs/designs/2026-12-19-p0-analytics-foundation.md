# P0 analytics foundation: first-party usage events and censored metrics (R11)

*Implementation spec, wave 2, 19 December 2026. Author: engineer. Status: draft for the lead. Nothing here has been applied, committed or deployed.*

**Inputs:**
- `docs/research/2026-12-19-p0-persistence-and-analytics.md`: §6–§9 (the options, the foundation, the taxonomy and the metric definitions) and §14 (the founder's questions)
- the programme's R11
- the audit's §7 ("Analytics today")

**Companion:** `docs/designs/2026-12-19-p0-sync-foundation.md`. That spec's outbox flushes this spec's queue, and its "Delete my walk history" can include this spec's erasure.

**Also aligned with** the designer's `docs/designs/2026-12-19-durability-experience.md` §13. Every event listed there is in the allowlist and was accepted in PGlite (§7.1, §8).

**Evidence labels:** [PGlite], [prod-read], [code] and [design], as in the companion.

---

## 0. In one page

- **The table.** `public.analytics_events` is insert-only and separate from `walk_events`, which stays the person's own log for export. Each row is one raw fact:
  - an event name from an allowlist
  - a few token or integer props
  - the Boston day
  - an order within the app open
- **What a row never holds:** coordinates, IP, time of day or free text. **The database refuses them**; the app's good behaviour isn't relied on [PGlite].
- **The one way in is `log_events(events)`.** It takes a batch of up to 100 events from the device's queue:
  - The user id comes from the session, never from the request.
  - A retried event is ignored by `event_id`.
  - An invalid event is skipped and counted.
  - Browse-only visitors (no session) can log, with a daily cap per install.
- **Identity** is a random install id in localStorage. There is no fingerprinting. Signing in links the install to the account.
- **Dev and automated traffic** is never sent. Team devices are flagged and excluded in every view.
- **Metrics are views** in a schema the API doesn't expose:
  - each has a numerator, a denominator and a window
  - a window that hasn't closed is "not yet observed", never a failure
- **Retention:** raw events are kept 13 months.
- **Erasure:** one function, callable by the person, for "Delete my walk history" if the user wants it there.

**Validation [PGlite]:** 24/24 checks (§8). **Decisions for the user:** §9.

---

## 1. Decisions taken here

**1. Writes go through a `security definer` function, not a plain insert policy.**
- The research proposed an insert-only RLS policy and `insert … on conflict do nothing`.
- In PGlite that combination fails. Postgres applies the table's SELECT policies to the new row when `ON CONFLICT` is used, and an insert-only table has none: "new row violates row-level security policy for table analytics_events" [PGlite].
- Granting SELECT just to satisfy that would expose a read path.
- So the table has RLS on, no policies and no client grants. `log_events()` is the only way in, and it:
  - sets `user_id = auth.uid()` itself
  - dedupes on `event_id`
  - checks every event against the same constraints as a direct insert would
  - isolates bad events, so one bad event can't block the device's queue
- *Cost:* the Supabase security advisor may flag a definer function executable by `anon`. The reason is documented here and in the function's comment.

**2. One queue, the same loop.**
- The device keeps an append-only queue (`rt2:analytics:q`, per install, not per owner).
- The companion's sync loop flushes it on the same triggers, including for guests without item sync. It uses the same backoff.
- `event_id` is kept across attempts.

**3. Browse-only visitors log with the `anon` role** (the research's option i). The alternatives were rejected:
- anonymous sessions for every visitor: database growth, and the limit of 30 per hour per IP
- a Worker endpoint: one more deploy surface

The flood guards are a cap of 1,000 events per install per day, a cap of 100,000 visitor events per day, and batches of at most 100.

**4. The `event_id` is a UUIDv7 whose timestamp is midnight UTC of the event's Boston day.**
- RFC 9562 §6.1 says implementations "MAY alter the actual timestamp", so a day-truncated v7 is still a valid v7. Ids stay roughly time-ordered (by day) without carrying a time of day [PGlite: `uuid_extract_timestamp` reads back `…T00:00:00.000Z`].
- 74 random bits remain, so ids don't collide within a day.
- Order within a day comes from `(session_id, seq)`.

**5. `install_id`, not `device_id`.** It is a random UUID per browser install, made on first run and kept in localStorage. It is never derived from the device (no user agent, canvas, fonts or IP). Clearing storage makes a new install, and that is accepted.

---

## 2. Schema (migration draft, validated in PGlite)

Target: production Postgres 17.12. File on apply: `supabase/migrations/<stamp>_analytics_events.sql`, stamped later than `20261219182153` (the latest production version) and applied after the companion's `profile_items` migration. That migration's `redeem_guest_claim` already moves `analytics_events` rows when this table exists.

**Grants and roles, reviewed:**

| Object | Runs as | Clients |
|---|---|---|
| `public.analytics_events` | — | no grants; RLS on with no policies |
| `public.log_events(jsonb)` | definer, `search_path ''` | EXECUTE for `anon` and `authenticated` |
| `public.analytics_installs` | — | `authenticated`: insert and select of their own rows (select so an upsert can ignore duplicates) |
| `public.forget_my_analytics(uuid)` | definer, `search_path ''` | EXECUTE for `anon` and `authenticated` |
| `private.analytics_event_ok`, `private.analytics_cap`, `private.analytics_prune` | — | revoked from everyone (`private` isn't exposed, and `anon` has no USAGE on it [prod-read]) |
| schema `analytics` (views and team tables) | views run as their owner | revoked from `public`, `anon` and `authenticated`. The founder reads through the SQL editor or MCP, as today |

```sql
-- DRAFT (spec validation, not in the repo): first-party, insert-only usage events and versioned metric views.
-- Target: production Postgres 17.12. Uses nothing newer than 17.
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
               or (jsonb_typeof(e.value) = 'string' and (e.value #>> '{}') ~ '^[A-Za-z0-9_:.-]{1,64}$')))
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
  constraint analytics_events_day check (occurred_on between received_on - 400 and received_on + 1)
);
create index if not exists analytics_events_install_day on public.analytics_events (install_id, received_on);
create index if not exists analytics_events_user on public.analytics_events (user_id);
create index if not exists analytics_events_name_day on public.analytics_events (name, occurred_on);
create index if not exists analytics_events_visitor_day on public.analytics_events (received_on) where user_id is null; -- the visitor cap

-- Browse-only visitors write with the publishable key and no session, so a flood is capped per install and per day.
create or replace function private.analytics_cap()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.analytics_events e where e.install_id = new.install_id and e.received_on = new.received_on) >= 1000
     or (new.user_id is null and (select count(*) from public.analytics_events e where e.user_id is null and e.received_on = new.received_on) >= 100000) then
    return null; -- dropped quietly: the client has nothing useful to do with an error here
  end if;
  return new;
end $$;
revoke all on function private.analytics_cap() from public, anon, authenticated;
drop trigger if exists analytics_cap on public.analytics_events;
create trigger analytics_cap before insert on public.analytics_events for each row execute function private.analytics_cap();

-- Clients never touch the table. One function writes it: user_id comes from the session, never from the request; a
-- retried event is ignored by event_id; an invalid event is skipped and counted, so it can't block the device's queue.
-- (A plain PostgREST upsert can't do this: "on conflict (event_id)" makes Postgres apply SELECT policies to the new
-- row, and an insert-only table has none.)
revoke all on public.analytics_events from anon, authenticated;
alter table public.analytics_events enable row level security;   -- and no policies: direct access is refused

create or replace function public.log_events(events jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  e record;
  me uuid := (select auth.uid());
  inserted integer := 0; duplicate integer := 0; invalid integer := 0; n integer;
begin
  if jsonb_typeof(events) is distinct from 'array' or jsonb_array_length(events) not between 1 and 100 then
    raise exception 'Send between 1 and 100 events.' using errcode = '22023';
  end if;
  for e in select * from jsonb_to_recordset(events) as x(event_id uuid, install_id uuid, session_id uuid, seq integer,
      name text, props jsonb, occurred_on date, app_version text, internal boolean) loop
    begin
      insert into public.analytics_events (event_id, install_id, user_id, session_id, seq, name, props, occurred_on, app_version, internal)
        values (e.event_id, e.install_id, me, e.session_id, e.seq, e.name, coalesce(e.props, '{}'::jsonb), e.occurred_on,
                e.app_version, coalesce(e.internal, false))
        on conflict (event_id) do nothing;
      get diagnostics n = row_count;
      if n = 1 then inserted := inserted + 1; else duplicate := duplicate + 1; end if; -- 0 rows: a retry, or over the cap
    exception when data_exception or integrity_constraint_violation then
      invalid := invalid + 1;
    end;
  end loop;
  return jsonb_build_object('inserted', inserted, 'ignored', duplicate, 'invalid', invalid);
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

-- One person per event: a permanent account if the event has one; else the single account this install signed in to;
-- else the guest's anonymous id; else the install.
create or replace view analytics.events_resolved as
with links as (
  select i.install_id, (array_agg(i.user_id))[1] as user_id, count(*) as accounts
  from public.analytics_installs i join auth.users u on u.id = i.user_id and not u.is_anonymous
  group by i.install_id)
select e.*,
  coalesce(case when u.is_anonymous is false then e.user_id end,
           case when l.accounts = 1 then l.user_id end,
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
```

---

## 3. The device (`lib/analytics.mjs`)

```js
const BOSTON_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }); // "YYYY-MM-DD"
export const bostonDay = (date = new Date()) => BOSTON_DAY.format(date);

/** UUIDv7 whose timestamp is the day only (midnight UTC of the Boston day): RFC 9562 §6.1 allows altering it. */
export function dayEventId(dayKey) {
  const [y, m, d] = dayKey.split("-").map(Number);
  let ms = BigInt(Date.UTC(y, m - 1, d));
  const b = crypto.getRandomValues(new Uint8Array(16));
  for (let i = 5; i >= 0; i--) { b[i] = Number(ms & 0xffn); ms >>= 8n; }
  b[6] = 0x70 | (b[6] & 0x0f); b[8] = 0x80 | (b[8] & 0x3f);
  const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Sent only from the production build, on the production host, by a person (not a test driver). */
export function analyticsAllowed({ env = process.env.NEXT_PUBLIC_ANALYTICS, nav = globalThis.navigator, loc = globalThis.location, consent } = {}) {
  return env === "on" && !nav?.webdriver && loc?.hostname === "routable.boston-routable.workers.dev" && consent !== "off";
}
```

**Each event and its fields:**
- `track(name, props)` appends `{ event_id, install_id, session_id, seq, name, props, occurred_on, app_version, internal }` to the queue, but only when `analyticsAllowed()`. Otherwise it is a no-op that costs nothing.
- `session_id`: a new UUID per app open (page load, or a return after 30 minutes hidden).
- `seq` counts up within the session.
- `app_version` is baked in at build time (`NEXT_PUBLIC_APP_VERSION`, from the package version and short commit).
- `internal` is true once the device has opened `?internal=1`; that is stored as `rt2:internal`.

**Prop checks on the device:** props are checked by the same rules as the database before they are queued (tokens `^[A-Za-z0-9_:.-]{1,64}$`, integers, booleans). An event that would be refused is dropped with a console warning in development, so a bug shows up in tests rather than as `invalid` counts.

**Once per session:** events such as `walks_browsed` (once per surface per session) and `app_opened` keep a session flag.

**Flushing:**
- `rpc('log_events', { events })` sends at most 100 events per call.
- *shortcut:* the queue is capped at 2,000 events, and the oldest are dropped past that. Fine for a pilot; revisit if people browse offline for weeks.
- On success, the sent events leave the queue (`inserted + ignored + invalid` = the count sent).

**Linking an install:** on every sign-in with a permanent account, `from('analytics_installs').upsert({ install_id }, { ignoreDuplicates: true })`.

**`api_usage`:** sent on `pagehide` (or when the page is hidden) with the difference in `googleCalls()` counts since the last report. `lib/api-budget.mjs` is unchanged and **no Google call is added**.

---

## 4. Identity and the person behind the events

- **Browse-only visitor:** `user_id` null, counted by `install_id`.
- **Guest with an anonymous session** (made at walk start today): `user_id` = the anonymous uid. If the guest later signs in on that install, their events resolve to the account (see below). If they redeem a hand-over (companion §7.2), their rows move to the account in the same transaction.
- **Account:** `user_id` = the account. Signing in inserts `(install_id, user_id)` into `analytics_installs`.

**Resolution** (`analytics.events_resolved`): one `person_id` per event, taking the first that applies:
1. the event's permanent account
2. the one permanent account this install signed in to
3. the anonymous uid
4. the install

**On a shared browser,** an install linked to two accounts isn't attributed to either: its signed-out events stay install-level. That is the honest choice, and it is rare.

Tested [PGlite]: a guest's first walk and the account's second walk on the same install resolve to one person and count toward the north star.

---

## 5. Exclusion at the source, and eligibility in views

**Nothing is sent unless all four hold:**
1. **The build flag:** `NEXT_PUBLIC_ANALYTICS=on`, set only for the production deploy. Dev, preview and e2e builds don't set it.
2. **No automation:** `navigator.webdriver` is false. The WebDriver spec sets it to true under remote control, which covers Playwright.
3. **The production host:** `routable.boston-routable.workers.dev` (from `app/layout.jsx`'s `metadataBase`).
4. **The consent setting** is not off (§9).

**Team devices** send with `internal: true` after a one-time `?internal=1`, so the live pipeline stays testable.

**Every view reads `analytics.events_eligible`,** which removes:
- `internal` rows
- the installs listed in `analytics.team_installs`
- the accounts listed in `analytics.team_users`

Eligibility is decided in views; rows are never deleted to exclude them [PGlite: an internal device never appears].

---

## 6. Minimisation, retention and deletion

**Never collected:**
- coordinates, addresses or the place a person is at
- IP (there is no column)
- user agent
- time of day: no timestamp column, a day-only `event_id`, and durations sent as differences in milliseconds measured on the device (`ms_since_open`, `ms_since_start`)
- free text: notes, names, comments and search strings
- walk titles

The database enforces the allowlist [PGlite]:
- an unknown event or prop is refused
- `"couldn't load my secret"` is refused (a space)
- `42.3601` is refused (not an integer)
- oversize props are refused
- future days are refused
- a malformed app version is refused

**Outside our table:** Supabase's API gateway logs keep request IPs and times for the platform's own log retention. Those aren't in our database or our metrics, but the privacy notice should say they exist.

**Retention:**
- `private.analytics_prune()` deletes raw events older than 13 months.
- `pg_cron` isn't installed [prod-read]. Either the lead runs `select private.analytics_prune();` monthly, or enabling `pg_cron` with a monthly job is approved (§9).
- Metric views recompute from raw events, so cohorts older than 13 months drop out. *shortcut: if the founder wants long-run totals, snapshot `analytics.metric_summary` monthly into a table; not built.*

**Deletion:**
- **`forget_my_analytics(install)`** deletes the caller's events, plus the signed-out events of this install and of every install the caller linked. Another person's signed-in events on a shared browser stay theirs [PGlite: deleted 4, left B's].
- **Browse-only visitors** can erase their install's events [PGlite].
- **With "Delete my walk history":** if the user says so, the companion's §8.1 calls it.
- **Account deletion** (none exists today): call `forget_my_analytics` first. The `on delete set null` foreign key is for Supabase's anonymous-user cleanup, so removing abandoned guests doesn't remove their installs' history from denominators.

---

## 7. Taxonomy, emit points and metrics

### 7.1 Events (research §8) and where the app emits them

| Event | Emitted in | Props (allowlisted) |
|---|---|---|
| `app_opened` | `app/page.jsx`, the first effect | `entry`: `direct`, `share_link` (`?share=`/`?walk=`), `invite` (`?lobby=`), `home_screen` (`display-mode: standalone`); `first_on_device` |
| `walks_browsed` | `app/route-list.jsx`, `app/places-catalog.jsx`; once per surface per session | `surface`, `result_count`, `filters_on` |
| `walk_opened` | `openWalk(id, expand, completionId, origin)`, `app/page.jsx:1322` | `walk_id`, `source` (= `origin`), `rank` |
| `suggestions_shown` | the Right now, Near me and Pick a place surfaces (`lib/what-now.mjs` callers) | `surface`, `count` |
| `walk_created` | `app/plan-editor.jsx` save | `anchors`, `stops` |
| `walk_started` | `advance()` at the start, `app/page.jsx:1427–1431` | `walk_session` (= `walkRun.current.activityId`), `walk_id`, `source_kind`, `origin`, `prompt` (the cue acted on, if any), `ms_since_open` |
| `walk_end_opened` | the End panel opens (durability spec §9.1) | `walk_session`, `stops_reached`, `has_memories` |
| `walk_resume_offered`, `walk_resumed` | session restore (1143–1164), `resumeWalk` (1127), the finish card | `walk_session`, `where`; `walk_resumed` adds `minutes_since_end` |
| `walk_ended` | the finish in `advance()`, `endWalk` (1122), and the 12 h close | `walk_session`, `status` (`completed`, `ended_early`), `stops_reached`, `stops_total`, `ms_since_start`, `minutes`, `kept`, `reason` (`user`, `timeout`) |
| `walk_deleted` | "Delete this walk" | `where`, `status`, `had_photos` |
| `walk_logged` | `app/log-page.jsx` save | `days_ago` (bucket), `has_photos` |
| `saved` | heart, list add, `saveForLater` (1445) | `what`, `where`, `walk_id` |
| `plan_saved` | `app/walk-day-sheet.jsx` | `days_ahead`, `walk_id` |
| `memory_created` | `lib/stop-photos.mjs` `withShot`, `lib/finds.mjs`, a note, the finish card pick | `kind`, `phase`, `walk_session` |
| `memory_viewed` | Profile album or a past walk opened | `surface`, `age_bucket` (`0_1`, `2_7`, `8_30`, `31_plus`) |
| `share_created`, `share_link_opened` | `lib/share-link.mjs` callers; page load with a share link | `kind`, `recipient_state` |
| `feed_opened` | `app/feed.jsx` open | none |
| `prompt_shown`, `prompt_acted` | any cue the app starts (finish suggestion, Next up, the guest durability line) | `prompt`, `where`, `browser` |
| `feedback_given` | the post-walk micro-question (when built) | `item`, `value` (1–5) |
| `api_usage` | `pagehide`, from `googleCalls()` | `nearby`, `details`, `photos`, `routes`, `autocomplete` |
| `error_shown` | `friendlyError` call sites; a save line entering a non-success state | `area` (`sync`, `auth`, `map`, `save`), `kind` (`offline`, `failed`, `rejected`, `auth`), `where` |
| `sync_recovered` | a waiting walk reaches the account | `after_seconds`, `attempts` |
| `signout_started`, `signout_confirm_shown`, `signout_completed`, `signout_cancelled` | the sign-out check (companion §7.3) | `unsynced_items`, `browser_only_photos`, `online`; `reason`; `removed_items`, `removed_photos`, `confirmed` |
| `guest_claim_shown`, `guest_claim_added`, `guest_claim_left`, `guest_claim_failed` | the claim step (companion §7.2) | `walks`, `favorites`, `plans`, `photos` |
| `account_created_from_guest` | the upgrade in place succeeds | `walks_kept`, `photos_kept` |
| `history_delete_opened`, `history_delete_download_tapped`, `history_deleted`, `history_delete_failed` | "Delete my walk history" | `scope`, `walks`, `photos`, `kind` |
| `history_reset_applied` | another phone applies a reset | `removed_local`, `kept_in_progress` |

**Derived only, never logged:** eligible, first visit, first completion, second walk, voluntary, meaningful.

**Two naming differences from the durability spec, resolved here:**
- Its `prompt_tapped` is logged as the research's `prompt_acted`, because the cue classification reads one name.
- Its `walk_ended.reason` (`user` or `timeout`) takes the name; the research's optional after-walk "why" belongs in `feedback_given` if it is ever built.

### 7.2 Metric views

All views follow the same rules:
- They count **people** after exclusions.
- A window closes at *window + 2 days* after entry. The 2 days are grace for events queued offline.
- Until the window closes, a person is `not_yet_observed`, or `succeeded_window_open` if they already succeeded. They are in neither the numerator nor the denominator, and are shown separately.
- Days are Boston days. "Later day" means a later `occurred_on`.

| View | Numerator | Denominator | Window (closes after) |
|---|---|---|---|
| `north_star_30d` | first completers whose **different** walk session **completed** on a **later day** within 30 days, with any cue except `team` | first completers whose window has closed | 30 days (32) |
| `second_start_30d` | the same, with a *start* instead of a completion | the same | 30 days (32) |
| `activation_7d` | people whose first `walk_started` falls within 7 days of their first `app_opened` | people whose window has closed | 7 days (9) |
| `first_walk_completion` | first walk sessions completed within 12 h of their start (`ms_since_start`, measured on the device) | first walk sessions observed for 3+ days | 12 h (3 days, because there is no time of day) |
| `memory_retrieval_30d` | people who viewed a memory 8+ days old within 30 days of their first memory | people whose window has closed | 30 days (32) |
| `social_conversion_14d` | recipients who started a walk within 14 days of first opening a shared link | recipients whose window has closed | 14 days (16) |
| `recommendation_acceptance_weekly` | suggestion-sourced opens started in the same app open | suggestions shown | per Boston week |
| `decision_time_weekly` | median and range of `ms_since_open` at the first start of an app open | app opens with a start | per Boston week; no target |
| `api_spend_weekly` | estimated Google spend (prices must match `PRICE_USD` in `lib/api-budget.mjs`) | completed walks | per Boston week |
| `metric_summary` | numerator, denominator and not-yet-observed for each censored metric | | |

**Cues** (`analytics.walk_sessions.cue`):
- `team`: a dated entry in `analytics.team_prompts` within 7 days before the start
- `social`: origin `link` or `feed`
- `app`: a `prompt` on the start
- `self`: everything else

The main north star counts every cue except `team`. The sensitivity version counts `self` only: change `w.cue <> 'team'` to `w.cue = 'self'`. Which one is the headline is the user's call (§9).

**Partial walks** (`ended_early`) never count as a completion. A walk ended early and then resumed to completion counts once, as completed [PGlite: P11].

**Every view is versioned in its comment** (`v1 2026-12-19 (draft)`). Changing a definition means a new view version, not an edit to history.

---

## 8. Validation [PGlite]: 23/23

Run on the 19 repo migrations (as renamed to production's versions), then the companion's m1, then this m2. Every check passed:

**Applying the migration:**
- m2 applies after m1, and applies again unchanged

**Writing:**
- a browse-only visitor can log through `log_events()`, and a retried event is one row
- `event_id` is a valid UUIDv7 whose timestamp is midnight UTC of the day ("7 2026-12-19T00:00:00.000Z")
- a signed-in event carries the session's user id, set by the database
- direct table writes are refused ("permission denied for table analytics_events")
- insert-only: neither visitors nor accounts can read or change events
- nobody can log as someone else: a `user_id` in the request is ignored
- minimisation is enforced: unknown event, unknown prop, free text, a decimal (coordinates), oversize props, a future day and a bad app version are all refused
- the durability spec's events (its §13) are accepted with their props (`{"ignored":0,"invalid":0,"inserted":4}`)
- one invalid event is skipped and counted while the valid one lands (`{"ignored":0,"invalid":1,"inserted":1}`)
- a flood from one install is capped at 1,000 a day ("1000 kept")

**Identity and erasure:**
- an account links only its own installs
- forget deletes my events and this browser's pre-sign-in events; another person's events on the shared browser stay ("deleted 4; left [B]")
- a browse-only visitor can erase this install's events

**Metrics:**
- activation 7 d: a start 5 days after the first open succeeds, one 10 days after doesn't, and 3 days of follow-up is not yet observed
- the north star per person matches the definitions across 10 synthetic timelines:
  - a second walk 10 days later succeeds
  - a second walk on the same day doesn't count
  - a second walk on day 35 doesn't count
  - a partial second walk doesn't count
  - a team-prompted second walk doesn't count
  - two people with open windows are not yet observed
  - a guest-then-account person counts as one person
  - a resumed walk counts as completed
- an internal device never appears
- a guest who signs in on the same install is one person
- the north star summary is 3 / 8, with 2 people not yet observed; activation is 2 / 3, with 1 not yet observed
- first-walk completion within 12 h uses the duration measured on the device, and the resumed walk counts as completed
- memory retrieval is 1 / 2 with 1 not yet observed; social conversion is 1 / 2 with 1 not yet observed
- the weekly views run; spend per completed walk uses the api-budget prices (10 details + 20 photos + 4 routes = $0.33)

**Access and retention:**
- the metric views aren't reachable with client roles ("permission denied for schema analytics")
- the retention prune runs

**Tests in the repo:**

| Test | Layer, runner |
|---|---|
| `supabase/tests/analytics.test.mjs` (the 24 checks) | P, `npm test` |
| `lib/analytics.test.mjs`: a day-only id; the Boston day across midnight UTC; each gate of `analyticsAllowed`; the queue keeps `event_id` across retries; device-side prop checks match the SQL allowlist (one fixture list, used by both tests) | U, `npm test` |
| `e2e/analytics.spec.mjs`: under Playwright (`navigator.webdriver`) and without the build flag, **zero** requests reach `log_events` | E, `npm run e2e` |

---

## 9. Decisions for the user

1. **Consent default:** on with a one-line notice at first run plus a Profile switch, or off until switched on? Pilot testers sign an informed research consent either way.
2. **EU time zones:** send nothing from devices whose time zone starts `Europe/` (the research's proposal)?
3. **"Delete my walk history"** also erases analytics (`forget_my_analytics`), or stays history-only? (Recommended: erase, to match the founder's "everything, for good"; the metrics lose that person, which the views handle.)
4. **Retention:** 13 months for raw events. Run the prune manually each month, or approve enabling `pg_cron` for it?
5. **Second-walk definition:** any walk, or a different `walk_id` (the sensitivity version)? Is the headline cue class "all but team", or "self only"?
6. **Meaningful:** completed only, or also partial walks with 2+ stops reached (sensitivity)?
7. **Team lists:** approve inserting the team's account ids and install ids into `analytics.team_users` and `analytics.team_installs` (a production write).
8. **`walk_events`:** stop writing it once analytics is verified (also listed in the companion)?
9. **Deploy:** approve the migration (with the companion's step 4) and setting `NEXT_PUBLIC_ANALYTICS=on` for the production build only.

---

## 10. Rollout, effort and risks

**Rollout:**

| # | Step | Exact SQL or command | Approval |
|---|---|---|---|
| 1 | Dry run | `begin;` + the migration body + `select to_regclass('public.analytics_events') is not null, has_function_privilege('anon','public.log_events(jsonb)','execute'), not has_table_privilege('anon','public.analytics_events','insert');` + `rollback;` then `select to_regclass('public.analytics_events') is null as left_nothing;` | lead (`BEGIN … ROLLBACK`) |
| 2 | Apply | MCP `apply_migration`, after the companion's `profile_items` | user |
| 3 | Team lists | `insert into analytics.team_users (user_id) values (…) on conflict do nothing;` and the same for `analytics.team_installs` | user |
| 4 | Deploy | the production build with `NEXT_PUBLIC_ANALYTICS=on` (only there) | user |
| 5 | Verify, read-only | `select name, count(*) from public.analytics_events where received_on = (now() at time zone 'America/New_York')::date group by 1 order by 1;` and `select * from analytics.metric_summary;` | none |
| 6 | Monthly | `select private.analytics_prune();`, or the `pg_cron` job if approved | user (for `pg_cron`) |

**Rollback:**
- Before anything is logged: `drop schema analytics cascade; drop function public.log_events(jsonb), public.forget_my_analytics(uuid), private.analytics_event_ok(text, jsonb), private.analytics_cap(), private.analytics_prune(); drop table public.analytics_events, public.analytics_installs;`
- After events exist, this is destructive and needs approval.
- Turning analytics off without a schema change: unset the build flag and redeploy.

**Cost:**
- **Google:** none.
- **Storage:** a pilot person sends roughly 30–100 events on an active day, about 300 B each, so 10–30 KB a day.
- **Requests:** one RPC per flush.

**Effort:** about 2–3 days:
- the migration and suites moved into the repo: 0.5
- `lib/analytics.mjs` with its tests: 0.5
- the emit points: 1
- e2e and the rollout with the lead: 0.5

**Risks:**
1. **`anon` can call a definer function.** *Mitigation:* the allowlist, the caps and batch limits, no reads, and an isolated insert. Supabase's advisor will likely flag it; the reason is documented.
2. **Small n.** Per the research, report each person's timeline and Wilson intervals, not percentages alone.
3. **Person resolution** undercounts people who clear storage and never sign in. Each such reset counts as a new person, which inflates the activation denominator. That is accepted for a pilot.
4. **Prices in `api_spend_weekly`** are copied from `lib/api-budget.mjs`. *Mitigation:* a unit test compares the two.
