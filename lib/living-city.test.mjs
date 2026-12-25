// Your Boston as lights: which places have one, where the map opens, and what's said of them. Every person and walk here is made up.
import assert from "node:assert/strict";
import test from "node:test";
import { arrivalWords, byArea, EDGE, NAMES, onMap, opening, photosAt, resting, script, sinceDay, timesAt } from "./living-city.mjs";

const visit = (id, more = {}) => ({ id, walkId: `walk-${id}`, title: `Walk ${id}`, day: "2027-01-09", part: "evening", byHand: false, early: false, ...more });
const place = (name, point, area = "Back Bay", visits = [visit("a")]) => ({ key: name, name, point, area, kind: "park", visits });
const garden = place("Little Fern Garden", [42.3514, -71.0713]), wharf = place("Tidewater Wharf", [42.3520, -71.0410], "Seaport"), kitchen = place("Aunt Rosa’s kitchen", null, null);
const phone = { w: 390, h: 440 }, across = view => view.m * phone.w;
const sees = (view, { at: [x, y] }) => Math.abs(x - view.x) < phone.w / 2 * view.m && Math.abs(y - view.y) < phone.h / 2 * view.m;

test("a place has a light where our own list says it is, in metres from the drawing's middle; without a spot it's only in the list", () => {
  const [a, b] = onMap([garden, kitchen]);
  assert.deepEqual(a.at.map(Math.round), [-107, 400]);
  assert.equal(b.at, null);
});

test("Davis Square, Revere Beach and the far end of Hyde Park are on the drawing; Plymouth isn't, so it's in the list and never on bare ground", () => {
  for (const point of [[42.3978, -71.1238], [42.4235, -70.9839], [42.2319, -71.1278]]) assert.ok(onMap([place("There", point)])[0].at, String(point));
  assert.equal(onMap([place("Plymouth", [41.9584, -70.6673])])[0].at, null);
});

test("before any walk the map opens on the river, the old city and the harbor", () => {
  const view = opening([], phone);
  assert.equal(Math.round(across(view)), 4300);
  assert.ok(view.away === 0 && ["Downtown", "North End", "Back Bay", "Seaport"].every(name => sees(view, NAMES.hoods.find(one => one.name === name))));
});

test("a first walk opens at street level: 650 m across, or as wide as it is, all of it in sight and never a smudge in the middle", () => {
  const short = onMap([garden, place("Lindenrow Green", [42.3497, -71.0755])]), long = onMap([garden, place("Glassworks Hall", [42.3436, -71.0905])]);
  const near = opening(short, phone), wide = opening(long, phone), share = (view, places) => (Math.max(...places.map(({ at }) => at[0])) - Math.min(...places.map(({ at }) => at[0]))) / view.m / phone.w;
  assert.equal(Math.round(across(opening(onMap([garden]), phone))), 650);
  assert.ok(across(near) >= 650 && across(near) < 750 && short.every(one => sees(near, one)));
  assert.ok(long.every(one => sees(wide, one)) && Math.abs(share(wide, long) - .72) < .01);
});

test("a first walk past the city line opens as close as any: the towns have their own roofs", () => {
  for (const [name, point] of [["Starling Cinema", [42.3966, -71.1230]], ["Kelp Shack", [42.4235, -70.9839]]]) assert.equal(Math.round(across(opening(onMap([place(name, point, "Somerville")]), phone))), 650);
});

test("it's the city that grows, not the count: fourteen walks to one place open as close as the first, and many in one neighborhood open on that neighborhood", () => {
  const often = [{ ...garden, visits: Array.from({ length: 14 }, (_, i) => visit(`a${i}`)) }];
  assert.equal(Math.round(across(opening(onMap(often), phone))), 650);
  const hill = onMap(Array.from({ length: 8 }, (_, i) => place(`Hill ${i}`, [42.3575 + i % 3 * .001, -71.069 + i % 4 * .0012], "Beacon Hill", [visit(`h${i}`)])));
  assert.equal(Math.round(across(opening(hill, phone))), 1300);
});

test("two walks far apart: it opens on the latest, and says how many places are out of sight", () => {
  const far = place("Mossy Ledge Wild", [42.2591, -71.1209], "Hyde Park", [visit("old")]), places = onMap([far, garden]);
  const view = opening(places, { ...phone, last: "a" });
  assert.ok(sees(view, places[1]) && !sees(view, places[0]));
  assert.equal(view.away, 1);
});

