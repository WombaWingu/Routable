// Friends and shared walks: what's safe to share, who's who, and the Supabase calls behind the Feed, Find friends and
// the Friends map scope. Row level security (supabase/migrations/20261203165700_friends_and_walk_shares.sql) decides
// who can read what; nothing here hides anything on the client alone.

import { sharePhotosOn } from "./features.mjs";

const PROFILE = "display_name, username, avatar_path";
// photo_path only exists once supabase/migrations/20261205185249_share_photos.sql is applied: ask for it only when on
const PHOTO = sharePhotosOn ? ", photo_path" : "";
const SHARE_FIELDS = `id, owner, title, area, stops, minutes, shared_on, source_key${PHOTO}, owner_profile:profiles!walk_shares_owner_fkey(${PROFILE})`;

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
  // a finish that kept the stops reached shares only those: a skipped stop never reads as visited to a friend
  const stops = (Array.isArray(completion?.walked) ? completion.walked : walk?.stops ?? [])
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
  return { id: mine ? row.addressee : row.requester, name: profile?.display_name || profile?.username || "Someone", username: profile?.username ?? null,
    avatarPath: profile?.avatar_path ?? null };
}

export const sharerName = share => share.byLink ? null : share.owner_profile?.display_name || share.owner_profile?.username || "A friend";

/** A friend's share as a walk the map, the list and "Walk this" understand. Its line is straight until it's walked. */
export function shareToWalk(share) {
  const by = sharerName(share); // null for a link share: a link never says who sent it
  const stops = share.stops.map((stop, index) => ({ id: `google:${stop.placeId}`, placeId: stop.placeId, name: stop.name,
    point: stop.point, address: "", note: !by ? "" : index === 0 ? `${by} started here.` : `A stop on ${by}’s walk.` }));
  return { id: `share:${share.id}`, shareId: share.id, title: share.title, area: share.area ?? "Shared walk", category: by ? "Friend’s walk" : "Shared walk",
    symbol: "route", description: by ? `Shared by ${by}.` : "A walk someone shared with you.", sharedBy: by, stops, path: stops.map(stop => stop.point),
    durationMin: share.minutes ?? null, straightEstimate: true };
}

/** "Save for later": your own copy of a friend's walk, kept in your walks. Places and order only; it stays yours if they stop sharing. */
export function savedCopy(share) {
  const walk = shareToWalk(share);
  return { ...walk, id: savedId(share), shareId: undefined, area: share.area ?? "Saved walk", category: "Custom walk",
    description: sharerName(share) ? `Saved from ${sharerName(share)}’s walk.` : "Saved from a shared link.", savedFrom: sharerName(share),
    stops: walk.stops.map(({ note, ...stop }) => stop) };
}
export const savedId = share => `saved:${share.id}`;
/** A link share as shareToWalk made it, back from that walk (one kept over a reload): enough for savedCopy. */
export const shareFromWalk = walk => ({ id: walk.shareId, byLink: true, title: walk.title, area: walk.area === "Shared walk" ? null : walk.area,
  minutes: walk.durationMin, stops: walk.stops.map(({ placeId, name, point }) => ({ placeId, name, point })) });

// ---------- a photo on a share ----------
// The photo friends see is a re-drawn copy: no EXIF (GPS, time, camera), at most 1200 px, JPEG, under the bucket's 1 MB.
export const SHARE_PHOTO_MAX = 1200;
export const SHARE_PHOTO_URL_SECONDS = 10 * 60; // short, so stop sharing, unfriend or block cut access within minutes

