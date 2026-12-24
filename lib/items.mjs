// Profile items (docs/designs/2026-12-19-p0-sync-foundation.md §2, §4.3, §5.3, §6.1): one row per walk, favourite, plan…
// keyed "<kind>:<id>". This file is pure: the legacy profile mapping both ways, the diff that turns an updateProfile edit
// into item writes, and the one merge the device runs when its change meets a newer one.

export const kindOf = key => String(key).slice(0, String(key).indexOf(":"));
export const RECORD_KINDS = new Set(["walk", "memory", "custom", "list", "event"]);   // delete wins
export const FLAG_KINDS = new Set(["fav", "member", "taste", "notfor"]);              // on or off

/** Equal content, whatever the key order (jsonb hands objects back with its own key order). */
export const same = (a, b) => stable(a) === stable(b);
const stable = v => JSON.stringify(v ?? null, (_k, x) => (x && typeof x === "object" && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x));

const SET_FIELDS = new Set(["visited", "skipped"]);
/**
 * (server ∪ added here) − removed here, where added and removed are this device's changes since the base. A side that
 * isn't a list counts as an empty one (P5-5): a malformed row must never stop a device's sync.
 */
export function setMerge(base, local, server) {
  const list = x => (Array.isArray(x) ? x : []);
  [base, local, server] = [list(base), list(local), list(server)];
  const added = [...local, ...server].filter(x => !base.includes(x));
  const removed = base.filter(x => !local.includes(x) || !server.includes(x));
  return [...new Set([...base, ...added])].filter(x => !removed.includes(x) || added.includes(x));
}

/**
 * base, local, server: { value, deleted } (base null: this device never saw the server's row). Returns what this device
 * should hold: delete wins for records unless local.restore; a flag turned on again here wins; otherwise each field this
 * device didn't change takes the server's value. Validated over every interleaving (supabase/tests/interleave.test.mjs).
 */
export function merge3(kind, base, local, server) {
  if (server.deleted && RECORD_KINDS.has(kind) && !local.restore) return { deleted: true, value: null };
  if (local.deleted) return { deleted: true, value: null };
  if (server.deleted) return { deleted: false, value: local.value };
  const value = {};
  for (const f of new Set([...Object.keys(server.value ?? {}), ...Object.keys(local.value ?? {})])) {
    const b = base?.value?.[f], l = local.value?.[f], s = server.value?.[f];
    const v = SET_FIELDS.has(f) ? setMerge(b, l, s) : same(l, b) ? s : l;
    if (v !== undefined) value[f] = v;
  }
  return { deleted: false, value };
}

// ---- the legacy profile (lib/profile-store.mjs's shape) ----------------------------------------------------------------
const KNOWN = new Set(["completions", "customWalks", "favorites", "ranking", "plans", "lists", "taste", "myEvents", "removed", "resetAt", "rankedAt", "turnedAt", "name", "owner"]);   // rankedAt, turnedAt: a record has the server's order
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const loggedWalk = c => String(c.walkId).startsWith("logged:") || c.category === "Logged excursion";

/**
 * Legacy profile -> items in write order (older first, so newer things get newer versions). The mapping validated
 * against production's shape (supabase/tests/backfill.test.mjs); a walk record that already has a status keeps it, so a
 * view built from records explodes back to the same records.
 */
export function explodeLegacy(p) {
  const items = [];
  const add = (key, value) => items.push({ key, value, deleted: false });
  for (const c of [...(p.completions ?? [])].reverse())
    add(`walk:${c.id}`, { ...c, status: c.status ?? (loggedWalk(c) ? "logged" : "completed"), measured: c.measured ?? false });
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
  const live = new Set(items.map(it => it.key));
  for (const r of p.removed ?? []) {
    const keys = /^(fav|plan|taste|notfor):/.test(r) ? [r]
      : UUID.test(r) ? [`walk:${r}`, `event:${r}`]
      : r.startsWith("list:") ? [`list:${r}`] : [`custom:${r}`];
    for (const key of keys) if (!live.has(key)) items.push({ key, value: null, deleted: true });
  }
  return items;
}

/** In history: finished, logged, and ended early when kept; never in progress (the designer's rule, §2.2). */
export const inHistory = v => v?.status === "completed" || v?.status === "logged" || (v?.status === "ended_early" && v.kept !== false);
const when = c => String(c.completedAt ?? c.endedAt ?? "");

/**
 * Items in version order (oldest first) -> the legacy-shaped view the app reads. Favourites and list members newest
 * first; history newest first by time; lists by creation; everything else in version order, as the app appends.
 * shortcut: the guest's display name isn't an item (it never left the device); the wiring keeps it beside the view.
 */
export function buildView(items) {
  const view = { completions: [], customWalks: [], favorites: [], ranking: [], plans: [], lists: [], taste: { off: [], notFor: [] }, myEvents: [] };
  const lists = new Map(), members = [];
  for (const { key, value, deleted } of items) {
    if (deleted) continue;
    const kind = kindOf(key), id = key.slice(kind.length + 1);
    if (kind === "walk") { if (inHistory(value)) view.completions.push(value); }
    else if (kind === "custom") view.customWalks.push(value);
    else if (kind === "fav") view.favorites.unshift(id);
    else if (kind === "ranking") view.ranking = value.ids ?? [];
    else if (kind === "plan") view.plans.push(value);
    else if (kind === "list") lists.set(id, { id, name: value.name, createdAt: value.createdAt ?? null, walkIds: [] });
    else if (kind === "member") members.push(value);
    else if (kind === "taste") view.taste.off.push(id);
    else if (kind === "notfor") view.taste.notFor.push(id);
    else if (kind === "event") view.myEvents.push(value);
    else if (kind === "setting") view[id] = value.v;
  }
  for (const m of members) lists.get(m.list)?.walkIds.unshift(m.walk);
  view.lists = [...lists.values()].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  view.completions.reverse().sort((a, b) => when(b).localeCompare(when(a)));
  return view;
}

/** One updateProfile edit -> the item writes it means. removed and its tombstones are ignored: deletion is a row state now. */
export function diffViews(old, next) {
  const before = new Map(explodeLegacy({ ...old, removed: [] }).map(it => [it.key, it.value]));
  const after = new Map(explodeLegacy({ ...next, removed: [] }).map(it => [it.key, it.value]));
  const writes = [];
  for (const [key, value] of after) if (!before.has(key) || !same(before.get(key), value)) writes.push({ key, value, deleted: false });
  for (const key of before.keys()) if (!after.has(key)) writes.push({ key, value: null, deleted: true });
  return writes;
}
