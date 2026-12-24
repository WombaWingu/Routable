"use client";

// The moments of doing a walk: arriving at a stop (the arrival card and its undo toast) and the finds
// on the stretch you're walking (hint cards you check in with a photo).

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import gsap from "gsap";
import { HugeiconsIcon } from "@hugeicons/react";
import { Camera01Icon } from "@hugeicons/core-free-icons";
import { useFadesOut } from "./fades-out";
import { Icon } from "./icons";
import { KeepPhotos } from "./keep-photos";
import { pressed } from "./layers";
import { DUR, ghost, move, reducedMotion, slide } from "./motion";
import { fetchPlacePhoto } from "../lib/place-profile.mjs";
import { googlePhotosOn } from "../lib/features.mjs";
import { minutesLabel } from "../lib/directions.mjs";
import { endedEarly } from "../lib/walk-record.mjs";
import { FIND_RADIUS_M, checkFind, saveFound, shrinkPhoto } from "../lib/finds.mjs";
import { PhotoCredit } from "./photo-credit";
import { PhotoSet } from "./photo-viewer";
import { RouteSketch } from "./route-list";
import { ReplayButton } from "./replay-button";

// "How a walk works": opened from the walk page's link or the ? while walking, never in the way of Start walk.
// The first walk on a device explains itself in place instead (a hint line at the first stretch and first stop).
const HOW_KEY = "routable.howItWorks.v1";
export function seenHowItWorks() {
  try { return localStorage.getItem(HOW_KEY) === "1"; } catch { return true; } // no storage: don't nag every time
}
export function markSeenHowItWorks() {
  try { localStorage.setItem(HOW_KEY, "1"); } catch {}
}
// walking: opened from the "?" during a walk, so it only explains (no Start walk; closing goes back to the walk).
export function HowItWorks({ hasFinds, onStart, onClose, walking = false, canStart = true }) {
  const dialog = useRef(null);
  // open at the top, on the title: showModal would focus the last button and scroll the steps away
  // closed by Back the dialog unmounts without close(), so focus goes back to what opened it by hand, as the other sheets do
  const opener = useRef(null); // a ref, so React's dev double-mount doesn't record the dialog's own title as the opener
  useEffect(() => {
    opener.current ??= pressed();
    if (!dialog.current?.open) dialog.current?.showModal(); dialog.current?.querySelector("h2")?.focus(); if (dialog.current) dialog.current.scrollTop = 0;
    return () => { if (opener.current?.isConnected) opener.current.focus({ preventScroll: true }); };
  }, []);
  function start() {
    markSeenHowItWorks();
    onStart();
  }
  const steps = [
    ["Start walk", "Follow the map to the first stop. Turn-by-turn directions show between stops."],
    hasFinds && ["Finds on the way", "Some stretches hide a Boston detail. Tap the finds row for a hint, then photograph it when you spot it."],
    ["The compass", "Turn it on and the arrow points the way. On Android it also buzzes at a turn, the stop, or the wrong way; iPhones show it on screen."],
    ["I’m here / We’re here", "Tap it when you arrive. The card shows the stop and how far the next one is; drag it down to see the map."],
    ["A photo dare on the way", "Each stretch has one. Take it if you like: the photos develop at the end."],
    ["Pick a favorite", "At the end, pick your favorite stop and send the photos to your group."],
    walking && ["Stops and ending", "Tap Stops to see the whole walk. End keeps the stops you reached; Resume on the walk page picks it back up."],
    walking && ["Location off", "Allow location for this site in your browser settings. Turn-by-turn between stops still shows."],
  ].filter(Boolean);
  return <dialog ref={dialog} className="how-it-works" aria-labelledby="how-title" onClose={onClose}>
    <h2 id="how-title" tabIndex={-1}>How a walk works</h2>
    <ol>{steps.map(([title, text], index) => <li key={title}>
      <span className="how-step" aria-hidden="true">{index + 1}</span>
      <div><strong>{title}</strong><p>{text}</p></div>
    </li>)}</ol>
    {walking || !canStart
      ? <button type="button" className="plan-primary" onClick={() => dialog.current?.close()}>{canStart ? "Back to the walk" : "Done"}</button>
      : <>
          <button type="button" className="plan-primary" onClick={start}>Start walk</button>
          <button type="button" className="welcome-link" onClick={() => dialog.current?.close()}>Not yet</button>
        </>}
  </dialog>;
}

