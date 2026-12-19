"use client";

// Which day you're looking at: Today or one of the next 13 days, and on another day, when you'd set off.
// Hours on every walk follow it; Today behaves exactly as "now".

import { Icon } from "./icons";
import { TIME_STEP_MIN } from "../lib/plan-day.mjs";

export const TIMES = Array.from({ length: 1440 / TIME_STEP_MIN }, (_, i) => i * TIME_STEP_MIN);
export const timeLabel = min => {
  const hour = Math.floor(min / 60);
  return `${hour % 12 || 12}:${String(min % 60).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
};

// One chip, not a row of 14: most people plan for today, and the rest is one tap into the system list.
export function DayPicker({ days, planDay, onDay }) {
  return <label className={`chip day-picker${planDay ? " is-set" : ""}`}>
    <Icon name="clock" size={16}/>
    <select aria-label="Day" value={planDay ?? ""} onChange={event => onDay(event.target.value || null)}>
      {days.map(day => <option key={day.key} value={day.isToday ? "" : day.key}>{day.label}</option>)}
    </select>
    <Icon name="chevronDown" size={14}/>
  </label>;
}

// On another day: when you'd set off, and what the hours mean then. Nothing on Today.
export function DayPlan({ planDay, minutes, onMinutes, note = null }) {
  if (!planDay && !note) return null;
  return <div className="day-plan">
    {planDay && <label className="chip time-chip">
      <Icon name="clock" size={16}/><span>Starting</span>
      <select aria-label="Start time" value={minutes} onChange={event => onMinutes(Number(event.target.value))}>
        {TIMES.map(min => <option key={min} value={min}>{timeLabel(min)}</option>)}
      </select>
    </label>}
    {note && <p className="day-note">{note}</p>}
  </div>;
}
