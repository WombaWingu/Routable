"use client";

// "Replay the walk": the way into Journey Replay from the finish card, a past walk and Profile. Its little route
// drawing is the replay's first frame in miniature: where the browser has view transitions, it grows into the replay.
// Mounting it fetches the replay's code, so the tap never waits for it.

import { Component, useEffect, useId, useRef } from "react";
import { flushSync } from "react-dom";
import { Icon } from "./icons";
import { RouteSketch } from "./route-list";
import { sketchRoute, touches } from "../lib/route-sketch.mjs";
import { reaches, viewTransition } from "./motion";

// The replay's code, fetched once. Once it's here the page renders the replay straight away (no Suspense round), so the
// view transition sees the replay in its first frame; a failed fetch is forgotten, so the next tap tries again.
let replay = null, loading = null;
export const loadReplay = () => loading ??= import("./journey-replay")
  .then(module => (replay = module.default))
  .catch(error => { loading = null; throw error; });
export const loadedReplay = () => replay;

/** A finished walk's line, drawn once from its first stop to its last (CSS; still under reduced motion). Each stop lights as the line
 *  touches its circle: `--at` is when, in shares of the line's run. `still`: it has been drawn before, so it's simply there. */
export function WalkDrawing({ walk, still = false }) {
  const sketch = sketchRoute(walk.path, walk.stops ?? [], 200, 22);
  if (!sketch) return null;
  const touched = touches(sketch, 5.5 + 1.25); // the circle and half its stroke
  return <svg className="walk-drawing" data-draws={still ? undefined : ""} viewBox="0 0 200 200" preserveAspectRatio="xMaxYMid meet">
    <path d={sketch.d} pathLength="1"/>
    {sketch.stops.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5.5" style={{ "--at": reaches(touched[i]) }}/>)}
  </svg>;
}

/** Around the replay: if its code can't load (offline, or a tab older than the last deploy), say so and close it. */
export class ReplayBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.timer = setTimeout(this.props.onFail, 4000); }
  componentWillUnmount() { clearTimeout(this.timer); }
  render() {
    return this.state.failed
      ? <p className="replay-failed" role="alert">The replay didn’t load. Check your connection and try again.</p>
      : this.props.children;
  }
}

// `hero`: the finish card's way in. The walk draws itself once across the dark harbor, its stops lighting as the line
// reaches them, and the whole picture opens the replay.
export function ReplayButton({ walk, onReplay, label = "Replay your journey", name = null, hero = false, still = false }) {
  const art = useRef(null), described = useId();
  useEffect(() => { loadReplay().catch(() => {}); }, []);
  function open() {
    if (art.current) art.current.style.viewTransitionName = "replay-art"; // the old picture: this drawing
    const done = viewTransition(() => {
      if (art.current) art.current.style.viewTransitionName = ""; // the new one: the replay's stage
      flushSync(onReplay);
    });
    if (!done && art.current) art.current.style.viewTransitionName = "";
  }
  // name: which walk, where several buttons share a screen (Profile), as the button's description: in its name it would
  // make the walk's own title link ambiguous to voice control and to anything that finds a button by its words
  if (hero) return <button type="button" className="replay-hero" onClick={open}>
    <span ref={art} className="replay-hero-art" aria-hidden="true"><WalkDrawing walk={walk} still={still}/></span>
    <span className="replay-hero-label"><Icon name="play" size={18}/>{label}</span>
  </button>;
  return <button type="button" className="replay-open" onClick={open} aria-describedby={name ? described : undefined}>
    {name && <span id={described} hidden>{name}</span>}
    <span ref={art} className="replay-open-art" aria-hidden="true"><RouteSketch walk={walk}/></span>
    {label}
  </button>;
}
