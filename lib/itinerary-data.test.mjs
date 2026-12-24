// The app's places turned into the recommender's inputs, and its picks turned back into the walks "Walks from here" shows.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { atArrival, walkAvailability } from "./availability.mjs";
import { addToWalk, arriveAt, categoryOf, placesFrom, PLACEHOLDER_FACTS, limitsFrom, shutOnArrival, thirdStopsFor, walksFromStart, whatWouldHelp } from "./itinerary-data.mjs";
import { DEFAULTS } from "./itinerary.mjs";
import { PLACE_FACTS } from "./place-facts.mjs";
import { normalizeRoutePayload } from "./routes.mjs";
import { bestInsertIndex, buildSuggestData, withHours } from "./suggest-data.mjs";
import { walkMinutes } from "./suggest.mjs";
import { restoredWalk, sessionWalk } from "./walk-session.mjs";

const saturday2pm = new Date("2026-11-21T19:00:00Z");
const common = { name: "your location", point: [42.355, -71.0655] };
const daily = (from, to) => ({ periods: [0, 1, 2, 3, 4, 5, 6].map(day => ({ open: { day, hour: from, minute: 0 }, close: { day, hour: to, minute: 0 } })) });
const place = (placeId, primaryType, extra = {}) => ({ placeId, name: placeId, primaryType, lat: 42.356, lng: -71.066, hours: null, ...extra });
const data = buildSuggestData(normalizeRoutePayload(JSON.parse(readFileSync(new URL("../public/routes.json", import.meta.url), "utf8")), saturday2pm));

test("place types become the algorithm's kinds; one it has no kind for stays unknown, never guessed", () => {
  const kinds = { italian_restaurant: "restaurant", bakery: "cafe", cafe: "cafe", art_museum: "museum", art_gallery: "museum", city_park: "park",
    movie_theater: "theater", performing_arts_theater: "theater", amphitheatre: "theater", book_store: null, bar: null, church: null, hotel: null };
  for (const [type, kind] of Object.entries(kinds)) assert.equal(categoryOf(type), kind, type);
  assert.equal(categoryOf(null), null);
});

test("the placeholder numbers cover each kind in the table; the park and the neighborhood are the founder's own samples", () => {
  assert.deepEqual(Object.keys(PLACEHOLDER_FACTS).sort(), Object.keys(DEFAULTS.compatibility).sort());
  assert.deepEqual(PLACEHOLDER_FACTS.park, { architecture: 0.3, nature: 1, food: 0.1, culture: 0.5, cost: 0, visitTime: 30 });
  assert.deepEqual(PLACEHOLDER_FACTS.neighborhood, { architecture: 0.9, nature: 0.2, food: 1, culture: 0.8, cost: 30, visitTime: 45 });
});

test("distance is in miles from the start, and the place you start from isn't offered back", () => {
  const [far] = placesFrom({ point: [42.355, -71.066] }, [place("a", "park", { lat: 42.355 + 1609.344 / 111194.93 })], saturday2pm);
  assert.ok(Math.abs(far.distance - 1) < 0.001, String(far.distance));
  assert.deepEqual(placesFrom({ ...common, placeId: "a" }, [place("a", "park"), place("b", "park")], saturday2pm).map(item => item.id), ["b"]);
});

test("a place is worth considering if it's open for a whole visit at some point of the walk; unknown hours stay in", () => {
  const open = (hours, horizon = 120) => placesFrom({ point: [42.355, -71.066] }, [place("a", "cafe", { lat: 42.365, hours })], saturday2pm, new Map(), { horizon })[0].isOpen; // 19 minutes away, 30 there
  assert.equal(open(daily(9, 17)), true);
  assert.equal(open(daily(17, 22)), false, "opens at 5, an hour after the walk is over");
  assert.equal(open(daily(17, 22), 240), true, "on a longer walk it can be a later stop");
  assert.equal(open(daily(15, 22)), true, "opens at 3: a later stop");
  assert.equal(open({ periods: [{ open: { day: 6, hour: 9, minute: 0 }, close: { day: 6, hour: 14, minute: 45 } }] }), false, "open when you'd arrive, shut 4 minutes before you'd leave");
  assert.equal(open(null), true, "nobody knows its hours, and it isn't shut for that");
});

