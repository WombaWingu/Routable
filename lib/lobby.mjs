// Editing a walk with friends (a "lobby"): one shared list of stops that up to 8 people change together, live.
// The rules live in the database (supabase/migrations/20261207022444_lobbies.sql); this file shapes stops and words
// for the app and wraps its calls. Only named Google places go in: { name, placeId, point }.

import { realStops } from "./social.mjs";

const MAX_STOPS = 5;
const round = n => Math.round(n * 1e5) / 1e5; // about a metre, as for shared walks
const TOKEN = /^[0-9a-f]{64}$/;

/** Editor places → lobby stops. Places without a Google place id (your location, a dropped pin) and repeats are left out. */
export function lobbyStops(places) {
  const seen = new Set();
  const stops = [];
  for (const place of places) {
    const point = [Number(place.latitude), Number(place.longitude)];
    if (!place.placeId || seen.has(place.placeId) || !point.every(Number.isFinite)) continue;
    seen.add(place.placeId);
    stops.push({ name: String(place.name).trim().slice(0, 80), placeId: place.placeId, point: point.map(round) });
  }
  return { stops: stops.slice(0, MAX_STOPS), dropped: places.length - stops.length };
}

/** Lobby stops → the editor's place shape. */
export const placesFromLobby = lobby => realStops(lobby.stops).map(stop => ({
  placeId: stop.placeId, osm_id: `google:${stop.placeId}`, name: stop.name, latitude: stop.point[0], longitude: stop.point[1],
  address: "", tags: { description: "" },
}));

const nameOf = person => person?.display_name?.trim() || person?.username || "Guest";

