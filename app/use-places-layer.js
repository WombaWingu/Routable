"use client";

// "Places" while you put a walk together: what's around, from our own lists (lib/places-layer.mjs), for both maps and for the
// list beside them, which always say the same. Looking around never asks Google anything.
//
// It's there the first time you plan. Put away, it stays away for as long as this tab is open, whatever you change about the
// walk. The map says where it is once it has come to rest (`look`), so pushing it about draws nothing anew.

import { useCallback, useEffect, useMemo, useState } from "react";
import { isOurs, loadOpenPlaces, openPlacesNow } from "../lib/open-places.mjs";
import { PLACE_FACTS } from "../lib/place-facts.mjs";
import { around, FIRST_LEVEL, layerPlaces, listOf, spotsFor } from "../lib/places-layer.mjs";

const KEY = "routable.placesOff", NONE = [];
const kept = () => { try { return globalThis.sessionStorage?.getItem(KEY) === "1"; } catch { return false; } };

/** Our own list of places, read once and only when it's needed: { open: the list, or null; asking: null, "loading" or "failed"; retry }. */
export function useOpenPlaces(needed) {
  const [open, setOpen] = useState(openPlacesNow), [asking, setAsking] = useState(null), [tries, setTries] = useState(0);
  useEffect(() => {
    if (!needed || open) return;
    let stale = false;
    setAsking("loading");
    loadOpenPlaces().then(list => { if (!stale) { setOpen(list); setAsking(null); } })
      .catch(() => { if (!stale) setAsking("failed"); }); // the places of our own walks are there all the same
    return () => { stale = true; };
  }, [needed, open, tries]);
  return { open, asking, retry: () => setTries(n => n + 1) };
}

/**
 * active: a walk is being put together. curated: buildSuggestData's places. stops: the walk so far, [{ placeId, name, point }].
 * from: the point the next stop would be reached from, or null.
 * Returns { active, on, toggle, look, retry, spots (null while there's no layer), list, note, about, sure }.
 * sure: what about() says is all we know; until our list has come, a stop of ours would be counted at a guess.
 * note: "far" (too far out for pins), "loading", "failed" or "none"; null when the pins speak for themselves.
 */
export function usePlacesLayer({ active, curated, stops, from }) {
  const [off, setOff] = useState(kept), [view, look] = useState(null);
  const on = active && !off, needed = on || active && stops.some(stop => isOurs(stop.placeId)); // put away, a walk with a place of ours still adds up
  const { open, asking, retry } = useOpenPlaces(needed);

  const places = useMemo(() => active ? layerPlaces(curated, open, PLACE_FACTS) : NONE, [active, curated, open]);
  const known = useMemo(() => new Map(places.flatMap(place => place.keys.map(key => [key, place]))), [places]);
  const near = useMemo(() => on && view ? around(spotsFor(places, view.zoom, stops), view) : NONE, [on, view, places, stops]);
  const list = useMemo(() => on && view ? listOf(near, { view, from }) : NONE, [on, view, near, from]);
  const note = !on || !view ? null : view.zoom < FIRST_LEVEL ? "far" : asking ?? (list.length ? null : "none");

  const toggle = useCallback(() => setOff(was => {
    try { sessionStorage[was ? "removeItem" : "setItem"](KEY, "1"); } catch { /* no storage: it holds until the page goes */ }
    return !was;
  }), []);
  /** What we know of a stop, for lib/walk-check.mjs: a person's facts first, then our list's, then what the stop brings along. */
  const about = useCallback(stop => {
    const place = known.get(stop.placeId), facts = PLACE_FACTS.get(stop.placeId) ?? place?.facts ?? {};
    return { visitTime: facts.visitTime, cost: facts.cost, hours: place?.hours ?? stop.hours ?? null, guess: place?.guess ?? NONE };
  }, [known]);

  return { active, on, toggle, look, retry, spots: on ? near : null, list, note, about, sure: Boolean(open) || asking === "failed" };
}
