"use client";

// "More walks" list inside the bottom sheet: T line and tag filters, one card per walk.

import { Icon } from "./icons";
import { useEffect, useRef, useState } from "react";
import { fetchPlacePhoto } from "../lib/place-profile.mjs";
import { sketchRoute } from "../lib/route-sketch.mjs";
import { perPersonCost } from "../lib/routes.mjs";
import { availabilityLabel, mostlyClosed } from "../lib/availability.mjs";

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
// limit: under the walks while searching, a few places and a "More places", so the walks stay the answer
function PlaceResults({ places, loading, onPick, limit = Infinity }) {
  const [all, setAll] = useState(false);
  if (!places.length && !loading) return null;
  const shown = all ? places : places.slice(0, limit);
  return <section className="place-results" aria-labelledby="place-results-title">
    <h2 id="place-results-title">Places{loading && <span className="spinner" aria-label="Searching places"/>}</h2>
    <ul>
      {shown.map(place => <li key={place.placeId}>
        <button type="button" onClick={() => onPick(place)}>
          <span className="place-result-icon" aria-hidden="true"><Icon name={place.source === "walks" ? "route" : "search"} size={15}/></span>
          <span className="place-result-text">
            <strong>{place.name}</strong>
            <small>{place.source === "walks" ? `On ${place.onWalks} ${place.onWalks === 1 ? "walk" : "walks"}${place.detail ? ` · ${place.detail}` : ""}` : place.detail}</small>
          </span>
        </button>
      </li>)}
    </ul>
    {shown.length < places.length && <button type="button" className="inline-link place-results-more" onClick={() => setAll(true)}>More places</button>}
  </section>;
}

// "What now?": the screen's first question, answered from where you are or a place you name. Near me leads; when
// location fails, Pick a place takes the fill (same spots, only the fills swap) and one line says why.
export function WhatNow({ locating, problem, locationOff, company, onCompany, onNearMe, onPickPlace }) {
  return <section className="what-now" aria-labelledby="what-now-title">
    <h1 id="what-now-title">Your next stop</h1>
    {/* who you're with first: it reorders the walks below and the suggestions, then Near me / Pick a place is the next tap */}
    <CompanyChips company={company} onCompany={onCompany}/>
    <div className="what-now-actions">
      <button type="button" className={locationOff ? "what-now-secondary" : "what-now-primary"} disabled={locating} aria-busy={locating}
        onClick={onNearMe}>
        {locating ? <><span className="spinner" aria-hidden="true"/>Finding you…</> : <><Icon name="walk" size={18}/>Near me</>}
      </button>
      <button type="button" className={locationOff ? "what-now-primary" : "what-now-secondary"} onClick={onPickPlace}>
        <Icon name="arrive" size={18}/>Pick a place</button>
    </div>
    {problem && <p className="what-now-problem" role="alert">{problem}</p>}
  </section>;
}

// The Favorites switch, beside Filters once you have a favorite. It stays while it's on, even if the last favorite goes,
// so it never vanishes under your finger.
export function FavoritesChip({ on, count, onToggle }) {
  if (!on && count === 0) return null;
  return <button type="button" className="chip favorites-chip" aria-pressed={on} aria-label={`Favorites only, ${count}`} onClick={onToggle}>
    <Icon name="heart" size={16}/>{count}</button>;
}

// "Open now": opt-in. Hides walks with a stop known to be shut when you'd get there; unknown hours stay in.
export function OpenNowChip({ on, later = false, onToggle }) {
  return <button type="button" className="chip open-now-chip" aria-pressed={on} onClick={onToggle}>
    <Icon name="clock" size={16}/>{later ? "Open then" : "Open now"}</button>;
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
  return <div className="company" role="radiogroup" aria-label="Walking with">
    <span>Walking with</span>
    {COMPANY.map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={company === id}
      className="chip" onClick={() => onCompany(id)}>{label}</button>)}
  </div>;
}

const INTENTS = [["eat", "Eat"], ["hang", "Hang out"], ["explore", "Explore"]];

// The planner's known stops, numbered: A (where you start) and an optional B you already know.
function AnchorRow({ number, name, detail = null, onRemove = null, label }) {
  return <li className="anchor-row">
    <span className="anchor-badge" aria-hidden="true">{number}</span>
    <span className="anchor-text"><strong>{name}</strong>{detail && <small>{detail}</small>}</span>
    {onRemove && <button type="button" className="start-here-clear" aria-label={label} onClick={onRemove}><Icon name="close" size={16}/></button>}
  </li>;
}

