"use client";

// Feed: walks your friends chose to share, and Find friends. Plus the share sheet (Only me / Friends) that a finished
// walk opens. Nothing is shared unless you pick Friends; row level security decides who sees what, not this file.

import { ReplayButton } from "./replay-button";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Icon } from "./icons";
import { ConfirmStep } from "./confirm-step";
import { sharePhotosOn } from "../lib/features.mjs";
import { analytics } from "../lib/analytics.mjs";
import { loadWalkPhotos, shotsFor } from "../lib/stop-photos.mjs";
import { Avatar, RouteThumb } from "./profile";
import { RouteSketch, duration } from "./route-list";
import { shareLinkUrl, shareWalk } from "../lib/share-link.mjs";
import { isPresetAvatar, profileAvatarUrls } from "../lib/profile-avatar.mjs";
import { SheetHead } from "./sheet-head";
import { friendlyError } from "../lib/friendly-error.mjs";
import {
  acceptFriend, addFriend, blockPerson, endFriendship, friendIds, loadFeed, loadFriendships, loadMyShares, normalUsername,
  notSetUp, otherSide, publishShare, relationship, reportShare, saveUsername, searchPeople, sharedDay, sharerName,
  shareProjection, unshare, cleanSharePhoto, setSharePhoto, clearSharePhoto, sharePhotoUrls, savedId,
} from "../lib/social.mjs";

const PAGE = 20;
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const problem = error => notSetUp(error) ? "missing" : "error";

/** Your friendships, which walks you've shared and your username; refetched when the app comes back into view. */
export function useSocial(client, me) {
  const [state, setState] = useState({ status: me ? "loading" : "off", friendships: [], myShares: new Map(), myPhotos: new Map(), myLinks: new Set(), username: null });
  const reload = useCallback(async () => {
    if (!me || !client) return;
    try {
      const [friendships, shares, profile] = await Promise.all([loadFriendships(client), loadMyShares(client, me),
        client.from("profiles").select("username").eq("id", me).single()]);
      if (profile.error) throw profile.error;
      setState({ status: "ready", friendships, myShares: new Map(shares.map(share => [share.source_key, share.id])),
        myPhotos: new Map(shares.map(share => [share.id, share.photo_path ?? null])),
        myLinks: new Set(shares.filter(share => share.audience === "link").map(share => share.id)), username: profile.data?.username ?? null });
    } catch (error) {
      setState(old => ({ ...old, status: problem(error) }));
    }
  }, [client, me]);
  useEffect(() => {
    void reload();
    const onFocus = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", onFocus);
    // a friend request sent while the app is open still reaches the Feed tab's count within a minute
    const timer = setInterval(() => { if (document.visibilityState === "visible") void reload(); }, 60_000);
    return () => { document.removeEventListener("visibilitychange", onFocus); clearInterval(timer); };
  }, [reload]);
  return { ...state, reload, setState, friends: friendIds(state.friendships, me) };
}

