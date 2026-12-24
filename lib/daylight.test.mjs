// Outdoors after dark: the sun's arithmetic, the city's parks rule, and what the founder's algorithm is given with the switch on and off.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { lightWindows, outdoorWindows, sunTimes } from "./daylight.mjs";
import { parksByDaylight, placesFrom, walksFromStart } from "./itinerary-data.mjs";
import { normalizeRoutePayload } from "./routes.mjs";
import { buildSuggestData } from "./suggest-data.mjs";

const daily = (from, to) => ({ periods: [0, 1, 2, 3, 4, 5, 6].map(day => ({ open: { day, hour: from, minute: 0 }, close: { day, hour: to, minute: 0 } })) });
const near = (date, iso, minutes = 5) => assert.ok(Math.abs(date - new Date(iso)) <= minutes * 60_000, `${date.toISOString()} vs ${iso}`);
const JANUARY_6PM = "2027-01-15T23:00:00Z", JUNE_730PM = "2026-06-20T23:30:00Z", MIDDAY = "2027-01-15T17:00:00Z", JUNE_1140PM = "2026-06-21T03:40:00Z";
const switched = (on, run, lit) => { parksByDaylight(on && outdoorWindows, { lit }); try { return run(); } finally { parksByDaylight(null); } };
const open = (when, kind, extra = {}) => placesFrom({ point: [42.355, -71.066] }, [{ placeId: "a", name: "a", primaryType: kind, lat: 42.356, lng: -71.066, hours: null, ...extra }], new Date(when), new Map(), { horizon: 120 })[0].isOpen;

test("sunset in Boston, by arithmetic: a January evening is dark before five, a June one light past eight", () => {
  const january = sunTimes(new Date("2027-01-15T17:00:00Z")), june = sunTimes(new Date("2026-06-20T16:00:00Z")), december = sunTimes(new Date("2026-12-21T17:00:00Z"));
  near(january.sunset, "2027-01-15T21:36:00Z"); // 4:36 pm
  near(june.sunset, "2026-06-21T00:25:00Z");    // 8:25 pm
  near(december.sunset, "2026-12-21T21:15:00Z"); // 4:15 pm
  near(june.sunrise, "2026-06-20T09:08:00Z");   // 5:08 am
  for (const day of [january, june, december]) {
    assert.ok(day.dusk - day.sunset >= 25 * 60_000 && day.dusk - day.sunset <= 40 * 60_000, "civil dusk, the sun six degrees down, half an hour or so after sunset");
    assert.ok(day.sunrise - day.dawn >= 25 * 60_000 && day.sunrise - day.dawn <= 40 * 60_000);
  }
});

test("light as windows the recommender reads: today's has just ended at 5:30 on a January evening, tomorrow's is ten hours long", () => {
  const [today, tomorrow] = lightWindows(new Date("2027-01-15T22:30:00Z"), 2880);
  assert.ok(today[1] < 0 && today[1] > -30);
  assert.ok(tomorrow[0] > 12 * 60 && tomorrow[1] - tomorrow[0] > 9 * 60);
});

test("parks and the dark: when it may be entered and whether there's light to see it are two facts, and dark isn't closed", () => {
  assert.equal(open(JANUARY_6PM, "park"), true, "off: as before, a park without hours counts as open until 9 pm all year");
  assert.equal(switched(true, () => open(JANUARY_6PM, "park")), false, "on: dark since five, so it isn't offered");
  assert.equal(switched(true, () => open(JUNE_730PM, "park")), true, "a June evening: light until about nine");
  assert.equal(switched(true, () => open(MIDDAY, "park")), true);
  assert.equal(switched(true, () => open(JANUARY_6PM, "park"), ["a"]), true, "a lit waterfront someone has named as fine after dark");
  assert.equal(switched(true, () => open(JUNE_1140PM, "park", { entry: "city" })), false, "the city's parks close at 11:30 pm (boston.gov, Parks rules and regulations, 1(f))");
  assert.equal(switched(true, () => open("2026-06-20T21:00:00Z", "park", { hours: daily(9, 16) })), false, "real hours win: shut at five in June, light or not");
  assert.equal(switched(true, () => open(MIDDAY, "park", { hours: daily(9, 16) })), true);
  assert.equal(switched(true, () => open(JANUARY_6PM, "cafe")), true, "unknown hours indoors stay unknown, and stay in");
  assert.equal(open("2026-11-21T23:30:00Z", "cafe", { usual: daily(7, 17) }), false, "our list's usual hours for its kind rule a stop out at 6:30 pm, switch or no switch");
  assert.equal(open("2026-11-21T19:00:00Z", "cafe", { usual: daily(7, 17), hours: daily(17, 23) }), false, "real hours before usual ones");
});

test("a park someone chose stays in their walk after dark, and nothing is said about safety", () => {
  const evening = new Date(JANUARY_6PM), data = buildSuggestData(normalizeRoutePayload(JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url), "utf8")), evening));
  const common = data.places.find(p => p.name === "Boston Common"), start = { placeId: common.placeId, name: common.name, point: [common.lat, common.lng] };
  const on = switched(true, () => walksFromStart(start, data, evening)), off = walksFromStart(start, data, evening);
  assert.ok(on.length && off.length, "a walk from the park you picked, either way");
  for (const walk of on) assert.ok(!/safe|unsafe|danger/i.test(`${walk.why} ${walk.check ?? ""}`));
  assert.deepEqual(switched(false, () => walksFromStart(start, data, evening)), off, "off is the answer before the switch existed");
});
