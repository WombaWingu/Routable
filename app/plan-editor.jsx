"use client";

// Plan editor inside the bottom sheet: name the plan, reorder stops (drag the number, or up/down), remove, add stops (nearby, by name,
// or by tapping the map), undo any change, then save. The map above shows the draft as you edit.

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { trackPlanBar } from "./plan-detail";
import { walkMinutes } from "../lib/suggest.mjs";
import { MIN_GOOGLE_CHARS, googlePlaceSuggestions, localPlaceMatches, mergePlaceResults } from "../lib/place-search.mjs";

const point = place => [Number(place.latitude), Number(place.longitude)];
const legMinutes = (a, b) => walkMinutes(...point(a), ...point(b));

export function PlanEditor({ heading, title, onTitle, places, maxStops, onMove, onRemove, lastChange, onUndo,
  onCancel, onSave, building, error, savingOuting, saveFeedback, nearby = [], catalogPlaces = [], canSearchGoogle = false,
  onAddPlace, onAddSearch, onPickOnMap, unchanged = false, lobbyMode = false, lobbySlot = null, knownLegs = null, signedIn = false }) {
  const [adding, setAdding] = useState(false);
  const list = useRef(null);
  // Drag a stop by its number to reorder: the row follows the finger 1:1 and lands on the nearest slot on release.
  // The up/down buttons stay for keyboards and screen readers.
  function startDrag(event, index) {
    if (busy || places.length < 2 || !event.isPrimary || !list.current) return;
    const handle = event.currentTarget, rows = [...list.current.children], row = rows[index], startY = event.clientY;
    const mids = rows.map(el => { const box = el.getBoundingClientRect(); return box.top + box.height / 2; });
    let target = index;
    handle.setPointerCapture(event.pointerId);
    row.classList.add("is-dragging");
    const move = e => {
      const dy = e.clientY - startY;
      row.style.transform = `translateY(${dy}px)`;
      const y = mids[index] + dy;
      target = mids.reduce((best, mid, i) => Math.abs(mid - y) < Math.abs(mids[best] - y) ? i : best, index);
    };
    const end = cancel => () => {
      handle.removeEventListener("pointermove", move);
      row.style.transform = "";
      row.classList.remove("is-dragging");
      if (!cancel && target !== index) onMove(index, target - index);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end(false), { once: true });
    handle.addEventListener("pointercancel", end(true), { once: true });
  }
  const legs = places.slice(1).map((place, index) => knownLegs?.get(`${places[index].osm_id}>${place.osm_id}`) ?? legMinutes(places[index], place));
  const totalWalk = legs.reduce((sum, min) => sum + min, 0);
  const full = places.length >= maxStops;
  const busy = building || savingOuting;
  const canSave = places.length >= 2 && title.trim() && !busy && !unchanged;
  const missingPlaceId = places.some(place => !place.placeId);

  return <div className="plan-editor">
    <div className="plan-label">{heading}</div>

    <label className="editor-title">
      <span>Walk name</span>
      <input disabled={busy} value={title} onChange={event => onTitle(event.target.value)} maxLength={60} placeholder="Name your walk"/>
    </label>
    <p className="plan-meta">{places.length} {places.length === 1 ? "stop" : "stops"}{places.length > 1 && ` · about ${totalWalk} min walking · drag a number to reorder`}</p>
    {lobbySlot}

    <ol className="editor-stops" ref={list}>
      {places.map((place, index) => <li key={place.osm_id}>
        {index > 0 && <div className="editor-leg"><Icon name="route" size={13}/>{legs[index - 1]} min walk</div>}
        <div className="editor-stop">
          <span className="stop-badge editor-grip" title="Drag to reorder" onPointerDown={event => startDrag(event, index)}>{index + 1}</span>
          <span className="editor-stop-text">
            <strong>{place.name}</strong>
            {/* catalogue stops carry "Name, street" as the address: show only the street part */}
            {place.address && <small>{place.address.startsWith(place.name) ? place.address.slice(place.name.length).replace(/^[,\s]+/, "") || null : place.address}</small>}
          </span>
          <span className="editor-controls">
            <button type="button" aria-label={`Move ${place.name} up`} disabled={index === 0 || busy} onClick={() => onMove(index, -1)}><Icon name="chevronUp" size={18}/></button>
            <button type="button" aria-label={`Move ${place.name} down`} disabled={index === places.length - 1 || busy} onClick={() => onMove(index, 1)}><Icon name="chevronDown" size={18}/></button>
            <button type="button" aria-label={`Remove ${place.name}`} disabled={busy} onClick={() => onRemove(index)}><Icon name="close" size={17}/></button>
          </span>
        </div>
      </li>)}
    </ol>

    {full ? <div className="editor-add full">
      <span className="editor-add-icon"><Icon name="check" size={18}/></span>
      <span>
        <strong>Your walk is full</strong>
        <small>Walks have up to {maxStops} stops. Remove one to add another.</small>
      </span>
    </div> : <>
      <button type="button" className="editor-add" aria-expanded={adding} aria-controls="editor-add-panel" disabled={busy}
        onClick={() => setAdding(open => !open)}>
        <span className="editor-add-icon"><Icon name={adding ? "minus" : "plus"} size={18}/></span>
        <span>
          <strong>Add a stop</strong>
          <small>{places.length === maxStops - 1 ? "Room for one more" : "Nearby, by name, or on the map"}</small>
        </span>
      </button>
      {adding && <AddStop nearby={nearby} catalogPlaces={catalogPlaces} canSearchGoogle={canSearchGoogle} busy={busy}
        onAdd={onAddPlace} onAddSearch={onAddSearch} onPickOnMap={onPickOnMap}/>}
    </>}

    {error && <p className="editor-error" role="alert">{error}</p>}

    {missingPlaceId && !lobbyMode && !signedIn && <p className="plan-meta">Some stops aren’t Google places, so this walk will only be saved in this browser.</p>}
    {saveFeedback && <p className={saveFeedback.error ? "editor-error" : "plan-meta"}
      role={saveFeedback.error ? "alert" : "status"}>{saveFeedback.message}</p>}
    <div ref={trackPlanBar} className="plan-bar">
      {/* the last change, said out loud (a screen reader hears each move) and undoable. It lives in the bar, so the
          stop list never jumps under a thumb that is tapping Move again */}
      <div className="editor-undo-slot" role="status">{lastChange && <div className="editor-undo">
        <span>{lastChange}</span>
        <button type="button" disabled={busy} onClick={onUndo}>Undo</button>
      </div>}</div>
      {lobbyMode ? <>
        {/* every change is already saved for the group: Close just leaves; Walk this makes your own copy to walk */}
        <button type="button" className="plan-secondary" onClick={onCancel} disabled={busy}>Close</button>
        <button type="button" className="plan-primary" onClick={onSave} disabled={places.length < 2 || busy}>
          {building ? "Building route…" : places.length < 2 ? "Add at least 2 stops" : "Walk this"}
        </button>
      </> : <>
      <button type="button" className="plan-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
      <button type="button" className="plan-primary" onClick={onSave} disabled={!canSave}>
        {savingOuting ? "Saving…" : building ? "Building route…" : places.length < 2 ? "Add at least 2 stops" : !title.trim() ? "Name your walk" : unchanged ? "No changes yet" : "Save walk"}
      </button>
      </>}
    </div>
  </div>;
}

