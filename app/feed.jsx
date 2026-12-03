"use client";

// Feed: walks your friends chose to share, and Find friends. Plus the share sheet (Only me / Friends) that a finished
// walk opens. Nothing is shared unless you pick Friends; row level security decides who sees what, not this file.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Icon } from "./icons";
import { Avatar, RouteThumb } from "./profile";
import {
  acceptFriend, addFriend, blockPerson, endFriendship, friendIds, loadFeed, loadFriendships, loadMyShares, normalUsername,
  notSetUp, otherSide, publishShare, relationship, reportShare, saveUsername, searchPeople, sharedDay, sharerName,
  shareProjection, unshare,
} from "../lib/social.mjs";

const PAGE = 20;
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const problem = error => notSetUp(error) ? "missing" : "error";

/** Your friendships, which walks you've shared and your username; refetched when the app comes back into view. */
export function useSocial(client, me) {
  const [state, setState] = useState({ status: me ? "loading" : "off", friendships: [], myShares: new Map(), username: null });
  const reload = useCallback(async () => {
    if (!me || !client) return;
    try {
      const [friendships, shares, profile] = await Promise.all([loadFriendships(client), loadMyShares(client, me),
        client.from("profiles").select("username").eq("id", me).single()]);
      if (profile.error) throw profile.error;
      setState({ status: "ready", friendships, myShares: new Map(shares.map(share => [share.source_key, share.id])), username: profile.data?.username ?? null });
    } catch (error) {
      setState(old => ({ ...old, status: problem(error) }));
    }
  }, [client, me]);
  useEffect(() => {
    void reload();
    const onFocus = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
  }, [reload]);
  return { ...state, reload, setState, friends: friendIds(state.friendships, me) };
}

// ---------- the page ----------

export function FeedPage({ client, me, social, guest, onClose, onSignIn, onWalkThis }) {
  const close = useRef(null);
  const search = useRef(null);
  const [feed, setFeed] = useState({ status: "loading", items: [], more: false });

  useEffect(() => {
    const opener = document.activeElement;
    close.current?.focus();
    const onKey = event => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.documentElement.classList.add("profile-open");
    return () => { document.removeEventListener("keydown", onKey); document.documentElement.classList.remove("profile-open"); opener?.focus?.(); };
  }, [onClose]);

  const load = useCallback(async (before = null) => {
    if (guest) return;
    if (!before) setFeed(old => ({ ...old, status: old.items.length ? "ready" : "loading" }));
    try {
      const items = await loadFeed(client, { before, limit: PAGE });
      setFeed(old => ({ status: "ready", items: before ? [...old.items, ...items] : items, more: items.length === PAGE }));
    } catch (error) {
      setFeed(old => ({ ...old, status: problem(error) }));
    }
  }, [client, guest]);
  useEffect(() => {
    void load();
    const onFocus = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
  }, [load]);

  async function act(run) { // a friend or share change: do it, then reload what it touches
    await run();
    await Promise.all([social.reload(), load()]);
  }

  const setUp = social.status !== "missing" && feed.status !== "missing";
  return <div className="profile-page feed-page" role="dialog" aria-modal="true" aria-labelledby="feed-page-title">
    <header className="feed-top">
      <button ref={close} type="button" className="profile-back" onClick={onClose}><Icon name="arrowLeft" size={18}/>Map</button>
      <h1 id="feed-page-title">Feed</h1>
    </header>
    <div className="profile-grid feed-grid">
      {guest
        ? <div className="feed-empty">
            <Icon name="route" size={28}/>
            <strong>Sign in to connect</strong>
            <p>Add friends by username and see the walks they choose to share. Nothing of yours is shared unless you pick Friends.</p>
            <div>
              {onSignIn && <button type="button" className="plan-primary" onClick={onSignIn}>Sign in</button>}
              <button type="button" className="plan-secondary" onClick={onClose}>Explore walks</button>
            </div>
          </div>
        : !setUp
        ? <div className="feed-empty" role="status">
            <Icon name="route" size={28}/>
            <strong>Friends isn’t set up yet</strong>
            <p>This copy of Routable doesn’t have friends and sharing switched on. Walks still work as usual.</p>
            <div><button type="button" className="plan-secondary" onClick={onClose}>Explore walks</button></div>
          </div>
        : <>
            <FindFriends client={client} me={me} social={social} inputRef={search} act={act}/>
            <section className="feed-shares" aria-labelledby="feed-shares-title">
              <h2 id="feed-shares-title">Shared walks</h2>
              {feed.status === "loading" && <p className="feed-status" role="status">Loading shared walks…</p>}
              {feed.status === "error" && <div className="feed-status is-error" role="alert">
                <span>{offline() ? "You’re offline. Shared walks will load when you’re back." : "Couldn’t load shared walks."}</span>
                <button type="button" className="inline-link" onClick={() => load()}>Retry</button>
              </div>}
              {feed.status === "ready" && !feed.items.length && (social.friends.length
                ? <div className="feed-empty"><Icon name="route" size={28}/><strong>No shared walks yet</strong>
                    <p>When friends share a walk, it’ll appear here.</p></div>
                : <div className="feed-empty"><Icon name="route" size={28}/><strong>Find friends to see their walks</strong>
                    <p>Search for a friend’s username above. Once they accept, the walks they share show up here.</p>
                    <div><button type="button" className="plan-primary" onClick={() => search.current?.focus()}>Find friends</button></div></div>)}
              {feed.items.length > 0 && <ol className="feed-list">
                {feed.items.map(share => <li key={share.id}>
                  <ShareCard share={share} mine={share.owner === me} onWalkThis={() => onWalkThis(share)}
                    onUnshare={() => act(() => unshare(client, share.id))}
                    onReport={reason => reportShare(client, { userId: share.owner, shareId: share.id, reason })}
                    onBlock={() => act(() => blockPerson(client, share.owner))}
                    onUnfriend={() => act(() => endFriendship(client, me, share.owner))}/>
                </li>)}
              </ol>}
              {feed.more && <button type="button" className="plan-secondary feed-more" onClick={() => load(feed.items.at(-1).created_at)}>Show more</button>}
            </section>
          </>}
    </div>
  </div>;
}

