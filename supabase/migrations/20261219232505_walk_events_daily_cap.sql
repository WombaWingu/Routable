-- A daily cap on today's walk log (re-review F35; sync spec risk 10): a free guest session could insert any number of
-- walk_events rows in one request. 200 rows a day per person (a start and a finish each, so 100 walks), counted by the
-- server's insert time: on_date and created_at are both settable by the caller, so created_at is stamped here.
-- Target: production Postgres 17.12. Needs nothing from the profile_items or analytics migrations, so it applies with
-- them or on its own. Tests: supabase/tests/walk-events-cap.test.mjs. Provisional version: renamed when applied.
-- The app stops writing walk_events once the analytics client ships (analytics spec §9); this cap is for until then.
begin;

-- per row, so one bulk statement can't get past it: a row-level BEFORE trigger sees the rows its statement already added
create or replace function private.walk_events_daily_cap()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  if (select count(*) from public.walk_events w where w.user_id = new.user_id
      and w.created_at >= ((now() at time zone 'America/New_York')::date::timestamp at time zone 'America/New_York')) >= 200 then
    raise exception 'The walk log takes at most 200 rows a day.' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function private.walk_events_daily_cap() from public, anon, authenticated;
drop trigger if exists walk_events_daily_cap on public.walk_events;
create trigger walk_events_daily_cap before insert on public.walk_events for each row execute function private.walk_events_daily_cap();

commit;
