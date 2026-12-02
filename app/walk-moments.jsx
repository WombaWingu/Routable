"use client";

// The moments of doing a walk: arriving at a stop (the arrival card and its undo toast) and the finds
// on the stretch you're walking (hint cards you check in with a photo).

import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Camera01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "./icons";
import { fetchPlacePhoto } from "../lib/place-profile.mjs";
import { minutesLabel } from "../lib/directions.mjs";
import { FIND_RADIUS_M, checkFind, saveFound, shrinkPhoto } from "../lib/finds.mjs";
import { RouteThumb } from "./profile";
import { PhotoCredit } from "./photo-credit";

// First walk only: one screen on how a walk goes, before the first Start walk. "Start walk" goes on;
// closing it (or Escape) just goes back to the walk page. It never shows again on this device.
const HOW_KEY = "routable.howItWorks.v1";
export function seenHowItWorks() {
  try { return localStorage.getItem(HOW_KEY) === "1"; } catch { return true; } // no storage: don't nag every time
}
// walking: opened from the "?" during a walk, so it only explains (no Start walk; closing goes back to the walk).
export function HowItWorks({ hasFinds, onStart, onClose, walking = false }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  function start() {
    try { localStorage.setItem(HOW_KEY, "1"); } catch {}
    onStart();
  }
  const steps = [
    ["Start walk", "Follow the map to the first stop. Turn-by-turn directions show between stops."],
    hasFinds && ["Finds on the way", "Some stretches hide a Boston detail. Tap the finds row for a hint, then photograph it when you spot it."],
    ["Buzz means look", "With Buzz on, the phone buzzes when it’s time to look: a turn, the stop, or the wrong way. Keep Routable open with the screen on."],
    ["We’re here", "Tap it when you arrive. You’ll see what to order there and how far the next stop is."],
    ["Snap on the way", "Between stops there’s a photo idea for the stretch. Take one if you like; they collect at the end."],
    ["Pick a favorite", "Choose your favorite stop as you go, then share the walk with your group at the end."],
    walking && ["Stops and ending", "Tap Stops to see the whole walk. End stops it; Resume on the walk page picks it back up."],
    walking && ["Can’t see yourself?", "Allow location for this site in your browser settings. Turn-by-turn between stops still shows."],
  ].filter(Boolean);
  return <dialog ref={dialog} className="how-it-works" aria-labelledby="how-title" onClose={onClose}>
    <h2 id="how-title">How a walk works</h2>
    <ol>{steps.map(([title, text], index) => <li key={title}>
      <span className="how-step" aria-hidden="true">{index + 1}</span>
      <div><strong>{title}</strong><p>{text}</p></div>
    </li>)}</ol>
    {walking
      ? <button type="button" className="plan-primary" onClick={() => dialog.current?.close()}>Back to the walk</button>
      : <>
          <button type="button" className="plan-primary" onClick={start}>Start walk</button>
          <button type="button" className="welcome-link" onClick={() => dialog.current?.close()}>Not yet</button>
        </>}
  </dialog>;
}

// A stop's Google photo with the credit Google requires; nothing at all when the place has no photo.
function StopPhoto({ placeId, className }) {
  const [photo, setPhoto] = useState(undefined); // undefined: loading, null: none
  useEffect(() => {
    let active = true;
    setPhoto(undefined);
    if (!placeId) { setPhoto(null); return; }
    fetchPlacePhoto(placeId, 900).then(result => active && setPhoto(result)).catch(() => active && setPhoto(null));
    return () => { active = false; };
  }, [placeId]);
  if (photo === null) return null;
  return <figure className={`stop-hero ${className} ${photo ? "is-ready" : ""}`}>
    {/* no referrerPolicy: Google checks the referrer against the key's website restrictions */}
    {photo && <img src={photo.src} alt=""/>}
    <PhotoCredit author={photo?.author}/>
  </figure>;
}

