"use client";

// Usage data on screen (docs/designs/2026-12-20-analytics-screens.md): the first-launch line, and Settings' "Usage data"
// row with its switch and tester code. Everything they show comes from the analytics client (lib/analytics.mjs), in
// this tab and others.

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { analytics, usageBuild } from "../lib/analytics.mjs";
import { SEEN_MS, watchOnScreen } from "../lib/on-screen.mjs";
import { Icon } from "./icons";
import { DUR } from "./motion";

const subscribe = changed => analytics.subscribe(changed);
const snapshot = () => analytics.snapshot();
/** What the client says now, or null while the page is drawn on the server (the static export has no storage). */
export const useUsage = () => JSON.parse(useSyncExternalStore(subscribe, snapshot, () => "null"));

/**
 * The bars fixed at the bottom of the window (the tabs, a walk's bottom bar) that lie over `element`'s column: how much of
 * the window they cover. On a wide screen the sheet is a panel and the tabs sit beside it, over the map: nothing (V-4).
 */
function bottomCover(element) {
  const { left, right } = element.getBoundingClientRect();
  const tops = [...document.querySelectorAll(".bottom-nav,.plan-bar")].map(bar => bar.getBoundingClientRect())
    .filter(box => box.height && box.top > innerHeight / 2 && box.left < right && box.right > left).map(box => box.top);
  return tops.length ? Math.max(0, innerHeight - Math.min(...tops)) : 0;
}

/** Which app open this is (0 at load, then one more for each return after 30 minutes away): an effect's dep to record again. */
export const useAppOpen = () => useSyncExternalStore(subscribe, () => analytics.appOpen(), () => 0);

/**
 * record("view") once the surface in `box` has been on screen by lib/on-screen.mjs's rule, judged on its first card (the
 * first `ul > li`; an empty list, where it would be), or on any of its cards with anyCard (`box` is then the list itself):
 * a list a walk link shows for two frames isn't seen (review M2), nor a sliver above the tabs (under a third of the card,
 * W-2). It runs again in each new app open (S1), whenever `on` changes to another truthy value (a new start's walks), and
 * when the cards are other elements (the walks re-sorted); record() is a trackOnce, so it counts once per app open.
 * Returns record("tap"), for a tap on what it shows: acting on something is seeing it, however quick (V-1).
 */
export function useOnScreen(box, record, on = true, { anyCard = false } = {}) {
  const latest = useRef(record), open = useAppOpen(), watching = useRef(null);
  latest.current = record;
  useEffect(() => {   // after every render: a look at the cards, and a new watch only when something above changed
    const list = on ? box.current : null, first = list?.querySelector("ul > li") ?? list;
    const cards = anyCard && list?.children.length ? [...list.children] : first ? [first] : [];
    const was = watching.current;
    if (was && was.on === on && was.open === open && was.cards.length === cards.length && was.cards.every((card, i) => card === cards[i])) return;
    was?.stop();
    watching.current = cards.length ? { cards, on, open, stop: watchOnScreen(cards, () => latest.current("view"), { cover: bottomCover }) } : null;
  });
  useEffect(() => () => { watching.current?.stop(); watching.current = null; }, []);
  return () => latest.current("tap");
}

/**
 * The first-launch line (screens spec §3.1), first in the sheet. screen: the list or the walk page it may sit on now, or
 * null. Until it's seen it moves along to the next screen that can hold it; once seen, it goes with the screen it was on.
 */
