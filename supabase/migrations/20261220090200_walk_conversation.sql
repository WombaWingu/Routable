-- The conversation on a walk you're planning together: private text, and places suggested as things you can add to the
-- plan. Needs 20261220090000. NOT APPLIED to production.
--
-- Only people who have joined read or write it: an invitation shows the plan, not the talk, and leaving or being
-- removed ends access at once (every read asks lobby_status). As before, clients only read; every write is a function.
-- The person who started the walk can let someone talk and suggest without changing the plan (can_edit).

begin;

alter table public.lobby_members add column can_edit boolean not null default true; -- as it was: everyone who joined can edit

-- "Can only suggest" outlasts the membership row: leaving and coming back by the link doesn't lift it, and neither does
-- being let in by someone it applies to. Only the owner's say does (set_lobby_editing).
create table private.lobby_suggest_only (
  lobby_id uuid not null references public.lobbies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (lobby_id, user_id)
);
revoke all on private.lobby_suggest_only from public, anon, authenticated;
create function private.keep_suggest_only()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.lobby_members m where m.lobby_id = new.lobby_id and m.user_id = new.invited_by and not m.can_edit) then
    insert into private.lobby_suggest_only (lobby_id, user_id) values (new.lobby_id, new.user_id) on conflict do nothing;
  end if;
  if exists (select 1 from private.lobby_suggest_only s where s.lobby_id = new.lobby_id and s.user_id = new.user_id) then new.can_edit := false; end if;
  return new;
end;
$$;
create trigger keep_suggest_only before insert on public.lobby_members for each row execute function private.keep_suggest_only();

