"use client";

// Your Boston, the heart of Me: the city as you've walked it. An illustrated map that fills with the neighborhoods you've
// been through, each one a page of its walks and photos; then the photographs, and what you've saved for next.
// Everything here comes from finished walks and photos you kept. Nothing says what's missing.

import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { preload } from "react-dom";
import { Icon } from "./icons";
import { AreaArt } from "./boston-art";
import { PageSheet } from "./page-sheet";
import { PhotoSet } from "./photo-viewer";
import { RoutePicture, YourMap } from "./your-map";
import { capitalize, duration } from "./route-list";
import { nearestArea } from "../lib/excursion-card-meta.mjs";
import { nextUp } from "../lib/walk-days.mjs";
import { keepOnMap, onYourMap } from "../lib/own-storage.mjs";
import { areasOf, freshOn, walkedAreas } from "../lib/your-boston.mjs";
import { cityLine, listed } from "../lib/your-map.mjs";
import { livingCityOn } from "../lib/features.mjs";
import { cityKit, loadCity } from "./living-city/load";

const day = iso => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "long", day: "numeric",
  ...(new Date(iso).getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
const colorDot = color => color && <span className={`color-dot hunt-${color}`}/>;
const asPhoto = photo => ({ src: photo.src, alt: photo.alt, remove: photo.remove, badge: colorDot(photo.color) });

function WalkRow({ title, note, path, stops, onOpen }) {
  return <li><button type="button" className="walk-row" onClick={onOpen}>
    <span className="walk-row-picture"><RoutePicture path={path} stops={stops} w={104} h={104}/></span>
    <span><strong>{title}</strong><small>{note}</small></span>
    <Icon name="arrow" size={18}/>
  </button></li>;
}

/** One neighborhood's page: when you first walked it, the walks that went through, the photos from there, and a few more. */
function NeighborhoodPage({ area, from, completions, walks, photos, onOpenWalk, onClose }) {
  const byId = useMemo(() => new Map(walks.map(walk => [walk.id, walk])), [walks]);
  const mine = area.walkIds.map(id => completions.find(item => item.walkId === id)).filter(Boolean);
  const here = photos.filter(photo => photo.area === area.name || (!photo.area && area.walkIds.includes(photo.walkId)));
  const more = useMemo(() => {
    const done = new Set(completions.map(item => item.walkId));
    return walks.filter(walk => !done.has(walk.id) && !String(walk.id).includes(":") && areasOf({ walkId: walk.id }, byId).includes(area.name)).slice(0, 3);
  }, [area.name, completions, walks, byId]);
  return <PageSheet title={area.name} hero={<AreaArt area={area.name}/>} from={from} onClose={onClose} className="neighborhood-page">
    <p className="page-sheet-lede">First walked {day(area.firstOn)}</p>
    <section aria-labelledby="hood-walks"><h3 id="hood-walks">Your walks here</h3>
      <ul className="walk-rows">{mine.map(item => <WalkRow key={item.id} title={item.title} note={day(item.completedAt)}
        path={item.path} stops={byId.get(item.walkId)?.stops} onOpen={() => onOpenWalk(item.walkId, item.id)}/>)}</ul>
    </section>
    {here.length > 0 && <section aria-labelledby="hood-photos"><h3 id="hood-photos">Your photographs</h3>
      <PhotoSet className="roll" photos={here.map(asPhoto)}/></section>}
    {more.length > 0 && <section aria-labelledby="hood-more"><h3 id="hood-more">More walks through {area.name}</h3>
      <ul className="walk-rows">{more.map(walk => <WalkRow key={walk.id} title={walk.title} note={capitalize(duration(walk.durationMin))}
        path={walk.path} stops={walk.stops} onOpen={() => onOpenWalk(walk.id, null)}/>)}</ul>
    </section>}
  </PageSheet>;
}

/** A line for screen readers about the page it's on, said once the page has come and its heading has been read. */
function Said({ words }) {
  const [said, setSaid] = useState("");
  useEffect(() => { const later = setTimeout(() => setSaid(words), 1000); return () => clearTimeout(later); }, [words]);
  return <p className="sr-only" role="status">{said}</p>;
}

const EMPTY = "The whole city is here. Each place you stop at gets a light.";
/** Your Boston as lights (NEXT_PUBLIC_LIVING_CITY): null while it's on its way, false where it's off or can't come. Then the map is the one below. n: how many walks. */
function useCity(n) {
  const [City, setCity] = useState(() => livingCityOn && (cityKit()?.YourCity ?? null));
  useEffect(() => {
    if (!livingCityOn || cityKit()) return;
    let here = true;
    const give = found => { if (here) setCity(() => found); here = false; }, soon = setTimeout(give, 8000, false); // nobody waits longer than that for a map
    for (const file of [n && "places/boston", "city/middle", n > 3 && "city/outer"]) if (file) preload(`/${file}.json`, { as: "fetch", crossOrigin: "anonymous" }); // on their way together with the code that reads them
    loadCity().then(kit => give(kit.YourCity), () => give(false));
    return () => { here = false; clearTimeout(soon); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- as Me opens
  return [City, () => setCity(false)];
}

/** Whatever goes wrong inside the city costs the city: Me has the map below instead. */
class CityBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** The map, and the neighborhoods as a row of pictures (the same pages, for anyone who'd rather read than find). settled: an account has answered, or there's none to wait for. */
export function YourBoston({ completions, walks, photos, settled, onOpenWalk, onFind, children }) {
  const [open, setOpen] = useState(null); // { name, from }
  const areas = useMemo(() => walkedAreas(completions, walks), [completions, walks]);
  const routes = useMemo(() => {
    const seen = new Set(); // the same walk twice is one line
    return completions.filter(item => item.path?.length > 1 && !seen.has(item.walkId) && seen.add(item.walkId)).map(({ walkId, path }) => ({ walkId, path }));
  }, [completions]);
  // A neighborhood's first time here plays once. It's forgotten as it starts, so leaving early or a reload never plays it again.
  // Before the account has answered nobody knows whether it's new: then it waits for the next visit.
  const [fresh, setFresh] = useState(() => settled ? freshOn(onYourMap().unseen, areas, completions) : null);
  const [news] = useState(fresh && `${listed([...fresh.names])} ${fresh.names.size > 1 ? "are" : "is"} new on your map.`);
  useEffect(() => { if (settled && completions.length) keepOnMap({ unseen: {} }); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- as Me opens
  const [City, noCity] = useCity(completions.length), arrived = fresh && new Set(areas.filter(item => fresh.names.has(item.name)).map(item => completions.find(done => done.completedAt === item.firstOn)?.id));
  const area = areas.find(item => item.name === open?.name), line = cityLine(completions, areas);
  const section = useRef(null), mine = useMemo(() => photos.map(photo => ({ ...photo, ...asPhoto(photo) })), [photos]);
  useLayoutEffect(() => { // lights that will come on are in sight before they do, clear of the clock and the tabs, and no line of words is cut in half (YourMap does this for itself)
    if (!fresh || City === false) return;
    const map = section.current.querySelector(".your-map"), page = [".me-city", ".profile-page"].map(name => map.closest(name)).find(el => getComputedStyle(el).overflowY === "auto"), top = page.getBoundingClientRect().top;
    map.scrollIntoView({ block: "nearest" });
    const cut = [...page.querySelectorAll(".me-head > :first-child, .your-boston-head > *")].map(el => el.getBoundingClientRect()).find(box => box.top < top && box.bottom > top);
    if (cut) page.scrollTop += cut.bottom - top;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- as Me opens
  const openArea = (name, picture) => setOpen({ name, from: { picture } });
  return <section ref={section} className="your-boston" aria-labelledby="your-boston-title">
    <div className="your-boston-head">
      <h2 id="your-boston-title">Your Boston</h2>
      <p>{line || (City === false ? "The places you walk through appear here, with your photographs and the way you went." : EMPTY)}</p>
      {!completions.length && <button type="button" className="plan-primary" onClick={onFind}>Find a walk</button>}
    </div>
    {City === false ? <YourMap areas={areas} routes={routes} fresh={fresh} onPlayed={() => setFresh(null)} onOpen={openArea}/>
      : City ? <CityBoundary onFail={noCity}><City {...{ completions, walks, onOpenWalk, onFind }} photos={mine} fresh={arrived} onPlayed={() => setFresh(null)} onFail={noCity}/></CityBoundary> : <div className="your-map is-city" aria-busy="true"/>}
    {news && <Said words={news}/>}
    {areas.length > 0 && <div className="hoods">
      <h3 id="hoods-title">Neighborhoods</h3>
      <ul aria-labelledby="hoods-title" tabIndex={areas.length > 2 ? 0 : undefined}>{areas.map(item => <li key={item.name}>
        <button type="button" className="hood" onClick={event => openArea(item.name, event.currentTarget.querySelector("svg"))}>
          <span className="hood-art"><AreaArt area={item.name}/></span><strong>{item.name}</strong><small>Since {day(item.firstOn)}</small>
        </button></li>)}</ul>
    </div>}
    {children}
    {area && <NeighborhoodPage area={area} from={open.from} completions={completions} walks={walks} photos={photos} onOpenWalk={onOpenWalk} onClose={() => setOpen(null)}/>}
  </section>;
}

const ON_PAGE = 6;
/**
 * The photographs: the newest few as a page of a scrapbook, the rest behind one button.
 * inAccount: they're kept there too. unopened: how many the account has that couldn't be fetched to show.
 */
export function Photographs({ photos, inAccount = false, unopened = 0 }) {
  const [all, setAll] = useState(false);
  if (!photos.length && !unopened) return null;
  return <section className="photographs" aria-labelledby="photographs-title">
    <div className="me-head-row"><h2 id="photographs-title">Photographs</h2>
      {photos.length > ON_PAGE && <button type="button" className="inline-link" onClick={() => setAll(true)}>All photographs</button>}</div>
    {photos.length > 0 && <PhotoSet className={`roll is-page count-${Math.min(photos.length, ON_PAGE)}`} photos={photos.slice(0, ON_PAGE).map(asPhoto)}/>}
    {unopened > 0 && <p className="photographs-note" role="status">{`${unopened} ${unopened === 1 ? "photo" : "photos"} in your account can’t be shown right now. ${unopened === 1 ? "It’s" : "They’re"} here when you’re back online.`}</p>}
    {all && <PageSheet title="Photographs" onClose={() => setAll(false)}>
      <p className="page-sheet-lede">{inAccount ? "Kept in your account. Nobody else sees a photograph unless you share it." : "Kept in this browser. A photograph leaves it only when you share it."}</p>
      <PhotoSet className="roll" photos={photos.map(asPhoto)}/>
    </PageSheet>}
  </section>;
}

/** What's ahead: walks with a day, then the ones you hearted and haven't done. */
export function ComingUp({ profile, walks, onOpenWalk }) {
  const cards = useMemo(() => {
    const byId = new Map(walks.map(walk => [walk.id, walk])), done = new Set(profile.completions.map(item => item.walkId));
    const planned = nextUp(profile.plans ?? [], new Date(), 6).map(plan => ({ walk: byId.get(plan.walkId), note: plan.label }));
    const has = new Set(planned.map(item => item.walk?.id));
    const saved = (profile.favorites ?? []).filter(id => !has.has(id) && !done.has(id)).map(id => ({ walk: byId.get(id), note: "Saved" }));
    return [...planned, ...saved].filter(item => item.walk).slice(0, 10);
  }, [profile.plans, profile.favorites, profile.completions, walks]);
  if (!cards.length) return null;
  return <section className="coming-up" aria-labelledby="coming-up-title">
    <h2 id="coming-up-title">Saved and next</h2>
    <ul tabIndex={cards.length > 1 ? 0 : undefined} aria-labelledby="coming-up-title">{cards.map(({ walk, note }) => <li key={walk.id}>
      <button type="button" className="ahead" onClick={() => onOpenWalk(walk.id, null)}>
        <span className="ahead-art"><AreaArt area={walk.stops?.[0]?.point ? nearestArea(walk.stops[0].point) : walk.area}/></span>
        <small>{note}</small><strong>{walk.title}</strong>
      </button></li>)}</ul>
  </section>;
}