// A stop's Google photo with the credit Google requires; nothing at all when the place has no photo.
function StopPhoto({ placeId, className, walk = null }) {
  const [photo, setPhoto] = useState(undefined), [ready, setReady] = useState(false); // undefined: loading, null: none; ready: it can be seen
  useEffect(() => {
    let active = true;
    setPhoto(undefined);
    setReady(false);
    if (!placeId || !googlePhotosOn) { setPhoto(null); return; }
    fetchPlacePhoto(placeId, 900).then(result => active && setPhoto(result)).catch(() => active && setPhoto(null));
    return () => { active = false; };
  }, [placeId]);
  if (photo === null) return null;
  return <figure className={`stop-hero ${className} ${ready ? "is-ready" : ""}`} data-sheet-drag>
    {/* while the photo loads: the walk's own drawing, not a grey box */}
    {walk && <RouteSketch walk={walk}/>}
    {/* no referrerPolicy: Google checks the referrer against the key's website restrictions */}
    {photo && <img src={photo.src} alt="" onLoad={() => setReady(true)} onError={() => setPhoto(null)}/>}
    {ready && <PhotoCredit author={photo?.author}/>}
  </figure>;
}

// Where you are on the walk: done stops checked, this one filled, the rest open. Past 8 stops the dots
// would crowd a 390px card, so it's the words alone.
function StopProgress({ here, total, skipped = [] }) {
  const done = here - skipped.filter(index => index < here).length;
  const label = here === total - 1 ? "The last stop" : here === 0 ? "The first stop" : `Stop ${here + 1}`; // the dots show the rest: no "of"
  if (total > 8) return <p className="stop-progress-text">{label}</p>;
  return <div className="stop-progress">
    <ol aria-hidden="true">{Array.from({ length: total }, (_, index) => { const skip = skipped.includes(index);
      return <li key={index} className={skip ? "is-skipped" : index < here ? "is-done" : index === here ? "is-here" : ""}>
        <span>{index < here && !skip ? <Icon name="check" size={12}/> : index + 1}</span>
      </li>; })}
    </ol>
    <span className="sr-only">{label}{done > 0 ? `, ${done} ${done === 1 ? "stop" : "stops"} before this one` : ""}{skipped.length ? `, ${skipped.length} skipped` : ""}</span>
  </div>;
}

// Color cameo: a rare, optional "notice something" on one calm stretch. It arrives once (a short rise from where the
// photo dare sits, GSAP so the swatch can land a beat after the card); reduced motion gets a plain fade.
export function ColorCameo({ color, onDismiss }) {
  const card = useRef(null);
  useLayoutEffect(() => {
    const reduce = reducedMotion();
    const ctx = gsap.context(() => {
      if (reduce) { gsap.from(card.current, { opacity: 0, duration: 0.2 }); return; }
      gsap.timeline({ defaults: { ease: "expo.out" } })
        .from(card.current, { y: 10, opacity: 0, duration: 0.32 })
        .from(".cameo-swatch", { scale: 0.6, opacity: 0, duration: 0.36 }, 0.08);
    }, card);
    return () => ctx.revert();
  }, []);
  return <div ref={card} className="cameo" role="status">
    <span className={`cameo-swatch hunt-${color}`} aria-hidden="true"/>
    <span className="cameo-text"><strong>Color cameo</strong>Look for something {color} on this stretch. Snap it if you see it.</span>
    <button type="button" className="inline-link" onClick={onDismiss}>Not now</button>
  </div>;
}

