"use client";

// "Add to a list": put a walk in lists you make yourself (Waterfront, Bookshops, Rainy days). Tapping a list adds or
// removes the walk at once; a new name makes a list with the walk already in it. No list has a goal or a size.

import { useState } from "react";
import { Icon } from "./icons";
import { LIST_NAME_MAX } from "../lib/lists.mjs";
import { Sheet, useSheet } from "./sheet-head";

export function ListSheet({ walk, lists, onToggle, onCreate, onClose }) {
  const [name, setName] = useState("");
  const sheet = useSheet(onClose, "button:not(.sheet-close), input");
  return <Sheet sheet={sheet} title={`Add ${walk.title} to a list`} className="list-sheet"
      onSubmit={event => { event.preventDefault(); if (name.trim()) { onCreate(name); setName(""); } }}>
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
        <button type="button" className="plan-primary" onClick={sheet.close}>Done</button>
      </div>
  </Sheet>;
}
