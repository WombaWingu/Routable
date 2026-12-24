"use client";

// The first walk you ever save: its line comes off the map and lands, small, in a row of its own over the walk's buttons, in their
// bar, that says where to find it. Once; after that the heart says enough (app/use-saved.js › neverSaved). A screen reader hears the
// same words from the heart.

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFadesOut } from "./fades-out";
import { DUR, EASE, move, reducedMotion, shifted } from "./motion";
import { ROUTE_THEME } from "../lib/map-style.mjs";
import { laidOver, sketchRoute } from "../lib/route-sketch.mjs";

const SIZE = 44, STAYS = 4000;

/** `screenPath`: a ref to the map's own answer to where a path lies on the screen. `onGone`: it has been up long enough, or was touched. */
export function Keepsake({ walk, words: [title, where], screenPath, onGone }) {
  const note = useRef(null), drawn = useRef(null), drawing = useMemo(() => sketchRoute(walk.path, walk.stops, SIZE, 3), [walk]);
  useFadesOut(note);
  useLayoutEffect(() => walk.path?.length > 1 ? comeOff(drawn.current, note.current, drawing.line, screenPath.current?.(walk.path)) : undefined, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, as it's saved
  useEffect(() => {
    const timer = setTimeout(onGone, STAYS);
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <p ref={note} className="keepsake" aria-hidden="true" onClick={onGone}>
    {drawing && <svg width={SIZE} height={SIZE}><path ref={drawn} d={drawing.d}/></svg>}
    <span><b>{title}</b>{where}</span>
  </p>;
}

/** Takes the walk's line from where it lies on the screen (`there`) to where the note draws it, over everything between, finer as it gets smaller.
 *  If it can't be seen there, the note just has its drawing. Returns what happens when the note is taken away: a copy still on its way fades as it goes. */
function comeOff(drawn, note, line, there) {
  if (!there || reducedMotion()) return;
  const { x, y, scale } = laidOver(line, there), middle = SIZE / 2 * scale, { left, top } = drawn.ownerSVGElement.getBoundingClientRect();
  if (SIZE * scale > Math.max(innerWidth, innerHeight) || !document.elementFromPoint(x + middle, y + middle)?.closest(".map-panel")) return;
  const flight = document.createElementNS("http://www.w3.org/2000/svg", "svg"), copy = drawn.cloneNode();
  flight.setAttribute("class", "keepsake-flight");
  flight.append(copy);
  document.body.append(flight);
  drawn.style.visibility = "hidden";
  let gone = false;
  move(copy, { opacity: 1 }, { from: { opacity: 0 }, at: 50, ms: DUR.answer, ease: "ease" });
  move(copy, { transform: `translate(${left}px, ${top - shifted(note)}px) scale(1)`, strokeWidth: getComputedStyle(drawn).strokeWidth },
    { from: { transform: `translate(${x}px, ${y}px) scale(${scale})`, strokeWidth: `${ROUTE_THEME.lineWeight}px` }, at: 50, ms: DUR.map, ease: EASE.thread })
    .then(() => { flight.remove(); if (!gone) drawn.style.visibility = ""; });
  return () => {
    gone = true;
    drawn.style.visibility = "";
    if (getComputedStyle(copy).opacity > 0) move(copy, { opacity: 0 }, { ms: DUR.answer, ease: "ease" }).then(() => flight.remove());
    else flight.remove();
  };
}
