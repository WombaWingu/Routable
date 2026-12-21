// The conversation on a walk you're planning with friends: what's said, places suggested, and the calls behind it.
// Who may read, write or add a place is decided by supabase/migrations/20261221180603_walk_conversation.sql.

const data = ({ data: result, error }) => { if (error) throw error; return result; };
const FIELDS = "id, author, body, place, status, decided_by, removed, created_at";

/** The last 200, oldest first. */
export async function loadTalk(client, lobbyId) {
  return data(await client.from("lobby_messages").select(FIELDS).eq("lobby_id", lobbyId).order("created_at", { ascending: false }).limit(200)).reverse();
}
/** `id` is the app's own, so sending again after a lost answer is still one message. */
export async function sendMessage(client, lobbyId, { id, body = null, place = null }) {
  return data(await client.rpc("send_lobby_message", { message: id, lobby: lobbyId, body, place }));
}
/** { applied, lobby }: applied false when someone else had already decided. */
export async function decidePlace(client, id, add) { return data(await client.rpc("decide_lobby_place", { message: id, add_it: add })); }
export async function removeMessage(client, id) { data(await client.rpc("remove_lobby_message", { message: id })); }
export async function setEditing(client, lobbyId, member, allowed) { data(await client.rpc("set_lobby_editing", { lobby: lobbyId, member, allowed })); }

/** Live changes. onUp(live) says whether they're arriving, so the caller can ask again itself when they aren't. */
export function subscribeTalk(client, lobbyId, { onChange, onUp }) {
  const channel = client.channel(`talk:${lobbyId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "lobby_messages", filter: `lobby_id=eq.${lobbyId}` }, change => { if (change.new?.id) onChange(change.new); })
    .subscribe(status => onUp(status === "SUBSCRIBED"));
  return () => { client.removeChannel(channel); };
}

/** What to show: the messages everyone has, then yours that are still going out or didn't make it. */
export function conversation(rows, outbox) {
  const there = new Set(rows.map(row => row.id));
  return [...rows, ...outbox.filter(item => !there.has(item.id))];
}
export const withRow = (rows, row) => (rows.some(item => item.id === row.id) ? rows.map(item => item.id === row.id ? { ...item, ...row } : item) : [...rows, row])
  .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));

/** A place for a message, from a catalogue place, a search result or a draft stop: { name, placeId, point }, or null. */
export function suggestion(place) {
  const point = (place.point ?? [place.lat ?? place.latitude, place.lng ?? place.longitude]).map(n => Math.round(Number(n) * 1e5) / 1e5);
  if (!place.placeId || !point.every(Number.isFinite)) return null;
  return { name: String(place.name).trim().slice(0, 80), placeId: place.placeId, point };
}

// what you've read, per walk, on this device
const KEY = "routable.talkSeen.v1";
const seen = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
export function markSeen(lobbyId, at) { try { localStorage.setItem(KEY, JSON.stringify({ ...seen(), [lobbyId]: at })); } catch {} }
/** How many of these are someone else's and newer than what you've read. */
export const unreadIn = (rows, me, at) => rows.filter(row => row.author !== me && !row.removed && !(Date.parse(row.created_at) <= Date.parse(at ?? 0))).length;
export const seenAt = lobbyId => seen()[lobbyId] ?? null;
/** { [lobbyId]: n } for the walks you're planning. */
export async function unreadTalk(client, me) {
  const rows = data(await client.from("lobby_messages").select("lobby_id, author, removed, created_at").order("created_at", { ascending: false }).limit(200));
  return Object.fromEntries([...new Set(rows.map(row => row.lobby_id))].map(id => [id, unreadIn(rows.filter(row => row.lobby_id === id), me, seenAt(id))]).filter(([, n]) => n));
}
