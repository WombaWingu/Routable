// Something before an event: a walk that ends at its door in time (walksUntil in lib/itinerary-data.mjs), and what a plan kept for an
// event has to say when the event changes. The event never moves and nothing is ever booked. Pure: whoever calls says what time it is.
import { isStale } from "./events.mjs";
import { BUFFER_MIN, eventTimeLabel } from "./my-events.mjs";
import { untilMore } from "./more-walks.mjs";

const SOON = 10; // minutes to get to the first stop: nobody is there this very minute
// Nobody is told 5:28: five minutes earlier rather than later, but not before they could be there.
const setOff = (iso, first) => { const at = Math.floor(Date.parse(iso) / 300_000) * 300_000; return at < first.getTime() ? iso : new Date(at).toISOString(); };

/** What a walk keeps of its event: enough to say what it's for, and to notice when it moves. */
const keptOf = ({ id, source, name, startsAt, venueName }) => ({ id, source, name, startsAt, venueName });

/**
 * Up to three walks before an event: walksUntil's, and { event, thereAt: when you'd be at the door }. leaveAt is when you'd be at the first stop:
 * where you'd come from isn't known. buffer: minutes before it starts. wants: { saved, today, facts… } as everywhere; list and level: our own list of places (lib/more-walks.mjs).
 */
export function planBefore(event, data, { now, buffer = BUFFER_MIN, wants = {}, list = null, level = "off", policies }) {
  const by = new Date(Date.parse(event.startsAt) - buffer * 60_000), first = new Date(now.getTime() + SOON * 60_000);
  return untilMore({ name: event.venueName, point: event.point, placeId: event.placeId ?? undefined }, by, data, { ...wants, earliest: first }, list, level, policies)
    .map(walk => ({ ...walk, leaveAt: setOff(walk.leaveAt, first), thereAt: by.toISOString(), event: keptOf(event) }));
}

/**
 * What's new about the event a plan was kept for: { kind: "moved" | "gone" | "unsure", say }, or null. The plan itself is left as it is: you decide.
 * kept: the walk's `event`. events: that day's, as they are now; null while they aren't loaded, and then nothing is said.
 */
export function eventNews(kept, events, now) {
  if (!kept || !events || Date.parse(kept.startsAt) < now.getTime()) return null;
  const event = events.find(item => item.id === kept.id), at = item => eventTimeLabel({ startsAt: item.startsAt });
  if (!event) return { kind: "gone", say: `${kept.name} isn’t listed any more. It may be off or on another day, so check before you go.` };
  if (isStale(event, now)) return { kind: "unsure", say: `We last checked ${kept.name} on ${new Date(event.checkedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" })}. Make sure it’s still on before you go.` };
  if (Date.parse(event.startsAt) !== Date.parse(kept.startsAt)) return { kind: "moved", say: `${kept.name} now starts at ${at(event)}, not ${at(kept)}.` };
  return event.venueName === kept.venueName ? null : { kind: "moved", say: `${kept.name} is at ${event.venueName} now, not ${kept.venueName}.` };
}
