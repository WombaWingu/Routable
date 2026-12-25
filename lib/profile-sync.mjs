// Walk history that follows the account: the profile JSON (lib/profile-store.mjs) mirrored to profile_state, merged
// with whatever this browser already has, plus the walk log (walk_events: started / finished, by day).
// Nothing here stores a position, a GPS trail or a photo.
import { deleteFiles } from "./account.mjs";
import { forgetMemories } from "./own-storage.mjs";
import { whole } from "./profile-store.mjs";

const byId = (items = []) => new Map(items.filter(item => item?.id).map(item => [item.id, item]));
const uniq = list => [...new Set(list)];

/**
 * One profile from this browser's and the account's. Nothing that was finished, hearted or saved on either side is
 * lost; anything deleted on either side (profile.removed: completion and walk ids) stays deleted.
 * Ranking: the order ranked last wins (else the account's) and walks ranked only on the other side are added at the end.
 * Planned days: the one picked last, per walk. Which of them are done isn't kept (stillPlanned in lib/walk-days.mjs).
 * What you like (profile.preferences): as it was last changed, on either side; a setting, so deleting history leaves it.
 * Un-hearting and clearing a day leave "fav:<id>" / "plan:<id>" in removed, so they stay undone too. Given again, whichever
 * came last wins (turnedAt, below). A mark without a time was left by an older version of the app, so it's the older one.
 */
export function mergeProfiles(local = {}, remote = {}) {
  // History deleted on another phone: this side's copy predates it, so only what happened after the reset survives.
  if (remote.resetAt && String(remote.resetAt) > String(local.resetAt ?? "")) {
    const after = item => String(item.completedAt ?? item.savedAt ?? "") > String(remote.resetAt);
    local = { name: local.name, owner: local.owner, resetAt: remote.resetAt, ...(local.preferences && { preferences: local.preferences }),
      completions: (local.completions ?? []).filter(after), plans: (local.plans ?? []).filter(after) };
  }
  const resetAt = [local.resetAt, remote.resetAt].filter(Boolean).sort().at(-1) ?? null;
  const turnedAt = {};
  for (const side of [remote, local]) for (const [key, at] of Object.entries(side.turnedAt ?? {})) turnedAt[key] = Math.max(at, turnedAt[key] ?? 0);
  // gone, if the side that says so is the one that turned it last
  const removed = uniq([remote, local].flatMap(side => (side.removed ?? []).filter(key => (side.turnedAt?.[key] ?? 0) === (turnedAt[key] ?? 0))));
  const gone = new Set(removed);
  // where somebody put a place on their map (lib/visits.mjs, putOnMap) goes along with whichever copy of the walk is kept: the later hand wins, and a damaged one never
  const hand = stop => Array.isArray(stop?.spot) && [0, 1, 2].every(i => Number.isFinite(stop.spot[i])) ? stop.spot[2] : -1;
  const spots = (kept, other, list) => !Array.isArray(kept[list]) || !Array.isArray(other?.[list]) || !other[list].some(stop => hand(stop) >= 0) ? kept
    : { ...kept, [list]: kept[list].map((stop, i) => { const theirs = other[list][i]; return theirs?.name === stop?.name && hand(theirs) > hand(stop) ? { ...stop, spot: theirs.spot } : stop; }) };
  const union = (a = [], b = []) => [...new Map([...byId(b), ...byId(a)]).values()].filter(item => !gone.has(item.id));
  // one time through a walk is one entry, as it last ended (ended early, then resumed and finished); a tie keeps what either side added
  const finishes = byId(remote.completions);
  for (const [id, mine] of byId(local.completions)) {
    const theirs = finishes.get(id);
    finishes.set(id, !theirs ? mine : String(mine.completedAt) > String(theirs.completedAt) ? spots(mine, theirs, "walked")
      : mine.completedAt === theirs.completedAt ? spots({ ...theirs, ...mine }, theirs, "walked") : spots(theirs, mine, "walked"));
  }
  const completions = [...finishes.values()].filter(item => !gone.has(item.id))
    .sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
  // the order ranked last wins (rankedAt), else the account's; walks ranked only on the other side go at the end
  const newest = String(local.rankedAt ?? "") > String(remote.rankedAt ?? "") ? [local, remote] : [remote, local];
  const ranking = uniq(newest.flatMap(side => side.ranking ?? [])).filter(id => !gone.has(id));
  const favorites = uniq([...(local.favorites ?? []), ...(remote.favorites ?? [])]).filter(id => !gone.has(id) && !gone.has(`fav:${id}`));
  const preferences = [remote.preferences, local.preferences].filter(Boolean).sort((a, b) => String(a.at ?? "").localeCompare(String(b.at ?? ""))).at(-1);
  const plans = new Map();
  for (const side of [remote, local]) for (const plan of side.plans ?? []) { // savedAt: all an older version of the app kept
    const at = Math.max(side.turnedAt?.[`plan:${plan.walkId}`] ?? 0, Date.parse(plan.savedAt) || 0);
    if (at >= (plans.get(plan.walkId)?.at ?? 0)) plans.set(plan.walkId, { plan, at });
  }
  return {
    ...remote,
    ...local,
    completions,
    ranking,
    ...(newest[0].rankedAt && { rankedAt: newest[0].rankedAt }),
    favorites,
    customWalks: union(local.customWalks, remote.customWalks).map(walk => spots(walk, (remote.customWalks ?? []).find(item => item?.id === walk.id), "stops")),
    myEvents: union(local.myEvents, remote.myEvents),
    // a list edited on both phones: the newer edit wins; a deleted list leaves its id in removed
    lists: [...new Map([...(remote.lists ?? []), ...(local.lists ?? [])].sort((a, b) => String(a.editedAt ?? a.createdAt).localeCompare(String(b.editedAt ?? b.createdAt)))
      .map(list => [list.id, list])).values()].filter(list => !gone.has(list.id)).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))),
    // what Routable learned about your taste: categories you told it to forget and walks you hid stay forgotten
    taste: { off: uniq([...(remote.taste?.off ?? []), ...(local.taste?.off ?? [])]).filter(key => !gone.has(`taste:${key}`)),
      notFor: uniq([...(remote.taste?.notFor ?? []), ...(local.taste?.notFor ?? [])]).filter(id => !gone.has(`notfor:${id}`)) },
    plans: [...plans.values()].map(({ plan }) => plan).filter(plan => !gone.has(plan.walkId) && !gone.has(`plan:${plan.walkId}`)),
    ...(preferences && { preferences }),
    ...(resetAt ? { resetAt } : {}),
    removed: removed.slice(-500), // shortcut: keeps the last 500 deletions; enough for years of walks, prune by date if not
    ...(Object.keys(turnedAt).length && { turnedAt }), // shortcut: never pruned, about 50 bytes a thing in a row that takes 512 kB; item saving replaces it
  };
}

