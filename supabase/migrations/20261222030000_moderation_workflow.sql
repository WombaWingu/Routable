-- Looking after Community from the app: who may, what they're shown, and what's written down. Needs
-- 20261222020000_social_safety.sql. Not applied to production yet; the app works with or without it (no Reports row
-- without it). How to use it: docs/operations/community.md. Tests: supabase/tests/moderation.test.mjs.
--
-- Nobody can be made a moderator from the app, only from the SQL editor:
--   insert into private.moderators (user_id) select id from public.profiles where username = '<username>';

begin;

create table private.moderators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
create function private.is_moderator()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.moderators m where m.user_id = auth.uid()) and not private.is_guest();
$$;

-- ---------- what a report is about ----------
-- One key for the thing reported. A walk goes by its owner's own key for it, so taking it down and sharing it again
-- neither starts its reports over nor hides from a decision.
alter table public.reports
  add column outcome text check (outcome in ('hidden', 'kept')),
  add column about text generated always as (case
    when share_id is not null then 'share:' || reported_user::text || ':' || coalesce(source_key, share_id::text)
    when comment_id is not null then 'comment:' || comment_id::text
    when message_id is not null then 'message:' || message_id::text
    else 'person:' || reported_user::text end) stored;
create index reports_about_idx on public.reports (about);

