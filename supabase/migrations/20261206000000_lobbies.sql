-- Plan together: a lobby is one walk that several people edit before they go (docs/designs/group-lobby.md).
--
-- Clients only read these tables. Every write goes through a security definer function below, so each rule lives in
-- one place: who may edit, invite, join by link, leave or remove, and the member cap. Friends are invited directly
-- (accounts only, accepted friends only); anyone else, guests included, joins by a link the owner turns on. The link's
-- token sits in its own table that only the owner can read, so a member can't pull it out and pass it on.
-- Stops are named Google places only ({ name, placeId, point }), the same shape and rule as walk_shares.

begin;

-- ---------- stop shape: exactly { name, placeId, point: [lat, lng] }, at most 5, no repeats ----------
create function private.valid_lobby_stops(stops jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(stops) is distinct from 'array' or jsonb_array_length(stops) > 5 then false
    else not exists (
      select 1 from jsonb_array_elements(stops) s
      where not case
        when jsonb_typeof(s) <> 'object' then false
        when s <> jsonb_build_object('name', s -> 'name', 'placeId', s -> 'placeId', 'point', s -> 'point') then false
        when jsonb_typeof(s -> 'name') is distinct from 'string'
          or jsonb_typeof(s -> 'placeId') is distinct from 'string'
          or jsonb_typeof(s -> 'point') is distinct from 'array' then false
        when char_length(btrim(s ->> 'name')) not between 1 and 80
          or char_length(s ->> 'placeId') not between 1 and 300 then false
        when jsonb_array_length(s -> 'point') <> 2 then false
        else jsonb_typeof(s -> 'point' -> 0) = 'number' and jsonb_typeof(s -> 'point' -> 1) = 'number'
      end
    ) and (select count(distinct s ->> 'placeId') from jsonb_array_elements(stops) s) = jsonb_array_length(stops)
  end;
$$;

-- ---------- tables ----------
create table public.lobbies (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  plan_date date,
  stops jsonb not null default '[]' check (private.valid_lobby_stops(stops)),
  version integer not null default 1,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index lobbies_owner_idx on public.lobbies (owner);

create table public.lobby_members (
  lobby_id uuid not null references public.lobbies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'joined')),
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (lobby_id, user_id)
);
create index lobby_members_user_idx on public.lobby_members (user_id);

-- one link per lobby; no row = link invites off
create table public.lobby_links (
  lobby_id uuid primary key references public.lobbies(id) on delete cascade,
  token text not null unique check (char_length(token) >= 32),
  expires_at timestamptz not null
);

-- ---------- helpers ----------
create function private.lobby_status(lobby uuid, who uuid)
returns text language sql stable security definer set search_path = '' as $$
  select status from public.lobby_members where lobby_id = lobby and user_id = who;
$$;

-- someone already in the lobby (invited or joined) has blocked `who`, or been blocked by them
create function private.blocked_in_lobby(lobby uuid, who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lobby_members m
    where m.lobby_id = lobby and m.user_id <> who and private.blocked_between(m.user_id, who)
  );
$$;

create function private.is_guest()
returns boolean language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;

create function private.lobby_denied(message text)
returns void language plpgsql set search_path = '' as $$
begin
  raise exception '%', message using errcode = 'insufficient_privilege';
end;
$$;

create function private.lobby_refused(message text)
returns void language plpgsql set search_path = '' as $$
begin
  raise exception '%', message using errcode = 'check_violation';
end;
$$;

revoke all on function private.valid_lobby_stops(jsonb), private.lobby_status(uuid, uuid),
  private.blocked_in_lobby(uuid, uuid), private.is_guest(), private.lobby_denied(text), private.lobby_refused(text)
  from public, anon;
grant execute on function private.valid_lobby_stops(jsonb), private.lobby_status(uuid, uuid),
  private.blocked_in_lobby(uuid, uuid), private.is_guest(), private.lobby_denied(text), private.lobby_refused(text)
  to authenticated;

-- ---------- reading ----------
alter table public.lobbies enable row level security;
alter table public.lobby_members enable row level security;
alter table public.lobby_links enable row level security;

grant select on public.lobbies, public.lobby_members, public.lobby_links to authenticated;

-- invited people see the lobby too, so they can decide whether to join
create policy "Members and invitees read the lobby"
on public.lobbies for select to authenticated
using (private.lobby_status(id, (select auth.uid())) is not null);

create policy "Members and invitees read who's in it"
on public.lobby_members for select to authenticated
using (private.lobby_status(lobby_id, (select auth.uid())) is not null);

