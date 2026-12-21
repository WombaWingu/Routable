"use client";

// The logo on screen, and the opening: the line draws itself, "ow" in one stroke, and the name comes up under it. It's all
// in the page's first HTML and CSS, so it starts with the first paint, while the app is still loading. It never holds the
// app back: the moment there's something to show, it fades off it, wherever the line had got to.

import { useState } from "react";
import { LOCKUP, LOCKUP_WIDE, MARK, MARK_BOX, WORD } from "../lib/brand.mjs";

/**
 * kind: "logo" (name under the line), "wide" (beside it) or "mark" (the line alone).
 * draw: null for the finished logo, or how many ms of the drawing have already been seen (0 draws all of it).
 */
export function Logo({ kind = "logo", draw = null, className = "", ...rest }) {
  const lockup = kind === "wide" ? LOCKUP_WIDE : LOCKUP;
  return <svg className={`logo ${className}`} viewBox={kind === "mark" ? MARK_BOX : lockup.box} role="img" aria-label="ontheway"
    data-draw={draw == null ? undefined : ""} style={draw ? { "--drawn": `${-Math.round(draw)}ms` } : undefined} {...rest}>
    <path className="logo-line" d={MARK} pathLength="1"/>
    {kind !== "mark" && <g className="logo-word"><path d={WORD} transform={lockup.word}/></g>}
  </svg>;
}

/** How far the opening's line has got, so the next screen's logo carries on from there. Null once it's done, or was still. */
export const openingDrawn = () => {
  const line = globalThis.document?.querySelector(".opening .logo-line")?.getAnimations?.()[0];
  return line?.playState === "running" ? Number(line.currentTime) || 0 : null;
};

export function Opening({ done }) {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return <div className="opening" data-done={done || undefined} aria-hidden={done || undefined} onTransitionEnd={() => { if (done) setGone(true); }}>
    <Logo draw={0}/>
    {!done && <p className="opening-wait" role="status">Checking your session…</p>}
  </div>;
}
