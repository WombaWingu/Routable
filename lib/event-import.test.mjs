import assert from "node:assert/strict";
import test from "node:test";
import { fromSeed, fromTicketmaster, kindOf } from "./event-import.mjs";

const cls = (segment, genre = "Other") => [{ segment: { name: segment }, genre: { name: genre } }];

test("an event's kind comes from Ticketmaster's segment and genre", () => {
  assert.equal(kindOf(cls("Music", "Rock")), "music");
  assert.equal(kindOf(cls("Arts & Theatre", "Comedy")), "comedy");
  assert.equal(kindOf(cls("Sports", "Hockey")), "sports");
  assert.equal(kindOf(cls("Arts & Theatre", "Theatre")), "show");
  assert.equal(kindOf(cls("Miscellaneous", "Fairs & Festivals")), "festival");
  assert.equal(kindOf(cls("Film")), "other");
  assert.equal(kindOf(undefined), "other");
});

const tm = (over = {}) => ({
  id: "G5v", name: "Bruins vs. Rangers", url: "https://www.ticketmaster.com/event/G5v",
  dates: { start: { localDate: "2026-12-12", dateTime: "2026-12-13T00:00:00Z" } },
  classifications: cls("Sports", "Hockey"),
  priceRanges: [{ min: 25, max: 300 }],
  _embedded: { venues: [{ name: "TD Garden", location: { latitude: "42.3662", longitude: "-71.0621" } }] },
  ...over,
});

test("a Ticketmaster event becomes a row; ones without a date or a place are skipped", () => {
  assert.deepEqual(fromTicketmaster(tm()), {
    source: "ticketmaster", source_id: "G5v", name: "Bruins vs. Rangers", kind: "sports",
    starts_at: "2026-12-13T00:00:00.000Z", ends_at: null, all_day: false, venue_name: "TD Garden",
    point: [42.3662, -71.0621], place_id: null, url: "https://www.ticketmaster.com/event/G5v", image_url: null,
    price_note: "From $25",
  });
  assert.equal(fromTicketmaster(tm({ dates: { start: { localDate: "2026-12-12", dateTBA: true } } })), null);
  assert.equal(fromTicketmaster(tm({ dates: { start: {} } })), null);
  const tba = fromTicketmaster(tm({ dates: { start: { localDate: "2026-12-12", timeTBA: true } } }));
  assert.equal(tba.all_day, true);
  assert.equal(tba.starts_at, "2026-12-12T05:00:00.000Z"); // midnight in Boston
  assert.equal(fromTicketmaster(tm({ _embedded: { venues: [{ name: "Somewhere" }] } })), null);
  assert.equal(fromTicketmaster(tm({ priceRanges: undefined })).price_note, null);
});

test("a hand-picked event becomes a manual row keyed by its slug", () => {
  const row = fromSeed({ id: "first-night-2026", name: "First Night", kind: "festival", startsAt: "2026-12-31T17:00:00.000Z",
    allDay: true, venueName: "Copley Square", point: [42.3499, -71.0773], url: "https://example.org" });
  assert.equal(row.source, "manual");
  assert.equal(row.source_id, "first-night-2026");
  assert.equal(row.all_day, true);
  assert.equal(row.ends_at, null);
  assert.equal(row.price_note, null);
  assert.deepEqual(row.point, [42.3499, -71.0773]);
});