// The photo dare for this stretch: who it's for and what to find, then Snap. Photos go on the walk's roll, frosted in its
// little frame until you see them on the finish card. It never blocks the walk.
export function SnapButton({ prompt = null, dare = null, taken = 0, roll = [], onPhoto }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function take(event) {
    const file = event.target.files?.[0];
    event.target.value = ""; // the same photo can be picked again after an error
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      await onPhoto(file);
    } catch (failure) {
      setError(failure?.name === "QuotaExceededError"
        ? "Your phone is out of room for ontheway’s photos, so this one wasn’t kept."
        : "Couldn’t read that photo. Try taking it again.");
    } finally {
      setBusy(false);
    }
  }
  const latest = roll.at(-1);
  return <div className={`snap ${taken ? "is-done" : ""}`}>
    {prompt && <p className="snap-prompt">
      {taken > 0 && <span className="snap-check"><Icon name="check" size={14}/><span className="sr-only">Done: </span></span>}
      <span>{dare && <b>{dare}: </b>}{dare ? prompt[0].toLowerCase() + prompt.slice(1) : prompt}</span></p>}
    <div className="snap-row">
      <label className={`snap-take ${busy ? "is-busy" : ""}`}>
        <input type="file" accept="image/*" capture="environment" onChange={take} disabled={busy} aria-label={taken ? "Take another photo" : "Take a photo for this dare"}/>
        <HugeiconsIcon icon={Camera01Icon} size={18}/>{busy ? "Saving…" : taken ? "Another" : "Snap"}
      </label>
      {roll.length > 0 && <span className="snap-roll" role="status">
        <span className="snap-roll-frame" aria-hidden="true"><img key={latest.at} src={latest.photo} alt=""/></span>
        {roll.length} on the roll
      </span>}
    </div>
    {error && <p className="find-error" role="alert">{error}</p>}
  </div>;
}

// Arrived at a stop: the place first (its photo and name), what to get there, and where you are on the walk.
// The photo and name are a drag handle for the sheet (page.jsx): pulled down, only the name and the bar stay.
export function ArrivalCard({ stop, walk = null, order, here, skipped = [], total, hint = null }) {
  return <div className="arrival">
    <StopPhoto placeId={stop.placeId} walk={walk} className="arrival-photo"/>
    <div className="arrival-body">
      <h2 id="walk-title" tabIndex={-1} data-sheet-drag>{stop.name}</h2>
      {total > 1 && <StopProgress here={here} total={total} skipped={skipped}/>}
      {(order || stop.note) && <p className="arrival-note">{order ? <>Order: <b>{order}</b></> : stop.note}</p>}
      {hint && <p className="walk-hint">{hint}</p>}
    </div>
  </div>;
}

// The end of a walk, in the order the moment wants: closure (you did it, what it added up to), your favorite moment
// (or Skip), the roll, what it left on your map (one quiet line, only when true), then a quieter "From here"
// zone in `actions`. All of it comes up at once, as one page; the walk's drawing is the only thing on it that plays (`drawnBefore`: not even that).
// Unfound finds never show: only what you found counts. Sharing and Done are in the bar. Time under
// 3 minutes means the walk was tapped through, so it's left out rather than shown as "1 min". No Google call renders
// here: the route is the app's own drawing.
// Where the walk was kept, in plain words: never "saved" for a walk that only lives here. "This phone" only on a phone;
// a computer or a tablet says "in this browser", as a guest's walks do everywhere (durability spec §11).
export const keptHere = () => /iPhone|iPod|Android.*Mobile/.test(globalThis.navigator?.userAgent ?? "") ? "on this phone" : "in this browser";
const ALSO_HERE = ["trying", "failed", "offline", "rejected", "signed_out"]; // not in the account: say where it is
const SAVED = {
  device: "Saved, and only this browser can open it. Sign in to keep it on all your devices.", // a guest: as Me and Settings say
  saving: "Saving to your account…",
  synced: "Saved to your Boston",
  trying: "Still saving to your account…",
  failed: "Couldn’t reach your account yet.",
  offline: "It goes to your account when you’re back online.",
  full: "This browser is out of room, so this walk isn’t kept yet. Leave ontheway open, clear some space and try again.",
  rejected: "Your account couldn’t take this walk.",
  signed_out: "You’re signed out. Sign in again to save it to your account.",
};

