"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { MetroIcon } from "@hugeicons/core-free-icons";
import { countMapLoad, loadGoogleMaps, mapPoint } from "../lib/google-maps.mjs";
import { HIDE_GOOGLE_PARK_T_NAMES, ICON_PATHS, MAP_STYLES, POPULAR_ROUTE_HALOS, ROUTE_THEME, destinationPin, lineLooks, routeTheme, placeIconFor, popularMapStops, stopMarker, styleMode } from "../lib/map-style.mjs";
import { LABEL_ZOOM, MAX_NEW_CELLS, MIN_ZOOM as PLACES_MIN_ZOOM, SETTLE_MS, autoNewCells, colorFor, isRealPark, minZoomFor, parkAndTNames, parkWeight, placesForView } from "../lib/nearby-places.mjs";
import { CITIES, FEATURES, NEIGHBORHOODS, areaLevel } from "../lib/area-labels.mjs";
import mbtaLines from "./data/mbta-lines.json";
import { Icon } from "./icons";
import { RouteSketch } from "./route-list";
import { fetchPlaceType } from "../lib/place-profile.mjs";
import { useResolvedTheme } from "./theme";
import { useNavigationCamera } from "./use-navigation-camera";
import { navMapId } from "../lib/features.mjs";
import { useArrival } from "./use-arrival";
import { isDraft, joining, joinPin, useThread } from "./use-thread";
import { allClear, anyInView, BESIDE_BUTTONS, cardBeside, clearOf, covered, FILTERS_DONE, FIRST_LEVEL, filtering, framesDraft, messageTop, nameSides, NAME_SPOT, pathOnScreen, roomFor, screenOf, sheetEdge, sideMargins, stopKeys, switchFoot, TURNS, TURNS_FOOT, turnsFoot, walkCard, zoomAt, NONE } from "./map-math";
import { crossPicture, DUR, leave, move, reducedMotion, restsAt } from "./motion";

// Google's logo and "Map data" line, drawn by its SDK on the map's bottom edge. app/page.jsx keeps them above the sheet.
export const GOOGLE_CREDITS = '.gm-style .gm-style-cc, .gm-style a[href*="maps.google.com/maps"]';
export const MAP_DRAWN = "routable-map-drawn";
/** The map runs under the sheet and lifts Google's name and credits to stay visible. They come a moment after the first tiles; should they
 *  not, Google has changed its markup, and nothing may be covered (styles.css). Returns how to stop waiting. */
function awaitCredits(panel) {
  let late = 0;
  const look = () => {
    if (!GOOGLE_CREDITS.split(", ").every(one => panel.querySelector(one))) return;
    stop();
    delete panel.dataset.credits;
    window.dispatchEvent(new Event(MAP_DRAWN));
  };
  const coming = new MutationObserver(look), stop = () => { coming.disconnect(); clearTimeout(late); };
  coming.observe(panel, { childList: true, subtree: true });
  late = setTimeout(() => { panel.dataset.credits = "unknown"; }, 5000);
  look();
  return stop;
}

// Most places and park names on screen at once, at zoom 15 / 16 / 17+, whatever the screen size (a phone's screen
// size usually allows fewer: about 10 / 15 / 24 places and 4 / 5 / 9 park names).
const MAX_PLACES = [15, 25, 40];
const MAX_PARK_NAMES = [6, 10, 15];
const MAX_PLACES_FAR_OUT = 10; // logger maps below zoom 15

// Routes and transit lines top out at 24. Keep every name in one protected layer above them.
const MAP_LABEL_Z_INDEX = 60;

function lineScale(zoom = 14) {
  const normalized = Math.max(0, Math.min(1, (zoom - 10) / 5));
  return normalized ** 2;
}

function tLineWeights(zoom = 14) {
  const closeUp = lineScale(zoom);
  // Narrower than the walk (6px line, 10px casing) at every zoom, so the T stays reference, not the subject.
  return { outline: 3 + (5 * closeUp), color: 1.5 + (3.5 * closeUp) };
}

// Browsing many walks: open on the ones in and around downtown (about 2.5 km), so routes are big enough to read,
// instead of zooming out to show every walk from Medford to Quincy. Farther walks are a pinch away.
const DOWNTOWN = [42.357, -71.062];
const CORE_KM = 2.5;
const BROWSE_MIN_ZOOM = 13;
function nearDowntown(walk) {
  const [lat, lng] = walk.stops[0]?.point ?? walk.path[0];
  const km = Math.hypot((lat - DOWNTOWN[0]) * 111, (lng - DOWNTOWN[1]) * 82);
  return km <= CORE_KM;
}

const WIDE = { top: 100, left: 450, right: 80, bottom: 112 }; // a wide screen's margins: right of the list, and above the tabs at the map's foot
function fitWalks(context, walks) {
  const { map, maps } = context;
  let visible = walks.filter(walk => walk?.path?.length);
  if (!visible.length || cardBeside()) return; // beside a place's card the map is yours
  context.near?.remove();
  let browsing = false;
  if (visible.length > 3) {
    const core = visible.filter(nearDowntown);
    if (core.length >= 3) { visible = core; browsing = true; }
  }
  const bounds = new maps.LatLngBounds(), points = visible.flatMap(walk => [...walk.path, ...(walk.stops ?? []).map(stop => stop?.point)]).filter(Boolean);
  for (const point of points) bounds.extend(mapPoint(point));
  // One place (e.g. a plan you just started) would zoom all the way in: stay at street level so nearby places show.
  const ne = bounds.getNorthEast(), sw = bounds.getSouthWest();
  if (Math.abs(ne.lat() - sw.lat()) < 0.0008 && Math.abs(ne.lng() - sw.lng()) < 0.0008) {
    map.setCenter(bounds.getCenter());
    map.setZoom(16);
    return;
  }
  const wide = map.getDiv().clientWidth >= 900;
  map.fitBounds(bounds, wide ? WIDE
    : visible.length > 1 ? { top: 120, left: 40, right: 70, bottom: bottomInset(map, 120) } : phonePadding(map, points));
  // On a phone downtown is wider than the screen (MIT to East Boston): stay at city level, centered on it. A map that hasn't drawn yet can't say
  // its zoom, so once more when it has; unless another view was asked for meanwhile: the walk a link opens may need to be seen from further off.
  const near = () => { if (map.getZoom() < BROWSE_MIN_ZOOM) map.setZoom(BROWSE_MIN_ZOOM); };
  if (browsing) { near(); context.near = maps.event.addListenerOnce(map, "idle", near); }
}

// How much of the map the bottom sheet covers (phones: the Explore sheet sits over a full-height map), so framing keeps
// what matters above it.
function sheetInset(map, edge = sheetEdge()) {
  // the location / map notice floats above the sheet: keep framed points above it too
  // this map's own notice (the hidden Log page has another map, with its own); a place's card covers more than either
  const top = Math.min(edge ?? Infinity, restsAt(cardBeside()) ?? Infinity, messageTop(map.getDiv().parentElement, edge));
  return top === Infinity ? 0 : Math.max(0, Math.round(map.getDiv().getBoundingClientRect().bottom - top));
}

// The bottom margin for a fit: clear of the sheet, but always leaving at least 120 px of map between the margins
// (with less than none, fitBounds shows a blank map).
function bottomInset(map, top) {
  return Math.max(40, Math.min(40 + sheetInset(map), map.getDiv().clientHeight - top - 120));
}

// What the map shows now, for the arithmetic it shares with the app's own (map-math.js).
function viewOf(map) {
  const { clientWidth: width, clientHeight: height } = map.getDiv(), { lat, lng } = map.getCenter().toJSON();
  return { center: [lat, lng], zoom: map.getZoom(), width, height };
}

// Whether any of these walks shows on the part of the map people see with the sheet at rest.
function anySeen({ map }, walks) {
  const view = viewOf(map);
  return anyInView(walks, view, covered(view.width));
}

// How far down the turn-by-turn banner reaches over the map (or will, `least`), so framing a stretch keeps it below the banner.
function bannerInset(map, least = 0) {
  const foot = turnsFoot();
  return foot ? Math.max(least, Math.round(foot - map.getDiv().getBoundingClientRect().top)) + 16 : 0;
}

// Whether a stretch that has been framed still shows, clear of the turns, the sheet and a message.
function stillClear({ map }, points) {
  const view = viewOf(map), { left, bottom } = covered(view.width);
  return allClear(points.map(screenOf(view)), { left, width: view.width, top: Math.max(bannerInset(map) - 16, switchFoot() - map.getDiv().getBoundingClientRect().top), bottom: view.height - (left ? bottom : sheetInset(map)) });
}

const aimed = ({ center: [lat, lng], zoom }) => ({ center: { lat, lng }, zoom }); // a view, as Google takes it
/** How far down the map it's clear beside a place's card; null without one. Only the card counts: the list may still stand behind it (page.jsx › drawCurtain). */
const cardEdge = map => { const card = cardBeside(); return card && restsAt(card) - map.getDiv().getBoundingClientRect().top; };

// Fit the map to a set of [lat, lng] points, leaving room for the top bar and the sheet/panel.
// Phones: below the banner, clear of the sheet and beside the map's buttons (two above the sheet, three while you walk). On a short map (a tall card
// under it) the margins shrink with it, so at least 100 px is left for the points; fixed margins on a 150 px map made Google zoom out to the whole city.
function phonePadding(map, points) {
  const { clientWidth: width, clientHeight: height } = map.getDiv(), buttons = 40 + (document.querySelector(TURNS) ? 172 : 112);
  let top = Math.max(120, bannerInset(map, TURNS_FOOT)), bottom = bottomInset(map, top);
  if (top + bottom + 100 > height) {
    const k = Math.max(0, height - 100) / (top + bottom);
    top = Math.max(12, Math.round(top * k));
    bottom = Math.max(12, Math.round(bottom * k));
  }
  return { top, bottom, ...sideMargins(points, { width, height, top, bottom }, sheetInset(map) + buttons) };
}

// Beside the list: below the turns as well. A phone on its side is as wide and hardly high: at least 100 px are left for the points.
const widePadding = map => ({ ...WIDE, top: Math.max(WIDE.top, Math.min(bannerInset(map, TURNS_FOOT), map.getDiv().clientHeight - WIDE.bottom - 100)) });