test("a park nobody listed hours for is offered in the daytime, never at midnight", () => {
  const park = when => placesFrom({ point: [42.355, -71.066] }, [place("a", "park")], new Date(when), new Map(), { horizon: 120 })[0].isOpen;
  assert.equal(park("2026-11-21T19:00:00Z"), true, "2 pm");
  assert.equal(park("2026-11-22T05:00:00Z"), false, "midnight");
});

test("our own facts about a place win over its type and the placeholders", () => {
  const facts = new Map([["pier", { category: "park", nature: 0.9, cost: 4 }], ["street", { category: "neighborhood", visitTime: 20 }], ["shop", { category: "shop", cost: 0 }]]);
  const [pier, street, shop, unknown] = placesFrom(common, [place("pier", "sports_school"), place("street", null), place("shop", "book_store"), place("unknown", "hotel")], saturday2pm, facts);
  assert.deepEqual([pier.category, pier.nature, pier.cost, pier.visitTime], ["park", 0.9, 4, 30]);
  assert.deepEqual([street.category, street.food, street.visitTime], ["neighborhood", 1, 20]);
  assert.deepEqual([shop.cost, shop.visitTime], [0, 45], "the stay the rest of the app assumes");
  assert.deepEqual(placesFrom(common, [place("gate", "park")], saturday2pm, new Map([["gate", null]])), [], "null: not somewhere to send a person");
  assert.deepEqual([unknown.category, unknown.cost], [null, undefined], "nothing known, so the filter leaves it out");
});

test("real walks from Boston Common: within every limit, no place twice, minutes that add up", () => {
  const walks = walksFromStart(common, data, saturday2pm);
  assert.equal(walks.length, 3);
  assert.equal(new Set(walks.map(walk => walk.stops.map(stop => stop.placeId).sort().join())).size, 3, "three different walks");
  for (const walk of walks) {
    const ids = walk.stops.map(stop => stop.placeId), legs = walk.stops.slice(1).reduce((sum, stop) => sum + stop.walkMin, 0);
    assert.ok(ids.length >= 2 && ids.length <= 5 && new Set(ids).size === ids.length);
    assert.equal(walk.stops[0].walkMin, walkMinutes(...common.point, walk.stops[0].lat, walk.stops[0].lng), "the first leg is from where you are");
    assert.equal(walk.walkMin, walk.stops[0].walkMin + legs);
    assert.ok(walk.durationMin <= 120 && walk.walkMin <= 60, `${walk.durationMin} min, ${walk.walkMin} on foot, counted from where you are`);
    for (const stop of walk.stops) assert.ok(stop.name && stop.group && Number.isFinite(stop.lat) && Number.isFinite(stop.lng));
  }
});

test("of two walks just as good, the one that starts nearer comes first", () => {
  const pair = (name, lat) => [place(`${name} cafe`, "cafe", { lat }), place(`${name} park`, "park", { lat: lat + 0.001 })];
  const [first] = walksFromStart(common, { places: [...pair("far", 42.369), ...pair("near", 42.357)] }, saturday2pm, { constraints: { maxStops: 2 } }); // the far pair is found first
  assert.deepEqual(first.stops.map(stop => stop.name).sort(), ["near cafe", "near park"]);
});

test("options reach the search: another taste, another walk; and nothing near means nothing offered", () => {
  const total = (preferences, key) => walksFromStart(common, data, saturday2pm, { preferences })[0].stops.reduce((sum, stop) => sum + PLACE_FACTS.get(stop.placeId)[key], 0);
  for (const key of ["nature", "food", "history", "shopping"]) assert.ok(total({ [key]: 1 }, key) > total({ architecture: 1 }, key), key);
  assert.deepEqual(walksFromStart({ point: [42, -72.5] }, data, saturday2pm), []);
  assert.deepEqual(walksFromStart(null, data), []);
  assert.deepEqual(walksFromStart(common, { places: [] }), []);
});

// ---------- what holds for every start, whatever you ask for ----------

