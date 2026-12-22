"use client";

// The people you walk with: your username, finding someone by theirs, requests, and your friends.

import { useEffect, useId, useRef, useState } from "react";
import { ConfirmStep } from "./confirm-step";
import { FlipList } from "./flip-list";
import { Icon } from "./icons";
import { Avatar } from "./profile";
import { friendlyError } from "../lib/friendly-error.mjs";
import { isPresetAvatar, profileAvatarUrls } from "../lib/profile-avatar.mjs";
import { acceptFriend, addFriend, endFriendship, normalUsername, otherSide, relationship, saveUsername, searchPeople } from "../lib/social.mjs";

/** People's pictures as { path: url | null }, asked for once per path. Null (or not yet loaded) shows initials. */
export function useAvatarUrls(client, paths) {
  const [urls, setUrls] = useState({});
  const key = [...new Set(paths.filter(Boolean))].sort().join("|");
  useEffect(() => {
    const missing = key ? key.split("|").filter(path => !(path in urls)) : [];
    if (!client || !missing.length) return;
    let stale = false;
    profileAvatarUrls(client, missing).then(found => { if (!stale) setUrls(old => ({ ...old, ...found })); })
      .catch(() => { if (!stale) setUrls(old => ({ ...old, ...Object.fromEntries(missing.map(path => [path, null])) })); });
    return () => { stale = true; };
  }, [client, key, urls]);
  return urls;
}
export const avatarOf = (urls, path) => ({ src: path ? urls[path] ?? null : null, contain: isPresetAvatar(path) });

/** Requests waiting for an answer (`onlyRequests`: the Feed shows them on top), or everything: your username, search, friends. */
export function FindFriends({ client, me, social, act, onlyRequests = false, avatars = {}, onPerson = null }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null); // null: nothing searched yet
  const [busy, setBusy] = useState(null); // { id, word }: whose button is waiting for an answer, and what it says meanwhile
  const [error, setError] = useState(null); // { id, text }: said beside the person it's about, or below when there's no such row
  const [news, setNews] = useState(null); // { id, text }: who became a friend just now
  const [removing, setRemoving] = useState(null); // the friend whose Remove is asking first
  const searchId = useId(), said = useRef(null);

  useEffect(() => {
    const text = query.trim().replace(/^@/, "");
    if (text.length < 3) { setResults(null); return; }
    let stale = false;
    const timer = setTimeout(() => searchPeople(client, text)
      .then(people => { if (!stale) setResults(people); })
      .catch(() => { if (!stale) setError({ text: "Search didn’t work. Try again." }); }), 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [client, query]);

  /** Does it and waits for the answer: `word` is what the button says until then. Nothing is called done before. */
  async function run(id, word, task) {
    setBusy({ id, word }); setError(null); setNews(null);
    try { await act(task); return true; } catch (failure) { setError({ id, text: friendlyError(failure, "That didn’t go through. Try again.") }); return false; } finally { setBusy(null); }
  }
  const accept = async person => { if (await run(person.id, "Accepting…", () => acceptFriend(client, me, person.id))) setNews({ id: person.id, text: `You and ${person.name} are friends` }); };
  // the button you pressed is gone: go on from the person, where they are now, or from the line that says so
  useEffect(() => {
    if (!news || document.activeElement !== document.body) return;
    (said.current?.parentElement.querySelector(`[data-key="${news.id}"] .person-open`) ?? said.current)?.focus({ preventScroll: true });
  }, [news]);

  const incoming = social.friendships.filter(row => row.status === "pending" && row.addressee === me).map(row => otherSide(row, me));
  const friends = social.friendships.filter(row => row.status === "accepted").map(row => otherSide(row, me));

  const about = person => ({ avatars, person, busy: busy?.id === person.id ? busy.word : null, error: error?.id === person.id ? error.text : null });
  const requests = incoming.length > 0 && <>
    <h3 className="people-title" data-key="requests">Requests</h3>
    <ul className="people">{incoming.map(person => <PersonRow key={person.id} {...about(person)} state="incoming" onAdd={() => accept(person)}
      onCancel={() => run(person.id, "Declining…", () => endFriendship(client, me, person.id))}/>)}</ul>
  </>;
  const shown = [...incoming, ...friends, ...(results ?? [])], problem = error && !shown.some(person => person.id === error.id) && <p className="editor-error" role="alert">{error.text}</p>;
  if (onlyRequests) return requests || error || news ? <section className="find-friends friend-requests" aria-label="Friend requests">{requests}
    {problem}<p className="feed-status" role="status" ref={said} tabIndex={-1}>{news?.text}</p></section> : null;

  return <section className="find-friends" aria-label="Friends">
    <UsernameRow client={client} me={me} social={social}/>
    <label className="find-friends-field" htmlFor={searchId}>
      <Icon name="search" size={18}/>
      <input id={searchId} type="search" value={query} onChange={event => { setQuery(event.target.value); setError(null); }}
        placeholder="Search by username" autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search"/>
    </label>
    {results && (results.length
      ? <ul className="people">{results.map(found => { const person = { ...found, name: found.display_name || found.username }, state = relationship(social.friendships, me, person.id); return <PersonRow key={person.id} {...about(person)}
          avatars={{}} state={state} onAdd={() => state === "incoming" ? accept(person) : run(person.id, "Adding…", () => addFriend(client, me, person.id, social.friendships))}
          onCancel={() => run(person.id, "Canceling…", () => endFriendship(client, me, person.id))}/>; })}</ul>
      : <p className="feed-status">No one found. Check the username or <InviteLink/>.</p>)}
    {problem}

    <FlipList as="div" className="find-friends" order={[...incoming, "friends", ...friends].map(person => person.id ?? person).join()}>
      {requests}
      {friends.length > 0 && <>
        <h3 className="people-title" data-key="friends">Friends <span>{friends.length}</span></h3>
        <ul className="people">{friends.map(person => <PersonRow key={person.id} {...about(person)} state="friends" onOpen={onPerson && (() => onPerson(person.id))}
          onCancel={() => setRemoving(person.id)}
          confirm={removing === person.id && <ConfirmStep text={`You’ll stop seeing each other’s shared walks.`} action={`Remove ${person.name}`}
            busy={busy?.id === person.id} onCancel={() => setRemoving(null)}
            onConfirm={() => run(person.id, "Removing…", () => endFriendship(client, me, person.id)).then(() => setRemoving(null))}/>}/>)}</ul>
      </>}
    </FlipList>
    <p className="sr-only" role="status" ref={said} tabIndex={-1}>{news?.text}</p>
  </section>;
}

/** `busy`: what the button you pressed says until the answer comes. */
function PersonRow({ person, state, busy, error, onAdd, onCancel, onOpen = null, confirm = null, avatars = {} }) {
  const word = (own, waiting) => busy === waiting ? busy : own, waits = Boolean(busy);
  const who = <><Avatar name={person.name} size={40} {...avatarOf(avatars, person.avatarPath)}/>
    <span className="person-name"><strong>{person.name}</strong>{person.username && <small>@{person.username}</small>}</span></>;
  return <li className="person" data-key={person.id}>
    {onOpen ? <button type="button" className="person-open" onClick={onOpen}>{who}</button> : who}
    <span className="person-actions">
      {state === "none" && <button type="button" className="plan-primary person-button" disabled={waits} onClick={onAdd}>{word("Add", "Adding…")}</button>}
      {state === "requested" && <button type="button" className="plan-secondary person-button" disabled={waits} onClick={onCancel}
        aria-label={waits ? undefined : `Requested. Cancel your request to ${person.name}`}>{word("Requested", "Canceling…")}</button>}
      {state === "incoming" && <>
        <button type="button" className="plan-primary person-button" disabled={waits} onClick={onAdd}>{word("Accept", "Accepting…")}</button>
        <button type="button" className="plan-secondary person-button" disabled={waits} onClick={onCancel}>{word("Decline", "Declining…")}</button>
      </>}
      {state === "friends" && <button type="button" className="plan-secondary person-button is-quiet" disabled={waits} onClick={onCancel}
        aria-label={waits ? undefined : `Remove ${person.name} as a friend`}>{word("Remove", "Removing…")}</button>}
    </span>
    {confirm}
    {error && <p className="editor-error" role="alert">{error}</p>}
  </li>;
}

function InviteLink() {
  const [copied, setCopied] = useState(false);
  async function invite() {
    const data = { title: "ontheway", text: "Walk Boston with me", url: window.location.origin };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(data.url); setCopied(true); }
    } catch {} // closing the share sheet isn't an error
  }
  return <button type="button" className="inline-link" onClick={invite}>{copied ? "link copied" : "send an invite"}</button>;
}