/** "Just you", "You and Maya", "You, Maya and Sam", "You, Maya and 3 others": people who joined. */
export function memberLine(people, me) {
  const joined = people.filter(person => person.status === "joined");
  const others = joined.filter(person => person.user_id !== me).map(nameOf);
  const names = joined.some(person => person.user_id === me) ? ["You", ...others] : others;
  if (names.length === 1) return names[0] === "You" ? "Just you" : names[0];
  const shown = names.length > 4 ? [...names.slice(0, 2), `${names.length - 2} others`] : names;
  return `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}

const clock = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });

/** "Edited by Maya 5 min ago" under the title; null until someone changes it. */
export function editedLine(lobby, people, me, now) {
  if (!lobby?.updated_at || lobby.version <= 1) return null;
  const who = lobby.updated_by === me ? "you" : nameOf(people.find(person => person.user_id === lobby.updated_by));
  const min = Math.floor((now - new Date(lobby.updated_at)) / 60_000);
  if (min < 1) return `Edited by ${who} just now`;
  if (min < 60) return `Edited by ${who} ${min} min ago`;
  return `Edited by ${who} at ${clock.format(new Date(lobby.updated_at)).replace(/\s?([AP])M$/, (_, x) => ` ${x.toLowerCase()}m`)}`;
}

/** A row from the live feed replaces yours only when it's a later version (your own save echoes back too). */
export const isNewer = (incoming, current) => Number(incoming?.version) > Number(current?.version);

export function lobbyLink(origin, token) {
  const url = new URL("/", origin);
  url.searchParams.set("lobby", token);
  return url.href;
}

export function lobbyTokenFromSearch(search) {
  const token = new URLSearchParams(search).get("lobby")?.trim().toLowerCase();
  return token && TOKEN.test(token) ? token : null;
}

/** What to show for a failed call: the database's own refusal (already in plain words), else a retry line. */
export function lobbyError(error) {
  if (["42501", "23514"].includes(error?.code) && error.message) return error.message;
  if (globalThis.navigator?.onLine === false) return "You’re offline. Try again when you’re back.";
  return "Couldn’t reach ontheway. Try again.";
}

const data = ({ data: result, error }) => { if (error) throw error; return result; };
const link = row => row ? { token: row.token, expiresAt: row.expires_at } : null;

export async function createLobby(client, { title, stops }) {
  return data(await client.rpc("create_lobby", { title: String(title).trim().slice(0, 60) || "Our walk", plan_date: null, stops }));
}

/** Your lobbies: the ones you joined, and invites waiting (with who invited you). */
export async function loadMyLobbies(client, me) {
  const rows = data(await client.from("lobby_members").select("status, invited_by, lobby:lobbies(*)").eq("user_id", me));
  const live = rows.filter(row => row.lobby);
  const invited = await Promise.all(live.filter(row => row.status === "invited").map(async row => {
    const people = await loadPeople(client, row.lobby.id).catch(() => []);
    return { ...row.lobby, inviter: nameOf(people.find(person => person.user_id === row.invited_by)) };
  }));
  const joined = live.filter(row => row.status === "joined").map(row => row.lobby)
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  return { joined, invited };
}

export async function loadPeople(client, id) {
  return data(await client.rpc("lobby_people", { lobby: id }));
}

/** Saves your title and stops if nobody changed it since your version; otherwise returns theirs, untouched. */
export async function saveLobby(client, lobby, { title, stops }) {
  return data(await client.rpc("edit_lobby", { lobby: lobby.id, expected_version: lobby.version,
    title: String(title).trim().slice(0, 60) || lobby.title, plan_date: lobby.plan_date ?? null, stops }));
}

export async function inviteFriend(client, id, friendId) { data(await client.rpc("invite_to_lobby", { lobby: id, friend: friendId })); }
export async function acceptInvite(client, id) { data(await client.rpc("accept_lobby_invite", { lobby: id })); }
export async function leaveLobby(client, id) { data(await client.rpc("leave_lobby", { lobby: id })); }
export async function removePerson(client, id, userId) { data(await client.rpc("remove_from_lobby", { lobby: id, member: userId })); }

/** Owner: turn the link on (always a new token, valid 7 days) or off. */
export async function setLobbyLink(client, id, enabled) {
  return link(data(await client.rpc("set_lobby_link", { lobby: id, enabled }))?.[0]);
}

export async function loadLobbyLink(client, id) {
  return link(data(await client.from("lobby_links").select("token, expires_at").eq("lobby_id", id).maybeSingle()));
}

/** What a link leads to, before joining; null when it expired, was reset or turned off. */
export async function previewLobby(client, token) {
  const row = data(await client.rpc("lobby_preview", { link: token }))?.[0];
  return row ? { lobbyId: row.lobby_id, title: row.title, ownerName: row.owner_name, people: row.people } : null;
}

export async function joinByLink(client, token) {
  return data(await client.rpc("join_lobby_by_link", { link: token }));
}

/**
 * Live changes to one lobby. onLobby(row) on every update; onPeople() when anyone joins, leaves or is removed (reload
 * the list: a removal of you shows up there); onGone() when the lobby is ended. `seats()`: the `seat` of everyone on it,
 * the only thing a removal says. Returns a function that stops listening.
 */
export function subscribeLobby(client, id, { onLobby, onPeople, onGone, seats }) {
  const channel = client.channel(`lobby:${id}`)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "lobbies", filter: `id=eq.${id}` }, change => onLobby(change.new))
    // deletes skip filters and row checks, so match the id here
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "lobbies" }, change => { if (change.old?.id === id) onGone(); })
    .on("postgres_changes", { event: "*", schema: "public", table: "lobby_members", filter: `lobby_id=eq.${id}` }, () => onPeople())
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "lobby_members" }, change => {
      if (change.old?.lobby_id === id || seats().includes(change.old?.id)) onPeople(); // lobby_id: before 20261222024448_social_safety.sql
    })
    .subscribe();
  return () => { client.removeChannel(channel); };
}

export async function loadLobby(client, id) {
  return data(await client.from("lobbies").select("*").eq("id", id).single());
}

const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" });
/** "Link on · until Sat" */
export const linkLine = link => `Link on · until ${weekday.format(new Date(link.expiresAt))}`;

/** "Maya is working on this", "Maya and 2 others are working on this" */
export const previewLine = preview => preview.people > 1
  ? `${preview.ownerName} and ${preview.people - 1} ${preview.people === 2 ? "other" : "others"} are working on this`
  : `${preview.ownerName} is working on this`;

/** What's saved, as one string: fixed field order, because the database hands stops back with their keys reordered. */
export const lobbyKey = (title, stops) =>
  JSON.stringify([String(title).trim(), (stops ?? []).map(stop => [stop.placeId, stop.name, stop.point])]);

/**
 * A lobby row from the live feed: "ignore" (not newer), "echo" (your own save in flight, arriving before its answer:
 * catch the version up, leave your draft alone), or "replace" (someone else's change: show it).
 */
export function remoteChange(row, current, savingKey) {
  if (!isNewer(row, current)) return "ignore";
  return savingKey && lobbyKey(row.title, row.stops) === savingKey ? "echo" : "replace";
}

/**
 * Two people changed the same walk: theirs, with what you changed since `base` done to it as well, so neither change is
 * lost. Each is { title, stops }. `left`: your places that no longer fit.
 */
export function mergeWalk(base, mine, theirs) {
  const has = (list, stop) => list.some(other => other.placeId === stop.placeId);
  const order = (list, among) => list.filter(stop => has(among, stop)).map(stop => stop.placeId).join();
  const stops = [...theirs.stops.filter(stop => has(mine.stops, stop) || !has(base.stops, stop)),
    ...mine.stops.filter(stop => !has(base.stops, stop) && !has(theirs.stops, stop))];
  if (order(mine.stops, base.stops) !== order(base.stops, mine.stops)) { // you moved stops: your order, with their new places after
    const place = stop => { const i = mine.stops.findIndex(other => other.placeId === stop.placeId); return i < 0 ? MAX_STOPS : i; };
    stops.sort((a, b) => place(a) - place(b));
  }
  const title = String(mine.title).trim();
  return { title: title && title !== base.title ? title : theirs.title, stops: stops.slice(0, MAX_STOPS), left: stops.slice(MAX_STOPS) };
}

/** Sends a change made in an editor that has since closed, over whatever others did meanwhile. Returns the walk as saved. */
export async function saveLate(client, base, mine) {
  let from = base, want = mine;
  for (let tries = 0; tries < 4; tries++) {
    if (lobbyKey(want.title, want.stops) === lobbyKey(from.title, from.stops)) return from; // someone already did the same
    const { applied, lobby } = await saveLobby(client, from, want);
    if (applied) return lobby;
    want = mergeWalk(from, want, lobby);
    from = lobby;
  }
  throw new Error("The walk kept changing.");
}
/** The database said no (you were taken off the walk, it ended, you may only suggest, or what it belongs to is gone): sending again won't help. */
export const isRefused = error => ["42501", "23514", "23503"].includes(error?.code);

/** A save's answer: "drop" once you've left the lobby it was for, else "saved" or "conflict". */
export const saveOutcome = (result, sentId, currentId) =>
  sentId !== currentId ? "drop" : result.applied ? "saved" : "conflict";

/**
 * A friends' walk marked as walked (swipe right): the walk shape completionFor takes, from its stops. Its id is
 * "lobby:<id>", so the With friends list can leave it out once it's walked. Distance is stop to stop, as the crow flies.
 */
export function walkedLobby(lobby, areaOf) {
  const path = (lobby.stops ?? []).map(stop => stop.point);
  const meters = path.slice(1).reduce((sum, point, i) => sum + crowMeters(path[i], point), 0);
  return { id: `lobby:${lobby.id}`, title: lobby.title, area: path.length ? areaOf(path[0]) : "Boston", category: "With friends",
    path, stops: lobby.stops ?? [], meters, minutes: meters / 80 };
}
const crowMeters = (a, b) => Math.hypot((b[0] - a[0]) * 111320, (b[1] - a[1]) * 111320 * Math.cos(a[0] * Math.PI / 180));