/** People's pictures as { path: url | null }, asked for once per path. Null (or not yet loaded) shows initials. */
function useAvatarUrls(client, paths) {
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
const avatarOf = (urls, path) => ({ src: path ? urls[path] ?? null : null, contain: isPresetAvatar(path) });

// ---------- the page ----------

// "From Routable": a couple of curated walks for this time of year, labelled as Routable's and drawn as walks (a route
// sketch, no avatar), so they never pass for a friend. They give the Feed something to open before friends join.
function RoutablePicks({ picks, onOpen }) {
  if (!picks?.length || !onOpen) return null;
  return <section className="routable-picks" aria-labelledby="routable-picks-title">
    <h2 id="routable-picks-title">From ontheway</h2>
    <p className="routable-picks-note">Walks we picked for this time of year.</p>
    <ul>{picks.map(walk => <li key={walk.id}>
      <button type="button" onClick={() => onOpen(walk.id)}>
        <span className="from-here-sketch" aria-hidden="true"><RouteSketch walk={walk}/></span>
        <span><strong>{walk.title}</strong><small>{[walk.area, duration(walk.durationMin)].filter(Boolean).join(" · ")}</small></span>
        <Icon name="chevronRight" size={18}/>
      </button>
    </li>)}</ul>
  </section>;
}

export function FeedPage({ client, me, social, guest, onClose, onSignIn, onWalkThis, savedIds, onSave, picks = [], onOpenWalk = null, onReplay = null }) {
  const close = useRef(null);
  const search = useRef(null);
  const [feed, setFeed] = useState({ status: "loading", items: [], more: false });
  // Friends (your username, search, the list) waits behind one button once you have friends: the feed is the point.
  const [friendsOpen, setFriendsOpen] = useState(false);
  const showFriends = friendsOpen || !social.friends.length;
  const openFriends = () => { setFriendsOpen(true); setTimeout(() => search.current?.focus()); };

  useEffect(() => {
    const opener = document.activeElement;
    close.current?.focus();
    const onKey = event => {
      if (event.key !== "Escape") return;
      const menu = document.querySelector(".share-more[open]"); // Escape closes an open ••• menu first, not the whole Feed
      if (menu) { menu.open = false; menu.querySelector("summary")?.focus(); return; }
      onClose();
    };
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

  // Photos come as short-lived signed URLs, asked for once per path; one that can't be read keeps the route sketch.
  const [photos, setPhotos] = useState({});
  useEffect(() => {
    const missing = feed.items.map(share => share.photo_path).filter(path => path && !(path in photos));
    if (!missing.length) return;
    let stale = false;
    sharePhotoUrls(client, missing).then(urls => {
      if (!stale) setPhotos(old => ({ ...old, ...Object.fromEntries(missing.map(path => [path, urls[path] ?? null])) }));
    });
    return () => { stale = true; };
  }, [client, feed.items, photos]);

  const avatars = useAvatarUrls(guest ? null : client, [
    ...feed.items.map(share => share.owner_profile?.avatar_path),
    ...social.friendships.flatMap(row => [row.requester_profile?.avatar_path, row.addressee_profile?.avatar_path]),
  ]);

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
        ? <><div className="feed-empty">
            <Icon name="route" size={28}/>
            <strong>Sign in to connect</strong>
            <p>Add friends by username and see the walks they choose to share. Nothing of yours is shared unless you pick Friends.</p>
            <div>
              {onSignIn && <button type="button" className="plan-primary" onClick={onSignIn}>Sign in</button>}
              <button type="button" className="plan-secondary" onClick={onClose}>Explore walks</button>
            </div>
          </div>
          <RoutablePicks picks={picks} onOpen={onOpenWalk}/></>
        : !setUp
        ? <div className="feed-empty" role="status">
            <Icon name="route" size={28}/>
            <strong>Friends isn’t set up yet</strong>
            <p>This copy of ontheway doesn’t have friends and sharing switched on. Walks still work as usual.</p>
            <div><button type="button" className="plan-secondary" onClick={onClose}>Explore walks</button></div>
          </div>
        : <>
            {social.friends.length > 0 && <button type="button" className="chip feed-friends-toggle" aria-expanded={showFriends}
              aria-controls="find-friends" onClick={() => showFriends ? setFriendsOpen(false) : openFriends()}>
              <Icon name="search" size={15}/>Friends · {social.friends.length}<Icon name={showFriends ? "chevronUp" : "chevronDown"} size={15}/></button>}
            <FindFriends client={client} me={me} social={social} inputRef={search} act={act} compact={!showFriends} avatars={avatars}/>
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
                    <div><button type="button" className="plan-primary" onClick={openFriends}>Find friends</button></div></div>)}
              {feed.items.length > 0 && <ol className="feed-list">
                {feed.items.map((share, i) => <li key={share.id} style={{ "--i": i % 20 }}>
                  <ShareCard share={share} mine={share.owner === me} avatar={avatarOf(avatars, share.owner_profile?.avatar_path)} onWalkThis={() => onWalkThis(share)}
                    photo={share.photo_path ? photos[share.photo_path] : null}
                    onReplay={onReplay ? () => onReplay(share, share.photo_path ? photos[share.photo_path] ?? null : null) : null}
                    saved={savedIds?.has(savedId(share))} onSave={onSave && share.owner !== me ? () => onSave(share) : null}
                    onUnshare={() => act(() => unshare(client, share.id, share.photo_path))}
                    onReport={reason => reportShare(client, { userId: share.owner, shareId: share.id, reason })}
                    onBlock={() => act(() => blockPerson(client, share.owner))}
                    onUnfriend={() => act(() => endFriendship(client, me, share.owner))}/>
                </li>)}
              </ol>}
              {feed.more && <button type="button" className="plan-secondary feed-more" onClick={() => load(feed.items.at(-1).created_at)}>Show more</button>}
              {feed.status === "ready" && feed.items.length > 0 && !feed.more && <p className="feed-end">You’re all caught up</p>}
            </section>
            <RoutablePicks picks={picks} onOpen={onOpenWalk}/>
          </>}
    </div>
  </div>;
}

// ---------- Find friends ----------

