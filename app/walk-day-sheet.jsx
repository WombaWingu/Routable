"use client";

// "Pick a day": which day (Today and the next 13), roughly when, who's coming, then Save the day. Hours are checked for
// that day and said in words; a closed stop is a warning, never a block. "Add to calendar" hands the phone a .ics file.
// Saving without a day keeps the walk saved, as before.

import { useEffect, useMemo, useRef, useState } from "react";
import { planDays, planWhen } from "../lib/plan-day.mjs";
import { availabilityLabel, walkAvailability } from "../lib/availability.mjs";
import { START_TIMES, WITH_OPTIONS, walkIcs } from "../lib/walk-days.mjs";
import { walkLink } from "../lib/share-link.mjs";
import { SheetHead } from "./sheet-head";

export function WalkDaySheet({ walk, plan = null, company = null, onSave, onRemove, onClose }) {
  // a time already gone (by more than half an hour) can't be picked for today; past 6:30 pm today drops out entirely
  const nowMin = useMemo(() => { const at = new Date(); return at.getHours() * 60 + at.getMinutes(); }, []);
  const gone = minutes => minutes < nowMin - 30;
  const days = useMemo(() => {
    const all = planDays(new Date());
    return START_TIMES.every(([minutes]) => minutes < nowMin - 30) ? all.slice(1) : all;
  }, [nowMin]);
  const [day, setDay] = useState(plan?.day ?? days.find(item => /^Sat/.test(item.label))?.key ?? days[0].key);
  const [startMin, setStartMin] = useState(plan?.startMin ?? 720);
  const [who, setWho] = useState(plan?.with ?? company);
  const box = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    box.current?.querySelector("[aria-pressed='true']")?.focus();
    const onKey = event => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); opener?.focus?.(); };
  }, [onClose]);

  const now = new Date();
  const isToday = day === planDays(now)[0].key;
  const status = walkAvailability(walk, planWhen(isToday ? null : day, startMin, now)).status;
  const warning = status === "closed" || status === "closes-soon" ? availabilityLabel(status, isToday ? null : day) : null;

  function calendar() {
    const url = typeof window === "undefined" ? "" : walkLink(window.location.origin, walk.id);
    const file = new Blob([walkIcs({ walk, day, startMin, url }, now)], { type: "text/calendar" });
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: `${walk.id}.ics` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  }

  return <div className="share-sheet-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <form ref={box} className="share-sheet day-sheet" role="dialog" aria-modal="true" aria-labelledby="day-sheet-title"
      onSubmit={event => { event.preventDefault(); onSave({ walkId: walk.id, day, startMin, with: who }); onClose(); }}>
      <SheetHead id="day-sheet-title" onClose={onClose}>A day for {walk.title}</SheetHead>
      <fieldset className="day-chips">
        <legend>Day</legend>
        <div className="chip-scroll">
          {days.map(item => <button key={item.key} type="button" className="chip chip-tag" aria-pressed={day === item.key} onClick={() => {
            setDay(item.key);
            // onto today with a time that's gone: the next one still ahead
            if (item.key === planDays(new Date())[0].key && gone(startMin)) setStartMin(START_TIMES.find(([minutes]) => !gone(minutes))?.[0] ?? startMin);
          }}>{item.label}</button>)}
        </div>
      </fieldset>
      <fieldset className="day-chips">
        <legend>Around</legend>
        <div className="chip-row">
          {START_TIMES.map(([minutes, label]) => <button key={minutes} type="button" className="chip chip-tag" aria-pressed={startMin === minutes}
            disabled={isToday && gone(minutes)} onClick={() => setStartMin(minutes)}>{label}</button>)}
        </div>
      </fieldset>
      <fieldset className="day-chips">
        <legend>Walking with</legend>
        <div className="chip-row">
          {WITH_OPTIONS.map(([value, label]) => <button key={value} type="button" className="chip chip-tag" aria-pressed={who === value} onClick={() => setWho(who === value ? null : value)}>{label}</button>)}
        </div>
      </fieldset>
      <p className={`day-hours ${warning ? "is-warning" : ""}`} role="status">
        {warning ? `${warning}. Check the stops before you go, or pick another day.` : status === "unknown" ? "Hours unknown for some stops." : availabilityLabel(status, isToday ? null : day)}
      </p>
      <div className="share-sheet-actions day-sheet-actions">
        <button type="button" className="plan-secondary" onClick={calendar}>Add to calendar</button>
        <button type="submit" className="plan-primary">Save the day</button>
      </div>
      {plan?.day && <button type="button" className="inline-link day-sheet-clear" onClick={() => { onRemove(walk.id); onClose(); }}>Clear the day</button>}
    </form>
  </div>;
}
