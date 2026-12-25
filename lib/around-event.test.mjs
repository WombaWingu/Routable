// A walk that gets you to a door on time: the founder's search, asked backwards from where you have to be. Every place and event here is invented.
import assert from "node:assert/strict";
import test from "node:test";
import { eventNews, planBefore } from "./around-event.mjs";
import { BUFFER_MIN, canPlanBefore } from "./my-events.mjs";
import { atArrival } from "./availability.mjs";
import { calculateCompatibilityScore, calculateScore, DEFAULTS } from "./itinerary.mjs";
import { placesFrom, walkingTime, walksUntil } from "./itinerary-data.mjs";
import { ourId } from "./open-places.mjs";

const door = { name: "The Lantern Theater", point: [42.3521, -71.0636] }, by = new Date("2027-01-23T00:15:00Z"); // Friday 7:15 pm in Boston
const daily = (open, close) => ({ periods: [0, 1, 2, 3, 4, 5, 6].map(d => ({ open: { day: d, hour: Math.floor(open), minute: open % 1 * 60 }, close: { day: close >= 24 ? (d + 1) % 7 : d, hour: Math.floor(close) % 24, minute: close % 1 * 60 } })) });
const TYPES = ["restaurant", "cafe", "museum", "park", "art_gallery", "book_store"];
const at = (north, east) => ({ lat: door.point[0] + north / 111_195, lng: door.point[1] + east / 82_300 });
const place = (placeId, primaryType, north, east, more = {}) => ({ placeId, name: placeId, primaryType, ...at(north, east), hours: null, ...more });
const random = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const clock = iso => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

test("you're at the door when you said: the walk is timed back from there, the last leg counted", () => {
  const data = { places: [place("table", "restaurant", 300, 0, { hours: daily(17, 22) }), place("prints", "art_gallery", 500, 200, { hours: daily(11, 20) })] };
  const [walk] = walksUntil(door, by, data, { facts: new Map(), today: { budget: 60, minutes: 180 } });
  assert.deepEqual(walk.stops.map(stop => stop.name), ["prints", "table"], "dinner last, beside the door");
  assert.equal(Date.parse(walk.leaveAt) + walk.durationMin * 60_000, by.getTime());
  assert.equal(walk.toEnd, walkingTime(data.places[0], { lat: door.point[0], lng: door.point[1] }));
  assert.equal(walk.stops[0].arriveMin, 0, "it starts at the first stop: nobody asked where you'd come from");
  for (const stop of walk.stops) assert.equal(stop.status, "open");
});

test("the table is turned round with the walk: what it says of a café, then a museum is what counts", () => {
  const facts = new Map([["museum", { category: "museum", cost: 0, visitTime: 30 }], ["dinner", { category: "restaurant", cost: 0, visitTime: 30 }]]), data = { places: [place("museum", "museum", 200, 0), place("dinner", "restaurant", -200, 0)] };
  const order = compatibility => walksUntil(door, by, data, { facts, compatibility })[0].stops.map(stop => stop.name).join();
  assert.equal(order({ museum: { restaurant: 1 }, restaurant: { museum: -1 } }), "museum,dinner");
  assert.equal(order({ museum: { restaurant: -1 }, restaurant: { museum: 1 } }), "dinner,museum");
});

test("hours are kept at each stop's own time, though the search runs backwards: nobody is sent to a place that opens later or has shut", () => {
  const data = { places: [place("opens at six", "restaurant", 100, 0, { hours: daily(18, 23) }), place("shuts at five", "art_gallery", 150, 0, { hours: daily(10, 17) }), place("open", "book_store", 120, 80, { hours: daily(10, 21) })] };
  for (const walk of walksUntil(door, by, data, { facts: new Map(), today: { minutes: 240, budget: 60 } })) for (const stop of walk.stops) {
    assert.notEqual(stop.status, "closed", `${stop.name} at ${clock(Date.parse(walk.leaveAt) + stop.arriveMin * 60_000)}`);
    assert.notEqual(stop.name, "shuts at five", "it would have to be before five, three hours before anything else");
  }
});

test("never before now, never without room for a stop, and one good stop is an answer", () => {
  const data = { places: [place("bar snack", "cafe", 100, 0, { hours: daily(8, 23) }), place("dinner", "restaurant", 200, 0, { hours: daily(17, 23) })] }, soon = minutes => ({ facts: new Map(), earliest: new Date(by.getTime() - minutes * 60_000), today: { budget: 60, minutes: 180 } });
  assert.deepEqual(walksUntil(door, by, data, soon(20)), []);
  assert.deepEqual(walksUntil(door, by, data, soon(-30)), [], "it has begun");
  const [short] = walksUntil(door, by, data, soon(45));
  assert.deepEqual(short.stops.map(stop => stop.name), ["bar snack"]);
  assert.ok(Date.parse(short.leaveAt) >= by.getTime() - 45 * 60_000);
});

