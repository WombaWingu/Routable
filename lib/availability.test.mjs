import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { arrivalMinutes, atArrival, closedLast, clockWords, mostlyClosed, openWindows, stopHoursLine, stopStatus, walkAvailability } from "./availability.mjs";
import { normalizeRoutePayload } from "./routes.mjs";
import { buildSuggestData, thirdStops } from "./suggest-data.mjs";

const daily = (open, close) => ({ periods: [0, 1, 2, 3, 4, 5, 6].map(day => ({ open: { day, hour: open, minute: 0 }, close: { day, hour: close, minute: 0 } })) });
const at = (hour, minute = 0) => new Date(Date.UTC(2026, 10, 21, hour + 5, minute)); // Saturday, Boston time (EST)

test("a stop is open, closes soon, closed, or unknown — never closed for missing hours", () => {
  const shop = daily(9, 17);
  assert.equal(stopStatus(shop, at(12)), "open");
  assert.equal(stopStatus(shop, at(16, 30)), "closes-soon");
  assert.equal(stopStatus(shop, at(18)), "closed");
  assert.equal(stopStatus(shop, at(8), 90), "open", "checked at arrival, not now");
  assert.equal(stopStatus(null, at(3)), "unknown");
  assert.equal(stopStatus({ periods: [] }, at(3)), "unknown");
});

test("a walk takes its worst known stop; all-unknown stays unknown", () => {
  const stop = (hours, point) => ({ hours, point });
  const near = [42.36, -71.06], next = [42.361, -71.06];
  assert.equal(walkAvailability({ stops: [stop(daily(9, 22), near), stop(null, next)] }, at(12)).status, "good");
  assert.equal(walkAvailability({ stops: [stop(daily(9, 22), near), stop(daily(9, 13), next)] }, at(12)).status, "closes-soon",
    "second stop is reached after a 45-minute stay");
  assert.equal(walkAvailability({ stops: [stop(daily(9, 12), near), stop(null, next)] }, at(13)).status, "closed");
  assert.equal(walkAvailability({ stops: [stop(null, near), stop(null, next)] }, at(13)).status, "unknown");
  assert.deepEqual(arrivalMinutes([stop(null, near), stop(null, near)]), [0, 45]);
});

test("at arrival: open, open later, shuts before you get there, shuts soon after, shut, unknown are six different answers", () => {
  const shop = daily(9, 17), said = (when, plus = 0, hours = shop) => { const { state, openNow, closes } = atArrival(hours, when, plus); return [state, openNow, closes && clockWords(closes)]; };
  assert.deepEqual(said(at(12), 30), ["open", true, "5 pm"]);
  assert.deepEqual(said(at(8), 90), ["open", false, "5 pm"], "shut now, open by the time you're there");
  assert.deepEqual(said(at(16, 40), 30), ["closed", true, "5 pm"], "open now, shuts before you arrive: the time is the one it shuts at");
  assert.deepEqual(said(at(16), 30), ["closes-soon", true, "5 pm"]);
  assert.deepEqual(said(at(18), 30), ["closed", false, null]);
  assert.deepEqual(said(at(12), 30, null), ["unknown", null, null]);
  assert.deepEqual(said(at(12), 30, { periods: [{ open: { day: 0, hour: 0, minute: 0 } }] }), ["open", true, null], "always open has no closing time");
});

test("at arrival, across midnight: the closing time is the next morning's, and days that meet at midnight are one", () => {
  const bar = daily(20, 2); // 8 pm to 2 am, as Google writes it: the close is on the next day
  bar.periods.forEach(period => { period.close.day = (period.close.day + 1) % 7; });
  const late = atArrival(bar, at(23, 30), 60); // Saturday 11:30 pm, there at 12:30 am
  assert.deepEqual([late.state, late.openNow, clockWords(late.closes)], ["open", true, "2 am"]);
  assert.equal(late.closes.toISOString(), "2026-11-22T07:00:00.000Z");
  assert.equal(atArrival(bar, at(23, 30), 180).state, "closed");
  const split = { periods: [{ open: { day: 6, hour: 9, minute: 0 }, close: { day: 0, hour: 0, minute: 0 } }, { open: { day: 0, hour: 0, minute: 0 }, close: { day: 0, hour: 3, minute: 0 } }] };
  assert.equal(clockWords(atArrival(split, at(22)).closes), "3 am"); // Saturday night into Sunday, over the week's end
});

