"use client";

// "More walks" list inside the bottom sheet: T line and tag filters, one card per walk.

import { Icon } from "./icons";
import { useEffect, useRef, useState } from "react";
import { fetchPlacePhoto } from "../lib/place-profile.mjs";
import { sketchRoute } from "../lib/route-sketch.mjs";
import { perPersonCost } from "../lib/routes.mjs";

export const LINES = [
  { id: "Red", color: "#DA291C" },
  { id: "Orange", color: "#ED8B00", darkText: true }, // white on this orange is 2.5:1; dark text passes
  { id: "Green", color: "#00843D" },
  { id: "Blue", color: "#003DA5" },
  { id: "Silver", color: "#7C878E", darkText: true }, // white is 3.7:1, ink 4.3:1; near-black passes (5.3:1)
];

// A T line chip's colors: the line's color, near-black text on Orange and Silver, white on the rest.
export function lineChipColors(lineId) {
  const line = lineInfo(lineId);
  return { background: line?.color ?? "var(--muted)", color: line?.darkText ? "#111111" : "#fff" };
}

// "Green-E" -> "Green"
export const lineFamily = id => id?.split("-")[0];
const lineInfo = id => LINES.find(line => line.id === lineFamily(id));

export function duration(min) {
  if (!Number.isFinite(min)) return null;
  if (min < 60) return `about ${min} min`;
  const hrs = Math.round((min / 60) * 2) / 2;
  return `about ${hrs} ${hrs === 1 ? "hr" : "hrs"}`;
}

// "$", or "$ · ~$6 each" when the walk's cost note gives a total for a group ("About $18 for three").
// Never a guess: no such note, no per-person figure.
export function costLabel(cost, note) {
  const label = (cost === "free" ? "Free" : cost) || null;
  const each = perPersonCost(note);
  return label && each ? `${label} · ${each}` : label;
}

// A card's three facts: how long, what it costs, and who's done it (stops and the area are on the walk page and the map).
export function summary(walk) {
  const done = walk.completedUsers > 0 ? `Walked by ${walk.completedUsers}` : null;
  return [duration(walk.durationMin), costLabel(walk.cost, walk.costNote), done].filter(Boolean).join(" · ");
}

// Places whose name matches the search: our walks' stops first, then Google's. Tapping one opens its place card.
function PlaceResults({ places, loading, onPick }) {
  if (!places.length && !loading) return null;
  return <section className="place-results" aria-labelledby="place-results-title">
    <h2 id="place-results-title">Places{loading && <span className="spinner" aria-label="Searching places"/>}</h2>
    <ul>
      {places.map(place => <li key={place.placeId}>
        <button type="button" onClick={() => onPick(place)}>
          <span className="place-result-icon" aria-hidden="true"><Icon name={place.source === "walks" ? "route" : "search"} size={15}/></span>
          <span className="place-result-text">
            <strong>{place.name}</strong>
            <small>{place.source === "walks" ? `On ${place.onWalks} ${place.onWalks === 1 ? "walk" : "walks"}${place.detail ? ` · ${place.detail}` : ""}` : place.detail}</small>
          </span>
        </button>
      </li>)}
    </ul>
  </section>;
}

// "What now?": the screen's first question, answered from where you are or a place you name. Near me leads; when
// location fails, Pick a place takes the fill (same spots, only the fills swap) and one line says why.
export function WhatNow({ locating, problem, locationOff, company, onCompany, onNearMe, onPickPlace }) {
  return <section className="what-now" aria-labelledby="what-now-title">
    <h1 id="what-now-title">Your next stop</h1>
    <div className="what-now-actions">
      <button type="button" className={locationOff ? "what-now-secondary" : "what-now-primary"} disabled={locating} aria-busy={locating}
        onClick={onNearMe}>
        {locating ? <><span className="spinner" aria-hidden="true"/>Finding you…</> : <><Icon name="walk" size={18}/>Near me</>}
      </button>
      <button type="button" className={locationOff ? "what-now-primary" : "what-now-secondary"} onClick={onPickPlace}>
        <Icon name="arrive" size={18}/>Pick a place</button>
    </div>
    {problem && <p className="what-now-problem" role="alert">{problem}</p>}
    <CompanyChips company={company} onCompany={onCompany}/>
  </section>;
}

