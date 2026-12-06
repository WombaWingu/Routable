-- Read-only. The Jan 31 2027 kill test (docs/memos/feature-complete-first.md): at least 10 people outside the team
-- have completed a walk, and at least one started a second walk. Run it in the Supabase SQL editor.
--
-- 1. Put the team's account emails in `team` below (yours, co-builders, test accounts).
-- 2. Read the one row: people, second_walkers, and how many of each were guest (anonymous) sessions.
--
-- What it can't see: walks finished but never saved to the account (a custom walk on a phone that never synced) and
-- whether a second walk was "unprompted". Ask the second walkers; the query only proves they came back.

with team(email) as (
  values ('you@example.com')  -- replace, one ('...') per team account
),
done as (
  select a.user_id, a.id, coalesce(a.started_at, a.created_at) as at, u.is_anonymous
  from public.activities a
  join auth.users u on u.id = a.user_id
  where a.status = 'completed'
    and (u.email is null or lower(u.email) not in (select lower(email) from team))
),
per_person as (
  select user_id, bool_or(is_anonymous) as guest, count(*) as walks, min(at) as first_walk, max(at) as last_walk
  from done group by user_id
)
select
  count(*)                                         as people,          -- target: 10 or more
  count(*) filter (where walks >= 2)               as second_walkers,  -- target: 1 or more
  count(*) filter (where guest)                    as of_them_guests,  -- a guest is one phone, maybe not one person
  count(*) filter (where walks >= 2 and guest)     as second_walkers_guests,
  min(first_walk)                                  as earliest,
  max(last_walk)                                   as latest
from per_person;
