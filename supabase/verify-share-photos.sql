-- Role checks for share photos (supabase/migrations/20261205000000_share_photos.sql). It creates throwaway users, so run
-- it on a branch or a local stack, or (as on 2026-12-05) on the live project with the migration pasted in front, all
-- inside this one transaction: everything is rolled back at the end, and an error aborts it with nothing saved.
-- Each check raises an error on failure; reaching the final notice means every role saw exactly what it should.
--
-- Roles: owner, accepted friend, pending friend, stranger (signed in), blocked friend, guest (anonymous session).
-- "Sees" means a select on storage.objects, which is what signing a URL needs.

begin;

do $$
declare
  owner_id    uuid := gen_random_uuid();
  friend_id   uuid := gen_random_uuid();
  pending_id  uuid := gen_random_uuid();
  stranger_id uuid := gen_random_uuid();
  blocked_id  uuid := gen_random_uuid();
  guest_id    uuid := gen_random_uuid();
  share_id    uuid := gen_random_uuid();
  path        text;
  seen        int;
  who         record;
begin
  insert into auth.users (id, email, is_anonymous) values
    (owner_id, 'owner@test.example', false), (friend_id, 'friend@test.example', false),
    (pending_id, 'pending@test.example', false), (stranger_id, 'stranger@test.example', false),
    (blocked_id, 'blocked@test.example', false), (guest_id, null, true);

  insert into public.friendships (requester, addressee, status) values
    (owner_id, friend_id, 'accepted'), (owner_id, pending_id, 'pending'), (owner_id, blocked_id, 'accepted');
  insert into public.blocks (blocker, blocked) values (owner_id, blocked_id); -- the trigger also ends that friendship

  path := owner_id || '/' || share_id || '/' || gen_random_uuid() || '.jpg';
  insert into public.walk_shares (id, owner, source_key, title, stops)
    values (share_id, owner_id, 'test-run', 'Test walk', '[{"name":"Mike''s Pastry","placeId":"p1","point":[42.36,-71.05]}]');
  update public.walk_shares set photo_path = path where id = share_id;
  insert into storage.objects (bucket_id, name, owner) values ('share-photos', path, owner_id);

  -- who sees the photo while it's shared
  for who in select * from (values
    (owner_id, false, 1), (friend_id, false, 1), (pending_id, false, 0),
    (stranger_id, false, 0), (blocked_id, false, 0), (guest_id, true, 0)) as t(id, anon, expected)
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', who.id, 'role', 'authenticated', 'is_anonymous', who.anon)::text, true);
    set local role authenticated;
    select count(*) into seen from storage.objects where bucket_id = 'share-photos' and name = path;
    reset role;
    if seen <> who.expected then
      raise exception 'share photo: % saw % object(s), expected %', who.id, seen, who.expected;
    end if;
  end loop;

  -- a friend can't upload into the owner's folder, nor into their own folder under someone else's share
  perform set_config('request.jwt.claims', json_build_object('sub', friend_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  begin
    insert into storage.objects (bucket_id, name, owner) values ('share-photos', owner_id || '/' || share_id || '/x.jpg', friend_id);
    raise exception 'share photo: a friend uploaded into the owner''s folder';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name, owner) values ('share-photos', friend_id || '/' || share_id || '/x.jpg', friend_id);
    raise exception 'share photo: a friend uploaded under the owner''s share';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- stop sharing: the friend loses access at once
  delete from public.walk_shares where id = share_id;
  perform set_config('request.jwt.claims', json_build_object('sub', friend_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  select count(*) into seen from storage.objects where bucket_id = 'share-photos' and name = path;
  reset role;
  if seen <> 0 then raise exception 'share photo: still readable by a friend after stop sharing'; end if;

  raise notice 'share photos: every role check passed';
end $$;

rollback;