test("many walks: most of what you've walked is in sight, never closer than the empty city, and one far trip doesn't leave the middle empty", () => {
  const near = Array.from({ length: 24 }, (_, i) => place(`Near ${i}`, [42.35 + i % 5 * .003, -71.08 + i % 7 * .004], "Back Bay", [visit(`n${i}`)]));
  const view = opening(onMap([...near, place("Kelp Shack", [42.4235, -70.9839], "Revere", [visit("sea")])]), phone);
  assert.ok(across(view) >= 4300 - 1 && across(view) < 6000);
  assert.equal(view.away, 1);
});

test("a life all over the city never opens so far out that most of it is the dark past our roofs: it opens where most of it is, and says what's further out", () => {
  const west = Array.from({ length: 3 }, (_, i) => place(`West ${i}`, [42.281 + i * .002, -71.160], "West Roxbury", [visit(`w${i}`)])), beach = place("Kelp Shack", [42.4235, -70.9839], "Revere", [visit("sea")]);
  const middle = Array.from({ length: 5 }, (_, i) => place(`Middle ${i}`, [42.352 + i * .002, -71.07 + i * .003], "Downtown", [visit(`m${i}`)])), places = onMap([...west, beach, ...middle]), view = opening(places, phone);
  assert.equal(Math.round(across(view)), 9400);
  assert.ok(places.filter(({ area }) => area === "Downtown").every(one => sees(view, one)) && view.away > 0 && view.away === places.filter(one => !sees(view, one)).length);
});

test("what covers the map (a title, the buttons) is reckoned with: the lights come to the middle of what's left", () => {
  const places = onMap([garden]), view = opening(places, { ...phone, h: 844, clear: [160, 100] });
  assert.ok(Math.abs((places[0].at[1] - view.y) / view.m + 844 / 2 - (160 + 844 - 100) / 2) < 1);
});

test("the list has every place: by neighborhood, the one you've stopped in most first; what has no light comes last and says so", () => {
  const more = place("Bayside Oyster Counter", [42.3479, -71.0797], "Back Bay", [visit("b"), visit("c")]), bridge = place("Longspan Bridge", [42.3540, -71.0905], null);
  const list = byArea(onMap([kitchen, wharf, garden, more, bridge]));
  assert.deepEqual(list.map(({ name, places }) => [name, places.map(one => one.name)]), [["Back Bay", ["Bayside Oyster Counter", "Little Fern Garden"]], ["Seaport", ["Tidewater Wharf"]],
    ["Elsewhere", ["Longspan Bridge"]], ["Not on the map", ["Aunt Rosa’s kitchen"]]]);
  assert.deepEqual(list.map(group => group.lit), [true, true, true, false]);
  assert.deepEqual(byArea([]), []);
});

test("a place's times in words: when, and only what's known", () => {
  const now = new Date("2027-01-20T17:00:00Z"), said = visits => timesAt({ ...garden, visits }, now);
  assert.equal(said([visit("a")]), "Jan 9, in the evening");
  assert.equal(said([visit("a", { part: "night" })]), "Jan 9, at night");
  assert.equal(said([visit("a", { part: null, byHand: true })]), "Jan 9, added by you");
  assert.equal(said([visit("a"), visit("b", { day: "2027-01-12", part: "morning" })]), "Twice, last on Jan 12, in the morning");
  assert.equal(said([visit("a", { day: "2026-12-05" }), visit("b", { day: "2026-12-06" }), visit("c", { day: "2026-12-12" })]), "3 times, last on Dec 12, 2026, in the evening");
});

test("how long you've known a neighborhood, and which photographs belong to a place", () => {
  const now = new Date("2027-01-20T17:00:00Z");
  assert.equal(sinceDay([{ ...garden, visits: [visit("b", { day: "2027-01-12" })] }, { ...wharf, visits: [visit("a", { day: "2027-01-04" })] }], now), "Since January 4");
  assert.equal(sinceDay([{ ...garden, visits: [visit("a", { day: "2026-12-04" })] }], now), "Since December 4, 2026");
  const shot = (more = {}) => ({ run: "a", walkId: "walk-a", point: null, to: null, ...more }), there = [42.35145, -71.0713], names = (photos, places = [garden]) => photosAt(garden, photos, places).length;
  assert.equal(names([shot({ point: there })]), 1, "taken there");
  assert.equal(names([shot({ point: [42.3530, -71.0713], to: garden.name })]), 0, "the phone knew where: 180 m off, on the way");
  assert.equal(names([shot({ to: garden.name })]), 1, "it didn't know: on the way there");
  const next = place("Next Door", [42.35148, -71.0713]);
  assert.equal(names([shot({ point: there })], [garden, next]), 0, "two stops 9 m apart: the nearer one has it");
  assert.equal(names([shot({ point: there })], [garden, { ...next, visits: [visit("b")] }]), 1, "unless that walk didn't stop there");
  assert.equal(names([shot({ run: "other", point: there })]), 0, "from a walk that didn't stop there");
  assert.equal(names([shot({ run: null, point: there }), shot({ run: null, walkId: "elsewhere", point: there })]), 1, "an older one, by its walk");
  assert.equal(names([shot({ point: { lat: 42 } }), shot({ point: "42, -71", to: garden.name }), shot({ point: [null] })]), 1, "a damaged position is no position");
  assert.equal(photosAt(kitchen, [shot({ point: there }), shot({ to: kitchen.name })], [garden, kitchen]).length, 1, "a place without a spot has only its name to go by");
});

