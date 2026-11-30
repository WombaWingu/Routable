"use client";

// The moments of doing a walk: arriving at a stop (the arrival card and its undo toast) and the finds
// on the stretch you're walking (hint cards you check in with a photo).

import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Camera01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "./icons";
import { fetchPlacePhoto } from "../lib/place-profile.mjs";
import { minutesLabel } from "../lib/directions.mjs";
import { FIND_RADIUS_M, checkFind, saveFound, shrinkPhoto } from "../lib/finds.mjs";

// Arrived at a stop: the place first (its photo and name), what to get there, then who's winning so far.
export function ArrivalCard({ stop, order, visited, pick, onPick }) {
  const [photo, setPhoto] = useState(undefined); // undefined: loading, null: none
  useEffect(() => {
    let active = true;
    setPhoto(undefined);
    if (!stop.placeId) { setPhoto(null); return; }
    fetchPlacePhoto(stop.placeId, 900).then(result => active && setPhoto(result)).catch(() => active && setPhoto(null));
    return () => { active = false; };
  }, [stop.placeId]);

  return <div className="arrival">
    {photo !== null && <figure className={`arrival-photo ${photo ? "is-ready" : ""}`}>
      {/* no referrerPolicy: Google checks the referrer against the key's website restrictions */}
      {photo && <img src={photo.src} alt=""/>}
      {photo?.author && <figcaption>{photo.author.uri
        ? <a href={photo.author.uri} target="_blank" rel="noreferrer">{photo.author.name}</a> : photo.author.name}</figcaption>}
    </figure>}
    <div className="arrival-body">
      <h2 id="walk-title">{stop.name}</h2>
      {(order || stop.note) && <p className="arrival-note">{order ? <>Order: <b>{order}</b></> : stop.note}</p>}
      {visited.length >= 2 && <div className="arrival-picks" role="group" aria-labelledby="arrival-picks-title">
        <h3 id="arrival-picks-title">Best so far?</h3>
        {visited.map(item => <button key={item.id ?? item.name} type="button" aria-pressed={pick === item.name}
          onClick={() => onPick(pick === item.name ? null : item.name)}>
          <span>{item.name}</span>{pick === item.name && <Icon name="check" size={16}/>}
        </button>)}
      </div>}
    </div>
  </div>;
}

// The next leg, above "Walk to …" on the arrival card's bar.
export function NextLeg({ stop, minutes }) {
  return <p className="arrival-next"><Icon name="walk" size={16}/><span>Next: <b>{stop.name}</b></span>
    {minutes != null && <em>{minutesLabel(minutes)}</em>}</p>;
}

// "Arrived at Mike's · Undo" for 5 seconds after tapping We're here, in case it was a slip.
export function ArrivalToast({ name, onUndo }) {
  const [shown, setShown] = useState(true);
  useEffect(() => { const timer = setTimeout(() => setShown(false), 5000); return () => clearTimeout(timer); }, []);
  if (!shown) return null;
  return <div className="arrival-toast" role="status">
    <span>Arrived at {name}</span>
    <button type="button" onClick={onUndo}>Undo</button>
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
