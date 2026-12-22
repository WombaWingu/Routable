import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { editedLine, isNewer, lobbyError, lobbyLink, lobbyStops, lobbyTokenFromSearch, memberLine, placesFromLobby, saveLobby, subscribeLobby } from "./lobby.mjs";

const place = (id, lat = 42.3644678, lng = -71.0542321, name = `Place ${id}`) =>
  ({ placeId: id, osm_id: `google:${id}`, name, latitude: lat, longitude: lng });

test("only named Google places go in, rounded, at most five, no repeats", () => {
  const pin = { osm_id: "pin", name: "Dropped pin", latitude: 42.36, longitude: -71.05 };
  const { stops, dropped } = lobbyStops([place("a"), pin, place("a"), place("b"), place("c"), place("d"), place("e"), place("f")]);
  assert.equal(dropped, 2);
  assert.equal(stops.length, 5);
  assert.deepEqual(stops[0], { name: "Place a", placeId: "a", point: [42.36447, -71.05423] });
  assert.equal(lobbyStops([place("x", 42, -71, "N".repeat(90))]).stops[0].name.length, 80);
});

test("a lobby's stops open in the editor and save back unchanged", () => {
  const { stops } = lobbyStops([place("a"), place("b", 42.35, -71.06)]);
  const places = placesFromLobby({ stops });
  assert.equal(places[0].osm_id, "google:a");
  assert.deepEqual(lobbyStops(places).stops, stops);
});

const people = [
  { user_id: "me", display_name: "Pavlo", status: "joined", is_owner: true },
  { user_id: "m", display_name: "Maya", status: "joined" },
  { user_id: "s", display_name: "", username: "sam_b", status: "joined" },
  { user_id: "g", display_name: null, username: null, status: "joined" },
  { user_id: "i", display_name: "Invited Ivy", status: "invited" },
];

test("who's in it, in one line, counting only people who joined", () => {
  assert.equal(memberLine(people.slice(0, 1), "me"), "Just you");
  assert.equal(memberLine(people.slice(0, 2), "me"), "You and Maya");
  assert.equal(memberLine(people.slice(0, 3), "me"), "You, Maya and sam_b");
  assert.equal(memberLine([...people, { user_id: "z", display_name: "Zoe", status: "joined" }], "me"), "You, Maya and 3 others");
  assert.equal(memberLine(people.slice(0, 4), "me"), "You, Maya, sam_b and Guest");
});

test("who changed it last, and when", () => {
  const now = new Date("2026-12-06T20:40:00Z"); // 3:40 pm Boston
  assert.equal(editedLine({ version: 1, updated_by: "me", updated_at: now.toISOString() }, people, "me", now), null);
  assert.equal(editedLine({ version: 2, updated_by: "me", updated_at: "2026-12-06T20:39:30Z" }, people, "me", now), "Edited by you just now");
  assert.equal(editedLine({ version: 3, updated_by: "m", updated_at: "2026-12-06T20:35:00Z" }, people, "me", now), "Edited by Maya 5 min ago");
  assert.equal(editedLine({ version: 3, updated_by: "m", updated_at: "2026-12-06T18:10:00Z" }, people, "me", now), "Edited by Maya at 1:10 pm");
});

test("only a newer version replaces what you have, so your own save echoing back changes nothing", () => {
  assert.equal(isNewer({ version: 4 }, { version: 4 }), false);
  assert.equal(isNewer({ version: 5 }, { version: 4 }), true);
  assert.equal(isNewer({ version: 3 }, { version: 4 }), false);
});

test("links carry a 64-character token and nothing else", () => {
  const token = "a1".repeat(32);
  assert.equal(lobbyLink("https://routable.example", token), `https://routable.example/?lobby=${token}`);
  assert.equal(lobbyTokenFromSearch(`?lobby=${token}`), token);
  assert.equal(lobbyTokenFromSearch("?lobby=abc"), null);
  assert.equal(lobbyTokenFromSearch(`?lobby=${"z".repeat(64)}`), null);
  assert.equal(lobbyTokenFromSearch("?walk=1"), null);
});

