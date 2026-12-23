import test from "node:test";
import assert from "node:assert/strict";
import { drawOver, restring, stopShares, walkedLegs } from "./thread.mjs";

// Five real spots around the Common, by letter, and a line through some of them.
const AT = { a: [42.3598, -71.0709], b: [42.3582, -71.0698], c: [42.3586, -71.0688], d: [42.3588, -71.0638], e: [42.3554, -71.0655] };
const stops = letters => [...letters].map(id => ({ id, at: AT[id] }));
const ids = shape => shape.map(knot => knot.id).join("");
const K = Math.cos(42.36 * Math.PI / 180), M = 111_195; // metres in a degree
/** How far a spot is from a line, in metres. */
function off(spot, line) {
  const flat = ([lat, lng]) => [lat * M, lng * M * K], [x, y] = flat(spot), points = line.map(flat);
  return Math.min(...points.map(([a, b], i) => {
    const [c, d] = points[i + 1] ?? [a, b], long = (c - a) ** 2 + (d - b) ** 2, t = long ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / long)) : 0;
    return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - y);
  }));
}
const line = shape => shape.map(knot => knot.at);
/** Two lines that look the same: every bend of each lies on the other. */
const same = (one, other) => Math.max(...one.map(spot => off(spot, other)), ...other.map(spot => off(spot, one)));

test("a stop added at the end: the line runs on to it from the last one", () => {
  const at = restring(stops("abc"), stops("abcd"));
  assert.ok(same(line(at(0)), line(stops("abc"))) < .01, "it sets off as it was");
  const [lat, lng] = at(.5).at(-1).at;
  assert.ok(Math.abs(lat - (AT.c[0] + AT.d[0]) / 2) < 1e-9 && Math.abs(lng - (AT.c[1] + AT.d[1]) / 2) < 1e-9, "half way there");
  assert.deepEqual(at(1), stops("abcd"));
});

test("a stop put in between: the line bends out from where it passes nearest, and the others never leave it", () => {
  const at = restring(stops("ad"), stops("aed"));
  assert.ok(same(line(at(0)), line(stops("ad"))) < .01, "it sets off straight");
  const from = at(0)[1].at, square = (AT.e[0] - from[0]) * (AT.d[0] - AT.a[0]) + (AT.e[1] - from[1]) * (AT.d[1] - AT.a[1]) * K ** 2;
  assert.ok(Math.abs(square) < 1e-9, "at right angles in metres, not in degrees");
  for (const share of [.2, .5, .9]) for (const id of "ad") assert.ok(off(AT[id], line(at(share))) < .01);
  assert.deepEqual(at(1), stops("aed"));
});

test("a stop taken off: the line pulls straight between its neighbours; the first or the last one, back to the next", () => {
  const at = restring(stops("aed"), stops("ad"));
  assert.ok(same(line(at(0)), line(stops("aed"))) < .01);
  assert.ok(same(line(at(.9999)), line(stops("ad"))) < 1, "straight as it lands: nothing jumps when the bend is let go");
  assert.deepEqual(at(1), stops("ad"));
  assert.ok(same(line(restring(stops("abc"), stops("bc"))(.9999)), line(stops("bc"))) < 1);
  assert.ok(same(line(restring(stops("abc"), stops("ab"))(.9999)), line(stops("ab"))) < 1);
});

test("the order changed: it lets go of the one that was moved and of no other", () => {
  for (const moved of "bc") { // two neighbours trade places: which of them was moved, only the hand knows
    const at = restring(stops("abcd"), stops("acbd"), moved), stays = [..."abcd"].filter(id => id !== moved);
    for (const share of [0, .3, .6, .95]) for (const id of stays) assert.ok(off(AT[id], line(at(share))) < .01, `${moved} was moved, ${id} stays`);
    assert.ok(off(AT[moved], line(at(.5))) > 1, "it has let go of that one");
    assert.deepEqual(at(1), stops("acbd"));
  }
});

test("several changes at once, a friend's: all that keep their order stay on the line", () => {
  const at = restring(stops("abcd"), stops("beda")); // a to the end, c off, e in
  for (const share of [0, .3, .6, .95]) for (const id of "bd") assert.ok(off(AT[id], line(at(share))) < .01);
  assert.deepEqual(at(1), stops("beda"));
});

test("another walk is simply there, and so is the first one", () => {
  assert.equal(restring(stops("ab"), stops("cd")), null);
  assert.equal(restring([], stops("ab")), null);
  assert.equal(restring(stops("ab"), []), null);
});

test("saved: the real path draws over the dashes, which are still there ahead of it and gone where it has been", () => {
  const walk = { stops: [..."abc"].map(id => ({ point: AT[id] })), path: [AT.a, [42.3590, -71.0709], AT.b, [42.3582, -71.0688], AT.c] };
  const at = drawOver(walk), start = at(0), end = at(1);
  assert.deepEqual(start.dashes, walk.stops.map(stop => stop.point), "all of them as it sets off");
  assert.ok(start.line.every(spot => off(spot, [AT.a]) < .01), "and nothing of the path");
  assert.deepEqual([end.line, end.dashes], [walk.path, []], "nothing but the path when it's done");
  let left = Infinity;
  for (let share = 0; share <= 1; share += .05) {
    const { line, dashes } = at(share), pen = line.at(-1), long = dashes.slice(1).reduce((sum, spot, i) => sum + off(spot, [dashes[i]]), 0);
    assert.ok(long <= left, "they only ever get shorter");
    left = long;
    const second = off(pen, walk.path.slice(2)) < .01; // the pen is past the second stop: the first stretch is done
    assert.equal(dashes.length, share >= 1 ? 0 : second ? 2 : 3, `at ${share.toFixed(2)}`);
  }
  const reached = share => at(share).dashes[0];
  assert.ok(off(reached(.1), [AT.a, AT.b]) < .01 && off(reached(.95), [AT.b, AT.c]) < .01, "they wait on the straight line between the stops");
});

