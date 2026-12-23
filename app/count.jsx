"use client";

// A line with numbers in it. When it changes, only the numbers that changed cross where they stand, up when they grew
// and down when they fell; the rest of the line keeps still. Interrupting is fine: a number leaves from what it shows.

import { useLayoutEffect, useRef } from "react";
import { DUR, EASE, reducedMotion } from "./motion";

const isNumber = word => /\d/.test(word ?? "");
const value = word => Number(word.replace(/[^\d.]/g, ""));
const coming = new WeakMap(); // number → its way in

export function Count({ children }) {
  const text = String(children), words = text.split(/(\s+)/);
  const line = useRef(null), shown = useRef(text);
  useLayoutEffect(() => {
    const was = shown.current.split(/(\s+)/), words = text.split(/(\s+)/), slots = line.current.querySelectorAll(".count");
    shown.current = text;
    if (reducedMotion()) return;
    words.map((word, i) => [word, was[i]]).filter(([word]) => isNumber(word)).forEach(([word, old], i) => {
      if (word === old || !isNumber(old)) return;
      const number = slots[i].firstChild, run = coming.get(number);
      // where it stands is only asked on its way: each such question has the browser work out all its styles again, and a chip changes 25 numbers
      const seen = run?.playState === "running" ? getComputedStyle(number) : { opacity: 1, transform: "none" }, now = { opacity: seen.opacity, transform: seen.transform };
      const by = value(word) < value(old) ? -7 : 7, gone = number.cloneNode();
      gone.textContent = old;
      gone.setAttribute("aria-hidden", "true");
      run?.cancel();
      slots[i].append(gone);
      gone.animate([now, { opacity: 0, transform: `translateY(${-by}px)` }], { duration: DUR.answer, easing: EASE.out, fill: "forwards" }).finished.finally(() => gone.remove());
      coming.set(number, number.animate([{ opacity: 0, transform: `translateY(${by}px)` }, {}], { duration: DUR.quick, easing: EASE.out }));
    });
  }, [text]);
  return <span ref={line}>{words.map((word, i) => isNumber(word) ? <span key={i} className="count"><span>{word}</span></span> : word)}</span>;
}
