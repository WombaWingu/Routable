-- Role checks for lobbies (supabase/migrations/20261206000000_lobbies.sql). It creates throwaway users, so run it on a
-- branch or a local stack, or on the live project with the migration pasted in front, all inside this one
-- transaction: everything is rolled back at the end, and an error aborts it with nothing saved.
-- Each check raises an error on failure; reaching the final notice means every rule held.
-- Passed on the live project on 2026-12-06, migration pasted in front, rolled back. Through a tool that hides
-- notices (the Supabase MCP), swap the final notice for a raise exception so a pass is visible.
--
-- People: owner, friend and friend2 (accepted friends of the owner), pal (a friend the owner later blocks), stranger
-- (signed in, not a friend), guest (anonymous), and six filler accounts to fill the lobby to 8.

begin;

do $$
declare
  owner_id    uuid := gen_random_uuid();
  friend_id   uuid := gen_random_uuid();
  friend2_id  uuid := gen_random_uuid();
  pal_id      uuid := gen_random_uuid();
  stranger_id uuid := gen_random_uuid();
  guest_id    uuid := gen_random_uuid();
  fillers     uuid[] := array[gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
                              gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  filler      uuid;
  lid         uuid;
  link        text;
  old_link    text;
  result      jsonb;
  seen        int;
  stops_ok    jsonb := '[{"name":"Mike''s Pastry","placeId":"p1","point":[42.364,-71.054]},
                         {"name":"Modern Pastry","placeId":"p2","point":[42.363,-71.055]}]';
