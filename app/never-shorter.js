"use client";

import { useLayoutEffect, useRef } from "react";

/** For a list you search in: while it's open it never gets shorter. At the end of a page a shorter one moves all you see. */
export function useNeverShorter() {
  const box = useRef(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (el) el.style.minHeight = `${Math.max(parseFloat(el.style.minHeight) || 0, el.offsetHeight)}px`;
  });
  return box;
}
