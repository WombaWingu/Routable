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

export function DayRow({ days, planDay, onDay, minutes, onMinutes, note = null }) {
  return <div className="day-plan">
    <div className="day-row" role="group" aria-label="Day">
      {days.map(day => <button key={day.key} type="button" className="chip day-chip"
        aria-pressed={day.isToday ? !planDay : planDay === day.key} onClick={() => onDay(day.isToday ? null : day.key)}>{day.label}</button>)}
    </div>
    {planDay && <label className="chip time-chip">
      <Icon name="clock" size={16}/><span>Starting</span>
      <select aria-label="Start time" value={minutes} onChange={event => onMinutes(Number(event.target.value))}>
        {TIMES.map(min => <option key={min} value={min}>{timeLabel(min)}</option>)}
      </select>
    </label>}
    {note && <p className="day-note">{note}</p>}
  </div>;
}
