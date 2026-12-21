// Zero-loss import of the legacy profile JSON into items: the spec's explode mapping (prototype), run through the real
// put function, then the read-only check the lead runs on production. Fixture = production's shape on 19 Dec
// (counts and id kinds from read-only SELECTs, values synthetic).
import { boot, actor, ok, ids } from "./pglite.mjs";

const db = await boot();
const as = actor(db);
const { A } = ids;

const KNOWN = new Set(["completions", "customWalks", "favorites", "ranking", "plans", "lists", "taste", "myEvents", "removed", "resetAt", "name", "owner"]);
const isUuid = s => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s);
/** Legacy profile (already merged with the account row by the old mergeProfiles) -> items, in push order. */
export function explodeLegacy(p) {
  const items = [];
  const add = (key, value) => items.push({ key, value });
  const live = new Set();
  for (const c of [...(p.completions ?? [])].reverse()) // oldest first, so newer walks get newer server versions
    add(`walk:${c.id}`, { ...c, status: String(c.walkId).startsWith("logged:") || c.category === "Logged excursion" ? "logged" : "completed", measured: false });
  for (const w of p.customWalks ?? []) add(`custom:${w.id}`, w);
  for (const id of [...(p.favorites ?? [])].reverse()) add(`fav:${id}`, {});
  if (p.ranking?.length) add("ranking:all", { ids: p.ranking });
  for (const plan of p.plans ?? []) add(`plan:${plan.walkId}`, plan);
  for (const list of p.lists ?? []) {
    add(`list:${list.id}`, { name: list.name, createdAt: list.createdAt ?? null });
    for (const walk of [...(list.walkIds ?? [])].reverse()) add(`member:${list.id}|${walk}`, { list: list.id, walk });
  }
  for (const category of p.taste?.off ?? []) add(`taste:${category}`, {});
  for (const id of p.taste?.notFor ?? []) add(`notfor:${id}`, {});
  for (const event of p.myEvents ?? []) add(`event:${event.id}`, event);
  for (const [key, v] of Object.entries(p)) if (!KNOWN.has(key)) add(`setting:${key}`, { v });
  items.forEach(it => live.add(it.key));
  for (const r of p.removed ?? []) {
    const keys = /^(fav|plan|taste|notfor):/.test(r) ? [r]
      : isUuid(r) ? [`walk:${r}`, `event:${r}`]
      : /^(custom|logged|saved|share|draft|preview|lobby):/.test(r) ? [`custom:${r}`]
      : r.startsWith("list:") ? [`list:${r}`] : [`custom:${r}`];
    for (const key of keys) if (!live.has(key)) items.push({ key, deleted: true });
  }
  return items;
}

const uuid = i => `5d1c0000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const walkIds = ["esplanade", "north-end", "beacon-hill", "back-bay", "seaport", "harvard-sq", "jp-pond", "lobby:" + uuid(90), "custom:" + uuid(91), "logged:" + uuid(92), "logged:" + uuid(93), "preview:1766150000000"];
const path = Array.from({ length: 60 }, (_, i) => [42.35 + i / 1e4, -71.06 - i / 1e4]);
const production = {
  completions: walkIds.map((walkId, i) => ({ id: uuid(i), walkId, title: `Walk ${i}`, area: "Boston", category: walkId.startsWith("logged:") ? "Logged excursion" : "Food", tStation: null, tLines: [], path, stops: 4, miles: 1.2, minutes: 70, completedAt: `2026-12-${String(i + 1).padStart(2, "0")}T15:00:00.000Z`, priceCategory: "FREE", peopleWith: 0, comments: null, photoPaths: [], activityId: null })),
  customWalks: [...Array.from({ length: 8 }, (_, i) => "custom:" + uuid(100 + i)), "logged:" + uuid(92), "logged:" + uuid(93), "saved:" + uuid(110)]
    .map(id => ({ id, title: id, area: "Boston", category: "Custom", stops: [{ id: "s", name: "Stop", point: [42.35, -71.06] }], path, legs: Array.from({ length: 4 }, () => ({ steps: Array.from({ length: 40 }, () => ({ text: "Walk north on Charles St", meters: 80 })) })), durationMin: 60 })),
  favorites: ["custom:" + uuid(100), "esplanade"],
  ranking: ["esplanade", "north-end", "seaport"],
  removed: ["notfor:jp-pond", "notfor:seaport", "notfor:back-bay"],
  taste: { off: [], notFor: [] },
  lists: [], plans: [], myEvents: [],
  avatarPath: "preset:fox",
};
const variety = {
  completions: [], customWalks: [], favorites: ["a", "b"], ranking: [], myEvents: [{ id: uuid(300), name: "Gig", startsAt: "2026-12-30T01:00:00Z", point: [42.3, -71.1] }],
  plans: [{ walkId: "a", day: "2026-12-24", with: "friends", startMin: 720, savedAt: "2026-12-19T10:00:00Z" }],
  lists: [{ id: "list:" + uuid(200), name: "Rainy days", walkIds: ["a", "custom:" + uuid(201)], createdAt: "2026-12-01T00:00:00Z" }],
  taste: { off: ["Food & drink"], notFor: ["c"] },
  removed: ["fav:z", "plan:y", uuid(400), "custom:" + uuid(401), "list:" + uuid(402), "taste:Museums"],
};

// The read-only production check: every legacy id must exist as an item key (live, or deleted later by the user).
const MISSING = `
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
    where k not in ('completions','customWalks','favorites','ranking','plans','lists','taste','myEvents','removed','resetAt','name','owner')
)
select l.user_id, l.k from legacy l
where not exists (select 1 from public.profile_items i where i.user_id = l.user_id and i.key = l.k)
  and not exists (select 1 from public.profile_items r where r.user_id = l.user_id and r.key = 'reset:all')`;
const COUNTS = `
select s.user_id,
  jsonb_array_length(coalesce(s.data -> 'completions', '[]')) legacy_walks,
  (select count(*) from public.profile_items i where i.user_id = s.user_id and i.kind = 'walk') walk_items,
  jsonb_array_length(coalesce(s.data -> 'customWalks', '[]')) legacy_custom,
  (select count(*) from public.profile_items i where i.user_id = s.user_id and i.kind = 'custom' and not i.deleted) custom_items,
  jsonb_array_length(coalesce(s.data -> 'favorites', '[]')) legacy_favs,
  (select count(*) from public.profile_items i where i.user_id = s.user_id and i.kind = 'fav' and not i.deleted) fav_items,
  jsonb_array_length(coalesce(s.data -> 'removed', '[]')) legacy_removed,
  (select count(*) from public.profile_items i where i.user_id = s.user_id and i.deleted) deleted_items