// The Favorites switch, beside Filters once you have a favorite. It stays while it's on, even if the last favorite goes,
// so it never vanishes under your finger.
export function FavoritesChip({ on, count, onToggle }) {
  if (!on && count === 0) return null;
  return <button type="button" className="chip favorites-chip" aria-pressed={on} aria-label={`Favorites only, ${count}`} onClick={onToggle}>
    <Icon name="heart" size={16}/>{count}</button>;
}

// One stop's Google photo as a square, the route drawing's grey until it loads (or when there's none).
function StopThumb({ placeId }) {
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    let active = true;
    if (placeId) fetchPlacePhoto(placeId, 240).then(found => active && setPhoto(found)).catch(() => {});
    return () => { active = false; };
  }, [placeId]);
  return <span className={`keep-going-thumb ${photo ? "is-ready" : ""}`}>{photo && <img src={photo.src} alt="" loading="lazy"/>}</span>;
}

export const routeKey = route => route.stops.map(stop => stop.placeId).join();

// "Start here": routes from your location or a place you picked (Start here on its card). Same look as "Keep going".
// building: the key of the suggestion being built; its card says so (and "Still building…" after 6 s), the others wait.
const COMPANY = [["solo", "Solo"], ["date", "Date"], ["friends", "Friends"], ["family", "Family"]];

// one tap says who you're with, so the app proposes the next stop and nobody has to say it out loud
function CompanyChips({ company, onCompany }) {
  if (!onCompany) return null;
  return <div className="company" role="radiogroup" aria-label="Who's with you?">
    <span>Walking with</span>
    {COMPANY.map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={company === id}
      className="chip" onClick={() => onCompany(id)}>{label}</button>)}
  </div>;
}

export function StartHere({ start, routes, lead = null, error, onClear, onPick, building = null, buildError = null, company = null, onCompany,
  popular = [], onOpenWalk }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!building) return;
    const timer = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(timer);
  }, [building]);
  if (!start) return null; // until a start is picked, "What now?" above asks for one
  return <section className="keep-going start-here" aria-labelledby="start-here-title">
    <div className="start-here-head">
      <h3 id="start-here-title">Walks from {start.name}</h3>
      <button type="button" className="start-here-clear" aria-label="Clear starting point" onClick={onClear}><Icon name="close" size={16}/></button>
    </div>
    {error && <p className="start-here-error" role="alert">{error}</p>}
    {/* phones under 360 px: the chips fold in here instead of the "What now?" block */}
    <CompanyChips company={company} onCompany={onCompany}/>
    {routes.length
      ? <><p className="what-now-line">{lead ? `${lead}.` : ""} Tap one to start it.</p>
        <ul>
          {routes.map(route => { const key = routeKey(route); const busy = building === key; return <li key={key}>
            <button type="button" className={busy ? "is-building" : ""} aria-busy={busy} disabled={Boolean(building) && !busy}
              onClick={() => !busy && onPick(route)}>
              {/* Photos first: you choose by what the places look like. The start is the same for every suggestion, so it
                  gets no photo when it's a picked place; from your location every stop is new. Minutes match the walk. */}
              <span className="keep-going-head">
                <strong>To {route.stops.at(-1)?.name}</strong>
                <span className="keep-going-time">{busy
                  ? <><span className="spinner" aria-hidden="true"/>{slow ? "Still building…" : "Building…"}</>
                  : <><Icon name="walk" size={14}/>{start.placeId ? route.walkMin : Math.max(1, route.walkMin - (route.stops[0]?.walkMin ?? 0))} min</>}</span>
              </span>
              <span className="keep-going-photos">{route.stops.map((stop, index) => <span key={stop.placeId} className="keep-going-stop">
                <StopThumb placeId={stop.placeId}/>
                <small><b>{index + (start.placeId ? 2 : 1)}</b>{stop.name}</small>
              </span>)}</span>
              {busy && <span className="sr-only" role="status">{slow ? "Still building your walk" : "Building your walk"}</span>}
              {buildError === key && <small className="keep-going-error" role="alert">Couldn’t build this walk. Tap to try again.</small>}
            </button>
          </li>; })}
        </ul></>
      : <><p>Nothing within 20 minutes of here yet. These are close to downtown:</p>
        <ul className="search-empty-walks">{popular.map(walk => <li key={walk.id}>
          <button type="button" className="inline-link" onClick={() => onOpenWalk(walk.id)}>{walk.title}<small>{walk.area}</small></button>
        </li>)}</ul></>}
  </section>;
}