const arrival = (kind, more = {}) => arrivalWords({ kind, places: onMap([garden]), fresh: [], time: 1, ...more }, "Little Fern Garden");
test("the end of a replay says one thing, and what it's about", () => {
  const three = onMap([garden, wharf, kitchen]);
  assert.deepEqual(arrival("first"), ["Your Boston starts here.", "One place in Back Bay."]);
  assert.deepEqual(arrival("first", { places: three }), ["Your Boston starts here.", "Two places in Back Bay and the Seaport. One more isn’t on the map."]);
  assert.deepEqual(arrival("new", { fresh: ["Seaport"], places: onMap([wharf]) }), ["The Seaport is on your map.", "One place in the Seaport."]);
  assert.deepEqual(arrival("new", { fresh: ["Back Bay", "Seaport"], places: three })[0], "Back Bay and the Seaport are on your map.");
  assert.deepEqual(arrival("new", { fresh: ["Seaport", "Back Bay"], places: onMap([wharf, garden, { ...garden, key: "2" }]) }), ["Back Bay and the Seaport are on your map.", "Three places in Back Bay and the Seaport."], "both in the same order");
  assert.deepEqual(arrival("more"), ["More of Back Bay.", "One place in Back Bay."]);
  assert.deepEqual(arrival("known", { time: 2 }), ["You know this one.", "Your second time, in the evening."]);
  assert.deepEqual(arrival("known", { time: 14 }), ["You know this one.", "Once more, in the evening."]);
  assert.deepEqual(arrival("early"), ["As far as the Little Fern Garden.", "One place in Back Bay."]);
  for (const [name, said] of [["Granary Burying Ground", "the Granary Burying Ground"], ["The Block at Woods Hill", "the Block at Woods Hill"], ["Museum of Fine Arts", "the Museum of Fine Arts"], ["Long Wharf", "Long Wharf"], ["Kelly's Roast Beef", "Kelly's Roast Beef"], ["Time Out Market", "Time Out Market"]])
    assert.equal(arrivalWords({ kind: "early", places: onMap([garden]), fresh: [], time: 1 }, name)[0], `As far as ${said}.`);
  assert.deepEqual(arrival("hand", { places: onMap([{ ...garden, visits: [visit("a", { part: null, byHand: true })] }]) }), ["Marked on your map.", "One place in Back Bay."]);
  assert.deepEqual(arrival("more", { places: onMap([place("Longspan Bridge", [42.354, -71.0905], null)]) }), ["More of your Boston.", "One place."]);
  assert.equal(arrival("nowhere", { places: onMap([kitchen]) }), null, "none of it has a light: the ending there was before is a better one");
  assert.equal(arrival("more", { places: onMap([place("Plymouth", [41.9584, -70.6673])]) }), null);
});

