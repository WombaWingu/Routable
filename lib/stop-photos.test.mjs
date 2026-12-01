import test from "node:test";
import assert from "node:assert/strict";
import { albumWalks, loadWalkPhotos, makeShot, saveWalkPhotos, shotsFor, withShot } from "./stop-photos.mjs";

const walk = { id: "w1", title: "Market to Harbor" };
const market = { name: "Boston Public Market" }, greenway = { name: "Rose Kennedy Greenway" };

test("walk photos: shots keep their stretch and place, in order, grouped per walk", () => {
  const a = makeShot("a", { from: market, to: greenway, point: [42.36, -71.05], at: "2026-12-01T10:00:00Z" });
  assert.deepEqual(a, { photo: "a", at: "2026-12-01T10:00:00Z", point: [42.36, -71.05], from: "Boston Public Market", to: "Rose Kennedy Greenway" });
  assert.equal(makeShot("x", { from: null, to: market }).from, null); // walking to the first stop
  let album = withShot({}, walk, a);
  album = withShot(album, walk, makeShot("b", { from: market, to: greenway, at: "2026-12-01T10:05:00Z" }));
  assert.deepEqual(shotsFor(album, "w1").map(shot => shot.photo), ["a", "b"]);
  assert.deepEqual(shotsFor(album, "nope"), []);
  album = withShot(album, { id: "w0", title: "Older" }, makeShot("c", { from: market, to: greenway, at: "2026-11-01T10:00:00Z" }));
  assert.deepEqual(albumWalks(album).map(item => item.id), ["w1", "w0"]);
});

test("walk photos: storage round trip; junk or no storage reads as empty", () => {
  const store = new Map();
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  saveWalkPhotos(withShot({}, walk, makeShot("a", { from: market, to: greenway })), storage);
  assert.equal(shotsFor(loadWalkPhotos(storage), "w1")[0].photo, "a");
  store.set("routable.walkPhotos.v1", "[1,2]");
  assert.deepEqual(loadWalkPhotos(storage), {});
  assert.deepEqual(loadWalkPhotos(undefined), {});
});
