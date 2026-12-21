-- What the social features stand on: rate limits, content held back by moderation, the blocked list with names, and
-- deleting an account. NOT APPLIED to production. Apply this file and the three after it together, in order.
-- Tests: supabase/tests/social.test.mjs.

begin;

-- ---------- switches: a feature that needs the owner's go-ahead is off in the database, not only in the app ----------
create table private.app_switches (name text primary key, is_on boolean not null default false);
insert into private.app_switches (name) values ('community'); -- off. Turn on: update private.app_switches set is_on = true where name = 'community';
revoke all on private.app_switches from public, anon, authenticated;

create function private.switched_on(which text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_on from private.app_switches where name = which), false);
$$;

-- ---------- rate limits ----------
-- Counted as they happen, so deleting what you posted doesn't give the allowance back.
create table private.action_counts (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  slot timestamptz not null,
  used integer not null default 1,
  primary key (user_id, kind, slot)
);
revoke all on private.action_counts from public, anon, authenticated;

create function private.spend(what text, every interval, most integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  this_slot timestamptz := date_bin(every, now(), timestamptz '2000-01-01');
  so_far integer;
begin
  if me is null then return; end if; -- the server itself
  delete from private.action_counts c where c.user_id = me and c.slot < now() - interval '2 days';
  insert into private.action_counts as c (user_id, kind, slot) values (me, what || ' ' || every::text, this_slot)
    on conflict (user_id, kind, slot) do update set used = c.used + 1
    returning c.used into so_far;
  if so_far > most then
    raise exception 'That’s a lot in a short time. Try again later.' using errcode = 'check_violation';
  end if;
end;
$$;

-- create trigger … execute function private.limit_writes('comment', '1 day', '100')
create function private.limit_writes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.spend(tg_argv[0], tg_argv[1]::interval, tg_argv[2]::integer);
  return new;
end;
$$;
create trigger limit_requests before insert on public.friendships
for each row execute function private.limit_writes('friend request', '1 day', '40');
create trigger limit_shares before insert on public.walk_shares
for each row execute function private.limit_writes('share', '1 day', '40');

-- ---------- held back ----------
-- Something reported and hidden, or a person who can't post for now ('person'). Nobody using the app can read or write
-- this; the people it's about learn of it from the app ("Not shown while a report is looked at").
create table private.hidden_content (
  kind text not null check (kind in ('share', 'comment', 'message', 'person')),
  id uuid not null,
  reason text not null default 'reported',
  hidden_at timestamptz not null default now(),
  owner uuid, source_key text, -- a walk's own, so taking it down and sharing it again doesn't bring it back
  primary key (kind, id)
);
create function private.note_hidden_share()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'share' then select s.owner, s.source_key into new.owner, new.source_key from public.walk_shares s where s.id = new.id; end if;
  return new;
end;
$$;
create trigger note_hidden_share before insert on private.hidden_content for each row execute function private.note_hidden_share();
revoke all on private.hidden_content from public, anon, authenticated;

create function private.is_hidden(what text, which uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.hidden_content h where h.kind = what and h.id = which);
$$;

revoke all on function private.switched_on(text), private.spend(text, interval, integer), private.limit_writes(),
  private.is_hidden(text, uuid), private.note_hidden_share() from public, anon, authenticated;
grant execute on function private.is_hidden(text, uuid), private.switched_on(text) to authenticated;

-- ---------- names ----------
-- The profile row is written straight from the app, so its size is settled here: a name shows on other people's screens.
create function private.tidy_name()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.display_name := nullif(btrim(left(btrim(new.display_name), 40)), '');
  return new;
end;
$$;
revoke all on function private.tidy_name() from public, anon, authenticated;
update public.profiles set display_name = left(btrim(display_name), 40) where char_length(display_name) > 40;
create trigger tidy_name before insert or update of display_name on public.profiles for each row execute function private.tidy_name();

-- ---------- the people you blocked, by name ----------
create function public.my_blocked_people()
returns table (id uuid, display_name text, username text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.username
  from public.blocks b join public.profiles p on p.id = b.blocked
  where b.blocker = auth.uid() and not private.is_guest()
  order by b.created_at desc;
$$;
revoke all on function public.my_blocked_people() from public, anon;
grant execute on function public.my_blocked_people() to authenticated;

-- ---------- deleting an account ----------
-- Everything about a person hangs off their auth.users row, so one delete takes the profile, history, shares, comments,
-- messages, friendships, blocks, reports they made or were named in, and any walk they were planning as its owner.
-- Photo files live in storage, which SQL must not delete: the app removes them first (deleteAccount, lib/account.mjs).
create function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'insufficient_privilege'; end if;
  if exists (select 1 from storage.objects o where o.bucket_id in ('share-photos', 'activity-photos', 'profile-avatars')
      and (storage.foldername(o.name))[1] = me::text) then
    raise exception 'Some photos are still there. Try again.' using errcode = 'check_violation';
  end if;
  delete from private.hidden_content h where (h.kind = 'person' and h.id = me) or h.owner = me;
  delete from auth.users where id = me;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

commit;
