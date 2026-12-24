"use client";

// Every bottom sheet (Share, Add to a list, a day, an event, Invite, Join): how it comes up and goes back down, and its
// top, with its title and a visible Close. Escape, the dimmed page and Back close it too, but a button is what a
// first-timer and a screen reader look for. While it's open the page behind it can't scroll.

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";
import { byFinger, pressed, useLayer } from "./layers";
import { leave } from "./motion";

/** `close` is for every way out, a button inside it included: the sheet goes down, then `onClose` takes it away. The focus
 *  goes back to what opened it as it sets off, and the page takes the next tap. `first`: what has the focus meanwhile. If it's
 *  a field and a finger opened the sheet, its title has it: a phone's keyboard would cover the sheet before it's up. */
export function useSheet(onClose, first = "h2") {
  const box = useRef(null), opener = useRef(null), [leaving, setLeaving] = useState(false);
  const handBack = () => { opener.current?.focus?.({ preventScroll: true }); opener.current = null; };
  const close = () => { if (leave(box.current, onClose)) { setLeaving(true); handBack(); } };
  const latest = useRef(close);
  latest.current = close;
  useLayer(close, !leaving);
  useEffect(() => {
    opener.current = pressed();
    const own = box.current.querySelector(first);
    (byFinger() && own?.matches("input") ? box.current.querySelector("h2") : own)?.focus({ preventScroll: true });
    const onKey = event => { if (event.key === "Escape") latest.current(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); handBack(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, as it opens
  useEffect(() => {
    if (leaving) return;
    const root = document.documentElement, before = root.style.overflow;
    root.style.overflow = "hidden"; // keeps scrollY, so the map sheet stays where it was
    return () => { root.style.overflow = before; };
  }, [leaving]);
  return { box, close };
}

/** `sheet`: what useSheet gave. With `onSubmit` it's a form. It stands at the end of the page: inside the list, where Add your
 *  event is, the tabs would lie over its buttons. */
export function Sheet({ sheet: { box, close }, title, className = "", onSubmit, children }) {
  const id = useId(), Box = onSubmit ? "form" : "div";
  return createPortal(<div className="share-sheet-backdrop" onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <Box ref={box} className={`share-sheet ${className}`} role="dialog" aria-modal="true" aria-labelledby={id} onSubmit={onSubmit}>
      <div className="sheet-head">
        <h2 id={id} tabIndex={-1}>{title}</h2>
        <button type="button" className="sheet-close" aria-label="Close" onClick={close}><Icon name="close" size={18}/></button>
      </div>
      {children}
    </Box>
  </div>, document.body);
}
