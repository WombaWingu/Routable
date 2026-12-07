"use client";

// Editing a walk with friends: who's in it and who changed it last (above the stops in the editor), and the
// "With friends" block at the top of the walk list (your shared walks, and invites to join one).

import { useRef, useState } from "react";
import { ConfirmStep } from "./confirm-step";
import { Icon } from "./icons";
import { editedLine, memberLine } from "../lib/lobby.mjs";

const nameOf = person => person.display_name?.trim() || person.username || "Guest";

export function LobbyBar({ lobby, people, me, now, notice, onInvite, onLeave, onRemove }) {
  const owner = lobby.owner === me;
  const edited = editedLine(lobby, people, me, now);
  const [ending, setEnding] = useState(false);
  const leaveButton = useRef(null);
  // the names are the chips; the one-line summary is what a screen reader hears first
  return <section className="lobby-bar" aria-label={`Editing with friends: ${memberLine(people, me)}`}>
    <ul className="lobby-people">
      {people.map(person => <li key={person.user_id} className={person.status === "invited" ? "is-invited" : ""}>
        <span>{person.user_id === me ? "You" : nameOf(person)}{person.status === "invited" && <small> · invited</small>}</span>
        {owner && person.user_id !== me && <button type="button" aria-label={`Remove ${nameOf(person)}`} onClick={() => onRemove(person)}>
          <Icon name="close" size={14}/></button>}
      </li>)}
    </ul>
    {edited && <p className="lobby-edited">{edited}</p>}
    <p className="lobby-notice" role="status">{notice}</p>
    <div className="lobby-actions">
      {onInvite && <button type="button" className="chip lobby-invite" onClick={onInvite}><Icon name="plus" size={16}/>Invite</button>}
      <button ref={leaveButton} type="button" className="chip lobby-leave" onClick={owner ? () => setEnding(true) : onLeave}>
        {owner ? "End for everyone" : "Leave"}</button>
    </div>
    {ending && <ConfirmStep text="This deletes the walk for everyone in it." action="End for everyone" home={leaveButton}
      onConfirm={() => { setEnding(false); onLeave(); }} onCancel={() => setEnding(false)}/>}
  </section>;
}

export function WithFriends({ joined, invited, notice, onOpen, onAccept, onDecline, busyId = null }) {
  if (!joined.length && !invited.length && !notice) return null;
  return <section className="with-friends" aria-labelledby="with-friends-title">
    <h3 id="with-friends-title">With friends</h3>
    {notice && <p className="lobby-notice" role="status">{notice}</p>}
    <ul>
      {invited.map(lobby => <li key={lobby.id} className="with-friends-invite">
        <p><strong>{lobby.inviter}</strong> invited you to <strong>{lobby.title}</strong></p>
        <div className="lobby-actions">
          <button type="button" className="chip lobby-join" disabled={busyId === lobby.id} onClick={() => onAccept(lobby)}>Join</button>
          <button type="button" className="chip" disabled={busyId === lobby.id} onClick={() => onDecline(lobby)}>No thanks</button>
        </div>
      </li>)}
      {joined.map(lobby => <li key={lobby.id}>
        <button type="button" className="with-friends-open" onClick={() => onOpen(lobby)}>
          <span><strong>{lobby.title}</strong>
            <small>{lobby.stops.length} {lobby.stops.length === 1 ? "stop" : "stops"}</small></span>
          <Icon name="arrow" size={18}/>
        </button>
      </li>)}
    </ul>
  </section>;
}
