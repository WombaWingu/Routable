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
