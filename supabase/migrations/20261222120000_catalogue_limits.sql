-- The shared catalogue, held to what the app sends it (R1.6, R1.1). NOT APPLIED: needs the owner's yes.
-- Apply on its own, any time: the app needs no change. docs/architecture/deploy-and-rollback.md has the commands.
--   1. places: any session, guests included, could add rows of any text and any length. Now a Google place id's shape,
--      and 200 new places a day each. Only a row that's really new counts: the app's upsert skips the ones already here.
--   2. popular_routes.completed_users: anyone could raise a walk's "Walked by" with throwaway guests. Now accounts only.
--   3. an index for "which share came from this walk", asked for every walk that's deleted: without it an account's delete
--      reads every share there is, once per walk (1.3 ms each at 50,000 shares, measured on Postgres 17).
-- Tests: supabase/tests/catalogue-limits.test.mjs. On 22 Dec 2026 production's 120 places all fit the shape.

begin;

alter table public.places add constraint places_google_place_id_shape
  check (char_length(google_place_id) between 20 and 300 and google_place_id ~ '^[A-Za-z0-9_-]+$');

create trigger limit_places after insert on public.places
for each row execute function private.limit_writes('place', '1 day', '200');

-- As it was (20261122115703), counting accounts only.
-- shortcut: a guest who later becomes an account counts from the next time anyone finishes that walk.
create or replace function private.refresh_shared_route_completions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_route uuid;
  new_route uuid;
  route_id uuid;
begin
  if tg_op <> 'INSERT' and old.status = 'completed' then
    old_route := old.popular_route_id;
  end if;
  if tg_op <> 'DELETE' and new.status = 'completed' then
    new_route := new.popular_route_id;
  end if;

  -- Serialize recounts and use the same lock order when moving an activity.
  for route_id in
    select r.id from public.popular_routes r
    where r.id in (old_route, new_route)
    order by r.id
    for no key update
  loop
    update public.popular_routes r
    set completed_users = (
      select count(distinct a.user_id)
      from public.activities a join auth.users u on u.id = a.user_id
      where a.popular_route_id = route_id and a.status = 'completed' and u.is_anonymous is not true
    )
    where r.id = route_id;
  end loop;
  return null;
end;
$$;

update public.popular_routes r
set completed_users = (
  select count(distinct a.user_id)
  from public.activities a join auth.users u on u.id = a.user_id
  where a.popular_route_id = r.id and a.status = 'completed' and u.is_anonymous is not true
)
where r.completed_users > 0;

create index walk_shares_activity_idx on public.walk_shares (activity_id) where activity_id is not null;

commit;
