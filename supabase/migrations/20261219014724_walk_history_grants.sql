-- Production recorded these grants as their own migration; 20261219014557 already contains them. Safe to re-run.
revoke all on public.profile_state, public.walk_events from anon, authenticated;
grant select, insert, update, delete on public.profile_state to authenticated;
grant select, insert, delete on public.walk_events to authenticated;
