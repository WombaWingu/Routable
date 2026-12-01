import test from "node:test";
import assert from "node:assert/strict";
import { albumWalks, loadStopPhotos, photosFor, saveStopPhotos, stopKey, withStopPhoto } from "./stop-photos.mjs";

const walk = { id: "w1", title: "Market to Harbor" };
const market = { name: "Boston Public Market", placeId: "p1" };
const pin = { name: "Dropped pin", placeId: null };

test("stop photos: keyed by place id (or name), replaced not duplicated, grouped per walk", () => {
  assert.equal(stopKey(market), "p1");
  assert.equal(stopKey(pin), "Dropped pin");
  let album = withStopPhoto({}, walk, market, "a", "2026-12-01T10:00:00Z");
  album = withStopPhoto(album, walk, pin, "b", "2026-12-01T10:20:00Z");
  album = withStopPhoto(album, walk, market, "c", "2026-12-01T10:30:00Z");
  assert.deepEqual(Object.keys(photosFor(album, "w1")), ["p1", "Dropped pin"]);
  assert.equal(photosFor(album, "w1").p1.photo, "c");
  assert.deepEqual(photosFor(album, "nope"), {});
  album = withStopPhoto(album, { id: "w2", title: "Older" }, market, "d", "2026-11-01T10:00:00Z");
  assert.deepEqual(albumWalks(album).map(item => item.id), ["w1", "w2"]);
  assert.deepEqual(albumWalks(album)[0].photos.map(item => item.photo), ["b", "c"]);
});

test("stop photos: storage round trip; junk or no storage reads as empty", () => {
  const store = new Map();
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  saveStopPhotos(withStopPhoto({}, walk, market, "a"), storage);
  assert.equal(photosFor(loadStopPhotos(storage), "w1").p1.photo, "a");
  store.set("routable.stopPhotos.v1", "[1,2]");
  assert.deepEqual(loadStopPhotos(storage), {});
  assert.deepEqual(loadStopPhotos(undefined), {});
});
