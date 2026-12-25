"use client";

// Whether a replay ends with your map of Boston (app/living-city/ending.js) instead of its own last picture: only with the switch on, for a walk
// of yours, and if the city, our list of places and the painting are all there as the film comes to its reflection. If anything is missing, late
// or fails, nothing says so and the ending is the one there was. Settled once each time through the film, so it never changes half-way.

import { useEffect, useRef, useState } from "react";
import { livingCityOn } from "../../lib/features.mjs";
import { keepOnMap, onYourMap } from "../../lib/own-storage.mjs";
import { DUR } from "../motion";
import { loadCity } from "./load";

const BEGINS = 1200; // ms: the replay is open by then and the film runs. The ending isn't needed for ten seconds
/**
 * photos: how many the end shows, which its panel makes room for. dialog: the replay's.
 * Returns { lit: it ends with the lights this time, words: [the line, what it's about], area: the one neighborhood new with it, from: when they come (ms), unsettled:
 * its panel is to be drawn once unseen, to know the room it takes, layer: where it's painted, settle(there), on(), at(), fit(), play(…), finish() }.
 */
export function useEnding({ completion, completions, walks, story, dialog, photos }) {
  const mine = Boolean(livingCityOn && completion && story), [arrival, setArrival] = useState(null), [size, setSize] = useState(""), [lit, setLit] = useState(false); // arrival: { kit, found }, what this walk brings to the map
  const layer = useRef(null), ending = useRef(null), settled = useRef(null), played = useRef(false), foot = useRef(0), painted = useRef(null); // settled: null until the reflection, then whether it's lit. foot: where the words begin. painted: { key, made }, what's in the layer, and for which screen
  useEffect(() => {
    if (!mine) return;
    let here = true;
    const soon = setTimeout(() => loadCity().then(async kit => { const found = await kit.arriving(completion, completions, walks); if (here) setArrival(found && { kit, found }); }).catch(() => {}), BEGINS);
    const watch = new ResizeObserver(() => setSize(`${dialog.current.clientWidth} ${dialog.current.clientHeight}`));
    watch.observe(dialog.current);
    return () => { here = false; clearTimeout(soon); watch.disconnect(); };
  }, [mine]); // eslint-disable-line react-hooks/exhaustive-deps -- the walk it opened with
  useEffect(() => {
    if (!arrival || !size) return;
    const [w, h] = size.split(" ").map(Number), box = dialog.current, panel = box.querySelector(".replay-end.is-lit"); // over the postcard it's where it was
    if (panel) foot.current = panel.offsetTop + 20; // the first of its ground is nearly clear
    const key = `${size} ${photos}`;
    if (painted.current?.key === key) { ending.current = painted.current.made; layer.current.hidden = false; return () => { if (!played.current) ending.current = null; }; } // turned, and turned back: it's all still here
    const turned = layer.current.hidden = Boolean(painted.current && painted.current.key.split(" ")[0] !== String(w)); // what's there was painted for a screen of another shape
    let wanted = true;
    arrival.kit.paintEnding(layer.current, { w, h, top: box.querySelector(".replay-top").getBoundingClientRect().bottom + 8, foot: foot.current }, story, arrival.found, () => wanted).then(made => {
      if (!wanted) return;
      ending.current = made; if (!made) return;
      painted.current = { key, made }; layer.current.hidden = false; layer.current.style.transform = "";
      if (!played.current) return;
      made.draw(made.total); // it was resting
      if (turned) layer.current.animate({ opacity: [0, 1] }, { duration: DUR.base });
    }, () => {});
    return () => { wanted = false; if (!played.current) ending.current = null; };
  }, [arrival, size, photos]); // eslint-disable-line react-hooks/exhaustive-deps

  return { lit, words: arrival?.found.words, area: arrival?.found.area, from: ending.current?.words ?? 0, unsettled: Boolean(arrival) && !lit, layer,
    /** The film has come to its reflection (`there`), or it's back before that. */
    settle(there) {
      if (there === Boolean(settled.current)) return;
      settled.current = there ? { lit: Boolean(ending.current) } : null; played.current = false;
      setLit(Boolean(settled.current?.lit));
    },
    on: () => Boolean(settled.current?.lit),
    /** Where its camera is, in the walk's metres; null while it's the film's. */
    at: () => played.current ? ending.current?.at : null,
    /** The words have grown, or shrunk again: the picture moves up with them. */
    fit() { const moved = (dialog.current.querySelector(".replay-end.is-lit")?.offsetTop + 20 - foot.current) / 2; layer.current.style.transform = moved < -1 ? `translateY(${moved}px)` : ""; },
    /** Plays it, once each time through; asked again (the postcard was put away), it's simply there. each(0 to 1): how far the film has given way. Returns how to stop. */
    play({ still, from, each }) {
      const again = played.current, made = ending.current; let gone = false;
      played.current = true;
      if (again || !made) { made?.draw(made.total); each(1); return () => {}; } // no ending: turned just now, and it's being painted anew
      return made.play({ still, from, each: t => { if (!gone) each(Math.min(1, t / DUR.large)); gone = t > DUR.moment; }, // by then the film has faded: drawing on would cost more than all the rest
        onNamed: () => keepOnMap({ unseen: Object.fromEntries(Object.entries(onYourMap().unseen).filter(([, id]) => id !== completion.id)) }) }); // its neighborhoods have been set in here: Me stands still
    },
    /** A tap on the picture while it plays: its last frame, now. */
    finish() { ending.current?.finish(); } };
}