function fitPoints(context, points, padding) {
  const { map, maps } = context, edge = cardEdge(map);
  if (!points.length || edge != null && points.length > 1) return; // beside a place's card the map is yours
  context.near?.remove(); // the list's own rule, above
  if (edge != null) { // the place it's about: at once, in the middle of what the card leaves
    map.moveCamera(aimed(zoomAt({ center: points[0], zoom: 16 }, 0, 0, 0, 0, (edge + 12 - map.getDiv().clientHeight) / 2)));
    return;
  }
  const bounds = new maps.LatLngBounds();
  for (const point of points) bounds.extend(mapPoint(point));
  const ne = bounds.getNorthEast(), sw = bounds.getSouthWest();
  if (Math.abs(ne.lat() - sw.lat()) < 0.0008 && Math.abs(ne.lng() - sw.lng()) < 0.0008) {
    map.setCenter(bounds.getCenter());
    map.setZoom(16); // one place: street level with its neighbors around it (17 was too close on the small log maps)
    return;
  }
  const wide = map.getDiv().clientWidth >= 900;
  // Never fit closer than street level: past zoom 17 the map fills with house numbers you can't read while walking.
  map.setOptions({ maxZoom: 17 });
  map.fitBounds(bounds, padding ?? (wide ? widePadding(map) : phonePadding(map, points)));
  maps.event.addListenerOnce(map, "idle", () => map.setOptions({ maxZoom: 20 })); // pinch-zoom stays free
}

// Directions on the map: dotted walking, solid bike and car in the route blue, rides in their MBTA line color.
// Returns the lines to remove later.
function drawSegments({ map, maps }, segments, palette = ROUTE_THEME) {
  const overlays = [];
  for (const segment of segments ?? []) {
    const path = segment.path.map(mapPoint);
    if (path.length < 2) continue;
    if (segment.kind === "transit") {
      overlays.push(new maps.Polyline({ map, path, strokeColor: palette.casing, strokeWeight: 10, clickable: false, zIndex: 22 }));
      overlays.push(new maps.Polyline({ map, path, strokeColor: segment.line.color, strokeWeight: 6, clickable: false, zIndex: 23 }));
    } else if (segment.kind === "bike" || segment.kind === "drive") {
      overlays.push(new maps.Polyline({ map, path, strokeColor: palette.casing, strokeWeight: palette.casingWeight, clickable: false, zIndex: 22 }));
      overlays.push(new maps.Polyline({ map, path, strokeColor: palette.line, strokeWeight: palette.lineWeight, clickable: false, zIndex: 23 }));
    } else {
      overlays.push(new maps.Polyline({
        map, path, strokeOpacity: 0, clickable: false, zIndex: 24,
        icons: [{ icon: { path: maps.SymbolPath.CIRCLE, scale: 3, fillColor: palette.line, fillOpacity: 1, strokeColor: palette.casing, strokeWeight: 1.5 }, offset: "0", repeat: "11px" }],
      }));
    }
  }
  return overlays;
}

// A stop's name beside its pin, as NAME_SPOT in map-math.js reckons it
const BESIDE = { right: () => "translate(18px,-50%)", left: () => "translate(calc(-100% - 18px),-50%)", below: along => `translate(calc(-50% + ${along}px),17px)`, above: along => `translate(calc(-50% + ${along}px),calc(-100% - 24px))` };
let pen = null;
/** The size of a stop's name in px, also while it isn't shown: from far out it has no box to measure. */
function nameSize(text) {
  pen ??= document.createElement("canvas").getContext("2d");
  const root = getComputedStyle(document.documentElement), size = parseFloat(root.getPropertyValue("--text-xs")) * parseFloat(root.fontSize); // the token is in rem
  pen.font = `600 ${size}px ${getComputedStyle(document.body).fontFamily}`;
  return { wide: Math.ceil(pen.measureText(text).width - text.length * size * .01) + 1, tall: Math.ceil(size * 1.4) }; // the letters stand .01em closer (.stop-label)
}

// HTML markers drawn with an OverlayView (Advanced Markers need a mapId, which this map can't have): your location
// dot, a walk's stops, our place markers and our text labels. Centered on the point unless `transform` says
// otherwise; `content` is an element to show instead of an empty span; `onClick` makes it tappable.
// Remove with setMap(null).
function htmlMarkerClass(maps) {
  return class HtmlMarker extends maps.OverlayView {
    constructor({ map, point, label, className, zIndex = 40, content, onClick, transform = "translate(-50%,-50%)" }) {
      super();
      this.position = new maps.LatLng(point[0], point[1]);
      this.interactive = Boolean(onClick);
      this.zIndex = zIndex;
      this.div = document.createElement("div");
      this.div.style.cssText = `position:absolute;transform:${transform};z-index:${zIndex};pointer-events:${this.interactive ? "auto" : "none"};`;
      this.div.title = label ?? "";
      let inner = content;
      if (!inner) {
        inner = document.createElement("span");
        inner.className = className;
        inner.setAttribute("aria-hidden", "true");
      }
      this.div.append(inner);
      let down = [0, 0];
      if (onClick) this.div.addEventListener("pointerdown", event => { down = [event.clientX, event.clientY]; });
      if (onClick) this.div.addEventListener("click", event => {
        event.stopPropagation();
        if (event.detail && Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 6) return; // dragged the map by it
        onClick();
      });
      this.setMap(map);
    }
    /** The place you're looking at: its marker grows, has its ring and stands on top; a name beside it makes room (styles.css). */
    choose(chosen) {
      const el = this.div.firstElementChild;
      if (el.tagName === "BUTTON") el.setAttribute("aria-pressed", chosen);
      else el.toggleAttribute("data-chosen", chosen);
      this.div.style.zIndex = chosen ? Math.max(this.zIndex, MAP_LABEL_Z_INDEX) + 1 : this.zIndex;
    }
    onAdd() {
      // a tap opens the place, not the map; pinch, scroll-wheel zoom and drags still reach the map (blocking those
      // made the browser zoom the whole page when the pointer was over a marker)
      if (this.interactive) maps.OverlayView.preventMapHitsFrom?.(this.div);
      // labels and pins sit on top of the route lines; they take no taps, so places under them stay tappable
      const panes = this.getPanes();
      if (!panes) return; // the map failed or was torn down before this marker was drawn
      panes[this.interactive ? "overlayMouseTarget" : "floatPane"].appendChild(this.div);
      this.added?.();
    }
    draw() {
      const at = this.getProjection()?.fromLatLngToDivPixel(this.position);
      if (!at) return;
      this.div.style.left = `${at.x}px`;
      this.div.style.top = `${at.y}px`;
    }
    setPoint(point) { this.position = new maps.LatLng(point[0], point[1]); this.draw(); }
    /** A name on another side of its pin (nameSides, map-math.js); without one it waits. */
    stand(side, along) { this.div.firstElementChild.dataset.side = side ?? "none"; if (side) this.div.style.transform = BESIDE[side](along); }
    onRemove() { this.div.remove(); }
  };
}

function addHtmlMarker({ map, HtmlMarker }, options) {
  return new HtmlMarker({ map, ...options });
}

// Text on the map in the app's font (city and neighborhood names, stop names).
function textLabel(context, { point, text, className, transform, zIndex = MAP_LABEL_Z_INDEX }) {
  const span = document.createElement("span");
  span.className = `map-text ${className}`;
  span.textContent = text;
  span.setAttribute("aria-hidden", "true");
  return addHtmlMarker(context, { point, content: span, transform, zIndex });
}

// One of our place markers: our icon in a Google-colored dot, with the place's name (shown when zoomed in close).
function placeMarker(context, place, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "poi-marker";
  button.style.setProperty("--poi", place.color);
  button.setAttribute("aria-label", place.name);
  const dot = document.createElement("span");
  dot.className = "poi-dot";
  dot.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON_PATHS[place.icon] ?? ICON_PATHS.place}"/></svg>`;
  const name = document.createElement("span");
  name.className = "poi-name";
  name.textContent = place.name;
  button.append(dot, name);
  return addHtmlMarker(context, {
    point: place.point,
    content: button,
    onClick,
    transform: "translate(-11px,-50%)",
    zIndex: MAP_LABEL_Z_INDEX,
  });
}

// A place you could add to the walk you're putting together (lib/places-layer.mjs): quieter than a stop, a white dot with its kind's
// icon and color. The list beside the map has the same places, so the keyboard doesn't have to go through every pin.
function spotMarker(context, spot, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.tabIndex = -1;
  button.className = "spot";
  button.dataset.group = spot.group;
  button.setAttribute("aria-label", spot.name);
  const dot = document.createElement("span");
  dot.className = "spot-dot";
  dot.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON_PATHS[spot.icon] ?? ICON_PATHS.place}"/></svg>`;
  const name = document.createElement("span");
  name.className = "spot-name";
  name.textContent = spot.name;
  button.append(dot, name);
  return addHtmlMarker(context, { point: spot.point, content: button, onClick, transform: "translate(-22px,-50%)", zIndex: 26 }); // under every pin of a walk
}

// Where you are: Google's blue dot, as in Google Maps, over everything else you can tap: you can stand at a stop.
function locationDot(context, point) {
  return addHtmlMarker(context, { point, className: "location-dot", label: "Your location", zIndex: 40 });
}

// A stop's pin: the same button, picture and ring as on the app's own map (boston-map.jsx › Pin). Where a stop can't be opened
// (the walk logger) it only keeps the tap from picking another place.
function stopPin(context, stop, zIndex, open) {
  const el = document.createElement(open ? "button" : "span");
  if (open) el.type = "button";
  el.className = "pin";
  el.append(Object.assign(document.createElement("img"), { alt: "", draggable: false }));
  const pin = addHtmlMarker(context, { point: stop.point, content: el, transform: "none", zIndex, onClick: () => pin.open?.() });
  pin.open = open;
  return pin;
}

