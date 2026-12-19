-- Walk history that survives a new phone, and a minimal walk log (research report, Phase 1 T1/T7).
--
-- profile_state: the app's own profile JSON (finished walks, favorites, rankings, saved walks and their days), one row
-- per account, owner-only. Photos never go in it: they stay on the device in Phase 1. "Delete my walk history" leaves
-- only { resetAt } here, so a phone still holding the old history can't bring it back on its next sync.
--
-- walk_events: one row when a walk starts and one when it finishes, so "came back for a second walk on their own" can
-- be counted. Walk id, day and where the start came from; never a time of day, a position or a GPS trail. Guests write
-- through the anonymous session the app already uses for them. Owner-only like everything else; the founder counts
-- them with the service role (docs/memos/go-no-go-measurement.md).

begin;

create table public.profile_state (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 512000),
  updated_at timestamptz not null default now()
);

create table public.walk_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  -- one time through a walk: its start and finish share it, and a retry or double tap can't count twice
  session_id uuid not null,
  walk_id text not null check (char_length(walk_id) between 1 and 120),
  kind text not null check (kind in ('started', 'finished')),
  on_date date not null default ((now() at time zone 'America/New_York')::date), -- Boston's day, never the time
  source text not null check (source in ('premade', 'custom', 'shared_copy')),
  origin text check (origin in ('feed', 'catalogue', 'suggestion', 'from_here', 'saved', 'today', 'link', 'discover')),
  created_at timestamptz not null default now(),
  unique (session_id, kind)
);
create index walk_events_user_idx on public.walk_events (user_id, kind);

-- this project gives new tables no default access: signed-in sessions (guests' anonymous ones too) get only what they use
revoke all on public.profile_state, public.walk_events from anon, authenticated;
grant select, insert, update, delete on public.profile_state to authenticated;
grant select, insert, delete on public.walk_events to authenticated;

alter table public.profile_state enable row level security;
alter table public.walk_events enable row level security;

create policy "own profile state: read" on public.profile_state
  for select to authenticated using (user_id = (select auth.uid()));
create policy "own profile state: create" on public.profile_state
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own profile state: change" on public.profile_state
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own profile state: delete" on public.profile_state
  for delete to authenticated using (user_id = (select auth.uid()));

-- events are written once and never edited; you can read and delete your own
create policy "own walk events: read" on public.walk_events
  for select to authenticated using (user_id = (select auth.uid()));
create policy "own walk events: create" on public.walk_events
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own walk events: delete" on public.walk_events
  for delete to authenticated using (user_id = (select auth.uid()));

commit;
