-- Events in Boston for "On this day": imported nightly from Ticketmaster and from the hand-picked seed/events.json
-- by scripts/import-events.mjs (with the service role). The app only reads, and only what's coming up.

create table public.events (
  id          uuid primary key default gen_random_uuid(),
  source      text not null check (source in ('ticketmaster', 'manual')),
  source_id   text not null,                 -- Ticketmaster's event id, or the hand-picked event's slug
  name        text not null check (char_length(name) between 1 and 120),
  kind        text not null check (kind in ('show', 'music', 'comedy', 'sports', 'festival', 'other')),
  starts_at   timestamptz not null,
  ends_at     timestamptz,
  all_day     boolean not null default false,
  venue_name  text not null,
  point       double precision[] not null check (array_length(point, 1) = 2), -- [lat, lng]
  place_id    text,
  url         text,
  image_url   text,
  price_note  text,                           -- "From $25", "Free"
  hidden      boolean not null default false, -- hide a bad import without deleting it
  updated_at  timestamptz not null default now(),
  unique (source, source_id)
);
create index events_starts_at on public.events (starts_at);

alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant select on public.events to anon, authenticated;

create policy "coming up, not hidden" on public.events for select to anon, authenticated
  using (not hidden and coalesce(ends_at, starts_at) >= now() - interval '1 day' and starts_at < now() + interval '30 days');