const asDraftPlace = place => ({
  placeId: place.placeId, osm_id: `google:${place.placeId}`, name: place.name, latitude: place.lat, longitude: place.lng,
  address: place.address ?? "", tags: { description: place.note ?? "" },
});

/** The "Add a stop" panel: stops near the walk first; typing searches our stops, then Google's. */
function AddStop({ nearby, catalogPlaces, canSearchGoogle, busy, onAdd, onAddSearch, onPickOnMap }) {
  const [query, setQuery] = useState("");
  const [google, setGoogle] = useState({ query: "", results: [] });
  const panel = useRef(null);
  // opened low on the sheet: bring the search and the first suggestions up into view
  useEffect(() => {
    const reduce = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    panel.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, []);
  useEffect(() => {
    if (!canSearchGoogle || query.trim().length < MIN_GOOGLE_CHARS) return;
    let stale = false;
    const timer = setTimeout(() => googlePlaceSuggestions(query)
      .then(results => { if (!stale) setGoogle({ query, results }); })
      .catch(() => {}), 300); // our own stops still show
    return () => { stale = true; clearTimeout(timer); };
  }, [query, canSearchGoogle]);
  const results = query.trim() ? mergePlaceResults(localPlaceMatches(catalogPlaces, query), google.query === query ? google.results : []) : [];

  return <div className="editor-add-panel" id="editor-add-panel" ref={panel}>
    <label className="editor-add-search">
      <span className="sr-only">Search places</span>
      <Icon name="search" size={16}/>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search places" autoComplete="off" enterKeyHint="search"/>
    </label>
    {query.trim() ? <ul className="editor-add-list">
      {results.map(result => <li key={result.placeId}>
        <button type="button" disabled={busy} onClick={() => { onAddSearch(result); setQuery(""); }}>
          <Icon name="plus" size={16}/><span><strong>{result.name}</strong>{result.detail && <small>{result.detail}</small>}</span>
        </button>
      </li>)}
      {!results.length && <li className="editor-add-empty">No places match “{query.trim()}”.</li>}
    </ul> : nearby.length > 0 && <>
      <p className="editor-add-label">{nearby[0]?.reason ? "Good next stops" : "Near your stops"}</p>
      <ul className="editor-add-list">
        {nearby.map(({ place, min, from, reason }) => <li key={place.placeId}>
          <button type="button" disabled={busy} onClick={() => onAdd(asDraftPlace(place))}>
            <Icon name="plus" size={16}/><span><strong>{place.name}</strong><small>{reason ?? `${min} min from ${from}`}</small></span>
          </button>
        </li>)}
      </ul>
    </>}
    <button type="button" className="inline-link editor-add-map" onClick={onPickOnMap}><Icon name="locate" size={16}/>Pick on the map</button>
  </div>;
}