test("a save someone beat you to comes back with their version, never over it", async () => {
  const sent = [];
  const theirs = { id: "L", version: 4, title: "Theirs", stops: [] };
  const client = { rpc: async (name, args) => (sent.push([name, args]), { data: { applied: false, lobby: theirs }, error: null }) };
  const result = await saveLobby(client, { id: "L", version: 3, title: "Mine" }, { title: "Mine", stops: [] });
  assert.deepEqual(result, { applied: false, lobby: theirs });
  assert.equal(sent[0][0], "edit_lobby");
  assert.equal(sent[0][1].expected_version, 3);
  assert.equal(sent[0][1].lobby, "L");
});

test("the database's own refusals are shown as written; anything else is a plain retry line", () => {
  assert.equal(lobbyError({ code: "23514", message: "This walk is full (8 people)." }), "This walk is full (8 people).");
  assert.equal(lobbyError({ code: "42501", message: "Join to change this walk." }), "Join to change this walk.");
  assert.equal(lobbyError({ message: "Failed to fetch" }), "Couldn’t reach ontheway. Try again.");
});

test("no message the lobby functions can show says plan, excursion or outing", async () => {
  const sql = await readFile(new URL("../supabase/migrations/20261207022444_lobbies.sql", import.meta.url), "utf8");
  const messages = [...sql.matchAll(/lobby_(?:denied|refused)\('((?:[^']|'')*)'\)/g)].map(match => match[1]);
  assert.ok(messages.length >= 10);
  for (const message of messages) assert.doesNotMatch(message, /\b(plans?|excursions?|outings?)\b/i, message);
});

test("the link's expiry and a link's preview, in words", async () => {
  const { linkLine, previewLine } = await import("./lobby.mjs");
  assert.equal(linkLine({ expiresAt: "2026-12-13T20:00:00Z" }), "Link on · until Sun");
  assert.equal(previewLine({ ownerName: "Maya", people: 1 }), "Maya is working on this");
  assert.equal(previewLine({ ownerName: "Maya", people: 2 }), "Maya and 1 other are working on this");
  assert.equal(previewLine({ ownerName: "Maya", people: 4 }), "Maya and 3 others are working on this");
});

test("a lobby row read back from the database (keys reordered) matches the editor's own stops, so opening it saves nothing", async () => {
  const { lobbyKey } = await import("./lobby.mjs");
  const { stops } = lobbyStops([place("a"), place("b", 42.35, -71.06)]);
  // jsonb returns object keys shortest first: name, point, placeId
  const row = { title: "Saturday ", stops: stops.map(({ name, placeId, point }) => ({ name, point, placeId })) };
  assert.equal(lobbyKey(row.title, row.stops), lobbyKey("Saturday", lobbyStops(placesFromLobby(row)).stops));
  assert.notEqual(lobbyKey("Saturday", stops), lobbyKey("Saturday", stops.slice(1)));
});

test("a change from the live feed: older is ignored, your own save in flight only catches up, anyone else's replaces", async () => {
  const { lobbyKey, remoteChange } = await import("./lobby.mjs");
  const { stops } = lobbyStops([place("a")]);
  const mine = { version: 5, title: "T", stops };
  assert.equal(remoteChange({ version: 4 }, { version: 4 }, null), "ignore");
  assert.equal(remoteChange(mine, { version: 4 }, lobbyKey("T", stops)), "echo");
  assert.equal(remoteChange(mine, { version: 4 }, null), "replace");
  assert.equal(remoteChange({ ...mine, title: "Theirs" }, { version: 4 }, lobbyKey("T", stops)), "replace");
});

test("a save's answer is dropped when you've since left that lobby", async () => {
  const { saveOutcome } = await import("./lobby.mjs");
  assert.equal(saveOutcome({ applied: true }, "L", "L"), "saved");
  assert.equal(saveOutcome({ applied: false }, "L", "L"), "conflict");
  assert.equal(saveOutcome({ applied: true }, "L", undefined), "drop");
  assert.equal(saveOutcome({ applied: false }, "L", "M"), "drop");
});

