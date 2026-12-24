import assert from "node:assert/strict";
import test from "node:test";
import { allClear, anyInView, framesDraft, NAME_SPOT, nameSides, roomFor, roomForWay, roomWithCard, screenOf, sideMargins, stopKeys, zoomAt } from "../app/map-math.js";

// Whether the map still shows any of the walks: if it does, a filter leaves the camera alone.
const boston = { center: [42.355, -71.07], zoom: 14, width: 390, height: 600 };
const walk = (...path) => ({ path });
test("a walk with one point on the screen counts, one just outside doesn't", () => {
  assert.equal(anyInView([walk([42.5, -71.07], [42.355, -71.07])], boston), true);
  assert.equal(anyInView([walk([42.5, -71.07], [42.4, -71.07])], boston), false);
  assert.equal(anyInView([], boston), false);
});
test("what the sheet covers isn't seen: the strip at the bottom of a phone, the panel at the left of a wide screen", () => {
  const south = [walk([42.345, -71.07])], west = [walk([42.355, -71.078])];
  assert.equal(anyInView(south, boston), true);
  assert.equal(anyInView(south, boston, { bottom: 300 }), false);
  assert.equal(anyInView(west, boston), true);
  assert.equal(anyInView(west, boston, { left: 150 }), false);
});

// Room for the chosen pin beside a place's card. The card's top edge is 292 px down a map 390 px wide; a pin keeps 44 px clear of it.
const beside = { width: 390, edge: 292 }, room = (y, ...others) => roomFor([195, y], beside, others.map(y => [195, y]));
test("a pin that's clear of the card leaves the map alone; a covered one comes up until it is", () => {
  assert.deepEqual(room(200), [0, 0]);
  assert.deepEqual(room(20), [0, 0], "high up, but in sight");
  assert.deepEqual(room(248), [0, 0]);
  assert.deepEqual(room(249), [0, 1]);
  assert.deepEqual(room(330), [0, 82]);
  assert.deepEqual([room(248.3), room(329.6)], [[0, 0], [0, 82]], "whole pixels: nothing sets off for a third of one");
});
test("as the card comes, one move makes room for all of the walk's pins when it can", () => {
  assert.deepEqual(room(96, 96, 280, 198, 276), [0, 32], "the chosen one was clear already");
  assert.deepEqual(room(280, 96, 280, 198, 276), [0, 32]);
  assert.deepEqual(room(96, 96, 120), [0, 0], "all of them clear");
  assert.deepEqual(room(100, 76, 280), [0, 32], "the highest one keeps 44 px to the top");
});
test("when that would push the walk's highest pin off the top, only the chosen one counts", () => {
  assert.deepEqual(room(100, 75, 280), [0, 0]);
  assert.deepEqual(room(60, 60, 400), [0, 0]);
  assert.deepEqual(room(400, 60, 400), [0, 152]);
});
test("a pin that's out of sight comes in, 44 px from the edge it was behind", () => {
  assert.deepEqual(roomFor([-30, 200], beside), [-74, 0]);
  assert.deepEqual(roomFor([500, 200], beside), [154, 0]);
  assert.deepEqual(roomFor([195, -10], beside), [0, -54]);
  assert.deepEqual(roomFor([4, 200], beside), [0, 0], "at the edge is in sight");
});

