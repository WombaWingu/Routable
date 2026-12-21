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
import { Icon } from "./icons";
import { reducedMotion } from "./motion";
import { loadActivityPhotoUrls } from "./profile";
import { loadWalkPhotos } from "../lib/stop-photos.mjs";
import { FEATURES, NEIGHBORHOODS } from "../lib/area-labels.mjs";
import { beatAt, buildStory, cameraAt, chapters, drawnAt, projector, shotsForCompletion, timeline } from "../lib/replay.mjs";

const easeOut = k => 1 - (1 - k) ** 3;
const easeInOut = k => k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
const clamp01 = k => Math.min(1, Math.max(0, k));
const PIN_W = 46;           // a print pinned on the map
const PHOTO_IN = 520, PHOTO_OUT = 420, DEVELOP = 1100; // ms within a photo beat

let cityLines = null; // every ontheway walk's line, fetched once (the sign-in's file, already cached by most visitors)
const loadCity = () => cityLines ??= fetch("/welcome-lines.json").then(r => r.ok ? r.json() : []).catch(() => []);

const dLine = points => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

export default function JourneyReplay({ completion, walk = null, completions = [], neighborhoods = 0, onClose, onShare = null }) {
  const dialog = useRef(null);
  const [opener] = useState(() => typeof document === "undefined" ? null : document.activeElement); // focus goes back here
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
    if (completion.category === "Logged excursion" && (completion.photoPaths?.length || completion.activityId))
      loadActivityPhotoUrls(completion.photoPaths, completion.activityId)
        .then(urls => live && setUploaded(urls.map((src, i) => ({ src, alt: `${completion.title} photo ${i + 1}`, remote: true })))).catch(() => {});
    return () => { live = false; };
  }, [completion]);

  const story = useMemo(() => {
    const shots = shotsForCompletion(loadWalkPhotos(), completion, completions);
    const others = completions.filter(item => item.id !== completion.id && item.path?.length > 1).map(item => item.path);
    return buildStory({ completion, walk, shots, others, uploaded });
  }, [completion, walk, completions, uploaded]);
  const plan = useMemo(() => story && timeline(story), [story]);
  const marks = useMemo(() => plan ? chapters(plan) : [], [plan]);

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

  // one frame, at t: the camera, the line, its drawing end, the stops it has reached, and the prints
  const draw = useRef(() => {});
  draw.current = () => {
    if (!story || !camera.current) return;
    const now = t.current, { w, h } = size.current;
    const { beat, index, k } = beatAt(plan.beats, now);
    const cam = cameraAt(story, plan, now, { still });
    const street = cameraAt(story, plan, plan.beats[1].end, { still }).span; // street level, as the line starts
    // the ending lifts the picture into the top of the screen, leaving the lower part to its words
    const cy = h / 2 - h * 0.2 * cam.lift;
    const s = Math.min(w, h * (1 - 0.45 * cam.lift)) / cam.span;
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
      if (el) el.style.transform = `translate(${sx(item.xy[0])}px, ${sy(item.xy[1])}px) translate(-50%, -50%)`;
    });
    others.current?.setAttribute("stroke-width", 3 / s);
    const settled = beat.kind === "leg" && still ? (k < 0.5 ? beat.from : beat.to) : drawnAt(plan.beats, now); // reduced: stop by stop
    route.current.style.strokeDashoffset = String(1000 * (1 - settled));
    const [hx, hy] = story.path.pointAt(settled);
    head.current.style.transform = `translate(${sx(hx)}px, ${sy(hy)}px)`;
    head.current.style.opacity = beat.kind === "opening" || beat.kind === "reflect" || beat.kind === "city" ? "0" : "1";
    if (others.current) others.current.style.opacity = beat.kind === "city" ? String(clamp01(k * 2)) : "0";
    story.stops.forEach((stop, i) => {
      const el = refs.current.stops[i];
      if (!el) return;
      el.style.transform = `translate(${sx(stop.xy[0])}px, ${sy(stop.xy[1])}px)`;
      el.classList.toggle("is-on", settled >= stop.at - 1e-4 && beat.kind !== "opening");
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
        el.style.transform = `translate(${featured ? w / 2 : pinX}px, ${featured ? h * 0.44 : pinY}px) translate(-50%, -50%) rotate(${featured ? 0 : moment.tilt}deg) scale(${featured ? 1 : pin / big})`;
        el.style.opacity = featured ? String(clamp01(Math.min(elapsed, left) / 200)) : pinned && beat.kind !== "city" ? "1" : "0";
        el.firstChild.style.filter = "";
      } else {
        const x = pinX + (w / 2 - pinX) * p, y = pinY + (h * 0.44 - pinY) * p;
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${moment.tilt * (1 - p)}deg) scale(${pin / big + (1 - pin / big) * p})`;
        // pulling back to the city: the prints step aside for the lines (the ending keeps them, as a roll)
        el.style.opacity = pinned || featured ? String(beat.kind === "city" ? 1 - clamp01(k * 2.5) : 1) : "0";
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
    if (now >= plan.total) setEnded(true);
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
      t.current = Math.min(plan.total, t.current + Math.min(64, time - last)); // a dropped frame never skips a moment
      last = time;
      draw.current();
      if (t.current >= plan.total) { setPlaying(false); return; }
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

  // the postcard is drawn as the ending arrives, so a tap shares it at once (iPhone allows a share only right after a tap)
  const [postcard, setPostcard] = useState(null);
  useEffect(() => {
    if (!ended || postcard || !story) return;
    let live = true;
    drawPostcard(story).then(file => live && setPostcard(file)).catch(() => {});
    return () => { live = false; };
  }, [ended, postcard, story]);

  function seek(to, play = playing) {
    t.current = Math.min(plan.total, Math.max(0, to));
    setEnded(t.current >= plan.total);
    draw.current();
    setPlaying(play && t.current < plan.total);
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
    if (event.key === "Escape") { event.nativeEvent.stopImmediatePropagation(); return; }
    if (event.target.closest?.("button")) { if (event.key === " " || event.key === "Enter") return; } // the button's own click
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
  const reflection = <div key="reflect" className="replay-reflect">
    <h2>{story.title}</h2>
    <p>{story.facts.join(" · ")}</p>
    {story.others.length > 0 && neighborhoods > 1 && <p className="replay-boston">
      <span className="replay-walked-key" aria-hidden="true"/>Your Boston: walked in {neighborhoods} neighborhoods</p>}
  </div>;
  const roll = [...story.moments, ...story.loose].slice(0, 8); // the photos, together at the end
  const { beat, index } = beatAt(plan.beats, t.current);
  const kind = ended ? "end" : beat.kind;
  const before = plan.beats[index - 1];
  // a stop's name stays into the stretch after it, leaving as the line moves on
  const stop = beat.kind === "stop" ? story.stops[beat.index] : beat.kind === "leg" && before?.kind === "stop" ? story.stops[before.index] : null;
  const moment = beat.kind === "photo" ? story.moments.find(item => item.index === beat.index) : null;
  const caption = kind === "opening" ? story.title : beat.kind === "stop" ? stop.name : moment ? moment.alt
    : kind === "reflect" || kind === "end" ? `${story.title}. ${story.facts.join(", ")}` : kind === "city" ? "Your Boston" : "";

  return <dialog ref={dialog} className="replay" data-light={story.light} data-beat={kind} data-still={still || undefined}
    aria-label={`Replay of ${story.title}`} onKeyDown={onKey} onClose={onClose}>
    <div className="replay-stage" onClick={toggle} data-beat-index={beatIndex}>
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
      {stop && <div key={`stop-${stop.index}`} className="replay-stop-card">
        <h3>{stop.name}</h3>
        {stop.note && <p>{stop.note}</p>}
      </div>}
      {(kind === "reflect" || kind === "city") && reflection}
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

    {ended && <div className="replay-end">
      {reflection}
      {roll.length > 0 && <ul className="replay-roll">{roll.map((item, i) => <li key={item.src} style={{ "--i": i, "--tilt": `${item.tilt ?? 0}deg` }}>
        <img src={item.src} alt={item.alt}/></li>)}</ul>}
      <div className="replay-actions">
        <button ref={againButton} type="button" className="replay-primary" onClick={again}><Icon name="replay" size={18}/>Watch again</button>
        {onShare && <button type="button" className="replay-secondary" onClick={onShare}>Share with friends</button>}
        <button type="button" className="replay-secondary" disabled={!postcard} onClick={() => sendPostcard(postcard, story.title)}>
          <Icon name="download" size={18}/>Save as a postcard</button>
      </div>
      <p className="replay-note">{story.straight ? "The line is drawn stop to stop, not the streets walked." : "The line is the walk’s route, not a GPS track."}</p>
    </div>}
  </dialog>;
}

// ---------- the postcard: the walk as one picture to keep or send ----------

async function drawPostcard(story) {
  const W = 1080, H = 1350, css = getComputedStyle(document.documentElement);
  const v = name => css.getPropertyValue(name).trim();
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const g = canvas.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, v("--harbor-deep")); sky.addColorStop(1, v("--harbor-night"));
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // the walk, fitted into the top two thirds
  const xs = story.line.map(p => p[0]), ys = story.line.map(p => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const k = 760 / span, cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const at = ([x, y]) => [W / 2 + (x - cx) * k, 470 + (y - cy) * k];
  g.lineCap = g.lineJoin = "round";
  for (const [width, color] of [[16, v("--harbor-night")], [9, v("--route-glow")]]) {
    g.beginPath(); story.line.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...at(p)));
    g.strokeStyle = color; g.lineWidth = width; g.stroke();
  }
  g.fillStyle = v("--replay-ink");
  for (const stop of story.stops) { g.beginPath(); g.arc(...at(stop.xy), 10, 0, Math.PI * 2); g.fill(); }
  // up to three of your photos, as prints along the bottom (only ones kept on this phone: a remote one would lock the canvas)
  const local = story.moments.slice(0, 3);
  await Promise.all(local.map((moment, i) => new Promise(done => {
    const image = new Image();
    image.onload = () => {
      g.save(); g.translate(250 + i * 290, 1000); g.rotate(moment.tilt * Math.PI / 180);
      g.fillStyle = v("--replay-ink"); g.fillRect(-118, -146, 236, 292);
      const side = Math.min(image.width, image.height * 0.8);
      g.drawImage(image, (image.width - side) / 2, (image.height - side / 0.8) / 2, side, side / 0.8, -106, -134, 212, 265);
      g.restore(); done();
    };
    image.onerror = done; image.src = moment.src;
  })));
  await document.fonts?.load?.("64px 'Young Serif'").catch(() => {});
  g.fillStyle = v("--replay-ink"); g.textBaseline = "alphabetic";
  g.font = "64px 'Young Serif', Georgia, serif";
  g.fillText(story.title, 72, local.length ? 1220 : 1080, W - 144);
  g.font = "32px system-ui, sans-serif"; g.fillStyle = v("--replay-muted");
  g.fillText([story.when, ...story.facts].join(" · "), 72, local.length ? 1272 : 1132, W - 144);
  g.fillStyle = v("--accent-on-dark"); g.font = "28px system-ui, sans-serif";
  g.fillText("ontheway.", 72, 96);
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
