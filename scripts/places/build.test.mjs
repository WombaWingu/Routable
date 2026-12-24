import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { founderChecked, hoursFrom, openSource, Refusal, wouldHurt } from "./build.mjs";

test("a raw file comes in only if sources.json names it, under a licence we may keep and change, with its checksum", () => {
  const raw = mkdtempSync(join(tmpdir(), "places-")), body = "[]", sha256 = createHash("sha256").update(body).digest("hex");
  for (const name of ["inspections.json", "murals.json", "osm.json"]) writeFileSync(join(raw, name), body);
  const sources = { "inspections.json": { licence: "PDDL 1.0 (public domain), as data.boston.gov states for it", sha256 },
    "murals.json": { licence: "none stated", sha256 }, "osm.json": { licence: "ODbL 1.0", sha256 } };
  assert.equal(String(openSource(raw, sources, "inspections.json")), "[]");
  assert.throws(() => openSource(raw, sources, "murals.json"), Refusal, "the city's layers that state no licence stay out");
  assert.throws(() => openSource(raw, sources, "osm.json"), Refusal, "OpenStreetMap's licence would follow the list");
  assert.throws(() => openSource(raw, sources, "photos.json"), /isn't named in sources.json/);
  assert.throws(() => openSource(raw, { "inspections.json": { ...sources["inspections.json"], sha256: "0".repeat(64) } }, "inspections.json"), /checksum/);
});

test("a list that would empty a neighborhood or lose more than 5% of its places isn't used", () => {
  const last = { places: Array.from({ length: 100 }, (_, i) => [i + 1, "Made-up", 42.3, -71.06, "bakery", i < 3 ? "Mattapan" : "Dorchester", "confirmed", 0]) };
  const all = last.places.map(row => [row[0], row[5]]);
  assert.equal(wouldHurt(last, all), null);
  assert.equal(wouldHurt(last, all.slice(0, 95)), null, "five of a hundred may go");
  assert.match(wouldHurt(last, all.slice(0, 94)), /6 of the last list's 100/);
  assert.match(wouldHurt(last, all.slice(3)), /Mattapan would have no place left/);
  assert.equal(wouldHurt(last, [...all, [101, "Hyde Park"]]), null, "new places are no harm");
});

test("hours as a page lists them become Google's way of writing a week, and a closed day is no day", () => {
  const { periods } = hoursFrom("Mon 10-18; Tue 12-20; Wed 9:30-17; Sun closed");
  assert.deepEqual(hoursFrom("Fri 9-26").periods, [{ open: { day: 5, hour: 9, minute: 0 }, close: { day: 6, hour: 2, minute: 0 } }], "until 2 am is the next morning");
  assert.deepEqual(periods, [{ open: { day: 1, hour: 10, minute: 0 }, close: { day: 1, hour: 18, minute: 0 } }, { open: { day: 2, hour: 12, minute: 0 }, close: { day: 2, hour: 20, minute: 0 } },
    { open: { day: 3, hour: 9, minute: 30 }, close: { day: 3, hour: 17, minute: 0 } }]);
});

test("the founder's checks are read from the ✓ on their rows, also a row on two lines, and nothing else", () => {
  const text = `  "ChIJa": ["cafe", 3, 0, 10, 4, 1, 4, 1, 8, 8, 20], // Made-up Pastry ✓\n  "ChIJb": ["park", 1, 2, 3, 4, 5, 6, 7, 8, 0, 20], // Made-up Park\n  "EhLong":\n    ["neighborhood", 8, 1, 6, 4, 1, 6, 8, 7, 0, 30],  // Made-up Street ✓\n// A ✓ is the founder's`;
  assert.deepEqual([...founderChecked(text)], ["ChIJa", "EhLong"]);
});

test("the founder's 38 checked places are all found in lib/place-facts.mjs", async () => {
  const { readFileSync } = await import("node:fs");
  assert.ok(founderChecked(readFileSync(new URL("../../lib/place-facts.mjs", import.meta.url), "utf8")).size >= 38);
});

test("what a page says, for the list's day: the season's hours, and the closures still to come", async () => {
  const { pagedFacts } = await import("./build.mjs");
  const info = { seasons: [["11-01", "04-14", "Sun 10-16:15"], ["04-15", "10-31", "Sun 10-17:15"]], closures: [["2026-12-21", "2027-01-01"], ["2026-11-01", "2026-11-02"]] };
  const winter = pagedFacts(info, "https://example.org", "2026-12-24"), summer = pagedFacts(info, "https://example.org", "2027-06-01");
  assert.deepEqual([winter.hours.periods[0].close, summer.hours.periods[0].close], [{ day: 0, hour: 16, minute: 15 }, { day: 0, hour: 17, minute: 15 }], "winter's hours in winter, across the new year too");
  assert.deepEqual(winter.closed, [["2026-12-21", "2027-01-01"]], "a closure that's over is no closure");
  assert.equal(summer.closed, undefined);
  assert.deepEqual(pagedFacts({ hours: "Mon 9-17" }, "u", "2026-12-24").hoursBy, "u");
});
