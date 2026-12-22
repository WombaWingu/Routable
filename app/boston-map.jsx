"use client";

import { useEffect, useRef, useState } from "react";
import { useResolvedTheme } from "./theme";
import { restsAt } from "./motion";
import { ICON_PATHS, POPULAR_ROUTE_HALOS, routeTheme, placeIconFor, popularMapStops, stopMarker } from "../lib/map-style.mjs";
import { LABEL_ZOOM, MAX_NEW_CELLS, MIN_ZOOM as PLACES_MIN_ZOOM, SETTLE_MS, isRealPark, minZoomFor, placesForView } from "../lib/nearby-places.mjs";
import { anyInView, clamp, covered, FILTERS_DONE, filtering, fitRoute, MAX_ZOOM, MIN_ZOOM, project, tileLayout, unproject } from "./map-math";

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

function PopularPin({ stop, number = null, x, y, selected = false, done = false, theme, onClick }) {
  const marker = stopMarker(number, { icon: placeIconFor(stop.primaryType, stop.name), selected, done, popular: true, theme });
  return <button type="button" data-map-ui className={`pin popular-pin${selected ? " selected" : ""}`}
    style={{ left: x, top: y, width: marker.width, height: marker.height, transform: `translate(-${marker.anchor[0]}px, -${marker.anchor[1]}px)` }}
    onClick={onClick} aria-label={number == null ? stop.name : `Stop ${number}: ${stop.name}`}
    aria-pressed={number == null ? undefined : selected}>
    <img src={marker.url} width={marker.width} height={marker.height} alt="" draggable={false}/>
  </button>;
}