begin
  insert into auth.users (id, email, is_anonymous) values
    (owner_id, 'owner@test.example', false), (friend_id, 'friend@test.example', false),
    (friend2_id, 'friend2@test.example', false), (pal_id, 'pal@test.example', false),
    (stranger_id, 'stranger@test.example', false), (guest_id, null, true);
  insert into auth.users (id, email, is_anonymous) select f, f || '@test.example', false from unnest(fillers) f;
  insert into public.friendships (requester, addressee, status) values
    (owner_id, friend_id, 'accepted'), (owner_id, friend2_id, 'accepted'), (owner_id, pal_id, 'accepted'),
    (friend_id, friend2_id, 'accepted');

  -- ---------- a guest can't start a plan ----------
  perform set_config('request.jwt.claims', json_build_object('sub', guest_id, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  set local role authenticated;
  begin
    perform public.create_lobby('Guest plan', null, '[]');
    raise exception 'lobby: a guest started a plan';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- ---------- the owner starts one; nobody writes to the tables directly ----------
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  select id into lid from public.create_lobby('Saturday in the North End', current_date + 6, stops_ok);
  begin
    insert into public.lobbies (owner, title) values (owner_id, 'Sneaky');
    raise exception 'lobby: a direct insert into lobbies worked';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.lobbies set title = 'Sneaky' where id = lid;
    raise exception 'lobby: a direct update of lobbies worked';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.lobby_members (lobby_id, user_id, status) values (lid, stranger_id, 'joined');
    raise exception 'lobby: a direct insert into lobby_members worked';
  exception when insufficient_privilege then null;
  end;

  -- ---------- bad stop shapes are refused ----------
  begin
    perform public.edit_lobby(lid, 1, 'x', null, '[{"name":"Home","point":[42.3,-71.0]}]');
    raise exception 'lobby: a stop without a placeId was saved';
  exception when check_violation then null;
  end;
  begin
    perform public.edit_lobby(lid, 1, 'x', null, '[{"name":"A","placeId":"p1","point":[42.3,-71.0],"note":"x"}]');
    raise exception 'lobby: a stop with an extra field was saved';
  exception when check_violation then null;
  end;
  begin
    perform public.edit_lobby(lid, 1, 'x', null, '[{"name":"A","placeId":"p1","point":[1,2]},{"name":"B","placeId":"p1","point":[1,2]}]');
    raise exception 'lobby: the same place twice was saved';
  exception when check_violation then null;
  end;
  begin
    perform public.edit_lobby(lid, 1, 'x', null,
      (select jsonb_agg(jsonb_build_object('name', 'S' || n, 'placeId', 'p' || n, 'point', jsonb_build_array(42, -71))) from generate_series(1, 6) n));
    raise exception 'lobby: six stops were saved';
  exception when check_violation then null;
  end;

  -- ---------- invites: accepted friends only ----------
  begin
    perform public.invite_to_lobby(lid, stranger_id);
    raise exception 'lobby: a non-friend was invited';
  exception when insufficient_privilege then null;
  end;
  perform public.invite_to_lobby(lid, friend_id);
  select token into link from public.set_lobby_link(lid, true);
  select count(*) into seen from public.lobby_links where lobby_id = lid;
  if seen <> 1 then raise exception 'lobby: the owner can''t read their own link'; end if;
  reset role;

  -- ---------- an outsider sees nothing ----------
  perform set_config('request.jwt.claims', json_build_object('sub', stranger_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  select count(*) into seen from public.lobbies where id = lid;
  if seen <> 0 then raise exception 'lobby: a stranger read the lobby'; end if;
  select count(*) into seen from public.lobby_members where lobby_id = lid;
  if seen <> 0 then raise exception 'lobby: a stranger read the members'; end if;
  select count(*) into seen from public.lobby_people(lid);
  if seen <> 0 then raise exception 'lobby: a stranger read the names'; end if;
  begin
    perform public.edit_lobby(lid, 1, 'Hijacked', null, '[]');
    raise exception 'lobby: a stranger edited the lobby';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- ---------- an invited friend can look but not edit until they join ----------
  perform set_config('request.jwt.claims', json_build_object('sub', friend_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  select count(*) into seen from public.lobbies where id = lid;
  if seen <> 1 then raise exception 'lobby: an invited friend can''t see the plan'; end if;
  begin
    perform public.edit_lobby(lid, 1, 'Too early', null, stops_ok);
    raise exception 'lobby: an invited friend edited before joining';
  exception when insufficient_privilege then null;
  end;
  perform public.accept_lobby_invite(lid);
  result := public.edit_lobby(lid, 1, 'Saturday in the North End', current_date + 6, jsonb_build_array(stops_ok -> 0));
  if (result ->> 'applied')::boolean is not true or (result -> 'lobby' ->> 'version')::int <> 2 then
    raise exception 'lobby: a joined friend''s edit didn''t apply: %', result;
  end if;

  -- a member never sees the link, and can't make, reset or remove
  select count(*) into seen from public.lobby_links where lobby_id = lid;
  if seen <> 0 then raise exception 'lobby: a member read the invite link'; end if;
  begin
    perform public.set_lobby_link(lid, true);
    raise exception 'lobby: a member reset the link';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.remove_from_lobby(lid, owner_id);
    raise exception 'lobby: a member removed someone';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- ---------- a stale edit is refused, and returns the current plan ----------
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  result := public.edit_lobby(lid, 1, 'Overwrite', null, stops_ok);
  if (result ->> 'applied')::boolean is not false or (result -> 'lobby' ->> 'version')::int <> 2
     or jsonb_array_length(result -> 'lobby' -> 'stops') <> 1 then
    raise exception 'lobby: a stale edit wasn''t refused: %', result;
  end if;
  reset role;

  -- ---------- a guest joins by link and edits ----------
  perform set_config('request.jwt.claims', json_build_object('sub', guest_id, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  set local role authenticated;
  select count(*) into seen from public.lobbies where id = lid;
  if seen <> 0 then raise exception 'lobby: a guest read the plan before joining'; end if;
  select people into seen from public.lobby_preview(link);
  if seen is distinct from 2 then raise exception 'lobby: the preview showed % people, expected 2', seen; end if;
  if public.join_lobby_by_link(link) <> lid then raise exception 'lobby: joining by link returned the wrong plan'; end if;
  result := public.edit_lobby(lid, 2, 'Saturday in the North End', current_date + 6, stops_ok);
  if (result ->> 'applied')::boolean is not true then raise exception 'lobby: a guest who joined couldn''t edit'; end if;
  begin
    perform public.invite_to_lobby(lid, stranger_id);
    raise exception 'lobby: a guest invited someone';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- ---------- removing someone kills the link they had ----------
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  perform public.remove_from_lobby(lid, guest_id);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', guest_id, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  set local role authenticated;
  select count(*) into seen from public.lobbies where id = lid;
  if seen <> 0 then raise exception 'lobby: a removed guest still reads the plan'; end if;
  begin
    perform public.join_lobby_by_link(link);
    raise exception 'lobby: a removed guest rejoined with the old link';
  exception when check_violation then null;
  end;
  reset role;

  -- ---------- an expired link and a reset link are refused ----------
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  select token into link from public.set_lobby_link(lid, true);
  reset role;
  update public.lobby_links set expires_at = now() - interval '1 minute' where lobby_id = lid; -- as the test runner
  perform set_config('request.jwt.claims', json_build_object('sub', stranger_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  select count(*) into seen from public.lobby_preview(link);
  if seen <> 0 then raise exception 'lobby: an expired link still previews'; end if;
  begin
    perform public.join_lobby_by_link(link);
    raise exception 'lobby: an expired link worked';
  exception when check_violation then null;
  end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  old_link := (select token from public.set_lobby_link(lid, true));
  link := (select token from public.set_lobby_link(lid, true));
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', stranger_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  begin
    perform public.join_lobby_by_link(old_link);
    raise exception 'lobby: a reset link still worked';
  exception when check_violation then null;
  end;
  reset role;

  -- ---------- someone blocked by a member can't join by link ----------
  perform set_config('request.jwt.claims', json_build_object('sub', friend_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  insert into public.blocks (blocked) values (stranger_id);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', stranger_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  begin
    perform public.join_lobby_by_link(link);
    raise exception 'lobby: someone a member blocked joined by link';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- ---------- blocking someone you're planning with ----------
  -- the owner blocks pal: pal leaves the owner's plan
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  perform public.invite_to_lobby(lid, pal_id);
  perform public.invite_to_lobby(lid, friend2_id);
  reset role;
  update public.lobby_members set status = 'joined' where lobby_id = lid and user_id in (pal_id, friend2_id);
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  insert into public.blocks (blocked) values (pal_id);
  reset role;
  if exists (select 1 from public.lobby_members where lobby_id = lid and user_id = pal_id) then
    raise exception 'lobby: the person the owner blocked is still in the plan';
  end if;
  -- friend2 blocks friend (neither owns it): friend2, the blocker, leaves; friend stays
  perform set_config('request.jwt.claims', json_build_object('sub', friend2_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  insert into public.blocks (blocked) values (friend_id);
  reset role;
  if exists (select 1 from public.lobby_members where lobby_id = lid and user_id = friend2_id)
     or not exists (select 1 from public.lobby_members where lobby_id = lid and user_id = friend_id) then
    raise exception 'lobby: a block between two members didn''t remove the blocker';
  end if;

  -- ---------- 8 people max ----------
  foreach filler in array fillers loop
    perform set_config('request.jwt.claims', json_build_object('sub', filler, 'role', 'authenticated', 'is_anonymous', false)::text, true);
    set local role authenticated;
    perform public.join_lobby_by_link(link);
    reset role;
  end loop;
  select count(*) into seen from public.lobby_members where lobby_id = lid;
  if seen <> 8 then raise exception 'lobby: expected 8 people, found %', seen; end if;
  delete from public.blocks where blocker = friend2_id; -- so friend2 is turned away for being ninth, not for the block
  perform set_config('request.jwt.claims', json_build_object('sub', friend2_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  begin
    perform public.join_lobby_by_link(link);
    raise exception 'lobby: a ninth person joined';
  exception when check_violation then null;
  end;
  reset role;

  -- ---------- names only: the people list carries no avatar or anything else ----------
  perform set_config('request.jwt.claims', json_build_object('sub', fillers[1], 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  select count(*) into seen from public.lobby_people(lid);
  if seen <> 8 then raise exception 'lobby: a member saw % names, expected 8', seen; end if;
  select count(*) into seen from public.profiles where id = owner_id;
  if seen <> 0 then raise exception 'lobby: joining by link exposed the owner''s whole profile'; end if;
  reset role;

  -- ---------- the owner leaving ends the plan for everyone ----------
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  perform public.leave_lobby(lid);
  reset role;
  if exists (select 1 from public.lobbies where id = lid) or exists (select 1 from public.lobby_links where lobby_id = lid) then
    raise exception 'lobby: the owner left but the plan or its link is still there';
  end if;

  raise notice 'lobbies: every role check passed';
end $$;

rollback;
