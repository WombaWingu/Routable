"use client";

// "Places" while you put a walk together: what's around, from our own lists (lib/places-layer.mjs), for both maps and for the
// list beside them, which always say the same. Looking around never asks Google anything.
//
// It's there the first time you plan. Put away, it stays away for as long as this tab is open, whatever you change about the
// walk. The map says where it is once it has come to rest (`look`), so pushing it about draws nothing anew.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isOurs } from "../lib/our-ids.mjs";
import { PLACE_FACTS } from "../lib/place-facts.mjs";
import { FIRST_LEVEL } from "./map-math";

const KEY = "routable.placesOff", NONE = [];
const switchBox = () => { const box = document.querySelector(".places-switch")?.getBoundingClientRect(); return box ? [{ left: box.left, top: box.top, right: box.right, bottom: box.bottom }] : NONE; }; // it lies on the map, whose corner is the screen's
const kept = () => { try { return globalThis.sessionStorage?.getItem(KEY) === "1"; } catch { return false; } };

// One list, one piece of code to use it and one request for each, however many parts of the page want them: the map, the walks from a
// start, the search, the editor. Neither is there until something asks (app/list-kit.jsx).
let shared = { kit: null, asking: null }, wantsList = false;
const watchers = new Set(), say = now => { shared = now; for (const tell of watchers) tell(); };
const watch = tell => { watchers.add(tell); return () => watchers.delete(tell); }, now = () => shared;
async function ask(withList = true) {
  wantsList ||= withList;
  if (shared.asking === "loading" || shared.kit && (shared.kit.list || !wantsList)) return;
  say({ ...shared, asking: "loading" });
  try {
    const { kitFor, loadOpenPlaces } = await Promise.race([import("./list-kit"), new Promise((_, giveUp) => setTimeout(giveUp, 12_000))]); // as long as the list itself is given
    if (!shared.kit) say({ kit: kitFor(null), asking: wantsList ? "loading" : null }); // the places of our own walks needn't wait for the list
    if (wantsList) say({ kit: kitFor(await loadOpenPlaces()), asking: null });
  } catch { say({ ...shared, asking: "failed" }); } // and they're there without it
}
/**
 * What our own list of places answers, once something needs it: { kit: kitFor's (app/list-kit.jsx), or null; asking: null, "loading" or "failed"; retry, due, coming }.
 * due: the code is wanted, and isn't here yet. coming: the code or the list, from the moment it's wanted, before it has even been asked for.
 * withList: false when the code is wanted and the list isn't. A failed try is made again the next time it's needed.
 */
export function useListKit(needed, withList = true) {
  const { kit, asking: was } = useSyncExternalStore(watch, now, now), asked = useRef(false);
  useEffect(() => { // in a moment of its own: said in the middle of showing something, React would finish everything at once, and a status filled as it appears isn't read out
    if (!needed) return;
    const soon = setTimeout(() => { asked.current = true; ask(withList); }, 0);
    return () => { clearTimeout(soon); asked.current = false; };
  }, [needed, withList]);
  const asking = needed && !asked.current && was === "failed" ? "loading" : was; // it's about to be tried again: an earlier failure isn't the answer to this
  return { kit, asking, retry: ask, due: needed && !kit && asking !== "failed", coming: needed && asking !== "failed" && (!kit || withList && !kit.list) };
}

/**
 * active: a walk is being put together. curated: buildSuggestData's places. stops: the walk so far, [{ placeId, name, point }].
 * from: the point the next stop would be reached from, or null. ownMap: it's the app's own map they're on, not Google's (layerPlaces).
 * Returns { kit, active, on, toggle, look, retry, spots (null while there's no layer), list, note, sees(point), about, sure, failed }.
 * sure: what about() says is all we know; until our list has come, a stop of ours would be counted at a guess. failed: not even the switch could be had.
 * note: "far" (too far out for pins, or for any here), "loading", "failed" or "none"; null when the pins speak for themselves.
 */
export function usePlacesLayer({ active, curated, stops, from, ownMap }) {
  const [off, setOff] = useState(kept), [view, setView] = useState(null), look = useCallback(now => setView({ ...now, over: switchBox() }), []);
  const on = active && !off, needed = on || active && stops.some(stop => isOurs(stop.placeId)); // put away, a walk with a place of ours still adds up
  const { kit, asking, coming, retry } = useListKit(active, needed); // the switch itself is in it: put away, it still has to be there to press

  const places = useMemo(() => active && kit ? kit.places(curated, { ownMap }) : NONE, [active, curated, kit, ownMap]);
  const known = useMemo(() => new Map(places.flatMap(place => place.keys.map(key => [key, place]))), [places]);
  const near = useMemo(() => on && view && kit ? kit.seen(places, view, stops) : NONE, [on, view, kit, places, stops]);
  const list = useMemo(() => on && view && kit ? kit.rows(near, { view, from }) : NONE, [on, view, kit, near, from]);
  const hidden = on && view && kit && !list.length && kit.rows(places, { view }).length > 0; // there are some, only not with a pin from this far out
  const note = !on || !view ? null : view.zoom < FIRST_LEVEL ? "far" : asking ?? (coming ? "loading" : list.length ? null : hidden ? "far" : "none");
  const sees = point => Boolean(view && kit?.rows([{ point }], { view }).length); // whether a point is on the part of the map you can see

  const toggle = useCallback(() => setOff(was => {
    try { sessionStorage[was ? "removeItem" : "setItem"](KEY, "1"); } catch { /* no storage: it holds until the page goes */ }
    return !was;
  }), []);
  /** What we know of a stop, for lib/walk-check.mjs: a person's facts first, then our list's, then what the stop brings along. */
  const about = useCallback(stop => {
    const place = known.get(stop.placeId), facts = PLACE_FACTS.get(stop.placeId) ?? place?.facts ?? {};
    return { visitTime: facts.visitTime, cost: facts.cost, hours: place?.hours ?? stop.hours ?? null, closed: place?.closed ?? NONE, guess: PLACE_FACTS.has(stop.placeId) ? NONE : place?.guess ?? NONE };
  }, [known]);

  return { kit, active, on, toggle, look, retry: () => retry(), spots: on ? near : null, list, note, sees, about, sure: Boolean(kit) && (Boolean(kit.list) || !needed || asking === "failed"), failed: active && !kit && asking === "failed" };
}
