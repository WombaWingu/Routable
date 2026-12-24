-- After the sync release, read-only, on production (docs/architecture/deploy-and-rollback.md): what someone's old profile has and
-- their records don't, live or deleted later. Nobody should be listed, except people who haven't opened the new version yet.
with s as (select user_id, data from public.profile_state),
legacy as (
  select user_id, 'walk:' || (c ->> 'id') k from s, jsonb_array_elements(coalesce(data -> 'completions', '[]')) c
  union all select user_id, 'custom:' || (w ->> 'id') from s, jsonb_array_elements(coalesce(data -> 'customWalks', '[]')) w
  union all select user_id, 'fav:' || (f #>> '{}') from s, jsonb_array_elements(coalesce(data -> 'favorites', '[]')) f
  union all select user_id, 'plan:' || (p ->> 'walkId') from s, jsonb_array_elements(coalesce(data -> 'plans', '[]')) p
  union all select user_id, 'list:' || (l ->> 'id') from s, jsonb_array_elements(coalesce(data -> 'lists', '[]')) l
  union all select user_id, 'member:' || (l ->> 'id') || '|' || (m #>> '{}') from s, jsonb_array_elements(coalesce(data -> 'lists', '[]')) l, jsonb_array_elements(coalesce(l -> 'walkIds', '[]')) m
  union all select user_id, 'taste:' || (t #>> '{}') from s, jsonb_array_elements(coalesce(data #> '{taste,off}', '[]')) t
  union all select user_id, 'notfor:' || (t #>> '{}') from s, jsonb_array_elements(coalesce(data #> '{taste,notFor}', '[]')) t
  union all select user_id, 'event:' || (e ->> 'id') from s, jsonb_array_elements(coalesce(data -> 'myEvents', '[]')) e
  union all select user_id, 'ranking:all' from s where jsonb_array_length(coalesce(data -> 'ranking', '[]')) > 0
  union all select user_id, 'setting:' || k from s, jsonb_object_keys(data) k
    where k not in ('completions','customWalks','favorites','ranking','plans','lists','taste','myEvents','removed','resetAt','rankedAt','turnedAt','name','owner')
)
select l.user_id, l.k from legacy l
where not exists (select 1 from public.profile_items i where i.user_id = l.user_id and i.key = l.k)
  and not exists (select 1 from public.profile_items r where r.user_id = l.user_id and r.key = 'reset:all');