// Where you are on the walk: done stops checked, this one filled, the rest open. Past 8 stops the dots
// would crowd a 390px card, so it's the words alone.
function StopProgress({ here, total, skipped = [] }) {
  const done = here - skipped.filter(index => index < here).length;
  const label = `Stop ${here + 1} of ${total}`;
  if (total > 8) return <p className="stop-progress-text">{label}</p>;
  return <div className="stop-progress">
    <ol aria-hidden="true">{Array.from({ length: total }, (_, index) => { const skip = skipped.includes(index);
      return <li key={index} className={skip ? "is-skipped" : index < here ? "is-done" : index === here ? "is-here" : ""}>
        <span>{index < here && !skip ? <Icon name="check" size={12}/> : index + 1}</span>
      </li>; })}
    </ol>
    <span className="sr-only">{label}, {done} {done === 1 ? "stop" : "stops"} visited{skipped.length ? `, ${skipped.length} skipped` : ""}</span>
  </div>;
}

// Snap something on the way: a camera button in the walking strip. It never blocks the walk: the photo saves
// quietly, and the shots of this stretch line up next to the button as small thumbnails.
export function SnapButton({ prompt = null, shots = [], onPhoto }) {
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
        ? "Your phone is out of room for Routable’s photos, so this one wasn’t kept."
        : "Couldn’t read that photo. Try taking it again.");
    } finally {
      setBusy(false);
    }
  }
  return <div className="snap">
    {prompt && <p className="snap-prompt">{prompt}</p>}
    <label className={`snap-take ${busy ? "is-busy" : ""}`}>
      <input type="file" accept="image/*" capture="environment" onChange={take} disabled={busy} aria-label="Take a photo on the way"/>
      <HugeiconsIcon icon={Camera01Icon} size={18}/>{busy ? "Saving…" : "Snap"}
    </label>
    {shots.length > 0 && <ul className="snap-shots" aria-label={`${shots.length} ${shots.length === 1 ? "photo" : "photos"} on this stretch`}>
      {shots.slice(-4).map(shot => <li key={shot.at}><img src={shot.photo} alt=""/></li>)}
      {shots.length > 4 && <li className="snap-more" aria-hidden="true">+{shots.length - 4}</li>}
    </ul>}
    {error && <p className="find-error" role="alert">{error}</p>}
  </div>;
}

// Arrived at a stop: the place first (its photo and name), what to get there, then your favorite so far.
export function ArrivalCard({ stop, order, visited, here = visited.length - 1, skipped = [], total, pick, onPick }) {
  return <div className="arrival">
    <StopPhoto placeId={stop.placeId} className="arrival-photo"/>
    <div className="arrival-body">
      <h2 id="walk-title">{stop.name}</h2>
      {total > 1 && <StopProgress here={here} total={total} skipped={skipped}/>}
      {(order || stop.note) && <p className="arrival-note">{order ? <>Order: <b>{order}</b></> : stop.note}</p>}
      {visited.length >= 2 && <div className="arrival-picks" role="group" aria-labelledby="arrival-picks-title">
        <h3 id="arrival-picks-title">Favorite so far?</h3>
        {visited.map(item => <button key={item.id ?? item.name} type="button" aria-pressed={pick === item.name}
          onClick={() => onPick(pick === item.name ? null : item.name)}>
          <span>{item.name}</span>{pick === item.name && <Icon name="check" size={16}/>}
        </button>)}
      </div>}
    </div>
  </div>;
}