// The card you walk with comes up from its strip (its edge from 510 to 280 px down the screen) over the stop you're walking to. The turns end at 66.
const up = { low: 510, edge: 280 }, down = { low: 510, edge: 510 }, map = { width: 390, roof: 66, zoom: 15 };
test("a stop the walking card covers comes up until it's 44 px clear, and as the card goes down the map goes back", () => {
  const lent = { current: null };
  assert.deepEqual(roomWithCard(lent, up, map, [200, 400]), [0, 164]);
  assert.deepEqual(roomWithCard(lent, up, map, [200, 236]), [0, 0], "asked again, it's clear");
  assert.deepEqual(roomWithCard(lent, down, map, [200, 236]), [0, -164]);
  assert.deepEqual(roomWithCard(lent, down, map, [200, 236]), [0, 0], "once");
});
test("a stop that's clear of the card, off the map or under the strip as well leaves the map alone", () => {
  for (const stop of [[200, 120], [200, 236], [-20, 400], [420, 400], [200, -30], [200, 530]]) {
    const lent = { current: null };
    assert.deepEqual([roomWithCard(lent, up, map, stop), roomWithCard(lent, down, map, stop)], [[0, 0], [0, 0]], `${stop}`);
  }
});
test("with little room under the turns the stop stands in the middle of it", () => {
  assert.deepEqual(roomWithCard({ current: null }, { low: 510, edge: 226 }, { ...map, roof: 162 }, [200, 300]), [0, 106]);
});
test("a map you've moved or zoomed yourself stays where you put it", () => {
  for (const [stop, zoom] of [[[230, 236], 15], [[200, 200], 15], [[200, 236], 16]]) {
    const lent = { current: null };
    roomWithCard(lent, up, map, [200, 400]);
    assert.deepEqual(roomWithCard(lent, down, { ...map, zoom }, stop), [0, 0], `${stop} at ${zoom}`);
  }
});
test("turned round on its way, the map goes back from where it is, and up again to the same place", () => {
  const lent = { current: null };
  roomWithCard(lent, up, map, [200, 400]);
  assert.deepEqual(roomWithCard(lent, down, map, [200, 300], [200, 236]), [0, -100]);
  assert.deepEqual(roomWithCard(lent, up, map, [200, 350], [200, 400]), [0, 114]);
  assert.deepEqual(roomWithCard(lent, down, map, [200, 236]), [0, -164]);
});

// At a stop its card comes up over the stop and the way you came. Both show between the note that you've arrived, its foot at 64, and the card's edge.
const band = { width: 390, top: 64, bottom: 412 };
test("a stop you've reached and the way there are in sight already: the map stands still", () => {
  assert.deepEqual(roomForWay([[200, 200], [200, 300], [80, 380]], band), [0, 0]);
  assert.deepEqual(roomForWay([[200, 200], [-900, 200]], band), [0, 0], "nothing covers its sides");
  assert.deepEqual(roomForWay([[200, 200]], band), [0, 0], "the first stop has no way there");
});
test("what the card covers of them comes up, and no further: the last stop is whole, too", () => {
  assert.deepEqual(roomForWay([[200, 300], [200, 460]], band), [0, 62]);
  assert.deepEqual(roomForWay([[200, 444], [200, 200]], band), [0, 76]);
  assert.deepEqual(roomForWay([[200, 444]], band), [0, 76]);
  assert.deepEqual(roomForWay([[200, 70]], band), [0, -38], "nor is it under the note");
});
test("of a longer way as much shows as there's room for, with the stop at its end", () => {
  assert.deepEqual(roomForWay([[200, 500], [200, 1500]], band), [0, 392], "from below: the stop stands under the note");
  assert.deepEqual(roomForWay([[200, 500], [200, -900]], band), [0, 132], "from above: over the card");
  assert.deepEqual(roomForWay([[195, 444], [-805, 1444]], band), [0, 227], "it goes out of sight at the side first");
});
test("a stop that's out of sight comes in; where there's hardly any room it stands in the middle; where there's none, nothing moves", () => {
  assert.deepEqual(roomForWay([[-30, 200]], band), [-74, 0]);
  assert.deepEqual(roomForWay([[500, 200]], band), [154, 0]);
  assert.deepEqual(roomForWay([[200, 300], [200, 900]], { ...band, bottom: 124 }), [0, 206]);
  assert.deepEqual(roomForWay([[200, 300], [200, 900]], { ...band, bottom: 70 }), [0, 0]);
});
test("beside the map's buttons a stop you've reached stands right of them", () => {
  assert.deepEqual(roomForWay([[60, 200]], { ...band, left: 92 }), [-32, 0]);
  assert.deepEqual(roomForWay([[92, 200]], { ...band, left: 92 }), [0, 0]);
  assert.deepEqual(roomWithCard({ current: null }, up, { width: 390, left: 92, roof: 64, zoom: 15 }, [60, 200], undefined, []), [-32, 0]);
});
test("the room at a stop is lent like any other; a stop fetched from out of sight stays, and only arriving fetches it", () => {
  const lent = { current: null }, stop = { width: 390, roof: 64, zoom: 15 };
  assert.deepEqual(roomWithCard(lent, up, stop, [200, 400], undefined, [[200, 900]]), [0, 292]);
  assert.deepEqual(roomWithCard(lent, up, stop, [200, 108], undefined, [[200, 608]]), [0, 0], "asked again, both are clear");
  assert.deepEqual(roomWithCard(lent, down, stop, [200, 108], undefined, [[200, 608]]), [0, -292]);
  assert.deepEqual(roomWithCard(lent, up, stop, [200, -300], undefined, [[200, -900]]), [0, 0]);
  assert.deepEqual(roomWithCard(lent, up, { ...stop, arriving: true }, [200, -300], undefined, [[200, -900]]), [0, -536]);
  assert.deepEqual(roomWithCard(lent, down, stop, [200, 236]), [0, 0]);
});

