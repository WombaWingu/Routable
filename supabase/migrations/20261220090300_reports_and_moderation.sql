-- Reporting anything someone else wrote, and what happens then. Needs the three files before it. NOT APPLIED.
--
-- A report keeps a copy of what was reported (it may be edited or deleted before anyone looks). Three different
-- accounts reporting the same thing hides it until the owner decides. The owner works in the SQL editor:
--   select * from private.moderation_queue;
--   select private.moderate('share' | 'comment' | 'message' | 'person', '<id>', true | false, 'why');

begin;

alter table public.reports
  add column comment_id uuid, add column message_id uuid, -- no foreign keys: the report outlives what it's about
  add column snapshot jsonb,
  add column handled_at timestamptz;
alter table public.reports drop constraint reports_reason_check;
alter table public.reports add constraint reports_reason_check check (reason in ('spam', 'offensive', 'harassment', 'private', 'unsafe', 'other'));
create index reports_share_idx on public.reports (share_id) where share_id is not null;
create index reports_comment_idx on public.reports (comment_id) where comment_id is not null;
create index reports_message_idx on public.reports (message_id) where message_id is not null;

-- Only something you can see, by the person you named; the copy and the times are the server's.
create function private.fill_report()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return new; end if;
  new.reporter := me; new.created_at := now(); new.handled_at := null; new.snapshot := null;
  if num_nonnulls(new.share_id, new.comment_id, new.message_id) > 1 then raise exception 'Report one thing at a time.' using errcode = 'check_violation'; end if;
  if new.share_id is not null then
    select jsonb_build_object('title', s.title, 'caption', s.caption, 'stops', s.stops, 'photo', s.photo_path) into new.snapshot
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
  return new;
end;
$$;
create trigger limit_reports before insert on public.reports for each row execute function private.limit_writes('report', '1 day', '20');
create trigger fill_report before insert on public.reports for each row execute function private.fill_report();

create function private.hide_when_reported()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  what text := case when new.share_id is not null then 'share' when new.comment_id is not null then 'comment' when new.message_id is not null then 'message' end;
  which uuid := coalesce(new.share_id, new.comment_id, new.message_id);
begin
  if what is null then return new; end if; -- a person is only ever held back by hand
  -- reports the owner has already looked at don't count again
  if (select count(distinct r.reporter) from public.reports r where r.handled_at is null
      and coalesce(r.share_id, r.comment_id, r.message_id) = which) >= 3 then
    insert into private.hidden_content (kind, id) values (what, which) on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger hide_when_reported after insert on public.reports for each row execute function private.hide_when_reported();

create view private.moderation_queue as
  select case when r.share_id is not null then 'share' when r.comment_id is not null then 'comment' when r.message_id is not null then 'message' else 'person' end as kind,
    coalesce(r.share_id, r.comment_id, r.message_id, r.reported_user) as id, r.reported_user, count(distinct r.reporter) as reporters,
    array_agg(distinct r.reason) as reasons, (array_agg(r.snapshot order by r.created_at desc))[1] as content, min(r.created_at) as first_reported
  from public.reports r where r.handled_at is null
  group by 1, 2, 3 order by reporters desc, first_reported;

create function private.moderate(what text, which uuid, hide boolean, why text default 'reported')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if hide then insert into private.hidden_content (kind, id, reason) values (what, which, why) on conflict (kind, id) do update set reason = excluded.reason;
  else delete from private.hidden_content h where h.kind = what and h.id = which; end if;
  update public.reports r set handled_at = now() where r.handled_at is null
    and case what when 'share' then r.share_id when 'comment' then r.comment_id when 'message' then r.message_id
      else case when r.share_id is null and r.comment_id is null and r.message_id is null then r.reported_user end end = which;
end;
$$;

revoke all on private.moderation_queue from public, anon, authenticated;
revoke all on function private.fill_report(), private.hide_when_reported(), private.moderate(text, uuid, boolean, text) from public, anon, authenticated;

commit;
