"use client";

// Arriving at a stop, the same on both maps. Its number turns green, and so does the way there, once, from the last stop to this one, as you
// walked it. The map makes room for the two of them, between the note that you've arrived and the card that comes up. Taken back, all of it goes
// back; at any other moment (after a reload, in another theme, back at a stop) what you've walked is simply there. How much of the walk that is,
// lib/thread.mjs works out, and how far the map goes, map-math.js.

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { walkedLegs } from "../lib/thread.mjs";
import { cardBeside, noteFoot, roomWithCard, screenOf, WALK_CARD, walkCard } from "./map-math";
import { drawer, drawn, DUR, reducedMotion } from "./motion";
import { run } from "./use-thread";

/** `stopNow`: the stop you're at or on your way to, null when you aren't walking. `doneStops`: how many are behind you, with this one once you're
 *  there. `skippedStops`: the ones you left out. `draw(lines)` is told what you've walked, a line for each leg, at every frame it grows. `ready`: the
 *  map is there. `look()` says how it stands: { view, aim: the view it's gliding to, left: where a stop is clear of its buttons, roof: where the
 *  turns end }, or null while it isn't ours to move; `go(right, down)` moves it. */
export function useArrival(walk, { stopNow, doneStops, skippedStops }, { draw, ready, look, go }) {
  const { legs, upTo, lines } = useMemo(() => walkedLegs(walk), [walk]), there = stopNow != null && doneStops > stopNow;
  const before = stop => { do stop--; while (skippedStops.includes(stop)); return stop; }; // the last one you were at before it

  const goal = upTo(before(doneStops)), green = useRef({ far: 0 }).current;
  green.put = far => { green.far = far; draw(lines(far)); };
  useLayoutEffect(() => {
    const same = green.id === walk.id && green.stopNow === stopNow, turned = same && green.there !== there, from = green.far;
    Object.assign(green, { id: walk.id, stopNow, there, goal });
    if (same && !turned && green.stop) return; // on its way, and nothing about you has changed: the walk is only a new object
    green.stop?.();
    green.stop = null;
    if (!turned || from === goal || reducedMotion()) { green.put(goal); return; }
    const [ms, how, at] = there ? [DUR.map, drawn, performance.now() + DUR.stagger] : [DUR.base, drawer]; // the card sets off first; back, it goes with the card
    green.stop = run(ms, time => { green.put(from + (green.goal - from) * how(time)); if (time === 1) green.stop = null; }, at);
  }, [legs, goal, stopNow, there]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => green.stop?.(), [green]);

  // The card has come up over the stop, or gone down again: by hand, or because you've arrived.
  const lent = useRef(null), room = useRef(null), was = useRef(null);
  room.current = arriving => {
    const stop = walk.stops[stopNow]?.point, map = stop && !cardBeside() ? look() : null;
    if (!map) return;
    const { view, aim = view, left, roof } = map, then = screenOf(aim), way = there ? legs.slice(Math.max(0, before(stopNow)), stopNow).flat().reverse() : null;
    const [right, down] = roomWithCard(lent, walkCard, { width: view.width, left, roof: way ? noteFoot() : roof, zoom: view.zoom, arriving }, screenOf(view)(stop), then(stop), way?.map(then));
    if (right || down) go(right, down);
  };
  useEffect(() => {
    const onCard = event => { if (event.detail === "rests") room.current(false); };
    window.addEventListener(WALK_CARD, onCard);
    return () => window.removeEventListener(WALK_CARD, onCard);
  }, []);
  useEffect(() => { // before the map's own look at the leg: by then the room it lent is back
    if (!ready) return;
    const last = was.current, same = last?.id === walk.id && last.stopNow === stopNow;
    was.current = { id: walk.id, stopNow };
    if (!same) lent.current = null; // another stretch, which the map frames
    if (!there) { if (same) room.current(false); return; }
    // the card sets off first; at a stop you've come back to, the map frames the walk first
    const timer = setTimeout(() => room.current(true), !same ? DUR.large : reducedMotion() ? 0 : DUR.stagger);
    return () => clearTimeout(timer);
  }, [ready, walk.id, stopNow, there]);
}