// The arithmetic both maps share: where a point shows, and the view after a pan or a zoom.
const near = (actual, expected, message) => actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < 1e-6, `${message}: ${actual} instead of ${expected}`));
test("a view's centre shows in the middle of the map, and the map goes as far as it's told", () => {
  near(screenOf(boston)(boston.center), [195, 300], "the centre");
  const moved = { ...boston, ...zoomAt(boston, 0, 0, 0, 20, -90) };
  near(screenOf(moved)(boston.center), [215, 210], "what was in the middle went right and up");
});
test("zooming keeps the spot it's about where it is", () => {
  const spot = [42.36, -71.075], was = screenOf(boston)(spot);
  const closer = { ...boston, ...zoomAt(boston, 2, was[0] - 195, was[1] - 300) };
  assert.equal(closer.zoom, 16);
  near(screenOf(closer)(spot), was, "the spot");
});

test("a stretch is still clear while every spot of it shows with room for its pin", () => {
  const clear = { width: 390, top: 167, bottom: 510 };
  assert.equal(allClear([[90, 415], [280, 204]], clear), true);
  for (const spot of [[90, 178], [90, 500], [8, 300], [380, 300]]) assert.equal(allClear([[200, 300], spot], clear), false, spot.join());
  assert.equal(allClear([[440, 300]], { ...clear, width: 1280, left: 432 }), false, "a pin's edge under a wide screen's panel");
});

// The live map's buttons stand at a phone's left, up to 214 px from this map's foot; a walk is framed between 120 px and 74 px from there.
const phone = { width: 390, height: 582, top: 120, bottom: 74 }, margins = (...path) => sideMargins(path, phone, 214);
test("the names of a walk's stops have room at the right, unless one of its stops would lie under the map's buttons", () => {
  const usual = { left: 40, right: 70 };
  assert.deepEqual(margins([42.36, -71.07], [42.352, -71.05]), usual, "its western stop is high up");
  assert.deepEqual(margins([42.352, -71.07], [42.36, -71.05]).left > 40, true, "its western stop is low");
});
test("then the walk stands further right, as far as that stop needs and at the same zoom", () => {
  const path = [[42.352, -71.07], [42.36, -71.05]], { left, right } = sideMargins(path, phone, 214);
  assert.equal(left + right, 110);
  // Google shows it at a whole zoom, in the middle of what the margins leave
  const zoom = 14, middle = [42.356, -71.06], [x] = screenOf({ center: middle, zoom, width: 390, height: 582 })(path[0]);
  assert.ok(Math.abs(x + (left - right) / 2 - 92) < 1, `its ring stands beside the buttons: ${x + (left - right) / 2}`);
});
test("but its eastern stop's pin stays on the map, badge and all", () => {
  const path = [[42.310, -71.112], [42.316, -71.10003]], { left, right } = sideMargins(path, phone, 214);
  const at = screenOf({ center: [42.313, -71.106015], zoom: 15, width: 390, height: 582 }), [west, east] = path.map(point => at(point)[0] + (left - right) / 2);
  assert.ok(east <= 390 - 20, `its picture ends 20 px right of the spot: ${east}`);
  assert.ok(west - 14 > 66, `and the western one is clear of the buttons still: ${west}`);
});