test("300 made-up evenings: as good as the best of every order tried forwards, every limit kept, everyone on time", () => {
  const rand = random(31), { lambda, mu } = DEFAULTS;
  let compared = 0;
  for (let i = 0; i < 300; i++) {
    const places = Array.from({ length: 2 + Math.floor(rand() * 5) }, (_, n) => place(`p${n}`, TYPES[Math.floor(rand() * TYPES.length)], (rand() - .5) * 1600, (rand() - .5) * 1600, { hours: rand() < .3 ? null : daily(Math.floor(rand() * 20), 17 + Math.floor(rand() * 9)) }));
    const facts = new Map(places.map(({ placeId, primaryType }) => [placeId, { category: { restaurant: "restaurant", cafe: "cafe", museum: "museum", park: "park", art_gallery: "museum", book_store: "neighborhood" }[primaryType], architecture: rand(), nature: rand(), food: rand(), culture: rand(), cost: Math.floor(rand() * 25), visitTime: 5 * (2 + Math.floor(rand() * 10)) }]));
    const today = { minutes: 60 + Math.floor(rand() * 180), budget: Math.floor(rand() * 60) }, [found] = walksUntil(door, by, { places }, { facts, today, limit: 1 });
    const known = placesFrom(door, places, by, facts).map(item => ({ ...item, hours: places.find(p => p.placeId === item.id).hours })), maxStops = Math.min(5, Math.max(2, Math.round(today.minutes / 45)));
    let best = -Infinity;
    const explore = path => {
      if (path.length) {
        const legs = path.map((stop, n) => n < path.length - 1 ? walkingTime(stop, path[n + 1]) : stop.fromStart), walking = legs.reduce((sum, leg) => sum + leg, 0), total = walking + path.reduce((sum, stop) => sum + stop.visitTime, 0), cost = path.reduce((sum, stop) => sum + stop.cost, 0);
        let minute = 0; const leaves = new Date(by.getTime() - total * 60_000);
        const open = path.every((stop, n) => { const here = minute; minute += stop.visitTime + legs[n]; return !stop.hours || [here, here + stop.visitTime - 1].every(m => atArrival(stop.hours, leaves, m).state !== "closed"); });
        if (total <= today.minutes && cost <= today.budget && walking <= 60 && legs.every(leg => leg <= 20) && open) best = Math.max(best, path.reduce((sum, stop, n) => sum + calculateScore(stop, DEFAULTS.preferences) + (n ? lambda * calculateCompatibilityScore(path[n - 1], stop, DEFAULTS.compatibility) : 0) - mu * legs[n] / 60, 0));
      }
      if (path.length < maxStops) for (const next of known) if (!path.includes(next)) explore([...path, next]);
    };
    explore([]);
    if (best === -Infinity) { assert.equal(found, undefined, `evening ${i}`); continue; }
    assert.ok(found && Math.abs(found.score - best) < 1e-9, `evening ${i}: ${found?.score} against ${best}`);
    assert.ok(found.durationMin <= today.minutes && found.cost <= today.budget && found.stops.every(stop => stop.status !== "closed"));
    compared += 1;
  }
  assert.ok(compared > 200, String(compared));
});

const event = { id: "e1", source: "manual", name: "Made-up Quartet", kind: "music", startsAt: "2027-01-23T00:30:00.000Z", endsAt: null, allDay: false, venueName: "The Lantern Theater", point: door.point, placeId: null, url: null, priceNote: null };
const now = new Date("2027-01-22T19:00:00Z"), data = { places: [place("table", "restaurant", 300, 0, { hours: daily(17, 22) }), place("prints", "art_gallery", 500, 200, { hours: daily(11, 20) }), place("noodles", "restaurant", -250, 100, { hours: daily(11, 23) })] };