export function UsageNotice({ screen, onDetails }) {
  const usage = useUsage(), box = useRef(null), line = useRef(null);
  const due = Boolean(usage?.sends && usage.state === "on" && !usage.told);
  const [at, setAt] = useState(null), [leaving, setLeaving] = useState(false);
  useEffect(() => { // after the first paint, so the status is in the page, empty, before the sentence goes in
    if (screen && due) setAt(screen);
    else if (!due && at !== screen) setAt(null);
  }, [screen, due, at]);
  const visible = Boolean(at) && at === screen && Boolean(usage?.sends) && usage.state === "on";

  useLayoutEffect(() => { // the sheet rests higher by the line's height (--rest), so nothing under it moves
    if (!visible) return;
    const app = box.current.closest(".app"), set = () => app?.style.setProperty("--notice", `${box.current.offsetHeight}px`);
    set();
    const watch = new ResizeObserver(set);
    watch.observe(box.current);
    return () => { watch.disconnect(); app?.style.removeProperty("--notice"); };
  }, [visible]);

  useEffect(() => {
    if (!visible || usage.told) return;
    let timer, whole = false;
    const arm = () => { clearTimeout(timer); if (whole && document.visibilityState === "visible") timer = setTimeout(() => analytics.markTold(), SEEN_MS); };
    // shortcut: the bars' height is read when the line appears, so a rotation within its first second uses the old one;
    // read it again on resize if testers rotate that early
    const watch = new IntersectionObserver(([entry]) => { whole = entry.intersectionRatio >= 0.99; arm(); },
      { threshold: [0, 0.99, 1], rootMargin: `0px 0px -${bottomCover(line.current)}px 0px` });
    watch.observe(line.current);
    document.addEventListener("visibilitychange", arm);
    return () => { clearTimeout(timer); watch.disconnect(); document.removeEventListener("visibilitychange", arm); };
  }, [visible, usage?.told]);

  const remove = () => { // what's under the line stays where it is: the sheet's edge comes down instead
    if (!box.current) return;
    const next = box.current.nextElementSibling, top = next?.getBoundingClientRect().top;
    flushSync(() => { setAt(null); setLeaving(false); });
    if (next) window.scrollBy({ top: next.getBoundingClientRect().top - top, behavior: "instant" });
    document.querySelector("#what-now-title, #walk-title")?.focus({ preventScroll: true });
  };
  // from the keyboard (detail 0) it goes at once; a tap fades it first
  const close = event => { analytics.markTold(); if (event.detail === 0) remove(); else { setLeaving(true); setTimeout(remove, DUR.exit); } };

  return <div ref={box} {...visible && { className: `usage-notice${leaving ? " is-leaving" : ""}`, role: "region", "aria-label": "Usage data" }}>
    <div role="status" className="usage-notice-status">{visible && <p ref={line}>ontheway sends its team usage data, like which walks you finish. You can turn that off in Settings.</p>}</div>
    {visible && <div className="usage-notice-actions">
      <button type="button" className="inline-link" onClick={() => { analytics.markTold(); setAt(null); onDetails(); }}>See what’s sent</button>
      <button type="button" className="inline-link" onClick={close}>Close</button>
    </div>}
  </div>;
}

const NOTE_LATE_MS = 1500; // analytics_off usually lands within a second: say it's waiting only when it still is

function TesterCode({ usage, signedIn }) {
  const id = useId(), field = useRef(null);
  const [text, setText] = useState(usage.code ?? ""), [note, setNote] = useState(null);
  const save = event => {
    event.preventDefault();
    const before = usage.code, saved = analytics.enterTesterCode(text);
    if (saved === false) {
      setNote({ bad: true, text: `A tester code is ten letters, a to z, and this isn’t one. ${before ? `Your saved code is still ${before}.` : "Nothing was saved."}` });
      field.current?.focus();
    } else if (saved === null) setNote({ bad: true, text: "Couldn’t save the code in this browser. Try again." });
    else { setText(saved); setNote({ text: `Saved: ${saved}. ontheway can’t check it, so compare it with your personal link.` }); }
  };
  return <details className="usage-code">
    <summary><span>Tester code</span><span className="usage-value">{usage.code ?? "None"}</span><Icon name="chevronDown" size={16}/></summary>
    <p id={`${id}-help`}>For people the ontheway team invited to test. It’s the ten letters in your personal link, and it tells the team which usage data is yours.</p>
    <form onSubmit={save} noValidate>
      <label htmlFor={id}>Your code</label>
      <input ref={field} id={id} name="tester-code" value={text} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
        enterKeyHint="done" aria-describedby={`${id}-help ${id}-note`} aria-invalid={note?.bad || undefined}
        onChange={event => { setText(event.target.value); setNote(null); }}/>
      <button type="submit" className="plan-secondary">Save code</button>
    </form>
    <div role="status" id={`${id}-note`}>{note && <p className={note.bad ? "editor-error" : undefined}>{note.text}</p>}</div>
    {usage.code && !(usage.sends && usage.state === "on") && <p>No usage data is sent from this browser, so your code isn’t being used.</p>}
    {usage.code && signedIn && <p>Signing out removes the code.</p>}
  </details>;
}

