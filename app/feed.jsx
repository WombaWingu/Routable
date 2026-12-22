"use client";

// The Feed's two sides. Friends: what the people you know chose to share, person first. Community: what anyone in Boston
// chose to share with everyone, place first (closed until the database's switch is on). A card grows into its walk, a
// name into that person's page, and Back returns to the card you left. Row level security decides who sees what.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AreaArt } from "./boston-art";
import { FindFriends, useAvatarUrls } from "./friends";
import { Icon } from "./icons";
import { PageSheet } from "./page-sheet";
import { PersonPage } from "./person-page";
import { usePageDialog } from "./profile";
import { RouteSketch, duration } from "./route-list";
import { ShareCard, SharedWalkPage } from "./shared-walk";
import { socialOn } from "../lib/features.mjs";
import {
  acceptFriend, addFriend, blockPerson, communityOpen, endFriendship, friendIds, loadFeed, loadFriendships, loadMyShares,
  notSetUp, report, sameAgain, savedId, setReaction, SHARE_PHOTO_URL_SECONDS, sharedWalks, sharePhotoUrls, unshare,
} from "../lib/social.mjs";
import { isRefused } from "../lib/lobby.mjs";

const PAGE = 20;
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const problem = error => notSetUp(error) ? "missing" : "error";

/** Your friendships, which walks you've shared and your username; refetched when the app comes back into view. */
export function useSocial(client, me) {
  const [state, setState] = useState({ status: me ? "loading" : "off", friendships: [], myShares: new Map(), myPhotos: new Map(), myAudiences: new Map(), myCaptions: new Map(), username: null, community: false });
  const reload = useCallback(async () => {
    if (!me || !client) return;
    try {
      const [friendships, shares, profile, community] = await Promise.all([loadFriendships(client), loadMyShares(client, me),
        client.from("profiles").select("username").eq("id", me).single(), communityOpen(client)]);
      if (profile.error) throw profile.error;
      setState({ status: "ready", friendships, myShares: new Map(shares.map(share => [share.source_key, share.id])),
        myPhotos: new Map(shares.map(share => [share.id, share.photo_path ?? null])),
        myAudiences: new Map(shares.map(share => [share.id, share.audience])), myCaptions: new Map(shares.map(share => [share.id, share.caption ?? null])),
        username: profile.data?.username ?? null, community });
    } catch (error) {
      setState(old => ({ ...old, status: problem(error) }));
    }
  }, [client, me]);
  // who asked you, who said yes: also asked for as the Feed opens, where you'd look for them
  const askFriendships = useCallback(async () => {
    if (!me || !client) return;
    try { const friendships = await loadFriendships(client); setState(old => ({ ...old, friendships })); } catch { /* the next look says so */ }
  }, [client, me]);
  useEffect(() => {
    void reload();
    const onFocus = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", onFocus);
    // a friend request sent while the app is open still reaches the Feed tab's count within a minute; the rest can wait
    const timer = setInterval(() => { if (document.visibilityState === "visible") void askFriendships(); }, 60_000);
    return () => { document.removeEventListener("visibilitychange", onFocus); clearInterval(timer); };
  }, [reload, askFriendships]);
  return { ...state, reload, askFriendships, setState, friends: friendIds(state.friendships, me) };
}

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

const arrived = new Set(); // the shared walks seen since the app was opened
/** A shared walk rises into the Feed once, and only among the first five: what comes in further down is simply there. */
function Arriving({ id, i, children }) {
  const [rises] = useState(() => i < 5 && !arrived.has(id));
  useEffect(() => { arrived.add(id); }, [id]);
  return <li className={rises ? "rises" : undefined} style={{ "--i": i }}>{children}</li>;
}

const emptyList = { status: "loading", ids: [], next: null }; // next: where the following page starts
let kept = null; // where you were in the Feed, for coming back to it from the map: { me, side, lists, walks, scroll }

