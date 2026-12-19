"use client";

// The top of every bottom sheet: its title and a visible Close (Escape and the backdrop also close it, but a button is
// what a first-timer and a screen reader look for). While a sheet is open the page behind it can't scroll.

import { useEffect } from "react";
import { Icon } from "./icons";

export function SheetHead({ id, children, onClose }) {
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden"; // keeps scrollY, so the map sheet stays where it was
    return () => { root.style.overflow = before; };
  }, []);
  return <div className="sheet-head">
    <h2 id={id}>{children}</h2>
    <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}><Icon name="close" size={18}/></button>
  </div>;
}
