-- Usernames are picked at sign-up and never change (founder, 2026-12-05: "it's just the username a user selected").
--
-- 1. Sign-up sends the username in the account's metadata; the profile trigger saves it. If it was taken in the
--    moment between the check and the sign-up, the account is still created without one, and Find friends asks for
--    one (the same path older accounts without a username use). A sign-up never fails over a username.
-- 2. username_available() lets the sign-up form check a name before sending it. It answers yes or no for one exact
--    name, never lists anyone.
-- 3. Once a profile has a username, nobody's update can change or remove it.

begin;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted text := lower(btrim(new.raw_user_meta_data ->> 'username'));
begin
  if wanted is null or wanted !~ '^[a-z0-9_]{3,20}$' or new.is_anonymous
     or exists (select 1 from public.profiles where username = wanted) then
    wanted := null;
  end if;

  insert into public.profiles (id, display_name, username)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      case when new.is_anonymous then 'Guest' end
    ),
    wanted
  )
  on conflict (id) do nothing;

  return new;
exception when unique_violation then
  -- taken at the same instant by another sign-up: create the profile without a username instead of failing
  insert into public.profiles (id, display_name)
  values (new.id, nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create function public.username_available(name text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select lower(btrim(name)) ~ '^[a-z0-9_]{3,20}$'
    and not exists (select 1 from public.profiles where username = lower(btrim(name)));
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

create function private.username_is_fixed()
returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.username is not null and new.username is distinct from old.username then
    raise exception 'A username can''t be changed once it''s set.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.username_is_fixed() from public, anon, authenticated;

create trigger username_is_fixed
before update of username on public.profiles
for each row execute function private.username_is_fixed();

commit;