// ---------- Find friends ----------

function FindFriends({ client, me, social, inputRef, act }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null); // null: nothing searched yet
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const searchId = useId();

  useEffect(() => {
    const text = query.trim().replace(/^@/, "");
    if (text.length < 3) { setResults(null); return; }
    let stale = false;
    const timer = setTimeout(() => searchPeople(client, text)
      .then(people => { if (!stale) setResults(people); })
      .catch(() => { if (!stale) setError("Search didn’t work. Try again."); }), 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [client, query]);

  async function run(id, task) {
    setBusy(id); setError("");
    try { await act(task); } catch (failure) { setError(failure?.message || "That didn’t go through. Try again."); } finally { setBusy(null); }
  }

  const incoming = social.friendships.filter(row => row.status === "pending" && row.addressee === me).map(row => otherSide(row, me));
  const friends = social.friendships.filter(row => row.status === "accepted").map(row => otherSide(row, me));

  return <section className="find-friends card-block" aria-labelledby="find-friends-title">
    <h2 id="find-friends-title">Find friends</h2>
    <UsernameRow client={client} me={me} social={social}/>
    <label className="find-friends-field" htmlFor={searchId}>
      <Icon name="search" size={18}/>
      <input ref={inputRef} id={searchId} type="search" value={query} onChange={event => { setQuery(event.target.value); setError(""); }}
        placeholder="Search by username" autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search"/>
    </label>
    {results && (results.length
      ? <ul className="people">{results.map(person => <PersonRow key={person.id} person={{ ...person, name: person.display_name || person.username }}
          state={relationship(social.friendships, me, person.id)} busy={busy === person.id}
          onAdd={() => run(person.id, () => addFriend(client, me, person.id, social.friendships))}
          onCancel={() => run(person.id, () => endFriendship(client, me, person.id))}/>)}</ul>
      : <p className="feed-status">No one found. Check the username or <InviteLink/>.</p>)}
    {error && <p className="editor-error" role="alert">{error}</p>}

    {incoming.length > 0 && <>
      <h3 className="people-title">Requests</h3>
      <ul className="people">{incoming.map(person => <PersonRow key={person.id} person={person} state="incoming" busy={busy === person.id}
        onAdd={() => run(person.id, () => acceptFriend(client, me, person.id))}
        onCancel={() => run(person.id, () => endFriendship(client, me, person.id))}/>)}</ul>
    </>}
    {friends.length > 0 && <>
      <h3 className="people-title">Friends <span>{friends.length}</span></h3>
      <ul className="people">{friends.map(person => <PersonRow key={person.id} person={person} state="friends" busy={busy === person.id}
        onCancel={() => window.confirm(`Remove ${person.name} as a friend? You’ll stop seeing each other’s shared walks.`)
          && run(person.id, () => endFriendship(client, me, person.id))}/>)}</ul>
    </>}
  </section>;
}

function PersonRow({ person, state, busy, onAdd, onCancel }) {
  return <li className="person">
    <Avatar name={person.name} size={36}/>
    <span className="person-name"><strong>{person.name}</strong>{person.username && <small>@{person.username}</small>}</span>
    <span className="person-actions">
      {state === "none" && <button type="button" className="plan-primary person-button" disabled={busy} onClick={onAdd}>Add</button>}
      {state === "requested" && <button type="button" className="plan-secondary person-button" disabled={busy} onClick={onCancel}
        aria-label={`Cancel your request to ${person.name}`}>Requested</button>}
      {state === "incoming" && <>
        <button type="button" className="plan-primary person-button" disabled={busy} onClick={onAdd}>Accept</button>
        <button type="button" className="plan-secondary person-button" disabled={busy} onClick={onCancel}>Decline</button>
      </>}
      {state === "friends" && <button type="button" className="plan-secondary person-button is-quiet" disabled={busy} onClick={onCancel}
        aria-label={`Remove ${person.name} as a friend`}>Friends</button>}
    </span>
  </li>;
}

function InviteLink() {
  const [copied, setCopied] = useState(false);
  async function invite() {
    const data = { title: "Routable", text: "Walk Boston with me on Routable", url: window.location.origin };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(data.url); setCopied(true); }
    } catch {} // closing the share sheet isn't an error
  }
  return <button type="button" className="inline-link" onClick={invite}>{copied ? "link copied" : "send an invite"}</button>;
}

