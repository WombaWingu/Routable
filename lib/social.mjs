// Friends and shared walks: what's safe to share, who's who, and the Supabase calls behind the Feed, Find friends and
// the Friends map scope. Row level security (supabase/migrations/20261203000000_friends_and_walk_shares.sql) decides
// who can read what; nothing here hides anything on the client alone.

const PROFILE = "display_name, username";
const SHARE_FIELDS = `id, owner, title, area, stops, minutes, shared_on, source_key, owner_profile:profiles!walk_shares_owner_fkey(${PROFILE})`;

// ---------- pure helpers ----------

export const USERNAME = /^[a-z0-9_]{3,20}$/;
/** "  Maya_K " -> "maya_k"; null when it can't be a username. */
export function normalUsername(text) {
  const name = String(text ?? "").trim().toLowerCase().replace(/^@/, "");
  return USERNAME.test(name) ? name : null;
}

const round = n => Math.round(n * 1e5) / 1e5; // about a metre: enough to route to, no more

/**
 * The share-safe copy of a finished walk: its title, its named public places in order, roughly how long, and where.
 * A stop without a Google place (your location, a pin you dropped, a logged point) is left out, so a home or a start
 * that isn't a public place never leaves the phone. Null when no stop is shareable.
 */
export function shareProjection({ walk, completion, title }) {
  const stops = (walk?.stops ?? [])
    .filter(stop => stop.placeId && Array.isArray(stop.point) && stop.point.every(Number.isFinite))
    .slice(0, 8)
    .map(stop => ({ name: String(stop.name).slice(0, 80), placeId: stop.placeId, point: stop.point.map(round) }));
  if (!stops.length || !completion?.id) return null;
  const minutes = Number.isFinite(completion.minutes) ? Math.min(1440, Math.max(1, Math.round(completion.minutes))) : null;
  return {
    source_key: String(completion.id),
    activity_id: completion.activityId ?? null,
    title: String(title ?? walk.title ?? "A walk").trim().slice(0, 80) || "A walk",
    area: walk.area && !/your walk|suggested|draft/i.test(walk.area) ? String(walk.area).slice(0, 60) : null,
    stops,
    minutes,
  };
}

/** How you stand with someone, from your friendship rows: "none" | "requested" | "incoming" | "friends". */
export function relationship(friendships, me, other) {
  const row = friendships.find(item => (item.requester === me && item.addressee === other) || (item.requester === other && item.addressee === me));
  if (!row) return "none";
  if (row.status === "accepted") return "friends";
  return row.requester === me ? "requested" : "incoming";
}

/** Accepted friends' ids. */
export const friendIds = (friendships, me) => friendships.filter(item => item.status === "accepted")
  .map(item => item.requester === me ? item.addressee : item.requester);

/** The other person on a friendship row, with their name. */
export function otherSide(row, me) {
  const mine = row.requester === me;
  const profile = mine ? row.addressee_profile : row.requester_profile;
  return { id: mine ? row.addressee : row.requester, name: profile?.display_name || profile?.username || "Someone", username: profile?.username ?? null };
}

export const sharerName = share => share.owner_profile?.display_name || share.owner_profile?.username || "A friend";

/** A friend's share as a walk the map, the list and "Walk this" understand. Its line is straight until it's walked. */
export function shareToWalk(share) {
  const stops = share.stops.map((stop, index) => ({ id: `google:${stop.placeId}`, placeId: stop.placeId, name: stop.name,
    point: stop.point, address: "", note: index === 0 ? `${sharerName(share)} started here.` : `A stop on ${sharerName(share)}’s walk.` }));
  return { id: `share:${share.id}`, shareId: share.id, title: share.title, area: share.area ?? "Shared walk", category: "Friend’s walk",
    symbol: "route", description: `Shared by ${sharerName(share)}.`, sharedBy: sharerName(share), stops, path: stops.map(stop => stop.point),
    durationMin: share.minutes ?? null, straightEstimate: true };
}

/** "Yesterday", "3 Dec": the day it was shared, never the time. */
export function sharedDay(day, today = new Date()) {
  const [y, m, d] = String(day).split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((start - date) / 864e5);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return date.toLocaleDateString("en-US", { day: "numeric", month: "short" });
}

// ---------- Supabase calls ----------

const check = ({ data, error }) => { if (error) throw error; return data; };
// a social table that isn't there yet (the migration hasn't been applied): say so instead of a raw database error
export const notSetUp = error => /walk_shares|friendships|search_people|does not exist|schema cache/i.test(error?.message ?? "") && /relation|function|schema cache|column/i.test(error?.message ?? "");

export async function loadFriendships(client) {
  return check(await client.from("friendships").select(
    `requester, addressee, status, created_at, requester_profile:profiles!friendships_requester_fkey(${PROFILE}), addressee_profile:profiles!friendships_addressee_fkey(${PROFILE})`));
}

export async function searchPeople(client, query) {
  if (String(query).trim().replace(/^@/, "").length < 3) return [];
  return check(await client.rpc("search_people", { query: String(query).trim().replace(/^@/, "").toLowerCase() }));
}

/** Send a request; if they already asked you, this accepts theirs instead of failing on the pair. */
export async function addFriend(client, me, other, friendships) {
  if (relationship(friendships, me, other) === "incoming") return acceptFriend(client, me, other);
  check(await client.from("friendships").insert({ requester: me, addressee: other }));
}
export async function acceptFriend(client, me, requester) {
  check(await client.from("friendships").update({ status: "accepted" }).eq("requester", requester).eq("addressee", me));
}
/** Decline, cancel or unfriend: the pair's row goes, whichever way round it is. */
export async function endFriendship(client, me, other) {
  check(await client.from("friendships").delete().or(`and(requester.eq.${me},addressee.eq.${other}),and(requester.eq.${other},addressee.eq.${me})`));
}
export async function blockPerson(client, other) {
  check(await client.from("blocks").insert({ blocked: other }));
}
export async function reportShare(client, { userId, shareId = null, reason }) {
  check(await client.from("reports").insert({ reported_user: userId, share_id: shareId, reason }));
}

/** Newest first, `limit` at a time; `before` is the last card's created_at for the next page. */
export async function loadFeed(client, { before = null, limit = 20 } = {}) {
  let query = client.from("walk_shares").select(`${SHARE_FIELDS}, created_at`).order("created_at", { ascending: false }).limit(limit);
  if (before) query = query.lt("created_at", before);
  return check(await query);
}
export async function loadMyShares(client, me) {
  return check(await client.from("walk_shares").select("id, source_key").eq("owner", me));
}
/** Idempotent: sharing the same completion again updates the one row. */
export async function publishShare(client, projection) {
  return check(await client.from("walk_shares").upsert({ ...projection, audience: "friends" }, { onConflict: "owner,source_key" })
    .select("id, source_key").single());
}
export async function unshare(client, shareId) {
  check(await client.from("walk_shares").delete().eq("id", shareId));
}
export async function saveUsername(client, me, username) {
  const name = normalUsername(username);
  if (!name) throw new Error("Use 3 to 20 letters, numbers or _.");
  const { error } = await client.from("profiles").update({ username: name }).eq("id", me);
  if (error?.code === "23505") throw new Error("That username is taken.");
  if (error) throw error;
  return name;
}
