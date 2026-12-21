-- Friends (and anyone you have a request with) see each other's profile picture in the Feed and Find friends.
-- Only the picture a profile currently uses, and only for people private.connected() already lets you read:
-- not blocked either way. Old uploads and strangers' pictures stay private.
drop policy if exists "Read connected profile avatars" on storage.objects;
create policy "Read connected profile avatars"
on storage.objects for select to authenticated
using (
  bucket_id = 'profile-avatars'
  and exists (
    select 1 from public.profiles p
    where p.avatar_path = storage.objects.name
      and private.connected(p.id, (select auth.uid()))
  )
);