export function FeedPage({ client, me, social, guest, onClose, onSignIn, onWalkThis, savedIds, onSave, picks = [], onOpenWalk = null, onReplay = null, onPlace }) {
  const heading = useRef(null), page = useRef(null);
  const was = useRef(kept?.me === me ? kept : null);
  const [side, setSide] = useState(was.current?.side ?? "friends");
  const [lists, setLists] = useState(was.current?.lists ?? { friends: emptyList, community: emptyList });
  const [walks, setWalks] = useState(was.current?.walks ?? new Map()); // every shared walk on screen, by id: one copy, however many places show it
  const [stack, setStack] = useState([]); // pages opened over the Feed: { kind: "walk" | "person" | "people", id, from, focus }
  const [area, setArea] = useState(null);
  const [note, setNote] = useState("");
  const [refused, setRefused] = useState({}); // a walk's id: why your last "I'd walk this" on it didn't save
  const community = social.community, look = community ? side : "friends";
  const walksNow = useRef(walks); walksNow.current = walks;
  const stackNow = useRef(stack); stackNow.current = stack;
  const scroll = useRef(was.current?.scroll ?? {});

  usePageDialog({ first: () => heading.current, onClose: useCallback(() => {
    const menu = document.querySelector(".feed-page .share-more[open]"); // Escape closes an open ••• menu first, not the whole Feed
    if (menu) { menu.open = false; menu.querySelector("summary")?.focus(); } else onClose();
  }, [onClose]) });
  // back where you were, and remembered for the next time
  useEffect(() => { if (page.current) page.current.scrollTop = scroll.current[look] ?? 0; }, [look]);
  const latest = useRef(null);
  latest.current = { me, side, lists, walks, scroll: scroll.current };
  useEffect(() => () => { kept = latest.current; }, []);

  const put = useCallback(items => setWalks(old => { const next = new Map(old); for (const item of items) next.set(item.id, item); return next; }), []);
  const drop = useCallback(test => setWalks(old => new Map([...old].filter(([, share]) => !test(share)))), []);
  // One question at a time per side, and the last one asked is the one answered: a refresh never undoes "Show more".
  const asked = useRef({ friends: 0, community: 0 }), adding = useRef({ friends: false, community: false });
  const load = useCallback(async (scope, more = false) => {
    if (guest || (!more && adding.current[scope])) return;
    const turn = ++asked.current[scope], set = change => { if (turn === asked.current[scope]) setLists(old => ({ ...old, [scope]: change(old[scope]) })); };
    const page = after => scope === "community" ? sharedWalks(client, scope, { after, limit: PAGE }) : loadFeed(client, { after, limit: PAGE });
    const { ids, next } = latest.current.lists[scope];
    if (more) adding.current[scope] = true;
    try {
      const found = more ? await page(next) : await sameAgain(page, ids.length);
      put(found.items);
      set(old => ({ status: "ready", ids: [...new Set([...(more ? old.ids : []), ...found.items.map(share => share.id)])], next: found.next }));
    } catch (error) { set(old => ({ ...old, status: problem(error) })); }
    finally { if (more) adding.current[scope] = false; } // a refresh that ends meanwhile leaves "Show more" its turn
  }, [client, guest, put]);
  // A walk that's open: is it still yours to see? If not, its page says so.
  const lookAgain = useCallback(async id => {
    const { items } = await sharedWalks(client, "one", { which: id });
    if (items.length) put(items); else drop(share => share.id === id);
  }, [client, put, drop]);
  const { askFriendships } = social;
  useEffect(() => { void askFriendships(); }, [askFriendships]);
  useEffect(() => {
    void load(look);
    const onFocus = () => {
      if (document.visibilityState !== "visible") return;
      void load(look);
      if (socialOn) for (const item of stackNow.current) if (item.kind === "walk") lookAgain(item.id).catch(() => {});
    };
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("online", onFocus);
    return () => { document.removeEventListener("visibilitychange", onFocus); window.removeEventListener("online", onFocus); };
  }, [load, look, lookAgain]);

  // Photos come as short-lived signed URLs: asked for once, and again when the walks are after a link has run out or
  // didn't come. One that can't be read keeps the drawn route.
  const [photos, setPhotos] = useState({});
  const goodUntil = useRef(new Map());
  useEffect(() => {
    const now = Date.now(), missing = [...walks.values()].map(share => share.photo_path).filter(path => path && !(goodUntil.current.get(path) > now));
    if (!missing.length) return;
    for (const path of missing) goodUntil.current.set(path, now + (SHARE_PHOTO_URL_SECONDS - 60) * 1000);
    sharePhotoUrls(client, missing).then(urls => {
      for (const path of missing) if (!urls[path]) goodUntil.current.delete(path);
      setPhotos(old => ({ ...old, ...Object.fromEntries(missing.map(path => [path, urls[path] ?? null])) }));
    });
  }, [client, walks]);
  const [wanted, setWanted] = useState([]);
  const avatars = useAvatarUrls(guest ? null : client, [
    ...[...walks.values()].map(share => share.owner_profile?.avatar_path), ...wanted,
    ...social.friendships.flatMap(row => [row.requester_profile?.avatar_path, row.addressee_profile?.avatar_path]),
  ]);

  async function act(run) { // a friend or share change: do it, then reload what it touches
    const again = () => Promise.all([social.reload(), load("friends"), community && load("community")]);
    try { await run(); } catch (error) { void again(); throw error; } // what's on screen was out of date, perhaps
    await again();
  }
  // Rapid taps settle on the last one: the button answers at once, one request is out at a time, and a failure puts it back.
  const reacting = useRef(new Map());
  async function react({ id }) {
    const flip = on => setWalks(old => { const share = old.get(id); return !share || share.reacted === on ? old : new Map(old).set(id, { ...share, reacted: on, reactions: share.reactions + (on ? 1 : -1) }); });
    const on = !(reacting.current.get(id) ?? walksNow.current.get(id)?.reacted), first = !reacting.current.has(id);
    flip(on); reacting.current.set(id, on); setNote(""); setRefused(({ [id]: _, ...others }) => others);
    if (!first) return;
    let sent = !on;
    try { while (sent !== reacting.current.get(id)) { const next = reacting.current.get(id); await setReaction(client, id, next); sent = next; } }
    catch (error) { flip(sent); if (isRefused(error)) lookAgain(id).catch(() => {}); setRefused(old => ({ ...old, [id]: offline() ? "You’re offline, so that didn’t save." : "That didn’t save. Try again." })); }
    finally { reacting.current.delete(id); }
  }
  const openPage = item => setStack(old => old.at(-1)?.id === item.id && old.at(-1).kind === item.kind ? old : [...old, item]);
  const closePage = item => setStack(old => old.filter(other => other !== item));
  // yours to take away (stop sharing, unfriend, block): the walks go, and so do their open pages
  const shut = test => {
    const gone = new Set([...walksNow.current.values()].filter(test).map(share => share.id));
    setStack(old => old.filter(item => item.kind !== "walk" || !gone.has(item.id)));
    drop(share => gone.has(share.id));
  };
  const photoOf = share => share.photo_path ? photos[share.photo_path] ?? null : null;
  const actions = {
    open: (share, from, focus) => openPage({ kind: "walk", id: share.id, from, focus }),
    person: id => openPage({ kind: "person", id }),
    place: onPlace, walkThis: onWalkThis, replay: onReplay, react,
    save: share => { onSave(share); setNote(savedIds.has(savedId(share)) ? `${share.title} is no longer saved.` : `${share.title} is saved to your walks.`); },
    changed: share => put([share]),
    report: (share, reason) => report(client, { userId: share.owner, shareId: share.id, reason }),
    unshare: share => act(async () => { await unshare(client, share.id, share.photo_path); shut(item => item.id === share.id); }),
    unfriend: id => act(async () => { await endFriendship(client, me, id); shut(item => item.owner === id); }),
    block: id => act(async () => { await blockPerson(client, id); shut(item => item.owner === id); }),
    lookAgain: id => { lookAgain(id).catch(() => {}); },
  };
  const people = { add: id => act(() => addFriend(client, me, id, social.friendships)), accept: id => act(() => acceptFriend(client, me, id)),
    end: actions.unfriend, block: actions.block };
  const about = share => ({ share, me, avatars, photo: photoOf(share), saved: Boolean(savedIds?.has(savedId(share))), isFriend: social.friends.includes(share.owner), why: refused[share.id], actions });

  // the walk or person you were on is gone (blocked, unfriended, stopped sharing): the focus goes to the page, not nowhere
  useEffect(() => { if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true }); }, [walks.size, stack.length]);

  const list = lists[look], shown = list.ids.map(id => walks.get(id)).filter(Boolean);
  const areas = useMemo(() => [...new Set(lists.community.ids.map(id => walks.get(id)?.area).filter(Boolean))].sort(), [lists.community.ids, walks]);
  const inArea = look === "community" && area && areas.includes(area) ? shown.filter(share => share.area === area) : shown;
  const requests = social.friendships.filter(row => row.status === "pending" && row.addressee === me).length;
  const setUp = social.status !== "missing" && list.status !== "missing";

  return <div ref={page} className="profile-page feed-page" role="dialog" aria-modal="true" aria-labelledby="feed-page-title" onScroll={event => { if (event.target === page.current) scroll.current[look] = event.target.scrollTop; }}>
    <header className="feed-top">
      <h1 id="feed-page-title" ref={heading} tabIndex={-1}>Feed</h1>
      {!guest && setUp && <button type="button" className="chip feed-people" onClick={() => openPage({ kind: "people", id: "people" })}>
        <Icon name="people" size={18}/>Friends{social.friends.length > 0 && ` · ${social.friends.length}`}{requests > 0 && <span className="nav-count" aria-hidden="true">{requests}</span>}</button>}
    </header>
    <div className={`profile-grid feed-grid is-${look}`}>
      {community && !guest && <div className="theme-segments feed-sides" role="group" aria-label="Whose walks">
        {[["friends", "Friends"], ["community", "Community"]].map(([id, label]) => <button key={id} type="button" aria-pressed={side === id} onClick={() => { setSide(id); setNote(""); }}>{label}</button>)}</div>}
      <p className="feed-note" role="status">{note}</p>
      {guest
        ? <><Blank area="Beacon Hill" title="Walks worth passing on">
            <p>Sign in to add friends and see the walks they choose to share. Nothing of yours is shared unless you share it.</p>
            <div>{onSignIn && <button type="button" className="plan-primary" onClick={onSignIn}>Sign in</button>}
              <button type="button" className="plan-secondary" onClick={onClose}>Explore walks</button></div></Blank>
          <RoutablePicks picks={picks} onOpen={onOpenWalk}/></>
        : !setUp
        ? <Blank area="Beacon Hill" title="Friends isn’t set up yet"><p>This copy of ontheway doesn’t have friends and sharing switched on. Walks still work as usual.</p>
            <div><button type="button" className="plan-secondary" onClick={onClose}>Explore walks</button></div></Blank>
        : <>
            {look === "friends" && <FindFriends client={client} me={me} social={social} act={act} avatars={avatars} onlyRequests/>}
            <section className="feed-shares" aria-label={look === "community" ? "Walks shared with everyone" : "Walks from friends"}>
              {look === "community" && areas.length > 1 && <div className="chip-row feed-areas" role="group" aria-label="Neighborhood">
                {[null, ...areas].map(name => <button key={name ?? "all"} type="button" className="chip chip-tag" aria-pressed={(area && areas.includes(area) ? area : null) === name} onClick={() => setArea(name)}>{name ?? "All of Boston"}</button>)}</div>}
              {list.status === "loading" && !shown.length && <div className="feed-waiting" role="status"><span className="sr-only">Loading shared walks…</span><i/><i/></div>}
              {list.status === "error" && <div className="feed-status is-error" role="alert">
                <span>{offline() ? "You’re offline. Shared walks will load when you’re back." : "Couldn’t load shared walks."}</span>
                <button type="button" className="inline-link" onClick={() => load(look)}>Retry</button></div>}
              {list.status === "ready" && !shown.length && (look === "community"
                ? <Blank area="Charlestown" title="A quiet start"><p>Nobody has shared a walk with everyone yet. When one of yours is worth passing on, share it from Me and choose Everyone. It shows the places you stopped at, not your location or the time.</p>
                    <div><button type="button" className="plan-secondary" onClick={onClose}>Explore walks</button></div></Blank>
                : social.friends.length
                ? <Blank area="Beacon Hill" title="No shared walks yet"><p>When a friend shares a walk, you’ll see where it went and can walk it too. To make one together, open any walk and choose Edit with friends.</p>
                    <div><button type="button" className="plan-secondary" onClick={onClose}>Explore walks</button></div></Blank>
                : <Blank area="Beacon Hill" title="Walks from people you know"><p>Add a friend by their username. The walks they share with friends show up here.</p>
                    <div><button type="button" className="plan-primary" onClick={() => openPage({ kind: "people", id: "people" })}>Find friends</button></div></Blank>)}
              {inArea.length > 0 && <ol className="feed-list" key={look}>{inArea.map((share, i) => <Arriving key={share.id} id={share.id} i={i}><ShareCard {...about(share)} look={look}/></Arriving>)}</ol>}
              {list.next && <button type="button" className="plan-secondary feed-more" onClick={() => load(look, true)}>Show more</button>}
              {list.status === "ready" && shown.length > 0 && !list.next && <p className="feed-end">You’re all caught up</p>}
            </section>
            {look === "friends" && <RoutablePicks picks={picks} onOpen={onOpenWalk}/>}
          </>}
    </div>
    {stack.map((item, i) => item.kind === "people"
      ? <PageSheet key="people" title="Friends" onClose={() => closePage(item)}><FindFriends client={client} me={me} social={social} act={act} avatars={avatars} onPerson={socialOn ? actions.person : null}/></PageSheet>
      : item.kind === "person"
      ? <PersonPage key={`${item.id}:${i}`} id={item.id} {...{ me, client, social, avatars, walks, people }} wantAvatar={path => path && setWanted(old => [...old, path])} onWalks={put} onClose={() => closePage(item)}
          renderWalk={share => <li key={share.id}><ShareCard {...about(share)} look="community"/></li>}/>
      : !walks.has(item.id) // the same words whatever the reason, so a block can't be read from it
      ? <PageSheet key={`${item.id}:${i}`} title="This walk isn’t available" onClose={() => closePage(item)}><p>Whoever shared it may have stopped, or changed who can see it.</p></PageSheet>
      : <SharedWalkPage key={`${item.id}:${i}`} {...about(walks.get(item.id))} from={item.from} focus={item.focus} client={client} community={community && Boolean(social.username)} onClose={() => closePage(item)}/>)}
  </div>;
}

/** Nothing here yet, drawn: what this place is for and the one thing to do about it. */
const Blank = ({ area, title, children }) => <div className="feed-blank"><span aria-hidden="true"><AreaArt area={area}/></span><h2>{title}</h2>{children}</div>;
