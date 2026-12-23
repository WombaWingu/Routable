"use client";

// A photo, opened from its thumbnail: it grows out of the thumbnail's place and goes back to it, so it never loses where
// it belongs. Swipe down, tap beside it, Escape or Back closes; left and right move through a roll.
// photos: [{ src, alt, credit?, remove? }]; remove: { text, run } on a photo of your own, which can be deleted from here. The opener passes the element that was pressed, so the picture knows where to grow from.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ConfirmStep } from "./confirm-step";
import { Icon } from "./icons";
import { closers, useLayer } from "./layers";
import { DUR, EASE, reducedMotion, swiped } from "./motion";

/** What makes a picture in `box` look as it does in `thumb`: the same part of it, at the same size, cut to the same corners.
 *  `ratio` is the whole picture's, width to height; without it the box shows all of it. */
export function towards(thumb, box, ratio = box.width / box.height, radius = 12) {
  const covers = ({ width, height }) => Math.max(width, height * ratio), scale = covers(thumb) / covers(box);
  const x = thumb.left + thumb.width / 2 - (box.left + box.width / 2), y = thumb.top + thumb.height / 2 - (box.top + box.height / 2);
  const cropX = (box.width - thumb.width / scale) / 2, cropY = (box.height - thumb.height / scale) / 2; // below zero: the thumbnail shows more of it than fits the box
  return { transform: `translate(${x}px, ${y}px) scale(${scale})`, clipPath: `inset(${cropY}px ${cropX}px round ${radius / scale}px)` };
}
const fit = img => { if (img.naturalHeight) img.style.setProperty("--ratio", img.naturalWidth / img.naturalHeight); };
const REST = { transform: "none", clipPath: "inset(0px 0px round 0px)" };

