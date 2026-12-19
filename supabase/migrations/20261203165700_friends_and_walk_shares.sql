-- Friends and shared walks (research addendum chapters 08 and 11), private by default.
--
-- A completed walk stays a private activity (owner-only, unchanged). Sharing publishes a separate, minimal projection
-- (walk_shares): a title, named public places in order, a rough length and the day. Never a live position, a GPS trail,
-- a start or end that isn't a named place, a precise time, who you were with, or a photo. Friends are reciprocal
-- (request, then accept); blocks are kept apart from friendships and win over them everywhere. Public sharing is not
-- offered yet: the audience check only allows 'friends'.

begin;

-- ---------- usernames: the one field people search by ----------
alter table public.profiles
  add column username text unique
    check (username ~ '^[a-z0-9_]{3,20}$');

-- ---------- friendships: one row per pair ----------
create table public.friendships (
  requester uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  addressee uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create unique index friendships_one_per_pair
  on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index friendships_addressee_idx on public.friendships (addressee);

create table public.blocks (
  blocker uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index blocks_blocked_idx on public.blocks (blocked);

-- ---------- the share projection ----------
create table public.walk_shares (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  -- the private completion this came from: an activity row when it was saved to the account, and always the app's own
  -- completion id, so a retried share is one row, not two
  activity_id uuid references public.activities(id) on delete cascade,
  source_key text not null check (char_length(source_key) between 1 and 100),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  area text check (char_length(area) <= 60),
  -- [{ "name", "placeId", "point": [lat, lng] }], named public places only (checked in the app, shaped here)
  stops jsonb not null check (jsonb_typeof(stops) = 'array' and jsonb_array_length(stops) between 1 and 8),
  minutes integer check (minutes between 1 and 1440),
  audience text not null default 'friends' check (audience in ('friends')),
  shared_on date not null default current_date, -- the day, never the time
  created_at timestamptz not null default now(),
  unique (owner, source_key)
);
create index walk_shares_owner_created_idx on public.walk_shares (owner, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  reported_user uuid not null references public.profiles(id) on delete cascade,
  share_id uuid references public.walk_shares(id) on delete set null,
  reason text not null check (reason in ('spam', 'offensive', 'unsafe', 'other')),
  created_at timestamptz not null default now()
);

-- ---------- helpers (security definer so policies can ask without exposing the tables) ----------
create schema if not exists private;

create function private.blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker = a and blocked = b) or (blocker = b and blocked = a)
  );
$$;

create function private.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  ) and not private.blocked_between(a, b);
$$;

-- someone you share a request or a friendship with, and haven't blocked (either way)
create function private.connected(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships
    where (requester = a and addressee = b) or (requester = b and addressee = a)
  ) and not private.blocked_between(a, b);
$$;

-- functions are executable by everyone unless revoked: only signed-in users' policies need these
revoke all on function private.blocked_between(uuid, uuid), private.are_friends(uuid, uuid),
  private.connected(uuid, uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.blocked_between(uuid, uuid), private.are_friends(uuid, uuid),
  private.connected(uuid, uuid) to authenticated;

-- Blocking someone ends any friendship or request between you.
create function private.end_friendship_on_block()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.friendships
  where (requester = new.blocker and addressee = new.blocked)
     or (requester = new.blocked and addressee = new.blocker);
  return new;
end;
$$;
revoke all on function private.end_friendship_on_block() from public, anon, authenticated;
create trigger end_friendship_on_block after insert on public.blocks
for each row execute function private.end_friendship_on_block();

-- Find friends: a username prefix of at least 3 characters, at most 8 people, only the fields meant to be found.
-- Never yourself, never anyone blocked either way, and no listing of everyone.
create function public.search_people(query text)
returns table (id uuid, username text, display_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name
  from public.profiles p
  where char_length(btrim(query)) >= 3
    and left(p.username, char_length(btrim(query))) = lower(btrim(query)) -- a plain prefix: % and _ aren't wildcards here
    and p.id <> auth.uid()
    and not private.blocked_between(p.id, auth.uid())
  order by p.username
  limit 8;
$$;
revoke all on function public.search_people(text) from public, anon;
grant execute on function public.search_people(text) to authenticated;

-- ---------- row level security ----------
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.walk_shares enable row level security;
alter table public.reports enable row level security;

grant select, insert, delete on public.friendships to authenticated;
-- accepting changes the status and nothing else (never who the request was from)
grant update (status) on public.friendships to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant select, insert, update, delete on public.walk_shares to authenticated;
grant insert on public.reports to authenticated;

-- Profiles: still your own, plus the name of anyone you have a request or friendship with (so a request has a name).
create policy "Read connected profiles"
on public.profiles for select to authenticated
using (private.connected(id, (select auth.uid())));

create policy "See own friendships"
on public.friendships for select to authenticated
using ((select auth.uid()) in (requester, addressee));

create policy "Send a friend request"
on public.friendships for insert to authenticated
with check (
  requester = (select auth.uid())
  and status = 'pending'
  and not private.blocked_between(requester, addressee)
);

create policy "Accept a request sent to you"
on public.friendships for update to authenticated
using (addressee = (select auth.uid()) and status = 'pending')
with check (addressee = (select auth.uid()) and status = 'accepted');

-- decline, cancel and unfriend are all a delete, by either side
create policy "End a request or friendship"
on public.friendships for delete to authenticated
using ((select auth.uid()) in (requester, addressee));

create policy "Manage own blocks"
on public.blocks for all to authenticated
using (blocker = (select auth.uid()))
with check (blocker = (select auth.uid()));

create policy "Manage own shares"
on public.walk_shares for all to authenticated
using (owner = (select auth.uid()))
with check (
  owner = (select auth.uid())
  and (activity_id is null or exists (
    select 1 from public.activities a where a.id = activity_id and a.user_id = (select auth.uid())
  ))
);

create policy "Friends read shares meant for friends"
on public.walk_shares for select to authenticated
using (audience = 'friends' and private.are_friends(owner, (select auth.uid())));

create policy "File a report"
on public.reports for insert to authenticated
with check (reporter = (select auth.uid()));

commit;
