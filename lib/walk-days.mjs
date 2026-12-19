// A day to do a walk: "Pick a day" keeps { walkId, day, with, startMin, savedAt } in profile.plans (synced with the
// account by lib/profile-sync.mjs), Home shows "Today: …" on the day, and the .ics puts it in the phone's calendar.

import { bostonDayKey, planWhen } from "./plan-day.mjs";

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
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Routable//Walk//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${walk.id.replace(/[^A-Za-z0-9-]/g, "-")}-${day}@routable`,
    `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${text(`Walk: ${walk.title}`)}`,
    `DESCRIPTION:${text([walk.tStation ? `Meet at ${walk.tStation}.` : "", stops, url].filter(Boolean).join("\n\n"))}`,
    first && `LOCATION:${text(first.name)}`,
    url && `URL:${url}`,
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean);
  return lines.map(fold).join("\r\n") + "\r\n";
}