/** Width and height that fit inside `max` on the long side, never enlarged. */
export function fitWithin(width, height, max = SHARE_PHOTO_MAX) {
  if (!(width > 0 && height > 0)) return null;
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** <owner>/<share id>/<random>.jpg: the shape the migration and the storage policies check. */
export function sharePhotoPath(owner, shareId, name = globalThis.crypto.randomUUID()) {
  return `${owner}/${shareId}/${name}.jpg`;
}

/** A HEIC (or HEIF) photo, by its type or, when the phone gives none, its extension. Safari opens them; most browsers can't. */
export const isHeic = file => /hei[cf]/i.test(file?.type ?? "") || /\.hei[cf]$/i.test(file?.name ?? "");

/** A File, Blob or data URL redrawn as a metadata-free JPEG Blob (browser only). Also used for logged walks' photos. */
export async function cleanSharePhoto(source, { max = SHARE_PHOTO_MAX, maxBytes = 1024 * 1024 } = {}) {
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" }); // the EXIF turn is applied, then dropped
  const size = fitWithin(bitmap.width, bitmap.height, max);
  if (!size) throw new Error("That photo couldn’t be read.");
  const canvas = Object.assign(document.createElement("canvas"), size);
  const context = canvas.getContext("2d");
  context.fillStyle = "white"; // JPEG has no transparency: a PNG's clear parts become white, not black
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close?.();
  for (const quality of [0.82, 0.7, 0.55]) {
    const jpeg = await new Promise(done => canvas.toBlob(done, "image/jpeg", quality));
    if (jpeg && jpeg.size <= maxBytes) return jpeg;
  }
  throw new Error("That photo is too large to share.");
}

/** Put a photo on your share, replacing any earlier one. Upload first, then point the share at it. */
export async function setSharePhoto(client, me, share, jpeg) {
  const path = sharePhotoPath(me, share.id);
  check(await client.storage.from("share-photos").upload(path, jpeg, { contentType: "image/jpeg", upsert: false }));
  try {
    check(await client.from("walk_shares").update({ photo_path: path }).eq("id", share.id));
  } catch (error) {
    await client.storage.from("share-photos").remove([path]);
    throw error;
  }
  if (share.photo_path && share.photo_path !== path) await client.storage.from("share-photos").remove([share.photo_path]);
  return path;
}
export async function clearSharePhoto(client, share) {
  if (!share.photo_path) return;
  check(await client.from("walk_shares").update({ photo_path: null }).eq("id", share.id));
  await client.storage.from("share-photos").remove([share.photo_path]);
}
/** Signed URLs by path; a path a viewer may not read simply comes back without one. */
export async function sharePhotoUrls(client, paths) {
  if (!paths.length) return {};
  const { data, error } = await client.storage.from("share-photos").createSignedUrls(paths, SHARE_PHOTO_URL_SECONDS);
  if (error) return {};
  return Object.fromEntries((data ?? []).filter(item => item.signedUrl && !item.error).map(item => [item.path, item.signedUrl]));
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
/** The people you've blocked: [{ id, name }]. Their names come from a function that shows them to you alone; a database
 * without it (or a deleted account) still lists the block, so it can be undone. */
export async function blockedPeople(client) {
  const named = await client.rpc("my_blocked_people");
  if (!named.error) return named.data.map(row => ({ id: row.id, name: row.display_name || (row.username ? `@${row.username}` : "Someone you blocked") }));
  const rows = check(await client.from("blocks").select("blocked, created_at").order("created_at", { ascending: false }));
  return rows.map(row => ({ id: row.blocked, name: `Someone you blocked ${sharedDay(row.created_at.slice(0, 10))}` }));
}
export async function unblockPerson(client, id) {
  check(await client.from("blocks").delete().eq("blocked", id));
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
  return check(await client.from("walk_shares").select(`id, source_key, audience${PHOTO}`).eq("owner", me));
}
/** Idempotent: sharing the same completion again updates the one row. audience: "friends", or "link" (friends + anyone with the link). */
export async function publishShare(client, projection, audience = "friends") {
  return check(await client.from("walk_shares").upsert({ ...projection, audience: audience === "link" ? "link" : "friends" }, { onConflict: "owner,source_key" })
    .select(`id, source_key, audience${PHOTO}`).single());
}
/** A walk shared by link, for anyone holding the id (signed in or not); null when it's gone or was never a link share. */
export async function loadLinkShare(client, id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id ?? ""))) return null;
  const { data, error } = await client.rpc("walk_share_by_link", { share_id: id });
  if (error) throw error;
  return data?.[0] ? { ...data[0], byLink: true } : null;
}
/** Stop sharing: the row goes first (friends lose access at once), then its photo file. */
export async function unshare(client, shareId, photoPath = null) {
  check(await client.from("walk_shares").delete().eq("id", shareId));
  if (photoPath) await client.storage.from("share-photos").remove([photoPath]);
}
/** Sign-up's check: true, false, or null when it can't tell (offline, or the check isn't set up yet). */
export async function usernameAvailable(client, username) {
  const name = normalUsername(username);
  if (!name) return false;
  const { data, error } = await client.rpc("username_available", { name });
  return error ? null : data === true;
}

/** For an account made before sign-up asked for a username: pick one, once. It can't be changed after. */
export async function saveUsername(client, me, username) {
  const name = normalUsername(username);
  if (!name) throw new Error("Use 3 to 20 letters, numbers or _.");
  const { error } = await client.from("profiles").update({ username: name }).eq("id", me);
  if (error?.code === "23505") throw new Error("That username is taken.");
  if (error?.code === "23514") throw new Error("Your username is already set and can’t be changed.");
  if (error) throw error;
  return name;
}