export function RouteList({ walks, selectedId, onOpen, status, filterBar, filtered, onClear, places = [], placesLoading = false, onPickPlace,
  tab = "all", favoriteIds = new Set(), whatNow = null, startSlot = null, hiddenByFilters = 0, onShowHidden, query = "", filterCount = 0, suggestions = [],
  picking = false }) {
  // Picking where you are: the search shows places only, so a walk card can't be mistaken for "here".
  const placesOnly = picking && query;
  return <section className="route-list" aria-label="What now and walks">
    {whatNow}
    {status && <p className="routes-status" role="status">{status}</p>}
    {filterBar}
    {startSlot}
    <PlaceResults places={places} loading={placesLoading} onPick={onPickPlace}/>

    {!placesOnly && <>
    <h2 id="more-walks" className="list-title">{tab === "favorites" ? "Favorites" : "Walks in Boston"} <span>{walks.length} {walks.length === 1 ? "walk" : "walks"}</span></h2>
    <ul className="route-cards">
      {walks.map(walk => {
        return <li key={walk.id}>
          <button type="button" className="route-card" aria-pressed={walk.id === selectedId} onClick={() => onOpen(walk.id)}>
            <CardPhoto walk={walk} favorite={favoriteIds.has(walk.id)}/>
            <span className="route-card-body">
            <span className="route-card-title">{walk.title}
              {favoriteIds.has(walk.id) && <svg className="route-card-heart" width="15" height="15" viewBox="0 0 24 24" aria-label="Favorite">
                <path d="M12 20.5s-7.5-4.6-7.5-10.6A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 7.5 2.8c0 6-7.5 10.6-7.5 10.6z" fill="currentColor"/></svg>}
            </span>
            <span className="route-card-meta">{summary(walk)}</span>
            {walk.tStation && <span className="t-chip" style={lineChipColors(walk.tLines?.[0])}>
              <Icon name="train" size={14}/>{walk.tStation}
              {/* a station on more than one line: a dot for each other line, like the walk page's "Orange / Green" */}
              {[...new Set((walk.tLines ?? []).map(lineFamily))].slice(1).map(id =>
                <span key={id} className="line-dot t-chip-extra" style={{ background: lineInfo(id)?.color }} aria-hidden="true"/>)}
            </span>}
            </span>
          </button>
        </li>;
      })}
    </ul>
    {/* a search with filters still on: say how many matches the filters are hiding, instead of a bare "0 walks" */}
    {hiddenByFilters > 0 && <p className="filter-hidden" role="status">
      {hiddenByFilters === 1 ? "1 more walk matches" : `${hiddenByFilters} more walks match`} your search with filters off.
      <button type="button" className="inline-link" onClick={onShowHidden}>Show {hiddenByFilters === 1 ? "it" : "them"}</button></p>}
    {!walks.length && tab === "favorites" && !filtered && <p className="route-empty">No favorites yet. Open a walk and tap the heart to save it here.</p>}
    {!walks.length && !(tab === "favorites" && !filtered) && (query && !filterCount && !hiddenByFilters
      // a search with no filters on: say what was searched, and offer a way on (never "filters" when there are none)
      ? <div className="route-empty search-empty" role="status">
          <p>{places.length || placesLoading ? <>No walks match <b>“{query}”</b>. The places above may still help.</>
            : <>No walks or places match <b>“{query}”</b>.</>}</p>
          <button type="button" className="plan-secondary" onClick={onClear}>Clear search</button>
          {suggestions.length > 0 && <>
            <h3>Popular walks instead</h3>
            <ul className="search-empty-walks">{suggestions.map(walk => <li key={walk.id}>
              <button type="button" className="inline-link" onClick={() => onOpen(walk.id)}>{walk.title}<small>{walk.area}</small></button>
            </li>)}</ul>
          </>}
        </div>
      : !hiddenByFilters && <p className="route-empty">{filtered ? "No walks match these filters." : "No walks yet."}
          {filtered && <button type="button" className="cancel" onClick={onClear}>Clear filters</button>}</p>)}
    </>}
  </section>;
}