export function StartHere({ start, routes, lead = null, note = null, error, onClear, onPick, building = null, buildError = null, company = null, onCompany,
  popular = [], onOpenWalk, next = null, nextMin = null, onAddNext, onRemoveNext, thirds = [], onStartTwo, build = null, onBuild }) {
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
    {note && <p className="day-note">{note}</p>}
    {/* phones under 360 px: the chips fold in here instead of the "What now?" block */}
    <CompanyChips company={company} onCompany={onCompany}/>
    {/* Known stops first. B is optional: one place is enough to start, and a second known place makes the third pick
        fit the whole outing. Nothing here ever swaps a place you chose. */}
    {(next || (onAddNext && routes.length > 0)) && <ol className="anchors" aria-label="Your stops so far">
      <AnchorRow number={1} name={start.placeId ? start.name : "Your location"}/>
      {next && <AnchorRow number={2} name={next.name} detail={nextMin ? `${nextMin} min walk from stop 1` : null}
        onRemove={onRemoveNext} label={`Remove ${next.name}`}/>}
    </ol>}
    {!next && onAddNext && routes.length > 0 && <button type="button" className="add-anchor" onClick={onAddNext}>
      <Icon name="plus" size={16}/>Add a place you already know</button>}
    {next ? <ThirdStops thirds={thirds} next={next} onPick={onPick} building={building} buildError={buildError} slow={slow}
        onStartTwo={start.placeId ? onStartTwo : null}/>
    : routes.length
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
      : <BuildFromHere start={start} build={build} onBuild={onBuild} popular={popular} onOpenWalk={onOpenWalk}/>}
  </section>;
}

// Third-stop choices after A and B: three different kinds of place, each with how far it is from B and why it fits.
function ThirdStops({ thirds, next, onPick, building, buildError, slow, onStartTwo }) {
  return <>
    <h4 className="thirds-title" tabIndex={-1}>A third stop</h4>
    {thirds.length
      ? <ul className="thirds" aria-live="polite">{thirds.map(stop => { const key = routeKey({ stops: [next, stop] }); const busy = building === key;
          return <li key={stop.placeId}>
            <button type="button" className={busy ? "is-building" : ""} aria-busy={busy} disabled={Boolean(building) && !busy}
              onClick={() => !busy && onPick({ stops: [next, stop] })}>
              <span className="keep-going-head"><strong>{stop.name}</strong>
                <span className="keep-going-time">{busy ? <><span className="spinner" aria-hidden="true"/>{slow ? "Still building…" : "Building…"}</>
                  : <><Icon name="walk" size={14}/>{stop.walkMin} min</>}</span></span>
              <small>{stop.reason}</small>
              <span className="thirds-action">Add to walk</span>
              {buildError === key && <small className="keep-going-error" role="alert">Couldn’t build this walk. Tap to try again.</small>}
            </button>
          </li>; })}</ul>
      : <p>Nothing open fits within 15 minutes of {next.name}. Start with your two stops, or change the second one.</p>}
    {onStartTwo && <button type="button" className="plan-secondary thirds-two" disabled={Boolean(building)} onClick={onStartTwo}>Start with 2 stops</button>}
  </>;
}

// No curated walk near the start (Dorchester, say): say so plainly, then offer to put one together from Google's places
// nearby, clearly marked as not a Routable walk. Too little nearby: hand over to Google Maps rather than invent a walk.
function BuildFromHere({ start, build, onBuild, popular, onOpenWalk }) {
  return <div className="build-here">
    <p>Routable doesn’t have a walk near {start.placeId ? start.name : "you"} yet. Want one put together from places nearby?</p>
    <div className="build-here-intents" role="group" aria-label="What for">
      {INTENTS.map(([id, label]) => <button key={id} type="button" className="chip" aria-pressed={build?.intent === id}
        aria-busy={build?.intent === id && build.status === "building"} disabled={build?.status === "building"} onClick={() => onBuild(id)}>
        {build?.intent === id && build.status === "building" && <span className="spinner" aria-hidden="true"/>}{label}</button>)}
    </div>
    {build?.status === "none" && <p className="build-here-none" role="status">Not enough places nearby to make a walk.{" "}
      <a href={build.mapsLink} target="_blank" rel="noreferrer">Look in Google Maps <Icon name="external" size={13}/></a></p>}
    {build?.status === "error" && <p className="start-here-error" role="alert">Couldn’t reach Google’s places. Try again in a moment.</p>}
    {popular.length > 0 && <>
      <p className="build-here-or">Or one of the walks people like most:</p>
      <ul className="search-empty-walks">{popular.map(walk => <li key={walk.id}>
        <button type="button" className="inline-link" onClick={() => onOpenWalk(walk.id)}>{walk.title}<small>{walk.area}</small></button>
      </li>)}</ul>
    </>}
  </div>;
}

