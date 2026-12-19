// "Available now": whether a walk's stops are open when you'd reach them, from the opening hours Google gave each stop.
// A stop with no hours is "unknown", never "closed" (parks and streets have none; a missing record isn't a closed door).

import { dayWord } from "./plan-day.mjs";
import { bostonClock, isOpenAt } from "./suggest.mjs";

export const VISIT_MIN = 45; // the same stay per stop the suggestion engine assumes
export const SOON_MIN = 45;  // open on arrival but shut within this: "Closes soon"
const SPEED_M_PER_MIN = 80, DETOUR = 1.3;

/** One stop at `when` + plusMin: "open" | "closes-soon" | "closed" | "unknown". */
export function stopStatus(hours, when, plusMin = 0) {
  const clock = bostonClock(when);
  const open = isOpenAt(hours, clock, plusMin);
  if (open === null) return "unknown";
  if (!open) return "closed";
  return isOpenAt(hours, clock, plusMin + SOON_MIN) ? "open" : "closes-soon";
}

const meters = ([a, b], [c, d]) => {
  const r = Math.PI / 180, R = 6371e3;
  const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

/** Minutes from setting off until you reach each stop: walking between them plus a stay at every stop before it. */
export function arrivalMinutes(stops) {
  let at = 0;
  return stops.map((stop, index) => {
    if (index > 0) {
      const prev = stops[index - 1];
      if (prev.point && stop.point) at += Math.ceil(meters(prev.point, stop.point) * DETOUR / SPEED_M_PER_MIN);
      at += VISIT_MIN;
    }
    return at;
  });
}

/** The whole walk, starting now: { status: "good" | "closes-soon" | "closed" | "unknown", stops: [status per stop] }.
 * Worst known stop wins; a walk is "unknown" only when no stop has hours. */
export function walkAvailability(walk, when = new Date()) {
  const stops = walk?.stops ?? [];
  const eta = arrivalMinutes(stops);
  const each = stops.map((stop, index) => stopStatus(stop.hours, when, eta[index]));
  const status = each.includes("closed") ? "closed" : each.includes("closes-soon") ? "closes-soon"
    : each.every(item => item === "unknown") ? "unknown" : "good";
  return { status, stops: each };
}

/** Walks you can do now first, closed ones last; otherwise the order is kept (a ranking, not a filter: "Open now" stays opt-in). */
export function closedLast(walks, statusOf) {
  return [...walks].sort((a, b) => Number(statusOf(a.id) === "closed") - Number(statusOf(b.id) === "closed"));
}

/** More than half the listed walks have a stop closed: say it once above the list instead of on every card. */
export function mostlyClosed(walks, statusOf) {
  return walks.length >= 4 && walks.filter(walk => statusOf(walk.id) === "closed").length * 2 > walks.length;
}

export const AVAILABILITY_LABEL = Object.freeze({ good: "Good now", "closes-soon": "Closes soon", closed: "A stop is closed", unknown: "Hours unknown" });

/** The label for the day you're planning: "Good now" on Today, "Good on Sat" on another day. Unknown stays as is. */
export function availabilityLabel(status, dayKey) {
  const label = AVAILABILITY_LABEL[status];
  if (!dayKey || status === "unknown") return label;
  return status === "good" ? `Good ${dayWord(dayKey)}` : `${label} ${dayWord(dayKey)}`;
}

/** Where hours came from, said plainly: "Hours checked Nov 20" for the catalogue's collected hours; null when unknown. */
export function hoursCheckedNote(asOf) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(asOf ?? ""))) return null;
  const day = new Date(`${asOf}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `Hours checked ${day}`;
}