test("a friends' walk marked walked becomes a lobby: walk with stop-to-stop distance", async () => {
  const { walkedLobby } = await import("./lobby.mjs");
  const walk = walkedLobby({ id: "L1", title: "Cannoli run", stops: [
    { name: "A", placeId: "a", point: [42.36, -71.06] }, { name: "B", placeId: "b", point: [42.361, -71.06] }] }, () => "North End");
  assert.equal(walk.id, "lobby:L1");
  assert.equal(walk.area, "North End");
  assert.equal(walk.stops.length, 2);
  assert.ok(Math.abs(walk.meters - 111) < 2, String(walk.meters));
  assert.equal(walkedLobby({ id: "L2", title: "Empty", stops: [] }, () => "x").area, "Boston");
});

const at = id => ({ name: id, placeId: id, point: [42.36, -71.06] });
const walkOf = (title, ...ids) => ({ title, stops: ids.map(at) });
const idsOf = walk => walk.stops.map(stop => stop.placeId).join("");

test("two people changing one walk: both changes are in it", async () => {
  const { mergeWalk } = await import("./lobby.mjs");
  const base = walkOf("Saturday", "a", "b", "c");
  assert.equal(idsOf(mergeWalk(base, walkOf("Saturday", "a", "b", "c", "x"), walkOf("Saturday", "a", "c", "y"))), "acyx"); // they took b out and added y; you added x
  assert.equal(idsOf(mergeWalk(base, walkOf("Saturday", "a", "c"), walkOf("Saturday", "c", "b", "a"))), "ca"); // you took b out; they turned it round
  assert.equal(idsOf(mergeWalk(base, walkOf("Saturday", "c", "a", "b"), walkOf("Saturday", "a", "b", "c", "y"))), "caby"); // your order, their place after
  assert.equal(mergeWalk(base, walkOf("Sunday", "a"), base).title, "Sunday");
  assert.equal(mergeWalk(base, walkOf(" ", "a"), walkOf("Theirs", "a")).title, "Theirs");
  const full = mergeWalk(base, walkOf("Saturday", "a", "b", "c", "x"), walkOf("Saturday", "a", "b", "c", "y", "z"));
  assert.equal(idsOf(full), "abcyz"); assert.deepEqual(full.left.map(stop => stop.name), ["x"]); // five is all it holds, and you're told
});

test("a change made just before leaving is saved over what others did meanwhile", async () => {
  const { saveLate } = await import("./lobby.mjs");
  let row = { id: "L", version: 7, ...walkOf("Saturday", "a", "b", "y") };
  const client = { rpc: async (_, { expected_version, title, stops }) => {
    if (expected_version !== row.version) return { data: { applied: false, lobby: row } };
    row = { ...row, version: row.version + 1, title, stops };
    return { data: { applied: true, lobby: row } };
  } };
  const saved = await saveLate(client, { id: "L", version: 5, ...walkOf("Saturday", "a", "b") }, walkOf("Saturday", "a", "b", "x"));
  assert.equal(saved.version, 8); assert.equal(idsOf(row), "abyx");
  await saveLate(client, { id: "L", version: 5, ...walkOf("Saturday", "a", "b") }, walkOf("Saturday", "a", "b", "x")); // the answer was lost, so it's sent again
  assert.equal(row.version, 8); assert.equal(idsOf(row), "abyx");
});

test("someone taken off the walk is noticed by their seat, and other people's walks are left alone", () => {
  const heard = [], on = [];
  const channel = { on: (_, filter, run) => { on.push([filter, run]); return channel; }, subscribe: () => channel };
  subscribeLobby({ channel: () => channel, removeChannel: () => {} }, "walk-1", { onLobby: () => {}, onPeople: () => heard.push("people"), onGone: () => {}, seats: () => ["seat-1", "seat-2"] });
  const [, deleted] = on.find(([filter]) => filter.event === "DELETE" && filter.table === "lobby_members");
  deleted({ old: { id: "someone-elses" } }); deleted({ old: {} });
  assert.equal(heard.length, 0);
  deleted({ old: { id: "seat-2" } });
  deleted({ old: { lobby_id: "walk-1", user_id: "u" } }); // the database before 20261222020000
  assert.equal(heard.length, 2);
});
