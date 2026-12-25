"use client";

// Your Boston as lights (NEXT_PUBLIC_LIVING_CITY): a picture in Me that stands still, and the same map over the whole screen, to move about in,
// with every place, and every neighborhood you've stopped in, on a page of its own beside it. Loaded only when Me opens. What a light means is settled in lib/visits.mjs and lib/living-city.mjs;
// how it looks, what each state says and why: docs/architecture/living-city.md.

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { byArea, capital, count, inHood, latLng, longDay, onMap, photosAt, sinceDay, times, timesAt, whereabouts } from "../../lib/living-city.mjs";
import { placesVisited, putOnMap } from "../../lib/visits.mjs";
import { AreaArt } from "../boston-art";
import { Icon } from "../icons";
import { closers, pressed, useLayer } from "../layers";
import { DUR, EASE, reducedMotion, swiped } from "../motion";
import { PhotoSet } from "../photo-viewer";
import { useResolvedTheme } from "../theme";
import { makeAtlas } from "./atlas";
import { knownPlaces } from "./known";
import { boxOf, paint, sized } from "./orbital";
import { levelOf, theTown } from "./town";

/** Our own list of places, which says where the lights go: { list, or null while there's none; failed; retry }. One request for the whole page, whoever asks (lib/open-places.mjs); names it doesn't know are looked up as they come. */
function useList(completions, walks) {
  const [{ list, failed }, setState] = useState({ list: null, failed: false }), latest = useRef(null), here = useRef(true);
  const ask = useCallback(() => { setState(old => old.failed ? { list: null, failed: false } : old); knownPlaces(completions, walks, latest.current).then(list => { if (!here.current) return; latest.current = list; setState(old => old.list === list ? old : { list, failed: false }); }, () => here.current && setState({ list: null, failed: true })); }, [completions, walks]);
  useEffect(() => { here.current = true; if (completions.length) ask(); return () => { here.current = false; }; }, [ask]); // eslint-disable-line react-hooks/exhaustive-deps
  return { list, failed, retry: ask };
}

/**
 * completions: finished walks, the latest first. photos: yours (yourPhotos), each ready for PhotoSet. fresh: finishes that reached a neighborhood first, not shown here yet (ids), or null.
 * onPlayed: their lights have come on. onFail: the city can't be drawn after all. onChange(old => what changes in the profile): somebody has put a place on the map.
 */
export default function YourCity({ completions, walks, photos, fresh, onPlayed, onFail, onOpenWalk, onFind, onChange }) {
  const { list, failed, retry } = useList(completions, walks), theme = useResolvedTheme(), [late, setLate] = useState(false);
  const places = useMemo(() => onMap(placesVisited(completions, walks, list)), [completions, walks, list]);
  const waiting = completions.length > 0 && !list && !failed;
  const root = useRef(null), atlas = useRef(null), [full, setFull] = useState(null); // the full view: { view: what it opens with }
  useEffect(() => { if (!waiting) return; const soon = setTimeout(() => setLate(true), 4000); return () => clearTimeout(soon); }, [waiting]);

  useEffect(() => {
    const { parentElement: frame } = root.current, box = ({ offsetLeft, offsetTop, offsetWidth, offsetHeight }) => [offsetLeft, offsetTop, offsetWidth, offsetHeight];
    const made = atlas.current = makeAtlas(root.current, { town: theTown(), clear: () => [0, 0, [...frame.querySelectorAll(".city-open span, .city-say")].map(box)] });
    return () => made.leave();
  }, []);
  const drawn = !waiting || late; // a list that keeps us waiting: the city first, and the lights when they come
  useEffect(() => {
    if (!drawn) return;
    const news = !waiting && fresh?.size ? fresh : null;
    atlas.current.show({ places, last: completions[0]?.id, theme, fresh: news, reframe: true }).then(up => { if (up && news) onPlayed(); }, onFail);
  }, [drawn, places, theme]); // eslint-disable-line react-hooks/exhaustive-deps -- what's new is what was new as Me opened

  const lit = places.some(place => place.at), say = failed ? ["Your lights can’t be shown right now.", "Try again", retry] : waiting ? late && ["Your lights are on their way."]
    : !completions.length || lit ? null : places.length ? ["Your places aren’t on the map.", "See them", () => setFull({ view: "places" })] : ["Your walks so far didn’t keep where you stopped, so they have no lights."];
  return <div className="your-map is-city" aria-busy={!drawn || undefined}>
    <div ref={root} className="city-map" aria-hidden="true"/>
    <button type="button" className="city-open" aria-label="Open your map" onClick={() => setFull({})}><span><Icon name="fit"/></span></button>
    {say && <p className="city-say" role="status"><span>{say[0]}</span>{say[1] && <button type="button" onClick={say[2]}>{say[1]}</button>}</p>}
    {full && <CityView from={atlas.current} first={full.view} {...{ places, photos, theme, onOpenWalk, onFind }} known={list?.places} onPut={(key, spot) => onChange(old => putOnMap(old, key, [...spot, Date.now()], walks, list))} last={completions[0]?.id} empty={!completions.length} failed={failed} onClose={() => setFull(null)}/>}
  </div>;
}

