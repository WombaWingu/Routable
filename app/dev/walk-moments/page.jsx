"use client";

// Dev only (break-ui, round 3 Phase 6): the arrival card, finds and finish card with demo data and worst cases,
// switched by ?data=demo|worst|empty|one. Not linked from the app, and a 404 in production builds.

import { useEffect, useState } from "react";
import { notFound } from "next/navigation";
import { ArrivalCard, FindsRow, FinishCard, NextLeg } from "../../walk-moments";
import "./dev.css";

const svgPhoto = (label, color) => `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="${color}"/><text x="80" y="92" font-size="28" text-anchor="middle" fill="white" font-family="sans-serif">${label}</text></svg>`)}`;

const market = { name: "Boston Public Market", note: "New England vendors, grab lunch", placeId: "ChIJH5ZbaI9w44kR2DZHaiooMtk", point: [42.3616719, -71.0575375] };
const greenway = { name: "Rose Kennedy Greenway", note: "Walk the park toward the water", placeId: "ChIJNdGapYdw44kRI811C71Xmao", point: [42.3627003, -71.056709] };
const wharf = { name: "Long Wharf", note: "Harbor views off the Harborwalk", placeId: "ChIJiaZEVn1w44kRT-Riu2Bzf30", point: [42.3599853, -71.0496945] };
const path = [market.point, greenway.point, wharf.point];
const find = (id, name, hint, why = null) => ({ id, name, hint, why, point: [42.3614, -71.0571], from: "a", to: "b", area: "Downtown Waterfront" });

const FIXTURES = {
  demo: {
    walk: { title: "Market to Harbor", stops: [market, greenway, wharf], path },
    here: greenway, order: null, visited: [market, greenway], next: wharf, nextMinutes: 9,
    finds: [find("d1", "Bronze vegetables", "Look down at Haymarket: bronze vegetables set in the street."),
      find("d2", "The harbor fog sculpture", "On the Greenway near Long Wharf, a sculpture that breathes mist.")],
    found: { d1: { photo: svgPhoto("found", "#2B6CC4") } },
    location: null, stats: { miles: "0.8" }, took: 74, pick: "Rose Kennedy Greenway",
    shots: [["The best window on this block", "#C2546B"], ["Something the other one hasn’t noticed yet", "#0A7F95"], ["The two of you in a reflection", "#5B6CF0"]]
      .map(([prompt, color], i) => ({ photo: svgPhoto(`${i + 1}`, color), at: `2026-12-02T20:0${i}:00Z`, prompt, to: "Long Wharf" })),
  },
  // Every field at its realistic worst: a custom walk title at the editor's 60-character limit, Google place names as
  // long as they come, a dropped pin with no place id (no photo), a place whose photo fails (offline / bad id),
  // 12 finds on one stretch with long hints, a find far from where you stand, and a 4-hour walk.
  worst: {
    walk: { title: "Saturday cannoli + Harborwalk + seals with Jo and the roommates", stops: [
      { name: "Christopher Columbus Waterfront Park and Rose Kennedy Rose Garden", note: "Walk under the trellis by the harbor, then cut through the rose garden toward the Marriott Long Wharf.", placeId: "ChIJ-offline-photo-fails", point: [42.3609, -71.0514] },
      { name: "Dropped pin", note: "A stop on your custom walk.", placeId: null, point: [42.3601, -71.0502] },
      { name: "Bartholomew’s Bakery & Caffè Pasticceria Napoletana", note: "", placeId: null, point: [42.3593, -71.0491] }], path },
    here: { name: "Christopher Columbus Waterfront Park and Rose Kennedy Rose Garden", note: "Walk under the trellis by the harbor, then cut through the rose garden toward the Marriott Long Wharf.", placeId: "ChIJ-offline-photo-fails", point: [42.3609, -71.0514] },
    order: "One sfogliatella riccia and a double espresso at the counter (the line moves faster than it looks)",
    visited: [
      { name: "Bartholomew’s Bakery & Caffè Pasticceria Napoletana" }, { name: "Dropped pin" }, { name: "Mike’s Pastry" },
      { name: "Christopher Columbus Waterfront Park and Rose Kennedy Rose Garden" }],
    next: { name: "New England Aquarium Simons Theatre and Harbor Seal Exhibit (outdoor viewing)" }, nextMinutes: 128,
    finds: Array.from({ length: 12 }, (_, i) => find(`w${i}`, i === 3 ? "Boston’s narrowest house, the Skinny House (Spite House) at 44 Hull Street" : `Find ${i + 1}`,
      i % 3 === 0 ? "Look up above the second-floor windows on the corner: a weathered painted sign for a ship chandler that closed in 1931, half covered by a fire escape." : "Look down at the curb.",
      i === 3 ? "Built in 1874, reportedly to block a neighbor’s view; it’s about ten feet wide at its widest." : null)),
    found: Object.fromEntries([0, 3, 7].map(i => [`w${i}`, { photo: svgPhoto(`#${i + 1}`, "#0B7A3B") }])),
    shots: Array.from({ length: 9 }, (_, i) => ({ photo: svgPhoto(`${i + 1}`, "#575B53"), at: `2026-12-02T21:0${i}:00Z`, to: "Long Wharf",
      prompt: i === 2 ? null : i % 2 ? "Whoever spots a clock first takes this one, and the other one has to pose under it" : "Something red" })),
    location: [42.3700, -71.0600], stats: { miles: "12.4" }, took: 245, pick: "Christopher Columbus Waterfront Park and Rose Kennedy Rose Garden",
  },
  empty: {
    walk: { title: "Boston Public Market to Rose Kennedy Greenway", stops: [market, greenway], path: [market.point, greenway.point] },
    here: market, order: null, visited: [market], next: greenway, nextMinutes: null,
    finds: [], found: {}, location: null, stats: { miles: "0.1" }, took: 2, pick: null,
  },
  one: {
    walk: { title: "M", stops: [market, greenway], path: [market.point, greenway.point] },
    here: greenway, order: "Tea", visited: [market, greenway], next: wharf, nextMinutes: 1,
    finds: [find("o1", "A", "Up.")], found: {}, location: null, stats: { miles: "0.0" }, took: 3, pick: "Rose Kennedy Greenway",
  },
};