export function RouteList({ walks, selectedId, onOpen, status, filterBar, filtered, onClear, places = [], placesLoading = false, onPickPlace,
  tab = "all", favoriteIds = new Set(), whatNow = null, startSlot = null, hiddenByFilters = 0, onShowHidden, query = "", filterCount = 0, suggestions = [],
  picking = false, availability = null, companyNote = "", listControl = null, scopeBar = null, onExplorePublic, planDay = null, daySlot = null, friendsSlot = null }) {
  // Picking where you are: the search shows places only, so a walk card can't be mistaken for "here".
  const placesOnly = picking && query;
  // searching for something: the planner steps aside, walks answer first and places follow
  const searching = Boolean(query) && !picking;
  const statusOf = id => availability?.get(id);
  // night or a holiday: one line, not a red label on every card. Judged on every walk, not the filtered list,
  // so narrowing a search never turns the same label red.
  const quietClosed = mostlyClosed([...(availability?.keys() ?? [])].map(id => ({ id })), statusOf);
  return <section className="route-list" aria-label="What now and walks">
    {!searching && whatNow}
    {status && <p className="routes-status" role="status">{status}</p>}
    {scopeBar}
    {filterBar}
    {!searching && startSlot}
    {!searching && <PlaceResults places={places} loading={placesLoading} onPick={onPickPlace}/>}

    {!placesOnly && <>
    {friendsSlot}
    {daySlot}
    <div className="list-head">
      <h2 id="more-walks" className="list-title">{tab === "favorites" ? "Favorites" : tab === "friends" ? "Friends’ walks" : "Walks in Boston"} <span>{walks.length} {walks.length === 1 ? "walk" : "walks"}{companyNote && ` · ${companyNote}`}</span></h2>
      {listControl}
    </div>
    {quietClosed && <p className="list-closed-note">{planDay ? "Most places are closed then. Walks you can do then come first." : "Most places are closed right now. Walks you can do now come first."}</p>}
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
            {walk.sharedBy && <span className="route-card-shared">Shared by {walk.sharedBy}</span>}
            {/* only what changes the plan: a stop closing or closed when you'd get there */}
            {["closes-soon", "closed"].includes(availability?.get(walk.id)) && <span className={`route-card-hours is-${availability.get(walk.id)}${quietClosed ? " is-quiet" : ""}`}>
              {availabilityLabel(availability.get(walk.id), planDay)}</span>}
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
    {!walks.length && tab === "friends" && !query && <div className="route-empty search-empty" role="status">
      <p>No shared walks yet. When friends share a walk, it shows up here and on the map.</p>
      <button type="button" className="plan-secondary" onClick={onExplorePublic}>Explore public walks</button>
    </div>}
    {!walks.length && tab === "friends" && query && <p className="route-empty">No friends’ walks match <b>“{query}”</b>.</p>}
    {!walks.length && tab !== "friends" && tab === "favorites" && !filtered && <p className="route-empty">No favorites yet. Open a walk and tap the heart to save it here.</p>}
    {!walks.length && tab !== "friends" && !(tab === "favorites" && !filtered) && (query && !filterCount && !hiddenByFilters
      // a search with no filters on: say what was searched, and offer a way on (never "filters" when there are none)
      ? <div className="route-empty search-empty" role="status">
          <p>{places.length || placesLoading ? <>No walks match <b>“{query}”</b>. The places below may still help.</>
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
    {searching && <PlaceResults places={places} loading={placesLoading} onPick={onPickPlace} limit={3}/>}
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
