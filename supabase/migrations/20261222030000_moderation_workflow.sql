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

-- ---------- what was decided ----------
create table private.moderation_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  moderator uuid references auth.users(id) on delete set null, -- null: the SQL editor, or enough reports
  action text not null check (action in ('hidden', 'kept', 'hidden by reports')),
  kind text not null, target uuid not null, about text not null,
  person uuid references public.profiles(id) on delete cascade, -- goes with their account, as reports about them do
  reporters integer not null default 0, reasons text[], note text, content jsonb
);
create index moderation_log_about_idx on private.moderation_log (about, id desc);
create index moderation_log_person_idx on private.moderation_log (person);
insert into private.moderation_log (at, action, kind, target, about, person, note)
  select h.hidden_at, 'hidden', h.kind, h.id, private.about(h.kind, h.id), case when h.kind = 'person' then p.id else h.owner end, h.reason
  from private.hidden_content h left join public.profiles p on p.id = h.id;

-- Every decision goes through here: reports that came in after `seen` stay open.
create function private.settle(what text, which uuid, hide boolean, why text, who uuid, seen timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  key text := private.about(what, which);
  now_id uuid := case when what = 'share' then coalesce(private.share_now(key), which) else which end;
  before private.moderation_log;
begin
  select * into before from private.moderation_log l where l.about = key order by l.id desc limit 1;
  if hide then insert into private.hidden_content (kind, id, reason) values (what, now_id, coalesce(why, 'reported')) on conflict (kind, id) do update set reason = excluded.reason;
  else delete from private.hidden_content h where h.kind = what and (h.id in (which, now_id) or (what = 'share' and 'share:' || h.owner::text || ':' || h.source_key = key)); end if;
  with done as (
    update public.reports r set handled_at = now(), outcome = case when hide then 'hidden' else 'kept' end
    where r.about = key and r.handled_at is null and r.created_at <= seen returning r.*
  )
  insert into private.moderation_log (moderator, action, kind, target, about, person, reporters, reasons, note, content)
  select who, case when hide then 'hidden' else 'kept' end, what, now_id, key,
    coalesce((array_agg(d.reported_user))[1], before.person, case what
      when 'share' then (select s.owner from public.walk_shares s where s.id = now_id)
      when 'comment' then (select c.author from public.share_comments c where c.id = which)
      when 'message' then (select m.author from public.lobby_messages m where m.id = which)
      else (select p.id from public.profiles p where p.id = which) end),
    count(distinct d.reporter), coalesce(array_agg(distinct d.reason) filter (where d.reason is not null), before.reasons), why,
    coalesce((array_agg(d.snapshot order by d.created_at desc))[1], before.content, private.says_now(what, which, key))
  from done d;
end;
$$;
create or replace function private.moderate(what text, which uuid, hide boolean, why text default 'reported')
returns void language sql security definer set search_path = '' as $$
  select private.settle(what, which, hide, why, null, 'infinity');
$$;

-- ---------- what reports do by themselves ----------
-- The same person reporting the same words again adds nothing, open or answered. A person can be reported again later:
-- it may be for something new.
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
      and (r.handled_at is null or r.about not like 'person:%')) then return null; end if;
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
  if which is null or private.is_hidden(what, which) then return new; end if; -- a person is only ever held back by hand
  select * into before from private.moderation_log l where l.about = new.about order by l.id desc limit 1;
  if before.action = 'kept' and before.content = new.snapshot then return new; end if; -- someone looked at exactly this, and it's fine
  if (select count(distinct r.reporter) from public.reports r where r.about = new.about and r.handled_at is null and private.report_counts(r.reporter)
      and (before.action is distinct from 'kept' or r.snapshot is distinct from before.content)) >= 3 then
    insert into private.hidden_content (kind, id) values (what, which) on conflict do nothing;
    insert into private.moderation_log (action, kind, target, about, person, reporters, reasons, content)
      select 'hidden by reports', what, which, new.about, new.reported_user, count(distinct r.reporter), array_agg(distinct r.reason), new.snapshot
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
create function private.moderators_only()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_moderator() then raise exception 'Only people who look after Community can do this.' using errcode = 'insufficient_privilege'; end if;
end;
$$;

/* How many things are waiting to be looked at; null for everyone who isn't a moderator. */
create function public.open_reports()
returns integer language sql stable security definer set search_path = '' as $$
  select case when private.is_moderator() then (select count(distinct r.about)::integer from public.reports r where r.handled_at is null) end;
$$;

/* 'open': waiting, most reported first. 'decided': the latest decision on everything else, newest first. Who reported it
   isn't shown, and of a conversation only the message that was reported. */
