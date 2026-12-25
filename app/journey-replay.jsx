"use client";

// Journey Replay: a finished walk, retold. The title over the city at the hour it ended; down to street level at the
// first stop; the route drawing itself stop to stop, each stop's name setting as the line arrives; your photos
// developing out of the map at the spot they were taken and going back to it as prints; then the whole walk, then the
// walk among your others, in walked green. It ends on Watch again, Share and a postcard to keep.
//
// Drawn by the app alone (SVG and the walks' own lines): no tiles, no Google calls, works offline. Every frame is
// cameraAt / drawnAt at the time t (lib/replay.mjs), written straight to the DOM in one requestAnimationFrame loop that
// runs only while playing and visible; React renders only when the beat changes. Reduced motion: the walk framed whole,
// the line appearing stop by stop and the photos fading, with nothing travelling across the screen.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AreaArt } from "./boston-art";
import { Icon } from "./icons";
import { pressed } from "./layers";
import { Logo } from "./logo";
import { DUR, reducedMotion } from "./motion";
import { loadActivityPhotoUrls } from "./profile";
import { usePhotos } from "./use-photos";
import { useEnding } from "./living-city/use-ending";
import { MARK, MARK_WIDTH, WORD } from "../lib/brand.mjs";
import { FEATURES, NEIGHBORHOODS } from "../lib/area-labels.mjs";
import { beatAt, buildStory, cameraAt, chapters, drawnAt, projector, shotsForCompletion, storyFromShare, timeline } from "../lib/replay.mjs";
import { livingCityOn } from "../lib/features.mjs";

const easeOut = k => 1 - (1 - k) ** 3;
const easeInOut = k => k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
const clamp01 = k => Math.min(1, Math.max(0, k));
const PIN_W = 46;           // a print pinned on the map
const PHOTO_IN = 520, PHOTO_OUT = 420, DEVELOP = 1100; // ms within a photo beat

let cityLines = null; // every ontheway walk's line, fetched once (the sign-in's file, already cached by most visitors)
const loadCity = () => cityLines ??= fetch("/welcome-lines.json").then(r => { if (!r.ok) throw new Error("city"); return r.json(); })
  .catch(() => { cityLines = null; return []; }); // offline: none this time, asked again next time

const dLine = points => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

/**
 * Yours: completion (+ walk, completions, walks: every walk there is, neighborhoods, onShare). A friend's: share (+ sharePhoto, sharedOn, onWalkThis),
 * replayed from the share alone, with nothing of yours mixed in.
 */