function UsageBody({ usage, signedIn, hasHistory }) {
  const id = useId();
  const [late, setLate] = useState(true), [failed, setFailed] = useState(false);
  const on = usage.state === "on";
  const choose = want => {
    setFailed(false); setLate(false); setTimeout(() => setLate(true), NOTE_LATE_MS);
    if (want === "off") analytics.switchOff(); else analytics.switchOn();
    if ((JSON.parse(analytics.snapshot()).state === "on") !== (want === "on")) setFailed(true);   // storage refused it
  };
  return <div className="usage-body">
    <fieldset className="theme-choice"><legend className="sr-only">Usage data</legend>
      <div className="theme-segments">{[["on", "On"], ["off", "Off"]].map(([value, label]) =>
        <button key={value} type="button" aria-pressed={on === (value === "on")} aria-describedby={value === "off" && on ? `${id}-state` : undefined}
          onClick={() => choose(value)}>{label}</button>)}</div>
    </fieldset>
    {failed && <p className="editor-error" role="alert">Couldn’t save that choice in this browser, so nothing changed. Try again.</p>}
    <div role="status" id={`${id}-state`} className="usage-state">
      {!on ? <><p>No usage data is sent from this browser. Any other phone or browser has its own switch, and clearing this site’s data turns this back on.</p>
          {usage.state === "stopping" && late && <p>One last note, with the date you turned it off, is still waiting. It goes once ontheway is open and can connect.</p>}</>
        : !usage.sends ? <p>{usage.europe ? "No usage data is sent from this browser, because its time zone is in Europe. If that changes, your choice here applies." : "No usage data is sent from this browser, whatever you choose here."}</p>
        : <p>Turning this off sends one last note with today’s date, so you aren’t counted as someone who left. After that, no usage data is sent.</p>}
    </div>
    <p className="usage-heading" id={`${id}-list`}>What’s sent when this is on</p>
    <ul aria-labelledby={`${id}-list`}>
      <li>What you do in the app, with the date: walks you open, make, start and finish, how long they take, what you save, share or delete, and errors. It shows the team what works and what to fix.</li>
      <li>An ID for this browser, and your account if you sign in, so it isn’t anonymous. From a walk you made, the team could work out its stops.</li>
      <li>Never your name, your location, the time of day, or your photos and notes.</li>
    </ul>
    <p>Supabase, which runs ontheway’s database, logs the time and IP address of every request the app makes to it, with this on or off.</p>
    {/* only on a build that sends usage data: this one has none to delete (the user's decision, 20 Dec; review W-5) */}
    {hasHistory && usageBuild && <p>“Delete my walk history”, further down this page, deletes the usage data sent about you too.</p>}
    <TesterCode usage={usage} signedIn={signedIn}/>
  </div>;
}

/** Settings' closed "Usage data" row, under Privacy and sharing (screens spec §3.2). openAtStart: opened from the first-launch line. */
export function UsageRow({ openAtStart = false, signedIn, hasHistory }) {
  const usage = useUsage(), row = useRef(null);
  if (!usage) return null;
  return <details ref={row} className="usage" open={openAtStart || undefined} onToggle={event => {
      if (event.target !== event.currentTarget || !event.currentTarget.open) return;
      // the state sentence is read before anyone taps Off; toggle comes late, so never pull the page from someone inside
      const body = row.current.querySelector(".usage-body");
      if (!body.contains(document.activeElement)) body.querySelector(".usage-state").scrollIntoView({ block: "nearest" });
    }}>
    <summary><Icon name="send" size={20}/><span>Usage data</span><span className="usage-value">{usage.state !== "on" ? "Off" : usage.sends ? "On" : "Not sent"}</span><Icon name="chevronDown" size={16}/></summary>
    <UsageBody usage={usage} signedIn={signedIn} hasHistory={hasHistory}/>
  </details>;
}
