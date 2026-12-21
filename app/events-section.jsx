"use client";

// "On this day": events on the day you're looking at (yours, and later the city's), each with a button that starts
// suggestions where it ends. Your own events are added here and kept with your profile: in this browser, and in your
// account when you have one (lib/my-events.mjs).

import { useEffect, useId, useMemo, useState } from "react";
import { Icon } from "./icons";
import { TIMES, timeLabel } from "./day-row";
import { eventKeptLine, eventsOnDay, eventTimeLabel, makeMyEvent } from "../lib/my-events.mjs";
import { planDays, DEFAULT_START_MIN } from "../lib/plan-day.mjs";
import { googlePlaceSuggestions, localPlaceMatches, mergePlaceResults, MIN_GOOGLE_CHARS } from "../lib/place-search.mjs";
import { fetchPlaceProfile } from "../lib/place-profile.mjs";
import { SheetHead } from "./sheet-head";
import { friendlyError } from "../lib/friendly-error.mjs";

const SHOWN = 3;
const KIND_ICON = { music: "music" };

export function EventsSection({ events, dayKey, onPlanAround, onAdd, onRemove, places, canSearchGoogle, now, account = false }) {
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const day = useMemo(() => eventsOnDay(events, dayKey), [events, dayKey]);
  useEffect(() => setAll(false), [dayKey]);
  const shown = all ? day : day.slice(0, SHOWN);
  return <section className="day-events" aria-label="Events on this day">
    {day.length > 0 && <>
      <h3>On this day</h3>
      <ul>{shown.map(event => <li key={event.id} className="event-card">
        <span className="event-kind"><Icon name={KIND_ICON[event.kind] ?? "ticket"} size={18}/></span>
        <div className="event-text">
          <strong>{event.name}</strong>
          <small>{event.venueName} · {eventTimeLabel(event)}{event.priceNote ? ` · ${event.priceNote}` : ""}</small>
          {event.source === "mine" && <span className="event-tag">Yours</span>}
          {event.url && <a className="event-link" href={event.url} target="_blank" rel="noopener noreferrer">
            {event.source === "ticketmaster" ? "Tickets on Ticketmaster" : "More info"}<Icon name="external" size={14}/></a>}
        </div>
        <div className="event-actions">
          <button type="button" className="chip event-after" onClick={() => onPlanAround(event)}>Find stops after it</button>
          {event.source === "mine" && <button type="button" className="event-remove" aria-label={`Remove ${event.name}`}
            onClick={() => onRemove(event.id)}><Icon name="close" size={16}/></button>}
        </div>
      </li>)}</ul>
      {day.length > SHOWN && !all && <button type="button" className="event-more" onClick={() => setAll(true)}>See all {day.length}</button>}
    </>}
    <button type="button" className="add-anchor" onClick={() => setAdding(true)}><Icon name="plus" size={16}/>Add your event</button>
    {adding && <AddEventSheet dayKey={dayKey} now={now} places={places} canSearchGoogle={canSearchGoogle} account={account}
      onClose={() => setAdding(false)} onSave={event => { onAdd(event); setAdding(false); }}/>}
  </section>;
}

function AddEventSheet({ dayKey, now, places, canSearchGoogle, account, onClose, onSave }) {
  const id = useId();
  const days = planDays(now);
  const [name, setName] = useState("");
  const [day, setDay] = useState(dayKey ?? days[0].key);
  const [startMin, setStartMin] = useState(dayKey ? 20 * 60 : DEFAULT_START_MIN);
  const [endMin, setEndMin] = useState("");
  const [place, setPlace] = useState(null);
  const [error, setError] = useState("");
  const [finding, setFinding] = useState(false);

  async function save(submit) {
    submit.preventDefault();
    try {
      let picked = place;
      if (picked && !picked.point) {
        setFinding(true);
        const profile = await fetchPlaceProfile(picked.placeId).catch(() => ({}));
        setFinding(false);
        if (!profile.point) { setError(`Couldn’t find ${picked.name} on the map. Try another place.`); return; }
        picked = { ...picked, point: profile.point };
      }
      onSave(makeMyEvent({ name, place: picked, dayKey: day, startMin, endMin: endMin === "" ? null : Number(endMin) }, new Date()));
    } catch (failure) { setFinding(false); setError(friendlyError(failure, "Couldn’t add that. Try again.")); }
  }

  return <div className="share-sheet-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="share-sheet event-sheet" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} onSubmit={save}
      onKeyDown={event => { if (event.key === "Escape") onClose(); }}>
      <SheetHead id={`${id}-title`} onClose={onClose}>Add your event</SheetHead>
      <label className="share-title" htmlFor={`${id}-name`}>Name</label>
      <input id={`${id}-name`} className="share-title-input" value={name} maxLength={120} autoFocus
        placeholder="Comedy night" onChange={event => setName(event.target.value)}/>
      <PlaceField id={`${id}-place`} place={place} onPlace={setPlace} places={places} canSearchGoogle={canSearchGoogle}/>
      <div className="event-when">
        <label>Day<select value={day} onChange={event => setDay(event.target.value)}>
          {days.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
        <label>Starts<select value={startMin} onChange={event => setStartMin(Number(event.target.value))}>
          {TIMES.map(min => <option key={min} value={min}>{timeLabel(min)}</option>)}</select></label>
        <label>Ends<select value={endMin} onChange={event => setEndMin(event.target.value)}>
          <option value="">Not sure</option>
          {TIMES.map(min => <option key={min} value={min}>{timeLabel(min)}</option>)}</select></label>
      </div>
      <p className="share-what">{eventKeptLine(account)}</p>
      {error && <p className="editor-error" role="alert">{error}</p>}
      <div className="share-sheet-actions">
        <button type="button" className="plan-secondary" onClick={onClose}>Cancel</button>
        <button type="submit" className="plan-primary" disabled={finding}>{finding ? "Finding it…" : "Add event"}</button>
      </div>
    </form>
  </div>;
}

/** Where it is: our own stops match as you type, Google's places after a short pause. */
function PlaceField({ id, place, onPlace, places, canSearchGoogle }) {
  const [query, setQuery] = useState("");
  const [google, setGoogle] = useState([]);
  const local = useMemo(() => localPlaceMatches(places, query), [places, query]);
  useEffect(() => {
    setGoogle([]);
    if (!canSearchGoogle || query.trim().length < MIN_GOOGLE_CHARS) return;
    let stale = false;
    const timer = setTimeout(() => googlePlaceSuggestions(query).then(found => { if (!stale) setGoogle(found); }).catch(() => {}), 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [query, canSearchGoogle]);
  const results = query.trim() ? mergePlaceResults(local, google) : [];
  if (place) return <div className="event-place-picked">
    <span className="share-title">Where</span>
    <span className="chip"><Icon name="arrive" size={16}/>{place.name}
      <button type="button" aria-label="Change place" onClick={() => { onPlace(null); setQuery(""); }}><Icon name="close" size={14}/></button></span>
  </div>;
  return <>
    <label className="share-title" htmlFor={id}>Where</label>
    <input id={id} className="share-title-input" value={query} placeholder="Search a place" autoComplete="off"
      onChange={event => setQuery(event.target.value)}/>
    {results.length > 0 && <ul className="event-place-results">{results.map(result => <li key={result.placeId}>
      <button type="button" onClick={() => onPlace(result)}><strong>{result.name}</strong>{result.detail && <small>{result.detail}</small>}</button>
    </li>)}</ul>}
  </>;
}
