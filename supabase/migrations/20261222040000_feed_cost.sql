-- The Feed's queries on a filled database. Who may see what doesn't change; supabase/tests/feed-cost.test.mjs holds the
-- rule below to the helpers it used to be written with.
-- Apply after 20261222020000_social_safety.sql, whose shared_walks this replaces. The app needs no change.
begin;

-- Asked for every row of a list, every comment and every photo. The same rule as before in one query: each nested helper
-- costs a function call with its own settings, and there were six.
create or replace function private.can_see_share(share uuid, who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.walk_shares s
    where s.id = share and who is not null and (
      s.owner = who
      or (not exists (select 1 from private.hidden_content h where (h.kind = 'share' and h.id = s.id) or (h.kind = 'person' and h.id = s.owner))
        and not exists (select 1 from public.blocks b where (b.blocker = s.owner and b.blocked = who) or (b.blocker = who and b.blocked = s.owner))
        and ((s.audience = 'public' and exists (select 1 from private.app_switches a where a.name = 'community' and a.is_on))
          or exists (select 1 from public.friendships f where f.status = 'accepted'
            and ((f.requester = s.owner and f.addressee = who) or (f.requester = who and f.addressee = s.owner)))))
    )
  );
$$;

create or replace function private.comment_shows(comment uuid, share uuid, author uuid, who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select author = who or ((private.can_see_share(share, author)
      or exists (select 1 from public.walk_shares s join private.hidden_content h on (h.kind = 'share' and h.id = s.id) or (h.kind = 'person' and h.id = s.owner)
        where s.id = share and s.owner = who))
    and not exists (select 1 from private.hidden_content h where (h.kind = 'comment' and h.id = comment) or (h.kind = 'person' and h.id = author))
    and not exists (select 1 from public.blocks b where (b.blocker = author and b.blocked = who) or (b.blocker = who and b.blocked = author)));
$$;

-- One arm for each list, so each reads its own index in order and stops at a page. As one query it checked every walk there is.
create or replace function public.shared_walks(scope text, which uuid default null, before timestamptz default null, before_id uuid default null, size integer default 20)
returns table (id uuid, owner uuid, title text, area text, stops jsonb, minutes integer, shared_on date, photo_path text, caption text,
  audience text, at timestamptz, display_name text, username text, avatar_path text, friend boolean, reactions bigint, reacted boolean, comments bigint, held boolean)
language sql stable security definer set search_path = '' as $$
  with me as (
    select auth.uid() as id, least(greatest(coalesce(size, 20), 1), 30) as size,
      coalesce(before, 'infinity') as before, coalesce(before_id, '00000000-0000-0000-0000-000000000000') as before_id
    where auth.uid() is not null and not private.is_guest()
  ),
  found as (
    (select s.*, s.public_at as sort_at from public.walk_shares s
      where scope = 'community' and private.switched_on('community') and s.audience = 'public'
        and (s.public_at, s.id) < ((select me.before from me), (select me.before_id from me))
        and private.can_see_share(s.id, (select me.id from me))
      order by s.public_at desc, s.id desc limit (select me.size from me))
    union all
    (select s.*, s.created_at from public.walk_shares s
      where scope = 'friends'
        and (s.owner = (select me.id from me) or s.owner in (
          select case when f.requester = me.id then f.addressee else f.requester end
          from public.friendships f, me where f.status = 'accepted' and me.id in (f.requester, f.addressee)))
        and (s.created_at, s.id) < ((select me.before from me), (select me.before_id from me))
        and private.can_see_share(s.id, (select me.id from me))
      order by s.created_at desc, s.id desc limit (select me.size from me))
    union all
    (select s.*, s.created_at from public.walk_shares s
      where scope = 'person' and s.owner = which
        and (s.created_at, s.id) < ((select me.before from me), (select me.before_id from me))
        and private.can_see_share(s.id, (select me.id from me))
      order by s.created_at desc, s.id desc limit (select me.size from me))
    union all
    (select s.*, s.created_at from public.walk_shares s
      where scope = 'one' and s.id = which and private.can_see_share(s.id, (select me.id from me)))
  )
  select f.id, f.owner, f.title, f.area, f.stops, f.minutes, f.shared_on, f.photo_path, f.caption,
    case when f.owner = me.id then f.audience end, -- how far it went is the owner's to know
    f.sort_at, p.display_name, p.username, p.avatar_path, private.are_friends(f.owner, me.id),
    (select count(*) from public.share_reactions r where r.share_id = f.id and not private.blocked_between(r.user_id, me.id)),
    exists (select 1 from public.share_reactions r where r.share_id = f.id and r.user_id = me.id),
    (select count(*) from public.share_comments c where c.share_id = f.id and private.comment_shows(c.id, f.id, c.author, me.id)),
    f.owner = me.id and (private.is_hidden('share', f.id) or private.is_hidden('person', f.owner))
  from me, found f join public.profiles p on p.id = f.owner
  order by f.sort_at desc, f.id desc;
$$;

commit;
