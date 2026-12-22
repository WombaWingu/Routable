"use client";

// A page over the page: a neighborhood, someone's profile, one part of Settings. Full height on a phone, a tall panel in
// the middle of a larger screen. Escape, Back and its close button step out of it alone, and focus returns to what
// opened it. With `from` ({ picture, name }, the elements you touched) the picture comes along to the top of the page and
// the name to its title, and they go home when you leave (DESIGN.md › Motion).

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";
import { closers, pressed, useLayer } from "./layers";
import { DUR, EASE, reducedMotion, swiped } from "./motion";
import { towards } from "./photo-viewer";

/** The lines a text is set in, one box each. */
const lines = text => { const range = document.createRange(); range.selectNodeContents(text); return [...range.getClientRects()]; };

/** What travels between `page` and the card it came from: the picture first, then the little route in its corner, and the
 *  name when it's set in the same lines at both ends. For each: `there`, what makes it look exactly as on the card; `now`,
 *  how it looks at this moment; `own`, the card's. Nothing travels that couldn't be followed: the card is off the screen,
 *  the page was read on past its picture, or a panel would cut the picture off. */
function carried(page, { picture, name }) {
  const hero = page.querySelector(".page-sheet-hero"), route = hero.querySelector(".share-media-route"), title = page.querySelector(".page-sheet-body > h2");
  const card = picture.getBoundingClientRect(), panel = page.getBoundingClientRect();
  const cut = Math.max(panel.left - Math.max(0, card.left), Math.min(innerWidth, card.right) - panel.right,
    panel.top - Math.max(0, card.top), Math.min(innerHeight, card.bottom) - panel.bottom);
  if (!card.width || card.bottom < 1 || card.top > innerHeight - 1 || cut > 24 || page.querySelector(".page-sheet-scroll").scrollTop > hero.offsetHeight) return [];

  const travels = [hero, route, title].filter(Boolean).map(el => {
    const { transform, clipPath } = getComputedStyle(el);
    return { el, now: el === hero ? { transform, clipPath } : { transform } };
  });
  for (const { el } of travels) for (const run of el.getAnimations()) run.cancel(); // from here on everything is measured where it rests

  const drawn = picture.matches("svg"), art = drawn ? picture : picture.querySelector("img, svg"), box = hero.getBoundingClientRect();
  const all = art.viewBox?.baseVal ?? { width: art.naturalWidth, height: art.naturalHeight }, ratio = all.width / all.height || 4 / 3;
  const corner = getComputedStyle(drawn ? picture.parentElement : picture).borderTopLeftRadius;
  const there = towards(card, box, ratio, parseFloat(corner) * (corner.endsWith("%") ? card.width / 100 : 1));
  Object.assign(travels[0], { there, own: picture });
  // A card may show more of the picture than the page does. So on its way all of it is laid out, and only the clip cuts it.
  const img = hero.querySelector("img"), width = Math.max(box.width, box.height * ratio), height = width / ratio;
  hero.style.overflow = "visible";
  if (img) Object.assign(img.style, { position: "absolute", maxWidth: "none", width: `${width}px`, height: `${height}px`, left: `${(box.width - width) / 2}px`, top: `${(box.height - height) / 2}px` });

  const small = route && picture.querySelector(".share-media-route")?.getBoundingClientRect();
  if (small) { // it rides inside the picture: only what that doesn't already do for it
    const { a: scale, e: x, f: y } = new DOMMatrix(there.transform), at = route.getBoundingClientRect(), midX = box.left + box.width / 2, midY = box.top + box.height / 2;
    travels.find(item => item.el === route).there = { transform: `translate(${midX + (small.left - midX - x) / scale - at.left}px, ${midY + (small.bottom - midY - y) / scale - at.bottom}px) scale(${small.width / at.width / scale})` };
  }
  const from = name ? lines(name) : [], to = lines(title), scale = from[0]?.width / to[0]?.width, middle = set => (set[0].top + set.at(-1).bottom) / 2;
  if (from.length && from.length === to.length && from.every((line, i) => Math.abs(line.width / to[i].width / scale - 1) < .02)) {
    const at = title.getBoundingClientRect();
    Object.assign(travels.at(-1), { own: name, there: { transform: `translate(${from[0].left - at.left - scale * (to[0].left - at.left)}px, ${middle(from) - at.top - scale * (middle(to) - at.top)}px) scale(${scale})` } });
  }
  return travels.filter(item => item.there);
}

