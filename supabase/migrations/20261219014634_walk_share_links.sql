-- Walks shared by link (addendum §1): anyone with the link sees one walk, signed in or not, without an account.
--
-- What a link shows: the title, the named public stops in order, the area and about how long it takes. Never who shared
-- it, the day, a photo, a position of the sharer or anything from their history. The table stays closed to anon: the
-- only way in is walk_share_by_link(id), which returns one row for an id you already hold, so links can't be listed or
-- guessed (ids are random uuids). Revoking is the existing "stop sharing": the row is deleted and the link 404s at once.

begin;

alter table public.walk_shares drop constraint if exists walk_shares_audience_check;
alter table public.walk_shares add constraint walk_shares_audience_check check (audience in ('friends', 'link'));

-- A link share is also shown to friends, like a friends share.
drop policy if exists "Friends read shares meant for friends" on public.walk_shares;
create policy "Friends read shares meant for friends"
on public.walk_shares for select to authenticated
using (audience in ('friends', 'link') and private.are_friends(owner, (select auth.uid())));

-- Friends keep seeing the photo on a link share (the link itself never shows photos).
drop policy if exists "Owner and friends read share photos" on storage.objects;
create policy "Owner and friends read share photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'share-photos'
  and ((select auth.jwt()) ->> 'is_anonymous')::boolean is not true
  and ((storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.walk_shares s
      where s.photo_path = objects.name and s.audience in ('friends', 'link') and private.are_friends(s.owner, (select auth.uid()))))
);

create or replace function public.walk_share_by_link(share_id uuid)
returns table (id uuid, title text, area text, stops jsonb, minutes integer)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, s.area, s.stops, s.minutes from public.walk_shares s
  where s.id = share_id and s.audience = 'link';
$$;
revoke all on function public.walk_share_by_link(uuid) from public;
grant execute on function public.walk_share_by_link(uuid) to anon, authenticated;

commit;