test("a walk put together around places you chose: only those are joined by dashes, and the path goes on from them", () => {
  const walk = { stops: [..."abc"].map(id => ({ point: AT[id] })), path: [AT.a, [42.3590, -71.0709], AT.b, [42.3582, -71.0688], AT.c] };
  const shares = stopShares(walk), whole = drawOver(walk);
  assert.deepEqual([shares[0], shares.at(-1)], [0, 1]);
  assert.ok(off(whole(shares[1]).line.at(-1), [AT.b]) < 1, "that much of it is drawn when it gets to the second stop");
  const two = drawOver(walk, 2);
  assert.deepEqual(two(0).dashes, [AT.a, AT.b]);
  assert.deepEqual([two(shares[1] / 2).line, two(shares[1] / 2).dashes.at(-1)], [whole(shares[1] / 2).line, AT.b], "the same pen");
  assert.deepEqual(two(shares[1] + .01).dashes, [], "nothing was joined past the second");
  for (const joined of [0, 1]) for (const share of [0, .4, 1]) assert.deepEqual(drawOver(walk, joined)(share).dashes, [], "one place has nothing to be joined to");
});

const flat = (...marks) => ({ path: marks.map(at => [0, at]), stops: marks.map(at => ({ point: [0, at] })) }); // along the equator, where a degree is a degree
test("what you've walked: the legs fill one after the other, and one you rode never does", () => {
  const { upTo, lines } = walkedLegs(flat(0, 1, 3, 4)), rode = walkedLegs({ ...flat(0, 1, 3, 4), ways: new Map([[1, []]]) });
  assert.deepEqual([-1, 0, 1, 2, 3].map(upTo), [0, 0, 1, 3, 4]);
  assert.deepEqual([0, .5, 1, 2].map(lines), [[], [[[0, 0], [0, .5]]], [[[0, 0], [0, 1]]], [[[0, 0], [0, 1]], [[0, 1], [0, 2]]]]);
  assert.deepEqual(lines(4), [[[0, 0], [0, 1]], [[0, 1], [0, 3]], [[0, 3], [0, 4]]]);
  assert.deepEqual([0, 1, 2, 3].map(rode.upTo), [0, 1, 1, 2], "arriving by T there's nothing new to turn green");
  assert.deepEqual(rode.lines(1.5), [[[0, 0], [0, 1]], [[0, 3], [0, 3.5]]]);
  const round = walkedLegs({ ...flat(0, 1, 3), ways: new Map([[1, [[1, 2], [1, 3]]]]) }); // new directions, from where you were by then
  assert.deepEqual(round.lines(round.upTo(2)), [[[0, 0], [0, 1]], [[1, 2], [1, 3]]], "the way you really went");
  assert.deepEqual([[], [[0, 0]]].map(path => walkedLegs({ ...flat(0, 1), path }).lines(1)), [[], []], "a walk without a line has none to turn green");
});
test("a walk that comes by a stop again is green as far as you've got, not on to the second time", () => {
  const { upTo, lines } = walkedLegs({ path: [0, 2, 3, 2, 0].map(at => [0, at]), stops: [0, 2, 3, 0].map(at => ({ point: [0, at] })) });
  assert.deepEqual(lines(upTo(1)), [[[0, 0], [0, 2]]]);
  assert.equal(upTo(3), 6);
});

test("edits cutting into each other: the line never jumps, and never lets go of a stop that stays", () => {
  let seed = 7;
  const random = () => (seed = seed * 16_807 % 2_147_483_647) / 2_147_483_647, pick = list => list[Math.floor(random() * list.length)];
  let shape = stops("abc"), order = "abc", looked = 0;
  const settled = new Set("abc"); // these have been reached, and nobody has moved them since
  for (let edit = 0; edit < 700; edit++) {
    const was = order, out = [..."abcde"].filter(id => !was.includes(id)), kind = pick(["add", "remove", "move"]);
    let moved = null;
    if (kind === "add" && out.length) { const i = Math.floor(random() * (was.length + 1)); order = was.slice(0, i) + pick(out) + was.slice(i); }
    else if (kind === "remove" && was.length > 2) { const id = pick([...was]); order = was.replace(id, ""); settled.delete(id); }
    else { moved = pick([...was]); const rest = was.replace(moved, ""), i = Math.floor(random() * (rest.length + 1)); order = rest.slice(0, i) + moved + rest.slice(i); if (order === was) continue; settled.delete(moved); }
    const at = restring(shape, stops(order), moved), until = random() < .3 ? 1 : random();
    assert.ok(same(line(at(0)), line(shape)) < .01, `${was} → ${order}: it sets off from what's on the screen`);
    assert.deepEqual(at(.99999).filter(knot => !knot.old).map(knot => knot.id).join(""), order);
    assert.ok(same(line(at(.99999)), line(stops(order))) < .1, `${was} → ${order}: it lands as the walk, with nothing left to jump`);
    for (const share of [0, until / 4, until / 2, until]) {
      const now = line(at(share));
      for (const id of settled) { looked++; assert.ok(off(AT[id], now) < .01, `${was} → ${order} at ${share.toFixed(2)}: the line has left ${id}`); }
    }
    shape = at(until);
    if (until === 1) { assert.equal(ids(shape), order); for (const id of order) settled.add(id); }
  }
  assert.ok(looked > 3000, `${looked} looks`);
});