create policy "Only the owner reads the link"
on public.lobby_links for select to authenticated
using (exists (select 1 from public.lobbies l where l.id = lobby_id and l.owner = (select auth.uid())));

-- Names of the people in a lobby, and nothing else about them (no avatar, no shares, no friend list).
create function public.lobby_people(lobby uuid)
returns table (user_id uuid, display_name text, username text, status text, is_owner boolean)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.display_name, p.username, m.status, m.user_id = l.owner
  from public.lobby_members m
  join public.lobbies l on l.id = m.lobby_id
  join public.profiles p on p.id = m.user_id
  where m.lobby_id = lobby and private.lobby_status(lobby, auth.uid()) is not null
  order by m.created_at;
$$;

-- ---------- writing ----------
create function public.create_lobby(title text, plan_date date, stops jsonb)
returns public.lobbies
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  made public.lobbies;
begin
  if me is null or private.is_guest() then perform private.lobby_denied('Sign in to start planning with friends.'); end if;
  if (select count(*) from public.lobbies where owner = me) >= 20 then
    perform private.lobby_refused('You have 20 plans going. Leave one to start another.');
  end if;
  insert into public.lobbies (owner, title, plan_date, stops, updated_by)
    values (me, btrim(title), plan_date, coalesce(stops, '[]'), me)
    returning * into made;
  insert into public.lobby_members (lobby_id, user_id, status, invited_by) values (made.id, me, 'joined', me);
  return made;
end;
$$;