create function private.about(what text, which uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when what <> 'share' then what || ':' || which::text else coalesce(
    (select r.about from public.reports r where r.share_id = which limit 1),
    (select 'share:' || s.owner::text || ':' || s.source_key from public.walk_shares s where s.id = which),
    (select 'share:' || h.owner::text || ':' || h.source_key from private.hidden_content h where h.kind = 'share' and h.id = which),
    'share:' || which::text) end;
$$;
/* the walk as it's shared now, whichever id it was reported under */
create function private.share_now(about text)
returns uuid language sql stable security definer set search_path = '' as $$
  select s.id from public.walk_shares s where s.owner = nullif(split_part(about, ':', 2), '')::uuid
    and s.source_key = substr(about, length('share:') + 38) and about like 'share:%:%';
$$;
/* what it says now, shaped like a report's copy; null once it's gone */
create function private.says_now(what text, which uuid, about text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case what
    when 'share' then (select jsonb_build_object('title', s.title, 'caption', s.caption, 'stops', s.stops, 'photo', s.photo_path) from public.walk_shares s where s.id = private.share_now(about))
    when 'comment' then (select jsonb_build_object('body', c.body) from public.share_comments c where c.id = which)
    when 'message' then (select jsonb_build_object('body', m.body, 'place', m.place) from public.lobby_messages m where m.id = which and not m.removed)
    else (select jsonb_build_object('name', p.display_name, 'username', p.username) from public.profiles p where p.id = which) end;
$$;

/* every version of its words waiting to be decided on, the one reported last at the end: editing buries nothing */
create function private.versions(key text, seen timestamptz default 'infinity')
returns jsonb[] language sql stable security definer set search_path = '' as $$
  select array_agg(v.snapshot order by v.at) from (select r.snapshot, max(r.created_at) as at from public.reports r
    where r.about = key and r.handled_at is null and r.created_at <= seen group by r.snapshot) v;
$$;

-- ---------- what was decided ----------
create table private.moderation_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  moderator uuid references auth.users(id) on delete set null, -- null: the SQL editor, or enough reports
  action text not null check (action in ('hidden', 'kept', 'hidden by reports')),
  kind text not null, target uuid not null, about text not null,
  person uuid references public.profiles(id) on delete cascade, -- goes with their account, as reports about them do
  reporters integer not null default 0, reasons text[], note text,
  content jsonb[], -- every version that was reported, the last one at the end
  fine jsonb -- the words someone looked at and kept, if that's still what it said: reports on these don't hide it again
);
create index moderation_log_about_idx on private.moderation_log (about, id desc);
create index moderation_log_person_idx on private.moderation_log (person);
insert into private.moderation_log (at, action, kind, target, about, person, note)
  select h.hidden_at, 'hidden', h.kind, h.id, private.about(h.kind, h.id), case when h.kind = 'person' then p.id else h.owner end, h.reason
  from private.hidden_content h left join public.profiles p on p.id = h.id;

-- Every decision goes through here: reports that came in after `seen` stay open ('-infinity': all of them do).
create function private.settle(what text, which uuid, hide boolean, why text, who uuid, seen timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  key text := private.about(what, which);
  now_id uuid := case when what = 'share' then coalesce(private.share_now(key), which) else which end;
  says jsonb := private.says_now(what, which, key);
  said jsonb[];
  before private.moderation_log;
begin
  select * into before from private.moderation_log l where l.about = key order by l.id desc limit 1;
  said := coalesce(private.versions(key, seen), before.content, array_remove(array[says], null));
  -- a link they'd posted shows their name and a title they chose
  if hide and what = 'person' then delete from public.lobby_links k using public.lobbies l where l.id = k.lobby_id and l.owner = which; end if;
  if hide then insert into private.hidden_content (kind, id, reason) values (what, now_id, coalesce(why, 'reported')) on conflict (kind, id) do update set reason = excluded.reason;
  else delete from private.hidden_content h where h.kind = what and (h.id in (which, now_id) or (what = 'share' and 'share:' || h.owner::text || ':' || h.source_key = key)); end if;
  with done as (
    update public.reports r set handled_at = now(), outcome = case when hide then 'hidden' else 'kept' end
    where r.about = key and r.handled_at is null and r.created_at <= seen returning r.*
  )
  insert into private.moderation_log (moderator, action, kind, target, about, person, reporters, reasons, note, content, fine)
  select who, case when hide then 'hidden' else 'kept' end, what, now_id, key,
    coalesce((array_agg(d.reported_user))[1], before.person, case what
      when 'share' then (select s.owner from public.walk_shares s where s.id = now_id)
      when 'comment' then (select c.author from public.share_comments c where c.id = which)
      when 'message' then (select m.author from public.lobby_messages m where m.id = which)
      else (select p.id from public.profiles p where p.id = which) end),
    count(distinct d.reporter), coalesce(array_agg(distinct d.reason) filter (where d.reason is not null), before.reasons), why,
    said, case when not hide and what <> 'person' and seen > '-infinity' and said[array_upper(said, 1)] = says then says end
  from done d;
end;
$$;
create or replace function private.moderate(what text, which uuid, hide boolean, why text default 'reported')
returns void language sql security definer set search_path = '' as $$
  select private.settle(what, which, hide, why, null, 'infinity');
$$;

-- ---------- what reports do by themselves ----------
-- The same person reporting the same words again adds nothing while they wait, or once someone has looked and kept them.
create or replace function private.fill_report()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return new; end if;
  new.reporter := me; new.created_at := now(); new.handled_at := null; new.outcome := null; new.snapshot := null; new.source_key := null;
  if num_nonnulls(new.share_id, new.comment_id, new.message_id) > 1 then raise exception 'Report one thing at a time.' using errcode = 'check_violation'; end if;
  if new.share_id is not null then
    select jsonb_build_object('title', s.title, 'caption', s.caption, 'stops', s.stops, 'photo', s.photo_path), s.source_key into new.snapshot, new.source_key
      from public.walk_shares s where s.id = new.share_id and s.owner = new.reported_user and private.can_see_share(s.id, me);
  elsif new.comment_id is not null then
    select jsonb_build_object('body', c.body) into new.snapshot
      from public.share_comments c where c.id = new.comment_id and c.author = new.reported_user and private.can_see_share(c.share_id, me);
  elsif new.message_id is not null then
    select jsonb_build_object('body', m.body, 'place', m.place) into new.snapshot
      from public.lobby_messages m where m.id = new.message_id and m.author = new.reported_user and private.lobby_status(m.lobby_id, me) = 'joined';
  elsif private.can_see_person(new.reported_user, me) then
    select jsonb_build_object('name', p.display_name, 'username', p.username) into new.snapshot from public.profiles p where p.id = new.reported_user;
  end if;
  if new.snapshot is null or new.reported_user = me then raise exception 'That can’t be reported.' using errcode = 'check_violation'; end if;
  if exists (select 1 from public.reports r where r.reporter = me and r.snapshot = new.snapshot
      and r.reported_user = new.reported_user and r.comment_id is not distinct from new.comment_id and r.message_id is not distinct from new.message_id
      and r.source_key is not distinct from new.source_key and (r.share_id is null) = (new.share_id is null)
      and (r.handled_at is null or new.snapshot = (select l.fine from private.moderation_log l where l.about = r.about order by l.id desc limit 1))) then return null; end if;
  return new;
end;
$$;

-- Three people are enough to hide something until it's looked at. Counted: accounts at least a day old, whose reports
-- aren't mostly dismissed. Not counted: guests. All of them still reach the list.
-- shortcut: three aged accounts acting together can still hide a walk until someone looks; raise this once Community is
-- big enough that three strangers agreeing means less.
create function private.report_counts(who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u where u.id = who and u.is_anonymous is not true and u.created_at <= now() - interval '1 day')
    and (select count(*) filter (where r.outcome = 'kept') < 3 or count(*) filter (where r.outcome = 'kept') <= count(*) filter (where r.outcome = 'hidden')
      from public.reports r where r.reporter = who);
$$;
create or replace function private.hide_when_reported()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  what text := split_part(new.about, ':', 1);
  which uuid := coalesce(new.share_id, new.comment_id, new.message_id);
  before private.moderation_log;
begin
  if which is null then return new; end if; -- a person is only ever held back by hand
  perform pg_advisory_xact_lock(hashtextextended(new.about, 0)); -- two at the same moment each see the other
  if private.is_hidden(what, which) then return new; end if;
  select * into before from private.moderation_log l where l.about = new.about order by l.id desc limit 1;
  if before.fine = new.snapshot then return new; end if; -- someone looked at exactly this, and it's fine
  if (select count(distinct r.reporter) from public.reports r where r.about = new.about and r.handled_at is null and private.report_counts(r.reporter)
      and (before.fine is null or r.snapshot <> before.fine)) >= 3 then
    insert into private.hidden_content (kind, id) values (what, which) on conflict do nothing;
    insert into private.moderation_log (action, kind, target, about, person, reporters, reasons, content)
      select 'hidden by reports', what, which, new.about, new.reported_user, count(distinct r.reporter), array_agg(distinct r.reason), private.versions(new.about)
      from public.reports r where r.about = new.about and r.handled_at is null;
  end if;
  return new;
end;
$$;

-- A guest can be written to in a walk's conversation, so a guest can report what was written. Nothing else is open to them.
drop policy "Accounts only" on public.reports;
create policy "Accounts, or a message to a guest" on public.reports as restrictive for insert to authenticated
  with check (not private.is_guest() or message_id is not null);

-- ---------- for moderators ----------
create function private.last_decision(key text)
returns bigint language sql stable security definer set search_path = '' as $$
  select max(l.id) from private.moderation_log l where l.about = key;
$$;
create function private.moderators_only()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_moderator() then raise exception 'Only people who look after Community can do this.' using errcode = 'insufficient_privilege'; end if;
end;
$$;

/* How many things are waiting to be looked at; null for everyone who isn't a moderator. Never ones about you: someone else decides those. */
create function public.open_reports()
returns integer language sql stable security definer set search_path = '' as $$
  select case when private.is_moderator() then (select count(distinct r.about)::integer from public.reports r where r.handled_at is null and r.reported_user <> auth.uid()) end;
$$;

/* 'open': waiting, most reported first. 'decided': the latest decision on everything else, newest first. Who reported it
   isn't shown, nor a report about you, and of a conversation only the message that was reported. `decision` and
   `person_decision` are the last ones made on it and on the person: decide_report wants them back. */
create function public.report_cases(which text default 'open')
returns table (kind text, target uuid, person uuid, name text, username text, person_hidden boolean, hidden_before bigint, reporters bigint, reasons text[],
  content jsonb[], state text, now_says jsonb, place text, hidden boolean, first_at timestamptz, last_at timestamptz, action text, note text, decision bigint, person_decision bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.moderators_only();
  return query
  with cases as (
    select split_part(r.about, ':', 1) as kind, (array_agg(coalesce(r.share_id, r.comment_id, r.message_id, r.reported_user) order by r.created_at desc))[1] as target, r.about,
      r.reported_user as person, count(distinct r.reporter) as reporters, array_agg(distinct r.reason) as reasons,
      private.versions(r.about) as content, min(r.created_at) as first_at, max(r.created_at) as last_at, null::text as action, null::text as note
    from public.reports r where which = 'open' and r.handled_at is null and r.reported_user <> auth.uid() group by r.about, r.reported_user
    union all
    select l.kind, l.target, l.about, l.person, l.reporters, l.reasons, l.content, l.at, l.at, l.action, l.note
    from (select distinct on (l.about) l.* from private.moderation_log l order by l.about, l.id desc) l
    where which = 'decided' and l.person is distinct from auth.uid() and not exists (select 1 from public.reports r where r.about = l.about and r.handled_at is null)
  ), looked as (select c.*, private.says_now(c.kind, c.target, c.about) as says, c.content[array_upper(c.content, 1)] as latest from cases c)
  select c.kind, c.target, c.person, p.display_name, p.username, private.is_hidden('person', c.person),
    (select count(*) from (select distinct on (l.about) l.action from private.moderation_log l where l.person = c.person and l.about <> c.about order by l.about, l.id desc) l where l.action = 'hidden'),
    c.reporters, c.reasons, c.content, case when c.says is null then 'gone' when c.says <> c.latest then 'changed' else 'same' end,
    case when c.says <> c.latest then c.says end,
    case c.kind when 'share' then (select s.audience from public.walk_shares s where s.id = private.share_now(c.about))
      when 'comment' then (select s.title from public.share_comments t join public.walk_shares s on s.id = t.share_id where t.id = c.target) end,
    private.is_hidden(c.kind, coalesce(case when c.kind = 'share' then private.share_now(c.about) end, c.target)), c.first_at, c.last_at, c.action, c.note,
    private.last_decision(c.about), private.last_decision('person:' || c.person)
  from looked c left join public.profiles p on p.id = c.person
  order by (which = 'open') and private.is_hidden(c.kind, c.target) desc, case when which = 'open' then c.reporters end desc nulls last, c.last_at desc
  limit 100;
end;
$$;

/* hide: false keeps it, or puts it back. seen: the case's last_at, so a report you haven't read stays open. decision: the
   case's own, so a page loaded before someone else decided can't undo what they did. */
create function public.decide_report(kind text, target uuid, hide boolean, note text default null, seen timestamptz default null, decision bigint default null)
returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  key text := private.about(kind, target);
begin
  perform private.moderators_only();
  if kind is null or kind not in ('share', 'comment', 'message', 'person') or target is null or hide is null then raise exception 'Say what to decide.' using errcode = 'check_violation'; end if;
  -- only what someone reported, or the person who wrote it: this isn't a way to hide anything at all
  if not exists (select 1 from public.reports r where r.about = key or (kind = 'person' and r.reported_user = target))
    and not exists (select 1 from private.moderation_log l where l.about = key) then
    raise exception 'That hasn’t been reported.' using errcode = 'check_violation';
  end if;
  if auth.uid() = target or exists (select 1 from public.reports r where r.about = key and r.reported_user = auth.uid())
    or exists (select 1 from private.moderation_log l where l.about = key and l.person = auth.uid()) then
    raise exception 'This one is about you. Someone else has to decide it.' using errcode = 'insufficient_privilege';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(key, 0)); -- two people deciding at once: the second sees what the first did
  if decision is distinct from private.last_decision(key) then raise exception 'This changed while you were looking.' using errcode = 'PT409'; end if;
  perform private.settle(kind, target, hide, nullif(left(btrim(note), 300), ''), auth.uid(), coalesce(seen, 'infinity'));
end;
$$;

create function private.reported_photo(file text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_moderator() and exists (select 1 from public.reports r where r.snapshot ->> 'photo' = file and (r.handled_at is null or r.outcome = 'hidden'));
$$;
create policy "Moderators see a photo that was reported" on storage.objects for select to authenticated
  using (bucket_id = 'share-photos' and private.reported_photo(name));

-- ---------- someone held back ----------
-- Their walks, comments and messages already stop showing. This closes the rest: a request, an invitation, a link or a
-- shared walk's title all carry words or a name they chose to someone else. On the tables, so no way in is missed. The
-- friends they have stay, and see their name; leaving, removing and blocking still work.
-- shortcut: "I'd walk this" from them still counts, as a number with no name; leave it out if anyone uses it to annoy.
create function private.not_held_back()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_hidden('person', auth.uid()) then raise exception 'You can’t add people or edit walks with friends right now.' using errcode = 'insufficient_privilege'; end if;
  return new;
end;
$$;
create trigger held_back before insert or update of status on public.friendships for each row execute function private.not_held_back();
create trigger held_back before insert on public.lobby_members for each row execute function private.not_held_back();
create trigger held_back before insert on public.lobby_links for each row execute function private.not_held_back();
-- only these columns: deleting an account clears its name from updated_by, and that has to go through
create trigger held_back before insert or update of title, plan_date, stops on public.lobbies for each row execute function private.not_held_back();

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
    and not private.is_hidden('person', p.id)
  order by p.username
  limit 8;
$$;
create or replace function private.can_see_picture(path text, who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.avatar_path = path and split_part(path, '/', 1) = p.id::text
    and private.can_see_person(p.id, who) and (p.id = who or not private.is_hidden('person', p.id)));
$$;

revoke all on private.moderators, private.moderation_log from public, anon, authenticated;
revoke all on function private.is_moderator(), private.about(text, uuid), private.share_now(text), private.says_now(text, uuid, text),
  private.settle(text, uuid, boolean, text, uuid, timestamptz), private.moderate(text, uuid, boolean, text), private.fill_report(), private.report_counts(uuid),
  private.hide_when_reported(), private.versions(text, timestamptz), private.last_decision(text), private.moderators_only(), private.reported_photo(text), private.not_held_back() from public, anon, authenticated;
revoke all on function public.open_reports(), public.report_cases(text), public.decide_report(text, uuid, boolean, text, timestamptz, bigint) from public, anon;
grant execute on function private.reported_photo(text) to authenticated; -- asked by the photo policy
grant execute on function public.open_reports(), public.report_cases(text), public.decide_report(text, uuid, boolean, text, timestamptz, bigint) to authenticated;

commit;
