// The city's events (Ticketmaster and hand-picked) from public.events, in the same shape as your own events.

import { planWhen } from "./plan-day.mjs";

const iso = value => value ? new Date(value).toISOString() : null;

/** One events-table row as an event for the cards. */
export function rowToEvent(row) {
  return { id: row.id, source: row.source, name: row.name, kind: row.kind, startsAt: iso(row.starts_at), endsAt: iso(row.ends_at),
    allDay: Boolean(row.all_day), venueName: row.venue_name, point: row.point.map(Number), placeId: row.place_id ?? null,
    url: row.url ?? null, priceNote: row.price_note ?? null };
}

/** Events starting on that Boston day (all-day ones start at its midnight). Throws on a failed load. */
export async function loadEvents(client, dayKey) {
  const now = new Date();
  const { data, error } = await client.from("events")
    .select("id, source, name, kind, starts_at, ends_at, all_day, venue_name, point, place_id, url, price_note")
    .gte("starts_at", planWhen(dayKey, 0, now).toISOString())
    .lt("starts_at", planWhen(dayKey, 1440, now).toISOString())
    .order("starts_at");
  if (error) throw error;
  return data.map(rowToEvent);
}