test("where the ending rests: this walk's lights in sight, and with them the ones from before if they're near enough to see; if not, the walk in the middle", () => {
  const room = { w: 390, h: 844, top: 62, foot: 540 }, walk = onMap([place("Puritan Pies", [42.3731, -71.0968], "Cambridge"), place("Michelle’s Buns", [42.3734, -71.0942], "Cambridge")]), all = other => [...walk, ...other];
  const inside = (view, { at: [x, y] }) => { const [px, py] = [195 + (x - view.x) / view.m, 422 + (y - view.y) / view.m]; return px > 20 && px < 370 && py > 62 && py < 540; };
  const river = onMap([place("Hatchling Shell", [42.3575, -71.0741], "Beacon Hill", [visit("before")])]), near = resting(all(river), walk, { ...room, m: 2.1, last: "a" });
  assert.ok([...walk, ...river].every(one => inside(near, one)), "a short walk, and 2 km off the one from before");
  const pond = onMap([place("Mossy Pond", [42.2591, -71.1209], "Hyde Park", [visit("before")])]), far = resting(all(pond), walk, { ...room, m: 2.1, last: "a" });
  assert.ok(Math.abs(195 + (walk[0].at[0] + walk[1].at[0]) / 2 / far.m - far.x / far.m - 195) < 2 && Math.abs(422 + ((walk[0].at[1] + walk[1].at[1]) / 2 - far.y) / far.m - (62 + 540) / 2) < 2, "12 km off is too far to show");
  assert.ok(resting(walk, walk, { ...room, m: 4, first: true, last: "a" }).m <= 4 * 1.45, "a first walk stays close");
});

test("the ending keeps to its time, however many stops: 2.3 s, less for a walk you know; nothing joins two lights, and the ones from before come last", () => {
  for (const [kind, most] of [["first", 2300], ["new", 2300], ["early", 2300], ["known", 1650]]) for (const n of [1, 2, 5, 14]) {
    const at = script(kind, n), first = at.lights(0), last = at.lights(n - 1), said = `${kind}, ${n}`;
    assert.ok(at.total <= most && [at.city, at.camera, at.line, at.before, last].every(([from, to]) => from < to && to <= at.total), said);
    assert.ok(at.line[1] <= first[0], `${said}: the line you followed is gone before a stop lights up`);
    assert.ok(at.camera[1] <= last[1] && at.before[0] >= last[0], said);
    assert.ok(at.words >= first[0] && at.named > at.before[0] && at.named < at.total, "a new neighborhood's name is there before the end");
  }
});

test("every neighborhood and town our list knows has its name on the map, inside the drawing", () => {
  const names = new Map([...NAMES.hoods, ...NAMES.towns].map(one => [one.name, one.at]));
  for (const area of ["Allston", "Back Bay", "Bay Village", "Beacon Hill", "Brighton", "Brookline", "Cambridge", "Charlestown", "Chinatown", "Dorchester", "Downtown", "East Boston", "Fenway", "Hyde Park", "Jamaica Plain",
    "Leather District", "Longwood", "Mattapan", "Mission Hill", "North End", "Revere", "Roslindale", "Roxbury", "Seaport", "Somerville", "South Boston", "South End", "West End", "West Roxbury"]) {
    const [x, y] = names.get(area) ?? assert.fail(area);
    assert.ok(x > EDGE.x0 && x < EDGE.x1 && y > EDGE.y0 && y < EDGE.y1, area);
  }
});

