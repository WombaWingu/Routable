// Your Boston as lights: which places have one, where the map opens, and what's said of them. Every person and walk here is made up.
import assert from "node:assert/strict";
import test from "node:test";
import { arrivalWords, byArea, EDGE, NAMES, onMap, opening, resting, script, timesAt } from "./living-city.mjs";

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

test("before any walk the map opens on the whole city", () => {
  const view = opening([], phone);
  assert.ok(across(view) > 6000 && view.away === 0);
});

test("a first walk opens close by, with the city round it: never closer than 1.9 km across, and its lights are in sight", () => {
  const places = onMap([garden, place("Lindenrow Green", [42.3497, -71.0755])]), view = opening(places, phone);
  assert.equal(Math.round(across(view)), 1900);
  assert.ok(places.every(one => sees(view, one)));
});

test("a first walk past the city line opens wide enough to show the nearest neighborhood of Boston: there are no streets out there to tell where you are", () => {
  const [cinema] = onMap([place("Starling Cinema", [42.3966, -71.1230], "Somerville")]), view = opening([cinema], phone), allston = NAMES.hoods.find(one => one.name === "Allston");
  assert.ok(sees(view, cinema) && sees(view, allston));
  assert.equal(Math.round(across(opening(onMap([place("Mossy Ledge Wild", [42.2591, -71.1209], "Hyde Park")]), phone))), 1900, "far out in Boston itself the streets say it");
});

test("it's the city that grows, not the count: fourteen walks to one place open as close as the first", () => {
  const often = [{ ...garden, visits: Array.from({ length: 14 }, (_, i) => visit(`a${i}`)) }];
  assert.equal(Math.round(across(opening(onMap(often), phone))), 1900);
});

test("two walks far apart: it opens on the latest, and says how many places are out of sight", () => {
  const far = place("Mossy Ledge Wild", [42.2591, -71.1209], "Hyde Park", [visit("old")]), places = onMap([far, garden]);
  const view = opening(places, { ...phone, last: "a" });
  assert.ok(sees(view, places[1]) && !sees(view, places[0]));
  assert.equal(view.away, 1);
});

test("many walks: most of what you've walked is in sight, and one far trip doesn't leave the middle empty", () => {
  const near = Array.from({ length: 24 }, (_, i) => place(`Near ${i}`, [42.35 + i % 5 * .003, -71.08 + i % 7 * .004], "Back Bay", [visit(`n${i}`)]));
  const view = opening(onMap([...near, place("Kelp Shack", [42.4235, -70.9839], "Revere", [visit("sea")])]), phone);
  assert.ok(across(view) >= 7000 - 1 && across(view) < 9000);
  assert.equal(view.away, 1);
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

test("the ending keeps to its time, however many stops: 3.4 s at most, two for a walk done before; every light is on before the camera rests", () => {
  for (const [kind, most] of [["first", 3400], ["new", 3400], ["early", 3400], ["known", 2000]]) for (const n of [1, 2, 5, 14]) {
    const at = script(kind, n), last = at.lights(n - 1), all = [at.route, at.camera, at.pulse, [at.words, at.words]];
    assert.ok(at.total <= most, kind);
    assert.ok(all.every(([, end]) => end <= at.total) && last[0] + last[1] <= at.camera[1], `${kind}, ${n}`);
    assert.ok(at.named > at.pulse[0] && at.named < at.total, "a new neighborhood's name is there before the end");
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

test("a name stands near its place, never nearer to another neighborhood; there are only so many, and where you've been most is among them", async () => {
  let px = 14;
  globalThis.document = { createElement: () => ({ getContext: () => ({ set font(font) { px = parseFloat(font.match(/([\d.]+)px/)[1]); }, measureText: text => ({ width: text.length * px * .55 }) }) }) };
  const { namesOn } = await import("../app/living-city/orbital.js"), areas = [...NAMES.hoods, ...NAMES.towns];
  const busy = ["Back Bay", "Downtown", "North End", "Beacon Hill", "South End", "Fenway", "Seaport", "Cambridge", "Somerville", "Jamaica Plain"], places = [];
  for (const [i, name] of busy.entries()) { const { at } = areas.find(one => one.name === name); for (let n = 0; n < 11 - i; n++) places.push({ key: `${name}${n}`, name: `${name} place ${n}`, area: name, at: [at[0] + Math.cos(n * 2.4) * (120 + n * 55), at[1] + Math.sin(n * 2.4) * (120 + n * 55)], visits: [{ id: `w${n}`, part: "evening" }] }); }
  for (const [w, h, top, foot] of [[320, 568, 72, 78], [390, 844, 72, 78], [390, 440, 0, 0], [908, 800, 28, 28]]) {
    const view = { ...opening(places, { w, h, clear: [top, foot], last: "w1" }), w, h }, names = namesOn(places, view, { covered: [top, foot], last: "w1", face: "x", scale: 1 }), room = Math.round(w * (h - top - foot) / 24000);
    assert.ok(names.length <= Math.max(5, Math.min(14, room)), `${names.length} names on ${w} by ${h}`);
    for (const { text, at, dx, dy, px, look } of names.filter(({ look }) => !look.startsWith("is-place") && look !== "is-water")) {
      const [mx, my] = [dx - 3 + (text.length * px * .55 + 6) / 2, dy + (px + 4) / 2], x = at[0] + mx * view.m, y = at[1] + my * view.m;
      assert.ok(Math.hypot(mx, my) < 45, `${text} is ${Math.round(Math.hypot(mx, my))} px from its place`);
      if (look.startsWith("is-area")) assert.equal([...areas].sort((a, b) => Math.hypot(a.at[0] - x, a.at[1] - y) - Math.hypot(b.at[0] - x, b.at[1] - y))[0].name, text);
    }
    assert.equal(new Set(names.map(({ text }) => text)).size, names.length, "each once");
    const named = new Set(names.map(name => name.text)); assert.ok(busy.slice(0, 5).filter(name => named.has(name)).length >= 3, `${[...named]}`);
  }
});

test("a pond you stopped at is named once, as the place, not again as the water", async () => {
  const { namesOn } = await import("../app/living-city/orbital.js"), { at } = NAMES.waters.find(({ name }) => name === "Jamaica Pond"), pond = { key: "pond", name: "Jamaica Pond", area: "Jamaica Plain", at: [at[0], at[1] - 330], visits: [{ id: "a", part: "evening" }] };
  const names = namesOn([pond], { x: at[0], y: at[1], m: 6, w: 390, h: 844 }, { covered: [72, 78], last: "a", face: "x", scale: 1 }).filter(({ text }) => text === "Jamaica Pond");
  assert.deepEqual(names.map(({ look }) => look), ["is-place is-yours"]);
});
