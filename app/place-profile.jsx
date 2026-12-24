"use client";

// A place's card, like tapping a place in Google Maps: its picture, its name, what you can do there, then what Google knows
// (rating, hours, summary, reviews). On a phone it stands beside the map, which stays in use: tap another place and the
// card stays, only its words change. On wider screens, and over a page, it's a dialog.
// How it moves: docs/architecture/motion.md › Places on the map.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { Scene } from "./boston-art";
import { DUR, ghost, leave, stay } from "./motion";
import { closers, pressed, useLayer } from "./layers";
import { PhotoCredit } from "./photo-credit";
import { fetchPlaceProfile, googlePlaceLink, knownPlace, placeAsked, todaysHours } from "../lib/place-profile.mjs";
import { isOurs } from "../lib/open-places.mjs";
import { SpotFacts } from "./places-nearby";
import { sceneFor } from "../lib/area-art.mjs";

const HOURS_WORD = { open: "Open now", "closes-soon": "Closes soon", closed: "Closed now" };

function Stars({ rating }) {
  return <span className="stars" aria-hidden="true">
    {[1, 2, 3, 4, 5].map(i => <span key={i} className={rating >= i - 0.25 ? "on" : rating >= i - 0.75 ? "half" : ""}>★</span>)}
  </span>;
}

function Review({ review }) {
  const [more, setMore] = useState(false);
  const long = review.text.length > 220;
  return <li className="review">
    <div className="review-head">
      {review.authorPhoto ? <img src={review.authorPhoto} alt="" referrerPolicy="no-referrer"/> : <span className="review-avatar">{review.author[0]}</span>}
      <div>
        {review.authorUri ? <a href={review.authorUri} target="_blank" rel="noreferrer">{review.author}</a> : <strong>{review.author}</strong>}
        <small>{review.rating && <><Stars rating={review.rating}/><span className="sr-only">{review.rating} out of 5 stars, </span></>} {review.when}</small>
      </div>
    </div>
    {review.text && <p>{long && !more ? `${review.text.slice(0, 220).trimEnd()}…` : review.text}
      {long && <button type="button" aria-expanded={more} aria-label={more ? `Show less of ${review.author}’s review` : `Read all of ${review.author}’s review`} onClick={() => setMore(value => !value)}>{more ? "Less" : "More"}</button>}</p>}
  </li>;
}

/**
 * place: { placeId, fallback, spot, onWalk, beside, leaving }. `fallback` is what we already know (name, address, point, kind of
 * place), so the card is never empty. `beside`: next to a phone's map, not over the page. `leaving`: on its way out, so
 * nothing waits for it any more. `spot`: one of the places on the map while you put a walk together (app/use-places-layer.js). Then
 * the card says what we know and what it would mean for the walk (`fit`), and Google is only asked when you tap for it. `closer` is given the card's own way out, for whoever has to close it.
 */
export function PlaceProfile({ place, onLeave, onClose, closer, ...rest }) {
  const { beside = false, leaving = false } = place;
  const dialog = useRef(null), opener = useRef(null), shown = useRef(null);
  shown.current = place.placeId;
  const handBack = () => { opener.current?.focus?.({ preventScroll: true }); opener.current = null; };
  /** `away`: to something chosen in the card, so the page isn't put back where it was. */
  const close = away => { if (leave(dialog.current, () => { dialog.current?.close(); if (!beside) handBack(); })) onLeave(away); };
  closer.current = close;
  useLayer(() => close(), !leaving); // so a second, quick Back is for the page under it

  useLayoutEffect(() => {
    const card = dialog.current;
    if (leaving) { if (beside) handBack(); return; } // the page under it can have the focus again since this very change
    const from = pressed();
    if (!card.contains(from)) opener.current = from;
    stay(card); // a place chosen while it was leaving: it comes back up from where it is
    if (!card.open) { if (beside) card.show(); else card.showModal(); }
    card.querySelector("#place-profile-name").focus({ preventScroll: true });
  }, [place]); // eslint-disable-line react-hooks/exhaustive-deps -- `place` is new when one was chosen, or let go
  useEffect(() => {
    if (!beside || leaving) return;
    const root = document.documentElement, before = root.style.overflow;
    root.style.overflow = "hidden"; // a finger on the card never moves the sheet under it
    const onKey = event => { if (event.key === "Escape" && !event.defaultPrevented) closer.current(); }; // on the map, too
    document.addEventListener("keydown", onKey);
    return () => { root.style.overflow = before; document.removeEventListener("keydown", onKey); };
  }, [beside, leaving, closer]);

  return <dialog ref={dialog} className={place.spot ? "place-profile is-spot" : "place-profile"} aria-labelledby="place-profile-name" {...closers(() => close(), leaving)}
    onClose={() => { if (!dialog.current?.open) onClose(); }} // told a moment late: by then it may be up again
    onClick={event => { if (!beside && event.target === dialog.current) close(); }}>
    <button type="button" className="place-close" aria-label="Close place" onClick={() => close()}><Icon name="close" size={18}/></button>
    <div className="place-profile-inner">
      <PlaceFacts key={place.placeId} place={place} shown={shown} close={close} {...rest}/>
    </div>
  </dialog>;
}

