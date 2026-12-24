"use client";

// Your Boston as an illustrated map: the harbor, the Charles, the parks and bridges cut from paper, with only what you
// have walked on it. Each neighborhood you've been through is its picture, standing where it is; your routes are drawn
// between them. A blank part of the map is just the city, never a gap to fill. No Google call, no tiles.

import { useMemo } from "react";
import { BRIDGES, CHARLES, GREENWAYS, HARBOR, ISLANDS, OCEAN, PARKS, PONDS, RIVERS, STREETS } from "../lib/boston-shape.mjs";
import { FEATURES, NEIGHBORHOODS, CITIES } from "../lib/area-labels.mjs";
import { beside, curve, frameFor } from "../lib/your-map.mjs";
import { AreaArt } from "./boston-art";

const line = (points, at) => points.map((point, i) => `${i ? "L" : "M"}${at(point).join(" ")}`).join("");

/** The paper city in a frame: water, parks, bridges. `detail` adds the sailboats and trees of the big map. */
export function PaperCity({ frame, w, h, detail = false }) {
  const soft = (points, closed) => curve(points.map(frame.at), closed);
  const { at, perKm } = frame, wide = metres => Math.max(2, metres / 1000 * perKm);
  return <g strokeLinejoin="round" strokeLinecap="round">
    <rect width={w} height={h} fill="var(--art-land)"/>
    {PARKS.map((park, i) => <path key={i} d={soft(park, true)} fill="var(--art-park)" stroke="var(--art-park)" strokeWidth={wide(90)}/>)}
    {GREENWAYS.map((way, i) => <path key={i} d={soft(way)} fill="none" stroke="var(--art-park)" strokeWidth={wide(70)}/>)}
    {STREETS.map((street, i) => <path key={i} d={soft(street)} fill="none" stroke="var(--art-street)" strokeWidth={wide(26) + 1}/>)}
    {/* the shallows first, then the water: one light edge all along the shore */}
    {["var(--art-shallow)", "var(--art-water)"].map((fill, i) => <g key={fill} fill={fill} stroke={fill}>
      {RIVERS.map((river, n) => <path key={n} d={soft(river.line)} fill="none" strokeWidth={wide(river.width) + (i ? 0 : 5)}/>)}
      {[HARBOR, OCEAN, CHARLES].map((shape, n) => <path key={n} d={soft(shape, true)} strokeWidth={i ? 1 : 6}/>)}
      {PONDS.map((pond, n) => { const [x, y] = at(pond.at); return <circle key={n} cx={x} cy={y} r={pond.r / 1000 * perKm} strokeWidth={i ? 0 : 5}/>; })}
    </g>)}
    {ISLANDS.map((island, i) => { const [x, y] = at(island.at); return <circle key={i} cx={x} cy={y} r={island.r / 1000 * perKm} fill="var(--art-land)" stroke="var(--art-shallow)" strokeWidth="4"/>; })}
    {BRIDGES.map((bridge, i) => <path key={i} d={line(bridge, at)} fill="none" stroke="var(--art-land)" strokeWidth={wide(45) + 1.5}/>)}
    {detail && <>
      {[[42.3585, -71.0405], [42.3440, -70.9995], [42.3330, -70.9960], [42.3540, -71.0860]].map((spot, i) => {
        const [x, y] = at(spot);
        return <g key={i} transform={`translate(${x} ${y}) scale(${i % 2 ? .7 : .55})`}><path d="M0 -26V-4H-13z" fill="var(--art-cream)"/><path d="M3 -21V-4H12z" fill="var(--art-rose)"/><path d="M-14 -1H14l-4 6H-10z" fill="var(--art-night)"/></g>;
      })}
      {[[42.3548, -71.0668], [42.3030, -71.0890], [42.3020, -71.1240], [42.3432, -71.0945]].map((spot, i) => {
        const [x, y] = at(spot);
        return <g key={i} fill="var(--art-mint-deep)"><circle cx={x - 5} cy={y} r="5"/><circle cx={x + 5} cy={y + 2} r="6"/></g>;
      })}
    </>}
  </g>;
}