/**
 * Two tabs' copies of one person's things in this browser, as if from two phones; on a tie the newer copy has the last word.
 * But a history deleted in either is gone from both: mergeProfiles heeds only the other side's delete, because a guest's
 * own must take nothing from the account they sign in to.
 */
export const mergeTabs = (older, newer) => ({
  ...(String(newer.resetAt ?? "") > String(older.resetAt ?? "") ? mergeProfiles(older, newer) : mergeProfiles(newer, older)), name: newer.name });

/** Whether there's anything worth keeping (deletions count: they have to reach the other phones). */
export const hasHistory = profile => ["completions", "ranking", "favorites", "customWalks", "myEvents", "plans", "removed", "lists"]
  .some(key => (profile?.[key]?.length ?? 0) > 0) || Boolean(profile?.preferences || profile?.taste?.off?.length || profile?.taste?.notFor?.length);

/** What goes to the account: the profile without anything device-only (the guest name stays local). */
export function remoteShape(profile) {
  const { name: _name, owner: _owner, ...rest } = profile;
  return rest;
}

// One try's whole time. Cancelled, not just given up on: a save that landed late could put an older copy over a newer one.
const answerBy = () => AbortSignal.timeout(8000);
export async function pullProfile(client, userId, signal = answerBy()) {
  // retry(false): withRetries paces the tries (§9.5); the library's own would add three more, about 7 s, to each
  const { data, error } = await client.from("profile_state").select("data").eq("user_id", userId).abortSignal(signal).retry(false).maybeSingle();
  if (error) throw error;
  return data?.data ? whole(data.data) : null;
}

