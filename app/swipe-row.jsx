"use client";

// A list row you can swipe: left for one action (red), right for the other (green). It follows the finger 1:1, a quick
// flick is enough, a slow drag goes past 40% of the row, and a side with no action only gives a little. The row's own
// buttons stay, so keyboards and screen readers never need the gesture.

import { useRef, useState } from "react";
import { Icon } from "./icons";

const INTENT_PX = 10;   // movement before we decide between a swipe and a scroll
const FLICK = 0.5;      // px per ms: a flick commits whatever the distance (past 40 px)

export function SwipeRow({ left = null, right = null, children }) { // left/right: { label, icon, onSwipe } or null
  const box = useRef(null);
  const drag = useRef(null);
  const [x, setX] = useState(0);
  const [moving, setMoving] = useState(false);
  const shape = dx => (dx < 0 ? left : right) ? dx : dx * 0.15; // no action that way: friction instead of a wall

  function reset() { drag.current = null; setMoving(false); setX(0); }
  function down(event) {
    if (event.button > 0 || (!left && !right)) return;
    drag.current = { id: event.pointerId, x0: event.clientX, y0: event.clientY, live: false };
  }
  function move(event) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId || state.done) return;
    const dx = event.clientX - state.x0, dy = event.clientY - state.y0;
    if (!state.live) {
      if (Math.abs(dy) > INTENT_PX && Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; } // a scroll: let it be
      if (Math.abs(dx) < INTENT_PX) return;
      Object.assign(state, { live: true, x0: event.clientX, t0: event.timeStamp }); // start from here, so it doesn't jump
      box.current.setPointerCapture(event.pointerId);
      setMoving(true);
      return;
    }
    setX(shape(dx));
  }
  function up(event) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId || state.done) return;
    if (!state.live) { drag.current = null; return; } // a tap: the button under the finger gets its click
    state.done = true; // swallow the click that follows the drag
    setMoving(false);
    const dx = event.clientX - state.x0;
    const action = dx < 0 ? left : right;
    const fast = Math.abs(dx) / Math.max(1, event.timeStamp - state.t0) > FLICK && Math.abs(dx) > 40;
    if (!action || !(fast || Math.abs(dx) > box.current.offsetWidth * 0.4)) { setX(0); return; }
    setX(Math.sign(dx) * box.current.offsetWidth); // off it goes, then the action (the row may leave the list)
    setTimeout(() => { action.onSwipe(); setX(0); }, 200);
  }

  const reveal = side => Math.min(1, Math.abs(x) / 72) * (side === "right" ? x > 0 : x < 0);
  return <div ref={box} className="swipe-row" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={reset}
    // no buttons for these, so the keyboard gets them too: Delete or Backspace for the left action
    onKeyDown={event => { if (left && (event.key === "Delete" || event.key === "Backspace")) { event.preventDefault(); left.onSwipe(); } }}
    onClickCapture={event => { if (drag.current?.done) { event.preventDefault(); event.stopPropagation(); drag.current = null; } }}>
    {right && <div className="swipe-under is-right" style={{ opacity: reveal("right") }} aria-hidden="true">
      <Icon name={right.icon} size={18}/>{right.label}</div>}
    {left && <div className="swipe-under is-left" style={{ opacity: reveal("left") }} aria-hidden="true">
      {left.label}<Icon name={left.icon} size={18}/></div>}
    <div className={`swipe-top${moving ? " is-moving" : ""}`} style={{ transform: x ? `translateX(${x}px)` : undefined }}>{children}</div>
  </div>;
}
