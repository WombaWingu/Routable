"use client";

// The card you walk with, on a phone. On the way to a stop it's folded to a slim strip, so the map leads; at a stop it's up.
// The strip is the same card, only further down: `y` says how many px below its place it stands (0: all of it shows, `far`: only
// its strip). A finger, a tap and the walk going on all move that one number, each from where it is at that moment, and all that
// goes with the card is worked out from it: its buttons stay under your thumb, a stop's photo sinks behind its name, and what
// stands along the map's foot rides on its edge. While it moves, nothing is measured or drawn again: only transforms change.

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { GOOGLE_CREDITS } from "./google-boston-map";
import { cardBeside, clamp, WALK_CARD, walkCard } from "./map-math";
import { DUR, drawer, reducedMotion, release, restsAt, shifted } from "./motion";

const phone = () => window.matchMedia("(max-width: 899px)");
const watch = then => { const width = phone(); width.addEventListener("change", then); return () => width.removeEventListener("change", then); };
const px = down => Math.abs(down) < .01 ? "none" : `translateY(${down}px)`;
const tell = detail => window.dispatchEvent(new CustomEvent(WALK_CARD, { detail }));

/** What stands along the map's foot: its buttons, Google's credits and, off the list, a message. `up`: how far they ride up when what
 *  covers the map has its edge `edge` px down the screen. `aside`: what has no room left under the turns steps aside (never Google's
 *  credits), and a message does as soon as the walking card is above its strip. */
export function mapFoot(panel) {
  const { bottom } = panel.getBoundingClientRect(), tuck = parseFloat(getComputedStyle(panel).getPropertyValue("--sheet-tuck")) || 0;
  const all = selector => [...panel.querySelectorAll(selector)], turns = panel.querySelector(".nav-banner");
  const roof = turns ? turns.offsetTop + turns.offsetHeight + 8 : 66, message = document.querySelector(".route-list") ? [] : all(".map-notice"); // on the list it stands at the map's top
  const groups = [all(".transit-toggle"), all(".nav-camera"), message].map(group => [group, Math.min(...group.map(el => el.offsetTop))]);
  const up = edge => Math.max(0, bottom - edge - tuck);
  return { things: [...groups.flatMap(([group]) => group), ...all(GOOGLE_CREDITS)], up, aside(edge) {
    const far = up(edge);
    for (const [group, top] of groups) for (const el of group)
      el.toggleAttribute("data-aside", far > 0 && (top - far < roof || group === message && edge < walkCard.low - 1));
  } };
}

