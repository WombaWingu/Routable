"use client";

// Place profile card, like tapping a place in Google Maps: photos, rating, type and price,
// open now + hours, address, actions (Directions, Website, Call, Add to walk), summary and reviews.

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { leave } from "./motion";
import { useLayer } from "./layers";
import { PhotoCredit } from "./photo-credit";
import { fetchPlaceProfile, todaysHours } from "../lib/place-profile.mjs";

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
 * placeId: Google place id. fallback: what we already know (name, address, point) so the card
 * isn't empty while loading. addLabel / onAdd: the "Add to walk" action, or none.
 */
// onWalks: our walks this place is a stop on (shown up top, each opens its walk). editing: a walk is being edited,
// so Add to walk leads; otherwise Start here leads when there is one, else Directions.
export function PlaceProfile({ placeId, fallback, onClose, onLeave, addLabel, onAdd, onDirections, onStart, onWalk, onWalks = [], onOpenWalk, editing = false }) {
  const dialog = useRef(null);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [showHours, setShowHours] = useState(false);
  const [attempt, setAttempt] = useState(0); // Try again after a failed load

  useEffect(() => { dialog.current?.showModal(); }, []);
  const [leaving, setLeaving] = useState(false);
  const close = () => { if (leave(dialog.current, () => dialog.current?.close())) { setLeaving(true); onLeave?.(); } };
  const stay = event => { event.preventDefault(); close(); }; // the X is a form, Escape a "cancel": both would close it at once
  useLayer(close, !leaving); // so a second, quick Back leads to the list, as it does today
  useEffect(() => {
    let active = true;
    setProfile(null); setError(""); setShowHours(false);
    fetchPlaceProfile(placeId).then(result => { if (active) setProfile(result); })
      .catch(() => { if (active) setError("Couldn’t load this place’s details."); });
    return () => { active = false; };
  }, [placeId, attempt]);

  // Merge, never replace: what the app already knew (name, point) stays when Google's answer leaves it out.
  const p = profile
    ? { ...profile, name: profile.name || fallback?.name || "This place", address: profile.address || fallback?.address || "", point: profile.point ?? fallback?.point ?? null }
    : { name: fallback?.name ?? "Loading…", address: fallback?.address ?? "", point: fallback?.point ?? null, photos: [], hours: [], reviews: [] };
  const today = todaysHours(p.hours);
  const directions = p.point
    ? `https://www.google.com/maps/dir/?api=1&destination=${p.point.join(",")}&destination_place_id=${placeId}&travelmode=walking`
    : p.mapsUrl;
  const canAdd = addLabel === "Add to walk";
  const startable = Boolean(onStart && p.point);
  const lead = editing && onAdd ? "add" : startable ? "start" : "directions";
  const actions = [
    { id: "directions", node: onDirections && p.point
      ? <button key="directions" type="button" className={lead === "directions" ? "is-lead" : ""} onClick={() => onDirections({ ...p })}><span><Icon name="route" size={18}/></span>Directions</button>
      : <a key="directions" className={lead === "directions" ? "is-lead" : ""} href={directions} target="_blank" rel="noreferrer"><span><Icon name="route" size={18}/></span>Directions</a> },
    startable && { id: "start", node: <button key="start" type="button" className={lead === "start" ? "is-lead" : ""}
      onClick={() => { onStart({ name: p.name, point: p.point, placeId }); close(); }}><span><Icon name="walk" size={18}/></span>Start here</button> },
    onAdd && { id: "add", node: <button key="add" type="button" className={lead === "add" && canAdd ? "is-lead" : ""} disabled={!canAdd}
      onClick={() => { onAdd(profile ?? fallback); close(); }}><span><Icon name={canAdd ? "plus" : "check"} size={18}/></span>{canAdd ? "Add to walk" : addLabel}</button> },
    p.website && { id: "web", node: <a key="web" href={p.website} target="_blank" rel="noreferrer"><span><Icon name="external" size={18}/></span>Website</a> },
    p.phone && { id: "call", node: <a key="call" href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}><span><Icon name="phone" size={18}/></span>Call</a> },
  ].filter(Boolean).sort((x, y) => (y.id === lead) - (x.id === lead)); // the lead action goes first

  return <dialog ref={dialog} className="place-profile" aria-labelledby="place-profile-name" onClose={onClose} onSubmit={stay} onCancel={stay}
    onClick={event => { if (event.target === dialog.current) close(); }}>
    <div className="place-profile-inner">
      <form method="dialog" className="place-close-form"><button className="place-close" aria-label="Close place"><Icon name="close" size={18}/></button></form>
      {(p.photos.length > 0 || (!profile && !error)) && <div className={`place-photos ${profile ? "" : "loading"}`}>
        {p.photos.map((photo, i) => <figure key={photo.src}>
          {/* no referrerPolicy: Google checks the referrer against the key's website restrictions */}
          <img src={photo.src} alt={i === 0 ? p.name : ""} loading={i ? "lazy" : "eager"}/>
          <PhotoCredit author={photo.authors[0]}/>
        </figure>)}
      </div>}

      <div className="place-body">
        <h2 id="place-profile-name">{p.name}</h2>
        {onWalk && <div className="place-on-walk">
          <span>Stop {onWalk.position} of {onWalk.total} · {onWalk.title}</span>
          {onWalk.note && <p>{onWalk.note}</p>}
        </div>}
        {(p.rating || p.type || p.price) && <p className="place-line">
          {p.rating && <><strong>{p.rating.toFixed(1)}</strong> <Stars rating={p.rating}/> {p.ratingCount != null && <span>({p.ratingCount.toLocaleString()})</span>}</>}
          {[p.type, p.price].filter(Boolean).map(text => <span key={text}> · {text}</span>)}
        </p>}
        {(p.status || today) && <button type="button" className="place-hours-toggle" aria-expanded={showHours} onClick={() => setShowHours(value => !value)}
          disabled={!p.hours.length}>
          {p.status && <strong className={p.status}>{HOURS_WORD[p.status]}</strong>}
          {today && <span>{p.status ? " · " : ""}Today {today}</span>}
          {p.hours.length > 0 && <Icon name={showHours ? "chevronUp" : "chevronDown"} size={15}/>}
        </button>}
        {showHours && <ul className="place-hours">{p.hours.map(line => <li key={line}>{line}</li>)}</ul>}

        {/* name, rating, hours, then what you can do: the actions sit high, where a thumb looks first; all five fit a phone row */}
        <div className="place-actions">{actions.map(action => action.node)}</div>
        {lead === "start" && <p className="place-action-hint">Start here finds short walks that begin at this place.</p>}
        {!onWalk && onWalks.length > 0 && <div className="place-walks">
          <span>On {onWalks.length} {onWalks.length === 1 ? "walk" : "walks"}</span>
          <ul>{onWalks.slice(0, 3).map(item => <li key={item.id}>
            <button type="button" className="inline-link" onClick={() => { onOpenWalk?.(item.id); close(); }}>{item.title}</button>
          </li>)}</ul>
        </div>}

        {error && <p className="editor-error" role="alert">{error}{" "}
          <button type="button" className="inline-link" onClick={() => setAttempt(count => count + 1)}>Try again</button></p>}
        {!profile && !error && <div className="place-loading" aria-hidden="true"><span/><span/><span/></div>}
        {p.summary && <p className="place-summary">{p.summary}</p>}
        {p.address && <p className="place-address"><Icon name="locate" size={16}/>{p.address}</p>}

        {/* reviews are Google's, not ours: one line until asked for, so they don't fill the card */}
        {p.reviews.length > 0 && <details className="place-reviews">
          <summary>Reviews{p.rating ? ` · ${p.rating.toFixed(1)}` : ""}{p.ratingCount != null ? ` (${p.ratingCount.toLocaleString()})` : ""}
            <Icon name="chevronDown" size={15}/></summary>
          <ul>{p.reviews.map((review, i) => <Review key={`${review.author}-${i}`} review={review}/>)}</ul>
        </details>}

        <p className="place-credit">
          {profile && <a href={p.mapsUrl} target="_blank" rel="noreferrer">Open in Google Maps <Icon name="external" size={13}/></a>}
          <span>Place info from Google</span>
        </p>
      </div>
    </div>
  </dialog>;
}
