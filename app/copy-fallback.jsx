"use client";

// When a browser can neither share nor copy (no share sheet, clipboard blocked), the link is still yours: shown in a
// field that selects itself, so a long-press or Cmd+C copies it. It stays until you close it.

import { useEffect, useRef } from "react";

export function CopyFallback({ text, onDone }) {
  const field = useRef(null);
  useEffect(() => { field.current?.focus(); field.current?.select(); }, []);
  return <div className="copy-fallback" role="group" aria-label="Copy the link">
    <p>This browser can’t share or copy by itself. Copy the link:</p>
    <input ref={field} readOnly value={text} onFocus={event => event.target.select()} aria-label="Link to copy"/>
    <button type="button" className="inline-link" onClick={onDone}>Done</button>
  </div>;
}
