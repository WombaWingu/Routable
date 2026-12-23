import assert from "node:assert/strict";
import test from "node:test";
import { allClear, anyInView, framesDraft, roomFor, roomWithCard, screenOf, stopKeys, zoomAt } from "../app/map-math.js";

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
