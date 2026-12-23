"use client";

import { useRef } from "react";
import { flushSync } from "react-dom";
import { keptLine } from "../lib/kept-photos.mjs";
import { Icon } from "./icons";
import { DUR, slide } from "./motion";

/**
 * On the finish card, under the photos just taken: asked once per account, then where they are (docs/architecture/photos.md).
 * keeping: saved.photos (lib/kept-photos.mjs). Nothing leaves this browser before "Keep them".
 */
export function KeepPhotos({ keeping, onKeep }) {
  const ask = useRef(null), line = useRef(null), answer = keeping.answer();
  function say(keep) {
    const below = [];
    for (let el = ask.current; el && !el.matches(".finish"); el = el.parentElement) for (let next = el; (next = next.nextElementSibling);) below.push(next);
    slide(below, () => flushSync(() => onKeep(keep)), { ms: DUR.exit }); // what's under the question closes up
    line.current?.focus({ preventScroll: true }); // the buttons are gone: their answer takes the focus
  }
  if (answer === null) return <div ref={ask} className="confirm-step is-calm keep-photos" role="group" aria-labelledby="keep-photos-title">
    <strong id="keep-photos-title">Keep your walk photos in your account?</strong>
    <p>These, and any from your earlier walks, are only in this browser. In your account they’re on every phone you sign in on, and only you can see them.
      Each keeps its time and the stops it was taken between, never the exact spot.</p>
    <div className="confirm-step-actions">
      <button type="button" className="is-go" onClick={() => say(true)}>Keep them</button>
      <button type="button" onClick={() => say(false)}>Not now</button>
    </div>
  </div>;
  const { text, done, again } = keptLine({ answer, ...keeping.state(), offline: globalThis.navigator?.onLine === false });
  return <p ref={line} tabIndex={-1} className="finish-saved keep-photos" role="status">
    {done && <Icon name="check" size={14}/>}<span>{text}</span>
    {again && <button type="button" className="inline-link" onClick={() => void keeping.run()}>Try again</button>}
  </p>;
}
