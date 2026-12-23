"use client";

// Turn-by-turn banner over the map while you're doing a walk: the next turn, how far to it, what comes
// after, and arrows to step through by hand. With location on, it moves to the next step as you walk.
// On a walking leg with a compass, the arrow becomes a needle pointing at the next turn (lib/heading.mjs).

import { useEffect, useRef, useState } from "react";
import { useFadesOut } from "./fades-out";
import { Icon } from "./icons";
import { DUR, reducedMotion } from "./motion";
import { CompassDial, useCompass } from "./compass-dial";
import { distanceLabel, timeLabel } from "../lib/directions.mjs";
import { maneuverIcon } from "../lib/legs.mjs";

const NO_FIX = { off: "Location is off", none: "No location right now", vague: "Your location is only approximate" };
const VERB = { WALKING: "Walking", BICYCLING: "Biking", TRANSIT: "By T" };

// Cue animations on the dial (or the plain arrow). Reduced motion keeps the colour flash and swaps movement for a blink.
const BLINK = [{ opacity: 1 }, { opacity: 0.5 }, { opacity: 1 }];
const CUE_MOTION = {
  "heads-up": [[{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], { duration: 240 }],
  ready: [[{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], { duration: 200, iterations: 2 }],
  wrong: [[{ transform: "rotate(0)" }, { transform: "rotate(-4deg)" }, { transform: "rotate(4deg)" }, { transform: "rotate(0)" }], { duration: 100, iterations: 3 }],
};

function playCue(el, name) {
  if (!el?.animate) return;
  const reduce = reducedMotion();
  const easing = "cubic-bezier(0.23, 1, 0.32, 1)";
  if (["left", "right", "ahead", "arrive"].includes(name)) {
    const flash = getComputedStyle(document.documentElement).getPropertyValue("--route").trim();
    el.animate([{ backgroundColor: flash }, { backgroundColor: flash, offset: 0.66 }, {}], { duration: 450, easing });
    return;
  }
  const [frames, options] = CUE_MOTION[name] ?? [];
  if (frames) el.animate(reduce ? BLINK : frames, { ...options, ...(reduce && { duration: DUR.base, iterations: 1 }), easing });
}

export function NavBanner({ leg, mode, entry, steps, index, metersLeft, onIndex, onHide, onRetry, compass = null, cue = null, buzz = null, onBuzz, here = null, lost = null, off = null, nextBelow = false }) {
  const status = entry?.status ?? "loading";
  const current = steps[index];
  const next = steps[index + 1];
  // how far until this step's turn, read after the instruction: "Turn left onto Hanover St · in 320 ft"
  // the last stretch keeps its number: "120 ft to go" instead of nothing
  const howFar = metersLeft != null ? (current?.kind === "arrive" ? `${distanceLabel(metersLeft)} to go` : `in ${distanceLabel(metersLeft)}`)
    : current?.meters ? `for ${distanceLabel(current.meters)}` : "";
  const ready = status === "ready" && Boolean(current);

  // at the stop the needle stops: a bearing to a point 0 m away is GPS noise
  const dial = useCompass(mode === "WALKING" && ready && !here, compass?.bearing ?? null);
  const live = dial.status === "live" && ready && compass != null;
  // In compass mode the text names the turn you're heading for, and "Then" looks one further ahead.
  const upcoming = live && next ? next : current;
  const then = live ? steps[index + 2] : next;

  // Glance first: the turn and how far. "Then", the step arrows and Buzz wait behind the chevron.
  const [open, setOpen] = useState(false);
  // no location: the banner can't follow you, so a next-turn arrow joins the glance row (the rest stays behind the chevron,
  // so the map keeps most of the screen)
  const cueTarget = useRef(null);
  useEffect(() => { if (cue) playCue(cueTarget.current, cue.name); }, [cue]);

  const banner = useRef(null);
  useFadesOut(banner); // you're there, or you've put it away

  return <section ref={banner} className={`nav-banner${live ? " is-compass" : ""}`} aria-label={`Directions to ${leg.to.name}`}>
    <div className="nav-top">
      {live ? <CompassDial ref={cueTarget} needle={dial.needle} rough={compass.rough}/>
        : <span ref={cueTarget} className="nav-arrow" aria-hidden="true">
          <Icon name={ready ? maneuverIcon(current) : mode === "TRANSIT" ? "train" : mode === "BICYCLING" ? "bike" : "walk"} size={32}/>
        </span>}
      <div className="nav-text">
        {here ? <>
          {/* close to the stop on a good fix: ask, never move on by itself */}
          <strong key="here" className="nav-here" aria-live="polite">You’re here: {here.name}</strong>
          <button type="button" className="nav-here-button" onClick={here.onArrive}>{here.label ?? "I’m here"}</button>
        </> : ready ? <>
          {/* only the instruction is live: a screen reader hears each new turn, not every few metres */}
          <strong aria-live="polite">{upcoming.instruction}</strong>
          {/* compass mode: the turn's symbol beside the distance, where the needle can never cover it */}
          {howFar && <span className="nav-distance">{live && maneuverIcon(upcoming) !== "straight" && maneuverIcon(upcoming) !== "arrive"
            && <Icon name={maneuverIcon(upcoming)} size={24}/>}{howFar}</span>}
          {!live && current.departAt && <small>Leaves {timeLabel(current.departAt)}</small>}
          {!live && current.note && <small>{current.note}</small>}
          {live && dial.calibrate && <small>Wave your phone in a figure 8</small>}
          {dial.status === "ask" && <button type="button" className="nav-compass-ask" onClick={dial.request}>
            <Icon name="locate" size={15}/>Use compass</button>}
        </> : status === "error" ? <>
          <strong role="alert">Couldn’t load directions</strong>
          <small>Check your connection, then try again.</small>
        </> : <>
          <strong>Getting directions…</strong>
          <span className="nav-distance">{VERB[mode] ?? "Walking"} to {leg.to.name}</span>
        </>}
      </div>
      <span className="nav-side">
        <button type="button" className="nav-hide" aria-label="Hide directions" onClick={onHide}><Icon name="close" size={18}/></button>
        {status === "ready" && steps.length > 0 && <button type="button" className="nav-more" aria-expanded={open}
          aria-controls="nav-details" aria-label={open ? "Fewer details" : "Next turns and options"} onClick={() => setOpen(value => !value)}>
          <Icon name={open ? "chevronUp" : "chevronDown"} size={18}/></button>}
      </span>
    </div>

    {lost && status === "ready" && <p className="nav-lost" role="status">
      <span>{NO_FIX[lost]}{nextBelow ? ". Tap Next turn below." : ", so step through the turns yourself."}</span>
      {!open && !nextBelow && index < steps.length - 1 && <button type="button" className="nav-lost-next" onClick={() => onIndex(index + 1)}>Next turn<Icon name="arrow" size={15}/></button>}</p>}
    {/* most detours are on purpose, and new directions are billed: said once in words, and what happens is your tap */}
    {off && !lost && <div className="nav-lost nav-off">
      <span role="status">{off.state === "failed" ? "Couldn’t get new directions. The route on the map still goes there." : "You’re off the route."}</span>
      <span className="nav-off-ways">
        <button type="button" className="nav-lost-next is-main" aria-disabled={off.state === "busy"} onClick={off.onNew}>
          {off.state === "busy" ? "Getting directions…" : off.state === "failed" ? "Try again" : "New directions"}</button>
        <button type="button" className="nav-lost-next" onClick={off.onKeep}>Keep going</button>
      </span></div>}
    {status === "ready" && steps.length > 0 && open && <div className="nav-bottom" id="nav-details">
      <span className="nav-then">
        {then ? <>Then <Icon name={maneuverIcon(then)} size={15}/><span>{then.instruction}</span></> : <span>{VERB[mode] ?? "Walking"} to {leg.to.name}</span>}
      </span>
      <span className="nav-controls">
        {buzz != null && <button type="button" className="nav-buzz" aria-pressed={buzz} onClick={onBuzz}>Buzz</button>}
        <button type="button" aria-label="Previous step" disabled={index === 0} onClick={() => onIndex(index - 1)}><Icon name="arrowLeft" size={16}/></button>
        <button type="button" aria-label="Next step" disabled={index >= steps.length - 1} onClick={() => onIndex(index + 1)}><Icon name="arrow" size={16}/></button>
      </span>
    </div>}
    {status === "error" && <div className="nav-bottom"><button type="button" className="nav-retry" onClick={onRetry}>Try again</button></div>}
  </section>;
}