// compact: only friend requests waiting for you (they need an answer); the rest opens from the Friends button
function FindFriends({ client, me, social, inputRef, act, compact = false, avatars = {} }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null); // null: nothing searched yet
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(null); // the friend whose Remove is asking first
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
    try { await act(task); } catch (failure) { setError(friendlyError(failure, "That didn’t go through. Try again.")); } finally { setBusy(null); }
  }

  const incoming = social.friendships.filter(row => row.status === "pending" && row.addressee === me).map(row => otherSide(row, me));
  const friends = social.friendships.filter(row => row.status === "accepted").map(row => otherSide(row, me));

  const requests = incoming.length > 0 && <>
    <h3 className="people-title">Requests</h3>
    <ul className="people">{incoming.map(person => <PersonRow key={person.id} avatars={avatars} person={person} state="incoming" busy={busy === person.id}
      onAdd={() => run(person.id, () => acceptFriend(client, me, person.id))}
      onCancel={() => run(person.id, () => endFriendship(client, me, person.id))}/>)}</ul>
  </>;
  if (compact) return requests ? <section className="find-friends card-block" aria-label="Friend requests">{requests}
    {error && <p className="editor-error" role="alert">{error}</p>}</section> : null;

  return <section className="find-friends card-block" id="find-friends" aria-labelledby="find-friends-title">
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

    {requests}
    {friends.length > 0 && <>
      <h3 className="people-title">Friends <span>{friends.length}</span></h3>
      <ul className="people">{friends.map(person => <PersonRow key={person.id} avatars={avatars} person={person} state="friends" busy={busy === person.id}
        onCancel={() => setRemoving(person.id)}
        confirm={removing === person.id && <ConfirmStep text={`You’ll stop seeing each other’s shared walks.`} action={`Remove ${person.name}`}
          busy={busy === person.id} onCancel={() => setRemoving(null)}
          onConfirm={() => run(person.id, () => endFriendship(client, me, person.id)).then(() => setRemoving(null))}/>}/>)}</ul>
    </>}
  </section>;
}

function PersonRow({ person, state, busy, onAdd, onCancel, confirm = null, avatars = {} }) {
  return <li className="person">
    <Avatar name={person.name} size={36} {...avatarOf(avatars, person.avatarPath)}/>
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
    {confirm}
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

// ---------- a shared walk ----------

export function ShareCard({ share, mine, avatar = null, photo, saved, onSave, onWalkThis, onReplay = null, onUnshare, onReport, onBlock, onUnfriend }) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const name = mine ? "You" : sharerName(share);
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(null); // { text, action, task } while the menu asks first
  async function run(task, done = "") {
    setBusy(true); setNote("");
    try { await task(); if (done) setNote(done); } catch { setNote("That didn’t go through. Try again."); } finally { setBusy(false); }
  }
  return <article className="activity share-card">
    <header>
      <Avatar name={name} size={38} {...avatar}/>
      <div>
        <small>{name} · {sharedDay(share.shared_on)}{share.area && ` · ${share.area}`}</small>
        <h3>{share.title}</h3>
      </div>
      <details className="share-more" onToggle={event => { if (!event.currentTarget.open) setConfirming(null); }}>
        <summary aria-label={`More for ${share.title}`}><span aria-hidden="true">•••</span></summary>
        <div className="share-menu">
          {confirming
            ? <ConfirmStep text={confirming.text} action={confirming.action} busy={busy} onCancel={() => setConfirming(null)}
                onConfirm={() => run(confirming.task).then(() => setConfirming(null))}/>
            : mine
            ? <button type="button" disabled={busy} onClick={() => setConfirming({ text: "Friends won’t see this walk any more.", action: "Stop sharing", task: onUnshare })}>Stop sharing</button>
            : <>
                <button type="button" onClick={() => setReporting(value => !value)} aria-expanded={reporting}>Report</button>
                <button type="button" disabled={busy} onClick={() => setConfirming({ text: "You’ll stop seeing each other’s shared walks.", action: `Remove ${name}`, task: onUnfriend })}>Remove friend</button>
                <button type="button" className="is-danger" disabled={busy}
                  onClick={() => setConfirming({ text: "You won’t see each other’s walks, and they can’t find or add you.", action: `Block ${name}`, task: onBlock })}>Block</button>
              </>}
        </div>
      </details>
    </header>
    <ol className="share-stops">{share.stops.map((stop, index) => <li key={`${stop.placeId}:${index}`}>{stop.name}</li>)}</ol>
    {share.minutes && <p className="share-meta"><Icon name="clock" size={15}/>About {share.minutes} min</p>}
    {reporting && <div className="share-report" role="group" aria-label="Reason for the report">
      {[["spam", "Spam"], ["offensive", "Offensive"], ["unsafe", "Unsafe place"], ["other", "Something else"]].map(([reason, label]) =>
        <button key={reason} type="button" className="chip" disabled={busy}
          onClick={() => run(() => onReport(reason), "Thanks. We’ll take a look.").then(() => setReporting(false))}>{label}</button>)}
    </div>}
    {note && <p className="feed-status" role="status">{note}</p>}
    {/* one frame, one size, so cards never jump: the photo with the route drawn in its corner (no extra Google map),
        else the route map */}
    <div className="activity-map share-media">
      {photo && !photoFailed
        ? <>
            <img src={photo} alt={`A photo from ${name === "You" ? "your" : `${name}’s`} walk, ${share.title}`} onError={() => setPhotoFailed(true)}
              ref={image => { if (image?.complete && !image.naturalWidth) setPhotoFailed(true); }}/> {/* failed before React was listening */}
            <span className="share-media-route" aria-hidden="true"><RouteSketch walk={{ path: [], stops: share.stops }}/></span>
          </>
        : <RouteThumb path={share.stops.map(stop => stop.point)}/>}
    </div>
    {onReplay && share.stops.length > 1 && <ReplayButton walk={{ path: [], stops: share.stops }} onReplay={onReplay} name={share.title}/>}
    <div className="share-actions">
      <button type="button" className="plan-primary" onClick={onWalkThis}><Icon name="walk" size={16}/>Walk this</button>
      {onSave && <button type="button" className="plan-secondary share-save" aria-pressed={saved} disabled={busy}
        onClick={() => run(onSave, saved ? "" : "Saved to your walks.")}>
        <Icon name={saved ? "check" : "bookmark"} size={16}/>{saved ? "Saved" : "Save for later"}</button>}
    </div>
  </article>;
}

