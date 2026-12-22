"use client";

// The full-screen things open on top of the page (a photo, a neighborhood, someone's profile, a settings page), in the
// order they opened. Each registers how to close itself, so Back always closes the top one and nothing under it
// (app/page.jsx counts them as history layers).

import { useEffect, useRef, useSyncExternalStore } from "react";

let stack = [];
const none = [];
const watchers = new Set();
const set = next => { stack = next; for (const watch of watchers) watch(); };
/** How many are open right now, which inside an effect may be more than the last render saw. */
export const openLayers = () => stack.length;
export const useLayers = () => useSyncExternalStore(watch => { watchers.add(watch); return () => watchers.delete(watch); }, () => stack, () => none);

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