test("the walk you're changing is framed as you open it, and after that only for a stop you've added that's out of sight", () => {
  const draft = (ids, changed = null, id = "draft:ab") => ({ id, changed, stops: [...ids].map(id => ({ id, point: id })) }), shows = point => point !== "z"; // z is out of sight
  const open = draft("ab");
  assert.equal(framesDraft(null, open, shows), true, "opened");
  assert.equal(framesDraft(open, open, shows), true, "the same one again: done picking, or the map's size has changed");
  assert.equal(framesDraft(open, draft("abc", "c"), shows), false, "added, in sight");
  assert.equal(framesDraft(open, draft("azb", "z"), shows), true, "added, out of sight");
  assert.equal(framesDraft(draft("azb"), draft("ab", "z"), shows), false, "taken off");
  assert.equal(framesDraft(draft("azb"), draft("abz", "z"), shows), false, "moved");
  assert.equal(framesDraft(open, draft("abz"), shows), false, "a friend's change never moves your map");
  assert.equal(framesDraft(open, draft("ab", null, "draft:other"), shows), true, "another walk");
  assert.equal(framesDraft(null, draft("abc", "c"), shows), false, "opened by the place you've just added from the map, all of it in sight: you're looking at it already");
  assert.equal(framesDraft(null, draft("azb", "b"), shows), true, "or not all of it");
  // with the places on it the map is yours: you're looking around
  assert.equal(framesDraft(open, open, shows, true), false, "the map got another height, and the walk is still in sight");
  assert.equal(framesDraft(null, open, shows, true), false, "opened, in sight");
  assert.equal(framesDraft(null, draft("azb"), shows, true), true, "opened, and part of it is out of sight");
  assert.equal(framesDraft(draft("azb"), draft("azb"), shows, true), false, "you've gone on from there yourself");
});

test("a stop keeps its pin whatever changes around it, and a place the walk passes twice has two", () => {
  const at = (name, placeId, lat) => ({ name, placeId, point: [lat, -71.06] });
  const [a, b, own] = [at("Acorn Street", "p1", 42.357), at("Louisburg Square", "p2", 42.358), at("Our bench", null, 42.359)];
  const [ka, kb, ko] = stopKeys([a, b, own]);
  assert.equal(new Set([ka, kb, ko]).size, 3);
  assert.deepEqual(stopKeys([own, { ...a, note: "changed" }]), [ko, ka], "another order, another note: the same pins");
  const twice = stopKeys([a, b, a]);
  assert.equal(twice[0], ka);
  assert.equal(new Set(twice).size, 3);
  assert.deepEqual(stopKeys([a, a]), [twice[0], twice[2]], "the stop between the two visits is gone: both keep theirs");
});

// ---------- a stop's name beside its pin ----------
const AREA = { left: 0, right: 390, top: 0, bottom: 420 };
const boxOf = (stop, side, chosen, area) => NAME_SPOT[side](stop, chosen, area);
const hits = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

test("a stop's name stands right of its pin, and left of it where the map's edge would cut it off", () => {
  assert.deepEqual(nameSides([{ x: 120, y: 100, wide: 110 }, { x: 330, y: 200, wide: 110 }], { area: AREA }), ["right", "left"]);
});

test("too long for either side: under the pin, or over it at the foot of the map", () => {
  assert.deepEqual(nameSides([{ x: 195, y: 100, wide: 200 }], { area: AREA }), ["below"]);
  assert.deepEqual(nameSides([{ x: 195, y: 405, wide: 200 }], { area: AREA }), ["above"]);
});