create function public.report_cases(which text default 'open')
returns table (kind text, target uuid, person uuid, name text, username text, person_hidden boolean, hidden_before bigint, reporters bigint, reasons text[],
  content jsonb, state text, now_says jsonb, place text, hidden boolean, first_at timestamptz, last_at timestamptz, action text, note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.moderators_only();
  return query
  with cases as (
    select split_part(r.about, ':', 1) as kind, (array_agg(coalesce(r.share_id, r.comment_id, r.message_id, r.reported_user) order by r.created_at desc))[1] as target, r.about,
      r.reported_user as person, count(distinct r.reporter) as reporters, array_agg(distinct r.reason) as reasons,
      (array_agg(r.snapshot order by r.created_at desc))[1] as content, min(r.created_at) as first_at, max(r.created_at) as last_at, null::text as action, null::text as note
    from public.reports r where which = 'open' and r.handled_at is null group by r.about, r.reported_user
    union all
    select l.kind, l.target, l.about, l.person, l.reporters, l.reasons, l.content, l.at, l.at, l.action, l.note
    from (select distinct on (l.about) l.* from private.moderation_log l order by l.about, l.id desc) l
    where which = 'decided' and not exists (select 1 from public.reports r where r.about = l.about and r.handled_at is null)
  ), looked as (select c.*, private.says_now(c.kind, c.target, c.about) as says from cases c)
  select c.kind, c.target, c.person, p.display_name, p.username, private.is_hidden('person', c.person),
    (select count(distinct l.about) from private.moderation_log l where l.person = c.person and l.action = 'hidden' and l.about <> c.about),
    c.reporters, c.reasons, c.content, case when c.says is null then 'gone' when c.says = c.content then 'same' else 'changed' end,
    case when c.says <> c.content then c.says end,
    case c.kind when 'share' then (select s.audience from public.walk_shares s where s.id = private.share_now(c.about))
      when 'comment' then (select s.title from public.share_comments t join public.walk_shares s on s.id = t.share_id where t.id = c.target) end,
    private.is_hidden(c.kind, coalesce(case when c.kind = 'share' then private.share_now(c.about) end, c.target)), c.first_at, c.last_at, c.action, c.note
  from looked c left join public.profiles p on p.id = c.person
  order by (which = 'open') and private.is_hidden(c.kind, c.target) desc, case when which = 'open' then c.reporters end desc nulls last, c.last_at desc
  limit 100;
end;
$$;

/* hide: false keeps it, or puts it back. seen: the case's last_at, so a report you haven't read stays open. */
create function public.decide_report(kind text, target uuid, hide boolean, note text default null, seen timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  perform private.moderators_only();
  if kind is null or kind not in ('share', 'comment', 'message', 'person') or target is null or hide is null then raise exception 'Say what to decide.' using errcode = 'check_violation'; end if;
  -- only what someone reported, or the person who wrote it: this isn't a way to hide anything at all
  if not exists (select 1 from public.reports r where r.about = private.about(kind, target) or (kind = 'person' and r.reported_user = target))
    and not exists (select 1 from private.moderation_log l where l.about = private.about(kind, target)) then
    raise exception 'That hasn’t been reported.' using errcode = 'check_violation';
  end if;
  perform private.settle(kind, target, hide, nullif(left(btrim(note), 300), ''), auth.uid(), coalesce(seen, 'infinity'));
end;
$$;

create function private.reported_photo(file text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_moderator() and exists (select 1 from public.reports r where r.snapshot ->> 'photo' = file and (r.handled_at is null or r.outcome = 'hidden'));
$$;
create policy "Moderators see a photo that was reported" on storage.objects for select to authenticated
  using (bucket_id = 'share-photos' and private.reported_photo(name));

-- Someone held back can't reach new people by asking or inviting them: a request carries their name, an invitation a title
-- they chose. The friends and walks they have stay as they are.
create function private.not_held_back()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_hidden('person', auth.uid()) then raise exception 'You can’t add or invite people right now.' using errcode = 'insufficient_privilege'; end if;
  return new;
end;
$$;
create trigger held_back_cannot_ask before insert on public.friendships for each row execute function private.not_held_back();
create trigger held_back_cannot_invite before insert on public.lobby_members for each row when (new.status = 'invited') execute function private.not_held_back();

revoke all on private.moderators, private.moderation_log from public, anon, authenticated;
revoke all on function private.is_moderator(), private.about(text, uuid), private.share_now(text), private.says_now(text, uuid, text),
  private.settle(text, uuid, boolean, text, uuid, timestamptz), private.moderate(text, uuid, boolean, text), private.fill_report(), private.report_counts(uuid),
  private.hide_when_reported(), private.moderators_only(), private.reported_photo(text), private.not_held_back() from public, anon, authenticated;
revoke all on function public.open_reports(), public.report_cases(text), public.decide_report(text, uuid, boolean, text, timestamptz) from public, anon;
grant execute on function private.reported_photo(text) to authenticated; -- asked by the photo policy
grant execute on function public.open_reports(), public.report_cases(text), public.decide_report(text, uuid, boolean, text, timestamptz) to authenticated;

commit;