// ---------- sharing a finished walk ----------

/** "Share with friends": Only me (the default) or Friends, a title you can change, and exactly what goes out. */
export function ShareSheet({ client, me, walk, completion, sharedId, sharedPhoto = null, sharedByLink = false, onShared, onClose }) {
  const [audience, setAudience] = useState(!sharedId ? "me" : sharedByLink ? "link" : "friends");
  const [copied, setCopied] = useState(sharedByLink && sharedId ? shareLinkUrl(window.location.origin, sharedId) : null);
  const shared = audience !== "me"; // friends, or friends and anyone with the link
  // the photo friends see: none (the default), the one already shared, or a new pick (a photo from this walk or the phone)
  const [photo, setPhoto] = useState(sharedPhoto ? { kind: "keep" } : { kind: "none" });
  const [shots] = useState(() => sharePhotosOn ? shotsFor(loadWalkPhotos(), walk.id).slice(-6).reverse() : []);
  const [title, setTitle] = useState(walk.title);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const projection = shareProjection({ walk, completion, title });
  const dropped = ((Array.isArray(completion?.walked) ? completion.walked : walk.stops)?.length ?? 0) - (projection?.stops.length ?? 0); // a skipped stop isn't "left out": it wasn't visited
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
      if (shared) {
        const share = await publishShare(client, projection, audience);
        if (!sharedId) analytics.track("share_created", { kind: audience }); // a new share, not a change to one
        let photoPath = share.photo_path ?? null;
        onShared(share.id, photoPath, audience);
        if (audience === "link") {
          const url = shareLinkUrl(window.location.origin, share.id);
          const how = await shareWalk({ title: share.title, url, text: `${share.title}, a walk from ontheway` });
          setCopied(url);
          if (how === "failed") { setError("Shared. Copy the link below to send it."); return; }
        }
        if (sharePhotosOn) {
          try {
            if (photo.kind === "new") photoPath = await setSharePhoto(client, me, share, await cleanSharePhoto(photo.source));
            else if (photo.kind === "none" && photoPath) { await clearSharePhoto(client, share); photoPath = null; }
          } catch (failure) {
            onShared(share.id, photoPath, audience);
            setError(`Shared without the new photo. ${offline() ? "You’re offline." : friendlyError(failure, "The upload didn’t go through.")} Try again.`);
            return;
          }
          onShared(share.id, photoPath, audience);
        }
      } else { if (sharedId) await unshare(client, sharedId, sharedPhoto); onShared(null, null); }
      onClose();
    } catch (failure) {
      setError(notSetUp(failure) ? "Friends isn’t set up yet." : offline() ? "You’re offline. Try again when you’re back." : friendlyError(failure, "Couldn’t save. Try again."));
    } finally { setSaving(false); }
  }

  return <div className="share-sheet-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <form ref={box} className="share-sheet" role="dialog" aria-modal="true" aria-labelledby="share-sheet-title" onSubmit={save}>
      <SheetHead id="share-sheet-title" onClose={onClose}>Share this walk</SheetHead>
      <fieldset className="share-audience">
        <legend>Who can see it</legend>
        {[["me", "Only me", "It stays in your Activity."], ["friends", "Friends", "Friends see it in their Feed and on their map."],
          ["link", "Friends and anyone with the link", "The link opens the stops without an account. Stop sharing and it stops working."]].map(([value, label, hint]) =>
          <label key={value} className="share-option" data-on={audience === value || undefined}>
            <input type="radio" name="audience" value={value} checked={audience === value} onChange={() => setAudience(value)}/>
            <span><strong>{label}</strong><small>{hint}</small></span>
          </label>)}
      </fieldset>
      {shared && (projection ? <>
        <label className="share-title" htmlFor="share-title-input">Title</label>
        <input id="share-title-input" className="share-title-input" value={title} maxLength={80} onChange={event => setTitle(event.target.value)}/>
        <p className="share-what">{audience === "link" ? "Anyone with the link sees the title, these stops in order and about how long it takes, never your name. " : ""}Friends will see the title, these stops in order, about how long it took, and the day{photo.kind === "none"
          ? ". Never your location, the time, who you were with or your photos."
          : ", plus the one photo below with its location and time removed. Never your location, the time or who you were with."}</p>
        {sharePhotosOn && <SharePhotoPicker shots={shots} photo={photo} setPhoto={setPhoto} hasShared={Boolean(sharedPhoto)}/>}
        <ol className="share-stops">{projection.stops.map((stop, index) => <li key={`${stop.placeId}:${index}`}>{stop.name}</li>)}</ol>
        {dropped > 0 && <p className="share-what">{dropped === 1 ? "1 stop isn’t a named place, so it’s left out." : `${dropped} stops aren’t named places, so they’re left out.`}</p>}
      </> : <p className="share-what">This walk has no named places to share, so it stays with you.</p>)}
      {copied && audience === "link" && <p className="share-link-row"><span>Link</span><input readOnly value={copied} aria-label="Link to this walk" onFocus={event => event.target.select()}/></p>}
      {error && <p className="editor-error" role="alert">{error}</p>}
      <div className="share-sheet-actions">
        <button type="button" className="plan-secondary" onClick={onClose}>Cancel</button>
        <button type="submit" className="plan-primary" disabled={saving || (shared && !projection)}>
          {saving ? "Saving…" : audience === "link" ? "Share the link" : audience === "friends" ? (sharedId ? "Update share" : "Share with friends") : sharedId ? "Stop sharing" : "Done"}</button>
      </div>
    </form>
  </div>;
}

