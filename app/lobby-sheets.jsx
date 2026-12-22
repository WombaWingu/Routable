"use client";

// Inviting people to edit a walk with you (friends directly; anyone, by a link only the starter can turn on), and the
// sheet a shared link opens: what it is and who's on it, and Join. Nothing is joined without the tap.

import { useEffect, useId, useState } from "react";
import { Icon } from "./icons";
import { shareWalk } from "../lib/share-link.mjs";
import { inviteFriend, joinByLink, linkLine, loadLobby, loadLobbyLink, lobbyError, lobbyLink, previewLine, previewLobby, setLobbyLink } from "../lib/lobby.mjs";
import { SheetHead } from "./sheet-head";
import { CopyFallback } from "./copy-fallback";

function Sheet({ title, children, onClose }) {
  const id = useId();
  useEffect(() => {
    const onKey = event => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return <div className="share-sheet-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="share-sheet lobby-sheet" role="dialog" aria-modal="true" aria-labelledby={id}>
      <SheetHead id={id} onClose={onClose}>{title}</SheetHead>
      {children}
    </div>
  </div>;
}

/** friends: [{ id, name }] (accepted friends). people: who's already in it. */
export function InviteSheet({ client, lobby, people, friends, isOwner, onClose, onEditing = null }) {
  const [invited, setInvited] = useState(() => new Set());
  const [busy, setBusy] = useState(null);
  const [link, setLink] = useState(null);
  const [error, setError] = useState(null); // { key, text }: said beside the friend it's about, or below
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (isOwner) loadLobbyLink(client, lobby.id).then(setLink).catch(() => {});
  }, [client, lobby.id, isOwner]);
  const inIt = new Set(people.map(person => person.user_id));
  const open = friends.filter(friend => !inIt.has(friend.id));

  async function run(key, action) {
    setBusy(key);
    setError(null);
    try { await action(); } catch (failure) { setError({ key, text: lobbyError(failure) }); } finally { setBusy(null); }
  }
  const invite = friend => run(friend.id, async () => {
    await inviteFriend(client, lobby.id, friend.id);
    setInvited(old => new Set(old).add(friend.id));
  });
  const share = (fresh = false) => run("link", async () => {
    const current = !fresh && link ? link : await setLobbyLink(client, lobby.id, true);
    setLink(current);
    const url = lobbyLink(window.location.origin, current.token);
    const result = await shareWalk({ title: lobby.title, url, text: `Help me pick the stops for ${lobby.title}` });
    setStatus(result === "copied" ? "Link copied" : result === "failed" ? { copy: url } : "");
  });
  // who may change the walk, and who talks and suggests; the switch shows what you chose until the list comes back
  const [rights, setRights] = useState({});
  const others = people.filter(person => person.user_id !== lobby.owner && person.status === "joined");
  const allow = (person, allowed) => run(person.user_id, async () => { await onEditing(person, allowed); setRights(old => ({ ...old, [person.user_id]: allowed })); });
  const turnOff = () => run("link", async () => { await setLobbyLink(client, lobby.id, false); setLink(null); setStatus(""); });

  return <Sheet title="Invite people" onClose={onClose}>
    {friends.length === 0 ? <p className="share-what">Add friends in the Feed to invite them here.</p>
      : open.length === 0 ? <p className="share-what">All your friends are in it already.</p>
      : <ul className="lobby-invite-list">{open.map(friend => <li key={friend.id}>
          <span>{friend.name}</span>
          {invited.has(friend.id) ? <span className="lobby-invited"><Icon name="check" size={16}/>Invited</span>
            : <button type="button" className="chip lobby-invite" disabled={busy === friend.id} onClick={() => invite(friend)}>{busy === friend.id ? "Inviting…" : "Invite"}</button>}
          {error?.key === friend.id && <p className="editor-error" role="alert">{error.text}</p>}
        </li>)}</ul>}
    {isOwner && onEditing && others.length > 0 && <section className="lobby-rights" aria-label="Who can change the walk">
      <h3>Who can change the walk</h3>
      <ul className="lobby-invite-list">{others.map(person => { const name = person.display_name?.trim() || person.username || "Guest", can = rights[person.user_id] ?? person.can_edit; return <li key={person.user_id}>
        <span>{name}</span>
        <span className="theme-segments" role="group" aria-label={name}>{[[true, "Can change it"], [false, "Can suggest"]].map(([value, label]) =>
          <button key={label} type="button" aria-pressed={can === value} disabled={busy === person.user_id} onClick={() => { if (can !== value) void allow(person, value); }}>{label}</button>)}</span></li>; })}</ul>
    </section>}
    {isOwner && <section className="lobby-link" aria-label="Invite by link">
      <p className="share-what">Anyone with this link can join and change the walk.</p>
      {link ? <>
        <p className="lobby-link-on">{linkLine(link)}</p>
        <div className="lobby-actions">
          <button type="button" className="chip lobby-invite" disabled={busy === "link"} onClick={() => share(false)}>Share it</button>
          <button type="button" className="chip" disabled={busy === "link"} onClick={() => share(true)}>New link</button>
          <button type="button" className="chip" disabled={busy === "link"} onClick={turnOff}>Turn off</button>
        </div>
      </> : <button type="button" className="chip lobby-invite" disabled={busy === "link"} onClick={() => share(true)}>
        <Icon name="external" size={16}/>Share a link</button>}
      {status?.copy ? <CopyFallback text={status.copy} onDone={() => setStatus("")}/> : <p className="share-what" role="status">{status}</p>}
    </section>}
    {error && !open.some(friend => friend.id === error.key) && <p className="editor-error" role="alert">{error.text}</p>}
    <div className="share-sheet-actions"><button type="button" className="plan-primary" onClick={onClose}>Done</button></div>
  </Sheet>;
}