/**
 * Saves to the account by merging with what's there first, so a phone that's been open a while can't overwrite a
 * walk another phone saved meanwhile. Resolves the merged profile (this phone shows what the others added).
 * shortcut: read-then-write, so two saves in the same instant can still race; a version column would close that.
 */
export async function pushProfile(client, userId, profile) {
  const signal = answerBy();
  const merged = mergeProfiles(profile, (await pullProfile(client, userId, signal)) ?? {});
  const { error } = await client.from("profile_state")
    .upsert({ user_id: userId, data: remoteShape(merged), updated_at: new Date().toISOString() }).abortSignal(signal);
  if (error) throw error;
  return merged;
}

/**
 * Runs a save up to three times, waiting 3 s, then 6 s, between tries: with the 1.5 s pause before the first, that's
 * about 1 s, 4 s and 10 s after the finish (durability spec §9.5). Gives up early once `wanted()` turns false.
 */
export async function withRetries(run, wanted, { waits = [3000, 6000], wait = ms => new Promise(done => setTimeout(done, ms)) } = {}) {
  for (let tried = 0; ; tried++) {
    try {
      return await run();
    } catch (error) {
      if (tried >= waits.length || !wanted()) throw error;
    }
    await wait(waits[tried]);
    if (!wanted()) throw new Error("No longer saving.");
  }
}

/** Whether two profiles hold the same account data, whatever their key order. */
export function sameProfile(a, b) {
  return stable(remoteShape(a)) === stable(remoteShape(b));
}

const stable = value => JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([x], [y]) => x.localeCompare(y))) : item);
const NOTHING = { ranking: [], favorites: [], customWalks: [], myEvents: [], plans: [], removed: [], lists: [], taste: { off: [], notFor: [] } };
/** What a profile holds, small enough to keep beside it: each walk with when it ended, and a checksum of the rest (not of turnedAt: nobody would miss it). */
export function accountMark(profile) {
  const { completions = [], turnedAt: _when, ...rest } = { ...NOTHING, ...remoteShape(profile ?? {}) };
  let sum = 5381;
  for (const char of stable(rest)) sum = (sum * 33 + char.charCodeAt(0)) % 4294967291; // told apart, not secured
  return { walks: Object.fromEntries(completions.map(item => [item.id, String(item.completedAt)])), rest: sum };
}
/** What the account doesn't have yet of this browser's profile: walks by title, and whether anything else differs. */
export function unsavedIn(mine, mark) {
  const there = mark ?? accountMark(null), here = accountMark(mine);
  const walks = (mine.completions ?? []).filter(item => (there.walks[item.id] ?? "") < String(item.completedAt));
  return { walks: walks.map(item => item.title), others: Number(here.rest !== there.rest) };
}

/** "fav:<id>"-style tombstones: undoing re-adds, redoing removes the tombstone. */
export const withTombstone = (removed = [], key, on) => on ? uniq([...removed, key]) : removed.filter(item => item !== key);

/**
 * What can be given again once it's taken back, by its key in removed: false while it's gone. A day counts anew each time it's
 * picked. What you made yourself (a walk, an event, a list) has an id of its own and is never given again: here only once deleted.
 */
export const given = p => new Map([...(p.favorites ?? []).map(id => [`fav:${id}`, true]), ...(p.plans ?? []).map(plan => [`plan:${plan.walkId}`, plan.savedAt ?? true]),
  ...(p.customWalks ?? []).filter(walk => /^(saved|preview):/.test(walk.id)).map(walk => [walk.id, true]),
  ...(p.taste?.off ?? []).map(category => [`taste:${category}`, true]), ...(p.taste?.notFor ?? []).map(id => [`notfor:${id}`, true]),
  ...(p.removed ?? []).map(key => [key, false])]);

/**
 * `next`, with when each thing was given or taken back since `old` (turnedAt: its key in removed, to ms), so a merge can tell
 * which came last. Always later than what this phone has heard of, so a clock that's behind can't undo your tap.
 */
export function withTurns(old, next, now = Date.now()) {
  const was = given(old), turned = [...given(next)].filter(([key, how]) => was.get(key) !== how);
  return turned.length ? { ...next, turnedAt: { ...next.turnedAt, ...Object.fromEntries(turned.map(([key]) => [key, Math.max(now, (next.turnedAt?.[key] ?? 0) + 1)])) } } : next;
}