// The end of a walk: first the walk you just did and what it added up to, then your favorite stop (its photo
// when you've picked one, or the stops to pick from), then finds and the route. Sharing and Done are in the bar.
// Time under 3 minutes means the walk was tapped through, so it's left out rather than shown as "1 min".
export function FinishCard({ walk, skipped = [], stats, took, pick, onPick, finds, found, actions, shots = [] }) {
  const favorite = walk.stops.find(stop => stop.name === pick) ?? null;
  const seen = walk.stops.filter((_, index) => !skipped.includes(index)); // a skipped stop can't be your favorite
  const foundShots = finds.filter(find => found[find.id]);
  return <section className="finish" aria-labelledby="walk-title">
    <div className="finish-head">
      <span className="finish-check" aria-hidden="true"><Icon name="check" size={20}/></span>
      <h2 id="walk-title" className={walk.title.length > 28 ? "is-long" : ""}>You did {walk.title}</h2>
      <dl className="finish-stats">
        <div><dt>{skipped.length ? "Stops visited" : "Stops"}</dt><dd>{skipped.length ? `${seen.length} of ${walk.stops.length}` : walk.stops.length}</dd></div>
        <div><dt>Distance</dt><dd>{Number(stats.miles) < 0.1 ? "under 0.1 mi" : `${stats.miles} mi`}</dd></div>
        {took >= 3 && <div><dt>Time</dt><dd>{minutesLabel(took)}</dd></div>}
        {finds.length > 0 && <div><dt>Finds</dt><dd>{foundShots.length}/{finds.length}</dd></div>}
      </dl>
    </div>
    {favorite
      ? <div className="finish-favorite">
          <StopPhoto key={favorite.name} placeId={favorite.placeId} className="finish-photo"/>
          <div className="finish-favorite-name">
            <p><span>Favorite stop</span><strong>{favorite.name}</strong></p>
            <button type="button" className="inline-link" onClick={() => onPick(null)}>Change</button>
          </div>
        </div>
      : <div className="finish-ask" role="group" aria-labelledby="finish-ask-title">
          <h3 id="finish-ask-title">Favorite stop?</h3>
          {walk.stops.map((stop, index) => !skipped.includes(index) && <button key={stop.id ?? stop.name} type="button" onClick={() => onPick(stop.name)}>
            <span className="finish-ask-number" aria-hidden="true">{index + 1}</span>
            <span><strong>{stop.name}</strong>{stop.note && <small>{stop.note}</small>}</span>
          </button>)}
        </div>}
    <div className="finish-facts">
      {shots.length > 0 && <section className="along-the-way" aria-labelledby="along-title">
        <h3 id="along-title">Along the way <span>{shots.length}</span></h3>
        <ul>{shots.map(shot => <li key={shot.at}>
          <img src={shot.photo} alt={shot.to ? `On the way to ${shot.to}` : "On the way"}/>
        </li>)}</ul>
      </section>}
      {foundShots.length > 0 && <ul className="finish-finds">{foundShots.map(find => <li key={find.id}>
        <img src={found[find.id].photo} alt={find.name}/>
      </li>)}</ul>}
      {walk.path?.length > 1 && <div className="finish-route"><RouteThumb path={walk.path}/></div>}
      {actions}
    </div>
  </section>;
}

// The next leg, above "Walk to …" on the arrival card's bar.
export function NextLeg({ stop, minutes }) {
  return <p className="arrival-next"><Icon name="walk" size={16}/><span>Next: <b>{stop.name}</b></span>
    {minutes != null && <em>{minutesLabel(minutes)}</em>}</p>;
}

// "Arrived at Mike's · Undo" for 5 seconds after tapping We're here, in case it was a slip; the same toast says
// "Walk ended at stop 2 of 4 · Resume". After 5 s it leaves (150 ms, quicker than its 200 ms entrance).
export function ArrivalToast({ text, action = "Undo", onAction, low = false }) {
  const [state, setState] = useState("shown"); // shown | leaving | gone
  useEffect(() => {
    if (state === "gone") return;
    const timer = setTimeout(() => setState(state === "shown" ? "leaving" : "gone"), state === "shown" ? 5000 : 150);
    return () => clearTimeout(timer);
  }, [state]);
  if (state === "gone") return null;
  return <div className={`arrival-toast ${low ? "is-low" : ""} ${state === "leaving" ? "is-leaving" : ""}`} role="status">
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
      <b>{count ? `${count} of ${finds.length} found` : finds.length}</b>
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
        ? "Your phone is out of room for Routable’s photos, so this one wasn’t kept."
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