const loaded = new Set(); // photos that have been on the screen: the next time they're simply there

// addLabel / onAdd: the "Add to walk" action, or none. onWalks: our walks this place is a stop on (each opens its walk).
// editing: a walk is being edited, so Add to walk leads; otherwise Start here leads when there is one, else Directions.
function PlaceFacts({ place, shown, close, addLabel, onAdd, onDirections, onStart, onWalks = [], onOpenWalk, editing = false, fit = null }) {
  const { placeId, fallback, onWalk, beside, spot } = place;
  const facts = useRef(null);
  const [known] = useState(() => knownPlace(placeId)); // looked at before: nothing to wait for, and nothing fades in
  const [profile, setProfile] = useState(known);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0); // Try again after a failed load
  const quiet = Boolean(spot) && !attempt && !known; // nobody has asked for more than we know
  const [showHours, setShowHours] = useState(false);
  const [failed, setFailed] = useState([]); // photos that wouldn't load
  const [, redraw] = useState(0);

  // Another place takes this one's room: what was here fades over what's there now.
  useLayoutEffect(() => () => {
    const old = facts.current, scroller = old.parentNode, down = scroller.scrollTop, across = old.querySelector(".place-photos")?.scrollLeft;
    if (shown.current === placeId) return; // the whole card goes
    const copy = ghost(old, DUR.quick);
    Object.assign(copy.style, { top: `${-down}px`, zIndex: 1 });
    if (across) copy.querySelector(".place-photos").scrollLeft = across;
    scroller.scrollTop = 0;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (profile || quiet) return;
    let active = true;
    setError("");
    const timer = setTimeout(() => {
      fetchPlaceProfile(placeId).then(result => { if (active) setProfile(result); })
        // one of ours with the list out of reach: the walk has its name and where it is, and that's all there is to say
        .catch(() => { if (!active) return; if (isOurs(placeId) && fallback?.name) setProfile({ name: fallback.name, address: "", point: fallback.point ?? null, photos: [], hours: [], reviews: [], mapsUrl: googlePlaceLink(placeId, fallback.name) }); else setError("Couldn’t load this place’s details."); });
    }, beside && !attempt && !placeAsked(placeId) ? 300 : 0); // each new place is billed: going from one to the next, Google is asked where you stop
    return () => { active = false; clearTimeout(timer); };
  }, [attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Merge, never replace: what the app already knew (name, point) stays when Google's answer leaves it out.
  const waiting = !profile && !error && !quiet, late = profile && !known ? "is-late" : ""; // what came later fades in
  const p = profile
    ? { ...profile, name: profile.name || fallback?.name || "This place", address: profile.address || fallback?.address || "", point: profile.point ?? fallback?.point ?? null }
    : { name: fallback?.name ?? (waiting ? "Loading…" : "This place"), address: fallback?.address ?? "", point: fallback?.point ?? null, photos: [], hours: [], reviews: [] };
  const [scene] = useState(() => sceneFor(fallback)); // stands in for its photo, and stays what it was
  const photos = p.photos.filter(photo => !failed.includes(photo.src));
  const today = todaysHours(p.hours);
  const canAdd = ["Add to walk", "Add stop"].includes(addLabel);
  const startable = onStart && (waiting || p.point);
  const lead = editing && onAdd ? "add" : startable ? "start" : "directions";
  // Each keeps its place in the row: what Google adds (Website, Call) comes after what was there.
  const actions = [
    { id: "directions", node: onDirections && (waiting || p.point)
      ? <button key="directions" type="button" className={lead === "directions" ? "is-lead" : ""} disabled={!p.point}
          onClick={() => { onDirections({ ...p }); close(true); }}><span><Icon name="route" size={18}/></span>Directions</button>
      : <a key="directions" className={lead === "directions" ? "is-lead" : ""} target="_blank" rel="noreferrer"
          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.point?.join(",") ?? p.name)}${isOurs(placeId) ? "" : `&destination_place_id=${placeId}`}&travelmode=walking`}><span><Icon name="route" size={18}/></span>Directions</a> },
    startable && { id: "start", node: <button key="start" type="button" className={lead === "start" ? "is-lead" : ""} disabled={!p.point}
      onClick={() => { onStart({ name: p.name, point: p.point, placeId }); close(true); }}><span><Icon name="walk" size={18}/></span>Start here</button> },
    onAdd && { id: "add", node: <button key="add" type="button" className={lead === "add" && canAdd ? "is-lead" : ""} disabled={!canAdd || !p.point}
      onClick={() => { onAdd({ ...p }); close(true); }}><span><Icon name={canAdd ? "plus" : "check"} size={18}/></span>{addLabel}</button> },
    p.website && { id: "web", node: <a key="web" className={late} href={p.website} target="_blank" rel="noreferrer"><span><Icon name="external" size={18}/></span>Website</a> },
    p.phone && { id: "call", node: <a key="call" className={late} href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}><span><Icon name="phone" size={18}/></span>Call</a> },
  ].filter(Boolean).sort((x, y) => (y.id === lead) - (x.id === lead)); // the lead action goes first

  return <div ref={facts} className="place-facts">
    <div className="place-picture">
      <Scene name={scene}/>
      {photos.length > 0 && <div className="place-photos" data-ready={loaded.has(photos[0].src) || undefined}>
        {photos.map((photo, i) => <figure key={photo.src}>
          {/* no referrerPolicy: Google checks the referrer against the key's website restrictions */}
          <img src={photo.src} alt={i === 0 ? p.name : ""} loading={i ? "lazy" : "eager"}
            onLoad={() => { loaded.add(photo.src); redraw(n => n + 1); }} onError={() => setFailed(list => [...list, photo.src])}/>
          <PhotoCredit author={photo.authors[0]}/>
        </figure>)}
      </div>}
    </div>
    <h2 id="place-profile-name" tabIndex={-1} aria-live="polite">{p.name}</h2>
    <div className="place-body">
      {onWalk && <div className="place-on-walk">
        <span>Stop {onWalk.position} of {onWalk.total} · {onWalk.title}</span>
        {onWalk.note && <p>{onWalk.note}</p>}
      </div>}
      {/* high, where a thumb looks first, and above everything that comes later: nothing moves under the thumb */}
      <div className="place-actions">{actions.map(action => action.node)}</div>
      {lead === "start" && <p className="place-action-hint">Start here finds short walks that begin at this place.</p>}

      {spot && fit && <SpotFacts spot={spot} fit={fit} asked={!quiet} onAsk={() => setAttempt(1)}/>}

      {waiting && <div className="place-loading" aria-hidden="true"><span/><span/></div>}
      {error && <p className="editor-error" role="alert">{error}{" "}
        <button type="button" className="inline-link" onClick={() => setAttempt(count => count + 1)}>Try again</button></p>}
      {profile && <div className={late}>
        {(p.rating || p.type || p.price) && <p className="place-line">
          {p.rating && <><strong>{p.rating.toFixed(1)}</strong> <Stars rating={p.rating}/> {p.ratingCount != null && <span>({p.ratingCount.toLocaleString()})</span>}</>}
          {[p.type, p.price].filter(Boolean).map((text, i) => <span key={text}>{i || p.rating ? " · " : ""}{text}</span>)}
        </p>}
        {(p.status || today) && <button type="button" className="place-hours-toggle" aria-expanded={showHours} onClick={() => setShowHours(value => !value)}
          disabled={!p.hours.length}>
          {p.status && <strong className={p.status}>{HOURS_WORD[p.status]}</strong>}
          {today && <span>{p.status ? " · " : ""}Today {today}</span>}
          {p.hours.length > 0 && <Icon name={showHours ? "chevronUp" : "chevronDown"} size={15}/>}
        </button>}
        {showHours && <ul className="place-hours">{p.hours.map(line => <li key={line}>{line}</li>)}</ul>}
      </div>}
      {!onWalk && onWalks.length > 0 && <div className="place-walks">
        <span>On {onWalks.length} {onWalks.length === 1 ? "walk" : "walks"}</span>
        <ul>{onWalks.slice(0, 3).map(item => <li key={item.id}>
          <button type="button" className="inline-link" onClick={() => { onOpenWalk?.(item.id); close(true); }}>{item.title}</button>
        </li>)}</ul>
      </div>}
      {p.summary && <p className={`place-summary ${late}`}>{p.summary}</p>}
      {p.address && <p className={`place-address ${fallback?.address ? "" : late}`}><Icon name="locate" size={16}/>{p.address}</p>}

      {/* reviews are Google's, not ours: one line until asked for, so they don't fill the card */}
      {p.reviews.length > 0 && <details className="place-reviews">
        <summary>Reviews{p.rating ? ` · ${p.rating.toFixed(1)}` : ""}{p.ratingCount != null ? ` (${p.ratingCount.toLocaleString()})` : ""}
          <Icon name="chevronDown" size={15}/></summary>
        <ul>{p.reviews.map((review, i) => <Review key={`${review.author}-${i}`} review={review}/>)}</ul>
      </details>}

      <p className="place-credit">
        {profile && <a href={p.mapsUrl} target="_blank" rel="noreferrer">Open in Google Maps <Icon name="external" size={13}/></a>}
        {!quiet && !isOurs(placeId) && <span>Place info from Google</span>}
      </p>
    </div>
  </div>;
}
