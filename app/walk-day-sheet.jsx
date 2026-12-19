"use client";

// "Pick a day": which day (Today and the next 13), roughly when, who's coming, then Save the day. Hours are checked for
// that day and said in words; a closed stop is a warning, never a block. "Add to calendar" hands the phone a .ics file.
// Saving without a day keeps the walk saved, as before.

import { useEffect, useMemo, useRef, useState } from "react";
import { planDays, planWhen } from "../lib/plan-day.mjs";
import { availabilityLabel, walkAvailability } from "../lib/availability.mjs";
import { START_TIMES, WITH_OPTIONS, walkIcs } from "../lib/walk-days.mjs";
import { walkLink } from "../lib/share-link.mjs";

export function WalkDaySheet({ walk, plan = null, company = null, onSave, onRemove, onClose }) {
  const days = useMemo(() => planDays(new Date()), []);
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
  const isToday = day === days[0].key;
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
      <h2 id="day-sheet-title">A day for {walk.title}</h2>
      <fieldset className="day-chips">
        <legend>Day</legend>
        <div className="chip-scroll">
          {days.map(item => <button key={item.key} type="button" className="chip chip-tag" aria-pressed={day === item.key} onClick={() => setDay(item.key)}>{item.label}</button>)}
        </div>
      </fieldset>
      <fieldset className="day-chips">
        <legend>Around</legend>
        <div className="chip-row">
          {START_TIMES.map(([minutes, label]) => <button key={minutes} type="button" className="chip chip-tag" aria-pressed={startMin === minutes} onClick={() => setStartMin(minutes)}>{label}</button>)}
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
