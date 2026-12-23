"use client";

// The City Thread on the map: the line of what you're planning goes along with every change, from the first two places you choose
// on the list to the last stop you move in the editor. Once it's a walk, its real path draws itself over the dashes. The arithmetic
// is lib/thread.mjs; this plays it, and both maps draw what it says.

import { useLayoutEffect, useRef } from "react";
import { drawOver, restring, stopShares } from "../lib/thread.mjs";
import { drawn, DUR, EASE, reaches, reducedMotion } from "./motion";

export const isDraft = walk => String(walk?.id).startsWith("draft:");

/** Runs `step(time)` with 0 to 1 over `ms`, frame by frame, from `at` on. Its clock starts with its first frame, as the browser's own movements'
 *  do: what a slow phone still has to do before that would eat into the way. Returns how to stop it. */
export function run(ms, step, at = performance.now()) {
  const called = performance.now();
  let frame = 0, late = 0;
  const next = () => {
    const time = Math.min(1, Math.max(0, (performance.now() - late - at) / ms));
    frame = time < 1 ? requestAnimationFrame(next) : 0;
    step(time);
  };
  next();
  if (frame) {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { late = performance.now() - called; frame = requestAnimationFrame(next); });
  }
  return () => cancelAnimationFrame(frame);
}

/** On a phone the list, pulled up, covers the map. */
const covered = () => innerWidth < 900 && scrollY - (document.querySelector(".sheet-peek-mark")?.offsetTop ?? 0) > 40;

/** `plan`: what you're planning ({ id, stops, changed: the stop your last change was about }), `walk` the open one, `made` says it has just
 *  become real: { id, at: when its path sets off, joined: how many of its stops the dashes joined, for one put together around places you
 *  chose; left out for one you've saved, which had them all }. `draw` is told what the line looks like, for every frame of a change:
 *  { id, dashes }, for a walk just made with `line`, what's there of its real path; null when there's nothing to say. */
export function useThread(plan, walk, made, draw) {
  const show = useRef(draw), last = useRef(null); // its shape as it's drawn now, null when you're not planning
  show.current = draw;
  useLayoutEffect(() => {
    if (!plan) { last.current = null; show.current(null); return; }
    const { id, changed } = plan, stops = plan.stops.map(stop => ({ id: stop.id, at: stop.point })), shape = last.current;
    const put = shape => { last.current = shape; show.current({ id, dashes: shape.map(knot => knot.at) }); };
    const at = shape && JSON.stringify(shape) !== JSON.stringify(stops) && !reducedMotion() && restring(shape, stops, changed);
    if (!at) { put(stops); return; }
    const ms = stops.length < shape.filter(knot => !knot.old).length ? DUR.moderate : DUR.large;
    let stop = null;
    // Under the list it waits, and goes once you can see it: from the shape you saw last to the plan as it is by then.
    const start = () => { if (!stop && !covered()) stop = run(ms, time => put(at(drawn(time)))); };
    for (const moves of ["scroll", "resize"]) addEventListener(moves, start, { passive: true });
    start();
    return () => { stop?.(); for (const moves of ["scroll", "resize"]) removeEventListener(moves, start); };
  }, [plan]);
  useLayoutEffect(() => {
    if (!made || walk?.id !== made.id || reducedMotion()) return;
    const at = drawOver(walk, made.joined), ms = made.joined === undefined ? DUR.moment : DUR.large;
    const stop = run(ms, time => show.current(time < 1 ? { id: made.id, ...at(drawn(time)) } : null), made.at);
    return () => { stop(); show.current(null); };
  }, [made]); // eslint-disable-line react-hooks/exhaustive-deps -- it comes with its walk
}

/** The pins go along with that line: when each new one joins, by its key (performance.now()). Null when the map shows another walk altogether,
 *  where everything is simply there. `was`: the keys strung so far, null when you weren't planning. */
export function joining(was, keys, made, walk) {
  if (!was || (!made && keys.length > 1 && !was.some(key => keys.includes(key)))) return null;
  const now = performance.now(), shares = made && stopShares(walk), ahead = DUR.large - DUR.base; // it's up by the time the line gets to it
  const at = i => made ? made.at + Math.max(0, reaches(shares[i]) * DUR.large - ahead)
    : now + (keys.length < 2 ? 0 : i === keys.length - 1 ? DUR.base : DUR.instant); // the first of all has no line to wait for
  return new Map(keys.map((key, i) => [key, at(i)]).filter(([key]) => !was.includes(key)));
}
/** A pin that has just been put on the map comes up at its time; one that comes into view later is simply there. */
export function joinPin(pin, at) {
  const less = reducedMotion(), now = performance.now();
  if (at + DUR.quick > now) pin.animate([{ opacity: 0, ...(!less && { scale: .8 }) }, {}], { duration: DUR.quick, delay: less ? 0 : Math.max(0, at - now), easing: less ? "ease" : EASE.out, fill: "backwards" });
}
