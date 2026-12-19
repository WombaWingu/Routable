-- Production recorded this default as its own migration; 20261219014557 already creates on_date with it. Safe to re-run.
alter table public.walk_events alter column on_date set default ((now() at time zone 'America/New_York')::date);
-- Production also deleted one test row here (walk_id 'cannoli-showdown'): a data fix for that database only, not repeated.