/** Which kind of walk this is, for walk_started.source_kind (and the old walk log's rows in the download). */
export function walkSource(walk) {
  const id = String(walk?.id ?? "");
  if (id.startsWith("share:") || id.startsWith("saved:")) return "shared_copy";
  if (id.startsWith("custom:") || id.startsWith("draft:") || id.startsWith("preview:") || walk?.category === "Logged excursion") return "custom";
  return "premade";
}

/** "Download my walks": everything the app keeps about your walks, as readable JSON. */
export async function exportHistory(client, userId, profile) {
  let events = [];
  if (client && userId) {
    const { data, error } = await client.from("walk_events").select("session_id, walk_id, kind, on_date, source, origin").eq("user_id", userId);
    if (error) throw error;
    events = data ?? [];
  }
  return JSON.stringify({ exportedOn: new Date().toISOString().slice(0, 10), profile: remoteShape(profile), walkEvents: events }, null, 2);
}

/**
 * The guest whose walk log is on the server (its anonymous session), or null without one. A session that can't be read
 * (offline with an expired token) is a failed delete, as any is: treated as none, the log stayed behind without a word,
 * and forget_my_analytics doesn't cover walk_events (fault 1 of the wiring plan).
 */
export async function guestOwner(client) {
  const { data, error } = await client.auth.getSession();
  if (error) throw new Error("Couldn’t delete your walk history, so nothing was deleted. Try again.");
  return data?.session?.user?.id ?? null;
}

/**
 * "Delete my walk history" with the usage data sent so far, in P4-2's order (analytics spec §3): the queue is held (the
 * walk that's on keeps its events), the walks go (remove(), which resolves their resetAt and throws when nothing was
 * deleted), then the server erases the usage data, then the queue goes on, even when a step fails. onWalksGone runs as
 * soon as the walks are gone, since the erase can take 15 s. keep: the walk_started props of a walk that's on, recorded
 * again when the erase took the one already sent (decision 10, re-review F29). erased: whether the server confirmed it;
 * if not, the client asks again by itself.
 */
export async function deleteWalkHistory({ analytics, remove, keep = null, onWalksGone = () => {} }) {
  const resume = await analytics.forgetQueued({ keepWalkSession: keep?.walk_session ?? null });
  try {
    const resetAt = await remove();
    onWalksGone(resetAt);
    const erased = await analytics.forget().catch(() => false);   // the walks are gone either way: never "nothing was deleted"
    const waiting = analytics.queued().some(event => event.name === "walk_started" && event.props.walk_session === keep?.walk_session);
    if (keep && !waiting) analytics.track("walk_started", keep);
    return { resetAt, erased };
  } finally {
    resume();
  }
}

/**
 * "Delete my walk history": photo files first (a row that's gone can't lead back to its file), then what was shared, the
 * walks themselves with their photo rows, and the walk log; the account's profile keeps only { resetAt } so another phone's old copy
 * can't bring the history back. Then this device's photos. Returns the resetAt the profile should carry.
 * Photos leave the app, not the camera roll. account: true for a signed-in account (it has a profile row).
 * keepRun: the walk that's on, whose photos stay.
 */
export async function deleteHistory(client, userId, { account = false, keepRun = null } = {}) {
  const resetAt = new Date().toISOString();
  if (client && userId) {
    const gone = result => { if (result.error && !missingTable(result.error)) throw result.error; };
    try {
      await deleteFiles(client, userId, ["activity-photos", "share-photos"]);
      gone(await client.from("walk_shares").delete().eq("owner", userId));
      gone(await client.from("activities").delete().eq("user_id", userId));
      gone(await client.from("walk_events").delete().eq("user_id", userId));
      if (account) gone(await client.from("profile_state").upsert({ user_id: userId, data: { resetAt }, updated_at: resetAt }));
    } catch { throw new Error("Couldn’t delete all of your history, so some of it is still there. Try again."); } // each step can run twice
  }
  try { forgetMemories({ keepRun }); } catch {}
  return resetAt;
}

// a copy of the app whose database doesn't have these tables yet: nothing stored there, so nothing to delete
const missingTable = error => error?.code === "PGRST205" || error?.code === "42P01" || /schema cache/i.test(error?.message ?? "");
