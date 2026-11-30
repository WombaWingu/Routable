"use client";

// Variant "Ticket": compact and type-led, so the map stays in view. A small photo, the name big,
// where you are on the walk, and the next leg torn off like a ticket stub.
import { useState } from "react";
import { Icon } from "../../icons";
import { Photo } from "./shared";
import { here, next, nextMinutes, order, step, stops, visited } from "./data";

export function Ticket({ onContinue }) {
  const [pick, setPick] = useState(null);
  return <div className="ticket">
    <div className="ticket-head">
      <Photo placeId={here.placeId} size={240} className="ticket-photo"/>
      <div>
        <h2>{here.name}</h2>
        <p>{order ? <>Order: <b>{order}</b></> : here.note}</p>
      </div>
    </div>
    <ol className="ticket-progress" aria-label={`Stop ${step + 1} of ${stops.length}`}>
      {stops.map((stop, index) => <li key={stop.name} className={index < step ? "done" : index === step ? "here" : ""}>
        <span>{index < step ? <Icon name="check" size={12}/> : index + 1}</span>
      </li>)}
    </ol>
    <div className="ticket-picks" role="group" aria-label="Best so far">
      <span>Best so far?</span>
      <div>
        {visited.map(stop => <button key={stop.name} type="button" aria-pressed={pick === stop.name}
          onClick={() => setPick(value => value === stop.name ? null : stop.name)}>{stop.name}</button>)}
      </div>
    </div>
    <div className="ticket-stub">
      <div>
        <small>Next</small>
        <strong>{next.name}</strong>
      </div>
      <span className="ticket-time"><Icon name="walk" size={16}/>{nextMinutes} min</span>
    </div>
    <div className="proto-bar">
      <button type="button" className="plan-primary" onClick={onContinue}>Walk to {next.name}</button>
    </div>
  </div>;
}