// The walk's shape on a small square (a drawing, not a map: 40 cards would mean 40 Google maps).
export function RouteSketch({ walk, favorite }) {
  const sketch = sketchRoute(walk.path, walk.stops ?? []);
  return <svg className={`route-sketch${favorite ? " is-favorite" : ""}`} viewBox="0 0 72 72" aria-hidden="true">
    {sketch && <>
      <path d={sketch.d} className="route-sketch-casing"/>
      <path d={sketch.d} className="route-sketch-line"/>
      {sketch.stops.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.6" className="route-sketch-stop"/>)}
    </>}
  </svg>;
}

// Premade walks use a Google photo from one of their stops. Logged excursions use only a photo the user uploaded.
// Until it loads, or when there is no permitted photo, the card shows the route drawing instead.
function CardPhoto({ walk, favorite }) {
  const box = useRef(null);
  const [photo, setPhoto] = useState(null);
  const userExcursion = walk.category === "Logged excursion" || String(walk.id).startsWith("logged:");
  const placeIds = (walk.stops ?? []).map(stop => stop.placeId).filter(Boolean);
  const photoPaths = walk.photoPaths ?? [];
  const key = userExcursion ? `uploaded:${walk.activityId ?? ""}:${photoPaths.join(",")}` : placeIds.join(",");

  useEffect(() => {
    setPhoto(null);
    if ((!userExcursion && !placeIds.length) || (userExcursion && !photoPaths.length && !walk.activityId) || !box.current) return;
    let active = true;
    const observer = new IntersectionObserver(async entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      if (userExcursion) {
        try {
          const { supabase } = await import("../lib/supabase.mjs");
          let paths = photoPaths;
          if (!paths.length && walk.activityId) {
            const { data, error } = await supabase.from("activity_photos").select("storage_path")
              .eq("activity_id", walk.activityId).limit(1);
            if (error) throw error;
            paths = (data ?? []).map(item => item.storage_path).filter(Boolean);
          }
          if (!paths.length) return;
          const { data, error } = await supabase.storage.from("activity-photos").createSignedUrl(paths[0], 60 * 60);
          if (error) throw error;
          if (active && data?.signedUrl) setPhoto({ src: data.signedUrl });
        } catch {}
        return;
      }
      for (const placeId of placeIds.slice(0, 3)) { // first stop with a photo (most have one)
        try {
          const found = await fetchPlacePhoto(placeId);
          if (found) { if (active) setPhoto(found); return; }
        } catch { return; }
      }
    }, { rootMargin: "200px" });
    observer.observe(box.current);
    return () => { active = false; observer.disconnect(); };
  }, [key, userExcursion]);

  return <span className="route-card-media" ref={box}>
    {photo ? <>
      {/* no referrerPolicy: Google checks the referrer against the key's website restrictions */}
      <img className="route-card-photo" src={photo.src} alt="" loading="lazy" onError={() => setPhoto(null)}/>
      {/* visible credit (Google requires it), but kept out of the card's name so a screen reader hears the walk first */}
      {photo.author && <span className="route-card-credit" aria-hidden="true">{photo.author.name}</span>}
    </> : <RouteSketch walk={walk} favorite={favorite}/>}
  </span>;
}