test("on the way: a line only when the next stop's listed hours are a problem", () => {
  const shop = daily(9, 17);
  assert.equal(stopHoursLine(shop, at(12), 10), null);
  assert.equal(stopHoursLine(null, at(3), 10), null, "unknown is never a warning");
  assert.equal(stopHoursLine(shop, at(16, 30), 10), "Its listed hours end at 5 pm.");
  assert.equal(stopHoursLine(shop, at(16, 55), 12), "Its listed hours end at 5 pm, before you’d get there.");
  assert.equal(stopHoursLine(shop, at(18), 5), "Closed right now, by its listed hours.");
});

test("a holiday is named with the walk, also one it runs into after midnight", () => {
  const stop = { hours: daily(9, 23), point: null }, christmas = new Date("2026-12-25T17:00:00Z"), eve = new Date("2026-12-31T04:30:00Z"); // Dec 30, 11:30 pm
  assert.equal(walkAvailability({ stops: [stop] }, christmas).holiday, "Christmas");
  assert.equal(walkAvailability({ stops: [stop] }, at(12)).holiday, null);
  assert.equal(walkAvailability({ stops: [stop, stop] }, eve).holiday, "New Year's Eve");
});

test("arrivals fit the walk's own length: nobody is said to reach the last stop after the walk is over", async () => {
  const walks = normalizeRoutePayload(JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8")));
  for (const walk of walks) {
    const eta = arrivalMinutes(walk.stops, walk.durationMin);
    assert.ok(eta.every((minutes, index) => index === 0 ? minutes === 0 : minutes > eta[index - 1]), walk.title);
  }
  const near = [42.36, -71.06], stops = [{ point: near }, { point: near }, { point: near }];
  assert.deepEqual(arrivalMinutes(stops), [0, 45, 90], "no length known: 45 minutes at each");
  assert.deepEqual(arrivalMinutes(stops, 60), [0, 20, 40]);
  assert.deepEqual(arrivalMinutes(stops, 270), [0, 90, 180], "a museum day stays longer");
  assert.deepEqual(arrivalMinutes(stops, 12), [0, 10, 20], "never under ten minutes a stop");
});

test("third stops: the same B ranks differently after a different A", async () => {
  const walks = normalizeRoutePayload(JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8")));
  const data = buildSuggestData(walks);
  const when = at(14);
  const anchor = place => ({ placeId: place.placeId, name: place.name, point: [place.lat, place.lng] });
  // find a B with neighbours of several kinds, and two A's of different kinds
  const kinds = new Map();
  for (const place of data.places) if (place.primaryType) kinds.set(place.placeId, place);
  let result = null;
  for (const b of data.places) {
    const others = data.places.filter(p => p.placeId !== b.placeId && p.primaryType);
    const sweet = others.find(p => /bakery|pastry|dessert|ice_cream|cafe/.test(p.primaryType));
    const park = others.find(p => /park|garden/.test(p.primaryType));
    if (!sweet || !park) continue;
    const afterSweet = thirdStops(anchor(sweet), anchor(b), data, { when });
    const afterPark = thirdStops(anchor(park), anchor(b), data, { when });
    if (afterSweet.length === 3 && afterPark.length === 3 && afterSweet[0].placeId !== afterPark[0].placeId) { result = { afterSweet, afterPark, b }; break; }
  }
  assert.ok(result, "some B gets a different first pick after a bakery than after a park");
  for (const pick of [...result.afterSweet, ...result.afterPark]) {
    assert.notEqual(pick.placeId, result.b.placeId);
    assert.notEqual(pick.status, "closed");
    assert.ok(pick.walkMin <= 15);
    assert.match(pick.reason, /·/);
  }
  assert.equal(new Set(result.afterSweet.map(pick => pick.kind)).size, 3, "three different kinds of stop");
});

test("build from here chains nearby places on foot, varying the kind, never the start", async () => {
  const { chainNearby } = await import("./suggest-data.mjs");
  const start = { placeId: "s", point: [42.30, -71.06] };
  const places = [
    { placeId: "s", icon: "cafe", point: [42.3001, -71.06] },
    { placeId: "a", icon: "cafe", point: [42.3010, -71.06] },
    { placeId: "b", icon: "cafe", point: [42.3015, -71.06] },
    { placeId: "c", icon: "park", point: [42.3020, -71.06] },
    { placeId: "far", icon: "bar", point: [42.40, -71.06] },
  ];
  assert.deepEqual(chainNearby(start, places).map(place => place.placeId), ["a", "c", "b"]);
  assert.deepEqual(chainNearby(start, places.slice(4)), [], "nothing within walking distance: no walk");
});

test("walks you can do now come before closed ones, keeping the order otherwise", () => {
  const status = { a: "closed", b: "good", c: "unknown", d: "closed", e: "closes-soon" };
  const walks = ["a", "b", "c", "d", "e"].map(id => ({ id }));
  assert.deepEqual(closedLast(walks, id => status[id]).map(walk => walk.id), ["b", "c", "e", "a", "d"]);
  assert.equal(mostlyClosed(walks, id => status[id]), false, "2 of 5 closed: say it per card");
  assert.equal(mostlyClosed(walks, () => "closed"), true);
  assert.equal(mostlyClosed(walks.slice(0, 2), () => "closed"), false, "a short list says it per card");
});

test("labels name the picked day", async () => {
  const { availabilityLabel } = await import("./availability.mjs");
  assert.equal(availabilityLabel("good", null), "Good now");
  assert.equal(availabilityLabel("good", "2026-12-12"), "Good on Sat");
  assert.equal(availabilityLabel("closes-soon", "2026-12-12"), "Closes soon on Sat");
  assert.equal(availabilityLabel("closed", "2026-12-12"), "A stop is closed on Sat");
  assert.equal(availabilityLabel("closed", null), "A stop is closed");
  assert.equal(availabilityLabel("unknown", "2026-12-12"), "Hours unknown");
});

test("hours say when they were checked, and nothing when that's unknown", async () => {
  const { hoursCheckedNote } = await import("./availability.mjs");
  assert.equal(hoursCheckedNote("2026-11-20"), "Hours checked Nov 20");
  assert.equal(hoursCheckedNote(null), null);
});

test("overnight hours: open Saturday 8pm until 2am is open at 1am Sunday and closed at 3am", () => {
  const late = { periods: [{ open: { day: 6, hour: 20, minute: 0 }, close: { day: 0, hour: 2, minute: 0 } }] };
  // Boston is UTC-5 in December: 06:00Z = 1am, 08:00Z = 3am
  assert.notEqual(stopStatus(late, new Date("2026-12-20T06:00:00Z")), "closed");
  assert.equal(stopStatus(late, new Date("2026-12-20T08:00:00Z")), "closed");
  assert.equal(stopStatus({}, new Date("2026-12-20T08:00:00Z")), "unknown"); // no hours is never "closed"
});

// P3-2 (re-check of pass 3): Freedom Trail Lite's "Boston Common" stop carried the Visitor Information Center's hours
// (08:30-16:45), so the flagship walk said Boston Common was closed every evening and early morning. A park stop has
// the park's hours: City of Boston parks rules, section 1(f), no entering or staying in a park 11:30 p.m.-6:00 a.m.
test("every stop called Boston Common has the park's hours, 06:00-23:30", async () => {
  const walks = normalizeRoutePayload(JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8")));
  const common = walks.flatMap(walk => walk.stops.filter(stop => stop.name === "Boston Common").map(stop => [walk.id, stop]));
  assert.ok(common.length >= 2);
  for (const [id, stop] of common) {
    assert.equal(stopStatus(stop.hours, at(6, 30)), "open", `${id} at 06:30`);
    assert.equal(stopStatus(stop.hours, at(21)), "open", `${id} at 21:00`);
    assert.equal(stopStatus(stop.hours, at(23, 45)), "closed", `${id} at 23:45`);
  }
});

// M1 (re-check of pass 4): the holiday walk's "Boston Common Holiday Tree" kept the visitor centre's hours on the same
// place as Freedom Trail Lite's Boston Common, which had the park's: 8c26be8 compared stop names, not places. One place,
// one set of hours, across every walk.
test("one place id never carries two different sets of hours", async () => {
  const { plans } = JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8"));
  const seen = new Map();
  for (const plan of plans) for (const stop of plan.stops ?? []) {
    if (!stop.placeId || !stop.hours) continue;
    const hours = JSON.stringify(stop.hours.periods ?? []);
    const first = seen.get(stop.placeId);
    if (!first) seen.set(stop.placeId, { hours, where: `${plan.slug}: ${stop.name}` });
    else assert.equal(hours, first.hours, `${plan.slug}: ${stop.name} and ${first.where} are the same place with different hours`);
  }
});

test("open windows say the same as asking at each minute, for every place we have and through a whole day", async () => {
  const walks = normalizeRoutePayload(JSON.parse(await readFile(new URL("../public/routes.json", import.meta.url), "utf8")), new Date("2026-12-22T19:00:00Z"));
  const timetables = buildSuggestData(walks).places.map(place => place.hours).filter(Boolean);
  assert.ok(timetables.length > 80);
  for (const when of ["2026-12-19T19:00:00Z", "2026-12-20T04:30:00Z", "2026-12-21T11:00:00Z"].map(at => new Date(at))) for (const hours of timetables) {
    const windows = openWindows(hours, when);
    for (let min = 0; min < 1440; min += 11) {
      assert.equal(windows.some(([from, to]) => from <= min && min < to), stopStatus(hours, when, min) !== "closed", `${when.toISOString()} +${min} ${JSON.stringify(hours.periods.slice(0, 2))}`);
    }
  }
});

test("open windows: unknown hours are null, never closed; always open has no end; two openings in a day stay two", () => {
  const saturdayNoon = new Date("2026-11-21T17:00:00Z");
  const at = (open, close) => ({ open: { day: 6, hour: open, minute: 0 }, close: { day: 6, hour: close, minute: 0 } });
  assert.equal(openWindows(null, saturdayNoon), null);
  assert.equal(openWindows({ periods: [] }, saturdayNoon), null);
  assert.deepEqual(openWindows({ periods: [{ open: { day: 0, hour: 0, minute: 0 } }] }, saturdayNoon), [[-Infinity, Infinity]]);
  assert.deepEqual(openWindows({ periods: [at(11, 14), at(17, 22)] }, saturdayNoon), [[-60, 120], [300, 600]]);
  assert.deepEqual(openWindows({ periods: [at(8, 11)] }, saturdayNoon), [], "known, and shut for the rest of the day");
});

test("sunset in Boston, by arithmetic: a January evening is dark before five, a June one light past eight", async () => {
  const { sunTimes } = await import("./availability.mjs");
  const near = (date, iso, minutes = 5) => assert.ok(Math.abs(date - new Date(iso)) <= minutes * 60_000, `${date.toISOString()} vs ${iso}`);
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

test("when there's light to see a place by, as windows the recommender reads: today's and tomorrow's", async () => {
  const { lightWindows } = await import("./availability.mjs");
  const [today, tomorrow] = lightWindows(new Date("2027-01-15T22:30:00Z"), 2880); // 5:30 pm: dusk was a few minutes ago
  assert.ok(today[1] < 0 && today[1] > -30, "today's light ended minutes before");
  assert.ok(tomorrow[0] > 12 * 60 && tomorrow[1] - tomorrow[0] > 9 * 60, "tomorrow's starts around 6:40 am and lasts ten hours");
});