// `heroLive`: the hero can be pressed. `action` sits opposite the close button, `lead` above the title, and `foot` stays at the bottom.
export function PageSheet({ title, hero = null, heroLive = false, lead = null, action = null, foot = null, from = null, onClose, className = "", children }) {
  const titleId = useId(); // pages open over pages: each names itself
  const dialog = useRef(null), opener = useRef(null), closing = useRef(false), rose = useRef(false), away = useRef([]), [leaving, setLeaving] = useState(false);

  const travelling = () => from && !reducedMotion() ? carried(dialog.current, from) : [];
  /** What doesn't travel: the words and the buttons. */
  const rest = travels => [...dialog.current.querySelectorAll(".page-sheet-scroll > :not(.page-sheet-hero, .page-sheet-body), .page-sheet-body > *")].filter(el => !travels.some(item => item.el === el));
  /** While the picture and the name are on their way, the card's own are out of sight: there's one of each, never two. */
  const putAway = (travels, ms) => {
    for (const run of away.current) run.cancel();
    away.current = travels.filter(item => item.own).map(item => item.own.animate({ opacity: [0, 0] }, ms));
  };

  useEffect(() => {
    const box = dialog.current;
    opener.current ??= pressed();
    box.showModal();
    box.querySelector("[data-close]").focus({ preventScroll: true });
    const travels = travelling();
    rose.current = !travels.length && !reducedMotion();
    if (travels.length) {
      for (const { el, there } of travels) el.animate([there, {}], { duration: DUR.large, easing: EASE.drawer });
      const picture = travels[0].el;
      Promise.all(picture.getAnimations().map(run => run.finished)).then(() => { for (const el of [picture, picture.querySelector("img")]) el?.removeAttribute("style"); }, () => {}); // there; or on its way back, and then it's still needed
      box.animate([{ backgroundColor: "transparent" }, {}], { duration: DUR.answer, easing: "ease" }); // what was here goes under the page's paper
      for (const el of rest(travels)) el.animate([{ opacity: 0 }, {}], { delay: DUR.answer, duration: DUR.quick, easing: "ease", fill: "backwards" });
      putAway(travels, DUR.large);
    } else if (rose.current) box.animate([{ opacity: 0, transform: "translateY(24px)" }, {}], { duration: DUR.moderate, easing: EASE.drawer });
    else box.animate([{ opacity: 0 }, {}], { duration: DUR.quick, easing: "ease" });
    // An animation counts from the frame before it was asked for, and a whole page's work lies in between: the first part of
    // the way would be over before anyone saw it. So all of it starts with the first frame that's painted.
    const first = requestAnimationFrame(() => { for (const run of [...box.getAnimations({ subtree: true }), ...away.current]) run.startTime = document.timeline.currentTime; });
    return () => {
      cancelAnimationFrame(first);
      for (const run of [...box.getAnimations({ subtree: true }), ...away.current]) if (!run.transitionProperty) run.cancel(); // the stylesheet's own go on
      if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function close() {
    if (closing.current) return;
    closing.current = true;
    setLeaving(true);
    const box = dialog.current, gone = () => { dialog.current?.close(); onClose(); };
    if (swiped()) return gone();
    const travels = travelling(), fade = { easing: "ease", fill: "forwards" };
    let last;
    if (travels.length) {
      for (const { el, now, there, own } of travels) {
        el.animate([now, there], { duration: DUR.base, easing: EASE.drawer, fill: "forwards" });
        if (own) el.animate([{}, { opacity: 0 }], { ...fade, delay: DUR.exit, duration: DUR.stagger }); // it gives way to the card's own as it lands: what lies over that, like the tabs, doesn't jump out
      }
      for (const el of rest(travels)) el.animate([{}, { opacity: 0 }], { ...fade, duration: DUR.answer });
      putAway(travels, DUR.exit);
      last = box.animate([{}, { backgroundColor: "transparent" }], { ...fade, delay: DUR.stagger, duration: DUR.quick });
    } else if (rose.current) last = box.animate([{}, { opacity: 0, transform: "translateY(16px)" }], { duration: DUR.exit, easing: EASE.out, fill: "forwards" });
    else last = box.animate([{}, { opacity: 0 }], { ...fade, duration: reducedMotion() ? DUR.quick : DUR.exit });
    last.finished.then(gone, () => {}); // cancelled: whoever opened the page has already taken it away
  }
  useLayer(close, !leaving);

  return createPortal(<dialog ref={dialog} className={`page-sheet ${hero ? "has-hero" : ""} ${leaving ? "is-leaving" : ""} ${className}`} aria-labelledby={titleId}
    {...closers(close, leaving)}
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
