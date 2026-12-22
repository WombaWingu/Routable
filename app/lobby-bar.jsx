"use client";

// Editing a walk with friends: who's in it and who changed it last (above the stops in the editor), and the
// "With friends" block at the top of the walk list (your shared walks, and invites to join one).

import { useRef, useState } from "react";
import { ConfirmStep } from "./confirm-step";
import { Icon } from "./icons";
import { SwipeRow } from "./swipe-row";
import { editedLine, memberLine } from "../lib/lobby.mjs";

const nameOf = person => person.display_name?.trim() || person.username || "Guest";

export function LobbyBar({ lobby, people, me, now, notice, onRetry = null, onInvite, onLeave, onRemove, talkSlot = null }) {
  const owner = lobby.owner === me;
  const edited = editedLine(lobby, people, me, now);
  const [ending, setEnding] = useState(false), [removing, setRemoving] = useState(null); // the person whose Remove is asking first
  const leaveButton = useRef(null);
  // the names are the chips; the one-line summary is what a screen reader hears first
  return <section className="lobby-bar" aria-label={`Editing with friends: ${memberLine(people, me)}`}>
    <ul className="lobby-people">
      {people.map(person => <li key={person.user_id} className={person.status === "invited" ? "is-invited" : ""}>
        <span>{person.user_id === me ? "You" : nameOf(person)}{person.status === "invited" && <small> · invited</small>}</span>
        {owner && person.user_id !== me && <button type="button" aria-label={`Remove ${nameOf(person)}`} onClick={() => setRemoving(person)}>
          <Icon name="close" size={14}/></button>}
      </li>)}
    </ul>
    {removing && people.some(person => person.user_id === removing.user_id) && <ConfirmStep action={`Remove ${nameOf(removing)}`}
      text={`They won’t see this walk or its conversation${removing.username ? ", and can’t join it again unless you invite them." : ", and can’t join it again."}`}
      onConfirm={() => { setRemoving(null); onRemove(removing); }} onCancel={() => setRemoving(null)}/>}
    {talkSlot}
    {edited && <p className="lobby-edited">{edited}</p>}
    <p className="lobby-notice" role="status">{notice}{onRetry && <> <button type="button" className="inline-link" onClick={onRetry}>Try again</button></>}</p>
    <div className="lobby-actions">
      {onInvite && <button type="button" className="chip lobby-invite" onClick={onInvite}><Icon name="plus" size={16}/>Invite</button>}
      <button ref={leaveButton} type="button" className="chip lobby-leave" onClick={owner ? () => setEnding(true) : onLeave}>
        {owner ? "End for everyone" : "Leave"}</button>
    </div>
    {ending && <ConfirmStep text="This deletes the walk for everyone in it." action="End for everyone" home={leaveButton}
      onConfirm={() => { setEnding(false); onLeave(); }} onCancel={() => setEnding(false)}/>}
  </section>;
}

export function WithFriends({ joined, invited, notice, me = null, onOpen, onAccept, onDecline, onDelete = null, onWalked = null, undo = null, busyId = null, unread = {} }) {
  const [deleting, setDeleting] = useState(null); // the walk whose "are you sure" is open
  if (!joined.length && !invited.length && !notice && !undo) return null;
  return <section className="with-friends" aria-labelledby="with-friends-title">
    <h3 id="with-friends-title">With friends</h3>
    {notice && <p className="lobby-notice" role="status">{notice}</p>}
    {undo && <p className="lobby-notice with-friends-undo" role="status">{undo.text}<button type="button" onClick={undo.onUndo}>Undo</button></p>}
    <ul>
      {invited.map(lobby => <li key={lobby.id} className="with-friends-invite">
        <p><strong>{lobby.inviter}</strong> invited you to <strong>{lobby.title}</strong></p>
        <div className="lobby-actions">
          <button type="button" className="chip lobby-join" disabled={busyId === lobby.id} onClick={() => onAccept(lobby)}>Join</button>
          <button type="button" className="chip" disabled={busyId === lobby.id} onClick={() => onDecline(lobby)}>No thanks</button>
        </div>
      </li>)}
      {joined.map(lobby => {
        const owner = lobby.owner === me; // the owner deletes it for everyone; anyone else just leaves it
        return <li key={lobby.id} className="with-friends-walk">
          {/* swipe left to delete or leave (it still asks), right to mark it walked; opening the walk also has End for everyone / Leave */}
          <SwipeRow left={onDelete && busyId !== lobby.id ? { label: owner ? "Delete" : "Leave", icon: "trash", onSwipe: () => setDeleting(lobby.id) } : null}
            right={onWalked && busyId !== lobby.id ? { label: "Walked", icon: "check", onSwipe: () => onWalked(lobby) } : null}>
          <div className="with-friends-row">
            <button type="button" className="with-friends-open" onClick={() => onOpen(lobby)}>
              <span><strong>{lobby.title}</strong>
                <small>{lobby.stops.length} {lobby.stops.length === 1 ? "stop" : "stops"}{unread[lobby.id] > 0 && <b> · {unread[lobby.id]} new {unread[lobby.id] === 1 ? "message" : "messages"}</b>}</small></span>
              <Icon name="arrow" size={18}/>
            </button>
          </div>
          </SwipeRow>
          {deleting === lobby.id && <ConfirmStep busy={busyId === lobby.id}
            text={owner ? "This deletes the walk for everyone in it." : "It leaves your list. Everyone else keeps it."}
            action={owner ? "Delete for everyone" : "Leave walk"}
            onConfirm={() => Promise.resolve(onDelete(lobby)).finally(() => setDeleting(null))} onCancel={() => setDeleting(null)}/>}
        </li>;
      })}
    </ul>
  </section>;
}
