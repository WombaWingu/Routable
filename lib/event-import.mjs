// Turning Ticketmaster's events and the hand-picked seed/events.json into rows for public.events.
// Used by scripts/import-events.mjs (nightly); kept pure so it can be tested without the network.

import { planWhen } from "./plan-day.mjs";

/** Our kind for Ticketmaster's first classification (segment + genre). */
export function kindOf(classifications) {
  const { segment, genre } = classifications?.[0] ?? {};
  if (genre?.name === "Comedy") return "comedy";
  if (genre?.name === "Fairs & Festivals") return "festival";
  return { Music: "music", Sports: "sports", "Arts & Theatre": "show" }[segment?.name] ?? "other";
}

// Called off, or put off to a day nobody knows yet: either way the date we have isn't the event's. "rescheduled" carries its new date.
const OFF = new Set(["canceled", "cancelled", "postponed"]);

/** A row from one Ticketmaster event, or null when it's called off or put off, has no date yet, or no venue location. */
export function fromTicketmaster(event) {
  const start = event.dates?.start ?? {}, end = event.dates?.end ?? {};
  if (OFF.has(event.dates?.status?.code) || start.dateTBA || start.dateTBD || !start.localDate) return null;
  const venue = event._embedded?.venues?.[0];
  if (!venue?.location) return null;
  const lat = Number(venue.location.latitude), lng = Number(venue.location.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const allDay = !start.dateTime || Boolean(start.timeTBA || start.noSpecificTime); // a placeholder time is no time
  const starts = allDay ? planWhen(start.localDate, 0, new Date()) : new Date(start.dateTime);
  // an end only when it's a real one: not "about", not a placeholder, and after the start
  const ends = !allDay && end.dateTime && !end.approximate && !end.noSpecificTime && new Date(end.dateTime) > starts ? new Date(end.dateTime) : null;
  const min = event.priceRanges?.find(range => Number.isFinite(range.min))?.min;
  return {
    source: "ticketmaster", source_id: event.id, name: String(event.name).slice(0, 120), kind: kindOf(event.classifications),
    starts_at: starts.toISOString(), ends_at: ends?.toISOString() ?? null, all_day: allDay, venue_name: venue.name ?? "Venue", point: [lat, lng], place_id: null,
    url: event.url ?? null, image_url: null, price_note: Number.isFinite(min) ? `From $${Math.round(min)}` : null,
  };
}

/** A row from one hand-picked event in seed/events.json; null for one marked cancelled or postponed. */
export function fromSeed(item) {
  if (OFF.has(item.status)) return null;
  return {
    source: "manual", source_id: item.id, name: item.name, kind: item.kind, starts_at: new Date(item.startsAt).toISOString(),
    ends_at: item.endsAt ? new Date(item.endsAt).toISOString() : null, all_day: Boolean(item.allDay), venue_name: item.venueName,
    point: item.point.map(Number), place_id: item.placeId ?? null, url: item.url ?? null, image_url: null, price_note: item.priceNote ?? null,
  };
}

// Ticketmaster refuses size * page at or past 1,000, so a busy month is fetched in windows of a few days.
export const PAGE_SIZE = 200;
export const MAX_PAGES = 5;
const stamp = ms => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z"); // the API rejects milliseconds

/** The next 30 days from `nowMs` as five 6-day windows: [{ start, end }] in Ticketmaster's time format. */
export function importWindows(nowMs) {
  return Array.from({ length: 5 }, (_, i) => ({ start: stamp(nowMs + i * 6 * 86_400_000), end: stamp(nowMs + (i + 1) * 6 * 86_400_000) }));
}
