"use client";

// Saving a walk: the heart fills, and the walk is rose where it lies on the map. No pop, no burst: the walk changing
// colour is the reward, and it's still true tomorrow.

import { useState } from "react";

const HEART = "M12 20.5s-7.5-4.6-7.5-10.6A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 7.5 2.8c0 6-7.5 10.6-7.5 10.6z";

/** `saved`: what a screen reader hears once it's saved: where to find it. */
export function HeartButton({ on, onToggle, label = "walk", size = 22, saved = "" }) {
  const [said, setSaid] = useState("");
  return <>
    <button type="button" className={`heart-button ${on ? "on" : ""}`} aria-pressed={on}
      aria-label={on ? `Remove ${label} from favorites` : `Add ${label} to favorites`} onClick={() => { setSaid(on ? "" : saved); onToggle(); }}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path className="heart-fill" d={HEART} fill="currentColor"/>
        <path d={HEART} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round"/>
      </svg>
    </button>
    <span className="sr-only" role="status">{said}</span>
  </>;
}