-- Saves the whole plan if nobody changed it since `expected_version`. Returns { applied, lobby }: when applied is
-- false, lobby is the current plan, so the app can show the other person's change instead of overwriting it.
create function public.edit_lobby(lobby uuid, expected_version integer, title text, plan_date date, stops jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  saved public.lobbies;
begin
  if private.lobby_status(lobby, me) is distinct from 'joined' then perform private.lobby_denied('Join the plan to change it.'); end if;
  update public.lobbies l
    set title = btrim(edit_lobby.title), plan_date = edit_lobby.plan_date, stops = coalesce(edit_lobby.stops, '[]'),
        version = l.version + 1, updated_by = me, updated_at = now()
    where l.id = lobby and l.version = expected_version
    returning * into saved;
  if found then return jsonb_build_object('applied', true, 'lobby', to_jsonb(saved)); end if;
  select * into saved from public.lobbies where id = lobby;
  return jsonb_build_object('applied', false, 'lobby', to_jsonb(saved));
end;
$$;

create function public.invite_to_lobby(lobby uuid, friend uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if private.is_guest() or private.lobby_status(lobby, me) is distinct from 'joined' then
    perform private.lobby_denied('Join the plan to invite people.');
  end if;
  if not private.are_friends(me, friend) then perform private.lobby_denied('You can only invite friends. Share a link instead.'); end if;
  perform 1 from public.lobbies where id = lobby for update; -- one join at a time, so the cap holds
  if private.lobby_status(lobby, friend) is not null then return; end if;
  if (select count(*) from public.lobby_members where lobby_id = lobby) >= 8 then perform private.lobby_refused('This plan is full (8 people).'); end if;
  if private.blocked_in_lobby(lobby, friend) then perform private.lobby_denied('They can''t be added to this plan.'); end if;
  insert into public.lobby_members (lobby_id, user_id, status, invited_by) values (lobby, friend, 'invited', me);
end;
$$;

create function public.accept_lobby_invite(lobby uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if private.lobby_status(lobby, me) is distinct from 'invited' then perform private.lobby_denied('There''s no invite to accept.'); end if;
  if private.blocked_in_lobby(lobby, me) then perform private.lobby_denied('You can''t join this plan.'); end if;
  update public.lobby_members set status = 'joined' where lobby_id = lobby and user_id = me;
end;
$$;

-- Decline, leave, or (for the owner) end the plan for everyone.
create function public.leave_lobby(lobby uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if exists (select 1 from public.lobbies where id = lobby and owner = me) then
    delete from public.lobbies where id = lobby;
  else
    delete from public.lobby_members where lobby_id = lobby and user_id = me;
  end if;
end;
$$;

-- Owner only. A link that's on gets a new token, so the removed person's copy stops working.
create function public.remove_from_lobby(lobby uuid, member uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if not exists (select 1 from public.lobbies where id = lobby and owner = me) or member = me then
    perform private.lobby_denied('Only the person who started the plan can remove people.');
  end if;
  delete from public.lobby_members where lobby_id = lobby and user_id = member;
  update public.lobby_links set token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
    where lobby_id = lobby;
end;
$$;

-- Owner only. enabled = true makes a new link (any old one stops working) that lasts 7 days; false turns it off.
create function public.set_lobby_link(lobby uuid, enabled boolean)
returns table (token text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if not exists (select 1 from public.lobbies where id = lobby and owner = me) then
    perform private.lobby_denied('Only the person who started the plan can share a link.');
  end if;
  if not enabled then
    delete from public.lobby_links where lobby_id = lobby;
    return;
  end if;
  return query
    insert into public.lobby_links as k (lobby_id, token, expires_at)
      values (lobby, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), now() + interval '7 days')
    on conflict (lobby_id) do update set token = excluded.token, expires_at = excluded.expires_at
    returning k.token, k.expires_at;
end;
$$;

-- What a link shows before you join: the title, who started it, how many are in. No stops, nobody else's name.
create function public.lobby_preview(link text)
returns table (lobby_id uuid, title text, owner_name text, people integer)
language sql stable security definer set search_path = '' as $$
  select l.id, l.title, coalesce(nullif(btrim(p.display_name), ''), p.username, 'Someone'),
    (select count(*)::integer from public.lobby_members m where m.lobby_id = l.id and m.status = 'joined')
  from public.lobby_links k
  join public.lobbies l on l.id = k.lobby_id
  join public.profiles p on p.id = l.owner
  where auth.uid() is not null and k.token = link and k.expires_at > now();
$$;

-- Guests can join by link. Returns the lobby id.
create function public.join_lobby_by_link(link text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  target uuid;
begin
  if me is null then perform private.lobby_denied('Sign in to join.'); end if;
  select k.lobby_id into target from public.lobby_links k where k.token = link and k.expires_at > now();
  if target is null then perform private.lobby_refused('This link has expired or was turned off. Ask for a new one.'); end if;
  perform 1 from public.lobbies where id = target for update; -- one join at a time, so the cap holds
  if private.lobby_status(target, me) = 'joined' then return target; end if;
  if private.blocked_in_lobby(target, me) then perform private.lobby_denied('You can''t join this plan.'); end if;
  if private.lobby_status(target, me) = 'invited' then
    update public.lobby_members set status = 'joined' where lobby_id = target and user_id = me;
    return target;
  end if;
  if (select count(*) from public.lobby_members where lobby_id = target) >= 8 then
    perform private.lobby_refused('This plan is full (8 people).');
  end if;
  insert into public.lobby_members (lobby_id, user_id, status) values (target, me, 'joined');
  return target;
end;
$$;

revoke all on function public.lobby_people(uuid), public.create_lobby(text, date, jsonb),
  public.edit_lobby(uuid, integer, text, date, jsonb), public.invite_to_lobby(uuid, uuid),
  public.accept_lobby_invite(uuid), public.leave_lobby(uuid), public.remove_from_lobby(uuid, uuid),
  public.set_lobby_link(uuid, boolean), public.lobby_preview(text), public.join_lobby_by_link(text)
  from public, anon;
grant execute on function public.lobby_people(uuid), public.create_lobby(text, date, jsonb),
  public.edit_lobby(uuid, integer, text, date, jsonb), public.invite_to_lobby(uuid, uuid),
  public.accept_lobby_invite(uuid), public.leave_lobby(uuid), public.remove_from_lobby(uuid, uuid),
  public.set_lobby_link(uuid, boolean), public.lobby_preview(text), public.join_lobby_by_link(text)
  to authenticated;

-- ---------- blocking someone you're planning with ----------
-- In a lobby you started, the person you block leaves it. In anyone else's, you leave it. Either way the two of you
-- stop sharing a plan, and the owner keeps theirs.
create function private.leave_lobbies_on_block()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- the one who leaves is the blocked person in the blocker's own lobby, the blocker everywhere else,
  -- and only where the other one is in that lobby too
  delete from public.lobby_members m
  using public.lobbies l
  where l.id = m.lobby_id
    and m.user_id = case when l.owner = new.blocker then new.blocked else new.blocker end
    and exists (
      select 1 from public.lobby_members o
      where o.lobby_id = m.lobby_id
        and o.user_id = case when l.owner = new.blocker then new.blocker else new.blocked end
    );
  return new;
end;
$$;
revoke all on function private.leave_lobbies_on_block() from public, anon, authenticated;
create trigger leave_lobbies_on_block after insert on public.blocks
for each row execute function private.leave_lobbies_on_block();

-- ---------- live updates ----------
-- Realtime checks the select policies above for each subscriber. lobby_links is left out on purpose.
alter publication supabase_realtime add table public.lobbies, public.lobby_members;

commit;