/** What a shared link opens. session(): a session to ask with (guests get an anonymous one). */
export function JoinSheet({ client, token, session, onJoined, onClose }) {
  const [preview, setPreview] = useState(undefined); // undefined: loading, null: no longer works
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let stale = false;
    session().then(() => previewLobby(client, token))
      .then(found => { if (!stale) setPreview(found); })
      .catch(failure => { if (!stale) { setPreview(null); setError(lobbyError(failure)); } });
    return () => { stale = true; };
  }, [client, token, session]);

  async function join() {
    setBusy(true);
    setError("");
    try {
      const id = await joinByLink(client, token);
      onJoined(await loadLobby(client, id));
    } catch (failure) {
      // full, expired or reset since the preview, or you can't join: say so and offer nothing else
      if (["42501", "23514"].includes(failure?.code)) setPreview(null);
      setError(lobbyError(failure));
      setBusy(false);
    }
  }

  if (preview === undefined) return <Sheet title="Opening the link…" onClose={onClose}>
    <div className="share-sheet-actions"><button type="button" className="plan-secondary" onClick={onClose}>Close</button></div>
  </Sheet>;
  if (!preview) return <Sheet title={error ? "Can’t join this walk" : "This link doesn’t work any more"} onClose={onClose}>
    <p className="share-what">{error || "This link has expired or was turned off. Ask for a new one."}</p>
    <div className="share-sheet-actions"><button type="button" className="plan-primary" onClick={onClose}>Close</button></div>
  </Sheet>;
  return <Sheet title={preview.title} onClose={onClose}>
    <p className="share-what">{previewLine(preview)}. Join to see the stops and change them together.</p>
    {error && <p className="editor-error" role="alert">{error}</p>}
    <div className="share-sheet-actions">
      <button type="button" className="plan-secondary" onClick={onClose}>Not now</button>
      <button type="button" className="plan-primary" disabled={busy} onClick={join}>{busy ? "Joining…" : "Join"}</button>
    </div>
  </Sheet>;
}