export function FinishCard({ onReplay = null, drawnBefore = false, record = null, walk, skipped = [], stats, pick, onPick, finds, found, actions, shots = [], milestone = null, onSeeBoston = null, savedWhere = "device", onRetrySave, onSignInAgain, keeping = null, onKeepPhotos = null, photoRemoval = null }) {
  const head = useRef(null), hadShots = useRef(false);
  useEffect(() => { // the last photo was deleted: the roll went, and the focus with it
    if (hadShots.current && !shots.length && document.activeElement === document.body) head.current?.focus({ preventScroll: true });
    hadShots.current = shots.length > 0;
  }, [shots.length]);
  const [skipAsk, setSkipAsk] = useState(false);
  const favorite = walk.stops.find(stop => stop.name === pick) ?? null;
  const early = endedEarly(record), last = early ? record.walked.at(-1) ?? null : null;
  const beenTo = index => early ? record.visited.includes(index) : !skipped.includes(index); // a stop you didn't reach can't be your favorite
  const seen = walk.stops.filter((_, index) => beenTo(index));
  const drawn = { ...walk, path: early ? record.path : walk.path, stops: record?.walked ?? walk.stops }; // only the part you walked, and never a stop you skipped
  const title = !early ? `You walked ${walk.title}` : !last ? `You set out on ${walk.title}`
    : `You walked ${/^-?\d+\.\d+\s*,/.test(last.name) ? `in ${walk.area}` : `to ${last.name}`}`; // never coordinates for a name
  const foundShots = finds.filter(find => found[find.id]);
  const facts = [
    seen.length > 0 && `${seen.length} ${seen.length === 1 ? "stop" : "stops"}`,
    !early && (Number(stats.miles) < 0.1 ? "under 0.1 mi" : `${stats.miles} mi`), // nobody measured how far an ended one went
    record?.took >= 3 && minutesLabel(record.took),
    early && !last && shots.length > 0 && `${shots.length} ${shots.length === 1 ? "photo" : "photos"}`,
    foundShots.length > 0 && `${foundShots.length} ${foundShots.length === 1 ? "find" : "finds"}`,
  ].filter(Boolean);
  // The list and your favorite stand in for each other: the one fades where it stood as the other comes in there, and what's below
  // closes up. The focus goes along, since what you pressed has gone: to Change, or back to the stop you had chosen. And so does
  // the page, as far as it takes to have your stop in sight with its name, clear of the buttons at the foot.
  function swap(change, chosen = null) {
    const page = head.current.closest(".finish"), shown = () => page.querySelector(".finish-ask:not([inert]), .finish-favorite:not([inert])");
    slide([...page.querySelectorAll(".finish-roll, .finish-kept, .finish-facts")], () => { ghost(shown()); flushSync(change); });
    if (shown()) move(shown(), { opacity: 1 }, { from: { opacity: 0 }, ms: DUR.quick, ease: "ease" });
    const button = shown()?.querySelectorAll("button")[Math.max(0, seen.indexOf(chosen))];
    (button ?? head.current).focus({ preventScroll: true });
    (chosen ? button : shown())?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "instant" : "smooth" });
  }
  return <section className="finish" aria-labelledby="walk-title">
    {onReplay && <ReplayButton hero walk={drawn} still={drawnBefore} onReplay={onReplay}/>}
    <div className="finish-head">
      {!onReplay && <span className="finish-check" aria-hidden="true"><Icon name="check" size={20}/></span>}
      <h2 id="walk-title" ref={head} tabIndex={-1} className={title.length > 39 ? "is-long" : ""}>{title}</h2>
      {facts.length > 0 && <p className="finish-line">{facts.join(" · ")}</p>}
      {last && <p className="finish-from">From {walk.title}</p>}
      {/* where it's kept, first thing after what you did: never below the fold, never "saved" when it's only on this phone */}
      <p className="finish-saved" role="status" data-saved={savedWhere}>
        {!["saving", "full"].includes(savedWhere) && <Icon name="check" size={14}/>}<span>{ALSO_HERE.includes(savedWhere) && `Saved ${keptHere()}. `}{SAVED[savedWhere] ?? SAVED.device}</span>
        {savedWhere === "signed_out" && onSignInAgain && <button type="button" className="inline-link" onClick={onSignInAgain}>Sign in</button>}
        {["failed", "full"].includes(savedWhere) && onRetrySave && <button type="button" className="inline-link" onClick={onRetrySave}>Try again</button>}
      </p>
    </div>
    {favorite
      ? <div className="finish-favorite">
          <StopPhoto key={favorite.name} placeId={favorite.placeId} className="finish-photo"/>
          <div className="finish-favorite-name">
            <p><span>Favorite stop</span><strong className={favorite.name.length > 28 ? "is-long" : ""}>{favorite.name}</strong></p>
            <button type="button" className="inline-link" onClick={() => swap(() => onPick(null), favorite)}>Change</button>
          </div>
        </div>
      : !skipAsk && seen.length > 0 && <div className="finish-ask" role="group" aria-labelledby="finish-ask-title">
          <h3 id="finish-ask-title">Your favorite stop</h3>
          {walk.stops.map((stop, index) => beenTo(index) && <button key={stop.id ?? stop.name} type="button" onClick={() => swap(() => onPick(stop.name))}>
            <span className="finish-ask-number" aria-hidden="true">{index + 1}</span>
            <span><strong>{stop.name}</strong>{stop.note && <small>{stop.note}</small>}</span>
          </button>)}
          <button type="button" className="inline-link finish-skip" onClick={() => swap(() => setSkipAsk(true))}>Skip</button>
        </div>}
    {/* the one question first; the roll follows, so picking a favorite never sits below the fold */}
    {shots.length > 0 && <section className="finish-roll" aria-labelledby="roll-title">
      <h3 id="roll-title">Your roll <span>{shots.length}</span></h3>
      {/* the dare stays with the photo for screen readers; no caption under the picture */}
      <PhotoSet photos={shots.map(shot => ({ src: shot.photo, alt: shot.prompt ?? (shot.to ? `On the way to ${shot.to}` : "On the way"), remove: photoRemoval?.(shot) }))}/>
      {keeping && <KeepPhotos keeping={keeping} onKeep={onKeepPhotos}/>}
    </section>}
    {(milestone || onSeeBoston) && <div className="finish-kept">{milestone && <strong>{milestone}</strong>}
      {onSeeBoston && <button type="button" className="inline-link" onClick={onSeeBoston}>See your Boston</button>}</div>}
    <div className="finish-facts">
      {foundShots.length > 0 && <section className="finish-found" aria-labelledby="found-title">
        <h3 id="found-title">Finds</h3>
        <ul className="finish-finds">{foundShots.map(find => <li key={find.id}>
          <img src={found[find.id].photo} alt={find.name}/>
        </li>)}</ul>
      </section>}
      {!onReplay && drawn.stops.length > 1 && <div className="finish-route" aria-hidden="true"><RouteSketch walk={drawn}/></div>}
      {actions}
    </div>
  </section>;
}

