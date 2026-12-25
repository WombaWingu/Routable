"use client";

// "More walks" list inside the bottom sheet: T line and tag filters, one card per walk.

import { Icon } from "./icons";
import { useEffect, useRef, useState } from "react";
import { Count } from "./count";
import { fetchPlacePhoto } from "../lib/place-profile.mjs";
import { AreaArt, PlaceArt } from "./boston-art";
import { GoogleCredit } from "./photo-credit";
import { CARD_PHOTOS_MAX } from "../lib/api-budget.mjs";
import { MIN_GOOGLE_CHARS } from "../lib/place-search.mjs";
import { sketchRoute } from "../lib/route-sketch.mjs";
import { perPersonCost } from "../lib/routes.mjs";
import { availabilityLabel, clockWords, mostlyClosed } from "../lib/availability.mjs";
import { eventTimeLabel } from "../lib/my-events.mjs";
import { analytics } from "../lib/analytics.mjs";
import { EarlyPicker, LikesRow, NothingFits, OutingPickers, PickedHead, ShutStop, Swap } from "./outing";
import { useOnScreen } from "./usage";
import { useNeverShorter } from "./never-shorter";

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

export const capitalize = text => text && text[0].toUpperCase() + text.slice(1);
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
  // the neighborhood first: in a list of 54, where it is is how people scan
  return [walk.area, duration(walk.durationMin), costLabel(walk.cost, walk.costNote), done].filter(Boolean).join(" · ");
}

// Places whose name matches the search: our walks' stops first, then Google's. Tapping one opens its place card.
// limit: under the walks while searching, a few places and a "More places", so the walks stay the answer
// While Google's are on their way two grey rows keep their room, so nothing moves under a finger.
function PlaceResults({ places, loading, onPick, limit = Infinity }) {
  const [all, setAll] = useState(false), box = useNeverShorter();
  if (!places.length && !loading) return null;
  const shown = all ? places : places.slice(0, limit), coming = loading ? Math.min(2, limit - shown.length) : 0;
  return <section ref={box} className="place-results" aria-labelledby="place-results-title">
    <h2 id="place-results-title">Places</h2>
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
      {Array.from({ length: coming }, (_, i) => <li key={i} className="place-coming" aria-hidden="true"><div>
        <span className="place-result-icon"/><span className="place-result-text"><strong>&nbsp;</strong><small>&nbsp;</small></span></div></li>)}
    </ul>
    <GoogleCredit results={shown}/>
    {shown.length < places.length && <button type="button" className="inline-link place-results-more" onClick={() => setAll(true)}>More places</button>}
  </section>;
}

