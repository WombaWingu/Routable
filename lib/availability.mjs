// "Available now": whether a walk's stops are open when you'd reach them, from the opening hours Google gave each stop.
// A stop with no hours is "unknown", never "closed" (parks and streets have none; a missing record isn't a closed door).

import { bostonDayKey, dayWord, holidayOn } from "./plan-day.mjs";
import { bostonClock, isOpenAt } from "./suggest.mjs";

export const VISIT_MIN = 45; // the same stay per stop the suggestion engine assumes, for a walk with no length of its own
const VISIT_LEAST = 10;
export const SOON_MIN = 45;  // open on arrival but shut within this: "Closes soon"
const SPEED_M_PER_MIN = 80, DETOUR = 1.3;

const later = (when, minutes) => new Date(when.getTime() + minutes * 60_000);
const WEEK = 7 * 1440;
/** Minutes until a place that's open at `at` shuts; Infinity when its hours never do. Days that meet at midnight are one. */
function minutesOpen(hours, at) {
  const clock = bostonClock(at), now = clock.day * 1440 + clock.hour * 60 + clock.minute;
  const spans = hours.periods.map(({ open: o, close: c }) => {
    const from = o.day * 1440 + o.hour * 60 + o.minute, length = c ? (c.day * 1440 + c.hour * 60 + c.minute - from + WEEK) % WEEK || WEEK : Infinity;
    return { from, length };
  });
  let open = 0;
  for (let i = 0; i <= spans.length; i++) {
    const left = Math.max(0, ...spans.map(({ from, length }) => length - (now + open - from + 8 * WEEK) % WEEK));
    if (!left) return open;
    open += left;
    if (open >= WEEK) return Infinity;
  }
  return Infinity;
}

/**
 * A place's listed hours against when you'd get there (`when` + plusMin): the one answer everything else is made from,
 * and what a recommender should read (docs/architecture/temporal-data.md).
 *   state: "open" | "closes-soon" (shuts within 45 minutes of arriving) | "closed" | "unknown" (no hours: never "closed")
 *   openNow: true | false | null, at `when`. closed + openNow: it shuts before you'd arrive.
 *   closes: when it shuts, if it's open on arrival or now; null when it doesn't, or isn't open.
 * These are usual weekly hours: on a holiday (holidayFor) they're only what an ordinary week looks like.
 */
export function atArrival(hours, when, plusMin = 0) {
  if (!hours?.periods?.length) return { state: "unknown", openNow: null, closes: null };
  const there = later(when, plusMin), openNow = isOpenAt(hours, bostonClock(when)), open = isOpenAt(hours, bostonClock(there));
  const from = open ? there : when, left = open || openNow ? minutesOpen(hours, from) : null;
  return { state: !open ? "closed" : left > SOON_MIN ? "open" : "closes-soon", openNow, closes: Number.isFinite(left) && left !== null ? later(from, left) : null };
}

/**
 * When a place is open, as [from, to] in minutes after setting off at `when`, over the next `horizon` minutes; null when
 * nobody knows its hours (never "closed"). What the recommender checks each stop against, at its own arrival time.
 * shortcut: counts elapsed minutes on the wall clock, so on the two nights a year the clocks change it can be an hour out.
 */
export function openWindows(hours, when, horizon = 1440) {
  if (!hours?.periods?.length) return null;
  const clock = bostonClock(when), now = clock.day * 1440 + clock.hour * 60 + clock.minute;
  if (hours.periods.some(({ close }) => !close)) return [[-Infinity, Infinity]]; // Google's way of writing "always open"
  const spans = hours.periods.flatMap(({ open: o, close: c }) => {
    const from = o.day * 1440 + o.hour * 60 + o.minute - now, length = (c.day * 1440 + c.hour * 60 + c.minute - from - now + 2 * WEEK) % WEEK || WEEK;
    return [-WEEK, 0, WEEK].map(week => [from + week, from + week + length]);
  }).sort((a, b) => a[0] - b[0]);
  const joined = [];
  for (const [from, to] of spans) { // days that meet at midnight are one
    if (joined.length && from <= joined.at(-1)[1]) joined.at(-1)[1] = Math.max(joined.at(-1)[1], to);
    else joined.push([from, to]);
  }
  return joined.filter(([from, to]) => to > 0 && from < horizon);
}

// ---------- outdoors after dark (docs/architecture/temporal-data.md): two facts, never one ----------
// When a park may be entered is the city's rule; whether there's light to see it by is the sun's. Dark isn't closed, and
// neither says anything about safety.
const RAD = Math.PI / 180, BOSTON = [42.3601, -71.0589];
/**
 * Sunrise, sunset and civil dawn and dusk (the sun six degrees down: light enough to see by without lamps) in Boston on the
 * Boston day of `when`, by the sunrise equation (within a minute or two; no service). Dates.
 */
