"use client";

// In-app directions in the bottom sheet: from your location to a stop or place, walking, by bike, by T or by car.
// Summary (time, distance, arrival, fare), then a timeline of walk and ride segments. Tapping a
// segment zooms the map to it.

import { useState } from "react";
import { Icon } from "./icons";
import { distanceLabel, minutesLabel, timeLabel } from "../lib/directions.mjs";
import { isOurs } from "../lib/open-places.mjs";

export const TRAVEL_MODES = [["WALKING", "Walk", "walk"], ["BICYCLING", "Bike", "bike"], ["TRANSIT", "T", "train"], ["DRIVING", "Drive", "car"]];
const APPLE_MODE = { WALKING: "w", TRANSIT: "r", DRIVING: "d" }; // Apple Maps has no bike mode: walking
const GOOGLE_MODE = { WALKING: "walking", BICYCLING: "bicycling", TRANSIT: "transit", DRIVING: "driving" };
const LOADING = { WALKING: "walking", BICYCLING: "bike", TRANSIT: "transit", DRIVING: "driving" };
const SEGMENT = { walk: ["Walk", "walk"], bike: ["Bike", "bike"], drive: ["Drive", "car"] };

function WalkSegment({ segment, last, target, focused, onFocus }) {
  const [open, setOpen] = useState(false);
  const to = segment.toStop ?? (last ? target : null);
  const [verb, icon] = SEGMENT[segment.kind] ?? SEGMENT.walk;
  return <li className={`dir-seg ${segment.kind} ${focused ? "focused" : ""}`}>
    <span className="dir-rail" aria-hidden="true"><Icon name={icon} size={16}/></span>
    <div className="dir-seg-body">
      <button type="button" className="dir-seg-head" onClick={onFocus}>
        <strong>{verb} {minutesLabel(segment.minutes)}</strong>
        <span>{distanceLabel(segment.meters)}{to ? ` to ${to}` : ""}</span>
      </button>
      {segment.steps.length > 0 && <button type="button" className="dir-steps-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        {open ? "Hide steps" : `${segment.steps.length} ${segment.steps.length === 1 ? "step" : "steps"}`}<Icon name={open ? "chevronUp" : "chevronDown"} size={14}/>
      </button>}
      {open && <ol className="dir-steps">{segment.steps.map((step, i) => <li key={i}>
        <span>{step.instruction}{step.note && <small>{step.note}</small>}</span>
        {step.meters > 0 && <em>{distanceLabel(step.meters)}</em>}
      </li>)}</ol>}
    </div>
  </li>;
}

function TransitSegment({ segment, focused, onFocus }) {
  const { line } = segment;
  return <li className={`dir-seg transit ${focused ? "focused" : ""}`} style={{ "--line": line.color }}>
    <span className="dir-rail" aria-hidden="true"><Icon name="train" size={16}/></span>
    <div className="dir-seg-body">
      <button type="button" className="dir-seg-head" onClick={onFocus}>
        <span className="dir-line-chip" style={{ background: line.color, color: line.textColor }}>{line.short ?? line.name}</span>
        <strong>{line.name}{segment.headsign ? ` toward ${segment.headsign}` : ""}</strong>
      </button>
      <p className="dir-ride">
        {segment.departAt && <span>Leaves <b>{timeLabel(segment.departAt)}</b> from {segment.from}</span>}
        {!segment.departAt && segment.from && <span>From {segment.from}</span>}
        <span>{segment.stops != null ? `${segment.stops} ${segment.stops === 1 ? "stop" : "stops"} · ` : ""}{minutesLabel(segment.minutes)} · get off at <b>{segment.to}</b></span>
      </p>
    </div>
  </li>;
}

