"use client";

// Variant "Postcard": the place leads. A full-width photo, the name under it, then what's next.
import { useState } from "react";
import { Icon } from "../../icons";
import { Photo } from "./shared";
import { here, next, nextMinutes, order, visited } from "./data";

export function Postcard({ onContinue }) {
  const [pick, setPick] = useState(null);
  return <div className="postcard">
    <Photo placeId={here.placeId} size={900} className="postcard-photo"/>
    <div className="postcard-body">
      <h2>{here.name}</h2>
      <p className="postcard-note">{order ? <>Order: <b>{order}</b></> : here.note}</p>
      <div className="proto-picks" role="group" aria-labelledby="postcard-picks">
        <h3 id="postcard-picks">Best so far?</h3>
        {visited.map(stop => <button key={stop.name} type="button" aria-pressed={pick === stop.name}
          onClick={() => setPick(value => value === stop.name ? null : stop.name)}>
          {stop.name}{pick === stop.name && <Icon name="check" size={16}/>}
        </button>)}
      </div>
    </div>
    <div className="proto-bar">
      <p className="proto-next"><Icon name="walk" size={16}/><span>Next: <b>{next.name}</b></span><span>{nextMinutes} min</span></p>
      <button type="button" className="plan-primary" onClick={onContinue}>Walk to {next.name}</button>
    </div>
  </div>;
}