from public.profile_state s`;

async function importAs(user, profile) {
  const items = explodeLegacy(profile);
  const outcomes = [];
  for (let i = 0; i < items.length; i += 100)
    outcomes.push(...(await as(user, `select * from public.put_profile_items($1::jsonb, 0)`, [JSON.stringify(items.slice(i, i + 100))])).rows);
  return { items, outcomes };
}

await as(A, `insert into public.profile_state (data) values ($1)`, [JSON.stringify(production)]);
const size = (await db.query(`select pg_column_size(data) n from public.profile_state where user_id = $1`, [A])).rows[0].n;
const first = await importAs(A, production);
ok("production-shaped profile imports: every item lands", first.outcomes.every(o => o.outcome === "applied"),
  `${first.items.length} items (${size} bytes legacy jsonb); kinds ${JSON.stringify(first.items.reduce((m, it) => ({ ...m, [it.key.split(":")[0]]: (m[it.key.split(":")[0]] ?? 0) + 1 }), {}))}`);
const counts = (await db.query(COUNTS)).rows[0];
ok("per-kind counts match the legacy arrays (12 walks, 11 custom, 2 favourites, 3 removed -> 3 tombstones)",
  Number(counts.walk_items) === 12 && Number(counts.custom_items) === 11 && Number(counts.fav_items) === 2 && Number(counts.deleted_items) === 3, JSON.stringify(counts));
let missing = (await db.query(MISSING)).rows;
ok("id containment: 0 legacy ids without an item", missing.length === 0, JSON.stringify(missing.slice(0, 3)));
const statuses = (await db.query(`select value ->> 'status' s, count(*)::int n from public.profile_items where user_id = $1 and kind = 'walk' group by 1 order by 1`, [A])).rows;
ok("logged walks import as 'logged', the rest as 'completed', all marked measured: false (planned stats, not actual)",
  JSON.stringify(statuses) === JSON.stringify([{ s: "completed", n: 10 }, { s: "logged", n: 2 }]));
const second = await importAs(A, production);
ok("importing again is a no-op (every item a conflict with an equal server value)", second.outcomes.every(o => o.outcome === "conflict"));
const fav = (await db.query(`select version from public.profile_items where user_id = $1 and key = 'fav:esplanade'`, [A])).rows[0].version;
await as(A, `select * from public.put_profile_items($1::jsonb, 0)`, [JSON.stringify([{ key: "fav:esplanade", deleted: true, base: Number(fav) }])]);
const third = await importAs(A, production);
const favAfter = (await db.query(`select deleted from public.profile_items where user_id = $1 and key = 'fav:esplanade'`, [A])).rows[0];
ok("a re-import never resurrects what the user deleted after migrating (import = create if missing)", favAfter.deleted === true && third.outcomes.every(o => o.outcome === "conflict"));
await db.query(`delete from public.profile_items where user_id = $1 and key = $2`, [A, "custom:" + "custom:" + uuid(103)]);
missing = (await db.query(MISSING)).rows;
ok("negative control: a lost item is reported by the containment check", missing.length === 1 && missing[0].k.includes(uuid(103)));

const { B } = ids;
await as(B, `insert into public.profile_state (data) values ($1)`, [JSON.stringify(variety)]);
const v = await importAs(B, variety);
const bMissing = (await db.query(MISSING)).rows.filter(r => r.user_id === B);
const bKeys = (await as(B, `select key, deleted from public.profile_items order by key`)).rows;
ok("lists become a list row plus one row per member; plans, tastes, hidden walks, events and settings import",
  v.outcomes.every(o => o.outcome === "applied") && bMissing.length === 0 && bKeys.filter(k => k.key.startsWith("member:")).length === 2,
  bKeys.map(k => k.key + (k.deleted ? " (deleted)" : "")).join(", "));
ok("legacy deletions become deleted rows of the right kind (a bare uuid as both walk and event)",
  ["fav:z", "plan:y", `walk:${uuid(400)}`, `event:${uuid(400)}`, `custom:custom:${uuid(401)}`, `list:list:${uuid(402)}`, "taste:Museums"].every(k => bKeys.some(x => x.key === k && x.deleted)));

const bFav = (await as(B, `select key from public.profile_items where kind = 'fav' and not deleted order by version desc`)).rows.map(r => r.key);
ok("favourites keep newest-first order through server version order (legacy [a, b] -> a newest)", bFav.join(",") === "fav:a,fav:b", bFav.join(","));
