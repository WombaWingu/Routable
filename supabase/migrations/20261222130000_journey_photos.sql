-- Photos taken on the way, kept in the person's account when they ask for it (docs/architecture/photos.md).
-- NOT APPLIED. Needs 20261219190000_profile_items first: a photo is a 'memory' item there, its file is in the private
-- activity-photos bucket under the person's own folder. Tests: supabase/tests/journey-photos.test.mjs.
begin;

-- 1. A photo's file goes with its record, and a walk's photos go with the walk, whichever device did the deleting. SQL
--    can't remove files, so they're queued and the person's own device removes them, as after "Delete my walk history".
create or replace function private.forget_memories()
returns trigger language plpgsql security definer set search_path = '' as $$
declare file text := old.value ->> 'path';
begin
  if old.kind = 'walk' then
    update public.profile_items m set deleted = true, value = null
      where m.user_id = old.user_id and m.kind = 'memory' and not m.deleted and m.value ->> 'walk' = old.key;
  elsif starts_with(file, old.user_id::text || '/') then   -- only ever a file of their own
    insert into public.file_deletions (user_id, bucket, path) values (old.user_id, 'activity-photos', file) on conflict do nothing;
  end if;
  return null;
end $$;
revoke all on function private.forget_memories() from public, anon, authenticated;
drop trigger if exists profile_items_forget_memories on public.profile_items;
create trigger profile_items_forget_memories after update on public.profile_items for each row
  when (new.deleted and not old.deleted and old.kind in ('walk', 'memory')) execute function private.forget_memories();

-- 2. Room for one person: 3,000 files (about 900 MB at 300 KB each). Until now one session could fill the bucket.
create or replace function private.has_photo_room()
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) < 3000 from storage.objects o
    where o.bucket_id = 'activity-photos' and starts_with(o.name, (select auth.uid())::text || '/')
$$;
revoke all on function private.has_photo_room() from public, anon;
grant execute on function private.has_photo_room() to authenticated;
drop policy if exists "Room for more photos" on storage.objects;
create policy "Room for more photos" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'activity-photos' or private.has_photo_room());

commit;
