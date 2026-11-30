"use client";

// Variant "Verdict": arriving asks one question. Picking the best stop so far is the main thing to do
// here; once you've picked, it folds into one line and the next leg takes over.
import { useState } from "react";
import { Icon } from "../../icons";
import { Photo } from "./shared";
import { here, next, nextMinutes, order, visited } from "./data";

export function Verdict({ onContinue }) {
  const [pick, setPick] = useState(null);
  return <div className="verdict">
    <div className="verdict-place">
      <Photo placeId={here.placeId} size={600} className="verdict-photo"/>
      <h2>{here.name}</h2>
      <p>{order ? <>Order: <b>{order}</b></> : here.note}</p>
    </div>
    {pick
      ? <div className="verdict-picked" key="picked">
          <Icon name="check" size={16}/><span>Best so far: <b>{pick}</b></span>
          <button type="button" className="inline-link" onClick={() => setPick(null)}>Change</button>
        </div>
      : <div className="verdict-ask" key="ask" role="group" aria-labelledby="verdict-q">
          <h3 id="verdict-q">Which was better so far?</h3>
          {visited.map(stop => <button key={stop.name} type="button" onClick={() => setPick(stop.name)}>
            <Photo placeId={stop.placeId} size={160} className="verdict-thumb"/>
            <span>{stop.name}</span>
          </button>)}
        </div>}
    <div className="proto-bar">
      {pick
        ? <button type="button" className="plan-primary" onClick={onContinue}>Walk to {next.name} · {nextMinutes} min</button>
        : <button type="button" className="plan-secondary verdict-skip" onClick={onContinue}>Skip, walk to {next.name}</button>}
    </div>
  </div>;
}
