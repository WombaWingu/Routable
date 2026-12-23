"use client";

// The walking camera's one owner (policy: lib/nav-camera.mjs). While a walking leg is followed, only this moves the
// map: one requestAnimationFrame loop eases toward the latest target and writes with moveCamera, capped at ~30 Hz,
// and stops when settled. A pan, pinch, double tap, wheel or arrow key hands the map to the walker (manual) until Recenter.
// GPS fixes and the eased camera live in refs; React only hears about coarse state (mode, status).

import { useCallback, useEffect, useRef, useState } from "react";
import { project, WALK_CARD } from "./map-math";
import { reducedMotion } from "./motion";
import {
  cameraHeading, easeCamera, followZoom, lookAheadCenter, markerAngle, nextQuality, settled, walkerCourse, FOLLOW_ZOOMS,
} from "../lib/nav-camera.mjs";

const ORIENTATION_KEY = "routable.navOrientation.v1";
const WRITE_EVERY_MS = 33;

function walkerGlyph() {
  const span = document.createElement("span");
  span.className = "walker";
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg class="walker-arrow" viewBox="0 0 24 24"><path d="M12 5 17.5 18 12 15 6.5 18Z"/></svg>`;
  return span;
}

/**
 * nav: null when not following a walking leg, else { session, fix, metersToTurn, overview }. fix is the latest
 * { point, accuracy, course, speed, at } or null before the first one. view() measures { height, top, bottom } of the
 * clear map; fit(points) frames points once (overview).
 */
export function useNavigationCamera({ context, nav, view, fit, palette }) {
  const active = Boolean(context && nav);
  const [mode, setMode] = useState("follow");             // follow | manual | overview
  const [orientation, setOrientationState] = useState("heading"); // heading | north
  const [canRotate, setCanRotate] = useState(false);       // only a vector map turns
  const [status, setStatus] = useState("");
  const state = useRef({ fixes: [], quality: "good", held: null, course: null, zoom: FOLLOW_ZOOMS[1], shown: null, target: null });
  const loop = useRef({ frame: 0, last: 0, wrote: 0 });
  // From the first usable fix to the end of the leg, other camera writers in the map (fits, recenters) stand back,
  // in manual and overview too: the leg's preview frame stays until then.
  const owned = useRef(false);
  const walker = useRef(null);
  const ring = useRef(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const effectiveOrientation = canRotate ? orientation : "north";
  const canRotateRef = useRef(canRotate);
  canRotateRef.current = canRotate;
  const orientRef = useRef(effectiveOrientation);
  orientRef.current = effectiveOrientation;
  const viewRef = useRef(view);
  viewRef.current = view;

  useEffect(() => {
    try { if (localStorage.getItem(ORIENTATION_KEY) === "north") setOrientationState("north"); } catch {}
  }, []);

  // Whether this map can turn at all (vector renderer). Raster maps follow north up.
  useEffect(() => {
    if (!context) return;
    const read = () => setCanRotate(context.map.getRenderingType?.() === "VECTOR");
    read();
    const listener = context.map.addListener("renderingtype_changed", read);
    return () => listener.remove();
  }, [context]);

  const stop = useCallback(() => { cancelAnimationFrame(loop.current.frame); loop.current.frame = 0; }, []);

  const writeGlyph = useCallback(heading => {
    const arrow = walker.current?.div.querySelector(".walker");
    if (!arrow) return;
    const angle = markerAngle(state.current.course ?? state.current.held, heading);
    arrow.dataset.course = angle == null ? "" : "on";
    if (angle != null) arrow.style.setProperty("--walker-turn", `${angle}deg`);
  }, []);

  const run = useCallback(() => {
    if (loop.current.frame || !context) return;
    loop.current.last = 0;
    const tick = now => {
      loop.current.frame = 0;
      const s = state.current;
      if (!s.target || modeRef.current !== "follow" || document.visibilityState === "hidden") return;
      const dt = loop.current.last ? Math.min(100, now - loop.current.last) : 16.7;
      loop.current.last = now;
      s.shown = easeCamera(s.shown, s.target, dt, { reduce: reducedMotion() });
      const done = settled(s.shown, s.target);
      if (done || now - loop.current.wrote >= WRITE_EVERY_MS) {
        loop.current.wrote = now;
        context.map.moveCamera({ center: { lat: s.shown.center[0], lng: s.shown.center[1] }, heading: s.shown.heading, tilt: 0, zoom: s.shown.zoom });
        writeGlyph(s.shown.heading);
      }
      if (!done) loop.current.frame = requestAnimationFrame(tick);
    };
    loop.current.frame = requestAnimationFrame(tick);
  }, [context, writeGlyph]);

  /** The view as it is, to ease from. */
  const here = useCallback(() => {
    const center = context.map.getCenter();
    return center ? { center: [center.lat(), center.lng()], heading: context.map.getHeading?.() ?? 0, zoom: context.map.getZoom() } : null;
  }, [context]);

  // Where the camera should be for the latest fix. Never before a usable fix: the leg's preview frame stays.
  const retarget = useCallback(() => {
    const s = state.current, fix = s.fixes.at(-1);
    if (!fix || !context) return;
    const heading = cameraHeading(orientRef.current, s.course, s.held);
    const box = viewRef.current?.();
    if (!box?.height) return;
    const zoom = canRotateRef.current ? s.zoom : Math.round(s.zoom); // raster maps only show whole zoom levels
    const center = lookAheadCenter(fix.point, heading, zoom, box), from = s.shown ? null : here();
    // a leg's first frame: over to you from the stop you were at, unless that's further than the map shows, or the other zoom
    if (from?.zoom === zoom) {
      const [[a, b], [c, d]] = [from.center, center].map(spot => project(spot, zoom));
      if (Math.hypot(c - a, d - b) < Math.max(box.width, box.height)) s.shown = from;
    }
    s.target = { center, heading, zoom };
    owned.current = true;
    if (modeRef.current === "follow") run();
  }, [context, run, here]);

  // A new leg (or the end of one): start over in follow, forget the old leg's fixes.
  const session = nav?.session ?? null;
  useEffect(() => {
    state.current = { fixes: [], quality: "good", held: null, course: null, zoom: FOLLOW_ZOOMS[1], shown: null, target: null };
    setMode("follow");
    setStatus("");
    return () => { stop(); owned.current = false; };
  }, [session, stop]);

  // The walker: an arrow when the course is known, a dot when it isn't; a ring of uncertainty when the fix is rough.
  const fix = nav?.fix ?? null;
  useEffect(() => {
    if (!active) return;
    const { map, maps, HtmlMarker } = context;
    walker.current = new HtmlMarker({ map, point: [0, 0], content: walkerGlyph(), zIndex: 42 });
    walker.current.div.style.visibility = "hidden";
    ring.current = new maps.Circle({ map: null, clickable: false, strokeWeight: 1, zIndex: 3 });
    return () => { walker.current?.setMap(null); ring.current?.setMap(null); walker.current = ring.current = null; };
  }, [active, context]);

  useEffect(() => {
    if (!ring.current) return;
    ring.current.setOptions({ fillColor: palette.gps, fillOpacity: 0.14, strokeColor: palette.gps, strokeOpacity: 0.5 });
  }, [palette, active]);

  useEffect(() => {
    if (!active || !fix?.point) return;
    const s = state.current;
    s.fixes = [...s.fixes.slice(-4), fix];
    s.quality = nextQuality(s.quality, fix.accuracy);
    s.course = s.quality === "good" ? walkerCourse(s.fixes, fix.at ?? Date.now()) : null;
    if (s.course != null) s.held = s.course; // weak fix: freeze on the last trustworthy direction
    s.zoom = followZoom(nav.metersToTurn, s.zoom);
    walker.current?.setPoint(fix.point);
    if (walker.current) walker.current.div.style.visibility = "";
    ring.current?.setOptions({ map: s.quality === "rough" && fix.accuracy ? context.map : null, center: { lat: fix.point[0], lng: fix.point[1] }, radius: fix.accuracy ?? 0 });
    writeGlyph(s.shown?.heading ?? context.map.getHeading?.() ?? 0);
    setStatus(s.quality === "rough" ? "Location is approximate"
      : orientRef.current === "heading" && s.held == null ? "Direction unavailable. It shows once you’re walking." : "");
    retarget();
  }, [active, fix, nav?.metersToTurn, context, retarget, writeGlyph]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real input hands the map over. Programmatic moves fire zoom/heading events too, so only these count.
  useEffect(() => {
    if (!active) return;
    const { map } = context;
    const div = map.getDiv();
    const takeOver = () => { if (modeRef.current === "follow") { stop(); setMode("manual"); } };
    const drag = map.addListener("dragstart", takeOver), twice = map.addListener("dblclick", takeOver); // a double tap zooms
    const pinch = event => { if (event.touches?.length > 1) takeOver(); };
    const keys = event => { if (/^(Arrow|\+|-|=|PageUp|PageDown|Home|End)/.test(event.key)) takeOver(); };
    div.addEventListener("wheel", takeOver, { passive: true });
    div.addEventListener("touchstart", pinch, { passive: true });
    div.addEventListener("keydown", keys);
    // the sheet or banner changing size moves the clear area: re-aim (never refits the whole leg)
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => retarget());
    resize?.observe(div);
    const onCard = event => { if (event.detail === "goes") retarget(); }; // the card you walk with goes up or down over the map
    window.addEventListener(WALK_CARD, onCard);
    // hidden: stop drawing; back: wait for a fresh fix (old ones are stale by then)
    const visible = () => { if (document.visibilityState === "hidden") stop(); };
    document.addEventListener("visibilitychange", visible);
    return () => {
      drag.remove(); twice.remove();
      div.removeEventListener("wheel", takeOver);
      div.removeEventListener("touchstart", pinch);
      div.removeEventListener("keydown", keys);
      resize?.disconnect();
      window.removeEventListener(WALK_CARD, onCard);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [active, context, stop, retarget]);

  const recenter = useCallback(() => {
    if (!context) return;
    state.current.shown = here(); // ease from wherever the walker left the map
    modeRef.current = "follow";
    setMode("follow");
    retarget();
  }, [context, retarget, here]);

  const overview = useCallback(() => {
    stop();
    modeRef.current = "overview";
    setMode("overview");
    state.current.shown = null;
    if (nav?.overview?.length) fit(nav.overview); // fitBounds also sets a flat, north-up view
  }, [stop, fit, nav?.overview]);

  const setOrientation = useCallback(next => {
    setOrientationState(next);
    orientRef.current = next;
    try { localStorage.setItem(ORIENTATION_KEY, next); } catch {}
    if (modeRef.current === "follow") retarget();
  }, [retarget]);

  return { active, owned, mode, orientation: effectiveOrientation, canRotate, status, recenter, overview, setOrientation };
}
