"use client";

// Plan editor inside the bottom sheet: name the plan, reorder stops (drag the number, or up/down), remove, add stops (nearby, by name,
// or by tapping the map), undo any change, then save. The map above shows the draft as you edit.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Count } from "./count";
import { FlipList } from "./flip-list";
import { Icon } from "./icons";
import { DUR, EASE, move, reducedMotion, shifted } from "./motion";
import { useNeverShorter } from "./never-shorter";
import { trackPlanBar } from "./plan-detail";
import { walkMinutes } from "../lib/suggest.mjs";
import { minutesLabel } from "../lib/directions.mjs";
import { openPlaces } from "../lib/features.mjs";
import { GoogleCredit } from "./photo-credit";
import { MIN_GOOGLE_CHARS, googlePlaceSuggestions, listMatches, localPlaceMatches, mergePlaceResults } from "../lib/place-search.mjs";

const point = place => [Number(place.latitude), Number(place.longitude)];
const legMinutes = (a, b) => walkMinutes(...point(a), ...point(b));

export function PlanEditor({ heading, title, onTitle, places, maxStops, onMove, onRemove, lastChange, changed = null, onUndo,
  onCancel, onSave, building, error, savingOuting, saveFeedback, nearby = [], catalogPlaces = [], ourList = null, canSearchGoogle = false,
  onAddPlace, onAddSearch, onPickOnMap, unchanged = false, lobbyMode = false, lobbySlot = null, knownLegs = null, signedIn = false, onSuggest = null, check = null, fromMap = null }) {
  const readOnly = Boolean(onSuggest); // a friends' walk you may talk about but not change
  const [adding, setAdding] = useState(false);
  const list = useRef(null);
  // Drag a stop by its number to reorder: the row follows the finger 1:1 (past either end a fifth), its neighbours make room as it
  // passes them and the numbers change, the walking times step back. Let go, it settles into the space (FlipList carries every row
  // from where it is); until then the map isn't told. The up/down buttons stay for keyboards and screen readers.
  const [carried, setCarried] = useState(null); // { from, to } while you drag
  const drag = useRef({ drop: null, settle: 0 });
  function startDrag(event, from) {
    if (busy || readOnly || places.length < 2 || !event.isPrimary || !list.current) return;
    drag.current.drop?.();
    clearTimeout(drag.current.settle);
    const handle = event.currentTarget, ol = list.current, rows = [...ol.querySelectorAll("[data-key]")], row = rows[from], startY = event.clientY;
    // caught on its way somewhere, it stays where it is, and the others go on home
    const off = rows.map(shifted), boxes = rows.map(el => el.getBoundingClientRect()), high = rows.map(el => el.lastElementChild.offsetHeight);
    const foot = boxes.map((box, i) => box.bottom - off[i]), middle = foot.map((y, i) => y - high[i] / 2);
    const room = boxes[from].height + (from ? 0 : rows[1].firstElementChild.getBoundingClientRect().height); // a card and a walking time: the first has none
    const top = foot[0] - high[0] - (foot[from] - high[from]), bottom = foot.at(-1) - foot[from]; // as far as it can go
    ol.classList.remove("is-sorting");
    rows.forEach((el, i) => { for (const run of el.getAnimations()) run.cancel(); el.style.transform = off[i] ? `translateY(${off[i]}px)` : ""; });
    void ol.offsetHeight; // from here on they glide
    ol.classList.add("is-sorting");
    row.classList.add("is-dragging");
    const listening = new AbortController(), { signal } = listening;
    let to = from;
    const makeRoom = () => rows.forEach((el, i) => { if (i !== from) el.style.transform = i > from && i <= to ? `translateY(${-room}px)` : i < from && i >= to ? `translateY(${room}px)` : ""; });
    const drop = drag.current.drop = moved => {
      drag.current.drop = null;
      listening.abort();
      row.classList.remove("is-dragging");
      setCarried(null);
      if (moved && to !== from) return onMove(from, to - from);
      for (const el of rows) el.style.transform = ""; // back where it was: the same transition carries them home
      drag.current.settle = setTimeout(() => ol.classList.remove("is-sorting"), DUR.base);
    };
    makeRoom();
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener("pointermove", e => {
      const dy = off[from] + e.clientY - startY, y = middle[from] + dy;
      row.style.transform = `translateY(${dy < top ? top + (dy - top) / 5 : dy > bottom ? bottom + (dy - bottom) / 5 : dy}px)`;
      const next = middle.reduce((best, mid, i) => Math.abs(mid - y) < Math.abs(middle[best] - y) ? i : best, from);
      if (next === to) return;
      to = next;
      makeRoom();
      setCarried({ from, to });
    }, { signal });
    handle.addEventListener("pointerup", () => drop(true), { signal });
    handle.addEventListener("pointercancel", () => drop(false), { signal });
  }
  useLayoutEffect(() => () => drag.current.drop?.(false), [places]); // a friend changed the walk under your finger, or the editor closes
  const numberOf = i => 1 + (!carried ? i : i === carried.from ? carried.to : i + (i > carried.from && i <= carried.to ? -1 : i < carried.from && i >= carried.to ? 1 : 0));

  // The note about your last change: the bar's edge rises to make room for it, and the buttons under it stand still.
  const note = useRef(null), foot = useRef({ high: 0 });
  useLayoutEffect(() => {
    const { high: had, note: old, run } = foot.current, el = note.current, bar = list.current.parentNode.querySelector(".plan-bar");
    bar.querySelector(":scope > .editor-undo")?.remove();
    const high = bar.offsetHeight, was = had * new DOMMatrixReadOnly(getComputedStyle(bar, "::before").transform).d; // its edge may still be on its way
    run?.cancel();
    foot.current = { high, note: el, run: had && was !== high && !reducedMotion() ? bar.animate({ transform: [`scaleY(${was / high})`, "none"] }, { pseudoElement: "::before", duration: was < high ? DUR.base : DUR.exit, easing: EASE.out }) : null };
    if (el || !old) return;
    old.inert = true; // React has let go of it: it's a picture now
    old.setAttribute("aria-hidden", "true");
    bar.append(old);
    move(old, { opacity: 0 }, { ms: DUR.answer, ease: "ease" }).then(() => old.remove());
  }, [lastChange]);

  // Where the focus goes once a change is drawn, if what had it is gone or can't be used any more.
  const aim = useRef(null);
  useLayoutEffect(() => {
    const find = aim.current, has = document.activeElement;
    aim.current = null;
    if (find && (!has || has === document.body || has.disabled)) find()?.focus({ preventScroll: true });
  }, [places]);
  const undo = () => note.current?.querySelector("button");
  const controls = row => [...(row?.querySelectorAll(".editor-controls button") ?? [])]; // up, down, remove
  const rowOf = id => [...list.current.querySelectorAll("[data-key]")].find(row => row.dataset.key === id);
  function step(index, by) {
    const id = places[index].osm_id;
    aim.current = () => { const [up, down] = controls(rowOf(id)), ways = by < 0 ? [up, down] : [down, up]; return ways.find(way => way && !way.disabled); };
    onMove(index, by);
  }
  function takeBack() {
    const had = places.map(place => place.osm_id);
    aim.current = () => undo() ?? controls([...list.current.querySelectorAll("[data-key]")].find(row => !had.includes(row.dataset.key))).at(-1)
      ?? controls(list.current.querySelector("[data-key]")).find(way => !way.disabled);
    onUndo();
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
      <input disabled={busy} readOnly={readOnly} value={title} onChange={event => onTitle(event.target.value)} maxLength={60} placeholder="Name your walk"/>
    </label>
    <p className="plan-meta"><Count>{`${places.length} ${places.length === 1 ? "stop" : "stops"}${places.length > 1 ? ` · about ${totalWalk} min walking${readOnly ? "" : " · drag a number to reorder"}` : ""}`}</Count></p>
    {check && <PlanCheck check={check}/>}
    {lobbySlot}

    <FlipList className="editor-stops" listRef={list} order={places.map(place => place.osm_id).join()} lead={changed}>
      {places.map((place, index) => <li key={place.osm_id} data-key={place.osm_id}>
        <div className="editor-leg">{index > 0 && <><Icon name="route" size={13}/><Count>{`${legs[index - 1]} min walk`}</Count></>}</div>
        <div className="editor-stop" data-joins="">
          <span className="stop-badge editor-grip" title="Drag to reorder" onPointerDown={event => startDrag(event, index)}><Count>{numberOf(index)}</Count></span>
          <span className="editor-stop-text">
            <strong>{place.name}</strong>
            {/* catalogue stops carry "Name, street" as the address: show only the street part */}
            {place.address && <small>{place.address.startsWith(place.name) ? place.address.slice(place.name.length).replace(/^[,\s]+/, "") || null : place.address}</small>}
          </span>
          {!readOnly && <span className="editor-controls">
            <button type="button" aria-label={`Move ${place.name} up`} disabled={index === 0 || busy} onClick={() => step(index, -1)}><Icon name="chevronUp" size={18}/></button>
            <button type="button" aria-label={`Move ${place.name} down`} disabled={index === places.length - 1 || busy} onClick={() => step(index, 1)}><Icon name="chevronDown" size={18}/></button>
            <button type="button" aria-label={`Remove ${place.name}`} disabled={busy} onClick={() => { aim.current = undo; onRemove(index); }}><Icon name="close" size={17}/></button>
          </span>}
        </div>
      </li>)}
    </FlipList>

    {readOnly ? <button type="button" className="editor-add" onClick={onSuggest}>
      <span className="editor-add-icon"><Icon name="arrive" size={18}/></span>
      <span><strong>Suggest a place</strong><small>The person who started this walk decides what goes in</small></span>
    </button> : full ? <div className="editor-add full">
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
      {adding && <AddStop nearby={nearby} catalogPlaces={catalogPlaces} ourList={ourList} canSearchGoogle={canSearchGoogle} busy={busy}
        onAdd={place => { aim.current = undo; onAddPlace(place); }} onAddSearch={result => { aim.current = undo; onAddSearch(result); }} onPickOnMap={onPickOnMap} fromMap={fromMap}/>}
    </>}

    {error && <p className="editor-error" role="alert">{error}</p>}

    {missingPlaceId && !lobbyMode && !signedIn && <p className="plan-meta">Some stops aren’t Google places, so this walk will only be saved in this browser.</p>}
    {saveFeedback && <p className={saveFeedback.error ? "editor-error" : "plan-meta"}
      role={saveFeedback.error ? "alert" : "status"}>{saveFeedback.message}</p>}
    <div ref={trackPlanBar} className="plan-bar">
      {/* the last change, said out loud (a screen reader hears each move) and undoable. It lives in the bar, so the
          stop list never jumps under a thumb that is tapping Move again */}
      <div className="editor-undo-slot" role="status">{lastChange && <div ref={note} className="editor-undo">
        <span>{lastChange}</span>
        <button type="button" disabled={busy} onClick={takeBack}>Undo</button>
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

/** What the walk comes to, and what's in its way. Ours are rough figures, so they're said as "about"; nothing here changes the walk. */
function PlanCheck({ check }) {
  const { totalMin, cost, unpriced, notes } = check;
  return <div className="plan-check">
    <p className="plan-meta"><Count>{`About ${minutesLabel(totalMin)} with your stops · ${cost ? `about $${cost} a person` : unpriced ? "cost not known" : "free"}${cost && unpriced ? " and up" : ""}`}</Count></p>
    <div role="status">{notes.map(note => <p key={`${note.kind}${note.index ?? ""}`} className="plan-clash" data-kind={note.kind}><Icon name={note.kind === "money" ? "ticket" : note.kind === "far" ? "walk" : "clock"} size={16}/>{note.text}</p>)}</div>
  </div>;
}

const asDraftPlace = place => ({
  placeId: place.placeId, osm_id: `google:${place.placeId}`, name: place.name, latitude: place.lat, longitude: place.lng,
  address: place.address ?? "", tags: { description: place.note ?? "" }, primaryType: place.primaryType,
});

/** The "Add a stop" panel: stops near the walk first; typing searches our stops, then Google's. */
export function AddStop({ nearby, catalogPlaces, ourList = null, canSearchGoogle, busy = false, onAdd, onAddSearch, onPickOnMap = null, fromMap = null }) {
  const [query, setQuery] = useState("");
  const [google, setGoogle] = useState({ query: "", results: [] });
  const panel = useNeverShorter();
  // opened low on the sheet: bring the search and the first suggestions up into view
  useEffect(() => {
    const reduce = reducedMotion();
    panel.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, []);
  const asks = canSearchGoogle && query.trim().length >= MIN_GOOGLE_CHARS, loading = asks && google.query !== query;
  useEffect(() => {
    if (!asks) return;
    let stale = false;
    const timer = setTimeout(() => googlePlaceSuggestions(query).catch(() => []) // our own stops still show
      .then(results => { if (!stale) setGoogle({ query, results }); }), 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [query, asks]);
  const results = query.trim() ? mergePlaceResults([...localPlaceMatches(catalogPlaces, query), ...listMatches(ourList, query, openPlaces)], google.query === query ? google.results : []) : [];

  return <div className="editor-add-panel" id="editor-add-panel" ref={panel}>
    <label className="editor-add-search">
      <span className="sr-only">Search places</span>
      <Icon name="search" size={16}/>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search places" autoComplete="off" enterKeyHint="search"/>
    </label>
    <span className="sr-only" role="status">{loading ? "Searching places" : ""}</span>
    {query.trim() ? <ul className="editor-add-list">
      {results.map(result => <li key={result.placeId}>
        <button type="button" disabled={busy} onClick={() => { onAddSearch(result); setQuery(""); }}>
          <Icon name="plus" size={16}/><span><strong>{result.name}</strong>{result.detail && <small>{result.detail}</small>}</span>
        </button>
      </li>)}
      {loading && [0, 1].map(i => <li key={i} className="place-coming" aria-hidden="true"><div><span><strong>&nbsp;</strong><small>&nbsp;</small></span></div></li>)}
      {!results.length && !loading && <li className="editor-add-empty">No places match “{query.trim()}”.</li>}
      <GoogleCredit results={results} row/>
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
    {!query.trim() && fromMap}
    {onPickOnMap && <button type="button" className="inline-link editor-add-map" onClick={onPickOnMap}><Icon name="locate" size={16}/>Pick on the map</button>}
  </div>;
}
