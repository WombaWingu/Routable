"use client";

// Prototype only: the pieces every arrival-card variant shares (photo loading, the undo toast, the walking strip).
import { useEffect, useState } from "react";
import { fetchPlacePhoto } from "../../../lib/place-profile.mjs";
import { Icon } from "../../icons";
import { here } from "./data";

export function usePhoto(placeId, size = 800) {
  const [photo, setPhoto] = useState(undefined); // undefined: loading, null: none
  useEffect(() => {
    let active = true;
    fetchPlacePhoto(placeId, size).then(result => active && setPhoto(result)).catch(() => active && setPhoto(null));
    return () => { active = false; };
  }, [placeId, size]);
  return photo;
}

export function Photo({ placeId, size, className }) {
  const photo = usePhoto(placeId, size);
  if (photo === null) return null;
  return <div className={`proto-photo ${className ?? ""} ${photo ? "is-ready" : ""}`}>
    {/* no referrerPolicy: Google checks the referrer against the key's website restrictions */}
    {photo && <img src={photo.src} alt=""/>}
  </div>;
}

export function UndoToast({ onUndo }) {
  const [shown, setShown] = useState(true);
  useEffect(() => { const timer = setTimeout(() => setShown(false), 5000); return () => clearTimeout(timer); }, []);
  if (!shown) return null;
  return <div className="proto-toast" role="status">
    <span>Arrived at {here.name}</span>
    <button type="button" onClick={onUndo}>Undo</button>
  </div>;
}

// What the screen looks like before the card: walking the leg, with "We're here".
export function WalkingStrip({ onArrive, to = here }) {
  return <div className="proto-strip">
    <p><Icon name="walk" size={16}/>Walking to <b>{to.name}</b></p>
    <button type="button" className="plan-primary" onClick={onArrive}>We’re here</button>
  </div>;
}
