"use client";

// An in-page "are you sure" step instead of window.confirm: says what will happen, then the action or Cancel.
// Focus starts on Cancel, so a stray Enter keeps things as they are. When it closes, focus goes back to `home`
// (the button that opened it), else the first button left where it sat, so keyboard users aren't dropped to the top.
// calm: nothing is lost by it (ending a walk), so it isn't in red. children: a quieter way out, under the text.

import { useEffect, useRef } from "react";

export function ConfirmStep({ title = null, text, action, stay = "Cancel", calm = false, busy = false, onConfirm, onCancel, home = null, children = null }) {
  const root = useRef(null);
  const cancel = useRef(null);
  useEffect(() => {
    cancel.current?.focus({ preventScroll: calm });
    const parent = root.current?.parentElement;
    return () => requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const target = home?.current?.isConnected ? home.current : parent?.isConnected
        ? [...parent.querySelectorAll("button:not(:disabled), summary")].find(el => !el.closest("[inert]")) : null; // not in the picture of this question that may still be folding away
      target?.focus({ preventScroll: calm }); // calm: the page stays where it was, or its message (Resume) ends up under the sheet
    });
  }, [home, calm]);
  return <div ref={root} className={`confirm-step ${calm ? "is-calm" : ""}`} role="group" aria-label={title ?? action}
    onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onCancel(); } }} /* prevented too, or the browser closes the <dialog> it's in */>
    {title && <strong>{title}</strong>}
    <p>{text}</p>
    {children}
    <div className="confirm-step-actions">
      <button type="button" className={calm ? "is-go" : "is-danger"} disabled={busy} onClick={onConfirm}>{action}</button>
      <button ref={cancel} type="button" onClick={onCancel}>{stay}</button>
    </div>
  </div>;
}