// Its picture (lib/map-style.mjs): its category icon (fork and knife, tree, …) with a number badge, green with a check once
// you've done it. It stands with the middle of its circle on the spot. `cross`: the old picture, with its number, fades over the new one.
function dressPin(pin, label, looks, cross) {
  const el = pin.div.firstElementChild, img = el.firstElementChild, { url, width, height, anchor } = looks, was = pin.looks;
  el.style.setProperty("--x", `${anchor[0]}px`);
  el.style.setProperty("--y", `${anchor[1]}px`);
  if (was?.url !== url) {
    pin.looks = looks;
    Object.assign(img, { src: url, width, height });
    if (cross && was) crossPicture(img, was, looks);
  }
  if (el.tagName === "BUTTON") el.setAttribute("aria-label", label);
  pin.div.title = label;
}

// Tab goes through the pins in the walk's order, whichever was drawn first.
function inOrder(pins) {
  const here = pins.map(pin => pin.div).filter(div => div.parentNode);
  if (here.some((div, i) => i && div.compareDocumentPosition(here[i - 1]) & Node.DOCUMENT_POSITION_FOLLOWING)) here[0].parentNode.append(...here);
}

// A single place you're heading to: a pin in its category's color with its icon (lib/map-style.mjs destinationPin).
// Uses the place's Google type when known; otherwise guesses from its name, then looks the type up by place id.
function placePin({ map, maps }, { point, name, placeId, primaryType, reached = false }) {
  const iconFor = type => {
    const icon = placeIconFor(type, name);
    const { url, width, height, anchor } = destinationPin(icon, colorFor(icon), { reached });
    return { url, scaledSize: new maps.Size(width, height), anchor: new maps.Point(anchor[0], anchor[1]) };
  };
  const marker = new maps.Marker({ map, position: mapPoint(point), title: name, zIndex: 41, clickable: false, icon: iconFor(primaryType) });
  if (!primaryType && placeId) {
    fetchPlaceType(placeId).then(type => { if (type && marker.getMap()) marker.setIcon(iconFor(type)); }).catch(() => {});
  }
  return marker;
}

// Zoomed in, the stops of routes that anyone has completed show a little name card.
const POPULAR_STOPS_ZOOM = 15; // a first guess to field-test, not a standard
const PHOTO_ZOOM = 16; // one level out from 17 shows twice the area
const PHOTO_MIN_USERS = 1;

/** What's wanted on the map, by key: the markers that stay are the same ones, so one that has the focus, or its ring, keeps it. */
function keep(drawn, wanted, make, end = marker => marker.setMap(null)) {
  for (const [key, marker] of drawn) if (!wanted.has(key)) { end(marker); drawn.delete(key); }
  for (const [key, item] of wanted) if (!drawn.has(key)) drawn.set(key, make(item, key));
}
/** A stop taken off what you're planning: its pin and its name are out of reach at once, and fade. */
function fadeOff(marker) {
  marker.div.inert = true;
  move(marker.div, { opacity: 0 }, { ms: DUR.answer, ease: "ease" }).then(() => marker.setMap(null));
}

// A card above a popular stop's marker: its name. Tapping it opens the place, where its photos are. (No photos here:
// Google bills each one, and cards appear as you pan.)
function photoCard(context, stop, onClick) {
  const card = document.createElement("div");
  card.className = "map-photo-card";
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", `Open ${stop.name}`);
  const name = document.createElement("span");
  name.className = "map-photo-name";
  name.textContent = stop.name;
  card.append(name);
  return addHtmlMarker(context, { point: stop.point, label: stop.name, content: card, onClick, zIndex: 45, transform: "translate(-50%, calc(-100% - 20px))" });
}

// How a walk's line looks (lib/map-style.mjs › lineLooks), from the ground up: a popular one's faint halos in its own colour, its pale
// casing, the line. A walk that's being planned is dashes.
function routeLooks(walk, palette) {
  const { draft, popular } = walk, { color: line, opacity, z } = lineLooks(walk, palette), { casing } = palette;
  const boost = popular ? palette.popularWeightBoost : 0, lineWeight = palette.lineWeight + boost, casingWeight = palette.casingWeight + boost;
  return [
    ...(popular ? POPULAR_ROUTE_HALOS : []).map(({ extraWeight, opacity }) => ({ strokeColor: line, strokeOpacity: opacity, strokeWeight: casingWeight + extraWeight, zIndex: z })),
    { strokeColor: casing, strokeOpacity: opacity, strokeWeight: casingWeight, zIndex: z + 1 },
    draft ? { strokeOpacity: 0, zIndex: z + 2, icons: [{ icon: { path: "M 0,-1 0,1", strokeColor: line, strokeOpacity: opacity, strokeWeight: lineWeight, scale: 2 }, offset: "0", repeat: "10px" }] }
      : { strokeColor: line, strokeOpacity: opacity, strokeWeight: lineWeight, zIndex: z + 2 },
  ];
}

// A walk's line on the map. It stays the same one whatever changes about it: how it looks, its path, the walks around it. Over it
// lies a wide one you can't see, for a finger to open the walk (`open`).
function routeLine({ map, maps }, open) {
  const layers = [], hit = open && new maps.Polyline({ map, strokeColor: "#000000", strokeOpacity: .01, strokeWeight: 24, clickable: true, cursor: "pointer" });
  const tap = hit?.addListener("click", open);
  let path = [], dressed = "";
  return {
    setPath(points) {
      path = points.map(mapPoint);
      for (const line of layers) line.setPath(path);
      hit?.setPath(path);
    },
    dress(looks, active = false) {
      const key = JSON.stringify(looks);
      if (key === dressed) return;
      dressed = key;
      looks.forEach((look, i) => { if (layers[i]) layers[i].setOptions(look); else layers.push(new maps.Polyline({ map, path, clickable: false, ...look })); });
      for (const line of layers.splice(looks.length)) line.setMap(null);
      hit?.setOptions({ zIndex: active ? 24 : 8 });
    },
    remove() {
      for (const line of layers) line.setMap(null);
      hit?.setMap(null);
      tap?.remove();
    },
  };
}

