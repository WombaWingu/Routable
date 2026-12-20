-- Per-item profile rows with server-assigned versions (docs/designs/2026-12-19-p0-sync-foundation.md).
-- Target: production Postgres 17.12; uses nothing newer than 17. Tests: supabase/tests/profile-items.test.mjs and friends.
-- Provisional version: production stamps the real one when this is applied, and the file is renamed to match.
begin;

-- 1. Versions come from one server sequence. A per-account advisory lock is taken before a version is drawn and held
--    until commit, so for one account versions commit in increasing order and "version > cursor" never skips a row.
create sequence if not exists private.profile_item_version as bigint;
revoke all on sequence private.profile_item_version from public, anon, authenticated;

create table if not exists public.profile_items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  kind text not null,
  value jsonb,
  deleted boolean not null default false,
  version bigint not null default 0,          -- always set by the trigger below; a client value is ignored
  updated_at timestamptz not null default now(), -- server clock, for support and display only; never for ordering
  primary key (user_id, key),
  constraint profile_items_key check (char_length(key) <= 300 and key ~ '^[a-z]+:[^[:cntrl:]]+$'),
  constraint profile_items_kind check (kind = split_part(key, ':', 1)
    and kind in ('walk', 'memory', 'custom', 'fav', 'plan', 'list', 'member', 'taste', 'notfor', 'event', 'ranking', 'setting', 'reset')),
  constraint profile_items_deleted_has_no_content check (deleted = (value is null)),
  constraint profile_items_value check (value is null or (jsonb_typeof(value) = 'object' and pg_column_size(value) <= 131072)),
  constraint profile_items_walk_status check (kind <> 'walk' or deleted
    or value ->> 'status' in ('in_progress', 'completed', 'ended_early', 'logged')),
  constraint profile_items_memory_walk check (kind <> 'memory' or deleted or value ->> 'walk' is null or value ->> 'walk' like 'walk:%')
);
create index if not exists profile_items_pull on public.profile_items (user_id, version);

create or replace function private.profile_items_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- every client write goes through put_profile_items(), so "a write lands only if its base matches" has no side door
  -- (a direct PostgREST upsert would be a blind last-writer-wins write). Migrations and the SQL editor carry no JWT.
  if current_setting('routable.write_path', true) is distinct from 'rpc' and (select auth.role()) in ('anon', 'authenticated') then
    raise exception 'Save through put_profile_items().' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(7301, hashtext(new.user_id::text));
  new.version := nextval('private.profile_item_version');
  new.updated_at := now();
  if new.deleted then new.value := null; end if; -- a deletion keeps the key only, never the content
  return new;
end $$;
revoke all on function private.profile_items_stamp() from public, anon, authenticated;
drop trigger if exists profile_items_stamp on public.profile_items;
create trigger profile_items_stamp before insert or update on public.profile_items
  for each row execute function private.profile_items_stamp();

revoke all on public.profile_items from anon, authenticated;
grant select, insert, update on public.profile_items to authenticated; -- insert/update for the invoker function only
-- no DELETE: a deletion is a row state the cursor can see; only reset_walk_history() removes rows, and leaves a marker
alter table public.profile_items enable row level security;
drop policy if exists "own items: read" on public.profile_items;
drop policy if exists "own items: create" on public.profile_items;
drop policy if exists "own items: change" on public.profile_items;
drop policy if exists "own items: delete" on public.profile_items;
create policy "own items: read" on public.profile_items for select to authenticated
  using (user_id = (select auth.uid()));
-- the history-reset marker is written only by reset_walk_history()
create policy "own items: create" on public.profile_items for insert to authenticated
  with check (user_id = (select auth.uid()) and kind <> 'reset');
create policy "own items: change" on public.profile_items for update to authenticated
  using (user_id = (select auth.uid()) and kind <> 'reset') with check (user_id = (select auth.uid()) and kind <> 'reset');

