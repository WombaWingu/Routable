-- PROPOSED, in this folder so that nothing applies it by accident. The app reads the same facts from lib/place-facts.mjs, a
-- file; this table is for when they should change without a deploy. The recommender's inputs, in our own words
-- (docs/designs/2026-12-21-itinerary-recommender.md). One complete row per place the founder has described; a place
-- without one falls back to its kind's placeholders. Google's hours, prices, types and ratings may not be stored
-- (docs/research/2026-12-19-r2-photography-and-cost.md, section 5), so nothing here may be copied from Google:
-- `source` says where the numbers came from. Written with the service role only; the app only reads.
-- Needs nothing newer than 20261121000000 (public.places). Undo: drop table public.place_facts.
begin;

create table public.place_facts (
  google_place_id    text primary key references public.places (google_place_id) on delete cascade, -- the one Google field we may keep
  category           text not null check (category ~ '^[a-z_]{1,30}$'), -- a kind missing from the compatibility table is neutral, so the list isn't fixed here
  architecture       numeric(3, 2) not null check (architecture between 0 and 1),
  nature             numeric(3, 2) not null check (nature between 0 and 1),
  food               numeric(3, 2) not null check (food between 0 and 1),
  culture            numeric(3, 2) not null check (culture between 0 and 1),
  entertainment      numeric(3, 2) not null check (entertainment between 0 and 1),
  history            numeric(3, 2) not null check (history between 0 and 1),
  shopping           numeric(3, 2) not null check (shopping between 0 and 1),
  lively             numeric(3, 2) not null check (lively between 0 and 1),
  typical_cost_cents integer not null check (typical_cost_cents >= 0), -- a person, as popular_routes.budget_per_person_cents
  visit_minutes      integer not null check (visit_minutes between 1 and 600),
  hours              jsonb check (hours is null or jsonb_typeof(hours -> 'periods') is not distinct from 'array'), -- { periods: [{ open, close }] } as lib/suggest.mjs reads it; null: unknown
  hours_checked_on   date,
  source             text not null check (char_length(btrim(source)) between 1 and 300),
  checked_on         date not null,
  constraint place_facts_hours_dated check ((hours is null) = (hours_checked_on is null))
);

alter table public.place_facts enable row level security;
revoke all on public.place_facts from anon, authenticated;
grant select on public.place_facts to anon, authenticated;
create policy "Read place facts" on public.place_facts for select to anon, authenticated using (true);

commit;
