"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useResolvedTheme } from "./theme";
import { Count } from "./count";
import { Icon } from "./icons";
import { SpotDot } from "./spot-dot";
import { crossPicture, drawer, DUR, ghost, reducedMotion, restsAt } from "./motion";
import { useArrival } from "./use-arrival";
import { isDraft, joining, joinPin, useThread } from "./use-thread";
import { googleMode } from "../lib/google-maps.mjs";
import { ICON_PATHS, POPULAR_ROUTE_HALOS, lineLooks, routeTheme, placeIconFor, popularMapStops, stopMarker } from "../lib/map-style.mjs";
import { LABEL_ZOOM, MAX_NEW_CELLS, MIN_ZOOM as PLACES_MIN_ZOOM, SETTLE_MS, colorFor, isRealPark, minZoomFor, placesForView } from "../lib/nearby-places.mjs";
import { allClear, anyInView, cardBeside, clamp, clearOf, covered, FILTERS_DONE, FIRST_LEVEL, filtering, fitRoute, framesDraft, messageTop, pathOnScreen, project, roomFor, screenOf, stopKeys, sheetEdge, switchFoot, tileLayout, TURNS, TURNS_FOOT, turnsFoot, unproject, walkCard, zoomAt, NONE } from "./map-math";

const baseURL = "https://basemaps.cartocdn.com/rastertiles/voyager";
const osmURL = "https://tile.openstreetmap.org";
const cartoKey = process.env.NEXT_PUBLIC_CARTO_BASEMAP_KEY?.trim();
const bostonCenter = [42.355, -71.07];

function Tile({ tile, onLoad, onFail }) {
  const [fallback, setFallback] = useState(!cartoKey);

  return <img
    className="tile"
    src={fallback ? `${osmURL}/${tile.path}.png` : `${baseURL}/${tile.path}.png?key=${encodeURIComponent(cartoKey)}`}
    style={{ left: tile.left, top: tile.top, width: tile.size + 0.5, height: tile.size + 0.5 }}
    alt="" draggable={false} onLoad={onLoad}
    onError={event => {
      if (!fallback) setFallback(true);
      else {
        event.currentTarget.style.visibility = "hidden";
        onFail();
      }
    }}
  />;
}

/** A stop's pin. The button is what you touch; its face grows when it's chosen, and its ring comes up behind (styles.css). Once you've been there
 *  it's green, with a check. In what you're planning it joins with the line, at the time `joins`, and fades when `takenOff()` says it's no longer in it. */
