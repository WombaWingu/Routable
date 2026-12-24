// A day to do a walk: "Pick a day" keeps { walkId, day, with, startMin, savedAt } in profile.plans (synced with the
// account by lib/profile-sync.mjs), Home shows "Today: …" on the day, and the .ics puts it in the phone's calendar.

import { bostonDayKey, planWhen } from "./plan-day.mjs";
import { endedEarly } from "./walk-record.mjs";

export const START_TIMES = Object.freeze([[600, "10 am"], [720, "Noon"], [900, "3 pm"], [1080, "6 pm"]]);
export const WITH_OPTIONS = Object.freeze([["solo", "Solo"], ["date", "Date"], ["friends", "Friends"], ["family", "Family"]]);

/** The plans with this walk's day set (one per walk); day null keeps the walk saved without a day. */
export function withPlan(plans = [], { walkId, day = null, with: company = null, startMin = 720 }, now = new Date()) {
  return [...plans.filter(plan => plan.walkId !== walkId), { walkId, day, with: company, startMin, savedAt: now.toISOString() }];
}

export const withoutPlan = (plans = [], walkId) => plans.filter(plan => plan.walkId !== walkId);

/** Today's planned walks (Boston calendar day), earliest start first. */
export function plansToday(plans = [], now = new Date()) {
  const today = bostonDayKey(now);
  return plans.filter(plan => plan.day === today).sort((a, b) => (a.startMin ?? 0) - (b.startMin ?? 0));
}

/**
 * Home's "Next up": dated plans from today on, soonest first, with a day word. Today and tomorrow by name, the rest of
 * this week by weekday, later by date. Days are Boston calendar days ("YYYY-MM-DD"), compared as text.
 */
export function nextUp(plans = [], now = new Date(), limit = 3) {
  const today = bostonDayKey(now);
  const dayAt = offset => bostonDayKey(new Date(now.getTime() + offset * 86_400_000));
  const week = new Map([0, 1, 2, 3, 4, 5, 6].map(offset => [dayAt(offset), offset]));
  const noon = day => new Date(`${day}T12:00:00Z`); // a calendar day, named in UTC so the weekday can't slip
  return plans.filter(plan => plan.day && plan.day >= today)
    .sort((a, b) => a.day.localeCompare(b.day) || (a.startMin ?? 0) - (b.startMin ?? 0))
    .slice(0, limit)
    .map(plan => {
      const offset = week.get(plan.day);
      const label = offset === 0 ? "Today" : offset === 1 ? "Tomorrow"
        : noon(plan.day).toLocaleDateString("en-US", offset !== undefined ? { weekday: "long", timeZone: "UTC" } : { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
      return { ...plan, label, today: offset === 0 };
    });
}

/**
 * The plans not done yet: a day is done once its walk was walked to the end on it or later, unless it was picked since. Worked
 * out from the walks and never saved, so it's the same on every phone, whichever of them heard of the day or the walk last.
 * shortcut: it goes by the phones' clocks. If one is off by more than the time between a walk and picking its day, today can
 * show too long, or not show again, until midnight; if that's ever reported, keep on the walk which day it was for.
 */
export const stillPlanned = (plans = [], completions = []) => plans.filter(plan => !plan.day || !completions.some(done =>
  done.walkId === plan.walkId && !endedEarly(done) && Date.parse(done.completedAt) >= (Date.parse(plan.savedAt) || 0)
    && bostonDayKey(new Date(done.completedAt)) >= plan.day));

/** Plans whose day has passed drop off the list; undated ones stay. */
export const upcoming = (plans = [], now = new Date()) => plans.filter(plan => !plan.day || plan.day >= bostonDayKey(now));

const stamp = date => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const text = value => String(value ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
// RFC 5545: lines over 75 octets fold with CRLF + space
const fold = line => line.length <= 74 ? line : line.match(/.{1,73}/g).join("\r\n ");

/** A one-event calendar file for the walk on its day. */
export function walkIcs({ walk, day, startMin = 720, url = "" }, now = new Date()) {
  const start = planWhen(day, startMin, now);
  const end = new Date(start.getTime() + Math.max(30, walk.durationMin ?? 90) * 60_000);
  const stops = (walk.stops ?? []).map((stop, index) => `${index + 1}. ${stop.name}`).join("\n");
  const first = walk.stops?.[0];
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ontheway//Walk//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${walk.id.replace(/[^A-Za-z0-9-]/g, "-")}-${day}@routable`, // the old name stays: calendars match an event by this id
    `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${text(`Walk: ${walk.title}`)}`,
    `DESCRIPTION:${text([walk.tStation ? `Meet at ${walk.tStation}.` : "", stops, url].filter(Boolean).join("\n\n"))}`,
    first && `LOCATION:${text(first.name)}`,
    url && `URL:${url}`,
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean);
  return lines.map(fold).join("\r\n") + "\r\n";
}