export function PhotoViewer({ photos, start = 0, thumbs, onClose }) {
  const dialog = useRef(null), picture = useRef(null), closing = useRef(false), bin = useRef(null);
  const [at, setIndex] = useState(start), [leaving, setLeaving] = useState(false);
  const [asking, setAsking] = useState(false), [gone, setGone] = useState(false);
  const index = Math.min(at, photos.length - 1), many = photos.length > 1, photo = photos[index]; // one fewer after a delete
  const thumbBox = i => { // the thumbnail, if it's still on screen to go back to
    const box = thumbs?.()[i]?.getBoundingClientRect();
    return box?.width && box.bottom > 0 && box.top < window.innerHeight ? box : null;
  };

  useLayer(() => close(), !leaving);
  useEffect(() => {
    dialog.current.showModal();
    const el = picture.current, thumb = thumbBox(start);
    dialog.current.querySelector("[data-close]").focus();
    const grow = () => {
      fit(el);
      if (closing.current || !el.isConnected) return;
      if (reducedMotion() || !thumb) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base });
      else el.animate([towards(thumb, el.getBoundingClientRect()), REST], { duration: DUR.moderate, easing: EASE.drawer });
    };
    if (el.complete) grow(); else el.addEventListener("load", grow, { once: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Closing never waits on anything but its own short way back; a second Escape in that time does nothing more.
  function close(then) {
    if (closing.current) return;
    closing.current = true;
    setLeaving(true);
    const el = picture.current, thumb = thumbBox(index), now = getComputedStyle(el).transform;
    dialog.current.classList.add("is-leaving");
    el.style.transform = "";
    const back = reducedMotion() || !thumb
      ? el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DUR.exit, fill: "forwards" })
      : el.animate([{ ...REST, transform: now }, towards(thumb, el.getBoundingClientRect())], { duration: DUR.base, easing: EASE.out, fill: "forwards" });
    if (swiped()) back.finish();
    back.finished.catch(() => {}).then(() => { dialog.current?.close(); onClose(index); if (typeof then === "function") then(); }); // closed first: the page under it can't take focus until then
  }
  const step = by => { setAsking(false); setGone(false); setIndex(Math.min(photos.length - 1, Math.max(0, index + by))); };
  function remove() {
    setAsking(false);
    if (!many) return close(photo.remove.run); // the last one: back where it was, then it goes
    setGone(true);
    photo.remove.run();
  }

  function drag(event) {
    if (!event.isPrimary || closing.current) return;
    const el = picture.current, x0 = event.clientX, y0 = event.clientY;
    el.setPointerCapture(event.pointerId);
    let dx = 0, dy = 0;
    const move = e => {
      dx = e.clientX - x0; dy = e.clientY - y0;
      const down = Math.abs(dy) > Math.abs(dx);
      el.style.transform = down ? `translate(${dx * .4}px, ${dy > 0 ? dy : dy * .2}px) scale(${1 - Math.max(0, dy) / 1600})` : `translateX(${many ? dx : dx * .2}px)`;
    };
    const end = e => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end);
      const speed = Math.max(Math.abs(dx), Math.abs(dy)) / Math.max(1, e.timeStamp - event.timeStamp), flick = speed > .3 && e.type !== "pointercancel";
      if (dy > Math.abs(dx) && (dy > 90 || flick && dy > 24)) return close();
      const from = getComputedStyle(el).transform;
      el.style.transform = "";
      if (many && Math.abs(dx) > Math.abs(dy) && (Math.abs(dx) > 70 || flick && Math.abs(dx) > 24)) step(dx < 0 ? 1 : -1);
      else if (dx || dy) el.animate([{ transform: from }, { transform: "none" }], { duration: DUR.base, easing: EASE.out });
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  }

  return createPortal(<dialog ref={dialog} className="photo-viewer" aria-label={photo.alt || "Photo"}
    {...closers(() => close(), leaving)} onKeyDownCapture={event => { if (asking) return; if (event.key === "ArrowRight") step(1); if (event.key === "ArrowLeft") step(-1); }}
    onClick={event => { event.stopPropagation(); if (event.target === dialog.current || event.target.classList.contains("photo-viewer-stage")) close(); }}>
    <div className="photo-viewer-stage">
      <img ref={picture} src={photo.src} alt={photo.alt ?? ""} draggable={false} onLoad={event => fit(event.currentTarget)} onPointerDown={drag}/>
    </div>
    <div className="photo-viewer-bar">
      {photo.remove && <button type="button" ref={bin} aria-label="Delete photo" aria-expanded={asking} onClick={() => setAsking(true)}><Icon name="trash" size={20}/></button>}
      {many && <button type="button" aria-label="Previous photo" disabled={index === 0} onClick={() => step(-1)}><Icon name="arrowLeft" size={20}/></button>}
      {many && <button type="button" aria-label="Next photo" disabled={index === photos.length - 1} onClick={() => step(1)}><Icon name="arrow" size={20}/></button>}
      <button type="button" aria-label="Close photo" data-close="" onClick={close}><Icon name="close" size={20}/></button>
    </div>
    {asking && <div className="photo-viewer-ask">
      <ConfirmStep text={photo.remove.text} action="Delete photo" home={bin} onCancel={() => setAsking(false)} onConfirm={remove}/>
    </div>}
    <p className="sr-only" role="status">{gone ? "Photo deleted. " : ""}{photo.alt}</p>
  </dialog>, document.body); // out of the list it came from, whose thumbnail styles aren't its own
}

/** A set of thumbnails that open in the viewer. `className` and `item` keep each place's own layout. */
export function PhotoSet({ photos, className, children }) {
  const [open, setOpen] = useState(null);
  const list = useRef(null);
  return <>
    <ul className={className} ref={list}>{photos.map((photo, i) => <li key={photo.src} style={{ "--i": Math.min(i, 8) }}>
      <button type="button" className="photo-open" aria-label={`Open photo${photo.alt ? `: ${photo.alt}` : ` ${i + 1}`}`} onClick={() => setOpen(i)}>
        <img src={photo.src} alt=""/>{photo.badge}
      </button>
      {children?.(photo, i)}
    </li>)}</ul>
    {open !== null && <PhotoViewer photos={photos} start={open} thumbs={() => [...list.current?.querySelectorAll(".photo-open img") ?? []]}
      onClose={last => { setOpen(null); list.current?.querySelectorAll(".photo-open")[last]?.focus({ preventScroll: true }); }}/>}
  </>;
}