-- 2. The one write path. Each item: { key, value, deleted, base }. base null = "create"; base n = "I last saw version n".
--    Lands only if base still matches; otherwise returns the server's row so the device can merge and resend.
--    Limits, so one session can't fill the database (review F2): no guests while guests don't sync (decision 9), 600 KB a
--    call (the device sends at most 512 KB), and per account 5,000 items and 10 MB (production's one profile: 30, 27 KB).
--    Deleted items don't count toward the 5,000 (re-review F37); 20,000 rows in all, deleted ones included, keep
--    create-and-delete from growing the table without end.
--    Every row carries server_now, the server's clock for this call (the same now() as updated_at and the reset marker's
--    time), so a device whose browser can't read the Date header still learns its offset (the lead's call, Op 29).
create or replace function public.put_profile_items(items jsonb, seen_reset bigint default 0)
returns table (item_key text, outcome text, item_version bigint, item_deleted boolean, item_value jsonb, server_now timestamptz)
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  it jsonb;
  k text;
  del boolean;
  val jsonb;
  reset_at bigint;
  r public.profile_items;
  n_items bigint; n_rows bigint; n_bytes bigint;   -- what the account holds (live items, all rows), counted once per call under its lock
  was_deleted boolean;                             -- an updated item's state before this call changed it
begin
  if me is null then raise exception 'Sign in to save to your account.' using errcode = '42501'; end if;
  -- SYNC_GUESTS is off: turning it on means replacing this line, after reviewing the limits below for free sessions
  if coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) then
    raise exception 'Guests keep their walks on this device. Create an account to save them to it.' using errcode = '42501';
  end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 100 then
    raise exception 'Send between 1 and 100 items.' using errcode = '22023';
  end if;
  if octet_length(items::text) > 614400 then raise exception 'Send at most 600 KB at once.' using errcode = '22023'; end if;
  perform set_config('routable.write_path', 'rpc', true);
  server_now := now();
  perform pg_advisory_xact_lock(7301, hashtext(me::text)); -- resets and writes for this account take turns
  select p.version into reset_at from public.profile_items p where p.user_id = me and p.key = 'reset:all';
  if coalesce(reset_at, 0) > coalesce(seen_reset, 0) then
    -- this device hasn't seen the latest "Delete my walk history": nothing it sends lands until it has
    return query select 'reset:all'::text, 'reset'::text, reset_at, true, null::jsonb, server_now;
    return;
  end if;
  select count(*) filter (where not p.deleted), count(*), coalesce(sum(pg_column_size(p.value)), 0) into n_items, n_rows, n_bytes
    from public.profile_items p where p.user_id = me;
  for it in select e from jsonb_array_elements(items) e loop
    k := it ->> 'key';
    item_key := k; item_value := null;
    begin
      del := coalesce((it ->> 'deleted')::boolean, false); -- converted inside the block: a bad field fails this item only
      val := case when del then null else it -> 'value' end;
      if k is null or split_part(k, ':', 1) = 'reset' then
        raise exception 'Not a profile item.' using errcode = '22023';
      end if;
      -- visited and skipped are lists: a device merges them as sets, and a malformed one stalled its sync (P5-5)
      if coalesce(jsonb_typeof(val -> 'visited'), 'array') <> 'array' or coalesce(jsonb_typeof(val -> 'skipped'), 'array') <> 'array' then
        raise exception 'A walk''s visited and skipped stops must be lists.' using errcode = '22023';
      end if;
      -- shortcut: an edit counts its whole new value (not the difference) toward 10 MB, so an account within 128 KB of
      -- the limit may see an edit refused; fine while accounts hold kilobytes, revisit if any approaches the limit
      if n_bytes + coalesce(pg_column_size(val), 0) > 10485760 then
        raise exception 'This account holds 10 MB of walks and saves. Delete some to save more.' using errcode = '22023';
      end if;
      if split_part(k, ':', 1) = 'memory' and not del and exists (select 1 from public.profile_items p
          where p.user_id = me and p.key = val ->> 'walk' and p.deleted) then
        outcome := 'parent_deleted'; item_version := null; item_deleted := null;
        return next; continue;
      end if;
      if jsonb_typeof(it -> 'base') = 'number' then
        -- bringing a deleted item back counts toward 5,000 like a new one, and so does each one in the same call (re-check L6)
        select p.deleted into was_deleted from public.profile_items p where p.user_id = me and p.key = k;
        if not del and was_deleted and n_items >= 5000 then
          raise exception 'This account holds 5,000 walks and saves. Delete some to save more.' using errcode = '22023';
        end if;
        update public.profile_items p set value = val, deleted = del
          where p.user_id = me and p.key = k and p.version = (it ->> 'base')::bigint
          returning p.* into r;
        if found then n_items := n_items + case when was_deleted and not del then 1 when not was_deleted and del then -1 else 0 end; end if;
      else
        if not del and n_items >= 5000 then
          raise exception 'This account holds 5,000 walks and saves. Delete some to save more.' using errcode = '22023';
        end if;
        -- shortcut: only a full "Delete my walk history" clears deleted rows; fine while accounts hold hundreds, revisit
        -- (with pruning of old deleted rows every device has seen) if one approaches this
        if n_rows >= 20000 then
          raise exception 'This account has reached 20,000 saved and deleted items. Deleting your walk history clears them.' using errcode = '22023';
        end if;
        insert into public.profile_items as p (user_id, key, kind, value, deleted)
          values (me, k, split_part(k, ':', 1), val, del)
          on conflict (user_id, key) do nothing
          returning p.* into r;
        if found then n_rows := n_rows + 1; n_items := n_items + case when del then 0 else 1 end; end if;
      end if;
      if found then
        n_bytes := n_bytes + coalesce(pg_column_size(val), 0);
        outcome := 'applied'; item_version := r.version; item_deleted := r.deleted;
      else
        select p.* into r from public.profile_items p where p.user_id = me and p.key = k;
        if not found then
          outcome := 'missing'; item_version := null; item_deleted := null;
        else
          outcome := 'conflict'; item_version := r.version; item_deleted := r.deleted; item_value := r.value;
        end if;
      end if;
    exception when data_exception or integrity_constraint_violation then
      outcome := 'invalid'; item_version := null; item_deleted := null; item_value := to_jsonb(sqlerrm);
    end;
    return next;
  end loop;
