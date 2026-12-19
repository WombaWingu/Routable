"use client";

// Dev only: the "edit with friends" pieces (who's in it, With friends in the walk list) with sample people, without a
// signed-in account or the lobby tables. Not linked from the app, and a 404 in production builds.

import { useState } from "react";
import { notFound } from "next/navigation";
import { InviteSheet, JoinSheet } from "../../lobby-sheets";
import { LobbyBar, WithFriends } from "../../lobby-bar";

const now = new Date();
const ago = min => new Date(now - min * 60_000).toISOString();
const stops = [{ name: "Mike's Pastry", placeId: "p1", point: [42.36417, -71.05421] }, { name: "Modern Pastry", placeId: "p2", point: [42.3632, -71.0546] }];
const lobby = { id: "L", owner: "me", title: "Saturday in the North End", version: 4, updated_by: "m", updated_at: ago(5), stops };
const people = [
  { user_id: "me", display_name: "Pavlo", status: "joined", is_owner: true },
  { user_id: "m", display_name: "Maya", status: "joined" },
  { user_id: "s", display_name: "", username: "sam_b", status: "joined" },
  { user_id: "g", display_name: null, username: null, status: "joined" },
  { user_id: "i", display_name: "Ivy Featherstonehaugh-Montgomery", status: "invited" },
];

// a stand-in database: a link that's on until next week, and a preview for any token
const fakeClient = {
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { token: "a".repeat(64), expires_at: ago(-60 * 24 * 6) }, error: null }) }) }) }),
  rpc: async name => name === "lobby_preview" ? { data: [{ lobby_id: "L", title: "Saturday in the North End", owner_name: "Maya", people: 3 }], error: null } : { data: null, error: null },
};
const noSession = async () => {};
const expiredClient = { rpc: async () => ({ data: [], error: null }) };
// previews fine, then the join is refused: someone took the last place in the meantime
const fullClient = { rpc: async name => name === "lobby_preview" ? fakeClient.rpc(name)
  : { data: null, error: { code: "23514", message: "This walk is full (8 people)." } } };
const friends = [{ id: "m", name: "Maya" }, { id: "a", name: "Alex" }, { id: "b", name: "Bea" }];

export default function LobbyDev() {
  const [sheet, setSheet] = useState(null);
  const [walked, setWalked] = useState(null); // the swipe-right fixture: hides the row, Undo brings it back
  if (process.env.NODE_ENV === "production") notFound();
  const noop = () => {};
  return <main style={{ maxWidth: 420, margin: "0 auto", padding: 16, display: "grid", gap: 14 }}>
    <LobbyBar lobby={lobby} people={people} me="me" now={now} notice="Maya just changed this walk." onInvite={noop} onLeave={noop} onRemove={noop}/>
    <LobbyBar lobby={{ ...lobby, owner: "m", version: 1 }} people={people.slice(0, 2)} me="me" now={now} notice="" onInvite={noop} onLeave={noop} onRemove={noop}/>
    <WithFriends joined={[lobby, { ...lobby, id: "L2", title: "Harvard Square bookshops and a very long name for a walk", stops: stops.slice(0, 1) }]
        .filter(row => row.id !== walked?.id)}
      invited={[{ ...lobby, id: "L3", inviter: "Maya" }]} notice="" me="me" onOpen={noop} onAccept={noop} onDecline={noop} onDelete={noop}
      onWalked={row => setWalked(row)} undo={walked && { text: `Marked “${walked.title}” as walked.`, onUndo: () => setWalked(null) }}/>
    <button type="button" className="chip" onClick={() => setSheet("invite")}>Invite sheet</button>
    <button type="button" className="chip" onClick={() => setSheet("join")}>Join sheet</button>
    <button type="button" className="chip" onClick={() => setSheet("expired")}>Expired link</button>
    <button type="button" className="chip" onClick={() => setSheet("full")}>Full walk</button>
    {sheet === "full" && <JoinSheet client={fullClient} token={"c".repeat(64)} session={noSession} onJoined={noop} onClose={() => setSheet(null)}/>}
    {sheet === "invite" && <InviteSheet client={fakeClient} lobby={lobby} people={people} friends={friends} isOwner onClose={() => setSheet(null)}/>}
    {sheet === "join" && <JoinSheet client={fakeClient} token={"a".repeat(64)} session={noSession} onJoined={noop} onClose={() => setSheet(null)}/>}
    {sheet === "expired" && <JoinSheet client={expiredClient} token={"b".repeat(64)} session={noSession} onJoined={noop} onClose={() => setSheet(null)}/>}
  </main>;
}
