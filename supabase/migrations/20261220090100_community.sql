-- Community: a walk you deliberately make public, seen by anyone with an account, and the page of the person who shared
-- it. Plus "I'd walk this" and comments, on friends' walks too. Needs 20261220090000. NOT APPLIED to production.
--
-- Nothing becomes public by itself: existing shares keep their audience, a new one is 'friends' unless the row says
-- 'public', and even that is refused while the 'community' switch is off. A public walk holds what a friends' share
-- does (title, named places in order, area, minutes, day) plus a caption: no position, no route, no time of day.
-- Public walks are not readable from the table. The only way in is shared_walks(), which returns the columns below.

begin;

-- ---------- the share ----------
alter table public.walk_shares
  add column caption text check (caption is null or char_length(btrim(caption)) between 1 and 280),
  add column public_at timestamptz; -- when it was made public; set here, never by the app
alter table public.walk_shares drop constraint walk_shares_audience_check;
alter table public.walk_shares add constraint walk_shares_audience_check check (audience in ('friends', 'link', 'public'));
create index walk_shares_public_idx on public.walk_shares (public_at desc, id desc) where audience = 'public';

-- exactly { name, placeId, point }, every one a named Google place: a pinned home or a start by GPS has no placeId
create function private.valid_public_stops(stops jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(stops) is distinct from 'array' or jsonb_array_length(stops) not between 1 and 8 then false
    else not exists (
      select 1 from jsonb_array_elements(stops) s
      where not case
        when jsonb_typeof(s) <> 'object' then false
        when s <> jsonb_build_object('name', s -> 'name', 'placeId', s -> 'placeId', 'point', s -> 'point') then false
        when jsonb_typeof(s -> 'name') is distinct from 'string' or jsonb_typeof(s -> 'placeId') is distinct from 'string'
          or jsonb_typeof(s -> 'point') is distinct from 'array' then false
        when char_length(btrim(s ->> 'name')) not between 1 and 80 or char_length(btrim(s ->> 'placeId')) not between 1 and 300 then false
        when jsonb_array_length(s -> 'point') <> 2 then false
        else jsonb_typeof(s -> 'point' -> 0) = 'number' and jsonb_typeof(s -> 'point' -> 1) = 'number'
      end
    )
  end;
$$;

create function private.guard_share()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- the server's clock, so a share can't be dated ahead to sit on top of the feed
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.public_at := null;
    if auth.uid() is not null then new.shared_on := (now() at time zone 'America/New_York')::date; end if;
  else
    new.created_at := old.created_at;
    new.shared_on := old.shared_on;
    new.public_at := old.public_at;
  end if;
  new.caption := nullif(btrim(new.caption), '');
  if new.audience <> 'public' then
    new.public_at := null;
    return new;
  end if;
  if tg_op = 'INSERT' or old.audience <> 'public' then
    if not private.switched_on('community') then
      raise exception 'Sharing with everyone isn’t open yet.' using errcode = 'insufficient_privilege';
    end if;
    if private.is_hidden('person', new.owner) then
      raise exception 'You can’t share with everyone right now.' using errcode = 'insufficient_privilege';
    end if;
    if not exists (select 1 from public.profiles p where p.id = new.owner and p.username is not null) then
      raise exception 'Pick a username first.' using errcode = 'check_violation';
    end if;
    perform private.spend('public share', '1 day', 10);
    new.public_at := now();
  end if;
  if not private.valid_public_stops(new.stops) then
    raise exception 'Only named places can be shared with everyone.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger guard_share before insert or update on public.walk_shares
for each row execute function private.guard_share();

-- ---------- who may see what ----------
create function private.can_see_share(share uuid, who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.walk_shares s
    where s.id = share and who is not null and (
      s.owner = who
      or (not private.is_hidden('share', s.id) and not private.is_hidden('person', s.owner)
        and not private.blocked_between(s.owner, who)
        and (private.are_friends(s.owner, who) or (s.audience = 'public' and private.switched_on('community'))))
    )
  );
$$;

-- someone whose page you may open: a friend or a request between you, or a person with a public walk you can see
create function private.can_see_person(person uuid, who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select who is not null and (person = who or (not private.blocked_between(person, who) and (
    private.connected(person, who)
    or exists (select 1 from public.walk_shares s where s.owner = person and s.audience = 'public' and private.can_see_share(s.id, who)))));
$$;

create function private.can_see_share_photo(path text, who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.walk_shares s where s.photo_path = path and private.can_see_share(s.id, who));
$$;

-- Friends keep reading the table itself, now also a friend's public walk, and never one held back.
drop policy "Friends read shares meant for friends" on public.walk_shares;
create policy "Friends read shares meant for friends"
on public.walk_shares for select to authenticated
using (private.are_friends(owner, (select auth.uid())) and not private.is_hidden('share', id) and not private.is_hidden('person', owner));

drop policy "Owner and friends read share photos" on storage.objects;
create policy "Read photos on shares you can see"
on storage.objects for select to authenticated
using (
  bucket_id = 'share-photos'
  and ((select auth.jwt()) ->> 'is_anonymous')::boolean is not true
  and ((storage.foldername(name))[1] = (select auth.uid())::text or private.can_see_share_photo(name, (select auth.uid())))
);
drop policy "Read connected profile avatars" on storage.objects;
create policy "Read pictures of people you can see"
on storage.objects for select to authenticated
using (
  bucket_id = 'profile-avatars'
  and ((select auth.jwt()) ->> 'is_anonymous')::boolean is not true
  and exists (select 1 from public.profiles p where p.avatar_path = storage.objects.name and private.can_see_person(p.id, (select auth.uid())))
);

-- a link stops working for a walk held back, and works for a public one
create or replace function public.walk_share_by_link(share_id uuid)
returns table (id uuid, title text, area text, stops jsonb, minutes integer)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, s.area, s.stops, s.minutes from public.walk_shares s
  where s.id = share_id and (s.audience = 'link' or (s.audience = 'public' and private.switched_on('community')))
    and not private.is_hidden('share', s.id) and not private.is_hidden('person', s.owner);
$$;

-- ---------- "I'd walk this" and comments ----------
create table public.share_reactions (
  share_id uuid not null references public.walk_shares(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (share_id, user_id)
);
create index share_reactions_user_idx on public.share_reactions (user_id);
create table public.share_comments (
  id uuid primary key default gen_random_uuid(), -- the app sends its own, so a retry after a lost answer is one comment
  share_id uuid not null references public.walk_shares(id) on delete cascade,
  author uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index share_comments_share_idx on public.share_comments (share_id, created_at);
create index share_comments_author_idx on public.share_comments (author);
alter table public.share_reactions enable row level security;
alter table public.share_comments enable row level security;
revoke all on public.share_reactions, public.share_comments from anon, authenticated;
grant select, insert (share_id), delete on public.share_reactions to authenticated;
grant select, insert (id, share_id, body), update (body), delete on public.share_comments to authenticated;

create policy "Accounts only" on public.share_reactions as restrictive for all to authenticated
  using (not private.is_guest()) with check (not private.is_guest());
create policy "Accounts only" on public.share_comments as restrictive for all to authenticated
  using (not private.is_guest()) with check (not private.is_guest());

-- who reacted is nobody else's business: you read your own, everyone gets a count
create policy "Read own reactions" on public.share_reactions for select to authenticated using (user_id = (select auth.uid()));
create policy "React to a walk you can see" on public.share_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_see_share(share_id, (select auth.uid())));
create policy "Take back a reaction" on public.share_reactions for delete to authenticated using (user_id = (select auth.uid()));

create policy "Read comments on a walk you can see" on public.share_comments for select to authenticated
  using (private.can_see_share(share_id, (select auth.uid())) and not private.blocked_between(author, (select auth.uid()))
    and (author = (select auth.uid()) or (not private.is_hidden('comment', id) and not private.is_hidden('person', author))));
create policy "Comment on a walk you can see" on public.share_comments for insert to authenticated
  with check (author = (select auth.uid()) and private.can_see_share(share_id, (select auth.uid())) and not private.is_hidden('person', (select auth.uid())));
create policy "Edit own comment" on public.share_comments for update to authenticated
  using (author = (select auth.uid()))
  with check (author = (select auth.uid()) and private.can_see_share(share_id, (select auth.uid())) and not private.is_hidden('person', (select auth.uid())));
-- the author, or the person whose walk it's on
create policy "Remove a comment" on public.share_comments for delete to authenticated
  using (author = (select auth.uid()) or exists (select 1 from public.walk_shares s where s.id = share_id and s.owner = (select auth.uid())));

create function private.comment_edited()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.body is distinct from old.body then new.edited_at := now(); end if;
  return new;
end;
$$;
create trigger comment_edited before update on public.share_comments for each row execute function private.comment_edited();
create trigger limit_comments_burst before insert on public.share_comments for each row execute function private.limit_writes('comment', '1 minute', '6');
create trigger limit_comments before insert on public.share_comments for each row execute function private.limit_writes('comment', '1 day', '100');
create trigger limit_reactions before insert on public.share_reactions for each row execute function private.limit_writes('reaction', '1 day', '300');

-- ---------- reading ----------
-- scope: 'friends' (theirs and yours), 'community' (public walks), 'person' (one person's, as far as you may see),
-- 'one' (a single walk). Newest first; nothing is ranked by popularity.
create function public.shared_walks(scope text, which uuid default null, before timestamptz default null, before_id uuid default null, size integer default 20)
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
    (select count(*) from public.share_comments c where c.share_id = f.id and not private.is_hidden('comment', c.id)
      and not private.is_hidden('person', c.author) and not private.blocked_between(c.author, f.viewer)),
    f.owner = f.viewer and (private.is_hidden('share', f.id) or private.is_hidden('person', f.owner))
  from found f join public.profiles p on p.id = f.owner
  order by f.sort_at desc, f.id desc;
$$;

create function public.share_talk(share uuid)
returns table (id uuid, author uuid, display_name text, username text, body text, created_at timestamptz, edited boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.author, p.display_name, p.username, c.body, c.created_at, c.edited_at is not null
  from public.share_comments c join public.profiles p on p.id = c.author
  where c.share_id = share and not private.is_guest() and private.can_see_share(share, auth.uid())
    and not private.blocked_between(c.author, auth.uid())
    and (c.author = auth.uid() or (not private.is_hidden('comment', c.id) and not private.is_hidden('person', c.author)))
  order by c.created_at, c.id
  limit 200;
$$;

-- Another person's page: name, username, picture, and what follows from the walks you can already see. Never their
-- history: the counts are of their shares visible to you, so a private walk can't be guessed from them.
create function public.person_page(who uuid)
returns table (id uuid, display_name text, username text, avatar_path text, friend boolean, walks bigint, areas text[])
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.username, p.avatar_path, private.are_friends(p.id, auth.uid()),
    (select count(*) from public.walk_shares s where s.owner = p.id and private.can_see_share(s.id, auth.uid())),
    (select coalesce(array_agg(distinct s.area order by s.area), '{}') from public.walk_shares s
      where s.owner = p.id and s.area is not null and private.can_see_share(s.id, auth.uid()))
  from public.profiles p
  where p.id = who and not private.is_guest() and private.can_see_person(who, auth.uid());
$$;

create function public.community_open() returns boolean language sql stable security definer set search_path = '' as $$ select private.switched_on('community') $$;

revoke all on function private.valid_public_stops(jsonb), private.guard_share(), private.can_see_share(uuid, uuid), private.can_see_person(uuid, uuid),
  private.can_see_share_photo(text, uuid), private.comment_edited(), public.shared_walks(text, uuid, timestamptz, uuid, integer),
  public.share_talk(uuid), public.person_page(uuid), public.community_open() from public, anon, authenticated;
grant execute on function private.can_see_share(uuid, uuid), private.can_see_person(uuid, uuid), private.can_see_share_photo(text, uuid),
  public.shared_walks(text, uuid, timestamptz, uuid, integer), public.share_talk(uuid), public.person_page(uuid), public.community_open() to authenticated;

commit;
