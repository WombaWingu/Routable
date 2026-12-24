"use client";

// The full-screen things open on top of the page (a photo, a neighborhood, someone's profile, a settings page), in the
// order they opened. Each registers how to close itself, so Back always closes the top one and nothing under it
// (app/page.jsx counts them as history layers).

import { useEffect, useRef, useSyncExternalStore } from "react";
import { reducedMotion } from "./motion";

let stack = [];
const none = [];
const watchers = new Set();
const set = next => { stack = next; for (const watch of watchers) watch(); };
/** How many are open right now, which inside an effect may be more than the last render saw. */
export const openLayers = () => stack.length;
export const useLayers = () => useSyncExternalStore(watch => { watchers.add(watch); return () => watchers.delete(watch); }, () => stack, () => none);

// What someone last touched, and whether with a finger. Safari gives a tapped button no focus (iOS 27.3): the first thing
// around it that can have the focus gets it, or nothing does. And around what we then focus it draws the keyboard's ring;
// app/styles.css leaves that out while the page is worked by hand (data-tapped).
let touched = null;
if (typeof document !== "undefined") {
  document.addEventListener("click", event => { touched = event.target.closest?.("button, a, summary"); }, true);
  document.addEventListener("pointerdown", ({ pointerType }) => { document.documentElement.dataset.tapped = pointerType; }, true);
  document.addEventListener("keydown", () => { delete document.documentElement.dataset.tapped; }, true);
}
/** What a thing that opens gives the focus back to: the button just pressed, or else whatever has the focus. */
export const pressed = () => document.activeElement?.contains(touched) ? touched : document.activeElement;
/** Whether a finger is what works the page: a field that gets the focus then brings up the keyboard. */
export const byFinger = () => document.documentElement.dataset.tapped === "touch";
/** An iPhone's or iPad's browser, whichever it is: with its keyboard it brings what you type in into sight by itself. */
export const lifts = () => CSS.supports("-webkit-touch-callout", "none");

// An iPhone's keyboard, as seen in iOS 27.3. Safari puts the middle of what you type in, measured as you tap it, in the middle
// of what the keys leave of the screen, and scrolls the document along, under the page or sheet that covers it: what covers it
// drops before it rises, the walks show under its edge, and as the keys go it jumps to its place, with the walks behind it
// somewhere else. So from the moment a finger is on a field there, the document ends at the foot of the screen, on bare ground,
// and has nowhere to go. And a field too low for its middle to get there, or higher than that already, is measured where it
// needn't go further, for this once: then the page rises as far as the keys take it, and goes down with them.
let held = null; // where the document was scrolled to, and what is cut short of it
const left = {}; // how much the keys leave of the screen, by the screen's width: known once they've been up
const typed = el => el?.matches?.(":read-write") && el.closest("dialog, [role=dialog]");
const high = () => document.documentElement.clientHeight; // as high as a page is over the keys, also if Safari's bar was folded
const keyboard = () => high() - visualViewport.height * visualViewport.scale > 100;
export const letGo = () => { if (held?.app) Object.assign(held.app.style, { height: "", marginBottom: "", overflow: "" }); held = null; };
if (typeof visualViewport !== "undefined" && visualViewport) {
  /** With the finger, not with the focus: if the document gets shorter while Safari lifts the page, Safari takes that back. */
  const hold = over => {
    const app = document.querySelector(".app"), at = window.scrollY, known = left[window.innerWidth];
    if (held?.app || !app) return;
    held = { app, at };
    // Safari rests between two pixels and names the nearest: one to spare, or the document has to put its own place right, and
    // that takes the lift back too. And room for keys up to 80 px lower than reckoned with, if they're the first, or nobody sees
    // the walks behind move by it. At its very end the document stays as long as it is.
    const foot = Math.max(at - 1, 0) + high(), spare = known && over.getBoundingClientRect().top > 0 ? 1 : known || high() > 500 ? 41 : Infinity;
    const ends = Math.min(app.getBoundingClientRect().height, at + window.innerHeight + spare);
    Object.assign(app.style, { height: `${foot}px`, marginBottom: `${ends - foot}px`, overflow: "clip" });
  };
  const done = () => { if (!held || typed(document.activeElement) || keyboard()) return; const { at } = held; letGo(); window.scrollTo(0, at); };
  const soon = () => { if (held) setTimeout(done, 400); }; // Safari says the keys have gone as they set off
  document.addEventListener("pointerdown", ({ target, pointerType }) => {
    clearTimeout(due);
    done(); // a finger doesn't wait; and a field that's taken away says nothing
    const over = pointerType === "touch" && !keyboard() && typed(target.closest("label")?.control ?? target);
    if (over) hold(over);
  }, true);
  for (const type of ["pointerup", "pointercancel", "focusout"]) document.addEventListener(type, soon);
  const measured = ({ target }) => {
    if (!lifts() || target !== document.activeElement || !typed(target) || keyboard()) return;
    held ??= { at: window.scrollY }; // the app gave it the focus: too late to cut anything short, but it can be put back
    const { top, bottom } = target.getBoundingClientRect(), rest = left[window.innerWidth] ?? high() - 330; // on nearly every iPhone
    const lift = (top + bottom - rest) / 2, most = high() - rest, off = lift - Math.min(Math.max(lift, 0), most);
    if (Math.abs(off) < 1) return;
    target.style.transform = `translateY(${-off}px)`;
    requestAnimationFrame(() => { target.style.transform = ""; }); // before anyone sees it
  };
  document.addEventListener("focusin", measured);
  document.addEventListener("click", measured); // one that had the focus before: the keys wait for a finger
  // If the page's first frame after the tap comes late, on a busy phone, Safari takes its lift back 50 ms on, and until a letter is
  // typed the box is under the keys. Once they've come to rest it's brought up by hand: before that, the two movements would add up.
  const bring = () => {
    const field = document.activeElement, { height } = visualViewport, { top, bottom } = field.getBoundingClientRect(); // from the top of what the keys leave
    if (!lifts() || !field.matches(":read-write") || (top >= 0 && bottom <= height)) return;
    window.scrollBy({ top: (top + bottom - height) / 2, behavior: reducedMotion() ? "instant" : "smooth" });
  };
  let up = false, due;
  visualViewport.addEventListener("resize", () => {
    if (keyboard() && !up) {
      left[window.innerWidth] = visualViewport.height; // later on it may say less
      due = setTimeout(bring, 450);
    }
    up = keyboard();
    document.documentElement.toggleAttribute("data-keys", up); // the tabs make way (styles.css): lifted, they'd lie across its edge
    soon();
  });
}

/** Escape and the phone's own Back, for a <dialog> that is a layer. Android sends its Back to an open dialog ("cancel"), not
 *  to the page: the first one closes it, and one that comes while it's still leaving is for what's under it. */
export const closers = (close, leaving) => ({
  onKeyDown: event => { event.stopPropagation(); if (event.key === "Escape") { event.preventDefault(); close(); } }, // prevented, it's no "cancel" any more
  onCancel: event => { if (event.target !== event.currentTarget) return; event.preventDefault(); if (leaving) window.history.back(); else close(); },
});

/** This component is a layer while it's mounted, and `open`: one that's on its way out isn't any more. `close` is what Back does to it. */
export function useLayer(close, open = true) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    const layer = { close: () => latest.current() };
    set([...stack, layer]);
    return () => set(stack.filter(item => item !== layer));
  }, [open]);
}