// The next leg, above "Walk to …" on the arrival card's bar.
export function NextLeg({ stop, minutes }) {
  return <p className="arrival-next"><Icon name="walk" size={16}/><span>Next: <b>{stop.name}</b></span>
    {minutes != null && <em>{minutesLabel(minutes)}</em>}</p>;
}

// "Arrived at Mike's · Undo" for 5 seconds after tapping Here, in case it was a slip; the same toast says
// "Walk ended at stop 2 of 4 · Resume". After 5 s it leaves (150 ms, quicker than its 200 ms entrance).
// While a finger or the focus is on it, it waits (a time limit you can stop), and gets its 5 s again after.
export function ArrivalToast({ text, action = "Undo", onAction, low = false }) {
  const [state, setState] = useState("shown"); // shown | leaving | gone
  const [held, setHeld] = useState(false), note = useRef(null);
  useFadesOut(note); // taken up on its offer, or you've walked on
  useEffect(() => {
    if (state === "gone" || held) return;
    const timer = setTimeout(() => setState(state === "shown" ? "leaving" : "gone"), state === "shown" ? 5000 : 150);
    return () => clearTimeout(timer);
  }, [state, held]);
  if (state === "gone") return null;
  return <div ref={note} className={`arrival-toast ${low ? "is-low" : ""} ${state === "leaving" ? "is-leaving" : ""}`} role="status"
    onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
    <span>{text}</span>
    <button type="button" onClick={onAction}>{action}</button>
  </div>;
}

