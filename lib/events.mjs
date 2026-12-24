// The city's events (Ticketmaster and hand-picked) from public.events, in the same shape as your own events.

import { planWhen } from "./plan-day.mjs";

const iso = value => value ? new Date(value).toISOString() : null;

/** One events-table row as an event for the cards. */
export function rowToEvent(row) {
  return { id: row.id, source: row.source, name: row.name, kind: row.kind, startsAt: iso(row.starts_at), endsAt: iso(row.ends_at),
    allDay: Boolean(row.all_day), venueName: row.venue_name, point: row.point.map(Number), placeId: row.place_id ?? null,
    url: row.url ?? null, priceNote: row.price_note ?? null, checkedAt: iso(row.updated_at) };
}

/**
 * Whether what we have of an event is too old to go by. Ticketmaster's are confirmed every night (scripts/import-events.mjs); when that
 * stops, nobody tells us what's been called off, so after two days they aren't listed. checkedAt: when we last had word of it.
 */
export const isStale = ({ source, checkedAt }, now) => source === "ticketmaster" && now.getTime() - Date.parse(checkedAt) > 48 * 3_600_000;

/** Events starting on that Boston day (all-day ones start at its midnight). Throws on a failed load. */
export async function loadEvents(client, dayKey) {
  const now = new Date();
  const { data, error } = await client.from("events")
    .select("id, source, name, kind, starts_at, ends_at, all_day, venue_name, point, place_id, url, price_note, updated_at")
    .gte("starts_at", planWhen(dayKey, 0, now).toISOString())
    .lt("starts_at", planWhen(dayKey, 1440, now).toISOString())
    .order("starts_at");
  if (error) throw error;
  return data.map(rowToEvent);
}