/** Your username: the one thing friends search for. */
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
    } catch (failure) { setError(failure.message || "Couldn’t save your username."); } finally { setSaving(false); }
  }
  if (!editing && social.username) return <p className="username-row">Friends find you as <strong>@{social.username}</strong>{" "}
    <button type="button" className="inline-link" onClick={() => { setDraft(social.username); setEditing(true); }}>Change</button></p>;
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
    <small id="username-hint">3 to 20 lowercase letters, numbers or _.</small>
    {error && <p className="editor-error" role="alert">{error}</p>}
  </form>;
}

// ---------- a shared walk ----------

function ShareCard({ share, mine, onWalkThis, onUnshare, onReport, onBlock, onUnfriend }) {
  const name = mine ? "You" : sharerName(share);
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(task, done = "") {
    setBusy(true); setNote("");
    try { await task(); if (done) setNote(done); } catch { setNote("That didn’t go through. Try again."); } finally { setBusy(false); }
  }
  return <article className="activity share-card">
    <header>
      <Avatar name={name} size={38}/>
      <div>
        <small>{name} · {sharedDay(share.shared_on)}{share.area && ` · ${share.area}`}</small>
        <h3>{share.title}</h3>
      </div>
      <details className="share-more">
        <summary aria-label={`More for ${share.title}`}><span aria-hidden="true">•••</span></summary>
        <div className="share-menu">
          {mine
            ? <button type="button" disabled={busy} onClick={() => window.confirm("Stop sharing this walk? Friends won’t see it any more.") && run(onUnshare)}>Stop sharing</button>
            : <>
                <button type="button" onClick={() => setReporting(value => !value)} aria-expanded={reporting}>Report</button>
                <button type="button" disabled={busy} onClick={() => window.confirm(`Remove ${name} as a friend?`) && run(onUnfriend)}>Remove friend</button>
                <button type="button" className="is-danger" disabled={busy}
                  onClick={() => window.confirm(`Block ${name}? You won’t see each other’s walks, and they can’t find or add you.`) && run(onBlock)}>Block</button>
              </>}
        </div>
      </details>
    </header>
    <ol className="share-stops">{share.stops.map((stop, index) => <li key={`${stop.placeId}:${index}`}>{stop.name}</li>)}</ol>
    {share.minutes && <p className="share-meta"><Icon name="clock" size={15}/>About {share.minutes} min</p>}
    {reporting && <div className="share-report" role="group" aria-label="Why are you reporting this?">
      {[["spam", "Spam"], ["offensive", "Offensive"], ["unsafe", "Unsafe place"], ["other", "Something else"]].map(([reason, label]) =>
        <button key={reason} type="button" className="chip" disabled={busy}
          onClick={() => run(() => onReport(reason), "Thanks. We’ll take a look.").then(() => setReporting(false))}>{label}</button>)}
    </div>}
    {note && <p className="feed-status" role="status">{note}</p>}
    <div className="activity-map"><RouteThumb path={share.stops.map(stop => stop.point)}/></div>
    <div className="share-actions">
      <button type="button" className="plan-secondary" onClick={onWalkThis}><Icon name="walk" size={16}/>Walk this</button>
    </div>
  </article>;
}

