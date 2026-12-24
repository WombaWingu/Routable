// Something before an event: a walk that ends at its door in time (walksUntil in lib/itinerary-data.mjs), and what a plan kept for an
// event has to say when the event changes. The event never moves and nothing is ever booked. Pure: whoever calls says what time it is.
import { eventTimeLabel } from "./my-events.mjs";
import { untilMore } from "./more-walks.mjs";

export const BUFFER_MIN = 15; // at the door this long before it starts, unless you say otherwise
export const BUFFERS = Object.freeze([0, 15, 30, 45]);
const LEAST = 45; // minutes there must still be for a stop and the walk from it

/** Whether there's something to plan towards: it has a time of its own, and there's still room before it. A festival has no first minute to be there by. */
export const canPlanBefore = (event, now) => !event.allDay && event.kind !== "festival" && Date.parse(event.startsAt) - now.getTime() >= (LEAST + BUFFER_MIN) * 60_000;

// Nobody sets off at 5:28: five minutes earlier rather than later, but not before now.
const setOff = (iso, now) => { const at = Math.floor(Date.parse(iso) / 300_000) * 300_000; return at < now.getTime() ? iso : new Date(at).toISOString(); };

/** What a walk keeps of its event: enough to say what it's for, and to notice when it moves. */
const keptOf = ({ id, source, name, startsAt, venueName }) => ({ id, source, name, startsAt, venueName });

/**
 * Up to three walks before an event: walksUntil's, and { event, thereAt: when you'd be at the door }. buffer: minutes before it starts. now: nobody
 * sets off before it. wants: { saved, today, facts… } as everywhere; list and level: our own list of places (lib/more-walks.mjs).
 */
export function planBefore(event, data, { now, buffer = BUFFER_MIN, wants = {}, list = null, level = "off", policies }) {
  const by = new Date(Date.parse(event.startsAt) - buffer * 60_000);
  return untilMore({ name: event.venueName, point: event.point, placeId: event.placeId ?? undefined }, by, data, { ...wants, earliest: now }, list, level, policies)
    .map(walk => ({ ...walk, leaveAt: setOff(walk.leaveAt, now), thereAt: by.toISOString(), event: keptOf(event) }));
}

/**
 * What's new about the event a plan was kept for: { kind: "moved" | "gone", say }, or null. The plan itself is left as it is: you decide.
 * kept: the walk's `event`. events: that day's, as they are now; null while they aren't loaded, and then nothing is said.
 */
export function eventNews(kept, events, now) {
  if (!kept || !events || Date.parse(kept.startsAt) < now.getTime()) return null;
  const event = events.find(item => item.id === kept.id), at = item => eventTimeLabel({ startsAt: item.startsAt });
  if (!event) return { kind: "gone", say: `${kept.name} isn’t listed any more. It may be off or on another day, so check before you go.` };
  if (Date.parse(event.startsAt) !== Date.parse(kept.startsAt)) return { kind: "moved", say: `${kept.name} now starts at ${at(event)}, not ${at(kept)}.` };
  return event.venueName === kept.venueName ? null : { kind: "moved", say: `${kept.name} is at ${event.venueName} now, not ${kept.venueName}.` };
}