/** Your username: the one thing friends search for. Accounts made before sign-up asked for one pick it here, once. */
function UsernameRow({ client, me, social }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function save(event) {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      const username = await saveUsername(client, me, draft);
      social.setState(old => ({ ...old, username }));
      setEditing(false);
    } catch (failure) { setError(friendlyError(failure, "Couldn’t save your username.")); } finally { setSaving(false); }
  }
  // set at sign-up (or once here, for older accounts) and fixed after that
  if (social.username) return <p className="username-row">Friends find you as <strong>@{social.username}</strong></p>;
  if (!editing) return <p className="username-row">Pick a username so friends can find you.{" "}
    <button type="button" className="inline-link" onClick={() => { setDraft(""); setEditing(true); }}>Choose username</button></p>;
  return <form className="username-form" onSubmit={save}>
    <label htmlFor="username-input">Username</label>
    <div>
      <input id="username-input" value={draft} onChange={event => setDraft(event.target.value)} autoFocus maxLength={21}
        autoCapitalize="none" autoComplete="username" spellCheck={false} aria-describedby="username-hint"/>
      <button type="submit" className="plan-primary person-button" disabled={saving || !normalUsername(draft)}>{saving ? "Saving…" : "Save"}</button>
      <button type="button" className="plan-secondary person-button" onClick={() => setEditing(false)}>Cancel</button>
    </div>
    <small id="username-hint">3 to 20 lowercase letters, numbers or _. It can’t be changed later.</small>
    {error && <p className="editor-error" role="alert">{error}</p>}
  </form>;
}
