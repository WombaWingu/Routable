// Walk history that follows the account: the profile JSON (lib/profile-store.mjs) mirrored to profile_state, merged
// with whatever this browser already has, plus the walk log (walk_events: started / finished, by day).
// Nothing here stores a position, a GPS trail or a photo.

const PHOTO_KEYS = ["routable.finds.v1", "routable.walkPhotos.v1"]; // device-only photo stores, cleared with "Delete my walk history"

const byId = (items = []) => new Map(items.filter(item => item?.id).map(item => [item.id, item]));
const uniq = list => [...new Set(list)];

/**
 * One profile from this browser's and the account's. Nothing that was finished, hearted or saved on either side is
 * lost; anything deleted on either side (profile.removed: completion and walk ids) stays deleted.
 * Ranking: the account's order wins and walks ranked only here are added at the end. Planned days: the newest per walk.
 * Un-hearting and clearing a day leave "fav:<id>" / "plan:<id>" in removed, so they stay undone too.
 */
export function mergeProfiles(local = {}, remote = {}) {
  // History deleted on another phone: this side's copy predates it, so only what happened after the reset survives.
  if (remote.resetAt && String(remote.resetAt) > String(local.resetAt ?? "")) {
    const after = item => String(item.completedAt ?? item.savedAt ?? "") > String(remote.resetAt);
    local = { name: local.name, owner: local.owner, resetAt: remote.resetAt,
      completions: (local.completions ?? []).filter(after), plans: (local.plans ?? []).filter(after) };
  }
  const resetAt = [local.resetAt, remote.resetAt].filter(Boolean).sort().at(-1) ?? null;
  const removed = uniq([...(remote.removed ?? []), ...(local.removed ?? [])]);
  const gone = new Set(removed);
  const union = (a = [], b = []) => [...new Map([...byId(b), ...byId(a)]).values()].filter(item => !gone.has(item.id));
  const completions = union(local.completions, remote.completions)
    .sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
  const ranking = uniq([...(remote.ranking ?? []), ...(local.ranking ?? [])]).filter(id => !gone.has(id));
  const favorites = uniq([...(local.favorites ?? []), ...(remote.favorites ?? [])]).filter(id => !gone.has(id) && !gone.has(`fav:${id}`));
  const plans = new Map();
  for (const plan of [...(remote.plans ?? []), ...(local.plans ?? [])]) {
    const old = plans.get(plan.walkId);
    if (!old || String(plan.savedAt) >= String(old.savedAt)) plans.set(plan.walkId, plan);
  }
  return {
    ...remote,
    ...local,
    completions,
    ranking,
    favorites,
    customWalks: union(local.customWalks, remote.customWalks),
    myEvents: union(local.myEvents, remote.myEvents),
    // a list edited on both phones: the newer edit wins; a deleted list leaves its id in removed
    lists: [...new Map([...(remote.lists ?? []), ...(local.lists ?? [])].sort((a, b) => String(a.editedAt ?? a.createdAt).localeCompare(String(b.editedAt ?? b.createdAt)))
      .map(list => [list.id, list])).values()].filter(list => !gone.has(list.id)).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))),
    // what Routable learned about your taste: categories you told it to forget and walks you hid stay forgotten
    taste: { off: uniq([...(remote.taste?.off ?? []), ...(local.taste?.off ?? [])]).filter(key => !gone.has(`taste:${key}`)),
      notFor: uniq([...(remote.taste?.notFor ?? []), ...(local.taste?.notFor ?? [])]).filter(id => !gone.has(`notfor:${id}`)) },
    plans: [...plans.values()].filter(plan => !gone.has(plan.walkId) && !gone.has(`plan:${plan.walkId}`)),
    ...(resetAt ? { resetAt } : {}),
    removed: removed.slice(-500), // shortcut: keeps the last 500 deletions; enough for years of walks, prune by date if not
  };
}

/** Whether there's anything worth keeping (deletions count: they have to reach the other phones). */
export const hasHistory = profile => ["completions", "ranking", "favorites", "customWalks", "myEvents", "plans", "removed", "lists"]
  .some(key => (profile?.[key]?.length ?? 0) > 0);

