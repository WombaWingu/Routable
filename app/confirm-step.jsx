"use client";

import { useEffect, useId, useRef } from "react";
import { pressed } from "./layers";

/** A question in the page has the focus while it's there, on `first`. When it closes, focus goes back to `home`, or to the button
 *  that opened it (that button's menu, if the menu has closed), else to the first button left where it sat, so keyboard users
 *  aren't dropped to the top. */
export function useQuestion(root, first, home = null, calm = false) {
  const opener = useRef(null);
  useEffect(() => {
    opener.current ??= pressed();
    first.current?.focus({ preventScroll: calm });
    const parent = root.current?.parentElement;
    return () => requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const from = opener.current, shut = from?.closest("details:not([open])");
      const target = home?.current?.isConnected ? home.current
        : [shut ? shut.querySelector("summary") : from, ...parent?.isConnected ? parent.querySelectorAll("button, summary") : []]
          .find(el => el?.isConnected && el.matches("button:not(:disabled), summary") && !el.closest("[inert]")); // not in the picture of this question that may still be folding away
      target?.focus({ preventScroll: calm }); // calm: the page stays where it was, or its message (Resume) ends up under the sheet
    });
  }, [home, calm]); // eslint-disable-line react-hooks/exhaustive-deps -- the rest are refs
}

/** An in-page "are you sure" step instead of window.confirm: says what will happen, then the action or Cancel. Focus starts on
 *  Cancel, so a stray Enter keeps things as they are, and for a moment the action takes no tap, so a double tap on what was there
 *  before isn't an answer. calm: nothing is lost by it (ending a walk), so it isn't in red. children: a quieter way out, under
 *  the text. onCancel: null while the action can't be stopped any more. */
export function ConfirmStep({ title = null, text, action, stay = "Cancel", calm = false, busy = false, onConfirm, onCancel, home = null, children = null }) {
  const root = useRef(null);
  const cancel = useRef(null);
  const said = useId();
  useQuestion(root, cancel, home, calm);
  return <div ref={root} className={`confirm-step ${calm ? "is-calm" : ""}`} role="group" aria-label={title ?? action}
    onKeyDown={event => { if (event.key === "Escape" && onCancel) { event.preventDefault(); event.stopPropagation(); onCancel(); } }} /* prevented too, or the browser closes the <dialog> it's in */>
    {title && <strong>{title}</strong>}
    <p id={said}>{text}</p>
    {children}
    <div className="confirm-step-actions">
      <button type="button" className={`is-under-thumb ${calm ? "is-go" : "is-danger"}`} disabled={busy} onClick={onConfirm}>{action}</button>
      <button ref={cancel} type="button" aria-describedby={said} disabled={!onCancel} onClick={onCancel}>{stay}</button>
    </div>
  </div>;
}