const at = item => ({ name: item.name, placeId: item.placeId, point: [item.lat, item.lng] });
const named = name => { const found = data.places.find(item => item.name === name); assert.ok(found, name); return at(found); };
const WANTS = [{}, { today: { mood: "food", budget: 50, minutes: 180 } }, { saved: { likes: ["history", "nature"], walking: "short", pace: "slow" } },
  { saved: { walking: "long" }, today: { minutes: 240, budget: Infinity, company: "friends" } }, { today: { minutes: 60, budget: 0, company: "family" } }];
const saturday6pm = new Date("2026-11-21T23:00:00Z");

for (const [i, wants] of WANTS.entries()) test(`every place we have as a start: limits kept, nothing twice, open at its own arrival, three different walks (${JSON.stringify(wants)})`, () => {
  const { minutes = 120, budget = 20 } = wants.today ?? {}, walking = { short: 30, long: 90 }[wants.saved?.walking] ?? 60, leg = { short: 12, long: 40 }[wants.saved?.walking] ?? 20;
  let offered = 0;
  for (const [n, item] of data.places.entries()) {
    if (n % 3 !== i % 3) continue; // a third of the places for each set of wants: all of them across the five
    const when = n % 2 ? saturday2pm : saturday6pm, start = n % 4 < 2 ? { name: "your location", point: [item.lat, item.lng] } : at(item);
    const walks = walksFromStart(start, data, when, wants), from = `${item.name} ${when.toISOString()}`;
    offered += walks.length;
    for (const walk of walks) {
      const ids = walk.stops.map(stop => stop.placeId);
      assert.equal(new Set([...ids, start.placeId ?? "you"]).size, ids.length + 1, `${from}: a place twice, or where you started`);
      assert.ok(ids.every(id => PLACE_FACTS.get(id)), `${from}: somewhere not worth sending anyone`);
      if (!start.placeId) {
        assert.ok(walk.durationMin <= minutes && walk.cost <= budget && walk.walkMin <= walking, `${from}: ${walk.durationMin} min, $${walk.cost}, ${walk.walkMin} on foot`);
        assert.equal(walk.walkMin, walk.stops.reduce((sum, stop) => sum + stop.walkMin, 0), from);
      }
      for (const stop of walk.stops) {
        assert.ok(stop.walkMin <= leg, `${from}: ${stop.walkMin} min in one go`);
        const { hours } = data.places.find(place => place.placeId === stop.placeId), { visitTime } = PLACE_FACTS.get(stop.placeId), stay = { slow: 1.25, quick: 0.75 }[wants.saved?.pace] ?? 1;
        assert.notEqual(atArrival(hours, when, stop.arriveMin).state, "closed", `${from}: ${stop.name} is shut when you'd get there`);
        assert.notEqual(atArrival(hours, when, stop.arriveMin + Math.round(visitTime * stay / 5) * 5 - 1).state, "closed", `${from}: ${stop.name} shuts while you're there`);
        assert.equal(stop.status, atArrival(hours, when, stop.arriveMin).state, "and an unknown is called unknown");
      }
      assert.ok(walk.why && !/undefined|null|NaN|%|score/.test(walk.why), `${from}: ${walk.why}`);
      if (/open when you/.test(walk.why.toLowerCase())) assert.ok(walk.stops.every(stop => stop.status === "open"), `${from}: ${walk.why}`);
      if (/least walking/.test(walk.why.toLowerCase())) assert.ok(walks.every(other => other === walk || other.walkMin >= walk.walkMin + 5), from);
      if (/as you asked/.test(walk.why)) assert.ok(wants.today?.mood);
      if (/which you like/.test(walk.why)) assert.ok(wants.saved?.likes?.length);
    }
    for (const [a, one] of walks.entries()) for (const other of walks.slice(a + 1)) {
      const theirs = new Set(other.stops.map(stop => stop.placeId));
      assert.ok(one.stops.filter(stop => theirs.has(stop.placeId)).length <= 1, `${from}: two walks share more than one place`);
    }
  }
  assert.ok(offered > 30, `${offered} walks`);
});

test("the same question gets the same answer, whatever order the catalogue arrives in", () => {
  const backwards = { ...data, places: [...data.places].reverse() };
  for (const wants of WANTS) assert.deepEqual(walksFromStart(common, backwards, saturday2pm, wants), walksFromStart(common, data, saturday2pm, wants));
});

