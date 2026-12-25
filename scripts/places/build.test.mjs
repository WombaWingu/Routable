import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { chainOf, DOORS, founderChecked, hoursFrom, isStrip, openSource, Refusal, sameDoor, sharedKitchens, theirBuildings, wouldHurt } from "./build.mjs";
import { sameOwner, signName, words } from "./names.mjs";
import { inside, landFor, metres, pointFor } from "./geo.mjs";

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

test("a chain is a chain under whatever name its branch goes by; a local place that sounds like one isn't", () => {
  for (const name of ["Olive Garden", "Boloco Cleveland Circle", "Flour Bakery", "Tasty Burger", "Vivi Bubble Tea on Tremont", "丸作 One Zo", "Genji Sushi Bar", "Capital One Café", "Coco Bubble Tea", "Bbq Chicken", "The Bistro At The Courtyard Marriott"]) assert.ok(chainOf(name), name);
  for (const name of ["Coco Leaf", "BBQ Joint", "M&M Bbq", "Garlic 'n Lemons", "Happy Rice", "The Capital Bar", "Olive & Thyme", "Lucky Boston Chinese Restaurant", "Tiger Lily", "Cocobeet", "Wolf's Den", "Flourish Cafe", "Joe's Pizza", "Elephantine"]) assert.equal(chainOf(name), null, name);
});

test("a licence of somebody else at the same corner is nobody's witness", () => {
  assert.equal(sameOwner(words("Boloco Cleveland Circle"), words("The Circle")), 0);
  assert.equal(sameOwner(words("State Street Sushi"), words("Al's State Street Cafe")), 0);
  assert.ok(sameOwner(words("State Street Provisions"), words("STATE STREET PROVISIONS")), "the very same name still is");
});

test("the name on the sign: a branch in brackets goes, and nothing is cut in the middle", () => {
  assert.deepEqual(["James Hook & Co", "Gori & Co.", "Tea-Do (Boston Chinatown)", "Lakon Paris Patisserie (Brighton)", "Trillium Brewing Co.", "Noodles (Cold)"].map(signName),
    ["James Hook & Co", "Gori & Co.", "Tea-Do", "Lakon Paris Patisserie", "Trillium Brewing", "Noodles (Cold)"]);
});

test("a long thin park has no one point to meet at; a compact one has", () => {
  assert.deepEqual([[5918, 34], [8028, 78], [1983, 24], [860, 17]].map(size => isStrip(...size)), [true, true, true, true]);
  assert.deepEqual([[2225, 744], [640, 294], [199, 36], [727, 131]].map(size => isStrip(...size)), [false, false, false, false]);
});

test("two at one door: the one only a board licence knows waits when an inspector found the other there", () => {
  const at = (name, inspected, street = "150 Canal St") => ({ key: name, name, street, licence: inspected ? { address: street } : undefined, witnesses: [{}] });
  assert.deepEqual(sameDoor([at("Hurricane's", false), at("O'Reilly's", true), at("Elsewhere", false, "9 Canal St"), at("No door", false, "Faneuil Hall")]).map(([c, other]) => [c.name, other.name]), [["Hurricane's", "O'Reilly's"]]);
  assert.deepEqual(sameDoor([at("One", true), at("Two", true)]), [], "both inspected: two places");
});

test("a college's or a hospital's building is one that's mostly theirs, not an office tower with a desk of theirs in it", () => {
  const at = (street, ...what) => what.map((kind, i) => ({ street, name: `${kind} ${i}`, what: kind }));
  const known = theirBuildings([...at("1 Harbor Way", "college_university", "hospital", "cafe"), ...at("2 Tower St", "college_university", "college_university", ...Array(20).fill("office")), ...at("3 Pub St", "college_university", "bar", "bar"),
    { street: "4 Dorm St", name: "North Dining Hall", what: "cafeteria" }, ...at("4 Dorm St", ...Array(12).fill("dormitory"))]);
  assert.deepEqual([...known.keys()], ["1 harbor way", "4 dorm st"]);
});

test("a shared kitchen says so on most of its licences; a food hall with as many doesn't", () => {
  const at = (address, names) => names.map(name => ({ address, names: [name] })), many = (n, name) => Array.from({ length: n }, (_, i) => name(i));
  const known = sharedKitchens([...at("1 Kitchen St", [...many(9, i => `Bakes ${i} - Lower Level`), "Upstairs Cafe"]), ...at("2 Hall St", many(12, i => `Stall ${i}`)), ...at("3 Small St", many(3, i => `K-10${i}`)), ...at("196 Quincy St", many(8, i => `Maker ${i}`))]);
  assert.deepEqual([...known.keys()], ["1 kitchen st", "196 quincy st"], "the second is CommonWealth Kitchen, known by name");
});

test("a park's pin is on the ground: where its middle is a pond, the nearest spot with room to stand; with none, a person is asked", () => {
  const box = (w, s, e, n) => [[[w, s], [e, s], [e, n], [w, n], [w, s]]], park = [box(-71.1200, 42.3100, -71.1100, 42.3180)], pond = box(-71.1180, 42.3110, -71.1125, 42.3172);
  const middle = pointFor(park), there = landFor(park, [pond, pond]); // the water layer has some ponds twice
  assert.ok(inside(middle, [pond])); assert.ok(inside(there, park) && !inside(there, [pond]));
  assert.ok(metres(middle, there) < 330, "on the near shore, not the far end");
  assert.deepEqual(landFor(park, []), middle, "a dry middle stays where it was");
  assert.equal(landFor([pond], [pond]), null);
});

test("doors that aren't the street's: the ballpark's and the arena's, however the address is written", () => {
  const door = address => DOORS.find(([, test]) => test({ address, names: [] }))?.[0] ?? null;
  for (const address of ["4  JERSEY ST", "4 Jersey St", "Yawkey, 85 Brookline Ave"]) assert.match(door(address) ?? "", /ballpark/, address);
  for (const address of ["100  LEGENDS WA", "100 Legends Way", "150 Causeway St"]) assert.match(door(address) ?? "", /arena/, address);
  for (const address of ["130 Jersey St", "82 Lansdowne St", "50 Causeway St", ""]) assert.equal(door(address), null, address);
});

test("a name's capitals: initials, and an O' or a D'", () => {
  assert.equal(signName("M.j. O'connor's"), "M.J. O'Connor's");
  assert.equal(signName("D'angelo’s"), "D'Angelo’s");
  for (const name of ["J.J. Foley's Cafe", "Paddy O's", "Ned Devine's Irish Pub", "A.T. O'Keeffe's"]) assert.equal(signName(name), name);
});