const COLUMN = "(min-width: 760px)"; // from here on the list stands beside the map
const watchColumn = tell => { const query = matchMedia(COLUMN); query.addEventListener("change", tell); return () => query.removeEventListener("change", tell); };
function Layer({ close }) { useLayer(close); return null; }

const AREA = "area:", PUT = "put:", kindOf = view => ["places", "key"].includes(view) ? view : view.startsWith(AREA) ? "area" : view.startsWith(PUT) ? "put" : "place";
/** The whole screen. `from`: the picture in Me it opens out of. `stack`: what's in the sheet beside the map, one over the other: "places", "key", "area:" and a neighborhood, or a place's key: one of each kind at most;
 *  and "put:" and a place's key, while somebody puts it on the map: then the sheet is away. Each is a step Back takes back. known: our own list's places, to find the way by. onPut(key, [lat, lng]). */
function CityView({ from, first, places, photos, last, theme, empty, failed, known = [], onPut, onOpenWalk, onFind, onClose }) {
  const beside = useSyncExternalStore(watchColumn, () => matchMedia(COLUMN).matches, () => false), titleId = useId();
  const [stack, setStack] = useState(first && !beside ? [first] : []), [leaving, setLeaving] = useState(false), [away, setAway] = useState(0), [under, setUnder] = useState(""); // under: what the mark stands over, in words
  const dialog = useRef(null), title = useRef(null), root = useRef(null), foot = useRef(null), sheet = useRef(null), atlas = useRef(null);
  const opener = useRef(null), sheetOpener = useRef(null), closing = useRef(false), scrolled = useRef({}), deep = useRef(stack.length), was = useRef(stack.at(-1) ?? null), rising = useRef(true);
  const view = stack.at(-1) ?? null, shown = useRef(view), putting = view?.startsWith(PUT) ? places.find(one => one.key === view.slice(PUT.length)) : null; // while the sheet goes down, what was in it stays
  if ((view || beside) && !putting) shown.current = view ?? "places";
  const groups = useMemo(() => byArea(places), [places]), hood = groups.find(group => group.lit && AREA + group.name === shown.current), place = places.find(one => one.key === shown.current), dark = places.length > 0 && !places.some(one => one.at); // nothing of it on the map. While something is, what's missing is said in the list

  const open = next => { if (!stack.length) sheetOpener.current = pressed(); scrolled.current[view ?? "places"] = sheet.current.scrollTop; setStack(old => { const same = old.findIndex(one => kindOf(one) === kindOf(next)); return old.at(-1) === next ? old : [...same < 0 ? old : old.slice(0, same), next]; }); };
  const back = () => stack.length ? setStack(stack.slice(0, -1)) : close();
  const covered = useRef(null);
  covered.current = () => {
    const box = root.current.getBoundingClientRect(), over = [...dialog.current.querySelectorAll(".city-tools button, .city-chip, .city-bar button, .city-close")].filter(one => one.offsetParent && getComputedStyle(one).visibility !== "hidden").map(one => { const { left, top, width, height } = one.getBoundingClientRect(); return [left - box.left - 4, top - box.top - 4, width + 8, height + 8]; });
    return beside ? [28, foot.current.querySelector(".city-put") ? foot.current.querySelector(".city-put").offsetHeight + 28 : 28, over] : [title.current.offsetHeight + 24, dialog.current.dataset.sheet != null ? sheet.current.offsetHeight + 8 : foot.current.lastChild.offsetHeight + 26, over];
  };
  const pick = useRef(null);
  pick.current = found => { if (putting) { if (found?.here) put(); } else if (found) open(found.key ?? AREA + found.area); else if ((place || hood) && view) back(); };

  const rested = useRef(null);
  rested.current = () => { if (putting) setUnder(whereabouts(latLng(atlas.current.under()), known)); };
  /** Where it stands now is where the place is: back on its page, its light is on. */
  function put() { onPut(putting.key, latLng(atlas.current.under())); back(); }
  /** Where the map goes to put a place on it: where it is, or could be; else to where that walk was; else it stays. */
  const near = place => {
    const [guess] = place.at ? [place] : onMap([{ ...place, point: place.maybe }]), beside = places.filter(one => one.at && one !== place && one.visits.some(visit => place.visits.some(its => its.id === visit.id)));
    if (guess.at) atlas.current.frame([guess], 1.6); else if (beside.length) atlas.current.frame(beside, 900 / root.current.clientWidth); else { atlas.current.rename(); rested.current(); }
  };

  /** The picture in Me, as a window in this one; null when it can't be seen there, with Less motion, and where the list stands beside the map: it would cover half of it. */
  const frame = () => {
    if (beside || reducedMotion()) return null;
    const { box } = from.still(), { offsetWidth: w, offsetHeight: h } = dialog.current, corner = getComputedStyle(from.still().plate?.closest(".your-map") ?? dialog.current).borderTopLeftRadius;
    return box.bottom < 60 || box.top > h - 60 ? null : `inset(${Math.max(0, box.top)}px ${Math.max(0, w - box.right)}px ${Math.max(0, h - box.bottom)}px ${Math.max(0, box.left)}px round ${corner})`;
  };
  useEffect(() => {
    const box = dialog.current;
    opener.current ??= pressed();
    box.showModal();
    title.current.focus({ preventScroll: true });
    const made = atlas.current = makeAtlas(root.current, { town: theTown(), live: true, clear: () => covered.current(), onPick: found => pick.current(found), onRest: ({ away }) => { setAway(away); rested.current(); } });
    const hole = from.still().plate && frame();
    made.show({ places, last, theme, from: hole ? from : null }).catch(() => {}); // the picture in Me is drawn from the same parts
    if (hole) { // it opens out of its place in Me: the same picture on the same spot, and the city goes on round it
      box.animate({ clipPath: [hole, "inset(0px round 0px)"] }, { duration: DUR.large, easing: EASE.drawer });
      for (const el of box.children) if (el !== root.current) el.animate([{ opacity: 0 }, {}], { delay: DUR.answer, duration: DUR.quick, easing: "ease", fill: "backwards" });
    } else box.animate({ opacity: [0, 1] }, { duration: DUR.quick, easing: "ease" });
    const begin = requestAnimationFrame(() => { for (const run of box.getAnimations({ subtree: true })) if (!run.transitionProperty) run.startTime = document.timeline.currentTime; }); // docs/architecture/motion.md, rule 16
    return () => {
      cancelAnimationFrame(begin); made.leave();
      if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function close() {
    if (closing.current) return;
    closing.current = true;
    setLeaving(true);
    const box = dialog.current, gone = () => { dialog.current?.close(); onClose(); };
    if (swiped()) return gone();
    const hole = frame(), way = hole && atlas.current.back(DUR.base); // moved about in, it doesn't fit its place in Me any more: then it fades
    if (way) for (const el of box.children) if (el !== root.current) el.animate([{}, { opacity: 0 }], { duration: DUR.answer, easing: "ease", fill: "forwards" });
    if (way) box.animate({ clipPath: ["inset(0px round 0px)", hole] }, { duration: DUR.base, easing: EASE.drawer, fill: "forwards" });
    box.animate([{}, { opacity: 0 }], { delay: way ? DUR.exit : 0, duration: way ? DUR.stagger : DUR.exit, easing: "ease", fill: "forwards" }).finished.then(gone, () => {});
  }
  useLayer(close, !leaving);

  useEffect(() => { if (rising.current) { rising.current = false; return; } atlas.current.show({ places, last, theme }).catch(() => {}); }, [places, theme]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // what has just come up is read first; what's under it is as you left it
    const before = was.current, back = stack.length < deep.current; was.current = view; deep.current = stack.length;
    if (before === view) return;
    const found = places.find(one => one.key === view), left = places.find(one => one.key === (before?.startsWith(PUT) ? before.slice(PUT.length) : before));
    atlas.current.mark(putting ? onMap(known.map(({ name, lat, lng, facts }) => ({ name, point: [lat, lng], known: (facts.food ?? 0) < .5 && (facts.shopping ?? 0) < .5 ? 1 : 0 }))).filter(one => one.at) : null);
    if (putting) { setUnder(""); foot.current.querySelector(".city-put h3").focus({ preventScroll: true }); return near(putting); }
    sheet.current.scrollTop = back ? scrolled.current[shown.current] ?? 0 : 0;
    const row = left && !found && sheet.current.querySelector(`.city-page:not([hidden]) [data-key="${CSS.escape(before)}"]`);
    if (view || beside && left) (row && !row.closest("details:not([open])") ? row : sheet.current.querySelector(".city-page:not([hidden]) h3"))?.focus({ preventScroll: true }); // folded away, a row can't have the focus; a place that's gone has no page, and goes itself (lost)
    else (sheetOpener.current?.isConnected && dialog.current.contains(sheetOpener.current) ? sheetOpener.current : root.current).focus({ preventScroll: true });
    if (found?.at) atlas.current.pick(view); else { if (left) atlas.current.pick(null); if (hood && view) atlas.current.frame(hood.places); }
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const lost = Boolean(view) && kindOf(view) !== view && !(kindOf(view) === "put" ? putting : place || hood); // its last walk was deleted meanwhile, on another device
  useEffect(() => { if (lost) setStack(old => old.slice(0, -1)); }, [lost, view]); // what it was opened from may be about the same place
  useEffect(() => { atlas.current.rename(); }, [away]); // no name under the button that says how many are further out

  const returns = stack.length > 1 || beside; // to the list; else the sheet goes
  return createPortal(<dialog ref={dialog} className="city-view" aria-labelledby={titleId} data-sheet={view && !beside && !putting ? "" : undefined} data-putting={putting ? "" : undefined} {...closers(back, leaving)} onClick={event => event.stopPropagation()}>
    {stack.map((_, i) => <Layer key={i} close={() => setStack(old => old.slice(0, i))}/>)}
    <h2 ref={title} id={titleId} className="city-title" tabIndex={-1}>Your Boston</h2>
    <div ref={root} className="city-map" tabIndex={0} role="group" aria-label="Map of your Boston. The arrow keys move it, plus and minus zoom, zero goes back to where it opened. The same places are in the list."/>
    <div ref={foot} className="city-foot">
      <div className="city-side">
        <div className="city-chips">
          {away > 0 && !putting && <button type="button" className="city-chip" onClick={() => atlas.current.all()}>{capital(count(away, "place"))} further out</button>}
          {dark && !putting && <button type="button" className="city-chip" onClick={() => open("places")}>{capital(count(places.length, "place"))} not on the map</button>}
        </div>
        <div className="city-tools" role="group" aria-label="Map">
          <button type="button" aria-label="Zoom in" onClick={() => atlas.current.zoom(.55)}><Icon name="plus"/></button>
          <button type="button" aria-label="Zoom out" onClick={() => atlas.current.zoom(1.8)}><Icon name="minus"/></button>
          <button type="button" aria-label="Back to where it opened" onClick={() => atlas.current.recentre()}><Icon name="fit"/></button>
        </div>
      </div>
      {putting ? <div className="city-put" role="group" aria-labelledby={`${titleId}-put`}>
        <h3 id={`${titleId}-put`} tabIndex={-1}>Put {putting.name} on the map</h3>
        <p>{putting.maybe && !putting.at ? "We think it was here. If not, move the map until the mark stands where it was." : "Move the map until the mark stands where it was."}</p>
        <div className="city-say-so"><p className="city-under" role="status">{under}</p><button type="button" onClick={back}>Cancel</button><button type="button" className="plan-primary" onClick={put}>Put it here</button></div>
      </div> : <div className="city-bar">
        {empty ? <button type="button" className="plan-primary" onClick={onFind}>Find a walk</button> : !beside && <button type="button" onClick={() => open("places")}><Icon name="arrive"/>Places</button>}
        <button type="button" onClick={() => open("key")}><Icon name="info"/>Key</button>
      </div>}
    </div>
    <section ref={sheet} className="city-sheet" aria-label={{ places: "Places", key: "What a light means" }[shown.current] ?? hood?.name ?? place?.name} inert={(!view || Boolean(putting)) && !beside}>
      {(view && !putting || !beside) && <button type="button" className={`city-back ${returns ? "is-back" : ""}`} aria-label={returns ? stack.at(-2)?.startsWith(AREA) ? `Back to ${stack.at(-2).slice(AREA.length)}` : "Back to all places" : "Close"} onClick={back}><Icon name={returns ? "arrowLeft" : "close"}/></button>}
      <div className="city-page" hidden={shown.current !== "places"}>
        <h3 tabIndex={-1}>Places</h3>
        {failed && <p>Your lights can’t be shown right now. Your places are listed here.</p>}
        {!places.length && <p>{empty ? "Nothing here yet. The places you stop at will be listed here too." : "Your walks so far didn’t keep where you stopped. The next ones will be listed here."}</p>}
        {groups.map((group, i) => <Area key={group.name} group={group} folded={places.length > 12 && groups.length > 1} open={!i} failed={failed} onPlace={one => open(one.key)} onShow={() => open(AREA + group.name)}/>)}
      </div>
      {hood && <Hood group={hood} photos={photos} onPlace={one => open(one.key)}/>}
      {place && <div className="city-page">
        <h3 tabIndex={-1}>{place.name}</h3>
        <p>{place.area ? `${capital(inHood(place.area))}. ` : ""}{capital(times(place.visits.length))}.{!place.at && !failed && (place.point ? " It’s further out than this map goes." : " It isn’t on the map yet: we don’t know where it is.")}{place.at && (place.about ? " Its light is only about there." : place.by === "name" ? " We found it by its name, so it could be another place." : place.by === "you" ? " You put it there." : "")}</p>
        {!failed && !putting && (place.at ? (place.about || place.by) && <button type="button" className="inline-link" onClick={() => open(PUT + place.key)}>Move it</button> : (!place.point || place.by === "you") && <button type="button" className="plan-primary" onClick={() => open(PUT + place.key)}>Put it on the map</button>)}
        <Photos photos={photosAt(place, photos, places)}/>
        <ul>{[...place.visits].reverse().map(visit => <li key={visit.id}><button type="button" className="city-row" onClick={() => onOpenWalk(visit.walkId, visit.id)}>
          <span><strong>{longDay(visit)}</strong><small>{visit.title}{visit.byHand ? ", added by you" : visit.early ? ", as far as you went" : ""}</small></span><Icon name="arrow" size={18}/></button></li>)}</ul>
      </div>}
      {shown.current === "key" && <Key theme={theme}/>}
    </section>
    <button type="button" className="replay-icon city-close" aria-label="Close your map" onClick={close}><Icon name="close"/></button>
  </dialog>, document.body);
}

const Rows = ({ places, onPlace }) => <ul>{places.map(place => <li key={place.key}><button type="button" className="city-row" data-key={place.key} onClick={() => onPlace(place)}><span><strong>{place.name}</strong><small>{timesAt(place)}</small></span></button></li>)}</ul>;
const Photos = ({ photos }) => photos.length > 0 && <PhotoSet className="roll" photos={photos}/>;
/** A neighborhood you've stopped in: its portrait, how long you've known it, your photographs from there, and its places. */
const Hood = ({ group: { name, places }, photos, onPlace }) => <div className="city-page">
  {name !== "Elsewhere" && <span className="city-art" aria-hidden="true"><AreaArt area={name}/></span>}
  <h3 tabIndex={-1}>{capital(inHood(name))}</h3>
  <p>{sinceDay(places)}.</p>
  <Photos photos={photos.filter(photo => photo.area === name)}/>
  <Rows {...{ places, onPlace }}/>
</div>;
/** One neighborhood of the list. A long list starts folded but for the first; last comes what isn't on the map. */
function Area({ group: { name, lit, places }, folded, open, failed, onPlace, onShow }) {
  const rows = <Rows {...{ places, onPlace }}/>;
  if (failed) return <section className="city-area">{rows}</section>;
  const about = lit ? <button type="button" className="inline-link" aria-label={`Show on the map: ${name}`} onClick={onShow}>Show on the map</button> : <p>We don’t know where these are. Open one to put it on the map.</p>;
  return folded ? <details className="city-area" open={open}><summary><strong>{name}</strong><span>{places.length} {places.length > 1 ? "places" : "place"}</span><Icon name="chevronDown" size={18}/></summary>{about}{rows}</details>
    : <section className="city-area"><div className="city-area-head"><h4>{name}</h4>{about}</div>{rows}</section>;
}

const HILL = [90, -389], time = part => ({ part, byHand: !part }); // Louisburg Square: roofs on every side
/** What a light means, with small pieces of the map painted by the same hand. */
function Key({ theme }) {
  const swatch = useCallback(visits => ({ ref: canvas => { if (!canvas) return; const town = theTown(), at = { x: HILL[0], y: HILL[1], m: 2.2, w: 84, h: 60 }; town.reach(levelOf(at.m), ...boxOf(at)).then(() => canvas.isConnected && paint(sized(canvas, at), at, town, theme, visits.map((times, i) => ({ at: [HILL[0] + (i - (visits.length - 1) / 2) * 44, HILL[1]], visits: times })))); } }), [theme]);
  const rows = [[[[time("evening")]], "One bright point is one time you stopped there, on a walk you finished or ended early. What’s around it only catches its light."],
    [[["evening", "morning", "night", "afternoon", "evening", "morning", "afternoon"].map(time)], "Go back, and another comes on beside it."],
    [["morning", "afternoon", "evening", "night"].map(part => [time(part)]), "It’s pale for a morning walk and deep for a night one."],
    [[[time(null)]], "A small cross is a place you added yourself."],
    [[], "Where there’s no light, it’s just Boston."]];
  return <div className="city-page">
    <h3 tabIndex={-1}>What a light means</h3>
    <ul className="city-key">{rows.map(([visits, words]) => <li key={words}><canvas aria-hidden="true" {...swatch(visits)}/><span>{words}</span></li>)}</ul>
    <p>Lights don’t show the way you went, or where you are now. One can be a door or two off, and one of a place you added yourself further: open it to move it. Nobody else sees them.</p>
    <p>The shore, streets, parks and roofs are Boston’s own, from the city’s records. Past the city line they come from MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS. Some heights are estimated. The trees are drawn by us.</p>
  </div>;
}
