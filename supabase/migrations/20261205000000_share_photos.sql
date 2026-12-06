-- One photo on a shared walk, chosen by its owner (CEO review 2026-12-04, decision D2).
--
-- The photo is a fresh copy, never the private original: the app re-draws it on a canvas, which drops EXIF (GPS, time,
-- camera), caps it at 1200 px and uploads it to its own private bucket at <owner>/<share id>/<file>.jpg. Friends read it
-- only through short-lived signed URLs, and only while the share exists and they are friends without a block either
-- way; stop sharing (or block, or unfriend) and new URLs stop being issued. The private activity-photos bucket is
-- unchanged and stays owner-only.

begin;

alter table public.walk_shares
  add column photo_path text check (
    photo_path is null or (
      char_length(photo_path) <= 200
      and photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.jpg$'
      and split_part(photo_path, '/', 1) = owner::text
      and split_part(photo_path, '/', 2) = id::text
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('share-photos', 'share-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- upload and remove: only into your own folder, only under one of your own shares, never from a guest session
create policy "Upload own share photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'share-photos'
  and ((select auth.jwt()) ->> 'is_anonymous')::boolean is not true
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.walk_shares s
    where s.id::text = (storage.foldername(name))[2] and s.owner = (select auth.uid())
  )
);

create policy "Delete own share photos"
on storage.objects for delete to authenticated
using (bucket_id = 'share-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- read (which is what signing a URL needs): the owner, or a friend while the share still points at this exact file
create policy "Owner and friends read share photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'share-photos'
  and ((select auth.jwt()) ->> 'is_anonymous')::boolean is not true
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1 from public.walk_shares s
      where s.photo_path = name and s.audience = 'friends' and private.are_friends(s.owner, (select auth.uid()))
    )
  )
);

create index walk_shares_photo_path_idx on public.walk_shares (photo_path) where photo_path is not null;

commit;
