"use client";

// An in-page "are you sure" step instead of window.confirm: says what will happen, then the action or Cancel.
// Focus starts on Cancel, so a stray Enter keeps things as they are. When it closes, focus goes back to `home`
// (the button that opened it), else the first button left where it sat, so keyboard users aren't dropped to the top.

import { useEffect, useRef } from "react";

export function ConfirmStep({ text, action, busy = false, onConfirm, onCancel, home = null }) {
  const root = useRef(null);
  const cancel = useRef(null);
  useEffect(() => {
    cancel.current?.focus();
    const parent = root.current?.parentElement;
    return () => requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const target = home?.current?.isConnected ? home.current : parent?.isConnected ? parent.querySelector("button:not(:disabled), summary") : null;
      target?.focus();
    });
  }, [home]);
  return <div ref={root} className="confirm-step" role="group" aria-label={action}>
    <p>{text}</p>
    <div className="confirm-step-actions">
      <button type="button" className="is-danger" disabled={busy} onClick={onConfirm}>{action}</button>
      <button ref={cancel} type="button" onClick={onCancel}>Cancel</button>
    </div>
  </div>;
}