export function BostonMap({ walk, walks, selected, onSelect, activeWalkId, onOpenWalk, onPlaceClick, popularIds, doneStops = 0, skippedStops = [], location, following, locationStatus, focusPath = null, marked = null, anchors = [], justMade = null }) {
  const element = useRef(null);
  const theme = useResolvedTheme();
  const ROUTE_THEME = routeTheme(theme); // day or night route colors
  const lastFit = useRef("");
  const browseView = useRef(null);
  const previousActiveWalk = useRef(activeWalkId);
  const pointers = useRef(new Map());
  const moved = useRef(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState({ center: walk.stops[0]?.point ?? bostonCenter, zoom: PLACES_MIN_ZOOM - 1 }); // until the walks arrive and are framed: too far out to look for places
  const [loadedTile, setLoadedTile] = useState(false);
  const [failedTile, setFailedTile] = useState(false);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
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
    if (size.width && path.length && lastFit.current !== fitKey) {
      const listChanged = lastFit.current && !activeWalkId && !previousActiveWalk.current;
      if (listChanged && filtering()) return; // looked at again when they're done
      lastFit.current = fitKey;
      if (!listChanged || !anyInView(walks, { ...view, ...size }, covered(size.width))) setView(fitRoute(path, size));
    }
  }, [size, walks, filtered]); // eslint-disable-line react-hooks/exhaustive-deps -- only a new list moves the map

  // A stretch to frame (the leg you're walking, a stop and the next): fit it into the part of the map the turn banner
  // and the sheet leave clear, like the Google map does.
  const focusKey = focusPath?.map(point => point.join(",")).join("|") ?? "";
  useEffect(() => {
    if (!focusPath?.length || !size.width || !element.current) return;
    // the banner mounts a beat after the leg starts (its directions load): frame now, and again once it's there
    fitFocus();
    // and whenever the banner or sheet changes height (directions arriving, a longer instruction, larger text)
    const chrome = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => fitFocus());
    const watch = () => [document.querySelector(".nav-banner"), document.querySelector(".bottom-sheet"), element.current?.querySelector(".map-notice")]
      .forEach(el => { if (el) chrome?.observe(el); });
    watch();
    const timers = [setTimeout(() => { fitFocus(); watch(); }, 350), setTimeout(() => { fitFocus(); watch(); }, 900)];
    return () => { timers.forEach(clearTimeout); chrome?.disconnect(); };
  }, [focusKey, size.width, size.height]); // eslint-disable-line react-hooks/exhaustive-deps
  function fitFocus() {
    if (!element.current) return;
    const box = element.current.getBoundingClientRect();
    const banner = document.querySelector(".nav-banner")?.getBoundingClientRect();
    // the location / tiles notice floats above the sheet: frame above it too, so it never covers the leg
    const noticeTop = element.current.querySelector(".map-notice")?.getBoundingClientRect().top ?? Infinity; // this map's own: the hidden Log page has another
    const sheet = document.querySelector(".bottom-sheet"), beside = sheet && sheet.offsetWidth < box.width * .8; // wide screens: a panel at the side covers no band
    const sheetTop = Math.min(beside ? box.bottom : restsAt(sheet) ?? box.bottom, noticeTop + 52);
    // clear of the banner (or the Map key and buttons at the top right), and of the route key above the sheet
    const top = banner ? Math.max(12, banner.bottom - box.top + 16) : 64;
    const bottom = Math.min(size.height, Math.max(top + 120, sheetTop - box.top - 52));
    // 64 px down / 96 px across: a stop marker and its ring stay whole inside the clear band
    const fit = fitRoute(focusPath, { width: size.width, height: bottom - top }, { x: 96, y: 64 });
    if (focusPath.length === 1) fit.zoom = Math.min(fit.zoom, 15); // one place: with the streets around it
    const [x, y] = project(fit.center, fit.zoom);
    setView({ zoom: fit.zoom, center: unproject([x, y + (size.height / 2 - (top + bottom) / 2)], fit.zoom) });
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

  function zoomAt(old, change, anchorX = 0, anchorY = 0, panX = 0, panY = 0) {
    const zoom = clamp(old.zoom + change, MIN_ZOOM, MAX_ZOOM);
    const [x, y] = project(old.center, old.zoom);
    const scale = 2 ** (zoom - old.zoom);
    const center = unproject([(x + anchorX) * scale - anchorX - panX, (y + anchorY) * scale - anchorY - panY], zoom);
    center[0] = clamp(center[0], -85, 85);
    center[1] = ((center[1] + 180) % 360 + 360) % 360 - 180;
    return { center, zoom };
  }

  useEffect(() => {
    const target = element.current;
    function onWheel(event) {
      if (event.target.closest("[data-map-ui]")) return;
      event.preventDefault();
      const box = target.getBoundingClientRect();
      const change = clamp(-event.deltaY * (event.deltaMode === 1 ? 0.035 : 0.003), -1, 1);
      setView(old => zoomAt(old, change, event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2));
    }
    target.addEventListener("wheel", onWheel, { passive: false });
    return () => target.removeEventListener("wheel", onWheel);
  }, []);

  function onPointerDown(event) {
    if (event.button !== 0 || event.target.closest("[data-map-ui]")) return;
    if (!pointers.current.size) moved.current = false;
    pointers.current.set(event.pointerId, [event.clientX, event.clientY]);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event) {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const next = [event.clientX, event.clientY];
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, next);
    const dx = next[0] - previous[0], dy = next[1] - previous[1];
    if (Math.abs(dx) + Math.abs(dy) > 0) moved.current = true;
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
  const routes = walks.map(item => ({
    id: item.id,
    points: item.path.map(screen).map(point => point.join(",")).join(" "),
    active: item.id === activeWalkId,
    popular: Boolean(popularIds?.has(item.id)),
  })).sort((a, b) => Number(a.active) - Number(b.active) || Number(a.popular) - Number(b.popular));
  const overviewStops = walk.stops.length ? [] : popularMapStops(walks, popularIds);
  // Places around you once zoomed in (same data and rules as the Google map's markers); a tap opens the place,
  // which can start a walk from there. Not while a walk is open: its own stops lead then.
  const exploring = !activeWalkId && Boolean(onPlaceClick) && view.zoom >= PLACES_MIN_ZOOM;
  const [nearby, setNearby] = useState([]);
  useEffect(() => {
    if (!exploring || !size.width) return;
    let stale = false;
    const timer = setTimeout(() => {
      const [north, west] = unproject([left, top], view.zoom), [south, east] = unproject([left + size.width, top + size.height], view.zoom);
      // shortcut: searches every unsearched cell on screen (no "Search this area" here); this map only runs on mock data or when Google's map failed
      placesForView({ north, south, east, west }, view.center, { maxNew: anchors.length ? 0 : MAX_NEW_CELLS }) // framing a place you picked shows what is known, and asks for nothing
        .then(({ places }) => { if (!stale) setNearby(places); }).catch(() => {});
    }, SETTLE_MS);
    return () => { stale = true; clearTimeout(timer); };
  }, [exploring, view, size.width, size.height, left, top, anchors.length]);
  const stopIds = new Set(walks.flatMap(item => item.stops.map(stop => stop.placeId)).filter(Boolean));
  const places = exploring ? nearby.filter(place => place.icon !== "train" && view.zoom >= minZoomFor(place)
    && !(place.icon === "park" && !isRealPark(place)) && !stopIds.has(place.placeId)) : [];
  const gps = location && screen(location);

  return <section
    ref={element} className="map" tabIndex={0} aria-label="Interactive Boston map. Use arrow keys to pan and plus or minus to zoom."
    onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
    onPointerUp={event => pointers.current.delete(event.pointerId)}
    onPointerCancel={event => pointers.current.delete(event.pointerId)}
    onLostPointerCapture={event => pointers.current.delete(event.pointerId)}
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
      {routes.map(({ id, points, active, popular }) => {
        const boost = popular ? ROUTE_THEME.popularWeightBoost : 0;
        const casingWeight = ROUTE_THEME.casingWeight + boost;
        const opacity = active || popular ? 1 : ROUTE_THEME.dimOpacity;
        return <g key={id}>
          {popular && POPULAR_ROUTE_HALOS.map(({ extraWeight, opacity }) => <polyline key={extraWeight}
            points={points} fill="none" stroke={ROUTE_THEME.glow} strokeOpacity={opacity}
            strokeWidth={casingWeight + extraWeight} strokeLinejoin="round" strokeLinecap="round"/>)}
          <polyline points={points} fill="none" stroke={ROUTE_THEME.casing} strokeOpacity={opacity}
            strokeWidth={casingWeight} strokeLinejoin="round" strokeLinecap="round"/>
          <polyline className={justMade?.id === id ? "route-made" : undefined} pathLength="1" points={points} fill="none" stroke={ROUTE_THEME.line} strokeOpacity={opacity}
            strokeWidth={ROUTE_THEME.lineWeight + boost} strokeLinejoin="round" strokeLinecap="round"/>
          <polyline className="route-hit" data-map-ui points={points} fill="none" stroke="transparent" strokeWidth="24"
            onClick={() => onOpenWalk?.(id)}/>
        </g>;
      })}
    </svg>
    {marked && <span key={marked.join()} className="place-halo" aria-hidden="true" style={{ left: screen(marked)[0], top: screen(marked)[1] }}><i/></span>}
    {anchors.map((place, i) => {
      const pin = stopMarker(i + 1, { selected: true, theme }), [x, y] = screen(place.point);
      return <img key={i} className="anchor-pin" src={pin.url} width={pin.width} height={pin.height} alt="" style={{ left: x - pin.anchor[0], top: y - pin.anchor[1] }}/>;
    })}
    {gps && <span className="gps" style={{ left: gps[0], top: gps[1] }} title="Your location" />}
    {places.map(place => {
      const [x, y] = screen(place.point);
      if (x < 0 || x > size.width || y < 0 || y > size.height) return null;
      return <button type="button" data-map-ui key={place.placeId} className={place.icon === "park" ? "poi-marker is-park" : "poi-marker"}
        style={{ position: "absolute", left: x, top: y, transform: "translate(-11px,-50%)", "--poi": place.color }} aria-label={place.name}
        onClick={() => onPlaceClick(place.placeId, { name: place.name, point: place.point })}>
        <span className="poi-dot"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={ICON_PATHS[place.icon] ?? ICON_PATHS.place}/></svg></span>
        {view.zoom >= LABEL_ZOOM && <span className="poi-name" style={{ display: "block" }}>{place.name}</span>}
      </button>;
    })}
    {overviewStops.map(({ key, stop, walkId }) => {
      const [x, y] = screen(stop.point);
      if (x < 0 || x > size.width || y < 0 || y > size.height) return null;
      return <PopularPin theme={theme} key={key} stop={stop} x={x} y={y} onClick={() => onOpenWalk?.(walkId)}/>;
    })}
    {walk.stops.map((stop, index) => {
      const [x, y] = screen(stop.point);
      if (x < 0 || x > size.width || y < 0 || y > size.height) return null;
      if (popularIds?.has(walk.id)) return <PopularPin theme={theme} key={stop.id ?? index} stop={stop} number={index + 1} x={x} y={y}
        selected={selected === index} done={index < doneStops && !skippedStops.includes(index)} onClick={() => onSelect(index)}/>;
      return <button data-map-ui className={`pin ${selected === index ? "selected" : ""}`} key={stop.name}
        style={{ left: x, top: y }} onClick={() => onSelect(index)}
        aria-label={`Stop ${index + 1}: ${stop.name}`} aria-pressed={selected === index}>{index + 1}</button>;
    })}
    {(!loadedTile && failedTile || locationStatus) && <div className="map-notice" role="status">{locationStatus || "Map tiles are unavailable. Check your internet connection."}</div>}
    <div className="map-key"><span/> Walking route</div>
    <div className="attribution" data-map-ui><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>{cartoKey && <> · <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">© CARTO</a></>}</div>
  </section>;
}