test("a place you start from is your first stop: its visit, its cost and the walks from it count", () => {
  const start = named("Museum of Fine Arts"), stay = PLACE_FACTS.get(start.placeId).visitTime;
  const walks = walksFromStart(start, data, saturday2pm);
  assert.ok(walks.length);
  for (const walk of walks) assert.ok(walk.durationMin > stay + walk.walkMin && walk.stops[0].arriveMin === stay + walk.stops[0].walkMin, "two hours at the museum first");
  assert.deepEqual(walksFromStart(start, data, saturday2pm, { today: { minutes: 120 } }), [], "a limit you set yourself doesn't stretch");
  const [after] = walksFromStart({ ...start, stay: 0 }, data, saturday2pm);
  assert.equal(after.stops[0].arriveMin, after.stops[0].walkMin, "after an event there, you leave at once");
});

test("family walks never stop at a bar", () => {
  const bars = new Set(data.places.filter(item => /bar|brewery|pub/.test(item.primaryType ?? "") && !/barber/.test(item.primaryType)).map(item => item.placeId));
  assert.ok(bars.size >= 2);
  for (const item of data.places.filter((_, n) => n % 4 === 0)) for (const walk of walksFromStart(at(item), data, saturday6pm, { today: { company: "family", budget: 50 } })) assert.ok(!walk.stops.some(stop => bars.has(stop.placeId)));
});

// ---------- two places known ----------

test("a third stop: three kinds, near the second, open when you get there, and never either of the two you chose", () => {
  const a = named("Boston Public Library"), b = named("Newbury Street"), picks = thirdStopsFor(a, b, data, saturday2pm);
  assert.equal(picks.length, 3);
  assert.equal(new Set(picks.map(pick => pick.kind)).size, 3);
  for (const pick of picks) {
    assert.ok(pick.walkMin <= 15 && ![a.placeId, b.placeId].includes(pick.placeId) && pick.status !== "closed");
    assert.equal(pick.etaMin, PLACE_FACTS.get(a.placeId).visitTime + PLACE_FACTS.get(b.placeId).visitTime + walkMinutes(...a.point, ...b.point) + pick.walkMin);
  }
  const fromHere = thirdStopsFor({ name: "your location", point: a.point }, b, data, saturday2pm);
  assert.equal(fromHere[0].etaMin, PLACE_FACTS.get(b.placeId).visitTime + walkMinutes(...a.point, ...b.point) + fromHere[0].walkMin, "where you are isn't a stop, so there's no stay");
});

test("the first stop changes which third stop is best, and a place Google found with no facts of ours still works", () => {
  const b = named("Newbury Street"), after = name => thirdStopsFor(named(name), b, data, saturday2pm).map(pick => pick.name).join();
  assert.notEqual(after("Boston Public Library"), after("Trident Booksellers & Cafe"), "after a café, another café isn’t the first idea");
  const stranger = { name: "Some new place", placeId: "ChIJ_not_in_our_catalogue", point: [42.3503, -71.081] };
  assert.equal(thirdStopsFor(stranger, b, data, saturday2pm).length, 3);
  assert.ok(walksFromStart(stranger, data, saturday2pm).length);
});

// ---------- several places known ----------

test("one more stop goes where the editor would put it, and never makes you miss one you chose", () => {
  const draft = [named("Boston Public Library"), named("Newbury Street"), named("Public Garden")], ideas = addToWalk(draft, data, saturday2pm);
  assert.equal(ideas.length, 4);
  for (const { place: idea, from, min, reason } of ideas) {
    const before = draft[bestInsertIndex(draft.map(stop => stop.point), [idea.lat, idea.lng]) - 1];
    assert.equal(from, before.name);
    assert.equal(min, walkMinutes(...before.point, idea.lat, idea.lng));
    assert.ok(reason.startsWith(`${min} min from ${from}`) && min <= 15 && !draft.some(stop => stop.placeId === idea.placeId));
  }
  assert.deepEqual(addToWalk([], data, saturday2pm), []);
  assert.deepEqual(addToWalk([{ name: "no point", point: [NaN, NaN] }], data, saturday2pm), []);
});

