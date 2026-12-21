-- Access rules, checked against the real database without keeping anything: four throwaway users (A, friend B,
-- stranger C, guest G) and two of A's shares are created inside one block that always ends in an error, so the
-- whole transaction rolls back. The error message is the result list; every line says what it should be.
-- Run in the Supabase SQL editor (or via MCP execute_sql). Last run 2026-12-19 on production: 23 / 23 as wanted.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); g uuid := gen_random_uuid();
  share_f uuid; share_l uuid; n int; r text[] := '{}';
begin
  insert into auth.users (id, instance_id, aud, role, email, is_anonymous, raw_user_meta_data, created_at, updated_at)
  values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rlstest-a@example.invalid', false, '{"username":"rlstest_aa"}', now(), now()),
         (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rlstest-b@example.invalid', false, '{"username":"rlstest_bb"}', now(), now()),
         (c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rlstest-c@example.invalid', false, '{"username":"rlstest_cc"}', now(), now()),
         (g, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true, '{}', now(), now());
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  insert into public.walk_events (session_id, walk_id, kind, source) values (gen_random_uuid(), 'rls-test', 'finished', 'premade');
  insert into public.profile_state (data) values ('{"secret":1}');
  insert into public.walk_shares (source_key, title, area, stops, minutes, audience) values ('rls:f', 't', 'x', '[{"name":"s","placeId":"p","point":[42.36,-71.06]}]', 10, 'friends') returning id into share_f;
  insert into public.walk_shares (source_key, title, area, stops, minutes, audience) values ('rls:l', 't', 'x', '[{"name":"s","placeId":"p","point":[42.36,-71.06]}]', 10, 'link') returning id into share_l;
  insert into public.friendships (requester, addressee) values (a, b);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  select count(*) into n from public.walk_shares where owner = a; r := r || ('pending B reads A shares (want 0): ' || n);
  select count(*) into n from public.walk_events where user_id = a; r := r || ('B reads A walk events (want 0): ' || n);
  select count(*) into n from public.profile_state where user_id = a; r := r || ('B reads A profile state (want 0): ' || n);
  update public.profile_state set data = '{}' where user_id = a; get diagnostics n = row_count; r := r || ('B overwrites A profile state (want 0): ' || n);
  begin insert into public.walk_events (user_id, session_id, walk_id, kind, source) values (a, gen_random_uuid(), 'x', 'finished', 'premade'); r := r || 'B writes walk event as A: ALLOWED (bad)'::text;
  exception when others then r := r || 'B writes walk event as A: denied'::text; end;
  update public.friendships set status = 'accepted' where requester = a and addressee = b; get diagnostics n = row_count; r := r || ('B accepts request sent to B (want 1): ' || n);
  select count(*) into n from public.walk_shares where owner = a; r := r || ('friend B reads A shares (want 2): ' || n);
  update public.walk_shares set title = 'hacked' where owner = a; get diagnostics n = row_count; r := r || ('friend B edits A shares (want 0): ' || n);
  delete from public.walk_shares where owner = a; get diagnostics n = row_count; r := r || ('friend B deletes A shares (want 0): ' || n);
  select count(*) into n from public.profiles where id = a; r := r || ('friend B reads A profile (want 1): ' || n);
  insert into public.blocks (blocked) values (a);
  select count(*) into n from public.walk_shares where owner = a; r := r || ('B after blocking A reads A shares (want 0): ' || n);
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  select count(*) into n from public.walk_shares where owner = a; r := r || ('stranger C reads A shares (want 0): ' || n);
  select count(*) into n from public.profiles where id = a; r := r || ('stranger C reads A profile (want 0): ' || n);
  update public.friendships set status = 'accepted' where requester = a and addressee = b; get diagnostics n = row_count; r := r || ('C edits A-B friendship (want 0): ' || n);
  begin update public.profiles set username = 'rlstest_zz' where id = c; r := r || 'C renames own username: ALLOWED'::text;
  exception when others then r := r || 'C renames own username: denied'::text; end;
  perform set_config('request.jwt.claims', json_build_object('sub', g, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  select count(*) into n from public.walk_shares; r := r || ('guest reads any shares (want 0): ' || n);
  begin insert into public.friendships (requester, addressee) values (g, a); r := r || 'guest sends friend request: ALLOWED (bad)'::text;
  exception when others then r := r || 'guest sends friend request: denied'::text; end;
  insert into public.walk_events (session_id, walk_id, kind, source) values (gen_random_uuid(), 'rls-test', 'finished', 'premade');
  select count(*) into n from public.walk_events where user_id = g; r := r || ('guest keeps own walk events (want 1): ' || n);
  execute 'reset role'; execute 'set local role anon';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  begin select count(*) into n from public.walk_shares; r := r || ('anon reads walk_shares table: ' || n);
  exception when others then r := r || 'anon reads walk_shares table: no permission'::text; end;
  select count(*) into n from public.walk_share_by_link(share_l); r := r || ('anon opens link share (want 1): ' || n);
  select count(*) into n from public.walk_share_by_link(share_f); r := r || ('anon opens friends-only share by id (want 0): ' || n);
  execute 'reset role'; execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  delete from public.walk_shares where id = share_l;
  execute 'reset role'; execute 'set local role anon';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  select count(*) into n from public.walk_share_by_link(share_l); r := r || ('anon opens revoked link (want 0): ' || n);
  begin select count(*) into n from public.profile_state; r := r || ('anon reads profile_state: ' || n);
  exception when others then r := r || 'anon reads profile_state: no permission'::text; end;
  execute 'reset role';
  raise exception 'RLS RESULTS (rolled back): %', array_to_string(r, ' | ');
end $$;