export function sunTimes(when) {
  const [y, m, d] = bostonDayKey(when).split("-").map(Number), [lat, lng] = BOSTON;
  const j = (Date.UTC(y, m - 1, d, 12) - lng / 360 * 86_400_000) / 86_400_000 + 2440587.5 - 2451545; // that day's mean solar noon in Boston, in days from J2000
  const M = (357.5291 + 0.98560028 * j) % 360, C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const L = (M + C + 180 + 102.9372) % 360, transit = j + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * L * RAD), dec = Math.asin(Math.sin(L * RAD) * Math.sin(23.4397 * RAD));
  const at = (altitude, sign) => { const w = Math.acos((Math.sin(altitude * RAD) - Math.sin(lat * RAD) * Math.sin(dec)) / (Math.cos(lat * RAD) * Math.cos(dec))) / RAD;
    return new Date(Math.round((transit + sign * w / 360 + 2451545 - 2440587.5) * 86_400_000)); };
  return { dawn: at(-6, -1), sunrise: at(-0.833, -1), sunset: at(-0.833, 1), dusk: at(-6, 1) };
}
/** Civil dawn to dusk as [from, to] minutes after `when`, for each day that touches the next `horizon` minutes (and the one before). */
export function lightWindows(when, horizon = 1440) {
  return [-1, 0, 1, 2, 3].map(days => sunTimes(later(when, days * 1440))).map(({ dawn, dusk }) => [(dawn - when) / 60_000, (dusk - when) / 60_000].map(Math.round))
    .filter(([from, to]) => to > -1440 && from < horizon).filter((w, i, all) => all.findIndex(o => o[0] === w[0]) === i);
}
// The city's parks: nobody may "enter, or remain in, any public park between the hours of 11:30 p.m. and 6:00 a.m.", except to go
// through it on its walks (boston.gov, Parks rules and regulations, section 1(f), updated 30 Oct 2025, read 24 Dec 2026). Only
// the parks the city's Parks Department runs: a state park, the Arboretum or a private plaza has rules of its own we haven't read.
export const CITY_PARK_HOURS = Object.freeze({ periods: [0, 1, 2, 3, 4, 5, 6].map(day => ({ open: { day, hour: 6, minute: 0 }, close: { day, hour: 23, minute: 30 } })) });
const overlap = (a, b) => a.flatMap(([f, t]) => b.map(([g, u]) => [Math.max(f, g), Math.min(t, u)])).filter(([f, t]) => f < t);
/**
 * When an outdoor place without listed hours can be part of a walk, as openWindows answers: its real hours if it has any (a
 * closure stays a closure); else when it may be entered (`entry: "city"`: the city's parks rule; otherwise nobody's said), and,
 * unless someone chose it or it's on the list of places fine after dark (`lit`), only while there's light. null: no limit known.
 */
export function outdoorWindows(place, when, horizon = 1440, { chosen = false, lit = null } = {}) {
  if (place.hours?.periods?.length) return openWindows(place.hours, when, horizon);
  const entry = place.entry === "city" ? openWindows(CITY_PARK_HOURS, when, horizon) : null;
  if (chosen || lit?.has(place.placeId)) return entry;
  const light = lightWindows(when, horizon);
  return entry ? overlap(entry, light) : light;
}

/** The holiday a walk set off on at `when` meets, by name; null on an ordinary day. */
export const holidayFor = (when, plusMin = 0) => holidayOn(bostonDayKey(when)) ?? holidayOn(bostonDayKey(later(when, plusMin)));

/** One stop at `when` + plusMin: "open" | "closes-soon" | "closed" | "unknown". */
export const stopStatus = (hours, when, plusMin = 0) => atArrival(hours, when, plusMin).state;

const clockFormat = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
/** "5 pm", "5:30 pm", in Boston. */
export const clockWords = date => clockFormat.format(date).replace(":00", "").replace(/\s?([AP])M$/, (_, x) => ` ${x.toLowerCase()}m`);

const meters = ([a, b], [c, d]) => {
  const r = Math.PI / 180, R = 6371e3;
  const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

/**
 * Minutes from setting off until you reach each stop: walking between them plus a stay at every stop before it. The stays
 * share what the walk's own length leaves after the walking, so the hours and the card's "about 90 min" tell one story.
 */
export function arrivalMinutes(stops, durationMin = null) {
  const legs = stops.map((stop, index) => index && stops[index - 1].point && stop.point
    ? Math.ceil(meters(stops[index - 1].point, stop.point) * DETOUR / SPEED_M_PER_MIN) : 0);
  const walking = legs.reduce((sum, leg) => sum + leg, 0);
  const stay = durationMin ? Math.max(VISIT_LEAST, Math.round((durationMin - walking) / stops.length)) : VISIT_MIN;
  let at = 0;
  return legs.map((leg, index) => at += index ? leg + stay : 0);
}

/** The whole walk, starting now: { status: "good" | "closes-soon" | "closed" | "unknown", stops: [status per stop], arrivals: [atArrival per stop], holiday }.
 * Worst known stop wins; a walk is "unknown" only when no stop has hours. */
export function walkAvailability(walk, when = new Date()) {
  const stops = walk?.stops ?? [];
  // a suggested walk brings its own minutes (arriveAt, lib/itinerary-data.mjs), the first stop's walk and each place's own stay in them
  const eta = walk?.arriveMin?.length === stops.length ? walk.arriveMin : arrivalMinutes(stops, walk?.durationMin);
  const arrivals = stops.map((stop, index) => atArrival(stop.hours, when, eta[index])), each = arrivals.map(item => item.state);
  const status = each.includes("closed") ? "closed" : each.includes("closes-soon") ? "closes-soon"
    : each.every(item => item === "unknown") ? "unknown" : "good";
  return { status, stops: each, arrivals, holiday: stops.length ? holidayFor(when, eta.at(-1)) : null };
}

/**
 * On the way to a stop, minutesAway from it: the one line worth saying about its hours, or null (open, or not known).
 * "listed" because hours change and nobody has checked the door.
 */
export function stopHoursLine(hours, now, minutesAway = 0) {
  const { state, openNow, closes } = atArrival(hours, now, minutesAway);
  if (state === "closed") return openNow ? `Its listed hours end at ${clockWords(closes)}, before you’d get there.` : "Closed right now, by its listed hours.";
  return state === "closes-soon" ? `Its listed hours end at ${clockWords(closes)}.` : null;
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