/** `before`: where the sheet's edge was on the screen as the walk went on (page.jsx › markSheet); `lift` puts the map's foot right at rest. */
export function useWalkSheet({ sheet, before, phase, step, lift }) {
  const onPhone = useSyncExternalStore(watch, () => phone().matches, () => false);
  const stage = `${phase}:${step}`, [foldedFor, setFoldedFor] = useState(null), [folded, setFolded] = useState(false);
  if (foldedFor !== stage) { setFoldedFor(stage); setFolded(phase === "walking"); } // on the way the map leads, at a stop the card
  // The card at this stage: what measure() found; y, where it rests or is going; ways, the animations taking it there; hand, the finger that has it.
  const card = useRef(null);
  const seen = () => shifted(sheet.current) - card.current.pad;
  /** What its buttons and its name are behind by at this moment. */
  const behind = () => {
    const c = card.current, left = c.ways.length ? 1 - c.curve(c.ways[0].effect.getComputedTiming().progress ?? 1) : 1;
    return { lag: c.lag * left, late: c.late * left };
  };
  /** How a part stands with the card at `y`, while `left` (1 to 0) of what's behind is still to come. */
  const stand = (shift, y, left) => px(shift(y, card.current, left));
  const draw = (y, left = 1) => { for (const [el, shift] of card.current.parts) el.style.transform = stand(shift, y, left); };
  const stop = () => { for (const way of card.current?.ways ?? []) way.cancel(); if (card.current) card.current.ways = []; };

  /** The card as it's laid out, whatever moves it at this moment. */
  function measure() {
    const el = sheet.current, bar = el.querySelector(".plan-bar"), body = el.querySelector(".arrival-body");
    const asks = bar.querySelector(".confirm-step:not([inert])"); // End's question, on top of the buttons
    el.style.minHeight = "";
    const last = el.querySelector(".walk-strip > .walk-skip-note") ?? el.querySelector(".walk-strip-head, .arrival h2"); // the strip shows it down to here, and its buttons
    const box = el.getBoundingClientRect(), topOf = part => part.getBoundingClientRect().top - box.top + el.scrollTop;
    const above = body ? topOf(body) - shifted(body) : 0;
    const strip = last ? last.getBoundingClientRect().height + topOf(last) - (body ? topOf(body) : 0) + 8 + bar.offsetHeight : box.height; // a finished walk has none
    const far = Math.max(0, Math.round(box.height - strip)), sinks = Math.max(0, far - above);
    const sunk = y => above * clamp((y - sinks) / (far - sinks || 1), 0, 1); // a stop's photo sinks behind its name, on the last stretch down
    return { height: box.height, top: Math.round(box.top - shifted(el)), over: el.scrollHeight - el.clientHeight, bar: bar.offsetHeight, asks, far, photo: y => above - sunk(y), own: [
      [el, (y, c) => y + c.pad],
      // When the bar has grown, its line and the question rise with the name; the buttons stand still, on a ground of their own, and the question passes behind it.
      [bar, (y, c, left) => c.lag * left - Math.max(-c.pad, y) - Math.min(c.pad, c.over)],
      ...[...bar.children].filter(part => part !== asks && !part.inert).map(part => [part, (y, c, left) => -c.lag * left]),
      ...(body ? [[body, (y, c, left) => c.late * left - sunk(y)]] : []),
    ] };
  }
  /** What's along the map's foot, and how far a place's card covers it. Asked for each journey: buttons and messages come and go. */
  function look(c) {
    const covers = restsAt(cardBeside()) ?? Infinity;
    c.foot = mapFoot(document.querySelector(".map-panel"));
    c.parts = [...c.own, ...c.foot.things.map(el => [el, y => -c.foot.up(Math.min(c.top + y, covers))])];
  }
  /** Sends the card to `to` from `from`. All that goes with it shares one clock: 33 samples of one curve.
   *  asked: by a tap or a finger, so the map may follow. lag: its bar has just grown by so much, and rises with it. late: what's under the photo stood so much lower.
   *  pad: it starts above its place, so on the way it's that much taller below, or its own foot would cut its buttons off. */
  function go(to, { from, ms = to > from ? DUR.base : DUR.large, curve = drawer, asked = false, lag = 0, late = 0, pad = Math.max(0, -from) }) {
    const c = card.current, el = sheet.current, less = reducedMotion(), moves = Math.abs(from - to) >= 1, there = less || !moves && !lag && !late;
    look(c); // read first, then write
    stop();
    Object.assign(c, { y: to, asked, curve }, there ? { lag: 0, late: 0, pad: 0 } : { lag, late, pad });
    Object.assign(walkCard, { low: c.top + c.far, edge: c.top + to });
    el.style.minHeight = c.pad ? `${c.height + c.pad}px` : "";
    if (to < from) c.foot.aside(walkCard.edge); // on the way up what will have no room leaves at once; on the way down it comes back at the end
    draw(to, 0);
    if (asked) tell("goes");
    if (less && moves) el.animate({ opacity: [.6, 1] }, { duration: DUR.quick, easing: "ease" });
    if (there) return land();
    delete el.parentElement.dataset.sheet;
    const way = Array.from({ length: 33 }, (_, i) => i < 32 ? curve(i / 32) : 1);
    const ways = c.ways = c.parts.map(([part, shift]) => part.animate(way.map(at => ({ transform: stand(shift, from + (to - from) * at, 1 - at) })), ms));
    ways[0].finished.then(() => { if (c.ways === ways) land(); }, () => {});
  }
  function land() {
    const c = card.current, el = sheet.current, app = el.parentElement;
    c.gone?.remove();
    Object.assign(c, { ways: [], lag: 0, late: 0, gone: null });
    if (c.pad) { c.pad = 0; el.style.minHeight = ""; draw(c.y); }
    if (c.y) app.dataset.sheet = "peek"; else delete app.dataset.sheet; // folded, all but its strip is hidden
    app.style.setProperty("--sheet-h", `${Math.round(c.height - c.y)}px`);
    lift();
    if (c.asked) tell("rests");
  }
  /** The handle, by a tap or the keyboard. On its way the card turns round where it is. */
  function toggle() {
    const c = card.current;
    if (!c) return;
    const up = c.y > 0;
    setFolded(!up);
    if (!up) sheet.current.scrollTop = 0;
    go(up ? 0 : c.far, { from: seen(), asked: true, ...behind() });
  }
  /** The handle, a stop's photo or its name under a finger: it stops where it is, follows 1:1, and let go it's at the nearer end, or where a flick points. */
  function grab(event) {
    const c = card.current, el = sheet.current;
    if (!c?.far || c.hand || !event.isPrimary || event.button > 0 || !event.target.closest("[data-sheet-drag]") || event.target.closest("button:not(.sheet-handle), a, input, label")) return;
    const y = seen(), on = c.ways.length > 0, trail = [];
    const track = e => { while (trail.length > 1 && trail[0][0] < e.timeStamp - 80) trail.shift(); trail.push([e.timeStamp, e.clientY]); }; // its last 80 ms, by its own clock: a busy page hears of it late
    // Past either end it gives a fifth, upwards never more than 24 px. A card you've scrolled first comes back to its top.
    const place = raw => raw > c.far ? c.far + (raw - c.far) * .2 : c.pad ? Math.max(-c.pad, raw) : raw < -c.over ? Math.max(-24, (raw + c.over) * .2) : Math.max(0, raw);
    let moved = false;
    track(event);
    look(c);
    Object.assign(c, behind()); // held as it is, until the finger lifts
    stop();
    c.hand = { y, start: y > c.far ? c.far + (y - c.far) * 5 : y < 0 && !c.pad ? y * 5 - c.over : y - el.scrollTop };
    walkCard.held = true;
    if (on) draw(y);
    const move = e => {
      if (e.pointerId !== event.pointerId) return;
      track(e);
      if (card.current !== c || !moved && Math.abs(e.clientY - event.clientY) < 6) return;
      if (!moved) { moved = true; delete el.parentElement.dataset.sheet; } // from here on all of it can show
      const raw = c.hand.start + e.clientY - event.clientY;
      if (c.over && !c.pad) el.scrollTop = -raw; // the browser keeps it to what there is
      draw(c.hand.y = place(raw));
      c.foot.aside(c.top + c.hand.y);
    };
    const end = e => {
      if (e.pointerId !== event.pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (card.current !== c) return; // the walk has gone on under the finger
      const { y } = c.hand;
      c.hand = null;
      walkCard.held = false;
      const { lag, late } = c;
      if (!moved) { if (on) go(c.y, { from: y, asked: c.asked, lag, late }); return; } // only touched: it goes on, and the handle's own click turns it round
      const [then, there] = trail[0], [last, here] = trail.at(-1);
      const speed = e.type === "pointercancel" || e.timeStamp - last > 40 ? 0 : (here - there) / Math.max(1, last - then); // px per ms, down positive. A finger that has stopped isn't a flick, nor is a touch the phone took away
      const { to, ms, at } = el.scrollTop > 0 ? { to: 0 } : release(y, speed, 0, c.far);
      setFolded(to > 0);
      go(to, { from: y, ms, curve: at, asked: true, lag, late, pad: c.pad });
      // swallow the click that follows a drag (if one comes), so the handle doesn't toggle back
      const swallow = click => click.stopPropagation();
      el.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => el.removeEventListener("click", swallow, { capture: true }), 300);
    };
    // on the window: a fast drag leaves the sheet before the first move arrives
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  // The walk starts, a stop is reached or left, the walk is over: from the edge you could see to where the card rests now.
  useLayoutEffect(() => {
    const el = sheet.current, app = el.parentElement;
    if (!phase || !onPhone) {
      for (const [part] of card.current?.parts ?? []) part.style.transform = "";
      el.style.minHeight = "";
      app.style.removeProperty("--sheet-h");
      delete app.dataset.sheet;
      card.current = null;
      lift();
      return;
    }
    window.scrollTo(0, 0); // what's pinned doesn't scroll the page
    el.scrollTop = 0;
    for (const run of el.getAnimations()) run.cancel(); // a walk's page that was still opening: its edge is in `before`
    const was = before.current, c = card.current = { ...measure(), ways: [], pad: 0, lag: 0, late: 0 }, rest = phase === "walking" ? c.far : 0;
    before.current = null;
    go(rest, { from: was == null ? rest : Math.max(0, was) - c.top });
    // What's on it has changed, or the window has: its edge goes on from where it stands.
    const again = resized => {
      const y = c.hand?.y ?? seen(), on = c.ways.length > 0, old = { ...c, ...behind() };
      old.gone?.remove();
      Object.assign(c, measure(), { gone: null });
      const more = c.height - old.height, lag = c.bar - old.bar + old.lag, late = old.photo(y) + old.late - c.photo(y + more);
      if (old.asks && !c.asks) { // answered. React has taken it away at once, but it goes back the way it came
        c.gone = old.asks;
        c.gone.inert = true;
        c.gone.setAttribute("aria-hidden", "true");
        el.querySelector(".plan-bar").prepend(c.gone);
      }
      if (c.hand) { Object.assign(c, { lag, late }); c.hand.start += more; look(c); draw(c.hand.y += more); return; }
      if (c.pad) el.style.minHeight = `${c.height + c.pad}px`;
      if (!more && !lag && c.far === old.far && (on || !resized)) return;
      go(old.y ? c.far : 0, { from: y + more, lag, late, asked: on && c.asked });
    };
    const content = new ResizeObserver(() => again()), resize = () => again(true);
    content.observe(el.querySelector(".plan-detail")); // not the sheet: that changes its own height on the way
    window.addEventListener("resize", resize);
    return () => {
      stop();
      c.gone?.remove();
      content.disconnect();
      window.removeEventListener("resize", resize);
      Object.assign(walkCard, { low: null, edge: null, held: false });
    };
  }, [stage, onPhone]); // eslint-disable-line react-hooks/exhaustive-deps -- a new stage is a new card; the rest is asked as it's needed

  return { folded, grab, toggle };
}