test("before an event: at the door a quarter of an hour early unless you say otherwise, and the event is the last stop, fixed", () => {
  const plans = planBefore(event, data, { now, wants: { facts: new Map(), today: { budget: 60, minutes: 180 } } });
  assert.equal(BUFFER_MIN, 15);
  assert.ok(plans.length > 0);
  for (const plan of plans) {
    assert.equal(clock(plan.thereAt), "7:15 PM");
    assert.ok(Date.parse(plan.leaveAt) >= now.getTime() && Date.parse(plan.leaveAt) + plan.durationMin * 60_000 <= Date.parse(plan.thereAt));
    assert.equal(Date.parse(plan.leaveAt) % 300_000, 0, `nobody sets off at ${clock(plan.leaveAt)}`);
    assert.deepEqual(plan.event, { id: "e1", source: "manual", name: "Made-up Quartet", startsAt: event.startsAt, venueName: "The Lantern Theater" });
  }
  const [relaxed] = planBefore(event, data, { now, buffer: 45, wants: { facts: new Map(), today: { budget: 60, minutes: 180 } } });
  assert.equal(clock(relaxed.thereAt), "6:45 PM");
});

test("nobody is told to be at the first stop this very minute: there's time to get there, however late you look", () => {
  let offered = 0;
  for (let minutes = 60; minutes <= 300; minutes += 7) {
    const looked = new Date(Date.parse(event.startsAt) - minutes * 60_000);
    for (const plan of planBefore(event, data, { now: looked, wants: { facts: new Map(), today: { budget: 60, minutes: 180 } } })) { offered += 1; assert.ok(Date.parse(plan.leaveAt) >= looked.getTime() + 10 * 60_000, `${clock(plan.leaveAt)} when it was ${clock(looked)}`); }
  }
  assert.ok(offered > 20, String(offered));
});

test("only an event with a time, that hasn't begun and leaves room for something, can be planned towards", () => {
  assert.equal(canPlanBefore(event, now), true);
  assert.equal(canPlanBefore({ ...event, allDay: true }, now), false);
  assert.equal(canPlanBefore({ ...event, kind: "festival" }, now), false, "nobody has to be at a festival by its first minute");
  assert.equal(canPlanBefore(event, new Date("2027-01-23T00:00:00Z")), false, "half an hour from now");
  assert.equal(canPlanBefore(event, new Date("2027-01-23T02:00:00Z")), false);
});

test("a plan kept for an event notices when it has moved or gone, and never changes itself", () => {
  const kept = { id: "e1", source: "ticketmaster", name: "Made-up Quartet", startsAt: event.startsAt, venueName: "The Lantern Theater" }, there = { ...event, source: "ticketmaster" };
  assert.equal(eventNews(kept, [there], now), null);
  assert.equal(eventNews(kept, null, now), null, "not loaded: nothing is said that isn't known");
  assert.deepEqual(eventNews(kept, [{ ...there, startsAt: "2027-01-23T01:00:00.000Z" }], now), { kind: "moved", say: "Made-up Quartet now starts at 8:00 pm, not 7:30 pm." });
  assert.deepEqual(eventNews(kept, [{ ...there, venueName: "Harbor Hall" }], now), { kind: "moved", say: "Made-up Quartet is at Harbor Hall now, not The Lantern Theater." });
  assert.deepEqual(eventNews(kept, [], now), { kind: "gone", say: "Made-up Quartet isn’t listed any more. It may be off or on another day, so check before you go." });
  assert.deepEqual(eventNews(kept, [{ ...there, checkedAt: "2027-01-19T14:00:00Z", startsAt: "2027-01-23T01:00:00.000Z" }], now), { kind: "unsure", say: "We last checked Made-up Quartet on January 19. Make sure it’s still on before you go." }, "what an old import says is no news either");
  assert.equal(eventNews(kept, [], new Date("2027-01-23T05:00:00Z")), null, "it's over");
});

test("our own list is searched too where our places are few, by the same rules", () => {
  const list = [["restaurant", 200, 0], ["library", 300, 100], ["bakery", -200, 50], ["park", -300, -100], ["book_store", 100, -250]].map(([type, north, east], n) => ({ ...place(ourId(n + 1), type, north, east), name: `${type} ${n}`, kind: type, say: type, trust: "checked", access: "walk-in", needsEvent: false, vague: false, usual: null,
    facts: { food: .5, culture: .5, nature: .2, cost: 10, visitTime: 30 }, guess: [] })), open = { places: list, byId: new Map(list.map(item => [item.placeId, item])), own: new Map() };
  const plans = planBefore(event, { places: [] }, { now, list: open, level: "checked", wants: {} });
  assert.equal(plans.length, 3);
  assert.ok(plans.every(plan => plan.fromList && /We don’t know the hours at/.test(plan.check)));
  assert.deepEqual(planBefore(event, { places: [] }, { now, list: open, level: "off", wants: {} }), []);
});
