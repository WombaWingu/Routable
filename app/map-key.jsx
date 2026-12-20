"use client";

// "Map key": what the lines and pins on the map mean. A plain <details>, so it opens and closes with no script.

import { Icon } from "./icons";

const ROWS = [
  ["k-line", "A walk"],
  ["k-line is-popular", "A walk someone has finished"], // any account, you included (lib/popular.mjs): never "people"
  ["k-line is-favorite", "A walk you hearted"],
  ["k-line is-walked", "A walk you’ve finished"],
  ["k-pin", "Stops on the open walk, in order"],
  ["k-pin is-done", "Stops you’ve reached"],
  ["k-t", "T station"],
];

const mark = swatch => swatch === "k-pin" ? "1" : swatch === "k-t" ? "T" : swatch === "k-pin is-done" ? <Icon name="check" size={12}/> : null;

export function MapKey() {
  return <details className="map-legend">
    <summary>Map key</summary>
    <ul>
      {ROWS.map(([swatch, label]) => <li key={swatch}>
        <span className={`map-legend-swatch ${swatch}`} aria-hidden="true">{mark(swatch)}</span>
        {label}
      </li>)}
    </ul>
  </details>;
}