export default function WalkMomentsDev() {
  if (process.env.NODE_ENV === "production") notFound();
  const [data, setData] = useState("demo");
  useEffect(() => { setData(new URLSearchParams(location.search).get("data") ?? "demo"); }, []);
  const f = FIXTURES[data] ?? FIXTURES.demo;
  const [pick, setPick] = useState(null);
  const [found, setFound] = useState({});
  useEffect(() => { setPick(f.pick); setFound(f.found); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  function choose(next) {
    const url = new URL(location.href);
    url.searchParams.set("data", next);
    history.replaceState(null, "", url);
    setData(next);
  }

  return <main className="dev-moments">
    <section className="dev-frame bottom-sheet-like" aria-label="Arrival card">
      <ArrivalCard stop={f.here} walk={f.walk} order={f.order} here={f.visited.length - 1} total={f.walk.stops.length + (data === "worst" ? 9 : 1)}
        hint={data === "demo" ? <><span className="on-phones">Drag the card down to see the map. </span>Your favorite stop gets picked at the end.</> : null}/>
      <div className="plan-bar arrival-bar"><NextLeg stop={f.next} minutes={f.nextMinutes}/>
        <button type="button" className="plan-primary">Walk to {f.next.name}</button></div>
    </section>
    <section className="dev-frame bottom-sheet-like" aria-label="Finds">
      <FindsRow finds={f.finds} found={found} onFound={setFound} location={f.location}/>
      {!f.finds.length && <p className="dev-note">(0 finds: the row is hidden)</p>}
    </section>
    <section className="dev-frame bottom-sheet-like" aria-label="Finish card">
      <FinishCard walk={f.walk} skipped={data === "worst" ? [1] : []} stats={f.stats} took={f.took} pick={pick} onPick={setPick} finds={f.finds} found={found} shots={f.shots ?? []}
        actions={<div className="finish-actions"><button type="button" className="plan-secondary">Walk it again</button></div>}/>
    </section>
    <nav className="dev-toggle" aria-label="Fixture">
      {Object.keys(FIXTURES).map(key => <button key={key} type="button" aria-pressed={data === key} onClick={() => choose(key)}>
        {{ demo: "Demo data", worst: "Worst case", empty: "Empty", one: "One" }[key]}</button>)}
    </nav>
  </main>;
}