const measured = async () => {
  let px = 14;
  globalThis.document = { createElement: () => ({ getContext: () => ({ set font(font) { px = parseFloat(font.match(/([\d.]+)px/)[1]); }, measureText: text => ({ width: text.length * px * .55 }) }) }) };
  return (await import("../app/living-city/orbital.js")).namesOn;
};
const HOODS = [...NAMES.hoods, ...NAMES.towns], around = (name, n, far = i => 120 + i * 55) => Array.from({ length: n }, (_, i) => { const { at } = HOODS.find(one => one.name === name); return { key: `${name}${i}`, name: `${name} place ${i}`, area: name, at: [at[0] + Math.cos(i * 2.4) * far(i), at[1] + Math.sin(i * 2.4) * far(i)], visits: Array.from({ length: 1 + i % 3 }, (_, v) => ({ id: `w${i}${v}`, part: "evening" })) }; });
test("names are few, and fewer than the lights: six from high up and no places; from nearer four places with them; from close by the places alone", async () => {
  const namesOn = await measured(), busy = ["Back Bay", "Downtown", "North End", "Beacon Hill", "South End", "Fenway", "Seaport", "Cambridge", "Somerville", "Jamaica Plain"], places = busy.flatMap((name, i) => around(name, 11 - i));
  const of = (names, ...looks) => names.filter(({ look }) => looks.includes(look.split(" ")[0])).length;
  for (const [w, h, top, foot] of [[320, 568, 72, 78], [390, 844, 72, 78], [390, 440, 0, 0], [908, 800, 28, 28]]) for (const m of [24, 11, 6, 3.4, 1.7]) {
    const { at: [x, y] } = HOODS.find(({ name }) => name === "Downtown"), view = { x, y, m, w, h }, names = namesOn(places, view, { covered: [top, foot], last: "w1", face: "x", scale: 1 }), less = w < 360 ? 1 : 0, said = `${m} m, ${w} by ${h}: ${names.map(({ text }) => text)}`;
    const hoods = of(names, "is-area", "is-town"), its = of(names, "is-place");
    assert.ok(m >= 7.4 ? hoods <= 6 - less && !its && !of(names, "is-water") : m >= 2.6 ? hoods <= 6 - less && its <= 4 - less : its <= 8 - less && its > 0 && !hoods, said);
    if (m === 11 && h > 440) assert.ok(hoods >= 4, said);
    assert.equal(new Set(names.map(({ text }) => text)).size, names.length, "each once");
    const boxes = names.map(({ text, at, dx, dy, px }) => [w / 2 + (at[0] - x) / m + dx, h / 2 + (at[1] - y) / m + dy, text.length * px * .55, px + 4]);
    assert.ok(boxes.every(([a, b, c, d]) => a > 0 && a + c < w && b > top - 5 && b + d < h - foot + 7), `inside, and under nothing: ${said}`);
    assert.ok(boxes.every((one, i) => boxes.every((two, j) => i === j || one[0] + one[2] <= two[0] || two[0] + two[2] <= one[0] || one[1] + one[3] <= two[1] || two[1] + two[3] <= one[1])), `off each other: ${said}`);
    for (const [i, { text, look }] of names.entries()) if (/is-area|is-town/.test(look)) { const X = x + (boxes[i][0] + boxes[i][2] / 2 - w / 2) * m, Y = y + (boxes[i][1] + boxes[i][3] / 2 - h / 2) * m; assert.equal([...HOODS].sort((a, b) => Math.hypot(a.at[0] - X, a.at[1] - Y) - Math.hypot(b.at[0] - X, b.at[1] - Y))[0].name, text, `never nearer to another neighborhood: ${said}`); }
  }
});

test("where you've been is named first, in the dark over its lights, and it looks like everywhere else; a picked place has its name on its card", async () => {
  const namesOn = await measured(), places = around("Roslindale", 3, i => i * 60), { at: [x, y] } = HOODS.find(({ name }) => name === "Roslindale"), see = (m, more = {}) => namesOn(places, { x, y, m, w: 390, h: 844 }, { covered: [72, 78], last: "w00", face: "x", scale: 1, ...more });
  const [first, ...rest] = see(9), top = Math.min(...places.map(({ at }) => (at[1] - y) / 9));
  assert.equal(first.text, "Roslindale");
  assert.ok((first.at[1] - y) / 9 + first.dy + first.px + 4 <= top - 23, "24 px clear of its highest light");
  assert.ok(rest.length && [first, ...rest].every(({ look }) => ["is-area", "is-town"].includes(look)), "nothing marks it as yours, and nothing marks the others as missing");
  assert.deepEqual(see(.92, { picked: places[0].key }), []);
  assert.ok(see(.92).every(({ place }) => places.some(({ key }) => key === place)) && see(.92).length > 0, "nobody picked one: then their names are there");
});

test("at the end of a replay a neighborhood new with this walk has the larger name, and nothing is named that you haven't walked", async () => {
  const namesOn = await measured(), before = around("Back Bay", 4), fresh = around("South End", 3).map(place => ({ ...place, visits: [{ id: "now", part: "evening" }] })), { at: [x, y] } = HOODS.find(({ name }) => name === "South End");
  const names = namesOn([...before, ...fresh], { x: x - 200, y: y - 700, m: 9, w: 390, h: 844 }, { covered: [62, 300], last: "now", isNew: place => place.visits.every(({ id }) => id === "now"), ending: true, face: "x", scale: 1 });
  assert.deepEqual(names.map(({ text, px }) => [text, px]).sort(), [["Back Bay", 15], ["South End", 20]]);
});

test("a pond you stopped at is named once, as the place, not again as the water", async () => {
  const namesOn = await measured(), { at } = NAMES.waters.find(({ name }) => name === "Jamaica Pond"), pond = { key: "pond", name: "Jamaica Pond", area: "Jamaica Plain", at: [at[0], at[1] - 330], visits: [{ id: "a", part: "evening" }] };
  const names = namesOn([pond], { x: at[0], y: at[1], m: 6, w: 390, h: 844 }, { covered: [72, 78], last: "a", face: "x", scale: 1 }).filter(({ text }) => text === "Jamaica Pond");
  assert.deepEqual(names.map(({ look }) => look), ["is-place"]);
});