-- a plan's places: as before, and now somewhere on the map, with a name of a sane length
create or replace function private.valid_lobby_stops(stops jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select stops = '[]'::jsonb or (private.valid_shared_stops(stops) and jsonb_array_length(stops) <= 5
    and (select count(distinct s ->> 'placeId') from jsonb_array_elements(stops) s) = jsonb_array_length(stops));
$$;

create table public.lobby_messages (
  id uuid primary key, -- the app's own, so sending again after a lost answer is one message
  lobby_id uuid not null references public.lobbies(id) on delete cascade,
  author uuid not null references public.profiles(id) on delete cascade,
  body text check (body is null or char_length(btrim(body)) between 1 and 500),
  place jsonb check (place is null or private.valid_lobby_stops(jsonb_build_array(place))), -- { name, placeId, point }
  status text check (status in ('suggested', 'added', 'declined')),
  decided_by uuid references public.profiles(id) on delete set null,
  removed boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  check ((place is null) = (status is null)),
  check (removed or body is not null or place is not null)
);
create index lobby_messages_lobby_idx on public.lobby_messages (lobby_id, created_at desc);
create index lobby_messages_author_idx on public.lobby_messages (author);
alter table public.lobby_messages enable row level security;
revoke all on public.lobby_messages from anon, authenticated;
grant select on public.lobby_messages to authenticated;

create function private.may_edit_lobby(lobby uuid, who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lobby_members m where m.lobby_id = lobby and m.user_id = who and m.status = 'joined' and m.can_edit);
$$;

create policy "People on the walk read its conversation" on public.lobby_messages for select to authenticated
  using (private.lobby_status(lobby_id, (select auth.uid())) = 'joined'
    and not private.blocked_between(author, (select auth.uid())) -- on someone else's walk too
    and (author = (select auth.uid()) or (not private.is_hidden('message', id) and not private.is_hidden('person', author))));

create function public.send_lobby_message(message uuid, lobby uuid, body text default null, place jsonb default null)
returns public.lobby_messages
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  sent public.lobby_messages;
begin
  if private.lobby_status(lobby, me) is distinct from 'joined' then perform private.lobby_denied('You’re not on this walk any more.'); end if;
  if private.is_hidden('person', me) then perform private.lobby_denied('You can’t send messages right now.'); end if;
  select * into sent from public.lobby_messages m where m.id = message;
  if found then -- sent before, and the answer was lost
    if sent.author <> me or sent.lobby_id <> lobby then perform private.lobby_denied('That message couldn’t be sent.'); end if;
    return sent;
  end if;
  perform private.spend('message', '1 minute', 20);
  perform private.spend('message', '1 day', 500);
  if place is not null then
    -- the same place suggested by two people at once is one suggestion: the lobby row serialises them
    perform 1 from public.lobbies l where l.id = lobby for update;
    if exists (select 1 from public.lobbies l, jsonb_array_elements(l.stops) s where l.id = lobby and s ->> 'placeId' = send_lobby_message.place ->> 'placeId') then
      perform private.lobby_refused('That place is already in the walk.');
    end if;
    select * into sent from public.lobby_messages m where m.lobby_id = lobby and m.status = 'suggested' and not m.removed
      and m.place ->> 'placeId' = send_lobby_message.place ->> 'placeId' limit 1;
    if found then return sent; end if;
  end if;
  insert into public.lobby_messages (id, lobby_id, author, body, place, status)
    values (message, lobby, me, nullif(btrim(send_lobby_message.body), ''), send_lobby_message.place, case when send_lobby_message.place is not null then 'suggested' end)
    returning * into sent;
  return sent;
end;
$$;

-- Add a suggested place to the end of the plan, or say no. The lobby row is locked, so two people adding at once both
-- land, one after the other, and nobody's edit is lost: the plan's version moves on like any other edit.
-- Returns { applied, lobby }: applied false when someone had already decided.
create function public.decide_lobby_place(message uuid, add_it boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  asked public.lobby_messages;
  plan public.lobbies;
begin
  select * into asked from public.lobby_messages m where m.id = message;
  if not found or private.lobby_status(asked.lobby_id, me) is distinct from 'joined' then perform private.lobby_denied('You’re not on this walk any more.'); end if;
  select * into plan from public.lobbies l where l.id = asked.lobby_id for update;
  select * into asked from public.lobby_messages m where m.id = message for update; -- as it is now that we hold the plan
  if not private.may_edit_lobby(asked.lobby_id, me) and not (asked.author = me and not add_it) then
    perform private.lobby_denied('Only people who can change this walk can add places.');
  end if;
  if asked.status is distinct from 'suggested' or asked.removed then return jsonb_build_object('applied', false, 'lobby', to_jsonb(plan)); end if;
  if add_it and not exists (select 1 from jsonb_array_elements(plan.stops) s where s ->> 'placeId' = asked.place ->> 'placeId') then
    if jsonb_array_length(plan.stops) >= 5 then perform private.lobby_refused('This walk has five stops. Take one out first.'); end if;
    update public.lobbies l set stops = l.stops || jsonb_build_array(asked.place), version = l.version + 1, updated_by = me, updated_at = now()
      where l.id = plan.id returning * into plan;
  end if;
  update public.lobby_messages m set status = case when add_it then 'added' else 'declined' end, decided_by = me where m.id = message;
  return jsonb_build_object('applied', true, 'lobby', to_jsonb(plan));
end;
$$;

-- Take back what you said, also after leaving. The line stays, empty, so the conversation still makes sense.
create function public.remove_lobby_message(message uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.lobby_messages m set removed = true, body = null, place = null, status = null
    where m.id = message and m.author = auth.uid();
  if not found then perform private.lobby_denied('You can only remove your own messages.'); end if;
end;
$$;

-- Owner only: may this person change the plan, or only talk and suggest?
create function public.set_lobby_editing(lobby uuid, member uuid, allowed boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.lobbies l where l.id = lobby and l.owner = auth.uid()) or member = auth.uid() then
    perform private.lobby_denied('Only the person who started this walk can change that.');
  end if;
  update public.lobby_members m set can_edit = allowed where m.lobby_id = lobby and m.user_id = member;
  if allowed then delete from private.lobby_suggest_only s where s.lobby_id = lobby and s.user_id = member;
  elsif found then insert into private.lobby_suggest_only (lobby_id, user_id) values (lobby, member) on conflict do nothing; end if;
end;
$$;

-- who's in it, now with who may change the plan (a new column means a new function)
drop function public.lobby_people(uuid);
create function public.lobby_people(lobby uuid)
returns table (user_id uuid, display_name text, username text, status text, is_owner boolean, can_edit boolean)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.display_name, p.username, m.status, m.user_id = l.owner, m.can_edit
  from public.lobby_members m
  join public.lobbies l on l.id = m.lobby_id
  join public.profiles p on p.id = m.user_id
  where m.lobby_id = lobby and private.lobby_status(lobby, auth.uid()) is not null
  order by m.created_at;
$$;

-- the plan itself: the same function, now also asking can_edit
create or replace function public.edit_lobby(lobby uuid, expected_version integer, title text, plan_date date, stops jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  saved public.lobbies;
begin
  if private.lobby_status(lobby, me) is distinct from 'joined' then perform private.lobby_denied('Join to change this walk.'); end if;
  if not private.may_edit_lobby(lobby, me) then perform private.lobby_denied('You can suggest places here. The person who started this walk decides what goes in.'); end if;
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

revoke all on function private.keep_suggest_only(), private.may_edit_lobby(uuid, uuid), public.send_lobby_message(uuid, uuid, text, jsonb), public.decide_lobby_place(uuid, boolean),
  public.remove_lobby_message(uuid), public.set_lobby_editing(uuid, uuid, boolean), public.lobby_people(uuid) from public, anon, authenticated;
grant execute on function private.may_edit_lobby(uuid, uuid), public.send_lobby_message(uuid, uuid, text, jsonb), public.decide_lobby_place(uuid, boolean),
  public.remove_lobby_message(uuid), public.set_lobby_editing(uuid, uuid, boolean), public.lobby_people(uuid) to authenticated;

-- live, to whoever the policy above lets read
alter publication supabase_realtime add table public.lobby_messages;

commit;