// ---------- when it doesn't fit ----------

test("nothing fits: the smallest change that would help, and only one that really does", () => {
  const start = named("Museum of Fine Arts"), today = { minutes: 60 };
  assert.deepEqual(walksFromStart(start, data, saturday2pm, { today }), []);
  const change = whatWouldHelp(start, data, saturday2pm, { today });
  assert.equal(change.limit, "minutes");
  assert.ok(walksFromStart(start, data, saturday2pm, { today: { ...today, minutes: change.value } }).length);
  assert.equal(whatWouldHelp({ point: [42, -72.5] }, data, saturday2pm), null, "nothing would: it says nothing");
  const market = named("Boston Public Market");
  assert.deepEqual(whatWouldHelp(market, data, saturday2pm, { today: { minutes: 60 } }), { limit: "minutes", value: 120 }, "the smallest change that does it");
  assert.deepEqual(whatWouldHelp(market, data, saturday2pm, { today: { minutes: 60, budget: 0 } }), { limit: "all" }, "no one change is enough");
});

test("a place you chose that's shut when you'd get there is named, kept, and one like it that's open is offered", () => {
  const hours = named("Mike's Pastry"), shutAt4 = { ...data, places: data.places.map(item => item.placeId === hours.placeId ? { ...item, hours: daily(8, 14) } : item) };
  const stops = [named("Old North Church"), hours], found = shutOnArrival(stops, stops[0], shutAt4, saturday2pm);
  assert.deepEqual([found.index, found.name], [1, "Mike's Pastry"]);
  assert.equal(PLACE_FACTS.get(found.instead.placeId).category, "cafe");
  assert.ok(found.instead.walkMin <= 15 && found.instead.placeId !== hours.placeId);
  assert.equal(shutOnArrival([named("Public Garden")], common, data, saturday2pm), null, "unknown hours are never called shut");
  assert.ok(thirdStopsFor(stops[0], hours, shutAt4, saturday2pm).length, "and it still counts as your second stop");
});

test("the limits said on screen are the ones walks are held to, stretched around a place you start at", () => {
  assert.deepEqual(limitsFrom([common], data, saturday2pm), { minutes: 120, budget: 20 });
  const museum = named("Museum of Fine Arts"), { minutes, budget } = limitsFrom([museum], data, saturday2pm);
  assert.equal(minutes, PLACE_FACTS.get(museum.placeId).visitTime + 75);
  for (const walk of walksFromStart(museum, data, saturday2pm)) assert.ok(walk.durationMin <= minutes && walk.cost <= budget);
  assert.deepEqual(limitsFrom([museum], data, saturday2pm, { today: { minutes: 180, budget: 0 } }), { minutes: 180, budget: 0 });
});

test("what to know first: shutting soon, then hours nobody listed; a street or a park has none to list", () => {
  const near = (id, category, hours) => place(id, category, { lat: 42.3555, lng: -71.066, hours });
  const check = (...places) => walksFromStart({ point: [42.355, -71.066] }, { places }, saturday2pm, { facts: new Map(), today: { minutes: 180, budget: 50 } })[0].check;
  assert.equal(check(near("Museum", "museum", null), near("Lawn", "park", null), near("Café", "cafe", { periods: [{ open: { day: 6, hour: 9, minute: 0 }, close: { day: 6, hour: 14, minute: 45 } }] })), "Café closes soon after you’d get there");
  assert.equal(check(near("Museum", "museum", null), near("Lawn", "park", null)), "Hours unknown at Museum");
  assert.equal(check(near("Café", "cafe", daily(9, 22)), near("Lawn", "park", null)), null);
  for (const start of data.places.slice(0, 30)) for (const { stops, check } of walksFromStart(at(start), data, saturday2pm)) if (check?.startsWith("Hours unknown at")) {
    const stop = stops.find(item => check.endsWith(item.name));
    assert.ok(stop.status === "unknown" && !["park", "neighborhood"].includes(PLACE_FACTS.get(stop.placeId).category), check);
  }
});

