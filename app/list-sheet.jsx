"use client";

// "Add to a list": put a walk in lists you make yourself (Waterfront, Bookshops, Rainy days). Tapping a list adds or
// removes the walk at once; a new name makes a list with the walk already in it. No list has a goal or a size.

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { LIST_NAME_MAX } from "../lib/lists.mjs";
import { SheetHead } from "./sheet-head";

export function ListSheet({ walk, lists, onToggle, onCreate, onClose }) {
  const [name, setName] = useState("");
  const box = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    box.current?.querySelector("button:not(.sheet-close), input")?.focus();
    const onKey = event => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); opener?.focus?.(); };
  }, [onClose]);

  return <div className="share-sheet-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <form ref={box} className="share-sheet list-sheet" role="dialog" aria-modal="true" aria-labelledby="list-sheet-title"
      onSubmit={event => { event.preventDefault(); if (name.trim()) { onCreate(name); setName(""); } }}>
      <SheetHead id="list-sheet-title" onClose={onClose}>Add {walk.title} to a list</SheetHead>
      {lists.length > 0 && <ul className="list-sheet-lists">{lists.map(list => {
        const has = list.walkIds.includes(walk.id);
        return <li key={list.id}>
          <button type="button" aria-pressed={has} onClick={() => onToggle(list.id)}>
            <span className="list-sheet-tick" aria-hidden="true">{has && <Icon name="check" size={16}/>}</span>{list.name}
          </button>
        </li>;
      })}</ul>}
      <label className="share-title" htmlFor="list-sheet-name">New list</label>
      <div className="list-sheet-new">
        <input id="list-sheet-name" className="share-title-input" value={name} maxLength={LIST_NAME_MAX} placeholder="Example: Rainy days"
          onChange={event => setName(event.target.value)} autoComplete="off"/>
        <button type="submit" className="plan-secondary" disabled={!name.trim()}>Make the list</button>
      </div>
      <div className="share-sheet-actions">
        <button type="button" className="plan-primary" onClick={onClose}>Done</button>
      </div>
    </form>
  </div>;
}