// "Finds on this stretch": a row under the walk's status that opens a hint card for each find.
export function FindsRow({ finds, found, onFound, location }) {
  const [open, setOpen] = useState(false);
  if (!finds.length) return null;
  const count = finds.filter(find => found[find.id]).length;
  return <section className="finds" aria-label="Finds on this stretch">
    <button type="button" className="finds-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <span>Finds on this stretch</span>
      <b>{count ? `${count} found` : finds.length === 1 ? "One here" : `${finds.length} here`}</b>
      <Icon name={open ? "chevronUp" : "chevronDown"} size={16}/>
    </button>
    {open && <ul className="find-cards">
      {finds.map(find => <li key={find.id}><FindCard find={find} entry={found[find.id]} onFound={onFound} location={location}/></li>)}
    </ul>}
  </section>;
}

// One find: the hint up front; "I found it" opens the camera, and once the photo is in, the card flips to it.
function FindCard({ find, entry, onFound, location }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function take(event) {
    const file = event.target.files?.[0];
    event.target.value = ""; // the same photo can be picked again after an error
    if (!file) return;
    setError("");
    const check = checkFind(find, location);
    if (!check.ok) {
      setError(`You’re about ${check.meters} m away. It counts within ${FIND_RADIUS_M} m, so get a little closer and try again.`);
      return;
    }
    setBusy(true);
    try {
      const photo = await shrinkPhoto(file);
      await decodeImage(photo); // flip only once the photo can show, never onto a blank back
      onFound(saveFound(find.id, photo));
    } catch (failure) {
      setError(failure?.name === "QuotaExceededError"
        ? "Your phone is out of room for ontheway’s photos, so this one wasn’t kept."
        : "Couldn’t read that photo. Try taking it again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className={`find-card ${entry ? "is-found" : ""}`}>
    <div className="find-face find-front" aria-hidden={Boolean(entry)}>
      <p className="find-hint">{find.hint}</p>
      <label className={`find-take ${busy ? "is-busy" : ""}`}>
        <input type="file" accept="image/*" capture="environment" onChange={take} disabled={busy || Boolean(entry)}/>
        <HugeiconsIcon icon={Camera01Icon} size={18}/>{busy ? "Saving photo…" : "I found it"}
      </label>
      {error && <p className="find-error" role="alert">{error}</p>}
    </div>
    <div className="find-face find-back" aria-hidden={!entry}>
      {entry && <img src={entry.photo} alt={`Your photo of ${find.name}`}/>}
      <div>
        <strong>{find.name}</strong>
        {find.why && <small>{find.why}</small>}
      </div>
    </div>
  </div>;
}

function decodeImage(src) {
  const image = new Image();
  image.src = src;
  return image.decode();
}
