-- Role checks for events (supabase/migrations/20261207000000_events.sql). Run on a branch, a local stack, or the live
-- project with the migration pasted in front, all in this one transaction: everything is rolled back at the end.
-- Each check raises an error on failure; reaching the final notice means every rule held. Through a tool that hides
-- notices (the Supabase MCP), swap the final notice for a raise exception so a pass is visible.
-- Passed on the live project on 2026-12-06, migration pasted in front, rolled back (no table left behind).

begin;

do $$
declare
  seen int;
begin
  insert into public.events (source, source_id, name, kind, starts_at, venue_name, point, hidden) values
    ('manual', 'check-tomorrow', 'Tomorrow', 'festival', now() + interval '1 day', 'Boston Common', array[42.355, -71.066], false),
    ('manual', 'check-hidden',   'Hidden',   'festival', now() + interval '1 day', 'Boston Common', array[42.355, -71.066], true),
    ('manual', 'check-far',      'Far off',  'festival', now() + interval '40 days', 'Boston Common', array[42.355, -71.066], false),
    ('manual', 'check-past',     'Past',     'festival', now() - interval '3 days', 'Boston Common', array[42.355, -71.066], false);

  set local role anon;
  select count(*) into seen from public.events where source_id like 'check-%';
  if seen <> 1 then raise exception 'anon should see only tomorrow''s event, saw %', seen; end if;
  if not exists (select 1 from public.events where source_id = 'check-tomorrow') then raise exception 'anon cannot see tomorrow''s event'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    insert into public.events (source, source_id, name, kind, starts_at, venue_name, point)
      values ('manual', 'check-write', 'Nope', 'other', now(), 'Nowhere', array[42.0, -71.0]);
    raise exception 'authenticated could insert an event';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.events set hidden = true where source_id = 'check-tomorrow';
    raise exception 'authenticated could update an event';
  exception when insufficient_privilege then null;
  end;
  reset role;

  raise notice 'EVENTS_CHECKS_PASSED';
end $$;

rollback;
