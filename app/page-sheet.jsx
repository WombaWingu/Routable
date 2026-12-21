"use client";

// A page over the page: a neighborhood, someone's profile, one part of Settings. Full height on a phone, a tall panel in
// the middle of a larger screen. Escape, Back and its close button step out of it alone, and focus returns to what
// opened it. With `from` (the thumbnail that was pressed), its hero picture grows out of that thumbnail.

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";
import { useLayer } from "./layers";
import { DUR, EASE, reducedMotion } from "./motion";
import { towards } from "./photo-viewer";

// `heroLive`: the hero can be pressed. `action` sits opposite the close button, `lead` above the title, and `foot` stays at the bottom.
export function PageSheet({ title, hero = null, heroLive = false, lead = null, action = null, foot = null, from = null, onClose, className = "", children }) {
  const titleId = useId(); // pages open over pages: each names itself
  const dialog = useRef(null), closing = useRef(false);

  useEffect(() => {
    const opener = document.activeElement, box = dialog.current;
    box.showModal();
    box.querySelector("[data-close]").focus({ preventScroll: true });
    const thumb = from?.getBoundingClientRect?.(), art = box.querySelector(".page-sheet-hero");
    if (reducedMotion()) box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base });
    else if (thumb?.width && art) {
      art.animate([{ ...towards(thumb, art.getBoundingClientRect()), zIndex: 1 }, { transform: "none", clipPath: "inset(0px 0px round 0px)", zIndex: 1 }], { duration: DUR.large, easing: EASE.drawer });
      box.animate([{ backgroundColor: "transparent" }, {}], { duration: DUR.base, easing: "linear" });
      box.querySelector(".page-sheet-body").animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: DUR.moderate, delay: 90, easing: EASE.out, fill: "backwards" });
    } else box.animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: DUR.moderate, easing: EASE.drawer });
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function close() {
    if (closing.current) return;
    closing.current = true;
    dialog.current.animate(reducedMotion() ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(16px)" }], { duration: DUR.exit, easing: EASE.out, fill: "forwards" })
      .finished.catch(() => {}).then(() => { dialog.current?.close(); onClose(); });
  }
  useLayer(close);

  return createPortal(<dialog ref={dialog} className={`page-sheet ${hero ? "has-hero" : ""} ${className}`} aria-labelledby={titleId}
    onCancel={event => { if (event.target !== dialog.current) return; event.preventDefault(); close(); }}
    onKeyDown={event => { event.stopPropagation(); }} // the page underneath listens for Escape too
    onClick={event => { event.stopPropagation(); if (event.target === dialog.current) close(); }}>
    <div className="page-sheet-scroll">
      <button type="button" className="page-sheet-close" data-close="" aria-label={`Close ${title}`} onClick={close}><Icon name="arrowLeft" size={20}/></button>
      {action && <div className="page-sheet-action">{action}</div>}
      {hero && <div className="page-sheet-hero" aria-hidden={heroLive ? undefined : true}>{hero}</div>}
      <div className="page-sheet-body">
        {lead}
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
    {foot}
  </dialog>, document.body);
}
