"use client";

// "Places" while you put a walk together: the switch on the map, the list beside it, and what a place would mean for your walk
// (app/use-places-layer.js has the places). Looking isn't adding: a pin or a row opens the place's card, and only "Add stop" adds.

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { SpotDot } from "./spot-dot";
import { googlePlaceLink } from "../lib/place-profile.mjs";
import { isOurs } from "../lib/our-ids.mjs";

const NOTES = { loading: "Loading more places…", none: "No places we know of here" };

/** On the map, at the top, where nothing covers it: puts the pins away and brings them back. Only the pins: the walk, the map and its view stay. */
export function PlacesSwitch({ layer, onCloser }) {
  const { on, toggle, note, retry } = layer;
  return <div className="places-layer">
    <button type="button" className="places-switch" aria-pressed={on} onClick={toggle}><Icon name="layers" size={18}/>Places</button>
    <div className="places-note" role="status">
      {note === "far" ? <button type="button" onClick={onCloser}>Zoom in to see places</button>
        : note === "failed" ? <span>Some places didn’t load. <button type="button" className="inline-link" onClick={retry}>Try again</button></span>
        : note && <span key={note}>{NOTES[note]}</span>}
    </div>
  </div>;
}

const kindWord = ({ say, primaryType }) => say ?? (primaryType ? primaryType[0].toUpperCase() + primaryType.slice(1).replaceAll("_", " ") : null);

const FIRST = 6;
/** The places you can see on the map, as a list: the same ones, the nearest first. from: the name of the stop you'd come from. */
export function PlacesNearby({ layer, from, onOpen, title = "Places on the map" }) {
  const [all, setAll] = useState(false), { list, on } = layer;
  const label = useRef(null), brought = useRef(false); // the button that brings them back goes as they come: what it brought is read next
  useEffect(() => { if (on && brought.current) label.current?.focus({ preventScroll: true }); brought.current = false; }, [on]);
  if (!on) return <button type="button" className="inline-link places-back" onClick={() => { brought.current = true; layer.toggle(); }}>Show places on the map</button>; // by keyboard, the switch on the map is behind every pin
  const rows = all ? list : list.slice(0, FIRST);
  return <section className="places-nearby" aria-label={title}>
    <p ref={label} className="editor-add-label" tabIndex={-1}>{title}</p>
    {rows.length ? <ul className="editor-add-list">{rows.map(spot => <li key={spot.placeId}>
      <button type="button" onClick={() => onOpen(spot)}>
        <span className="spot-dot" data-group={spot.group}><SpotDot spot={spot}/></span>
        <span className="places-row"><strong>{spot.name}</strong><small>{[kindWord(spot), spot.walkMin != null && `${Math.max(1, spot.walkMin)} min${from ? ` from ${from}` : " away"}`].filter(Boolean).join(" · ")}</small></span>
        <Icon name="chevronRight" size={16}/>
      </button>
    </li>)}</ul> : <p className="places-none">{layer.note === "far" ? "Zoom in on the map to see places." : "No places we know of on this part of the map."}</p>}
    {list.length > FIRST && <button type="button" className="inline-link" aria-expanded={all} onClick={() => setAll(was => !was)}>{all ? "Show fewer" : `Show all ${list.length}`}</button>}
  </section>;
}

const STATUS = { open: "Open when you’d get there", "closes-soon": "Closes soon after you’d get there", closed: "Closed when you’d get there" };
// how you get in, where it isn't simply by the door
const ACCESS = { outside: "To look at from outside", admission: "You need a ticket", event: "Only when something’s on" };
const TRUST = {
  walks: null, // it's on a walk of ours, and the card says which
  checked: "We’ve looked at this one ourselves.",
  confirmed: "From public sources. We haven’t been there.",
};

/**
 * What a place would mean for the walk you're putting together. fit: { number, after, walkMin, clock, status, shut, minutes, cost,
 * guess, clash }: where it would go in, how far it is from the stop before, when you'd be there (shut: closed for days, in words), and what it would break.
 */
export function SpotFacts({ spot, fit, asked, onAsk }) {
  const guess = spot.guess?.length > 0, stay = fit.minutes && `About ${fit.minutes} min there`, cost = fit.cost === 0 ? "free" : fit.cost != null ? `about $${fit.cost}` : null;
  const place = [kindWord(spot), spot.area, ACCESS[spot.access]].filter(Boolean).join(" · "), trust = TRUST[spot.trust];
  return <div className="spot-facts">
    {place && <p className="place-line">{place}</p>}
    <ul>
      <li><Icon name="walk" size={16}/>{`Stop ${fit.number}`}{fit.after && `, ${Math.max(1, fit.walkMin)} min on foot from ${fit.after}`}</li>
      <li data-status={fit.status}><Icon name="clock" size={16}/>{fit.shut ? fit.shut.replace(/^./, c => c.toUpperCase()) : STATUS[fit.status] ? `${STATUS[fit.status]}, about ${fit.clock}` : "We don’t know its hours"}</li>
      {(stay || cost) && <li><Icon name="ticket" size={16}/>{[stay, cost].filter(Boolean).join(", ").replace(/^./, c => c.toUpperCase())}{guess ? ": usual for a place like this" : ""}</li>}
    </ul>
    {fit.clash && <p className="spot-clash">{fit.clash}</p>}
    {trust && <p className="place-action-hint">{trust}</p>}
    {spot.theirHours && !fit.shut && STATUS[fit.status] && <p className="google-credit">Hours from <span translate="no">Google Maps</span></p>}
    {!asked && (isOurs(spot.placeId) ? <a className="inline-link spot-more" href={googlePlaceLink(spot.googleId ?? spot.placeId, spot.name)} target="_blank" rel="noreferrer">Hours and photos in Google Maps <Icon name="external" size={13}/></a>
      : <button type="button" className="inline-link spot-more" onClick={onAsk}>Hours, photos and reviews from Google</button>)}
  </div>;
}