export default function JourneyReplay({ completion = null, walk = null, completions = [], walks = [], neighborhoods = 0, onClose, onShare = null,
  share = null, sharePhoto = null, sharedOn = "", onWalkThis = null }) {
  const dialog = useRef(null);
  const [opener] = useState(() => typeof document === "undefined" ? null : pressed()); // focus goes back here
  useEffect(() => () => { if (opener?.isConnected) opener.focus?.({ preventScroll: true }); }, [opener]);
  const toggleButton = useRef(null), againButton = useRef(null);
  const [uploaded, setUploaded] = useState([]);
  const [city, setCity] = useState({ walks: [], lines: [] });
  const still = useMemo(reducedMotion, []);

  useEffect(() => {
    let live = true;
    loadCity().then(walks => live && setCity(old => ({ ...old, walks })));
    import("./data/mbta-lines.json").then(({ default: data }) => live && setCity(old => ({ ...old, lines: data.lines ?? [] }))).catch(() => {});
    // a walk logged by hand has its photos in the account, not on this phone
    if (completion?.category === "Logged excursion" && (completion.photoPaths?.length || completion.activityId))
      loadActivityPhotoUrls(completion.photoPaths, completion.activityId)
        .then(urls => live && setUploaded(urls.map((src, i) => ({ src, alt: `${completion.title} photo ${i + 1}`, remote: true })))).catch(() => {});
    return () => { live = false; };
  }, [completion]);

  const { album } = usePhotos();
  const story = useMemo(() => {
    if (share) return storyFromShare(share, { photo: sharePhoto, sharedOn });
    const shots = shotsForCompletion(album, completion, completions);
    const others = completions.filter(item => item.id !== completion.id && item.path?.length > 1).map(item => item.path);
    return buildStory({ completion, walk, shots, others, uploaded });
  }, [completion, walk, completions, uploaded, share, sharePhoto, sharedOn, album]);
  const plan = useMemo(() => story && timeline(story), [story]);
  const marks = useMemo(() => plan ? chapters(plan) : [], [plan]);
  const roll = story ? [...story.moments, ...story.loose].slice(0, 8) : []; // the photos, together at the end
  const lights = useEnding({ completion, completions, walks, story, dialog, photos: roll.length }); // it may end with your map of Boston (NEXT_PUBLIC_LIVING_CITY)
  const reflect = plan?.beats.find(beat => beat.kind === "reflect"), filmEnd = () => lights.on() ? reflect.end : plan.total; // then without the walk among your others: the lights show that

  // the city behind the walk, in the walk's own metres (projected once)
  const backdrop = useMemo(() => {
    if (!story) return { walks: "", places: "", lines: [], names: [] };
    const to = projector(story.origin);
    const reach = Math.max(2500, story.length); // names near enough to matter for this walk
    return {
      walks: city.walks.map(item => dLine(item.path.map(to))).join(""),
      // every ontheway stop, a point of light: the places the city holds
      places: city.walks.flatMap(item => item.stops ?? []).map(to).map(([x, y]) => `M${x.toFixed(1)} ${y.toFixed(1)}l0 0`).join(""),
      names: [...NEIGHBORHOODS, ...FEATURES.filter(item => item.kind === "water")]
        .map(item => ({ name: item.name, water: Boolean(item.kind), xy: to(item.point) }))
        .filter(item => Math.hypot(item.xy[0], item.xy[1]) < reach)
        .sort((a, b) => Math.hypot(...a.xy) - Math.hypot(...b.xy)).slice(0, 14), // the nearest first
      lines: city.lines.map(line => ({ id: line.id, color: line.color, d: dLine(line.path.filter((_, i) => i % 3 === 0 || i === line.path.length - 1).map(to)) })),
    };
  }, [story, city]);

  // ---------- the clock ----------
  const t = useRef(0);
  const [playing, setPlaying] = useState(true);
  const [beatIndex, setBeatIndex] = useState(0);
  const [ended, setEnded] = useState(false);
  const size = useRef({ w: 390, h: 664 });
  const refs = useRef({ prints: [], stops: [], names: [] });
  const names = useRef(null), places = useRef(null), camera = useRef(null), route = useRef(null), ghost = useRef(null), others = useRef(null), network = useRef(null), head = useRef(null), fill = useRef(null), scrub = useRef(null);

  const rest = useRef(null); // where the camera stands: the metres in the middle of the screen, and metres to a pixel
  // one frame, at t: the camera, the line, its drawing end, the stops it has reached, and the prints
  const draw = useRef(() => {});
  draw.current = () => {
    if (!story || !camera.current) return;
    lights.settle(t.current >= reflect.start);
    const now = Math.min(t.current, filmEnd()), { w, h } = size.current;
    const { beat, index, k } = beatAt(plan.beats, now);
    const cam = cameraAt(story, plan, now, { still });
    const street = cameraAt(story, plan, plan.beats[1].end, { still }).span; // street level, as the line starts
    // the ending lifts the picture into the top of the screen, leaving the lower part to its words; once the end panel
    // is up, the walk settles into the space left above it (end: { top, bottom, mix }), so the last picture is the walk
    let cy = h / 2 - h * 0.2 * cam.lift;
    let s = Math.min(w, h * (1 - 0.45 * cam.lift)) / cam.span;
    const end = endFrame.current, at = ended && lights.at();
    if (at) { Object.assign(cam, at); cy = h / 2; s = 1 / at.m; } // the lights have the camera, and the film goes along while it fades
    else if (ended && end.mix > 0 && end.bottom - end.top > 100) {
      const k = end.mix;
      cy += ((end.top + end.bottom) / 2 - cy) * k;
      s += (Math.min(w, end.bottom - end.top) / cam.span - s) * k;
    }
    const sx = x => w / 2 + (x - cam.x) * s, sy = y => cy + (y - cam.y) * s;
    camera.current.setAttribute("transform", `translate(${w / 2} ${cy}) scale(${s}) translate(${-cam.x} ${-cam.y})`);
    // too far out, names crowd; and the ending's words need the space, so they leave as the walk is gathered up
    const ending = beat.kind === "city" ? 0 : beat.kind === "reflect" ? 1 - clamp01(k * 3) : 1;
    if (names.current) names.current.style.opacity = String(clamp01((4500 - cam.span) / 2000) * ending);
    // stroke widths in screen pixels whatever the zoom (non-scaling-stroke would also scale the dashes)
    route.current.setAttribute("stroke-width", 4.5 / s);
    ghost.current.setAttribute("stroke-width", 1.5 / s);
    network.current?.setAttribute("stroke-width", 1 / s);
    places.current?.setAttribute("stroke-width", 3 / s);
    backdrop.names.forEach((item, i) => {
      const el = refs.current.names[i];
      if (!el) return;
      const nx = sx(item.xy[0]), ny = sy(item.xy[1]);
      el.style.transform = `translate(${nx}px, ${ny}px) translate(-50%, -50%)`;
      // never under the top controls or across the captions' words (the lower band)
      el.style.opacity = ny < 84 || ny > h - 250 ? "0" : "1";
    });
    others.current?.setAttribute("stroke-width", 3 / s);
    const settled = beat.kind === "leg" && still ? (k < 0.5 ? beat.from : beat.to) : drawnAt(plan.beats, now); // reduced: stop by stop
    route.current.style.strokeDashoffset = String(1000 * (1 - settled));
    const [hx, hy] = story.path.pointAt(settled);
    head.current.style.transform = `translate(${sx(hx)}px, ${sy(hy)}px)`;
    head.current.style.opacity = beat.kind === "opening" || beat.kind === "reflect" || beat.kind === "city" ? "0" : "1";
    if (others.current) others.current.style.opacity = beat.kind === "city" ? String(clamp01(k * 2)) : "0";
    route.current.style.opacity = at ? at.line : ""; ghost.current.style.opacity = at ? at.line * .2 : ""; // over your map the line lets go before any stop lights up
    story.stops.forEach((stop, i) => {
      const el = refs.current.stops[i];
      if (!el) return;
      el.style.transform = `translate(${sx(stop.xy[0])}px, ${sy(stop.xy[1])}px)`;
      // an older finish's stops are the plan's: reached by the line, drawn as rings, never as visited
      el.classList.toggle(story.stopsState === "planned" ? "is-planned" : "is-on", settled >= stop.at - 1e-4 && beat.kind !== "opening");
    });
    story.moments.forEach((moment, i) => {
      const el = refs.current.prints[i];
      if (!el) return;
      const featured = beat.kind === "photo" && beat.index === moment.index;
      const pinned = settled >= moment.at - 1e-4 && beat.kind !== "opening";
      const elapsed = now - beat.start, left = beat.end - now;
      const p = !featured ? 0 : Math.min(easeOut(clamp01(elapsed / PHOTO_IN)), easeInOut(clamp01(left / PHOTO_OUT)));
      const big = Math.min(w * 0.74, 320, h * 0.5);
      const far = 0.55 + 0.45 * clamp01(street / cam.span); // a print shrinks as the camera pulls away, never to nothing
      const pin = PIN_W * far;
      const pinX = sx(moment.xy[0]), pinY = sy(moment.xy[1]) - 8 * far - (pin * 1.25) / 2;
      if (still) { // fades only: the print shows at its spot, the photo itself in the middle
        el.style.transform = `translate(${featured ? w / 2 : pinX}px, ${featured ? h * 0.4 : pinY}px) translate(-50%, -50%) rotate(${featured ? 0 : moment.tilt}deg) scale(${featured ? 1 : pin / big})`;
        el.style.opacity = featured ? String(clamp01(Math.min(elapsed, left) / 200)) : pinned && beat.kind !== "city" && !ended ? "1" : "0"; // the end's roll has them
        el.firstChild.style.filter = "";
      } else {
        const x = pinX + (w / 2 - pinX) * p, y = pinY + (h * 0.4 - pinY) * p;
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${moment.tilt * (1 - p)}deg) scale(${pin / big + (1 - pin / big) * p})`;
        // pulling back to the city: the prints step aside for the lines (the ending keeps them, as a roll)
        el.style.opacity = pinned || featured ? String((beat.kind === "city" ? 1 - clamp01(k * 2.5) : 1) * (ended ? 1 - endFrame.current.mix : 1)) : "0";
        const develop = featured ? clamp01((elapsed - 120) / DEVELOP) : 1; // the photo develops once it has arrived
        el.firstChild.style.filter = develop < 1 ? `blur(${(1 - develop) * 10}px) saturate(${0.2 + 0.8 * develop}) brightness(${1.25 - 0.25 * develop})` : "";
      }
      el.style.zIndex = featured ? "3" : "1";
      el.style.width = `${big}px`;
      el.style.padding = `${big * 0.045}px ${big * 0.045}px ${big * 0.13}px`; // the frame from the print, never the screen
    });
    if (fill.current) fill.current.style.transform = `scaleX(${clamp01(now / plan.total)})`; // gone at the end
    scrub.current?.setAttribute("aria-valuenow", String(Math.round(now / 1000)));
    setBeatIndex(index); // React bails out when unchanged
    rest.current = { x: cam.x, y: cam.y + (h / 2 - cy) / s, m: 1 / s };
    if (now >= filmEnd()) setEnded(true);
  };

  useLayoutEffect(() => {
    const box = dialog.current;
    if (!box) return;
    if (!box.open) box.showModal();
    const measureSize = () => { size.current = { w: box.clientWidth, h: box.clientHeight }; draw.current(); };
    measureSize();
    const observer = new ResizeObserver(measureSize);
    observer.observe(box);
    return () => observer.disconnect();
  }, [story]);

  useEffect(() => {
    if (!playing || !plan) return;
    let frame, last = performance.now();
    const tick = time => {
      t.current = Math.min(filmEnd(), t.current + Math.min(64, time - last)); // a dropped frame never skips a moment
      last = time;
      draw.current();
      if (t.current >= filmEnd()) { setPlaying(false); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const onHidden = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange", onHidden);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("visibilitychange", onHidden); };
  }, [playing, plan]);

  useEffect(() => { draw.current(); }, [backdrop]);
  // the control that had focus can leave (the scrubber at the end, the end's buttons on Watch again): focus follows
  useEffect(() => {
    const active = document.activeElement;
    if (!active || active === document.body || active === dialog.current) (ended ? againButton : toggleButton).current?.focus();
  }, [ended]);

  // the postcard: drawn as the ending arrives (without the day, the default) and again if the day is asked for, so the
  // Share tap shares at once (iPhone allows a share only right after a tap). card: null, or the preview { day }.
  const [card, setCard] = useState(null);
  const [cards, setCards] = useState({});
  const cardKey = card?.day ? "day" : "plain";
  useEffect(() => {
    if (!ended || share || !story || cards[cardKey]) return;
    let live = true;
    drawPostcard(story, { day: cardKey === "day", city: city.walks })
      .then(file => live && setCards(old => ({ ...old, [cardKey]: file }))).catch(() => {});
    return () => { live = false; };
  }, [ended, share, story, cards, cardKey, city.walks]);
  const cardFile = cards[cardKey] ?? null;
  const cardUrl = useMemo(() => cardFile ? URL.createObjectURL(cardFile) : null, [cardFile]);
  useEffect(() => () => { if (cardUrl) URL.revokeObjectURL(cardUrl); }, [cardUrl]);
  const cardButton = useRef(null), cardFirst = useRef(null);
  useEffect(() => { (card ? cardFirst : cardButton).current?.focus(); }, [Boolean(card)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!ended) setCard(null); }, [ended]);

  // the ending's frame: between the top buttons and the end panel's first words, eased in (still: at once)
  const endFrame = useRef({ top: 0, bottom: 0, mix: 0 });
  const lastReflect = useRef(null); // where the reflection's words were, for the move into the end panel
  useLayoutEffect(() => {
    const words = dialog.current?.querySelector(".replay-captions .replay-reflect");
    if (words) lastReflect.current = words.getBoundingClientRect();
    else if (!ended) lastReflect.current = null; // only the reflection just seen moves into the panel
  });
  useLayoutEffect(() => {
    const frame = endFrame.current;
    if (!ended) { frame.mix = 0; return; }
    const measure = () => {
      const top = dialog.current?.querySelector(".replay-top")?.getBoundingClientRect().bottom ?? 0;
      const words = dialog.current?.querySelector(".replay-end > *")?.getBoundingClientRect().top ?? 0;
      Object.assign(frame, { top: top + 8, bottom: words - 12 });
    };
    measure();
    // a phone turned, bigger text, or the notes opened: the walk moves to the space left
    const panel = dialog.current?.querySelector(".replay-end");
    const observer = new ResizeObserver(() => { measure(); if (lights.lit && !card) lights.fit(); draw.current(); });
    if (panel) observer.observe(panel);
    if (dialog.current) observer.observe(dialog.current);
    // the title stays where the reflection left it, then moves into the panel (no blink, no jump)
    const title = dialog.current?.querySelector(".replay-end .replay-reflect");
    const was = lastReflect.current;
    if (title && was && !still && !card) {
      const now = title.getBoundingClientRect();
      title.style.animation = "none";
      title.animate([{ transform: `translate(${was.left - now.left}px, ${was.top - now.top}px)` }, { transform: "none" }],
        { duration: DUR.large, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
    }
    if (lights.lit) {
      const stop = lights.play({ still, from: rest.current, each: mix => { frame.mix = mix; draw.current(); } });
      return () => { stop(); observer.disconnect(); };
    }
    if (still) { frame.mix = 1; draw.current(); return () => observer.disconnect(); }
    let raf = 0;
    const from = performance.now();
    const tick = now => {
      const k = Math.min(1, (now - from) / DUR.large);
      frame.mix = 1 - (1 - k) ** 3;
      draw.current();
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  }, [ended, Boolean(card), still]); // eslint-disable-line react-hooks/exhaustive-deps


  function seek(to, play = playing) {
    t.current = Math.max(0, to);
    lights.settle(t.current >= reflect.start);
    t.current = Math.min(filmEnd(), t.current);
    setEnded(t.current >= filmEnd());
    draw.current();
    setPlaying(play && t.current < filmEnd());
  }
  const again = () => { seek(0, true); };
  const toggle = () => ended ? again() : setPlaying(value => !value);
  const step = direction => {
    const now = t.current;
    const target = direction > 0 ? marks.find(mark => mark > now + 50) ?? plan.total : [...marks].reverse().find(mark => mark < now - 600) ?? 0;
    seek(target);
  };
  function onKey(event) {
    // the dialog closes itself; what's under it stays open. React listens on document (Next roots it there), as do the
    // pages under the replay, so only stopping the rest of document's listeners keeps Profile from closing too
    if (event.key === "Escape") {
      event.nativeEvent.stopImmediatePropagation();
      if (card) { event.preventDefault(); setCard(null); } // Escape leaves the postcard first, then the replay
      return;
    }
    // the focused control's own keys come first: Space on a button, the notes or the date box; arrows in a field
    if (event.target.closest?.("button, summary, input, label, a, select, textarea") && (event.key === " " || event.key === "Enter")) return;
    if (event.target.closest?.("input, select, textarea")) return;
    if (event.key === " " || event.key === "k") { event.preventDefault(); toggle(); }
    else if (event.key === "ArrowRight") { event.preventDefault(); step(1); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); step(-1); }
    else if (event.key === "Home") { event.preventDefault(); seek(0); }
    else if (event.key === "End") { event.preventDefault(); seek(plan.total); }
  }
  // the scrubber: drag along it to any moment; the replay waits while a finger is on it
  const dragging = useRef(null);
  function scrubTo(event) {
    const box = scrub.current.getBoundingClientRect();
    seek(clamp01((event.clientX - box.left) / box.width) * plan.total, false);
  }

  if (!story) return null;
  const reflection = lit => <div key="reflect" className="replay-reflect">
    <h2>{story.title}</h2>
    <p>{story.facts.join(" · ")}</p>
    {!lit && story.others.length > 0 && neighborhoods > 1 && <p className="replay-boston">
      <span className="replay-walked-key" aria-hidden="true"/>Your Boston: walked in {neighborhoods} neighborhoods</p>}
  </div>;
  // the end's words and buttons. lit: with the lights' line. unseen: drawn once before, to know the room it takes
  const panel = ({ lit, unseen = false }) => <div className={`replay-end${lit ? " is-lit" : ""}${unseen ? " is-unseen" : ""}`} {...unseen && { "aria-hidden": true, inert: true }}>
    {reflection(lit)}
    {lit ? <div className="replay-arrival" style={{ "--at": `${lights.from}ms` }}>{lights.area && <span aria-hidden="true"><AreaArt area={lights.area}/></span>}<div><p>{lights.words[0]}</p><p>{lights.words[1]}</p></div></div>
      : <Logo kind="mark" className="replay-mark" draw={0} aria-hidden="true"/>}{/* the line you've just followed becomes the logo's */}
    {roll.length > 0 && <ul className="replay-roll">{roll.map((item, i) => <li key={item.src} style={{ "--i": i, "--tilt": `${item.tilt ?? 0}deg` }}>
      <img src={item.src} alt={item.alt}/></li>)}</ul>}
    <div className="replay-actions">
      <button ref={unseen ? null : againButton} type="button" className="replay-primary" onClick={again}><Icon name="replay" size={18}/>Watch again</button>
      {onWalkThis && <button type="button" className="replay-secondary" onClick={onWalkThis}><Icon name="walk" size={18}/>Walk this</button>}
      {onShare && <button type="button" className="replay-secondary" onClick={onShare}>Share with friends</button>}
      {!share && <button ref={unseen ? null : cardButton} type="button" className="replay-secondary" onClick={() => setCard({ day: false })}>
        <Icon name="download" size={18}/>Make a postcard</button>}
    </div>
    {/* the facts line, the rings and each photo's caption already say what's planned, routed or placed; the details sit here */}
    <details className="replay-legend">
      <summary>How this replay was drawn</summary>
      {story.legend.map(line => <p key={line} className="replay-note">{line}</p>)}
    </details>
  </div>;
  const { beat, index } = beatAt(plan.beats, t.current);
  const kind = ended ? "end" : beat.kind;
  const before = plan.beats[index - 1];
  // a stop's name stays into the stretch after it, leaving as the line moves on
  const stop = beat.kind === "stop" ? story.stops[beat.index] : beat.kind === "leg" && before?.kind === "stop" ? story.stops[before.index] : null;
  const moment = beat.kind === "photo" ? story.moments.find(item => item.index === beat.index) : null;
  const stopLabel = stop && `Stop ${stop.index + 1}${story.stopsState === "planned" ? " · on the plan" : ""}`; // a place in order, never "x of y"
  const caption = kind === "opening" ? `${story.when}. ${story.title}` : beat.kind === "stop" ? `${stopLabel}: ${stop.name}`
    : moment ? `${moment.prompt ? `${moment.prompt}. ` : ""}${moment.where}`
    : kind === "reflect" || kind === "end" ? `${story.title}. ${story.facts.join(", ")}${kind === "end" && lights.lit ? `. ${lights.words.join(" ")}` : ""}` : kind === "city" ? "Your Boston" : "";
  const canShareFile = Boolean(cardFile && typeof navigator !== "undefined" && navigator.canShare?.({ files: [cardFile] }));

  return <dialog ref={dialog} className="replay" data-light={story.light} data-beat={kind} data-still={still || undefined} data-lit={lights.lit || undefined}
    aria-label={`Replay of ${story.title}`} onKeyDown={onKey} onClose={onClose}
    onCancel={event => { if (card) { event.preventDefault(); setCard(null); } }}>
    <div className="replay-stage" onClick={() => { if (ended) lights.finish(); else toggle(); }} data-beat-index={beatIndex}>
      {livingCityOn && completion && <div ref={lights.layer} className="replay-lights" aria-hidden="true"/>}
      <svg className="replay-map" width="100%" height="100%" aria-hidden="true">
        <g ref={camera} className="replay-camera">
          <g ref={network}>
            <path className="replay-city" d={backdrop.walks}/>
            <path ref={places} className="replay-places" d={backdrop.places}/>
            {backdrop.lines.map(line => <path key={line.id} className="replay-t" d={line.d} stroke={line.color}/>)}
          </g>
          <g ref={others} className="replay-others">{story.others.map((points, i) => <path key={i} d={dLine(points)}/>)}</g>
          <path ref={ghost} className="replay-ghost" d={dLine(story.line)}/>
          <path ref={route} className="replay-route" d={dLine(story.line)} pathLength="1000" strokeDasharray="1000 1001"/>
        </g>
      </svg>
      <div className="replay-marks" aria-hidden="true">
        <div ref={names} className="replay-names">{backdrop.names.map((item, i) => <span key={item.name} ref={el => { refs.current.names[i] = el; }}
          className={`replay-name${item.water ? " is-water" : ""}`}>{item.name}</span>)}</div>
        {story.stops.map((item, i) => <span key={i} ref={el => { refs.current.stops[i] = el; }} className="replay-stop"/>)}
        <span ref={head} className="replay-head"/>
        {story.moments.map((item, i) => <figure key={i} ref={el => { refs.current.prints[i] = el; }} className="replay-print">
          <img src={item.src} alt="" decoding="async"/>
        </figure>)}
      </div>
      <div className="replay-light" aria-hidden="true"/>
    </div>

    <div className="replay-captions" aria-hidden="true">
      {(kind === "opening" || kind === "depart") && <div key="opening" className="replay-title-card">
        <p className="replay-when">{story.when}</p>
        <h2>{story.title}</h2>
        {story.area && <p className="replay-area">{story.area}</p>}
      </div>}
      {stop && <div key={`stop-${stop.index}`} className="replay-stop-card" data-state={story.stopsState}>
        <p className="replay-kicker">{stopLabel}</p>
        <h3>{stop.name}</h3>
        {stop.note && <p>{stop.note}</p>}
      </div>}
      {moment && <div key={`photo-${moment.index}`} className="replay-photo-card">
        {moment.prompt && <h3>{moment.prompt}</h3>}
        <p data-exact={moment.exact || undefined}>{moment.where}</p>
      </div>}
      {(kind === "reflect" || kind === "city") && reflection(lights.lit)}
    </div>
    {/* what a screen reader hears, one line per beat */}
    <p className="sr-only" role="status">{caption}</p>

    <div className="replay-top">
      {!ended && <button ref={toggleButton} type="button" className="replay-icon" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
        <Icon name={playing ? "pause" : "play"} size={20}/>
      </button>}
      <button type="button" className="replay-icon" onClick={() => dialog.current?.close()} aria-label="Close the replay">
        <Icon name="close" size={20}/>
      </button>
    </div>

    {!ended && <div className="replay-scrub" ref={scrub} role="slider" tabIndex={0} aria-label="Replay position"
      aria-valuemin={0} aria-valuemax={Math.round(plan.total / 1000)} aria-valuenow={0}
      aria-valuetext={caption || "On the way"}
      onPointerDown={event => { dragging.current = { playing }; event.currentTarget.setPointerCapture(event.pointerId); scrubTo(event); }}
      onPointerMove={event => { if (dragging.current) scrubTo(event); }}
      onPointerUp={() => { if (dragging.current?.playing) setPlaying(true); dragging.current = null; }}
      onPointerCancel={() => { dragging.current = null; }}>
      <span className="replay-track"><span ref={fill} className="replay-fill"/></span>
      {marks.slice(1).map(mark => <span key={mark} className="replay-tick" style={{ left: `${(mark / plan.total) * 100}%` }}/>)}
    </div>}

    {ended && !card && panel({ lit: lights.lit })}

    {ended && card && <div className="replay-end replay-postcard" role="group" aria-labelledby="replay-postcard-title">
      <h2 id="replay-postcard-title">Your postcard</h2>
      <div className="replay-postcard-frame">
        {cardUrl ? <img src={cardUrl} alt={`Postcard: ${story.title}${card.day ? `, ${story.day}` : ""}`}/> : <span className="replay-postcard-wait">Drawing…</span>}
      </div>
      <label className="replay-check">
        <input ref={cardFirst} type="checkbox" checked={card.day} onChange={event => setCard({ day: event.target.checked })}/>
        <span>Show the date <small>{story.day}</small></span>
      </label>
      <div className="replay-actions">
        <button type="button" className="replay-primary" disabled={!cardFile} onClick={() => sendPostcard(cardFile, story.title)}>
          <Icon name={canShareFile ? "share" : "download"} size={18}/>{canShareFile ? "Share" : "Save image"}</button>
        <button type="button" className="replay-secondary" onClick={() => setCard(null)}>Back</button>
      </div>
      <p className="replay-note">Made on this phone. Only what you see goes out.</p>
    </div>}
    {lights.unsettled && panel({ lit: true, unseen: true })}
  </dialog>;
}

// ---------- the postcard: the walk as one picture to keep or send ----------

const loadImage = src => new Promise(done => {
  const image = new Image();
  image.onload = () => done(image); image.onerror = () => done(null); image.src = src;
});
/** Up to `max` lines of `text` in `width`, the last one ending in … if it had to stop. */
function wrapLines(g, text, width, max = 2) {
  const lines = [];
  let line = "";
  for (const word of String(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width <= width || !line) { line = next; continue; }
    lines.push(line); line = word;
    if (lines.length === max) break;
  }
  if (lines.length < max) lines.push(line);
  else if (line && lines.length === max) {
    let last = lines[max - 1];
    while (g.measureText(`${last}…`).width > width && last.includes(" ")) last = last.slice(0, last.lastIndexOf(" "));
    lines[max - 1] = `${last}…`;
  }
  return lines.filter(Boolean);
}

/**
 * The walk as one picture to keep or send, 1080×1350. Two compositions: with photos, the walk across the top and up to
 * three of your prints fanned over its foot; without, the walk large with its first and last stops named. Only photos
 * kept on this phone go in (a remote one would lock the canvas). The day is left off unless asked for.
 */
async function drawPostcard(story, { day = false, city = [] } = {}) {
  const W = 1080, H = 1350, M = 72, css = getComputedStyle(document.documentElement);
  const v = name => css.getPropertyValue(name).trim();
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const g = canvas.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, v("--harbor-deep")); sky.addColorStop(1, v("--harbor-night"));
  g.fillStyle = sky; g.fillRect(0, 0, W, H);

  const picks = [...story.moments, ...story.loose].filter(item => !item.remote).slice(0, 3);
  const prints = (await Promise.all(picks.map(async (item, i) => ({ ...item, image: await loadImage(item.src), tilt: item.tilt ?? [-4, 3, -2][i] }))))
    .filter(item => item.image);
  const rich = prints.length > 0;

  // the words, measured first so everything above makes room for them
  await document.fonts?.load?.("72px 'Young Serif'").catch(() => {});
  g.font = "72px 'Young Serif', Georgia, serif";
  const titleLines = wrapLines(g, story.title, W - M * 2);
  const factsY = H - 84, titleY = factsY - 74, firstTitleY = titleY - (titleLines.length - 1) * 80, kickerY = firstTitleY - 86;

  // the walk, fitted into what's left: across the top with photos, filling the card without
  // with photos: a row of prints over the words, and the walk whole above them (never under a print)
  const printH = 300, printsY = kickerY - 60 - printH / 2;
  const box = rich ? { y: 140, h: printsY - printH / 2 - 30 - 140 } : { y: 170, h: kickerY - 90 - 170 };
  const pts = [...story.line, ...story.stops.map(stop => stop.xy)];
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const spanX = Math.max(...xs) - Math.min(...xs) || 1, spanY = Math.max(...ys) - Math.min(...ys) || 1;
  const k = Math.min((W - M * 2) / spanX, box.h / spanY) * 0.86;
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const at = ([x, y]) => [W / 2 + (x - cx) * k, box.y + box.h / 2 + (y - cy) * k];
  const to = projector(story.origin);
  g.lineCap = g.lineJoin = "round";
  // the city around it, faint: every ontheway walk nearby
  g.save(); g.beginPath(); g.rect(0, 0, W, kickerY - 60); g.clip();
  g.globalAlpha = 0.16; g.strokeStyle = v("--accent-on-dark"); g.lineWidth = 2;
  for (const item of city) { g.beginPath(); item.path.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...at(to(p)))); g.stroke(); }
  g.restore();
  for (const [width, color] of [[18, v("--harbor-night")], [10, v("--route-glow")]]) {
    g.beginPath(); story.line.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...at(p)));
    g.strokeStyle = color; g.lineWidth = width; g.stroke();
  }
  for (const stop of story.stops) { // visited: filled; the plan's: a ring
    g.beginPath(); g.arc(...at(stop.xy), 11, 0, Math.PI * 2);
    if (story.stopsState === "planned") { g.lineWidth = 5; g.strokeStyle = v("--replay-ink"); g.fillStyle = v("--harbor-night"); g.fill(); g.stroke(); }
    else { g.fillStyle = v("--replay-ink"); g.fill(); }
  }
  if (!rich && story.stops.length) { // where it began and ended, named
    g.font = "600 30px system-ui, sans-serif";
    for (const stop of [story.stops[0], story.stops.at(-1)].filter((item, i, all) => i === 0 || item !== all[0])) {
      const [x, y] = at(stop.xy), text = stop.name.length > 28 ? `${stop.name.slice(0, 27)}…` : stop.name;
      const w = g.measureText(text).width, left = x > W / 2 ? Math.max(M, x - 24 - w) : Math.min(W - M - w, x + 24);
      g.lineWidth = 8; g.strokeStyle = v("--harbor-night"); g.strokeText(text, left, y + 10);
      g.fillStyle = v("--replay-ink"); g.fillText(text, left, y + 10);
    }
  }
  // the prints, fanned over the walk's foot
  const slots = [[0], [-140, 140], [-280, 0, 280]][prints.length - 1] ?? [];
  prints.forEach((item, i) => {
    const w = 240, h = printH, pad = 13;
    g.save(); g.translate(W / 2 + slots[i], printsY + (i === 1 && prints.length === 3 ? -14 : 0)); g.rotate(item.tilt * Math.PI / 180);
    g.shadowColor = "rgb(0 0 0 / .45)"; g.shadowBlur = 30; g.shadowOffsetY = 12;
    g.fillStyle = v("--replay-ink"); g.fillRect(-w / 2, -h / 2, w, h);
    g.shadowColor = "transparent";
    const iw = w - pad * 2, ih = h - pad - 52, { image } = item;
    const scale = Math.max(iw / image.width, ih / image.height), sw = iw / scale, sh = ih / scale;
    g.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, -w / 2 + pad, -h / 2 + pad, iw, ih);
    g.restore();
  });

  // the words: the day if asked for (else where it was), the title, the facts; the wordmark at the top
  g.textBaseline = "alphabetic";
  g.font = "32px system-ui, sans-serif"; g.fillStyle = v("--replay-muted");
  g.fillText(day ? story.day : story.area ?? "Boston", M, kickerY, W - M * 2);
  g.font = "72px 'Young Serif', Georgia, serif"; g.fillStyle = v("--replay-ink");
  titleLines.forEach((line, i) => g.fillText(line, M, firstTitleY + i * 80));
  g.font = "32px system-ui, sans-serif"; g.fillStyle = v("--replay-muted");
  g.fillText(story.facts.join(" · "), M, factsY, W - M * 2);
  g.save(); // the logo, line and name side by side (lib/brand.mjs)
  g.translate(M, 58); g.scale(.42, .42); g.translate(-2, -12);
  g.strokeStyle = v("--accent-on-dark"); g.lineWidth = MARK_WIDTH; g.lineCap = g.lineJoin = "round"; g.stroke(new Path2D(MARK));
  g.translate(272, 25); g.scale(1.1, 1.1); g.fillStyle = v("--replay-ink"); g.fill(new Path2D(WORD));
  g.restore();
  const blob = await new Promise(done => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("postcard");
  return new File([blob], `ontheway-${story.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`, { type: "image/png" });
}

let sending = false; // a second tap while the share sheet is opening does nothing
function sendPostcard(file, title) {
  if (!file || sending) return;
  const download = () => {
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  };
  sending = true;
  const done = () => { sending = false; };
  if (!navigator.canShare?.({ files: [file] })) { download(); setTimeout(done, 1500); return; }
  navigator.share({ files: [file], title })
    .catch(error => { if (error?.name !== "AbortError") download(); }) // refused, not cancelled: keep it the other way
    .finally(done);
}
