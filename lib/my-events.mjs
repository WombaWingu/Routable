// Events, whatever their source (your own, Ticketmaster, hand-picked), in one shape:
// { id, source: "mine" | "ticketmaster" | "manual", name, kind, startsAt (ISO), endsAt (ISO | null), allDay, venueName,
//   point: [lat, lng], placeId, url, priceNote }
// Your own events live in the profile (`myEvents`): in this browser, and for an account also in its profile_state row,
// synced with the rest of the profile (lib/profile-sync.mjs). A guest's never leave the browser.

import { bostonDayKey, planWhen } from "./plan-day.mjs";
import { bostonClock } from "./suggest.mjs";

/** Where the Add your event sheet says the event is kept: true for accounts and guests alike. */
export const eventKeptLine = account => account ? "Kept in your account, so it’s on every phone you sign in on." : "Kept in this browser only.";

export const KINDS = ["show", "music", "comedy", "sports", "festival", "other"];
const SHOW_MIN = 120; // no end time: a show, game or gig is over about two hours after it starts

/** When the event is over, for planning what comes after: its end, else start + 2 h, else (all day) when you set off. */
export function eventEnd(event, when) {
  if (event.endsAt) return new Date(event.endsAt);
  if (event.allDay || event.kind === "festival") return when;
  return new Date(Date.parse(event.startsAt) + SHOW_MIN * 60_000);
}

/** 11 pm to 5 am in Boston: most places are shut. */
export function lateNight(date) {
  const { hour } = bostonClock(date);
  return hour >= 23 || hour < 5;
}

/** That Boston day's events: all-day ones first, then soonest first. */
export function eventsOnDay(events, dayKey) {
  return events.filter(event => bostonDayKey(new Date(event.startsAt)) === dayKey)
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

/** A new event of your own. Throws with a message to show when something's missing. An end before the start is the next day. */
export function makeMyEvent({ name, place, dayKey, startMin, endMin = null }, now) {
  const title = String(name ?? "").trim();
  if (!title) throw new Error("Give your event a name.");
  if (title.length > 120) throw new Error("Keep the name under 120 characters.");
  if (!place?.point) throw new Error("Pick where it is.");
  if (!dayKey || !Number.isFinite(startMin)) throw new Error("Pick a day and a time.");
  const endsAt = Number.isFinite(endMin)
    ? planWhen(dayKey, endMin + (endMin <= startMin ? 1440 : 0), now).toISOString() : null;
  return { id: globalThis.crypto.randomUUID(), source: "mine", name: title, kind: "other",
    startsAt: planWhen(dayKey, startMin, now).toISOString(), endsAt, allDay: false,
    venueName: place.name, point: place.point.map(Number), placeId: place.placeId ?? null, url: null, priceNote: null };
}

const valid = event => event && typeof event === "object" && event.source === "mine" && typeof event.id === "string"
  && typeof event.name === "string" && event.name.length >= 1 && event.name.length <= 120 && KINDS.includes(event.kind)
  && Number.isFinite(Date.parse(event.startsAt)) && (event.endsAt == null || Number.isFinite(Date.parse(event.endsAt)))
  && Array.isArray(event.point) && event.point.length === 2
  && event.point.every(Number.isFinite);

/** Your saved events as loaded: malformed ones dropped, and any whose day is before today. */
export function cleanMyEvents(list, now) {
  if (!Array.isArray(list)) return [];
  const today = bostonDayKey(now);
  return list.filter(event => valid(event) && bostonDayKey(new Date(event.startsAt)) >= today);
}

const clockFormat = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
const clockOf = iso => clockFormat.format(new Date(iso)).replace(/\s?([AP])M$/, (_, x) => ` ${x.toLowerCase()}m`);

/** "8:00 pm", "8:00 pm to 1:00 am" or "All day", in Boston time. */
export function eventTimeLabel(event) {
  if (event.allDay) return "All day";
  return event.endsAt ? `${clockOf(event.startsAt)} to ${clockOf(event.endsAt)}` : clockOf(event.startsAt);
}

/** How the stops after an event are introduced. */
export const afterWord = event => event.kind === "sports" ? "After the game" : event.kind === "festival" ? "After the festival" : "After the show";

/** When to judge a walk's hours: a walk suggested after an event carries that event's end, until it's over; others use the picked time. */
export const walkWhen = (walk, when) => walk?.afterEventAt && new Date(walk.afterEventAt) > when ? new Date(walk.afterEventAt) : when;

// ---------- something before it (lib/around-event.mjs) ----------
export const BUFFER_MIN = 15; // at the door this long before it starts, unless you say otherwise
export const BUFFERS = Object.freeze([0, 15, 30, 45]);
const LEAST = 45; // minutes there must still be for a stop and the walk from it

/** Whether there's something to plan towards: it has a time of its own, and there's still room before it. A festival has no first minute to be there by. */
export const canPlanBefore = (event, now) => !event.allDay && event.kind !== "festival" && Date.parse(event.startsAt) - now.getTime() >= (LEAST + BUFFER_MIN) * 60_000;