// ---------- sharing a finished walk ----------

/** "Share with friends": Only me (the default) or Friends, a title you can change, and exactly what goes out. */
export function ShareSheet({ client, walk, completion, sharedId, onShared, onClose }) {
  const [audience, setAudience] = useState(sharedId ? "friends" : "me");
  const [title, setTitle] = useState(walk.title);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const projection = shareProjection({ walk, completion, title });
  const dropped = (walk.stops?.length ?? 0) - (projection?.stops.length ?? 0);
  const box = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    box.current?.querySelector("input")?.focus();
    const onKey = event => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); opener?.focus?.(); };
  }, [onClose]);

  async function save(event) {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      if (audience === "friends") onShared((await publishShare(client, projection)).id);
      else { if (sharedId) await unshare(client, sharedId); onShared(null); }
      onClose();
    } catch (failure) {
      setError(notSetUp(failure) ? "Friends isn’t set up yet." : offline() ? "You’re offline. Try again when you’re back." : failure?.message || "Couldn’t save. Try again.");
    } finally { setSaving(false); }
  }

  return <div className="share-sheet-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <form ref={box} className="share-sheet" role="dialog" aria-modal="true" aria-labelledby="share-sheet-title" onSubmit={save}>
      <h2 id="share-sheet-title">Share this walk</h2>
      <fieldset className="share-audience">
        <legend>Who can see it</legend>
        {[["me", "Only me", "It stays in your Activity."], ["friends", "Friends", "Friends see it in their Feed and on their map."]].map(([value, label, hint]) =>
          <label key={value} className="share-option" data-on={audience === value || undefined}>
            <input type="radio" name="audience" value={value} checked={audience === value} onChange={() => setAudience(value)}/>
            <span><strong>{label}</strong><small>{hint}</small></span>
          </label>)}
      </fieldset>
      {audience === "friends" && (projection ? <>
        <label className="share-title" htmlFor="share-title-input">Title</label>
        <input id="share-title-input" className="share-title-input" value={title} maxLength={80} onChange={event => setTitle(event.target.value)}/>
        <p className="share-what">Friends will see the title, these stops in order, about how long it took, and the day.
          Never your location, the time, who you were with or your photos.</p>
        <ol className="share-stops">{projection.stops.map((stop, index) => <li key={`${stop.placeId}:${index}`}>{stop.name}</li>)}</ol>
        {dropped > 0 && <p className="share-what">{dropped === 1 ? "1 stop isn’t a named place, so it’s left out." : `${dropped} stops aren’t named places, so they’re left out.`}</p>}
      </> : <p className="share-what">This walk has no named places to share, so it stays with you.</p>)}
      {error && <p className="editor-error" role="alert">{error}</p>}
      <div className="share-sheet-actions">
        <button type="button" className="plan-secondary" onClick={onClose}>Cancel</button>
        <button type="submit" className="plan-primary" disabled={saving || (audience === "friends" && !projection)}>
          {saving ? "Saving…" : audience === "friends" ? (sharedId ? "Update share" : "Share with friends") : sharedId ? "Stop sharing" : "Done"}</button>
      </div>
    </form>
  </div>;
}