// "What now?": the screen's first question, answered from where you are or a place you name. Near me leads; when
// location fails, Pick a place takes the fill (same spots, only the fills swap) and one line says why.
export function WhatNow({ locating, problem, locationOff, company, onCompany, onNearMe, onPickPlace, next = [], onOpenNext, picks = [], onOpenPick = null, onHidePick = null, forYou = null, quiet = false }) {
  const showsPicks = picks.length > 0 && Boolean(onOpenPick);
  // usage data: the Right now row and Next up were on screen, once per app open
  const picksBox = useRef(null), nextBox = useRef(null);
  const picksShown = useOnScreen(picksBox, via => analytics.trackOnce("suggestions_shown", { surface: "right_now", count: picks.length, via }, "suggestions_shown:right_now"), showsPicks);
  const NEXT_UP = { prompt: "next_up", where: "list" };
  const nextShown = useOnScreen(nextBox, () => analytics.trackOnce("prompt_shown", NEXT_UP, "prompt_shown:next_up"), next.length > 0);
  return <section className="what-now" aria-labelledby="what-now-title">
    {/* walks you picked a day for, soonest first: today's leads, the rest wait quietly below it */}
    {next.length > 0 && <section ref={nextBox} className="next-up" aria-labelledby="next-up-title">
      <p className="next-up-title" id="next-up-title">Next up</p>
      <ul>{next.map(item => <li key={item.walkId}>
        <button type="button" className={item.today ? "today-walk" : "today-walk later"} onClick={() => { nextShown(); analytics.track("prompt_acted", NEXT_UP); onOpenNext(item.walkId); }}>
          <span className="today-walk-sketch" aria-hidden="true"><RouteSketch walk={item.walk}/></span>
          <span><small>{item.label}{item.time ? `, around ${item.time}` : ""}</small><strong>{item.walk.title}</strong></span>
          <Icon name="chevronRight" size={18}/>
        </button>
      </li>)}</ul>
    </section>}
    {/* who you're with sits on the heading's line: one compact picker, still answered before Near me / Pick a place */}
    <div className="what-now-head">
      <h1 id="what-now-title" tabIndex={-1}>Find a walk</h1>
      <CompanyPicker company={company} onCompany={onCompany}/>
    </div>
    <div className="what-now-actions">
      <button type="button" className={locationOff ? "what-now-secondary" : "what-now-primary"} disabled={locating} aria-busy={locating}
        onClick={onNearMe}>
        {locating ? <><span className="spinner" aria-hidden="true"/>Finding you…</> : <><Icon name="walk" size={18}/>Near me</>}
      </button>
      <button type="button" className={locationOff ? "what-now-primary" : "what-now-secondary"} onClick={onPickPlace}>
        <Icon name="arrive" size={18}/>Pick a place</button>
    </div>
    {problem && <p className="what-now-problem" role="alert">{problem}</p>}
    {/* no plan yet: three walks that fit now, you and who you're with, each with the reason it's here. forYou: the
        founder's algorithm picked them (PickedHead's own props) */}
    {(forYou || showsPicks) && <div className="right-now">
      {forYou ? <PickedHead {...forYou}/> : <p className="right-now-title" id="right-now-title">Right now</p>}
      {forYou && !showsPicks && <p className="picked-none" role="status">None of our walks have that. Try another, or start from where you are with Near me.</p>}
      {showsPicks && <Swap set={forYou && picks.map(pick => pick.walk.id).join()}><ul ref={picksBox} className="right-now-list" aria-labelledby="right-now-title">{picks.map(pick => <li key={pick.walk.id}>
        <button type="button" data-walk={pick.walk.id} onClick={() => { picksShown(); onOpenPick(pick.walk.id); }}>
          <CardPhoto walk={pick.walk} drawn={Boolean(forYou)} quiet={quiet}/>{/* the same first-stop photo as the walk's card below: cached, not a second call */}
          <small>{pick.label}</small><strong data-walk-title="">{pick.walk.title}</strong><span>{pick.reason}</span>{pick.hours && <span className="pick-hours">{pick.hours}</span>}
        </button>
        {onHidePick && <button type="button" className="right-now-hide" aria-label={`Not for me: hide ${pick.walk.title}`} onClick={() => { picksShown(); onHidePick(pick.walk.id); document.getElementById("right-now-title")?.focus({ preventScroll: true }); /* this button goes with its card */ }}>
          <Icon name="close" size={16}/></button>}
      </li>)}</ul></Swap>}
    </div>}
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

// One stop's square: a drawing of that kind of place. No Google photo: these change with every start you try, and each
// would be a billed call.
const StopThumb = ({ stop }) => <span className="keep-going-thumb"><PlaceArt place={stop}/></span>;

export const routeKey = route => route.stops.map(stop => stop.placeId).join();

// "Start here": routes from your location or a place you picked (Start here on its card). Same look as "Keep going".
// building: the key of the suggestion being built; its card says so (and "Still building…" after 6 s), the others wait.
const COMPANY = [["solo", "Solo"], ["date", "Date"], ["friends", "Friends"], ["family", "Family"]];

// Who you're with, in one chip: it ranks the walks and words the prompts, so it never needs four buttons of room.
// A native select: one tap opens the system list on a phone, and screen readers already know it.
function CompanyPicker({ company, onCompany }) {
  if (!onCompany) return null;
  return <label className={`chip company-picker${company ? " is-set" : ""}`}>
    <Icon name="walk" size={16}/>
    <select aria-label="Walking with" value={company ?? ""} onChange={event => onCompany(event.target.value || null)}>
      <option value="">Walking with…</option>
      {COMPANY.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
    <Icon name="chevronDown" size={14}/>
  </label>;
}

const INTENTS = [["eat", "Eat"], ["hang", "Hang out"], ["explore", "Explore"]];

// A stop you already know, with the number it keeps on the map and in the walk (the start's own is beside the title).
function AnchorRow({ number, name, detail = null, onRemove = null, label }) {
  return <li className="anchor-row">
    <span className="anchor-badge" aria-hidden="true">{number}</span>
    <span className="anchor-text"><strong>{name}</strong>{detail && <small>{detail}</small>}</span>
    {onRemove && <button type="button" className="start-here-clear" aria-label={label} onClick={onRemove}><Icon name="close" size={16}/></button>}
  </li>;
}

/** What a walk put together from our own list says of itself, on its card and on its page. */
export const NOT_WALKED = "Put together from places nearby. We haven’t walked it.";
const NOT_WALKED_ANY = "They’re put together from places nearby. We haven’t walked them."; // said once when it's true of all of them

// looking: a place you just picked has its number and its name already; Google is still being asked where it is.
// gathering: our own list of places is on its way, and there may be more to offer with it. onRetry: it couldn't be had and there's nothing
// to offer without it, which isn't the same as knowing of nothing.
// aim: { event, buffer, onBuffer }: these walks end at that event's door, in time (lib/around-event.mjs).
export function StartHere({ start, aim = null, looking = false, gathering = false, onRetry = null, routes, lead = null, note = null, error, onClear, onPick, building = null, buildError = null, company = null, onCompany,
  popular = [], onOpenWalk, next = null, nextMin = null, onAddNext, onRemoveNext, thirds = [], onStartTwo, build = null, onBuild, surface = "near_me", fit = null, fromMap = null, onPickOnMap = null }) {
  const [slow, setSlow] = useState(false);
  // usage data: the walks offered from this start (Near me, Pick a place), whichever list shows, once per start and app
  // open; every one of them opens as a suggestion (review M2)
  const box = useRef(null), waits = looking || gathering, offered = waits ? 0 : next ? thirds.length : routes.length || popular.length;
  const shownKey = `suggestions_shown:${surface}:${start?.placeId ?? start?.point}:${next?.placeId ?? ""}`;
  const shown = useOnScreen(box, via => analytics.trackOnce("suggestions_shown", { surface, count: Math.min(offered, 50), via }, shownKey),
    Boolean(start) && offered > 0 && shownKey);
  useEffect(() => {
    setSlow(false);
    if (!building) return;
    const timer = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(timer);
  }, [building]);
  const allListed = routes.length > 1 && routes.every(route => route.fromList);
  if (!start) return null; // until a start is picked, "What now?" above asks for one
  return <section ref={box} className="keep-going start-here" aria-labelledby="start-here-title">
    <div className="start-here-head">
      {/* a place you picked is stop 1 from this moment, here and on the map; where you're standing is no stop */}
      <h3 id="start-here-title" tabIndex={-1}>{start.placeId && <span className="anchor-badge" aria-hidden="true">1</span>}<span>{aim ? `Before ${aim.event.name}` : `Walks from ${start.name}`}</span></h3>
      <button type="button" className="start-here-clear" aria-label="Clear starting point" onClick={onClear}><Icon name="close" size={16}/></button>
    </div>
    {error && <p className="start-here-error" role="alert">{error}</p>}
    {note && <p className="day-note">{note}</p>}
    {aim && <p className="day-note">{eventTimeLabel({ startsAt: aim.event.startsAt })} at {aim.event.venueName}</p>}
    {/* Known stops first. B is optional: one place is enough to start, and a second known place makes the third pick
        fit the whole outing. Nothing here ever swaps a place you chose. */}
    {next && <ol className="anchors" aria-label="Your next stop">
      <AnchorRow number={start.placeId ? 2 : 1} name={next.name} detail={nextMin ? `${nextMin} min walk from ${start.placeId ? "stop 1" : "you"}` : looking ? "\u00a0" : null}
        onRemove={onRemoveNext} label={`Remove ${next.name}`}/>
    </ol>}
    {fit?.shut && <ShutStop shut={fit.shut} onSwap={fit.onSwap}/>}
    {(!next && onAddNext || onPickOnMap) && <div className="add-anchors">
      {!next && onAddNext && <button type="button" className="add-anchor" disabled={looking} onClick={onAddNext} aria-label="Add a place you already know">
        <Icon name="plus" size={16}/>{onPickOnMap ? "Add a place" : "Add a place you already know"}</button>}
      {/* as good a way on as the walks below: look around and choose for yourself */}
      {onPickOnMap && <button type="button" className="add-anchor to-map" disabled={looking} onClick={onPickOnMap}><Icon name="layers" size={16}/>Pick on the map</button>}
    </div>}
    {fit && <OutingPickers today={fit.today} limits={fit.limits} onToday={fit.onToday}>{aim && <EarlyPicker value={aim.buffer} onChange={aim.onBuffer}/>}</OutingPickers>}
    {fit?.today.budget != null && <p className="outing-note">Costs here are rough figures for each person, so check before you go.</p>}
    {next && <h4 className="thirds-title" id="thirds-title" tabIndex={-1}>A third stop</h4>}
    <Swap busy={fit?.busy || waits} set={waits ? "looking" : onRetry ? "unreached" : next ? `2:${thirds.map(stop => stop.placeId)}` : routes.map(routeKey).join("|") || "none"}>
    {waits ? <><p key={next ? "looking" : "line"} className="what-now-line is-looking" role="status">Looking…</p></>
    : onRetry ? <p key="unreached" className="start-here-error" role="alert">Couldn’t load the places nearby. Check your connection. <button type="button" className="inline-link" onClick={onRetry}>Try again</button></p>
    : next ? <ThirdStops thirds={thirds} next={next} onPick={route => { shown(); onPick(route); }} building={building} buildError={buildError} slow={slow}
        onStartTwo={start.placeId ? onStartTwo : null}/>
    : routes.length
      ? <><p key="line" className="what-now-line" role={fit ? "status" : undefined}>{fit ? <>{lead && `${lead}. `}{aim ? `${["One walk gets", "Two walks get", "Three walks get"][routes.length - 1]} you to the door by ${clockWords(new Date(routes[0].thereAt))}` : ["One walk fits", "Two walks fit", "Three walks fit"][routes.length - 1]}<span className="sr-only">: {routes.map(route => aim ? `from ${route.stops[0].name}` : `to ${route.stops.at(-1).name}`).join(", ")}</span>.</>
          : lead ? `${lead}.` : ""} {aim ? "Tap one to see it." : "Tap one to start it."}{allListed && ` ${NOT_WALKED_ANY}`}</p>
        <ul>
          {routes.map(route => { const key = routeKey(route); const busy = building === key; return <li key={key}>
            <button type="button" className={busy ? "is-building" : ""} aria-busy={busy} disabled={Boolean(building) && !busy}
              onClick={() => { if (!busy) { shown(); onPick(route); } }}>
              {/* Photos first: you choose by what the places look like. The start is the same for every suggestion, so it
                  gets no photo when it's a picked place; from your location every stop is new. Minutes match the walk. */}
              <span className="keep-going-head">
                <strong>{aim ? `${clockWords(new Date(route.leaveAt))} at ${route.stops[0].name}` : `To ${route.stops.at(-1)?.name}`}</strong>
                <span className="keep-going-time">{busy
                  ? <><span className="spinner" aria-hidden="true"/>{slow ? "Still building…" : "Building…"}</>
                  : <><Icon name="walk" size={14}/>{start.placeId || aim ? route.walkMin : Math.max(1, route.walkMin - (route.stops[0]?.walkMin ?? 0))} min</>}</span>
              </span>
              <span className="keep-going-photos">{route.stops.map((stop, index) => <span key={stop.placeId} className="keep-going-stop">
                <StopThumb stop={stop}/>
                <small><b>{index + (start.placeId ? 2 : 1)}</b><span>{stop.name}{stop.say && <em>{stop.say}</em>}</span></small>
              </span>)}</span>
              {route.why && <span className="route-why">
                <small>{capitalize(duration(route.durationMin))}{aim ? ` in all · ${route.toEnd} min to the door from the last stop` : <>{start.placeId ? " in all · next" : " · first"} stop {Math.max(1, route.stops[0].walkMin)} min away</>}</small>
                <strong>{route.why}</strong>
                {route.fromList && !allListed && <small>{NOT_WALKED}</small>}
                {route.check && <small>{route.check}</small>}
              </span>}
              {busy && <span className="sr-only" role="status">{slow ? "Still building your walk" : "Building your walk"}</span>}
              {buildError === key && <small className="keep-going-error" role="alert">Couldn’t build this walk. Tap to try again.</small>}
            </button>
          </li>; })}
        </ul></>
      : fit?.help ? <NothingFits help={fit.help} name={start.placeId ? start.name : "you"} onToday={fit.onToday}/>
      : aim ? <p key="line" className="what-now-line" role="status">{aim.tight ? `There’s too little time for a stop before it${aim.buffer ? ", if you’re to be there that early" : ""}.` : `We don’t know of anything near ${start.name} that fits before it.`}</p>
      : <><p key="line" className="what-now-line" role="status">There’s no ontheway walk near {start.placeId ? start.name : "you"} yet. Want one put together from places nearby?</p>
        <BuildFromHere build={build} onBuild={onBuild} popular={popular} onOpenWalk={id => { shown(); onOpenWalk(id); }}/></>}
    </Swap>
    {fit && offered > 0 && <LikesRow saved={fit.saved} onOpen={fit.onLikes}/>}
    {fromMap}
  </section>;
}

// Third-stop choices after A and B: three different kinds of place, each with how far it is from B and why it fits.
function ThirdStops({ thirds, next, onPick, building, buildError, slow, onStartTwo }) {
  return <>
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
      : <p>Nothing open fits within 15 minutes of {next.name}. {onStartTwo ? "Start with your two stops, or change the second one." : "Remove it and try another place."}</p>}
    {onStartTwo && <button type="button" className="plan-secondary thirds-two" disabled={Boolean(building)} onClick={onStartTwo}>Start with 2 stops</button>}
  </>;
}

// No curated walk near the start (Dorchester, say): say so plainly, then offer to put one together from Google's places
// nearby, clearly marked as not a Routable walk. Too little nearby: hand over to Google Maps rather than invent a walk.
function BuildFromHere({ build, onBuild, popular, onOpenWalk }) {
  return <div className="build-here">
    <div className="build-here-intents" role="group" aria-label="What for">
      {INTENTS.map(([id, label]) => <button key={id} type="button" className="chip" aria-pressed={build?.intent === id}
        aria-busy={build?.intent === id && build.status === "building"} disabled={build?.status === "building"} onClick={() => onBuild(id)}>
        {build?.intent === id && build.status === "building" && <span className="spinner" aria-hidden="true"/>}{label}</button>)}
    </div>
    {build?.status === "none" && <p className="build-here-none" role="status">Not enough places nearby to make a walk.{" "}
      <a href={build.mapsLink} target="_blank" rel="noreferrer">Look in Google Maps <Icon name="external" size={13}/></a></p>}
    {build?.status === "error" && <p className="start-here-error" role="alert">Couldn’t reach Google’s places. Try again in a moment.</p>}
    {popular.length > 0 && <>
      <p className="build-here-or">Or one of these walks:</p>
      <ul className="search-empty-walks">{popular.map(walk => <li key={walk.id}>
        <button type="button" className="inline-link" onClick={() => onOpenWalk(walk.id)}>{walk.title}<small>{walk.area}</small></button>
      </li>)}</ul>
    </>}
  </div>;
}

export function RouteList({ walks, selectedId, onOpen, status, filterBar, filtered, onClear, places = [], placesLoading = false, onPickPlace,
  tab = "all", favoriteIds = new Set(), whatNow = null, startSlot = null, hiddenByFilters = 0, onShowHidden, query = "", filterCount = 0, suggestions = [],
  picking = false, availability = null, companyNote = "", listControl = null, scopeBar = null, onExplorePublic, planDay = null, daySlot = null, friendsSlot = null, notice = null, linkLine = "", holdPhotos = false }) {
  // Picking where you are: the search shows places only, so a walk card can't be mistaken for "here".
  const placesOnly = picking && query;
  // searching for something: the planner steps aside, walks answer first and places follow
  const searching = Boolean(query) && !picking;
  const statusOf = id => availability?.get(id);
  const loading = Boolean(status) && !walks.length; // the status line says so; "0 walks" or "No favorites yet" wouldn't be true
  // night or a holiday: one line, not a red label on every card. Judged on every walk, not the filtered list,
  // so narrowing a search never turns the same label red.
  const quietClosed = mostlyClosed([...(availability?.keys() ?? [])].map(id => ({ id })), statusOf);
  // usage data: the walks themselves ("Walks in Boston" and its cards, not the planner above them) were on screen, once per
  // app open, when they have loaded (review S-2)
  const listBox = useRef(null);
  const browsed = useOnScreen(listBox, () => analytics.trackOnce("walks_browsed", { surface: "list", result_count: walks.length, filters_on: filterCount > 0 }, "walks_browsed:list"), !status, { anyCard: true });   // any card: people scroll past the first (QA C1)
  return <section className="route-list" aria-label="What now and walks">
    {/* what just happened comes first: lower down, the tab bar covers it on a phone */}
    {notice && <p className={`plan-notice ${notice.failed ? "is-failed" : ""}`} role={notice.failed ? "alert" : "status"}>{!notice.failed && <Icon name="check" size={16}/>}{notice.text}</p>}
    {linkLine && <p className="routes-status" role="status">{linkLine}</p>}
    {!searching && whatNow}
    {status && <p className="routes-status" role="status">{status}</p>}
    <div className="list-search">
    {scopeBar}
    {filterBar}
    {!searching && startSlot}
    <span className="sr-only" role="status">{placesLoading ? "Searching places" : ""}</span>
    {!searching && <PlaceResults places={places} loading={placesLoading} onPick={onPickPlace}/>}
    {placesOnly && !places.length && !placesLoading && query.trim().length >= MIN_GOOGLE_CHARS && <div className="route-empty search-empty" role="status">
      <p>No places match <b>“{query}”</b>. Try a street or a landmark nearby.</p></div>}

    {!placesOnly && <>
    {friendsSlot}
    <div className="list-head">
      <h2 id="more-walks" className="list-title" tabIndex={-1}>{tab === "favorites" ? "Favorites" : tab === "friends" ? "Friends’ walks" : "Walks in Boston"} {!loading && <span><Count>{`${walks.length} ${walks.length === 1 ? "walk" : "walks"}${companyNote && ` · ${companyNote}`}`}</Count></span>}</h2>
      {listControl}
    </div>
    {/* under the Day picker it answers to: the start time and what the hours mean on another day, and that day's events */}
    {daySlot}
    {quietClosed && <p className="list-closed-note">{planDay ? "Most places are closed then. Walks you can do then come first." : "Most places are closed right now. Walks you can do now come first."}</p>}
    <ul ref={listBox} className="route-cards">
      {walks.map(walk => {
        return <li key={walk.id}>
          <button type="button" className="route-card" data-walk={walk.id} aria-pressed={walk.id === selectedId} onClick={() => { browsed(); onOpen(walk.id); }}>
            <CardPhoto walk={walk} favorite={favoriteIds.has(walk.id)} quiet={holdPhotos}/>
            <span className="route-card-body">
            <span className="route-card-title"><span data-walk-title="">{walk.title}</span>
              {favoriteIds.has(walk.id) && <svg className="route-card-heart" width="15" height="15" viewBox="0 0 24 24" aria-label="Favorite">
                <path d="M12 20.5s-7.5-4.6-7.5-10.6A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 7.5 2.8c0 6-7.5 10.6-7.5 10.6z" fill="currentColor"/></svg>}
            </span>
            <span className="route-card-meta">{summary(walk)}</span>
            {walk.sharedBy && <span className="route-card-shared">Shared by {walk.sharedBy}</span>}
            {/* only what changes the plan: a stop closing or closed when you'd get there */}
            {/* at night most walks are closed: the one sentence above says so, and 48 cards repeating it would read as a list of failures */}
            {(availability?.get(walk.id) === "closes-soon" || (availability?.get(walk.id) === "closed" && !quietClosed)) && <span className={`route-card-hours is-${availability.get(walk.id)}${quietClosed ? " is-quiet" : ""}`}>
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
    {!walks.length && tab === "friends" && query && <div className="route-empty search-empty"><p>No friends’ walks match <b>“{query}”</b>.</p></div>}
    {!walks.length && !loading && tab === "favorites" && !filtered && <p className="route-empty">No favorites yet. Open a walk and tap the heart to save it here.</p>}
    {!walks.length && !loading && tab !== "friends" && !(tab === "favorites" && !filtered) && (query && !filterCount && !hiddenByFilters
      // a search with no filters on: say what was searched, and offer a way on (never "filters" when there are none)
      ? <div className="route-empty search-empty" role="status">
          <p>{places.length || placesLoading ? <>No walks match <b>“{query}”</b>. The places below may still help.</>
            : <>No walks or places match <b>“{query}”</b>.</>}</p>
          <button type="button" className="plan-secondary" onClick={onClear}>Clear search</button>
          {suggestions.length > 0 && <>
            <h3>Walks to try instead</h3>
            <ul className="search-empty-walks">{suggestions.map(walk => <li key={walk.id}>
              <button type="button" className="inline-link" onClick={() => onOpen(walk.id)}>{walk.title}<small>{walk.area}</small></button>
            </li>)}</ul>
          </>}
        </div>
      : !hiddenByFilters && <p className="route-empty">{filtered ? "No walks match these filters." : "No walks yet."}
          {filtered && <button type="button" className="cancel" onClick={onClear}>Clear filters</button>}</p>)}
    {searching && <PlaceResults places={places} loading={placesLoading} onPick={onPickPlace} limit={3}/>}
    </>}
    </div>
  </section>;
}

const sketches = new WeakMap(); // worked out once for each walk: its card is built anew every time the list comes back
// The walk's shape on a small square (a drawing, not a map: 40 cards would mean 40 Google maps).
export function RouteSketch({ walk, favorite }) {
  if (!sketches.has(walk)) sketches.set(walk, sketchRoute(walk.path, walk.stops ?? []));
  const sketch = sketches.get(walk);
  return <svg className={`route-sketch${favorite ? " is-favorite" : ""}`} viewBox="0 0 72 72" aria-hidden="true">
    {sketch && <>
      <path d={sketch.d} className="route-sketch-casing"/>
      <path d={sketch.d} className="route-sketch-line"/>
      {sketch.stops.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.6" className="route-sketch-stop"/>)}
    </>}
  </svg>;
}

// Logged excursions show a photo the user uploaded. Premade walks show their first stop's Google photo: one per card,
// loaded only when the card nears the screen (each one is billed). The route drawing keeps its place: the photo fades in
// over it, once, and is simply there when you come back to the list.
const cardCovers = new Map(); // this page load: the places whose photo a card has asked for (CARD_PHOTOS_MAX), and those it has shown
/** Whether a card may ask Google for this place's photo: yes if one already has (cached), or the allowance isn't spent. */
function claimCover(placeId) {
  if (cardCovers.has(placeId)) return true;
  if (cardCovers.size >= CARD_PHOTOS_MAX) return false;
  cardCovers.set(placeId, null);
  return true;
}
// quiet: someone is choosing what they like, and no choice may cost a call. A photo already shown stays, the rest wait.
// drawn: until there is a photo, the walk's neighborhood as a drawing instead of its route.
function CardPhoto({ walk, favorite, drawn = false, quiet = false }) {
  const box = useRef(null);
  const userExcursion = walk.category === "Logged excursion" || String(walk.id).startsWith("logged:");
  const coverId = (walk.stops ?? []).find(stop => stop.placeId)?.placeId ?? null;
  const photoPaths = walk.photoPaths ?? [];
  const key = userExcursion ? `uploaded:${walk.activityId ?? ""}:${photoPaths.join(",")}` : coverId;
  const known = (!userExcursion && cardCovers.get(coverId)) || null; // shown before: no wait, no fade
  const [photo, setPhoto] = useState(known), [ready, setReady] = useState(Boolean(known));

  useEffect(() => {
    setPhoto(known);
    setReady(Boolean(known));
    if (known || quiet || (userExcursion ? !photoPaths.length && !walk.activityId : !coverId) || !box.current) return;
    let active = true;
    const observer = new IntersectionObserver(async entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      if (!userExcursion) {
        if (!claimCover(coverId)) return; // past the cap: its sketch stays
        fetchPlacePhoto(coverId).then(found => { if (active && found) setPhoto(found); }).catch(() => {});
        return;
      }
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
    }, { rootMargin: "200px" });
    observer.observe(box.current);
    return () => { active = false; observer.disconnect(); };
  }, [key, userExcursion, quiet]);

  return <span className="route-card-media" ref={box}>
    {drawn ? <AreaArt area={walk.area} className="route-sketch"/> : <RouteSketch walk={walk} favorite={favorite}/>}
    {photo && <>
      {/* no referrerPolicy: Google checks the referrer against the key's website restrictions */}
      <img className="route-card-photo" data-ready={ready || undefined} src={photo.src} alt="" loading="lazy" onError={() => setPhoto(null)}
        onLoad={() => { setReady(true); if (!userExcursion) cardCovers.set(coverId, photo); }}/>
      {/* visible credit (Google requires it), but kept out of the card's name so a screen reader hears the walk first */}
      {photo.author && <span className="route-card-credit" aria-hidden="true">{photo.author.name}</span>}
    </>}
  </span>;
}
