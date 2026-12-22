-- Ways round the social rules found by the release-hardening audit (docs/reviews/2026-12-21-hardening-report.md).
-- Needs the four 20261221 files. Not applied to production yet. Put the app that goes with it live first: it works with
-- the database either way, but an older open tab won't notice someone being taken off a walk until it's reopened.
-- Tests: supabase/tests/hardening.test.mjs.

begin;

-- ---------- comments ----------
-- A comment shows only while the person who wrote it can still see the walk. Blocking someone used to hide their
-- comments from the blocker alone: everyone else went on reading them under that person's walk, where the owner could no
-- longer see or remove them. The same after a public walk was made friends-only, or a friend was unfriended. A walk that's
-- hidden is still its owner's to look after, so they go on seeing what's written under it.
create function private.comment_shows(comment uuid, share uuid, author uuid, who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select author = who or ((private.can_see_share(share, author)
      or exists (select 1 from public.walk_shares s where s.id = share and s.owner = who and (private.is_hidden('share', s.id) or private.is_hidden('person', s.owner))))
    and not private.blocked_between(author, who)
    and not private.is_hidden('comment', comment) and not private.is_hidden('person', author));
$$;
revoke all on function private.comment_shows(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function private.comment_shows(uuid, uuid, uuid, uuid) to authenticated;

-- your own words are always yours to read and take back, also once the walk is closed to you
drop policy "Read comments on a walk you can see" on public.share_comments;
create policy "Read comments on a walk you can see" on public.share_comments for select to authenticated
  using (author = (select auth.uid())
    or (private.can_see_share(share_id, (select auth.uid())) and private.comment_shows(id, share_id, author, (select auth.uid()))));

create or replace function public.share_talk(share uuid)
returns table (id uuid, author uuid, display_name text, username text, body text, created_at timestamptz, edited boolean)
language sql stable security definer set search_path = '' as $$
  select * from (select c.id, c.author, p.display_name, p.username, c.body, c.created_at, c.edited_at is not null
  from public.share_comments c join public.profiles p on p.id = c.author
  where c.share_id = share and not private.is_guest() and private.can_see_share(share, auth.uid())
    and private.comment_shows(c.id, share, c.author, auth.uid())
  order by c.created_at desc, c.id desc
  limit 200) latest
  order by created_at, id;
$$;

-- the same function, with the count following the same rule
create or replace function public.shared_walks(scope text, which uuid default null, before timestamptz default null, before_id uuid default null, size integer default 20)
returns table (id uuid, owner uuid, title text, area text, stops jsonb, minutes integer, shared_on date, photo_path text, caption text,
  audience text, at timestamptz, display_name text, username text, avatar_path text, friend boolean, reactions bigint, reacted boolean, comments bigint, held boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id where auth.uid() is not null and not private.is_guest()),
  found as (
    select s.*, case when scope = 'community' then s.public_at else s.created_at end as sort_at, me.id as viewer
    from public.walk_shares s, me
    where case scope
        when 'community' then s.audience = 'public' and private.switched_on('community')
        when 'friends' then s.owner = me.id or private.are_friends(s.owner, me.id)
        when 'person' then s.owner = which
        when 'one' then s.id = which
        else false end
      and private.can_see_share(s.id, me.id)
      and (before is null or (case when scope = 'community' then s.public_at else s.created_at end, s.id) < (before, coalesce(before_id, s.id)))
    order by sort_at desc, s.id desc
    limit least(greatest(coalesce(size, 20), 1), 30)
  )
  select f.id, f.owner, f.title, f.area, f.stops, f.minutes, f.shared_on, f.photo_path, f.caption,
    case when f.owner = f.viewer then f.audience end, -- how far it went is the owner's to know
    f.sort_at, p.display_name, p.username, p.avatar_path, private.are_friends(f.owner, f.viewer),
    (select count(*) from public.share_reactions r where r.share_id = f.id and not private.blocked_between(r.user_id, f.viewer)),
    exists (select 1 from public.share_reactions r where r.share_id = f.id and r.user_id = f.viewer),
    (select count(*) from public.share_comments c where c.share_id = f.id and private.comment_shows(c.id, f.id, c.author, f.viewer)),
    f.owner = f.viewer and (private.is_hidden('share', f.id) or private.is_hidden('person', f.owner))
  from found f join public.profiles p on p.id = f.owner
  order by f.sort_at desc, f.id desc;
$$;

-- ---------- reports outlive the walk ----------
-- Deleting a reported walk used to blank the report's share_id, which turned it into a report on the person. The walk's
-- own key is kept too (it's a random id): the same walk shared again is the same walk.
alter table public.reports drop constraint reports_share_id_fkey;
alter table public.reports add column source_key text;
update public.reports r set source_key = s.source_key from public.walk_shares s where s.id = r.share_id;

create or replace function private.fill_report()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return new; end if;
  new.reporter := me; new.created_at := now(); new.handled_at := null; new.snapshot := null; new.source_key := null;
  if num_nonnulls(new.share_id, new.comment_id, new.message_id) > 1 then raise exception 'Report one thing at a time.' using errcode = 'check_violation'; end if;
  if new.share_id is not null then
    select jsonb_build_object('title', s.title, 'caption', s.caption, 'stops', s.stops, 'photo', s.photo_path), s.source_key into new.snapshot, new.source_key
      from public.walk_shares s where s.id = new.share_id and s.owner = new.reported_user and private.can_see_share(s.id, me);
  elsif new.comment_id is not null then
    select jsonb_build_object('body', c.body) into new.snapshot
      from public.share_comments c where c.id = new.comment_id and c.author = new.reported_user and private.can_see_share(c.share_id, me);
  elsif new.message_id is not null then
    select jsonb_build_object('body', m.body, 'place', m.place) into new.snapshot
      from public.lobby_messages m where m.id = new.message_id and m.author = new.reported_user and private.lobby_status(m.lobby_id, me) = 'joined';
  elsif private.can_see_person(new.reported_user, me) then
    select jsonb_build_object('name', p.display_name, 'username', p.username) into new.snapshot from public.profiles p where p.id = new.reported_user;
  end if;
  if new.snapshot is null or new.reported_user = me then raise exception 'That can’t be reported.' using errcode = 'check_violation'; end if;
  return new;
end;
$$;

-- a walk taken down before anyone looked is still held back by its key
create or replace function private.note_hidden_share()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'share' then
    select s.owner, s.source_key into new.owner, new.source_key from public.walk_shares s where s.id = new.id;
    if not found then select r.reported_user, r.source_key into new.owner, new.source_key from public.reports r where r.share_id = new.id and r.source_key is not null limit 1; end if;
  end if;
  return new;
end;
$$;

-- ---------- being taken off a walk ----------
-- Lasts until the person who started the walk invites them back. Any other member could re-invite someone the owner had
-- just removed, and they were back in with the plan and the whole conversation.
create table private.lobby_removed (
  lobby_id uuid not null references public.lobbies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (lobby_id, user_id)
);
create index lobby_removed_user_idx on private.lobby_removed (user_id);
revoke all on private.lobby_removed from public, anon, authenticated;

create or replace function public.remove_from_lobby(lobby uuid, member uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if not exists (select 1 from public.lobbies where id = lobby and owner = me) or member = me then
    perform private.lobby_denied('Only the person who started this walk can remove people.');
  end if;
  delete from public.lobby_members where lobby_id = lobby and user_id = member;
  if found then insert into private.lobby_removed (lobby_id, user_id) values (lobby, member) on conflict do nothing; end if;
  update public.lobby_links set token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
    where lobby_id = lobby;
end;
$$;

create or replace function public.invite_to_lobby(lobby uuid, friend uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if private.is_guest() or private.lobby_status(lobby, me) is distinct from 'joined' then
    perform private.lobby_denied('Join to invite people.');
  end if;
  if not private.are_friends(me, friend) then perform private.lobby_denied('You can only invite friends. Share a link instead.'); end if;
  perform 1 from public.lobbies where id = lobby for update; -- one join at a time, so the cap holds
  if private.lobby_status(lobby, friend) is not null then return; end if;
  if (select count(*) from public.lobby_members where lobby_id = lobby) >= 8 then perform private.lobby_refused('This walk is full (8 people).'); end if;
  if private.blocked_in_lobby(lobby, friend) then perform private.lobby_denied('They can''t be added to this walk.'); end if;
  if exists (select 1 from public.lobbies l where l.id = lobby and l.owner = me) then
    delete from private.lobby_removed r where r.lobby_id = lobby and r.user_id = friend;
  elsif exists (select 1 from private.lobby_removed r where r.lobby_id = lobby and r.user_id = friend) then
    perform private.lobby_denied('Only the person who started this walk can add them back.');
  end if;
  insert into public.lobby_members (lobby_id, user_id, status, invited_by) values (lobby, friend, 'invited', me);
end;
$$;

create or replace function public.join_lobby_by_link(link text)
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
  if private.blocked_in_lobby(target, me) then perform private.lobby_denied('You can''t join this walk.'); end if;
  if exists (select 1 from private.lobby_removed r where r.lobby_id = target and r.user_id = me) then
    perform private.lobby_denied('You were taken off this walk. Ask the person who started it.');
  end if;
  if private.lobby_status(target, me) = 'invited' then
    update public.lobby_members set status = 'joined' where lobby_id = target and user_id = me;
    return target;
  end if;
  if (select count(*) from public.lobby_members where lobby_id = target) >= 8 then
    perform private.lobby_refused('This walk is full (8 people).');
  end if;
  insert into public.lobby_members (lobby_id, user_id, status) values (target, me, 'joined');
  return target;
end;
$$;

-- ---------- live updates name nobody ----------
-- Realtime sends the primary key of every deleted row to everyone listening: a delete can't be checked against row level
-- security (supabase.com/docs/guides/realtime/postgres-changes). Here the key was who and which walk, so ending a walk
-- told any listener who had been planning it together. Now it's a number that means something only to the people on it.
alter table public.lobby_members drop constraint lobby_members_pkey;
alter table public.lobby_members add column id uuid not null default gen_random_uuid();
alter table public.lobby_members add primary key (id);
alter table public.lobby_members add constraint lobby_members_one_each unique (lobby_id, user_id);

drop function public.lobby_people(uuid);
create function public.lobby_people(lobby uuid)
returns table (user_id uuid, display_name text, username text, status text, is_owner boolean, can_edit boolean, seat uuid)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.display_name, p.username, m.status, m.user_id = l.owner, m.can_edit, m.id
  from public.lobby_members m
  join public.lobbies l on l.id = m.lobby_id
  join public.profiles p on p.id = m.user_id
  where m.lobby_id = lobby and private.lobby_status(lobby, auth.uid()) is not null
  order by m.created_at;
$$;
revoke all on function public.lobby_people(uuid) from public, anon;
grant execute on function public.lobby_people(uuid) to authenticated;

commit;