test("under or over a pin by the edge, a name moves along until it's whole; one whose pin is out of sight doesn't come in after it", () => {
  const pin = { x: 20, y: 100, wide: 120 }, button = { left: 14, right: 66, top: 90, bottom: 110 };
  assert.deepEqual(nameSides([pin], { area: AREA, blocked: [button] }), ["below"]);
  assert.deepEqual([boxOf(pin, "below", false, AREA).left, boxOf({ ...pin, x: 380 }, "above", false, AREA).right], [4, 386]);
  assert.equal(boxOf({ ...pin, x: 200 }, "below", false, AREA).left, 140, "in the middle of the map: straight under it");
  assert.equal(boxOf({ ...pin, x: -30 }, "below", false, AREA).right, 30, "out of sight: where it would be");
});

test("a name covers no other pin, no other name and none of the map's buttons", () => {
  const stops = [{ x: 100, y: 100, wide: 90 }, { x: 172, y: 104, wide: 90 }];
  assert.equal(nameSides(stops, { area: AREA })[0], "below", "right of it stands the next pin, and left of it there's no room"); // 100 - 18 - 90 < 4
  const button = { left: 118, right: 170, top: 80, bottom: 120 };
  assert.notEqual(nameSides([{ x: 100, y: 100, wide: 40 }], { area: AREA, blocked: [button] })[0], "right");
});

test("no room anywhere: the name waits, but never the one of the stop you've chosen", () => {
  const crowd = [[180, 200], [215, 200], [180, 235], [215, 235], [197, 170], [197, 262], [150, 217], [245, 217]].map(([x, y]) => ({ x, y, wide: 120 }));
  const sides = nameSides(crowd, { area: AREA });
  assert.ok(sides.includes(null));
  const inside = sides.indexOf(null);
  assert.ok(nameSides(crowd, { area: AREA, first: inside })[inside], "chosen, it's there");
});

test("a side is kept as long as it does: a map pushed a little doesn't make names hop", () => {
  assert.deepEqual(nameSides([{ x: 200, y: 100, wide: 100, was: "left" }], { area: AREA }), ["left"]);
  assert.deepEqual(nameSides([{ x: 60, y: 100, wide: 100, was: "left" }], { area: AREA }), ["right"], "until it doesn't");
});

test("a stop that's out of sight has nothing to say, and is in nobody's way", () => {
  assert.deepEqual(nameSides([{ x: -80, y: 100, wide: 90 }, { x: 120, y: 100, wide: 90 }], { area: AREA }), ["right", "right"]);
});

test("400 made-up walks: no name is cut off, none lies on a pin or another name, and nine in ten are there", () => {
  let seed = 5; const random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  let names = 0, shown = 0;
  for (let n = 0; n < 400; n++) {
    const width = n % 2 ? 320 : 390, area = { left: 0, right: width, top: 0, bottom: 400 };
    const stops = Array.from({ length: 2 + Math.floor(random() * 4) }, () => ({ x: 30 + random() * (width - 60), y: 60 + random() * 300, wide: 50 + random() * 130 }));
    const first = random() < .5 ? 0 : null, sides = nameSides(stops, { area, first });
    assert.deepEqual(nameSides(stops, { area, first }), sides, "the same every time");
    const boxes = sides.map((side, i) => side && boxOf(stops[i], side, i === first, area));
    boxes.forEach((box, i) => {
      names += 1;
      if (!box) return;
      shown += 1;
      if (i === first) return; // it has its place whatever else is there
      assert.ok(box.left >= 0 && box.right <= width, `walk ${n}: cut off`);
      stops.forEach(({ x, y }, j) => assert.ok(j === i || !hits(box, { left: x - 15, right: x + 15, top: y - 15, bottom: y + 15 }), `walk ${n}: on a pin`));
      boxes.forEach((other, j) => assert.ok(j === i || !other || !hits(box, other), `walk ${n}: on a name`));
    });
  }
  assert.ok(shown / names > .9, `${shown} of ${names}`);
});
