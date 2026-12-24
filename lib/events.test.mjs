import assert from "node:assert/strict";
import test from "node:test";
import { isStale, loadEvents, rowToEvent } from "./events.mjs";

const row = (over = {}) => ({ id: "u1", source: "ticketmaster", source_id: "G5v", name: "Bruins vs. Rangers", kind: "sports",
  starts_at: "2026-12-13T00:00:00+00:00", ends_at: null, all_day: false, venue_name: "TD Garden", point: [42.3662, -71.0621],
  place_id: null, url: "https://www.ticketmaster.com/event/G5v", image_url: null, price_note: "From $25", updated_at: "2026-12-12T09:02:00+00:00", ...over });

test("a row from the events table becomes an event the cards can show", () => {
  assert.deepEqual(rowToEvent(row()), { id: "u1", source: "ticketmaster", name: "Bruins vs. Rangers", kind: "sports",
    startsAt: "2026-12-13T00:00:00.000Z", endsAt: null, allDay: false, venueName: "TD Garden", point: [42.3662, -71.0621],
    placeId: null, url: "https://www.ticketmaster.com/event/G5v", priceNote: "From $25", checkedAt: "2026-12-12T09:02:00.000Z" });
  const fair = rowToEvent(row({ source: "manual", kind: "festival", all_day: true, ends_at: "2026-12-13T03:00:00+00:00", url: null }));
  assert.equal(fair.source, "manual");
  assert.equal(fair.allDay, true);
  assert.equal(fair.endsAt, "2026-12-13T03:00:00.000Z");
  assert.equal(fair.url, null);
});

test("loading a day asks for events starting between that Boston midnight and the next", async () => {
  const asked = [];
  const query = { select: () => query, gte: (col, v) => (asked.push(["gte", col, v]), query),
    lt: (col, v) => (asked.push(["lt", col, v]), query), order: () => Promise.resolve({ data: [row()], error: null }) };
  const events = await loadEvents({ from: table => (asked.push(table), query) }, "2026-12-12");
  assert.deepEqual(asked, ["events", ["gte", "starts_at", "2026-12-12T05:00:00.000Z"], ["lt", "starts_at", "2026-12-13T05:00:00.000Z"]]);
  assert.equal(events[0].name, "Bruins vs. Rangers");
});

test("a Ticketmaster event nobody has confirmed for two days may have been called off since: it isn't listed", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  assert.equal(isStale(rowToEvent(row({ updated_at: "2026-12-13T09:02:00Z" })), now), false, "yesterday morning's import: one missed night is no reason");
  assert.equal(isStale(rowToEvent(row({ updated_at: "2026-12-12T09:02:00Z" })), now), true);
  assert.equal(isStale(rowToEvent(row({ source: "manual", updated_at: "2026-11-01T09:00:00Z" })), now), false, "a hand-picked one is ours to take down");
  assert.equal(isStale({ source: "mine", startsAt: "2026-12-15T00:00:00Z" }, now), false);
});
