-- Friends are for real accounts: an anonymous (guest) session is "authenticated" to Postgres, but it can't search for
-- people, send requests, share, block or report. Restrictive policies AND with the permissive ones above.
create policy "Accounts only" on public.friendships as restrictive for all to authenticated
  using (((select auth.jwt()) ->> 'is_anonymous')::boolean is not true)
  with check (((select auth.jwt()) ->> 'is_anonymous')::boolean is not true);
create policy "Accounts only" on public.blocks as restrictive for all to authenticated
  using (((select auth.jwt()) ->> 'is_anonymous')::boolean is not true)
  with check (((select auth.jwt()) ->> 'is_anonymous')::boolean is not true);
create policy "Accounts only" on public.walk_shares as restrictive for all to authenticated
  using (((select auth.jwt()) ->> 'is_anonymous')::boolean is not true)
  with check (((select auth.jwt()) ->> 'is_anonymous')::boolean is not true);
create policy "Accounts only" on public.reports as restrictive for insert to authenticated
  with check (((select auth.jwt()) ->> 'is_anonymous')::boolean is not true);

create or replace function public.search_people(query text)
returns table (id uuid, username text, display_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name
  from public.profiles p
  where char_length(btrim(query)) >= 3
    and (auth.jwt() ->> 'is_anonymous')::boolean is not true
    and left(p.username, char_length(btrim(query))) = lower(btrim(query)) -- a plain prefix: % and _ aren't wildcards here
    and p.id <> auth.uid()
    and not private.blocked_between(p.id, auth.uid())
  order by p.username
  limit 8;
$$;