export function GoogleBostonMap({ onFail, walk, walks, selected, onSelect, activeWalkId, onOpenWalk, legSegments, focusPath, focusOf = null, marked = null, anchors = NONE, cardFor = null, picking = false, stopNow = null, doneStops = 0, skippedStops = NONE, popularIds, favoriteIds, completedIds, screenPath, location, following, onLocate, locationStatus, onLocationRetry = null, onPlaceClick, onMapClick, directions, showTransitToggle = true, googlePlaceIcons = false, navCamera = null, justMade = null, spots = null, onSpot, onView = null, closer = null }) {
  const container = useRef(null);
  const draft = isDraft(walk) ? walk : null; // the walk you're changing
  const theme = useResolvedTheme();
  const palette = routeTheme(theme);
  const browseView = useRef(null);
  const putBack = useRef(false); // the list is as you left it
  const previousActiveWalk = useRef(activeWalkId);
  const centerOnNextLocation = useRef(false);
  const [context, setContext] = useState(null);
  useImperativeHandle(screenPath, () => context && (path => pathOnScreen(context.map.getDiv(), screenOf(viewOf(context.map)), path)), [context]);
  const [transit, setTransit] = useState(false);
  const [zoom, setZoom] = useState(14);
  const [nearby, setNearby] = useState([]);           // our place markers while exploring
  // Nearby Search unavailable, or a map that asks for Google's icons (the walk logger: every place tappable, no billed search)
  const [nearbyFailed, setNearbyFailed] = useState(googlePlaceIcons);
  const [parkNamesFailed, setParkNamesFailed] = useState(false); // park-and-T search unavailable: keep Google's names
  const [mapError, setMapError] = useState("");
  const placeClick = useRef(onPlaceClick);
  placeClick.current = onPlaceClick; // the map listener is set up once; always call the latest handler
  const spotClick = useRef(onSpot), viewed = useRef(onView);
  spotClick.current = onSpot;
  viewed.current = onView;
  const mapClick = useRef(onMapClick);
  mapClick.current = onMapClick;
  const walkClick = useRef(onOpenWalk);
  walkClick.current = onOpenWalk;
  const stopClick = useRef(onSelect);
  stopClick.current = onSelect;
  const chosen = useRef(null); // the place you're looking at
  chosen.current = marked?.placeId;
  const glided = useRef(-Infinity); // when the map last set off by itself
  const failed = useRef(onFail);
  failed.current = onFail;

  // The walking camera (one owner while a walking leg is followed). Called before the other camera effects so its
  // ownership is settled first.
  const camera = useNavigationCamera({
    context, nav: navCamera, palette,
    view: () => {
      const map = context?.map;
      if (!map) return null;
      const div = map.getDiv(), width = div.clientWidth, height = div.clientHeight;
      if (width < 900) return { width, height, top: bannerInset(map), bottom: sheetInset(map, walkCard.edge ?? sheetEdge()) }; // phones: sheet below
      // wide: the panel sits on the left and the banner beside it, so the clear map is right of the panel
      const panel = document.querySelector(".bottom-sheet")?.getBoundingClientRect();
      const left = panel ? Math.max(0, Math.round(panel.right - div.getBoundingClientRect().left)) : 0;
      return { width, height, top: bannerInset(map), left: Math.min(left, width - 200) };
    },
    fit: points => context && ask(() => fitPoints(context, points)),
  });
  const cameraOwned = camera.owned;

  const [tilesLoaded, setTilesLoaded] = useState(false); // until then the canvas shimmers instead of sitting flat grey
  useEffect(() => {
    let disposed = false;
    let poiClickListener, zoomListener, forgetCredits;
    // Key and API details go to the console; the walker gets plain words and, where the page supports it, a fallback map.
    const fail = detail => {
      console.warn(`Google Maps unavailable: ${detail}`);
      setMapError("The map isn’t available right now. Your walks and stops still work.");
      failed.current?.();
    };
    const handleAuthFailure = () => fail("authentication failed (check the key, enabled APIs and website restrictions)");
    window.addEventListener("routable-google-auth-failure", handleAuthFailure);

    loadGoogleMaps().then(async maps => {
      const { Map } = await maps.importLibrary("maps");
      if (disposed) return;
      // No mapId unless the walking camera has a vector one (below): Google ignores `styles` on a map that has one.
      countMapLoad();
      const map = new Map(container.current, {
        // With a vector map ID the walking camera can turn heading-up (app/use-navigation-camera.js checks what Google
        // gave us); the ID's cloud style replaces ours, in the scheme the page had when the map loaded.
        // shortcut: a theme switch reaches a map-ID map on the next load; recreate the map if that matters.
        ...(navMapId ? { mapId: navMapId, renderingType: maps.RenderingType?.VECTOR ?? "VECTOR",
          colorScheme: document.documentElement.dataset.theme === "dark" ? "DARK" : "LIGHT" } : {}),
        center: { lat: 42.355, lng: -71.07 }, zoom: 14,
        styles: MAP_STYLES[document.documentElement.dataset.theme === "dark" ? "dark" : "light"].explore,
        disableDefaultUI: true, keyboardShortcuts: true, gestureHandling: "greedy",
        clickableIcons: true, maxZoom: 20, minZoom: 3,
      });
      // Tapping a place icon on the map opens its profile (app/place-profile.jsx) instead of Google's popup.
      poiClickListener = map.addListener("click", event => {
        if (("placeId" in event) && event.placeId) {
          event.stop();
          placeClick.current?.(event.placeId, { point: event.latLng ? [event.latLng.lat(), event.latLng.lng()] : null });
          return;
        }
        if (performance.now() - glided.current < 500) return; // it only stopped the map, which was making room
        if (event.latLng) mapClick.current?.([event.latLng.lat(), event.latLng.lng()]);
      });
      zoomListener = map.addListener("zoom_changed", () => setZoom(map.getZoom()));
      maps.event.addListenerOnce(map, "tilesloaded", () => {
        if (disposed) return;
        setTilesLoaded(true);
        window.dispatchEvent(new Event(MAP_DRAWN));
        const panel = map.getDiv().closest(".map-panel");
        if (panel) forgetCredits = awaitCredits(panel);
      });
      setContext({ map, maps, HtmlMarker: htmlMarkerClass(maps) });
    }).catch(() => {
      if (!disposed) fail("the script didn’t load (connection or API settings)");
    });

    return () => {
      disposed = true;
      forgetCredits?.();
      poiClickListener?.remove();
      zoomListener?.remove();
      window.removeEventListener("routable-google-auth-failure", handleAuthFailure);
    };
  }, []);

  // The map gets another height as the sheet does (a walk opened, changed, set off on): what it shows is framed anew.
  const walksRef = useRef(walks);
  walksRef.current = walks;
  const focusRef = useRef(focusPath); // during a walk the frame is the stretch or the stop, not every walk
  focusRef.current = draft?.path ?? focusPath;
  const pickingRef = useRef(picking), focusOfRef = useRef(focusOf);
  pickingRef.current = picking || Boolean(spots);
  focusOfRef.current = focusOf;
  function reframe() {
    if (cameraOwned.current || pickingRef.current || focusOfRef.current === "plan") return; // the walking camera re-aims itself; picking a place, with places on the map, or with some to plan around, you look around
    if (focusRef.current?.length) ask(() => fitPoints(context, focusRef.current)); // a walk's stretch or stop keeps its frame
    else if (!putBack.current) ask(() => fitWalks(context, walksRef.current));
  }
  // Google centers what it shows in the new box at once, so all of it would jump by half the change: the camera goes along, and nothing moves.
  // But Google glides to a view from what it drew last, as if the camera hadn't gone along. So a view asked for in the same step waits until
  // that has been drawn (below, after everyone who asks for one). The last one counts: each step has one view.
  const high = useRef(0), wish = useRef(null), under = useRef(false);
  useLayoutEffect(() => {
    const was = high.current;
    high.current = container.current.clientHeight;
    under.current = document.documentElement.classList.contains("profile-open"); // a page lay over the map until this step, or still does
    if (!context || !was || was === high.current) return;
    context.map.moveCamera(aimed(zoomAt(viewOf(context.map), 0, 0, 0, 0, (was - high.current) / 2)));
    wish.current = reframe;
  });
  /** Asks Google for a view. Where nobody sees the map go (a page or the pulled-up sheet is only just leaving it), and with Less motion, it's there at once. */
  function ask(view) {
    const { map } = context, box = map.getDiv().getBoundingClientRect(), sheet = document.querySelector(".bottom-sheet")?.getBoundingClientRect().top;
    const unseen = map.getDiv().closest(".map-panel") && (under.current || box.width < 900 && sheet < box.top + box.height / 4); // the walk logger's map is on such a page itself
    const atOnce = unseen || reducedMotion();
    if (wish.current && !atOnce) { wish.current = view; return; }
    wish.current = null;
    view();
    if (atOnce) map.moveCamera(aimed(viewOf(map)));
    placeNames.current?.();
  }
  useEffect(() => { // heights no step of ours brought: the window's own
    if (!context || typeof ResizeObserver === "undefined") return;
    let timer;
    const observer = new ResizeObserver(() => {
      const height = container.current?.clientHeight ?? 0;
      if (Math.abs(height - high.current) < 4) return;
      high.current = height;
      clearTimeout(timer);
      timer = setTimeout(reframe, 150);
    });
    observer.observe(container.current);
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, [context]); // eslint-disable-line react-hooks/exhaustive-deps -- it only asks refs

  // Exploring: our own place markers instead of Google's icons (or Google's if ours can't load). With a walk open: no place
  // icons at all, so only its stops show, unless you're picking a place for it.
  const focused = Boolean(activeWalkId) && !picking;
  // Level of detail: zoomed out, popular walks show only their glowing lines; from street level, all their stops.
  const cityView = zoom < POPULAR_STOPS_ZOOM;
  const overviewStops = useMemo(() => focused || draft || walk.stops.length || cityView ? [] : popularMapStops(walks, popularIds),
    [focused, draft, walk.stops.length, walks, popularIds, cityView]);
  const numbered = draft || walk.stops.length ? walk.stops : anchors; // on the list: the places you plan around
  const planned = useMemo(() => draft ?? (numbered === anchors ? { id: "anchors", stops: anchors } : null), [draft, numbered, anchors]);
  const pinned = useMemo(() => new Set([...overviewStops.map(({ stop }) => stop.placeId), ...numbered.map(stop => stop.placeId)]), [overviewStops, numbered]); // these have a pin
  // Stops that can get a photo card while browsing: every stop with a Google place on any route that at least one person
  // have completed (not only the few highlighted as popular), once per place.
  const photoStops = useMemo(() => {
    if (focused || walk.stops.length) return [];
    const seen = new Map();
    for (const item of walks) {
      if ((item.completedUsers ?? 0) < PHOTO_MIN_USERS) continue;
      for (const stop of item.stops ?? []) {
        if (stop.placeId && stop.point && !seen.has(stop.placeId)) seen.set(stop.placeId, { stop, walkId: item.id });
      }
    }
    return [...seen.values()];
  }, [focused, walk.stops.length, walks]);
  const closeUp = zoom >= PHOTO_ZOOM;
  const showPlaces = !focused && !nearbyFailed && zoom >= PLACES_MIN_ZOOM;
  // From zoom 15 (where our place data loads) park and T names are ours, on top of everything; Google's are off.
  // Our markers only where this view was searched (a tap on "Search this area"); elsewhere Google's own place icons,
  // which come with the map at no extra cost and open the same place card when tapped, from zoom 16 in (styleMode).
  const ownMarkers = showPlaces && nearby.length > 0 && !spots;
  const ourTopNames = ownMarkers && !parkNamesFailed;
  const mode = spots ? "explore" : styleMode({ focused, ownMarkers, zoom }); // our own places on the map: Google's icons would say the same twice
  useEffect(() => {
    if (!context) return;
    const base = MAP_STYLES[theme][mode];
    context.map.setOptions({ styles: ourTopNames ? [...base, ...HIDE_GOOGLE_PARK_T_NAMES] : base, clickableIcons: !focused });
  }, [context, focused, mode, ourTopNames, theme]);

  // Places for the area on screen (lib/nearby-places.mjs keeps each searched cell for the page). Searches are billed:
  // once the map has sat still for SETTLE_MS it searches one new cell on its own, none while the camera follows you
  // or a walking leg is navigated (those camera moves are not exploring), and "Search this area" fills the rest.
  // Also with a walk open: its park and T names come from the same data.
  const [unsearched, setUnsearched] = useState(0);
  const searchView = useRef(null);
  const navigating = Boolean(navCamera) || camera.active; // not cameraOwned: a ref object is always truthy, which turned off place search for good
  const autoCells = autoNewCells({ following, navigating });
  const autoCellsRef = useRef(autoCells);
  autoCellsRef.current = autoCells;
  useEffect(() => {
    if (!context || nearbyFailed) return;
    const { map } = context;
    let stale = false, timer = null;
    const load = maxNew => {
      if (map.getZoom() < PLACES_MIN_ZOOM) { setUnsearched(0); return; }
      const bounds = map.getBounds(), center = map.getCenter();
      if (!bounds || !center) return;
      const { north, south: mapSouth, east, west } = bounds.toJSON();
      // phones: the sheet covers the bottom of the map, so search the part you can see (its center first)
      // shortcut: wide screens search the whole map, though the side panel covers its left; measure the panel if that matters
      const div = map.getDiv(), covered = div.clientWidth < 900 && div.clientHeight ? Math.min(.8, sheetInset(map) / div.clientHeight) : 0;
      const south = mapSouth + (north - mapSouth) * covered;
      placesForView({ north, south, east, west }, [(north + south) / 2, center.lng()], { maxNew }).then(({ places, failed, parkNamesFailed: parksDown, unsearched: left }) => {
        if (stale) return;
        if (parksDown) setParkNamesFailed(true);
        if (failed && !places.length) setNearbyFailed(true);
        else setNearby(places);
        setUnsearched(left);
      });
    };
    searchView.current = () => load(MAX_NEW_CELLS);
    const settled = () => { clearTimeout(timer); timer = setTimeout(() => load(autoCellsRef.current), SETTLE_MS); };
    const idle = map.addListener("idle", settled);
    const moving = map.addListener("bounds_changed", () => clearTimeout(timer)); // still moving: wait for it to stop
    settled();
    return () => { stale = true; clearTimeout(timer); idle.remove(); moving.remove(); searchView.current = null; };
  }, [context, nearbyFailed]);

  // Our place markers that this zoom has reached (lib/nearby-places.mjs: prominent places show farther out), in prominence
  // order. The place you're looking at shows whatever the zoom: the search bar knows places this map hasn't loaded.
  const reached = useMemo(() => showPlaces && !spots ? nearby.filter(place => place.icon !== "train" && zoom >= minZoomFor(place) // T stations: names only
    && !(place.icon === "park" && !isRealPark(place)) && !pinned.has(place.placeId)) : [], [showPlaces, nearby, zoom, pinned, spots]);
  // What you could add to your walk, out of the way of the stops of popular walks, which only this map knows of.
  const spotted = useMemo(() => spots?.length ? clearOf(spots, overviewStops.map(({ stop }) => ({ placeId: stop.placeId, point: stop.point })), zoom) : NONE, [spots, overviewStops, zoom]);
  const alone = useMemo(() => {
    if (!marked?.name || pinned.has(marked.placeId) || reached.some(place => place.placeId === marked.placeId) || spotted.some(spot => spot.placeId === marked.placeId)) return null;
    const icon = placeIconFor(marked.type, marked.name);
    return { ...marked, icon, color: colorFor(icon) };
  }, [marked, pinned, reached, spotted]);
  const visiblePlaces = useMemo(() => alone ? [...reached, alone] : reached, [reached, alone]);

  // Park and T station names: always shown from zoom 15, on the top layer, in every mode. Other names and icons
  // give way to them. T stations get no marker, just the name with a small T.
  // (A park that's a stop on the open walk already has its name next to the stop.)
  const topNames = useMemo(() => {
    if (!ourTopNames) return [];
    const stopIds = new Set(numbered.map(stop => stop.placeId).filter(Boolean));
    // a popular park with a photo card already has its name on the card
    if (closeUp) for (const { stop } of photoStops) stopIds.add(stop.placeId);
    return parkAndTNames(nearby, zoom).filter(place => !stopIds.has(place.placeId) && place.placeId !== alone?.placeId); // its marker has it
  }, [ourTopNames, nearby, numbered, zoom, closeUp, photoStops, alone]);
  const topLabels = useRef([]);
  const topShown = useRef(new Set()); // park names on screen after the last check: they keep their spot as you zoom
  useEffect(() => {
    if (!context) return;
    const labels = topNames.map(place => {
      const station = place.icon === "train";
      // next to a park's icon while exploring; centered on the spot otherwise (T stations, or a walk is open)
      const beside = !station && !focused;
      const label = textLabel(context, { point: place.point, text: place.name, zIndex: MAP_LABEL_Z_INDEX + (station ? 10 : 20), // parks on top of all
        className: station ? "top-label t-label" : "top-label park-label", transform: beside ? "translate(14px,-50%)" : "translate(-50%,-50%)" });
      label.placeId = place.placeId;
      label.station = station;
      label.weight = station ? 0 : parkWeight(place);
      label.choose(place.placeId === chosen.current);
      return label;
    });
    topLabels.current = labels;
    return () => { for (const label of labels) label.setMap(null); topLabels.current = []; };
  }, [context, topNames, focused]);

  // Our markers, by place: places, the stops of popular walks, the open walk's stops. Only what changed is added or removed.
  const placeMarkers = useRef(new Map()), popularPins = useRef(new Map()), pins = useRef(new Map()), pinNames = useRef(new Map()), photoCards = useRef(new Map());
  useEffect(() => {
    if (!context) return;
    keep(placeMarkers.current, new Map(visiblePlaces.map(place => [place.placeId, place])), place => placeMarker(context, place,
      () => placeClick.current?.(place.placeId, { name: place.name, point: place.point, primaryType: place.type })));
    for (const place of visiblePlaces) placeMarkers.current.get(place.placeId).div.firstElementChild.classList.toggle("is-park", place.icon === "park" && place !== alone); // a park's name is drawn on top instead
  }, [context, visiblePlaces]); // eslint-disable-line react-hooks/exhaustive-deps
  const spotMarkers = useRef(new Map());
  useEffect(() => {
    if (!context) return;
    keep(spotMarkers.current, new Map(spotted.map(spot => [spot.placeId, spot])), spot => spotMarker(context, spot, () => spotClick.current?.(spot)), fadeOff);
    for (const spot of spotted) spotMarkers.current.get(spot.placeId).div.firstElementChild.classList.toggle("is-named", spot.named);
    placeNames.current?.();
  }, [context, spotted]);
  // Where the map has come to rest, for whoever says which places are on it. It holds still meanwhile, and nothing is asked of Google.
  const tellsView = Boolean(onView);
  useEffect(() => {
    if (!context || !tellsView) return;
    const { map } = context, tell = () => {
      const view = viewOf(map), { left = 0, bottom } = covered(view.width);
      if (view.width && view.height) viewed.current?.({ ...view, left, bottom: left ? bottom : sheetInset(map) });
    };
    const idle = map.addListener("idle", tell);
    tell();
    return () => idle.remove();
  }, [context, tellsView]);
  useImperativeHandle(closer, () => at => ask(() => context && (at ? fitPoints(context, [at]) : context.map.setZoom(Math.max(FIRST_LEVEL, Math.floor(context.map.getZoom())) + 1))), [context]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { for (const drawn of [placeMarkers, popularPins, pins, pinNames, spotMarkers]) keep(drawn.current, new Map()); }, []);

  useEffect(() => {
    if (!context) return;
    keep(popularPins.current, new Map(overviewStops.map(item => [item.key, item])), ({ stop, walkId }) => stopPin(context, stop, 28, () => {
      if (stop.placeId && placeClick.current) placeClick.current(stop.placeId, { name: stop.name, address: stop.address, point: stop.point, primaryType: stop.primaryType });
      else walkClick.current?.(walkId);
    }));
    for (const { key, stop, walkId } of overviewStops) dressPin(popularPins.current.get(key), stop.name, stopMarker(null, { icon: placeIconFor(stop.primaryType, stop.name), popular: true, favorite: Boolean(favoriteIds?.has(walkId)), completed: Boolean(completedIds?.has(walkId)), theme }));
  }, [context, overviewStops, favoriteIds, completedIds, theme]);

  // Zoomed in close: a photo card on every popular stop on screen, updated as you pan.
  useEffect(() => {
    if (!context || !closeUp || !photoStops.length) return;
    const { map } = context;
    const cards = photoCards.current;
    const update = () => {
      const bounds = map.getBounds();
      if (!bounds) return;
      const onScreen = photoStops.filter(({ stop }) => bounds.contains(mapPoint(stop.point)));
      keep(cards, new Map(onScreen.map(({ stop }) => [stop.placeId, stop])), stop => {
        const card = photoCard(context, stop, () => placeClick.current?.(stop.placeId, { name: stop.name, address: stop.address, point: stop.point, primaryType: stop.primaryType }));
        card.choose(stop.placeId === chosen.current);
        return card;
      });
    };
    const idle = map.addListener("idle", update);
    update();
    return () => { idle.remove(); keep(cards, new Map()); };
  }, [context, closeUp, photoStops]);

  // The place whose card is open, or was a moment ago: its marker is the chosen one, so the map and the card are about the
  // same spot. One of Google's own icons can't change: a ring of ours goes round it.
  const markedId = marked?.placeId;
  useEffect(() => {
    if (!context) return;
    for (const [id, marker] of [...placeMarkers.current, ...spotMarkers.current, ...popularPins.current, ...photoCards.current, ...topLabels.current.map(label => [label.placeId, label])]) marker.choose(id === markedId);
  }, [context, markedId, visiblePlaces, overviewStops, spotted]);
  const ringed = marked && !marked.name && !pinned.has(markedId) && ![...visiblePlaces, ...spotted].some(place => place.placeId === markedId) ? marked.point : null;
  useEffect(() => {
    if (!context || !ringed) return;
    const halo = document.createElement("span");
    halo.className = "place-halo";
    halo.append(document.createElement("i"));
    const marker = addHtmlMarker(context, { point: ringed, content: halo, transform: "none", zIndex: 1 });
    return () => { leave(halo, () => marker.setMap(null)); };
  }, [context, ringed]);

  // The map makes room for a place that the card covers or that's out of sight (roomFor, map-math.js): never further than it has
  // to, and never while it follows you. Google glides a panBy by itself, and a finger takes the map from it at once.
  function makeRoom([x, y], others = []) {
    const { map } = context, view = viewOf(map), { left = 0, bottom } = covered(view.width); // wide screens: the list stands at the left
    const [right, down] = roomFor([x - left, y], { width: view.width - left, edge: cardEdge(map) ?? view.height - (left ? bottom : sheetInset(map, walkCard.edge ?? restsAt(document.querySelector(".bottom-sheet")))) }, others); // where the sheet is now: the keyboard is on that place
    go(right, down);
  }
  function go(right, down) {
    const { map } = context;
    if (cameraOwned.current || !right && !down) return;
    if (reducedMotion()) { map.moveCamera(aimed(zoomAt(viewOf(map), 0, 0, 0, -right, -down))); return; }
    glided.current = performance.now();
    map.panBy(right, down);
  }
  // Beside a place's card: for all of the walk's pins once, as the card comes; after that only for one that's covered.
  const madeRoom = useRef(false);
  useEffect(() => {
    if (!context || !cardFor) { madeRoom.current = false; return; }
    const timer = setTimeout(() => {
      if (!cardBeside()) return;
      const at = screenOf(viewOf(context.map));
      makeRoom(at(cardFor.point), madeRoom.current ? [] : numbered.map(stop => at(stop.point)));
      madeRoom.current = true;
    }, reducedMotion() ? 0 : 50); // the card sets off first, unless nothing travels
    return () => clearTimeout(timer);
  }, [context, cardFor]); // eslint-disable-line react-hooks/exhaustive-deps -- only a place chosen moves the map
  // The keyboard reaches markers that are out of sight: the map comes to them.
  useEffect(() => {
    if (!context) return;
    const canvas = container.current;
    const onFocus = event => {
      if ("tapped" in document.documentElement.dataset) return; // a card that closes gives the focus back, and by hand the map is yours
      const { position } = [pins, popularPins, placeMarkers].flatMap(drawn => [...drawn.current.values()]).find(marker => marker.div.contains(event.target)) ?? {};
      if (position) makeRoom(screenOf(viewOf(context.map))([position.lat(), position.lng()]));
    };
    canvas.addEventListener("focusin", onFocus);
    return () => canvas.removeEventListener("focusin", onFocus);
  }, [context]); // eslint-disable-line react-hooks/exhaustive-deps
  // Picking a place for your walk: close enough in to see some, about the middle of the map you see.
  useEffect(() => {
    if (!context || !picking) return;
    const view = viewOf(context.map);
    if (view.zoom < LABEL_ZOOM) context.map.moveCamera(aimed(zoomAt(view, LABEL_ZOOM - view.zoom, (covered(view.width).left ?? 0) / 2)));
  }, [context, picking]);

  // Google's rules for crowded spots, most prominent place first:
  //  - from zoom 16 a place is its icon and its name together: it shows only if both fit clear of everything already
  //    shown (places, park and T names); otherwise the whole place waits for a closer zoom
  //  - at zoom 15, icons only, with room between them
  //  - never more places than the screen has room for (MARKER_AREA px² each)
  // Park icons always show (their names do), and so does the place you're looking at: it comes first, and the rest keeps clear
  // of it. Re-checked whenever the map settles.
  useEffect(() => {
    if (!context || (!visiblePlaces.length && !topNames.length)) return;
    const overlaps = (a, b, gap) => a.left < b.right + gap && a.right + gap > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top;
    let frame = 0;
    const declutter = () => {
      if (!container.current) return; // the map closed before this frame ran
      const fixed = [];
      const mapBox = container.current.getBoundingClientRect();
      const area = mapBox.width * mapBox.height;
      // The middle of the screen is where you're looking: when places compete, the one nearer the center wins.
      const cx = mapBox.left + mapBox.width / 2, cy = mapBox.top + mapBox.height / 2;
      const fromCenter = box => Math.hypot((box.left + box.right) / 2 - cx, (box.top + box.bottom) / 2 - cy);

      // Park and T names are drawn on top of everything else. They make way only for the stop names above; T names make way only for each
      // other; park names make way for each other and are capped for the screen size, like Google's (about 4 on a
      // phone at zoom 15, 6 at 16, 9 at 17). Order: names already showing keep their spot (no flicker as you zoom),
      // then real parks before plazas and playgrounds, then nearest the center. Everything else keeps clear of them.
      const tier = zoom >= 17 ? 2 : zoom >= LABEL_ZOOM ? 1 : 0; // zoom 15 / 16 / 17+
      const parkRoom = Math.min(MAX_PARK_NAMES[tier], Math.max(3, Math.round(area / [60000, 40000, 25000][tier])));
      // The open walk's own stop names (and a route's "4 min" label, and photo cards on popular stops) come first:
      // park and T names, and place icons, make way for them.
      const mine = placeMarkers.current.get(chosen.current)?.div.firstElementChild;
      mine?.classList.remove("poi-hidden");
      mine?.querySelector(".poi-name").classList.toggle("poi-name-hidden", photoCards.current.has(chosen.current)); // the card above it has its name
      const ours = [...container.current.querySelectorAll(".stop-label, .dir-route-duration, .map-photo-card:not([hidden])"), ...(mine?.children ?? [])]
        .map(element => element.getBoundingClientRect()).filter(box => box.width);
      fixed.push(...ours);
      const measured = topLabels.current.map(label => {
        const text = label.div.firstElementChild;
        text?.classList.remove("top-hidden");
        return { label, text, box: text?.getBoundingClientRect() };
      }).filter(item => item.text && item.box.width);
      const onScreen = box => box.right > mapBox.left && box.left < mapBox.right && box.bottom > mapBox.top && box.top < mapBox.bottom;
      const lookedAt = label => label.placeId === chosen.current;
      measured.sort((a, b) => (lookedAt(b.label) - lookedAt(a.label)) || (b.label.station - a.label.station)
        || (topShown.current.has(b.label.placeId) - topShown.current.has(a.label.placeId))
        || (a.label.weight - b.label.weight)
        || (fromCenter(a.box) - fromCenter(b.box)));
      const nowShown = new Set();
      const parkBoxes = [];
      const stationBoxes = [];
      let parks = 0;
      for (const { label, text, box } of measured) {
        const rivals = label.station ? stationBoxes : parkBoxes;
        const full = !label.station && onScreen(box) && parks >= parkRoom;
        if (!lookedAt(label) && (full || rivals.some(other => overlaps(box, other, 4)) || ours.some(other => overlaps(box, other, 4)))) { text.classList.add("top-hidden"); continue; }
        if (!label.station && onScreen(box)) parks += 1;
        rivals.push(box);
        fixed.push(box);
        nowShown.add(label.placeId);
      }
      topShown.current = nowShown;

      // Logger maps show icons farther out than zoom 15 too: fewer of them there, and parks count like any place.
      const farOut = zoom < PLACES_MIN_ZOOM;
      const room = farOut ? Math.min(MAX_PLACES_FAR_OUT, Math.max(4, Math.round(area / 30000)))
        : Math.min(MAX_PLACES[tier], Math.max(4, Math.round(area / [22000, 14000, 9000][tier])));
      const withNames = zoom >= LABEL_ZOOM;
      const taken = [...fixed];
      const union = (a, b) => ({ left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) });
      let count = 0;
      // parks first (their icons go with their names), then places by prominence tier, nearest the center first
      const items = visiblePlaces.map(place => {
        const button = placeMarkers.current.get(place.placeId)?.div.firstElementChild;
        return { place, button, distance: button ? fromCenter(button.querySelector(".poi-dot").getBoundingClientRect()) : Infinity };
      }).filter(item => item.button && item.button !== mine);
      items.sort((a, b) => (farOut ? 0 : (b.place.icon === "park") - (a.place.icon === "park"))
        || (minZoomFor(a.place) - minZoomFor(b.place)) || (a.distance - b.distance));
      for (const { place, button } of items) {
        const name = button.querySelector(".poi-name");
        button.classList.remove("poi-hidden");
        name.classList.remove("poi-name-hidden");
        const dot = button.querySelector(".poi-dot").getBoundingClientRect();
        if (place.icon === "park" && !farOut) {
          // a park's icon goes with its name: shown together, or (when a bigger park's name is in the way) not at all
          if (ourTopNames && !nowShown.has(place.placeId)) { button.classList.add("poi-hidden"); continue; }
          taken.push(dot); // parks don't use up the room for other places
          continue;
        }
        const nameBox = withNames ? name.getBoundingClientRect() : null;
        const unit = nameBox?.width ? union(dot, nameBox) : dot;
        const gap = withNames ? 6 : 10;
        if (!onScreen(unit)) continue; // off screen: doesn't use up the room
        if (count >= room || taken.some(other => overlaps(unit, other, gap))) { button.classList.add("poi-hidden"); continue; }
        taken.push(unit);
        count += 1;
      }
    };
    frame = requestAnimationFrame(declutter);
    const idle = context.map.addListener("idle", () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(declutter); });
    return () => { cancelAnimationFrame(frame); idle.remove(); };
  }, [context, visiblePlaces, zoom, topNames, focused, ourTopNames]);

  // City and neighborhood names in the app's font (CSS shows each set at its zoom levels).
  const sortNames = useRef(null); // the map holds still while you change a walk: its new pin asks for this itself
  useEffect(() => {
    if (!context) return;
    // in priority order: cities, then neighborhoods, then water and other features
    const labels = [
      ...CITIES.map(city => textLabel(context, { point: city.point, text: city.name, className: "city-label" })),
      ...NEIGHBORHOODS.map(hood => textLabel(context, { point: hood.point, text: hood.name, className: "hood-label" })),
      ...FEATURES.map(feature => textLabel(context, { point: feature.point, text: feature.name, className: `feature-label ${feature.kind}-label` })),
    ];
    // Names that would overlap one already shown, or a stop of the walk (with the ring it can have) or its name, wait for a closer
    // zoom (zoom 13 has more of them than fit).
    const overlaps = (a, b) => a.left < b.right + 6 && a.right + 6 > b.left && a.top < b.bottom + 4 && a.bottom + 4 > b.top;
    let frame = 0;
    const declutter = () => {
      const taken = [...pins.current.values()].map(pin => pin.div.getBoundingClientRect()).map(({ x, y }) => ({ left: x - 24, right: x + 24, top: y - 24, bottom: y + 24 }))
        .concat([...pinNames.current.values()].map(name => name.div.firstElementChild.getBoundingClientRect()).filter(box => box.width)); // no width: too far out for them
      for (const [text, box] of labels.map(label => label.div.firstElementChild).map(text => [text, text.getBoundingClientRect()])) {
        const shown = box.width > 0, hidden = shown && taken.some(other => overlaps(box, other)); // some aren't shown at this zoom
        text.classList.toggle("area-hidden", hidden);
        if (shown && !hidden) taken.push(box);
      }
    };
    const again = sortNames.current = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(declutter); };
    const idle = context.map.addListener("idle", again);
    return () => { cancelAnimationFrame(frame); idle.remove(); for (const label of labels) label.setMap(null); };
  }, [context]);

  // With a walk open the T lines step back, so the walk is the subject; they keep their colors for finding your station.
  const walkOpen = Boolean(activeWalkId);
  useEffect(() => {
    if (!context) return;
    const layer = new context.maps.TransitLayer();
    layer.setMap(transit ? context.map : null);
    const overlays = transit ? mbtaLines.lines.map(line => {
      const path = line.path.map(mapPoint);
      return {
        outline: new context.maps.Polyline({
          map: context.map, path, strokeColor: "#111111", strokeOpacity: walkOpen ? .18 : .3,
          clickable: false, zIndex: 12,
        }),
        color: new context.maps.Polyline({
          map: context.map, path, strokeColor: line.color, strokeOpacity: walkOpen ? .4 : .7,
          clickable: false, zIndex: 13,
        }),
      };
    }) : [];
    const resizeLines = () => {
      const weights = tLineWeights(context.map.getZoom());
      for (const overlay of overlays) {
        overlay.outline.setOptions({ strokeWeight: weights.outline });
        overlay.color.setOptions({ strokeWeight: weights.color });
      }
    };
    resizeLines();
    const zoomListener = context.map.addListener("zoom_changed", resizeLines);
    return () => {
      layer.setMap(null);
      zoomListener.remove();
      for (const overlay of overlays) {
        overlay.outline.setMap(null);
        overlay.color.setMap(null);
      }
    };
  }, [context, transit, walkOpen]);

  // The view to come back to is where the map last came to rest with the list on it.
  const listShown = !activeWalkId && !directions;
  useEffect(() => {
    if (!context || !listShown) return;
    const { map } = context;
    const idle = map.addListener("idle", () => { browseView.current = { center: map.getCenter().toJSON(), zoom: map.getZoom() }; });
    return () => idle.remove();
  }, [context, listShown]);

  // The walks' lines by walk and piece, and one string of dashes: what you're planning or, ahead of its real path, the walk you've just made of it.
  const routes = useRef(new Map()), dashes = useRef(null), thread = useRef(null);
  function string(now) {
    const was = thread.current, route = routes.current.get(`${(now ?? was)?.id} 0`);
    thread.current = now;
    if (was?.id !== now?.id && !route) return; // it comes, or goes, together with the walk whose place it takes: the walks' effect, below
    dashes.current?.setPath(now?.dashes ?? []);
    route?.setPath(now?.line ?? route.piece);
  }
  useThread(planned, walk, justMade, string);
  // What you've walked of the open walk lies over it in green, a line for each leg: once there they stay, and only get longer.
  const green = useRef({ lines: NONE, drawn: [] }), underWay = stopNow != null;
  function paintGreen(lines = green.current.lines) {
    green.current.lines = lines;
    if (!context) return; // it comes with the walks, below
    const { drawn } = green.current, looks = routeLooks({ active: true, completed: true, popular: popularIds?.has(walk.id) }, palette).slice(-2).map(look => ({ ...look, zIndex: look.zIndex + 4 }));
    lines.forEach((line, i) => {
      const leg = drawn[i] ??= routeLine(context);
      if (leg.piece !== line) leg.setPath(leg.piece = line);
      leg.dress(looks);
    });
    for (const leg of drawn.splice(lines.length)) leg.remove();
  }
  // A stop reached, or taken back; and the card you walk with, up over a stop or down again. (Google's centre is at once the one it glides to.)
  useArrival(walk, { stopNow, doneStops, skippedStops }, { ready: Boolean(context), draw: paintGreen, go,
    look: () => cameraOwned.current || context.map.getHeading?.() ? null : { view: viewOf(context.map), roof: bannerInset(context.map), // shortcut: a map that's turned stays as it is, until one with a map id is used
      left: container.current.closest(".map-panel")?.querySelector(".transit-toggle:not([data-aside])") ? BESIDE_BUTTONS : undefined } });
  useEffect(() => () => { for (const route of [...routes.current.values(), ...(dashes.current ? [dashes.current] : []), ...green.current.drawn]) route.remove(); }, []);
  const lastPalette = useRef(palette);
  const framed = useRef([]); // the walks the camera was last set for
  const settled = useRef(false); // the list's first walks have been framed
  const wasListed = useRef(false);
  // Done choosing filters, and none of the walks left can be seen: one move brings them in.
  useEffect(() => {
    if (!context || !listShown) return;
    const look = () => { if (framed.current.length && !anySeen(context, framed.current)) ask(() => fitWalks(context, framed.current)); };
    window.addEventListener(FILTERS_DONE, look);
    return () => window.removeEventListener(FILTERS_DONE, look);
  }, [context, listShown]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!context) return;
    const { map } = context;
    // a theme switch only recolors: the camera, the open walk and the browse view stay where they are
    const recolorOnly = lastPalette.current !== palette;
    lastPalette.current = palette;
    const wasActive = previousActiveWalk.current;
    const stayed = listShown && wasListed.current, cameBack = listShown && !wasListed.current; // from a walk, or from directions
    wasListed.current = listShown;
    // A walk with legs by T or bike has its walking pieces in `paths`; the ridden legs are drawn from their routes.
    const wanted = new Map(walks.filter(item => !isDraft(item)).flatMap(item => (item.paths ?? [item.path]).map((piece, i) => [`${item.id} ${i}`, { id: item.id, piece }])).filter(([, { piece }]) => piece.length));
    for (const [key, route] of routes.current) if (!wanted.has(key)) { route.remove(); routes.current.delete(key); }
    for (const [key, { id, piece }] of wanted) {
      const route = routes.current.get(key) ?? routeLine(context, () => walkClick.current?.(id)), active = id === activeWalkId;
      routes.current.set(key, route);
      if (route.piece !== piece) route.setPath(route.piece = piece);
      route.dress(routeLooks({ active, popular: popularIds?.has(id), favorite: favoriteIds?.has(id), completed: completedIds?.has(id) && !(active && underWay) }, palette), active); // walked again, it turns green anew
    }
    paintGreen();
    if (thread.current) dashes.current ??= routeLine(context);
    dashes.current?.dress(routeLooks({ draft: true }, palette));
    string(thread.current);
    const last = framed.current, same = wasActive === activeWalkId && walks.length === last.length
      && walks.every((item, i) => item.id === last[i].id && item.path === last[i].path && item.paths === last[i].paths);
    framed.current = walks;
    if (draft || recolorOnly || same || (stayed && (anchors.length || (settled.current && (filtering() || anySeen(context, walks)))))) {
      // keep the frame: a list that changed (filters, a search, friends' walks arriving) leaves the map where you left it
      // for as long as it shows one of the walks; with places to plan around it goes to those (the focus, below), not to the walks from there.
      // The walk you're changing has a rule of its own (below)
    } else if (cameBack && browseView.current) {
      wish.current = null;
      map.moveCamera(browseView.current); // at once: it's the map you left
      putBack.current = true;
    } else {
      putBack.current = false;
      if (listShown && walks.length) { browseView.current = null; settled.current = true; } // the list shows other walks, and the kept view isn't theirs
      ask(() => fitWalks(context, walks));
    }
    previousActiveWalk.current = activeWalkId;
  }, [context, walks, activeWalkId, underWay, popularIds, favoriteIds, completedIds, palette]); // eslint-disable-line react-hooks/exhaustive-deps
  const looked = useRef(null);
  useEffect(() => {
    if (!draft) looked.current = null;
    if (!context || !draft || picking) return;
    const was = looked.current;
    looked.current = draft;
    if (framesDraft(was, draft, point => stillClear(context, [point]), Boolean(spots))) ask(() => fitPoints(context, draft.path));
  }, [context, draft, picking]); // eslint-disable-line react-hooks/exhaustive-deps

  // In-app directions: dotted walking legs, solid bike and car legs, rides in their line's color, you and the destination.
  useEffect(() => {
    if (!context || !directions) return;
    const { map, maps } = context;
    const legs = directions.excursionLegs ?? [{
      path: directions.approachPath ?? [],
      destination: directions.destination,
      destinationName: directions.destinationName,
      duration: directions.duration,
    }];
    const overlays = directions.approachPath?.length ? [] : drawSegments(context, directions.segments, palette);
    const markers = [];
    if (directions.origin) {
      markers.push(locationDot(context, directions.origin));
    }
    for (const leg of legs) {
      markers.push(placePin(context, {
        point: leg.destination, name: leg.destinationName, placeId: leg.destinationPlaceId ?? directions.destinationPlaceId,
        primaryType: leg.destinationType ?? directions.destinationType, reached: leg.completed,
      }));
      const { path } = leg;
      if (path.length < 2) continue;
      overlays.push(new maps.Polyline({
        map, path: path.map(mapPoint), strokeColor: palette.line, strokeWeight: 4,
        strokeOpacity: leg.completed ? 0.75 : 0, clickable: false, zIndex: leg.completed ? 34 : 35,
        icons: leg.completed ? [] : [{
          icon: { path: maps.SymbolPath.CIRCLE, scale: 3, strokeOpacity: 0, fillColor: palette.line, fillOpacity: 1 },
          offset: "0", repeat: "11px",
        }],
      }));
      if (leg.completed || !leg.duration) continue;
      const middle = (path.length - 1) / 2;
      const before = path[Math.floor(middle)];
      const after = path[Math.ceil(middle)];
      markers.push(textLabel(context, {
        point: [(before[0] + after[0]) / 2, (before[1] + after[1]) / 2],
        text: leg.duration,
        className: "dir-route-duration",
        transform: "translate(-50%, -145%)",
      }));
    }
    return () => {
      for (const line of overlays) line.setMap(null);
      for (const marker of markers) marker.setMap(null);
    };
  }, [context, directions, palette]);

  // Legs of the open walk that you ride or bike.
  useEffect(() => {
    if (!context || !legSegments?.length) return;
    const overlays = drawSegments(context, legSegments, palette);
    return () => { for (const line of overlays) line.setMap(null); };
  }, [context, legSegments, palette]);

  // During a walk: frame the turn-by-turn step you're on, once (reframe, above, keeps it framed as the map changes).
  // After that the map moves only if something now covers part of it: its directions have come, the turns have grown taller.
  const framedFor = useRef(null);
  useEffect(() => {
    if (!context || !focusPath?.length || picking || cameraOwned.current) return;
    const frame = () => ask(() => fitPoints(context, focusPath)), again = () => { if (!cameraOwned.current && walkCard.edge >= walkCard.low && !stillClear(context, focusPath)) frame(); };
    // the same stretch, whose directions have come; or, on the list, places you may be looking at already, close enough to see where they are
    if (focusOf === "plan" ? context.map.getZoom() >= PLACES_MIN_ZOOM : focusOf && focusOf === framedFor.current) again(); else frame();
    framedFor.current = focusOf;
    const turns = focusOf && document.querySelector(TURNS);
    if (!turns || typeof ResizeObserver === "undefined") return;
    let tall = turns.offsetHeight;
    const grows = new ResizeObserver(() => { if (turns.offsetHeight > tall) again(); tall = turns.offsetHeight; });
    grows.observe(turns);
    return () => grows.disconnect();
  }, [context, focusPath, picking]); // eslint-disable-line react-hooks/exhaustive-deps

  // Frame the whole trip, or just the step the user tapped.
  useEffect(() => {
    if (!context || !directions || cameraOwned.current) return;
    if (directions.excursionLegs) {
      const points = directions.excursionLegs.flatMap(leg => [...leg.path, leg.destination]);
      ask(() => fitPoints(context, points, 44));
      return;
    }
    const segment = directions.focus != null ? directions.segments?.[directions.focus] : null;
    const points = segment?.path.length ? segment.path
      : [...(directions.origin ? [directions.origin] : []), directions.destination,
        ...(directions.approachPath ?? []), ...(directions.segments ?? []).flatMap(item => item.path)];
    ask(() => fitPoints(context, points));
  }, [context, directions]); // eslint-disable-line react-hooks/exhaustive-deps

  // Each stop's name stands where it isn't cut off and lies on nothing. Looked at when the walk or its view changes and when the map comes
  // to rest; pushed about, a name goes along with its pin. What you could add to the walk makes way for the names.
  const placeNames = useRef(null), firstName = useRef(null);
  placeNames.current = first => {
    if (first !== undefined) firstName.current = first;
    if (!context) return;
    const { map } = context, view = viewOf(map), at = screenOf(view), box = map.getDiv().getBoundingClientRect(), { left = 0, bottom } = covered(view.width);
    const all = stopKeys(numbered), keys = all.filter(key => pinNames.current.has(key)), chosen = keys.indexOf(all[firstName.current]), names = keys.map(key => pinNames.current.get(key));
    const stops = names.map(name => { const { lat, lng } = name.position.toJSON(), [x, y] = at([lat, lng]); return { x, y, ...(name.size ??= nameSize(name.div.firstElementChild.textContent)), was: name.side }; });
    const blocked = [...container.current.closest(".map-panel")?.querySelectorAll(".map-legend, .places-switch, .transit-toggle:not([data-aside])") ?? []].map(el => el.getBoundingClientRect())
      .filter(rect => rect.width).map(rect => ({ left: rect.left - box.left, right: rect.right - box.left, top: rect.top - box.top, bottom: rect.bottom - box.top }));
    const area = { left, right: view.width, top: 0, bottom: view.height - (left ? bottom : sheetInset(map)) }, sides = nameSides(stops, { area, blocked, first: chosen < 0 ? null : chosen });
    const boxes = sides.map((side, i) => side && NAME_SPOT[side](stops[i], i === chosen, area)), written = view.zoom < 15 ? [] : boxes.filter(Boolean);
    names.forEach((name, i) => { name.stand(sides[i], boxes[i] && (boxes[i].left + boxes[i].right) / 2 - stops[i].x); name.side = sides[i] ?? undefined; });
    for (const marker of spotMarkers.current.values()) {
      const { lat, lng } = marker.position.toJSON(), [x, y] = at([lat, lng]);
      marker.div.firstElementChild.classList.toggle("makes-way", written.some(name => x + 14 > name.left && x - 14 < name.right && y + 14 > name.top && y - 14 < name.bottom));
    }
  };
  useEffect(() => {
    if (!context) return;
    const idle = context.map.addListener("idle", () => placeNames.current());
    return () => idle.remove();
  }, [context]);

  // The numbered pins, one for each place, whatever changes around it: the open walk's stops or, on the list, the places you
  // plan around, which are the same pins once they're a walk. The chosen one is bigger, in its ring; the ones you've done turn
  // green with a check (a skipped one keeps its number).
  const strung = useRef(null); // what you're planning, as it was drawn last: only a change moves its pins
  useEffect(() => {
    if (!context) return;
    const keys = stopKeys(numbered), wanted = new Map(keys.map((key, i) => [key, numbered[i]])), real = justMade?.id === walk.id ? justMade : null;
    const joins = planned || real ? joining(strung.current, keys, real, walk) : null, off = joins ? fadeOff : undefined;
    strung.current = planned && keys;
    const joined = (key, marker) => { joinPin(marker.div.firstElementChild, joins?.get(key)); return marker; };
    keep(pins.current, wanted, (stop, key) => joined(key, stopPin(context, stop, 30, stopClick.current)), off);
    keep(pinNames.current, wanted, (stop, key) => joined(key, textLabel(context, { point: stop.point, text: stop.name, className: "stop-label", transform: BESIDE.right() })), off);
    const order = () => inOrder([...wanted.keys()].map(key => pins.current.get(key)).filter(Boolean));
    [...wanted].forEach(([key, stop], index) => {
      const pin = pins.current.get(key), looks = { popular: popularIds?.has(walk.id), favorite: favoriteIds?.has(walk.id), completed: completedIds?.has(walk.id) && !underWay, theme };
      const done = index < doneStops && !skippedStops.includes(index), turned = pin.done !== undefined && pin.done !== done;
      pin.done = done;
      pin.open = () => numbered === anchors ? placeClick.current?.(stop.placeId, { name: stop.name, point: stop.point, primaryType: stop.primaryType }) : stopClick.current?.(index);
      pin.added = order;
      dressPin(pin, `Stop ${index + 1}: ${stop.name}`, stopMarker(index + 1, { icon: placeIconFor(stop.primaryType, stop.name), done, ...looks }), joins || turned);
      for (const marker of [pin, pinNames.current.get(key)]) marker.choose(numbered === anchors ? stop.placeId === markedId : selected === index);
    });
    order();
    placeNames.current(numbered === anchors ? numbered.findIndex(stop => stop.placeId === markedId) : selected);
    if (joins) sortNames.current?.();
  }, [context, walk, numbered, markedId, selected, underWay, doneStops, skippedStops, popularIds, favoriteIds, completedIds, theme]);

  // Showing the live location and moving the camera are separate. Request one
  // recenter when location mode is enabled, then let the user pan freely while
  // subsequent GPS updates continue moving only the blue location dot.
  useEffect(() => {
    centerOnNextLocation.current = following;
  }, [following]);

  const dot = useRef(null);
  useEffect(() => {
    if (!context || !location || camera.active) { dot.current?.setMap(null); dot.current = null; return; } // following a leg: the walking camera draws you
    if (dot.current) dot.current.setPoint(location);
    else dot.current = locationDot(context, location);
    if (following && centerOnNextLocation.current) {
      ask(() => context.map.panTo(mapPoint(location)));
      centerOnNextLocation.current = false;
    }
  }, [context, location, following, camera.active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => dot.current?.setMap(null), []);

  // This step's view, if the map holds still for it: once Google has drawn that.
  useEffect(() => { if (wish.current) requestAnimationFrame(() => { const view = wish.current; wish.current = null; view?.(); }); });

  // A message of our own and the camera's buttons stand along the foot like Google's credits: the page keeps them clear of what covers the map, from the first frame.
  useLayoutEffect(() => { window.dispatchEvent(new Event(MAP_DRAWN)); }, [camera.status, camera.active, camera.mode, camera.canRotate]);

  // Which of our labels show at this zoom (see .zoom-* rules in app/styles.css).
  const level = areaLevel(zoom);
  const zoomClasses = [level.city && "zoom-city", level.hood && "zoom-hood", level.feature && "zoom-features", zoom >= 15 && "zoom-stops", zoom >= LABEL_ZOOM && "zoom-names"].filter(Boolean).join(" ");

  return <section className={`map google-map ${zoomClasses}`} data-loaded={tilesLoaded || Boolean(mapError)} aria-label="Interactive Boston map">
    <div className="google-map-canvas" ref={container}/>
    {/* until Google's tiles paint (seconds on a phone connection), the walk's own shape, drawn from data we already have */}
    {walk?.path?.length > 1 && <div className="map-sketch" aria-hidden="true" data-hidden={tilesLoaded || Boolean(mapError)}><RouteSketch walk={walk}/></div>}
    {onLocate && <button className="locate-toggle transit-toggle catalog-button" type="button" disabled={!context}
      aria-label={following ? "Stop showing my location" : "Show my location"} aria-pressed={following}
      title={following ? "Stop showing my location" : "Show my location"} onClick={onLocate}>
      <Icon name="locate" size={22}/><span className="map-button-label" aria-hidden="true">You</span>
    </button>}
    {showTransitToggle && <button className="transit-toggle catalog-button" type="button" disabled={!context}
      aria-label={transit ? "Hide T lines" : "Show T lines"} aria-pressed={transit}
      title={transit ? "Hide T lines" : "Show T lines"}
      onClick={() => setTransit(value => !value)}>
      <HugeiconsIcon icon={MetroIcon} aria-hidden="true" /><span className="map-button-label" aria-hidden="true">T lines</span>
    </button>}
    {/* the rest of the view, on a tap (Nearby Search is billed). Not on a walk under way: there the map moves for you, you aren't looking around */}
    {unsearched > 0 && !spots && !following && !navigating && stopNow == null && zoom >= PLACES_MIN_ZOOM &&
      <button type="button" className="search-area" onClick={() => searchView.current?.()}>
        <Icon name="search" size={18}/>Search this area</button>}
    {camera.active && <div className="nav-camera" role="group" aria-label="Map view">
      {camera.mode !== "follow" && <button type="button" className="nav-recenter" onClick={camera.recenter}>
        <Icon name="locate" size={18}/>{camera.mode === "overview" ? "Resume follow" : "Recenter"}</button>}
      {camera.canRotate && <button type="button" className="nav-camera-button" onClick={() => camera.setOrientation(camera.orientation === "north" ? "heading" : "north")}>
        <Icon name="arrow" size={20}/><span className="map-button-label">{camera.orientation === "north" ? "Heading up" : "North up"}</span></button>}
      <button type="button" className="nav-camera-button" aria-pressed={camera.mode === "overview"}
        onClick={camera.mode === "overview" ? camera.recenter : camera.overview}>
        <Icon name="fit" size={20}/><span className="map-button-label">Route</span></button>
    </div>}
    {(mapError || !context || locationStatus || camera.status) && <div className="map-notice" role={mapError ? "alert" : "status"}>{mapError || locationStatus || camera.status || "Loading the map…"}
      {!mapError && locationStatus && onLocationRetry && <button type="button" className="inline-link map-notice-action" onClick={onLocationRetry}>Retry</button>}</div>}
  </section>;
}