test("a suggestion's page says of each stop's hours what its card said, from every start, by day and by night, and after a reload", () => {
  let walks = 0;
  for (const when of [saturday2pm, saturday6pm, new Date("2026-12-27T02:15:00Z")]) for (const place of data.places.filter((_, i) => i % 3 === 0)) for (const start of [at(place), { name: "here", point: [place.lat + 0.004, place.lng] }]) {
    for (const suggested of walksFromStart(start, data, when)) {
      const stops = [...(start.placeId ? [start] : []), ...suggested.stops.map(stop => ({ placeId: stop.placeId, name: stop.name, point: [stop.lat, stop.lng] }))];
      const walk = { id: "preview:1", title: "x", stops, arriveMin: arriveAt(stops, start, data, when) }, own = -suggested.stops.length;
      for (const opened of [walk, restoredWalk(JSON.parse(JSON.stringify(sessionWalk(withHours(walk, data.places)))))])
        assert.deepEqual(walkAvailability(withHours(opened, data.places), when).stops.slice(own), suggested.stops.map(stop => stop.status), `${start.name}: ${stops.map(stop => stop.name)}`);
      walks++;
    }
  }
  assert.ok(walks > 300, `${walks} walks looked at`);
});

// docs/architecture/temporal-data.md, "Outdoors after dark". The option is off unless asked for, and off it's the old answer.
test("parks and the dark: when it may be entered and whether there's light to see it are two facts, and dark isn't closed", () => {
  const park = (when, extra = {}, outdoors = "light", lit) => placesFrom({ point: [42.355, -71.066] }, [place("a", "park", extra)], new Date(when), new Map(), { horizon: 120, outdoors, lit })[0].isOpen;
  const JANUARY_6PM = "2027-01-15T23:00:00Z", JUNE_730PM = "2026-06-20T23:30:00Z", MIDDAY = "2027-01-15T17:00:00Z", JUNE_1140PM = "2026-06-21T03:40:00Z";
  assert.equal(park(JANUARY_6PM, {}, null), true, "off: as before, a park without hours counts as open until 9 pm all year");
  assert.equal(park(JANUARY_6PM), false, "on: dark since five, so it isn't offered");
  assert.equal(park(JUNE_730PM), true, "a June evening: light until about nine");
  assert.equal(park(MIDDAY), true);
  assert.equal(park(JANUARY_6PM, { placeId: "harborwalk" }, "light", new Set(["harborwalk"])), true, "a lit waterfront someone has named as fine after dark");
  assert.equal(park(JUNE_1140PM, { entry: "city" }), false, "the city's parks close at 11:30 pm (boston.gov, Parks rules and regulations, 1(f))");
  assert.equal(park(JUNE_1140PM, { entry: "city" }, null), false, "off: as before");
  assert.equal(park("2026-06-20T21:00:00Z", { hours: daily(9, 16) }), false, "real hours win: shut at five in June, light or not");
  assert.equal(park(MIDDAY, { hours: daily(9, 16) }), true);
  const cafe = when => placesFrom({ point: [42.355, -71.066] }, [place("c", "cafe")], new Date(when), new Map(), { horizon: 120, outdoors: "light" })[0].isOpen;
  assert.equal(cafe(JANUARY_6PM), true, "unknown hours indoors stay unknown, and stay in");
});

test("a park someone chose stays in their walk after dark, and nothing is said about safety", () => {
  const evening = new Date("2027-01-15T23:00:00Z"), common = data.places.find(p => p.name === "Boston Common");
  const start = { placeId: common.placeId, name: common.name, point: [common.lat, common.lng] };
  const on = walksFromStart(start, data, evening, { outdoors: "light" }), off = walksFromStart(start, data, evening);
  assert.ok(on.length && off.length, "a walk from the park you picked, either way");
  for (const walk of on) assert.ok(!/safe|unsafe|danger/i.test(`${walk.why} ${walk.check ?? ""}`));
});

test("with the option off, every answer is the one before it existed", () => {
  for (const when of [new Date("2027-01-15T23:00:00Z"), new Date("2026-06-20T23:30:00Z"), saturday2pm]) {
    assert.deepEqual(walksFromStart(common, data, when, { outdoors: null }), walksFromStart(common, data, when));
    assert.deepEqual(placesFrom(common, data.places, when, PLACE_FACTS, { outdoors: undefined }), placesFrom(common, data.places, when));
  }
});