/** One walk on the paper city, for its card. Planned route or stops, as the walk recorded it. */
export function RoutePicture({ path, stops = [], w = 340, h = 190 }) {
  const picture = useMemo(() => {
    const points = (path?.length > 1 ? path : stops.map(stop => stop.point)).filter(Array.isArray);
    if (!points.length) return null;
    return { points, frame: frameFor(points, { w, h, minKm: 1.6, pad: .15 }) };
  }, [path, stops, w, h]);
  if (!picture) return <div className="route-picture is-empty"/>;
  const { points, frame } = picture;
  const marks = (path?.length > 1 ? [points[0], points.at(-1)] : points).map(frame.at); // drawn from its stops: every stop shows
  return <svg className="route-picture" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <PaperCity frame={frame} w={w} h={h}/>
    <g fill="none" strokeLinejoin="round" strokeLinecap="round"><path d={line(points, frame.at)} stroke="var(--art-land)" strokeWidth="8"/><path d={line(points, frame.at)} stroke="var(--walked)" strokeWidth="4"/></g>
    {marks.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill="var(--art-land)" stroke="var(--walked)" strokeWidth="3"/>)}
  </svg>;
}

const W = 390, H = 440;
const POINT = new Map([...CITIES, ...NEIGHBORHOODS].map(place => [place.name, place.point])); // Cambridge the city, Harvard Square the neighborhood
const sizeFor = n => n <= 2 ? 92 : n <= 5 ? 76 : n <= 9 ? 58 : n <= 16 ? 48 : 40;

/**
 * areas: walkedAreas(...). routes: { walkId, path: [[lat, lng], …] } per finished walk, newest first. onOpen(name, thumbnail).
 * fresh (freshOn, lib/your-boston.mjs): what's new here since you last looked. The walk draws itself, the picture is set down, and
 * onPlayed says it's over: what stays marked as new would play again whenever its styles come back, as when Less motion goes off.
 */
export function YourMap({ areas, routes, fresh = null, onPlayed, onOpen }) {
  const { frame, pictures, size } = useMemo(() => {
    const known = areas.filter(area => POINT.has(area.name));
    const frame = frameFor([...known.map(area => POINT.get(area.name)), ...routes.flatMap(route => route.path)], { w: W, h: H });
    const size = sizeFor(known.length), named = known.length <= 9;
    const pictures = beside(known.map(area => { const [x, y] = frame.at(POINT.get(area.name)); return { ...area, x, y, home: [x, y] }; }),
      routes.map(route => route.path.map(frame.at)), { size, gap: size + (named ? 25 : 5), edge: size / 2 + 8, w: W, h: H - 16, named });
    return { frame, pictures, size };
  }, [areas, routes]);
  const way = walkId => fresh?.walks.has(walkId) ? { className: "is-new-way", pathLength: 1 } : null, place = name => fresh?.names.has(name) ? "is-new-place" : undefined;
  const water = FEATURES.filter(({ name }) => ["Charles River", "Boston Harbor"].includes(name))
    .map(feature => ({ ...feature, at: frame.at(feature.point) })).filter(({ at: [x, y] }) => x > 50 && x < W - 60 && y > 20 && y < H - 20)
    .filter(({ at: [x, y] }) => pictures.every(p => Math.hypot(p.x - x, p.y - y) > size * 1.25));
  return <div className="your-map" onAnimationEnd={event => { if (event.target.localName === "button") onPlayed(); }} data-crowd={pictures.length > 9 || undefined}>
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <PaperCity frame={frame} w={W} h={H} detail/>
      <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        {routes.map(({ walkId, path }) => <path key={walkId} {...way(walkId)} d={line(path, frame.at)} stroke="var(--art-land)" strokeWidth="6.5" strokeOpacity=".9"/>)}
        {routes.map(({ walkId, path }) => <path key={walkId} {...way(walkId)} d={line(path, frame.at)} stroke="var(--walked)" strokeWidth="3"/>)}
      </g>
      {pictures.map(p => Math.hypot(p.x - p.home[0], p.y - p.home[1]) > size * .55 && <g key={p.name} className={place(p.name)}>
        <path d={`M${p.home.join(" ")}L${p.x} ${p.y}`} stroke="var(--art-night)" strokeWidth="1.5" opacity=".55"/><circle cx={p.home[0]} cy={p.home[1]} r="3" fill="var(--art-night)"/></g>)}
    </svg>
    {water.map(({ name, at: [x, y] }) => <span key={name} className="your-map-water" aria-hidden="true" style={{ left: `${x / W * 100}%`, top: `${y / H * 100}%` }}>{name}</span>)}
    <ul>{pictures.map(p => <li key={p.name} className={place(p.name)} style={{ left: `${p.x / W * 100}%`, top: `${p.y / H * 100}%`, width: `${size / W * 100}%` }}>
      <button type="button" aria-label={p.name} onClick={event => onOpen(p.name, event.currentTarget.querySelector("svg"))}>
        <span className="your-map-art"><AreaArt area={p.name}/></span>
        <span className="your-map-name" aria-hidden="true">{p.name}</span>
      </button>
    </li>)}</ul>
  </div>;
}