/** Pick at most one photo for a share: one from this walk, one from the phone, the one already shared, or none. */
export function SharePhotoPicker({ shots, photo, setPhoto, hasShared }) {
  const fileId = useId();
  const [preview, setPreview] = useState(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  function pickFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    setPhoto({ kind: "new", source: file, preview: url });
  }
  const picked = shot => photo.kind === "new" && photo.source === shot.photo;
  return <fieldset className="share-photo">
    <legend>Photo</legend>
    <div className="share-photo-row">
      <button type="button" className="share-photo-none" aria-pressed={photo.kind === "none"} onClick={() => setPhoto({ kind: "none" })}>No photo</button>
      {hasShared && <button type="button" className="share-photo-none" aria-pressed={photo.kind === "keep"} onClick={() => setPhoto({ kind: "keep" })}>Keep current</button>}
      {shots.map((shot, index) => <button key={shot.at + index} type="button" className="share-photo-pick" aria-pressed={picked(shot)}
        aria-label={`Share the photo ${shot.prompt ?? (shot.to ? `on the way to ${shot.to}` : "from this walk")}`}
        onClick={() => setPhoto({ kind: "new", source: shot.photo, preview: shot.photo })}><img src={shot.photo} alt=""/></button>)}
      {photo.kind === "new" && photo.preview === preview && <span className="share-photo-pick" aria-pressed="true"><img src={preview} alt="The photo you chose"/></span>}
      <label className="share-photo-add" htmlFor={fileId}><Icon name="image" size={18}/>Choose photo</label>
      <input id={fileId} className="sr-only" type="file" accept="image/*" onChange={pickFile}/>
    </div>
  </fieldset>;
}