/** What goes to the account: the profile without anything device-only (the guest name stays local). */
export function remoteShape(profile) {
  const { name: _name, owner: _owner, ...rest } = profile;
  return rest;
}

export async function pullProfile(client, userId) {
  // retry(false): withRetries paces the tries (§9.5); the library's own would add three more, about 7 s, to each
  const { data, error } = await client.from("profile_state").select("data").eq("user_id", userId).retry(false).maybeSingle();
  if (error) throw error;
  return data?.data ?? null;
}

/**
 * Saves to the account by merging with what's there first, so a phone that's been open a while can't overwrite a
 * walk another phone saved meanwhile. Resolves the merged profile (this phone shows what the others added).
 * shortcut: read-then-write, so two saves in the same instant can still race; a version column would close that.
 */
export async function pushProfile(client, userId, profile) {
  const merged = mergeProfiles(profile, (await pullProfile(client, userId)) ?? {});
  const { error } = await client.from("profile_state")
    .upsert({ user_id: userId, data: remoteShape(merged), updated_at: new Date().toISOString() });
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
  const stable = value => JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([x], [y]) => x.localeCompare(y))) : item);
  return stable(remoteShape(a)) === stable(remoteShape(b));
}

/** "fav:<id>"-style tombstones: undoing re-adds, redoing removes the tombstone. */
export const withTombstone = (removed = [], key, on) => on ? uniq([...removed, key]) : removed.filter(item => item !== key);

/**
 * started / finished for one time through a walk (sessionId: the same for its start and finish), on today's date.
 * Idempotent: a retry, a reload or a double tap writes nothing new. Never throws: the walk matters more than the log.
 */
export async function recordWalkEvent(client, { sessionId, walkId, kind, source, origin = null }) {
  try {
    const { error } = await client.from("walk_events").upsert(
      { session_id: sessionId, walk_id: String(walkId).slice(0, 120), kind, source, origin },
      { onConflict: "session_id,kind", ignoreDuplicates: true });
    if (error) throw error;
    return true;
  } catch {
    return false;
  }
}

/** Which kind of walk this is, for the log. */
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

const DELETE_FAILED = {
  account: "Couldn’t delete your history from your account, so nothing was deleted. Try again.",
  guest: "Couldn’t delete your walk history, so nothing was deleted. Try again.",
};

/**
 * The guest whose walk log is on the server (its anonymous session), or null without one. A session that can't be read
 * (offline with an expired token) is a failed delete, as any is: treated as none, the log stayed behind without a word,
 * and forget_my_analytics doesn't cover walk_events (fault 1 of the wiring plan).
 */
export async function guestOwner(client) {
  const { data, error } = await client.auth.getSession();
  if (error) throw new Error(DELETE_FAILED.guest);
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
 * "Delete my walk history": the walk log goes; the account's profile keeps only { resetAt } so another phone's old copy
 * can't bring the history back. Then this device's photos. Returns the resetAt the profile should carry.
 * Photos leave the app, not the camera roll. account: true for a signed-in account (it has a profile row).
 */
export async function deleteHistory(client, userId, { account = false } = {}) {
  const resetAt = new Date().toISOString();
  const failed = account ? DELETE_FAILED.account : DELETE_FAILED.guest;   // a guest has no account to name (fault 2)
  if (client && userId) {
    const events = await client.from("walk_events").delete().eq("user_id", userId);
    if (events.error && !missingTable(events.error)) throw new Error(failed);
    if (account) {
      const state = await client.from("profile_state").upsert({ user_id: userId, data: { resetAt }, updated_at: resetAt });
      if (state.error && !missingTable(state.error)) throw new Error(failed);
    }
  }
  try { for (const key of PHOTO_KEYS) localStorage.removeItem(key); } catch {}
  return resetAt;
}

// a copy of the app whose database doesn't have these tables yet: nothing stored there, so nothing to delete
const missingTable = error => error?.code === "PGRST205" || error?.code === "42P01" || /schema cache/i.test(error?.message ?? "");