export function DirectionsPanel({ target, mode, onMode, state, focus, onFocus, onBack, onRetry, arrive = null }) {
  const { status, result, error, noLocation = false, denied = false } = state;
  const lost = status === "error" && noLocation;
  const appleMaps = `https://maps.apple.com/?daddr=${target.point.join(",")}&dirflg=${APPLE_MODE[mode] ?? "w"}`;
  const googleMaps = `https://www.google.com/maps/dir/?api=1&destination=${target.point.join(",")}${target.placeId && !isOurs(target.placeId) ? `&destination_place_id=${target.placeId}` : ""}&travelmode=${GOOGLE_MODE[mode] ?? "walking"}`;

  return <div className="directions-panel">
    <button type="button" className="back-link" onClick={onBack}><Icon name="arrowLeft" size={18}/>Back</button>
    {/* the row the slim sheet keeps above the nav: where you're going and how long */}
    <div className="dir-head">
      <h2 id="directions-title">To {target.name}</h2>
      {status === "ready" && result && <span className="dir-eta">{minutesLabel(result.minutes)}</span>}
    </div>
    {/* location off: the error below says so once, and the modes wait until there's a start point */}
    {!lost && <p className="dir-from"><span className="dir-dot" aria-hidden="true"/>From your location</p>}

    {!lost && <div className="travel-modes dir-modes" role="group" aria-label="Travel mode">
      {TRAVEL_MODES.map(([value, label, icon]) => <button key={value} type="button"
        aria-pressed={mode === value} onClick={() => onMode(value)}><Icon name={icon} size={16}/>{label}</button>)}
    </div>}

    {status === "locating" && <p className="dir-status" role="status"><span className="spinner" aria-hidden="true"/>Finding your location…</p>}
    {status === "loading" && <p className="dir-status" role="status"><span className="spinner" aria-hidden="true"/>Getting {LOADING[mode] ?? "walking"} directions…</p>}
    {status === "error" && <div className="dir-error" role="alert">
      <p>{error}</p>
      {/* Google Maps finds you on its own, so it's the way forward when Routable can't. */}
      <a className="catalog-button dir-error-primary" href={googleMaps} target="_blank" rel="noreferrer">Open in Google Maps <Icon name="external" size={14}/></a>
      <a className="catalog-button dir-error-link" href={appleMaps} target="_blank" rel="noreferrer">Apple Maps <Icon name="external" size={14}/></a>
      {/* denied: the browser won't ask again, so say where to switch it on instead of a retry that can't work */}
      {denied ? <p className="dir-error-help">To use your location, allow it for this site in your browser’s settings (on iPhone: Settings › Apps › Safari › Location), then reopen directions.</p>
        : <button type="button" className="catalog-button" onClick={onRetry}>Try again</button>}
      {/* already standing at the first stop: start the walk without a location */}
      {arrive && lost && <button type="button" className="catalog-button" onClick={arrive.onArrive}><Icon name="check" size={18}/>{arrive.label}</button>}
    </div>}

    {status === "ready" && result && <>
      <div className="dir-summary">
        <span>{distanceLabel(result.meters)} · arrive {timeLabel(result.arriveAt)}{result.fare ? ` · ${result.fare}` : ""}</span>
        {mode === "BICYCLING" && <small className="dir-bike-note">Bluebikes docks are all over Boston and Cambridge.</small>}
        {mode === "DRIVING" && <small className="dir-bike-note">Includes current traffic. Parking near many stops is tight; the T is often quicker.</small>}
        {focus != null && <button type="button" className="dir-show-all" onClick={() => onFocus(null)}>Show whole route</button>}
      </div>
      {result.warnings.length > 0 && <p className="route-warning">{result.warnings.join(" ")}</p>}
      {/* close to the first stop: the big button; still far away, a quiet link, so one stray tap can't start the walk */}
      {arrive?.near && <button type="button" className="catalog-button dir-arrive" onClick={arrive.onArrive}>
        <Icon name="check" size={18}/>{arrive.label}</button>}
      <ol className="dir-timeline">
        {result.segments.map((segment, i) => segment.kind === "transit"
          ? <TransitSegment key={i} segment={segment} focused={focus === i} onFocus={() => onFocus(i)}/>
          : <WalkSegment key={i} segment={segment} last={i === result.segments.length - 1} target={target.name} focused={focus === i} onFocus={() => onFocus(i)}/>)}
        <li className="dir-seg end"><span className="dir-rail" aria-hidden="true"><Icon name="check" size={16}/></span>
          <div className="dir-seg-body"><strong>{target.name}</strong></div></li>
      </ol>
      {arrive && !arrive.near && <p className="dir-arrive-quiet">Already at the stop:{" "}
        <button type="button" className="inline-link" onClick={arrive.onArrive}>{arrive.label}</button></p>}
    </>}

    {/* A web page can't follow you with the screen locked, so pocket navigation is handed to the phone's map app. */}
    {status !== "error" && <p className="dir-voice">Phone in your pocket? Open this leg for spoken turns:{" "}
      <a href={appleMaps} target="_blank" rel="noreferrer">Apple Maps <Icon name="external" size={13}/></a>{" "}
      <a href={googleMaps} target="_blank" rel="noreferrer">Google Maps <Icon name="external" size={13}/></a></p>}
  </div>;
}