function Pin({ stop, number = null, x, y, popular = false, favorite = false, completed = false, selected = false, done = false, theme, joins, takenOff = null, onClick }) {
  const marker = popular && stopMarker(number, { icon: placeIconFor(stop.primaryType, stop.name), done, popular, favorite, completed, theme });
  const el = useRef(null), shown = useRef({ marker, done });
  useLayoutEffect(() => {
    const pin = el.current;
    joinPin(pin, joins);
    return () => { if (takenOff?.()) ghost(pin); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- as it comes and as it goes
  useLayoutEffect(() => {
    const was = shown.current;
    shown.current = { marker, done };
    if (marker && was.marker && was.done !== done) crossPicture(el.current.firstElementChild, was.marker, marker);
  });
  return <button ref={el} type="button" data-map-ui className="pin" onClick={onClick}
    style={{ left: x, top: y, "--stop-ring": lineLooks({ favorite, completed }, routeTheme(theme)).color, ...(marker && { "--x": `${marker.anchor[0]}px`, "--y": `${marker.anchor[1]}px` }) }}
    aria-label={number == null ? stop.name : `Stop ${number}: ${stop.name}`} aria-pressed={number == null ? undefined : selected}>
    {marker ? <img src={marker.url} width={marker.width} height={marker.height} alt="" draggable={false}/> : <span className="pin-face" data-done={done || undefined}>{number != null && <><Count>{number}</Count><Icon name="check" size={13}/></>}</span>}
  </button>;
}

const MARKS = ".pin, .spot, .poi-marker, .route-hit"; // what's on the map as the ground is: pressed it opens, pushed the map goes along

export function BostonMap({ walk, walks, selected, onSelect, activeWalkId, onOpenWalk, onPlaceClick, onMapClick, popularIds, favoriteIds, completedIds, screenPath, stopNow = null, doneStops = 0, skippedStops = NONE, location, following, locationStatus, focusPath = null, focusOf = null, marked = null, anchors = NONE, cardFor = null, picking = false, justMade = null, spots = null, onSpot, onView = null, closer = null }) {
  const element = useRef(null);
  const draft = isDraft(walk) ? walk : null; // the walk you're changing
  const numbered = draft || walk.stops.length ? walk.stops : anchors; // on the list: the places you plan around
  const planned = useMemo(() => draft ?? (numbered === anchors ? { id: "anchors", stops: anchors } : null), [draft, numbered, anchors]);
  const [thread, setThread] = useState(null); // its line, as it's drawn now: null while there's none, or the map would be drawn twice each time the list opens
  useThread(planned, walk, justMade, now => setThread(now?.line || now?.dashes.length > 1 ? now : null));
  const keys = stopKeys(numbered), keysNow = useRef(null), strung = useRef(null); // its pins: as they are from this commit on, and as they were drawn last
  const real = justMade?.id === walk.id ? justMade : null, joins = useMemo(() => planned || real ? joining(strung.current, keys, real, walk) : null, [planned, real]); // eslint-disable-line react-hooks/exhaustive-deps
  keysNow.current = joins && keys;
  useLayoutEffect(() => { strung.current = planned && keys; }, [planned]); // eslint-disable-line react-hooks/exhaustive-deps
  const theme = useResolvedTheme();
  const ROUTE_THEME = routeTheme(theme); // day or night route colors
  const [green, setGreen] = useState(null); // what you've walked of the walk, a line for each leg
  const lastFit = useRef("");
  const browseView = useRef(null);
  const previousActiveWalk = useRef(activeWalkId);
  const pointers = useRef(new Map());
  const moved = useRef(false), touchedAt = useRef([0, 0]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState({ center: walk.stops[0]?.point ?? bostonCenter, zoom: PLACES_MIN_ZOOM - 1 }); // until the walks arrive and are framed: too far out to look for places
  const [loadedTile, setLoadedTile] = useState(false);
  const [failedTile, setFailedTile] = useState(false);

  const sizeNow = () => ({ width: element.current.clientWidth, height: element.current.clientHeight });
  useLayoutEffect(() => { // the sheet gives the map another height: all of it stays where it is on the screen until it's framed anew (as on Google's map)
    const now = sizeNow();
    if (!size.height || (now.width === size.width && now.height === size.height)) return; // the first one is the observer's: set here, the page would be drawn twice each time the map comes
    setSize(now);
    setView(old => zoomAt(old, 0, 0, 0, 0, (size.height - now.height) / 2));
  });
  useEffect(() => { // its first height, and those no step of ours brought: the window's own
    const observer = new ResizeObserver(() => setSize(old => { const now = sizeNow(); return now.width === old.width && now.height === old.height ? old : now; }));
    observer.observe(element.current);
    return () => observer.disconnect();
  }, []);

  const [filtered, setFiltered] = useState(0);
  useEffect(() => {
    const done = () => setFiltered(count => count + 1);
    window.addEventListener(FILTERS_DONE, done);
    return () => window.removeEventListener(FILTERS_DONE, done);
  }, []);
  useEffect(() => {
    const fitKey = walks.map(item => item.id).sort().join("|");
    const path = walks.flatMap(item => item.path);
    if (draft) lastFit.current = fitKey; // framed below
    else if (size.width && path.length && lastFit.current !== fitKey) {
      const listChanged = lastFit.current && !activeWalkId && !previousActiveWalk.current;
      if (listChanged && filtering()) return; // looked at again when they're done
      lastFit.current = fitKey;
      if (!listChanged || !anchors.length && !anyInView(walks, { ...view, ...size }, covered(size.width))) setView(fitRoute(path, size)); // with places to plan around it's at those (below)
    }
  }, [size, walks, filtered]); // eslint-disable-line react-hooks/exhaustive-deps -- only a new list moves the map

  // A stop reached, or taken back; and the card you walk with, up over a stop or down again.
  useArrival(walk, { stopNow, doneStops, skippedStops }, { ready: Boolean(size.width), draw: lines => setGreen(lines.length ? lines : null), go, look() {
    if (following && location) return null; // the map goes where you go
    const foot = turnsFoot();
    return { view: { ...view, ...size }, aim: { ...(glide.current ? aim.current : view), ...size }, roof: foot ? foot + 16 : 0 };
  } });

  // A stretch to frame (the leg you're walking, a stop and the next): fit it into the part of the map the turn banner
  // and the sheet leave clear, like the Google map does.
  const focusKey = focusPath?.map(point => point.join(",")).join("|") ?? "", framedFor = useRef(null);
  useEffect(() => {
    if (!focusPath?.length) framedFor.current = null;
    if (picking || !focusPath?.length || !size.width || !element.current) return;
    const plan = focusOf === "plan"; // the places you plan around: once you've been taken there the map is yours
    if (plan && framedFor.current === focusKey) return;
    // A stretch is framed once. After that the map moves only if something now covers part of it: the turns grown taller
    // (directions arriving, a longer instruction, larger text), a message. Under a raised card it holds still.
    const again = () => { // the map may be gone: a frame can come before React's clean-up
      if (element.current && walkCard.edge >= walkCard.low && !allClear(focusPath.map(glide.current ? screenOf({ ...aim.current, ...size }) : screenNow.current), clearing())) fitFocus();
    };
    // the same stretch, whose directions have come; or places you may be looking at already, close enough to see where they are
    if (plan ? view.zoom >= PLACES_MIN_ZOOM : focusOf && focusOf === framedFor.current) again(); else fitFocus();
    framedFor.current = plan ? focusKey : focusOf;
    if (plan || focusPath.length < 2) return; // or a place found in the search
    const chrome = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(again);
    const watch = () => [document.querySelector(TURNS), element.current?.querySelector(".map-notice")]
      .forEach(el => { if (el) chrome?.observe(el); });
    watch();
    const timers = [setTimeout(() => { again(); watch(); }, 350), setTimeout(() => { again(); watch(); }, 900)];
    return () => { timers.forEach(clearTimeout); chrome?.disconnect(); };
  }, [focusKey, picking, size.width, size.height]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The part of the map that shows, in px from its left and top: right of a wide screen's panel; below the turns; above the sheet, a place's card and a message. */
  function clearing() {
    const box = element.current.getBoundingClientRect(), foot = turnsFoot(), card = cardBeside();
    const { left = 0, bottom } = covered(size.width); // wide screens: the sheet stands beside the map, and the tabs over its foot
    const sheet = left ? box.bottom - bottom : (card ? restsAt(card) : sheetEdge()) ?? box.bottom, message = messageTop(element.current, walkCard.low); // this map's own message: the hidden Log page has another
    return { left, width: size.width, top: foot ? foot - box.top : 0, roof: Math.max(0, (foot ?? 0) - box.top, switchFoot() - box.top), bottom: Math.min(sheet, message) - box.top, sheet: sheet - box.top };
  }
  function fitFocus(path = focusPath) {
    if (!element.current || (cardBeside() && path.length > 1)) return; // beside a place's card the map is yours
    const clear = clearing(), { left } = clear, { width, height } = sizeNow(); // as tall as it is, not as it was last drawn: the editor has just given it another height
    // clear of the turns, as tall as they'll be (or the Map key and buttons at the top right), and of the route key above the sheet
    const top = clear.top ? Math.max(left ? 0 : TURNS_FOOT, clear.top) + 16 : Math.max(64, clear.roof + 20);
    const bottom = Math.min(height, Math.max(top + 120, Math.min(clear.sheet - (left ? 0 : 52), clear.bottom)));
    // 64 px down / 96 px across: a stop marker and its ring stay whole inside the clear band
    const fit = fitRoute(path, { width: width - left, height: bottom - top }, { x: 96, y: 64 });
    const zoom = path.length > 1 ? fit.zoom : LABEL_ZOOM, [x, y] = project(fit.center, zoom);
    hold();
    setView({ zoom, center: unproject([x - left / 2, y + (height / 2 - (top + bottom) / 2)], zoom) });
  }
  const looked = useRef(null);
  useEffect(() => {
    if (!draft) looked.current = null;
    if (!draft || picking || !size.width) return;
    const was = looked.current;
    looked.current = draft;
    if (draft.path.length && framesDraft(was, draft, point => allClear([screenNow.current(point)], { ...clearing(), top: clearing().roof }), Boolean(spots))) fitFocus(draft.path);
  }, [draft, picking, size.width, size.height]); // eslint-disable-line react-hooks/exhaustive-deps
  // Picking a place for your walk: close enough in to see some, about the middle of the map you see.
  useEffect(() => { if (picking) setView(old => zoomAt(old, Math.max(0, LABEL_ZOOM - old.zoom), (covered(size.width).left ?? 0) / 2)); }, [picking]); // eslint-disable-line react-hooks/exhaustive-deps

  // Beside a place's card (roomFor, map-math.js): the map makes room for the walk's pins once, as the card comes; after
  // that only a covered pin moves it.
  const glide = useRef(0), aim = useRef(null), made = useRef(false), screenNow = useRef(null); // aim: the view it's gliding to
  useEffect(() => {
    if (!cardFor) { made.current = false; return; }
    const timer = setTimeout(() => {
      const card = cardBeside(), at = screenNow.current;
      if (!card || !element.current || (following && location)) return; // the map goes where you go
      go(...roomFor(at(cardFor.point), { width: size.width, edge: restsAt(card) - element.current.getBoundingClientRect().top },
        made.current ? [] : numbered.map(stop => at(stop.point))));
      made.current = true;
    }, reducedMotion() ? 0 : 50); // the card sets off first, unless nothing travels
    return () => clearTimeout(timer);
  }, [cardFor]); // eslint-disable-line react-hooks/exhaustive-deps -- only a place chosen moves the map
  useEffect(() => hold, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** The map stops where it is. */
  function hold() {
    cancelAnimationFrame(glide.current);
    glide.current = 0;
  }
  /** The map goes that far by itself, unless a finger takes it. */
  function go(right, down) {
    hold();
    if (!right && !down) return;
    const pan = share => setView(old => zoomAt(old, 0, 0, 0, -right * share, -down * share)), from = performance.now();
    if (reducedMotion()) return pan(1);
    aim.current = zoomAt(view, 0, 0, 0, -right, -down);
    let gone = 0;
    const step = now => {
      const time = clamp((now - from) / DUR.map, 0, 1), at = time < 1 ? drawer(time) : 1;
      pan(at - gone);
      gone = at;
      glide.current = time < 1 ? requestAnimationFrame(step) : 0;
    };
    glide.current = requestAnimationFrame(step);
  }

  useEffect(() => {
    if (following && location) setView(old => ({ ...old, center: location }));
  }, [location, following]);

  useEffect(() => {
    const wasActive = previousActiveWalk.current;
    if (!wasActive && activeWalkId) browseView.current = view;
    if (wasActive && !activeWalkId && browseView.current) {
      setView(browseView.current);
      browseView.current = null;
    }
    previousActiveWalk.current = activeWalkId;
  }, [activeWalkId]);

  useEffect(() => {
    const target = element.current;
    function onWheel(event) {
      const ui = event.target.closest("[data-map-ui]");
      if (ui && !ui.matches(MARKS)) return;
      event.preventDefault();
      const box = target.getBoundingClientRect();
      const change = clamp(-event.deltaY * (event.deltaMode === 1 ? 0.035 : 0.003), -1, 1);
      setView(old => zoomAt(old, change, event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2));
    }
    target.addEventListener("wheel", onWheel, { passive: false });
    return () => target.removeEventListener("wheel", onWheel);
  }, []);

  function onPointerDown(event) {
    const ui = event.target.closest("[data-map-ui]"), mark = Boolean(ui?.matches(MARKS));
    if (event.button !== 0 || ui && !mark) return;
    if (!pointers.current.size) { moved.current = !mark && Boolean(glide.current); touchedAt.current = [event.clientX, event.clientY]; } // stopping the map isn't a tap on it
    pointers.current.set(event.pointerId, [event.clientX, event.clientY]);
    if (!mark) take(event); // on a pin it's the pin's, until it turns out to be a push
  }
  /** From here on it's the map's: wherever the finger goes, and the pin it came down on doesn't open. */
  function take(event) { hold(); event.currentTarget.setPointerCapture(event.pointerId); }

  function onPointerMove(event) {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const next = [event.clientX, event.clientY];
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, next);
    const dx = next[0] - previous[0], dy = next[1] - previous[1];
    const mine = event.currentTarget.hasPointerCapture(event.pointerId), pushed = other || Math.hypot(next[0] - touchedAt.current[0], next[1] - touchedAt.current[1]) > 6; // a finger never stands quite still
    if (pushed) { moved.current = true; if (!mine) take(event); } else if (!mine) return;
    if (!other) {
      setView(old => zoomAt(old, 0, 0, 0, dx, dy));
      return;
    }
    const before = Math.hypot(previous[0] - other[0], previous[1] - other[1]);
    const after = Math.hypot(next[0] - other[0], next[1] - other[1]);
    const box = event.currentTarget.getBoundingClientRect();
    const anchorX = (previous[0] + other[0]) / 2 - box.left - box.width / 2;
    const anchorY = (previous[1] + other[1]) / 2 - box.top - box.height / 2;
    if (before && after) setView(old => zoomAt(old, Math.log2(after / before), anchorX, anchorY, dx / 2, dy / 2));
  }

  function onKeyDown(event) {
    if (event.target !== element.current) return;
    const moves = { ArrowUp: [0, 65], ArrowDown: [0, -65], ArrowLeft: [65, 0], ArrowRight: [-65, 0] };
    const pan = moves[event.key];
    const zoom = event.key === "+" || event.key === "=" ? 1 : event.key === "-" ? -1 : 0;
    if (!pan && !zoom) return;
    event.preventDefault();
    setView(old => zoomAt(old, zoom, 0, 0, ...(pan ?? [0, 0])));
  }

  const { tiles, left, top } = size.width ? tileLayout(view, size) : { tiles: [], left: 0, top: 0 };
  const screen = point => {
    const [x, y] = project(point, view.zoom);
    return [x - left, y - top];
  };
  screenNow.current = screen;
  useImperativeHandle(screenPath, () => path => pathOnScreen(element.current, screenNow.current, path), []);
  const pointsOf = path => path.map(screen).map(point => point.join(",")).join(" ");
  // What a walk is to you: one many have walked, one you've saved, one you've walked. Walked again, it turns green anew.
  const kind = id => ({ popular: Boolean(popularIds?.has(id)), favorite: Boolean(favoriteIds?.has(id)), completed: Boolean(completedIds?.has(id)) && !(id === activeWalkId && stopNow != null) });
  const routes = walks.filter(item => !isDraft(item)).map(item => {
    const is = kind(item.id);
    return { id: item.id, points: pointsOf(thread?.id === item.id ? thread.line : item.path), popular: is.popular, ...lineLooks({ active: item.id === activeWalkId, ...is }, ROUTE_THEME) };
  }).concat(thread?.dashes.length > 1 ? { dashes: pointsOf(thread.dashes), ...lineLooks({ draft: true }, ROUTE_THEME) } : []) // over the other walks, and under the open one: a walk you've saved draws itself over them
    .sort((a, b) => a.z - b.z);
  const overviewStops = draft || walk.stops.length ? [] : popularMapStops(walks, popularIds);
  // Places around you once zoomed in (same data and rules as the Google map's markers); a tap opens the place,
  // which can start a walk from there. Not while a walk is open: its own stops lead then, unless you're picking one for it.
  // Google's places belong on Google's map: when that one has failed (live), this one neither asks for them nor draws them.
  const exploring = googleMode === "mock" && !spots && (!activeWalkId || picking) && Boolean(onPlaceClick) && view.zoom >= PLACES_MIN_ZOOM; // with our own places on the map nothing is searched for
  const [nearby, setNearby] = useState([]);
  useEffect(() => {
    if (!exploring || !size.width) return;
    let stale = false;
    const timer = setTimeout(() => {
      const [north, west] = unproject([left, top], view.zoom), [south, east] = unproject([left + size.width, top + size.height], view.zoom);
      // shortcut: searches every unsearched cell on screen (no "Search this area" here): they're made up (lib/google-mock.mjs)
      placesForView({ north, south, east, west }, view.center, { maxNew: anchors.length ? 0 : MAX_NEW_CELLS }) // framing a place you picked shows what is known, and asks for nothing
        .then(({ places }) => { if (!stale) setNearby(places); }).catch(() => {});
    }, SETTLE_MS);
    return () => { stale = true; clearTimeout(timer); };
  }, [exploring, view, size.width, size.height, left, top, anchors.length]);
  const stopIds = new Set([...walks.flatMap(item => item.stops), ...anchors].map(stop => stop.placeId).filter(Boolean));
  const places = exploring ? nearby.filter(place => place.icon !== "train" && view.zoom >= minZoomFor(place)
    && !(place.icon === "park" && !isRealPark(place)) && !stopIds.has(place.placeId)) : [];
  // What you could add to the walk you're putting together (lib/places-layer.mjs), out of the way of the stops of popular walks.
  const spotted = spots?.length ? clearOf(spots, overviewStops.map(({ stop }) => ({ placeId: stop.placeId, point: stop.point })), view.zoom) : NONE;
  if (marked && ![...places, ...anchors, ...numbered, ...spotted].some(place => place.placeId === marked.placeId)) { // the one you're looking at shows whatever the zoom
    const icon = placeIconFor(marked.type, marked.name);
    places.push({ ...marked, icon, color: colorFor(icon) });
  }
  const gps = location && screen(location);
  // Where the map has come to rest, for whoever says which places are on it.
  const viewed = useRef(onView), tellsView = Boolean(onView);
  viewed.current = onView;
  useEffect(() => {
    if (!tellsView || !size.width) return;
    const timer = setTimeout(() => { if (element.current) { const { left, bottom } = clearing(); viewed.current?.({ ...view, ...size, left, bottom: Math.max(0, size.height - bottom) }); } }, 120);
    return () => clearTimeout(timer);
  }, [tellsView, view, size]); // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(closer, () => at => { if (at) return fitFocus([at]); hold(); setView(old => zoomAt(old, Math.max(FIRST_LEVEL, Math.floor(old.zoom)) + 1 - old.zoom, (covered(size.width).left ?? 0) / 2)); }, [size.width, size.height]); // eslint-disable-line react-hooks/exhaustive-deps

  return <section
    ref={element} className="map" tabIndex={0} aria-label="Interactive Boston map. Use arrow keys to pan and plus or minus to zoom."
    onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
    onPointerUp={event => pointers.current.delete(event.pointerId)}
    onPointerCancel={event => pointers.current.delete(event.pointerId)}
    /* not when a pin hands it over (take) */
    onLostPointerCapture={event => { if (event.target === event.currentTarget) pointers.current.delete(event.pointerId); }}
    /* it was a push; from the keyboard (detail 0) it never is */
    onClickCapture={event => { if (event.detail && moved.current && event.target.closest(MARKS)) { event.preventDefault(); event.stopPropagation(); } }}
    onClick={event => { if (onMapClick && !moved.current && !event.target.closest("[data-map-ui]")) onMapClick(); }}
    onDoubleClick={event => {
      if (moved.current || event.target.closest("[data-map-ui]")) return;
      const rect = element.current.getBoundingClientRect();
      setView(old => zoomAt(old, 1, event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2));
    }}
  >
    <div className="tiles" aria-hidden="true">
      {tiles.map(tile => <Tile key={tile.key} tile={tile} onLoad={() => setLoadedTile(true)} onFail={() => setFailedTile(true)} />)}
    </div>
    <svg className="route-layer" width="100%" height="100%" aria-hidden="true">
      {routes.map(({ id, points, popular, dashes, color, opacity }) => {
        if (dashes) return <g key="dashes" fill="none" strokeOpacity={opacity} strokeLinejoin="round">
          <polyline points={dashes} stroke={ROUTE_THEME.casing} strokeWidth={ROUTE_THEME.casingWeight} strokeLinecap="round"/>
          <polyline className="route-dashes" points={dashes} stroke={color} strokeWidth={ROUTE_THEME.lineWeight} strokeDasharray="4 6"/>
        </g>;
        const boost = popular ? ROUTE_THEME.popularWeightBoost : 0;
        const casingWeight = ROUTE_THEME.casingWeight + boost;
        return <g key={id}>
          {popular && POPULAR_ROUTE_HALOS.map(({ extraWeight, opacity }) => <polyline key={extraWeight}
            points={points} fill="none" stroke={color} strokeOpacity={opacity}
            strokeWidth={casingWeight + extraWeight} strokeLinejoin="round" strokeLinecap="round"/>)}
          <polyline points={points} fill="none" stroke={ROUTE_THEME.casing} strokeOpacity={opacity}
            strokeWidth={casingWeight} strokeLinejoin="round" strokeLinecap="round"/>
          <polyline points={points} fill="none" stroke={color} strokeOpacity={opacity}
            strokeWidth={ROUTE_THEME.lineWeight + boost} strokeLinejoin="round" strokeLinecap="round"/>
          <polyline className="route-hit" data-map-ui points={points} fill="none" stroke="transparent" strokeWidth="24"
            onClick={() => onOpenWalk?.(id)}/>
        </g>;
      })}
      {green && <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        {[[ROUTE_THEME.casing, ROUTE_THEME.casingWeight], [ROUTE_THEME.walked, ROUTE_THEME.lineWeight]].map(([stroke, weight]) => green.map((line, i) => <polyline key={`${stroke} ${i}`}
          points={pointsOf(line)} stroke={stroke} strokeWidth={weight + (popularIds?.has(walk.id) ? ROUTE_THEME.popularWeightBoost : 0)}/>))}
      </g>}
    </svg>
    {gps && <span className="gps" style={{ left: gps[0], top: gps[1] }} title="Your location" />}
    {places.map(place => {
      const [x, y] = screen(place.point);
      if (x < 0 || x > size.width || y < 0 || y > size.height) return null;
      return <button type="button" data-map-ui key={place.placeId} className={place.icon === "park" ? "poi-marker is-park" : "poi-marker"}
        style={{ position: "absolute", left: x, top: y, transform: "translate(-11px,-50%)", "--poi": place.color }} aria-label={place.name} aria-pressed={marked?.placeId === place.placeId}
        onClick={() => onPlaceClick(place.placeId, { name: place.name, point: place.point, primaryType: place.type })}>
        <span className="poi-dot"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={ICON_PATHS[place.icon] ?? ICON_PATHS.place}/></svg></span>
        {view.zoom >= LABEL_ZOOM && <span className="poi-name" style={{ display: "block" }}>{place.name}</span>}
      </button>;
    })}
    {spotted.map(spot => {
      const [x, y] = screen(spot.point);
      return <button type="button" data-map-ui tabIndex={-1} key={spot.placeId} className={spot.named ? "spot is-named" : "spot"} data-group={spot.group}
        style={{ position: "absolute", left: x, top: y, transform: "translate(-22px,-50%)" }} aria-label={spot.name} aria-pressed={marked?.placeId === spot.placeId} onClick={() => onSpot?.(spot)}>
        <span className="spot-dot"><SpotDot spot={spot}/></span><span className="spot-name">{spot.name}</span>
      </button>;
    })}
    {overviewStops.map(({ key, stop, walkId }) => {
      const [x, y] = screen(stop.point);
      if (x < 0 || x > size.width || y < 0 || y > size.height) return null;
      return <Pin {...kind(walkId)} theme={theme} key={key} stop={stop} x={x} y={y} onClick={() => onOpenWalk?.(walkId)}/>;
    })}
    {numbered.map((stop, index) => {
      const [x, y] = screen(stop.point);
      if (x < -24 || x > size.width + 24 || y < -24 || y > size.height + 24) return null; // gone with its ring, not when half of it still shows
      return <Pin {...kind(walk.id)} theme={theme} key={keys[index]} joins={joins?.get(keys[index])} takenOff={() => Boolean(keysNow.current && !keysNow.current.includes(keys[index]))} stop={stop} number={index + 1} x={x} y={y}
        selected={numbered === anchors ? marked?.placeId === stop.placeId : selected === index} done={index < doneStops && !skippedStops.includes(index)}
        onClick={() => numbered === anchors ? onPlaceClick(stop.placeId, { name: stop.name, point: stop.point, primaryType: stop.primaryType }) : onSelect(index)}/>;
    })}
    {(!loadedTile && failedTile || locationStatus) && <div className="map-notice" role="status">{locationStatus || "Map tiles are unavailable. Check your internet connection."}</div>}
    <div className="map-key"><span style={{ background: routes.find(item => item.id === activeWalkId)?.color }}/> Walking route</div>
    <div className="attribution" data-map-ui><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>{cartoKey && <> · <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">© CARTO</a></>}</div>
  </section>;
}