end $$;
revoke all on function public.put_profile_items(jsonb, bigint) from public, anon;
grant execute on function public.put_profile_items(jsonb, bigint) to authenticated;

-- 3. "Delete my walk history" (the designer's 4A scope): every item but settings, the walk log, logged walks with their
--    stops and photo rows, walks shared with friends, and the legacy row (read-only after the sync deploy, kept 90 days
--    as a backup: sync spec §6), in one transaction. One marker remains, so a
--    device that hasn't heard can't write the old history back. Photo files can't be deleted from SQL
--    (storage.protect_objects_delete), so their paths are queued for the person's own devices to remove (section 7).
create table if not exists public.file_deletions (
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket text not null,
  path text not null,
  queued_on date not null default ((now() at time zone 'America/New_York')::date),
  primary key (user_id, bucket, path)
);
revoke all on public.file_deletions from anon, authenticated;
grant select on public.file_deletions to authenticated;
alter table public.file_deletions enable row level security;
drop policy if exists "see own queued files" on public.file_deletions;
create policy "see own queued files" on public.file_deletions for select to authenticated
  using (user_id = (select auth.uid()));

-- p_install: the browser asking, so it keeps the rest of today's analytics, such as a walk kept on (re-review F29)
create or replace function public.reset_walk_history(p_install uuid default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); marker bigint;
begin
  if me is null then raise exception 'Sign in to delete your account''s history.' using errcode = '42501'; end if;
  perform set_config('routable.write_path', 'rpc', true);
  perform pg_advisory_xact_lock(7301, hashtext(me::text));
  -- files first (while the rows that locate them still exist): logged-walk photos wherever they sit (a claimed walk's
  -- photos stay in the guest's folder), anything left in the person's own folders, and share photos
  insert into public.file_deletions (user_id, bucket, path)
    select me, 'activity-photos', p.storage_path from public.activity_photos p
      join public.activities a on a.id = p.activity_id where a.user_id = me
    union select me, o.bucket_id, o.name from storage.objects o
      where o.bucket_id in ('activity-photos', 'share-photos') and (storage.foldername(o.name))[1] = me::text
    on conflict do nothing;
  delete from public.walk_shares s where s.owner = me;      -- shared walks leave friends' feeds
  delete from public.activities a where a.user_id = me;     -- logged walks; stops and photo rows cascade
  delete from public.walk_events w where w.user_id = me;
  delete from public.profile_state s where s.user_id = me;
  -- their usage analytics go too, in this same transaction (founder, 19 Dec); the analytics migration applies after this one
  if to_regprocedure('public.forget_my_analytics(uuid)') is not null then
    perform public.forget_my_analytics(p_install);
  end if;
  -- everything the history holds goes; settings (the avatar path) stay, as they do today
  delete from public.profile_items p where p.user_id = me and p.kind not in ('reset', 'setting');
  insert into public.profile_items as p (user_id, key, kind, value) values (me, 'reset:all', 'reset', '{}')
    on conflict (user_id, key) do update set value = '{}'::jsonb
    returning p.version into marker;
  return marker;
end $$;
revoke all on function public.reset_walk_history(uuid) from public, anon;
grant execute on function public.reset_walk_history(uuid) to authenticated;

-- A queued file may be seen and deleted by the person it was queued for, even in a guest's folder (a DELETE must also
-- pass a SELECT policy, and the claimed-photo one went with its row); then the device confirms.
drop policy if exists "Read queued files" on storage.objects;
drop policy if exists "Delete queued files" on storage.objects;
create policy "Read queued files" on storage.objects for select to authenticated
  using (exists (select 1 from public.file_deletions d
    where d.user_id = (select auth.uid()) and d.bucket = storage.objects.bucket_id and d.path = storage.objects.name));
create policy "Delete queued files" on storage.objects for delete to authenticated
  using (exists (select 1 from public.file_deletions d
    where d.user_id = (select auth.uid()) and d.bucket = storage.objects.bucket_id and d.path = storage.objects.name));

create or replace function public.confirm_file_deletions()
returns integer language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n integer;
begin
  delete from public.file_deletions d where d.user_id = me
    and not exists (select 1 from storage.objects o where o.bucket_id = d.bucket and o.name = d.path);
  select count(*) into n from public.file_deletions d where d.user_id = me;
  return n; -- files still waiting; the device tries again on its next sync
end $$;
revoke all on function public.confirm_file_deletions() from public, anon;
grant execute on function public.confirm_file_deletions() to authenticated;

-- 4. Guest -> existing account. While still a guest, the device registers a secret it made; after signing in it
--    redeems the secret. Only the guest session can register a claim on its own rows, and only the holder of the
--    secret can redeem it, once, within 24 hours (the secret sits beside the guest's refresh token, which already
--    grants more than this; 24 h lets the outbox retry a redeem that failed offline).
create table if not exists private.guest_claims (
  token_hash bytea primary key,
  guest_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  claimed_by uuid references auth.users(id) on delete cascade
);
revoke all on private.guest_claims from public, anon, authenticated;

create or replace function public.begin_guest_claim(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or not coalesce((select u.is_anonymous from auth.users u where u.id = me), false) then
    raise exception 'Only a guest can hand over their walks.' using errcode = '42501';
  end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'Bad hand-over code.' using errcode = '22023'; end if;
  delete from private.guest_claims c where c.guest_id = me;
  insert into private.guest_claims (token_hash, guest_id, expires_at)
    values (sha256(convert_to(p_token, 'UTF8')), me, now() + interval '24 hours');
end $$;
revoke all on function public.begin_guest_claim(text) from public, anon;
grant execute on function public.begin_guest_claim(text) to authenticated;

-- p_walks: the walk session ids the person chose to bring (null = all); p_saved: favourites, plans, lists, saved outings
-- and the rest (true = bring them). What isn't chosen stays with the guest, so a later claim can still bring it.
drop function if exists public.redeem_guest_claim(text);
create or replace function public.redeem_guest_claim(p_token text, p_walks uuid[] default null, p_saved boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  claim private.guest_claims;
  n_events int := 0; n_activities int := 0; n_items int := 0;
  walk_keys text[] := (select array_agg('walk:' || w) from unnest(p_walks) w);
  chosen text[];
begin
  if me is null or coalesce((select u.is_anonymous from auth.users u where u.id = me), true) then
    raise exception 'Sign in to your account first.' using errcode = '42501';
  end if;
  select * into claim from private.guest_claims c where c.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8')) for update;
  -- a retried or double-tapped redeem; before the expiry check, so a retry after 24 h whose first answer was lost still hears it landed
  if claim.claimed_by = me then return jsonb_build_object('already', true); end if;
  if claim.guest_id is null or claim.expires_at < now() or (claim.claimed_by is not null and claim.claimed_by <> me) then
    raise exception 'That hand-over has expired. Your walks are still on this phone.' using errcode = '22023';
  end if;
  if claim.guest_id = me or not coalesce((select u.is_anonymous from auth.users u where u.id = claim.guest_id), false) then
    raise exception 'That hand-over isn''t from a guest.' using errcode = '22023';
  end if;
  update private.guest_claims c set claimed_by = me where c.token_hash = claim.token_hash;

  update public.walk_events w set user_id = me
    where w.user_id = claim.guest_id and (p_walks is null or w.session_id = any(p_walks));
  get diagnostics n_events = row_count;
  -- planned names are unique per person (completed ones aren't): a clashing guest draft gets a suffix
  update public.activities a set name = left(btrim(a.name), 80) || ' (guest ' || left(a.id::text, 4) || ')'
    where a.user_id = claim.guest_id and a.status <> 'completed' and p_saved
      and exists (select 1 from public.activities b where b.user_id = me and b.status <> 'completed'
                  and lower(btrim(b.name)) = lower(btrim(a.name)));
  -- logged walks are chosen by id (a logged walk's record is walk:<activity id>); saved outings come with p_saved.
  -- Stops and photo rows follow by FK.
  update public.activities a set user_id = me
    where a.user_id = claim.guest_id
      and case when a.status = 'completed' then p_walks is null or a.id = any(p_walks) else p_saved end;
  get diagnostics n_activities = row_count;
  -- items (only if guests sync items): chosen keys the account lacks move; a chosen key the account has stays the
  -- account's (the guest copy goes); unchosen keys stay with the guest
  perform set_config('routable.write_path', 'rpc', true);
  perform pg_advisory_xact_lock(7301, hashtext(claim.guest_id::text));
  perform pg_advisory_xact_lock(7301, hashtext(me::text));
  chosen := array(select p.key from public.profile_items p
    where p.user_id = claim.guest_id and p.kind <> 'reset'
      and case p.kind when 'walk' then p_walks is null or p.key = any(walk_keys)
                      when 'memory' then p_walks is null or p.value ->> 'walk' = any(walk_keys)
                      else p_saved end);
  update public.profile_items p set user_id = me
    where p.user_id = claim.guest_id and p.key = any(chosen)
      and not exists (select 1 from public.profile_items q where q.user_id = me and q.key = p.key);
  get diagnostics n_items = row_count;
  delete from public.profile_items p where p.user_id = claim.guest_id and p.key = any(chosen);
  -- analytics follow the same choice (review F6): the chosen walks' events, or all of the guest's when p_walks is null
  if to_regclass('public.analytics_events') is not null then
    execute 'update public.analytics_events set user_id = $1 where user_id = $2 and ($3 is null or props ->> ''walk_session'' = any($3::text[]))'
      using me, claim.guest_id, p_walks;
  end if;
  return jsonb_build_object('walk_events', n_events, 'activities', n_activities, 'items', n_items);
end $$;
revoke all on function public.redeem_guest_claim(text, uuid[], boolean) from public, anon;
grant execute on function public.redeem_guest_claim(text, uuid[], boolean) to authenticated;

-- 5. Photos of claimed walks stay in the guest's folder (Storage can't rename across owners from SQL), so reading and
--    deleting also follow ownership of the activity_photos row. Uploads stay own-folder only.
--    That is safe only if a row can't point at someone else's file (review F1): a client may write a photo row only for
--    a file in its own folder for that walk, <uid>/<activity id>/..., as lib/log-excursion.mjs builds it. A claim moves
--    the activity, never the row, so claimed rows keep their guest path.
create or replace function private.activity_photo_path()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.role()) in ('anon', 'authenticated')
     and (storage.foldername(new.storage_path))[1:2] is distinct from array[(select auth.uid())::text, new.activity_id::text] then
    raise exception 'A photo must sit in your own folder for this walk.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.activity_photo_path() from public, anon, authenticated;
drop trigger if exists activity_photo_path on public.activity_photos;
create trigger activity_photo_path before insert or update of storage_path, activity_id on public.activity_photos
  for each row execute function private.activity_photo_path();
create index if not exists activity_photos_storage_path_idx on public.activity_photos (storage_path);
drop policy if exists "Read claimed activity photos" on storage.objects;
drop policy if exists "Delete claimed activity photos" on storage.objects;
create policy "Read claimed activity photos" on storage.objects for select to authenticated
  using (bucket_id = 'activity-photos' and exists (select 1 from public.activity_photos p
    join public.activities a on a.id = p.activity_id
    where p.storage_path = storage.objects.name and a.user_id = (select auth.uid())));
create policy "Delete claimed activity photos" on storage.objects for delete to authenticated
  using (bucket_id = 'activity-photos' and exists (select 1 from public.activity_photos p
    join public.activities a on a.id = p.activity_id
    where p.storage_path = storage.objects.name and a.user_id = (select auth.uid())));

commit;
