import assert from "node:assert/strict";
import test from "node:test";
import { usernameAvailable, cleanSharePhoto, fitWithin, friendIds, normalUsername, otherSide, relationship, savedCopy, savedId, sharedDay, sharePhotoPath, sharePhotoUrls, shareProjection, shareToWalk } from "./social.mjs";

test("usernames: lowercase letters, numbers and _, 3 to 20", () => {
  assert.equal(normalUsername("  @Maya_K "), "maya_k");
  assert.equal(normalUsername("ab"), null);
  assert.equal(normalUsername("no spaces"), null);
  assert.equal(normalUsername("x".repeat(21)), null);
});

test("a share carries named public places only: no location, no dropped pins, no time", () => {
  const walk = { title: "North End afternoon", area: "North End", stops: [
    { name: "Your location", point: [42.3601234, -71.0589876] },               // where you started: never shared
    { name: "Mike's Pastry", placeId: "p1", point: [42.3641693, -71.0542126] },
    { name: "Dropped pin", placeId: null, point: [42.365, -71.05] },
    { name: "Langone Park", placeId: "p2", point: [42.3687, -71.0553] },
  ] };
  const share = shareProjection({ walk, completion: { id: "c1", minutes: 52.4, completedAt: "2026-12-02T18:22:13Z", peopleWith: 2 } });
  assert.deepEqual(share.stops.map(stop => stop.placeId), ["p1", "p2"]);
  assert.deepEqual(share.stops[0].point, [42.36417, -71.05421]);
  assert.equal(share.source_key, "c1");
  assert.equal(share.minutes, 52);
  assert.equal(share.area, "North End");
  assert.ok(!JSON.stringify(share).includes("2026-12-02T18"), "no precise time");
  assert.ok(!("peopleWith" in share), "who you were with stays private");
  assert.equal(shareProjection({ walk: { stops: [walk.stops[0]] }, completion: { id: "c2" } }), null, "nothing shareable: no share");
  assert.equal(shareProjection({ walk: { ...walk, area: "Suggested for you" }, completion: { id: "c3" } }).area, null);
});

test("a share of a finish that kept the stops reached sends only those, never a skipped stop", () => {
  const walk = { title: "Loop", stops: [{ name: "A", placeId: "a", point: [42.36, -71.05] }, { name: "B", placeId: "b", point: [42.361, -71.05] },
    { name: "C", placeId: "c", point: [42.362, -71.05] }] };
  const share = shareProjection({ walk, completion: { id: "c4", walked: [walk.stops[0], walk.stops[2]] } });
  assert.deepEqual(share.stops.map(stop => stop.name), ["A", "C"]);
});

test("relationships read the same from both sides", () => {
  const rows = [{ requester: "me", addressee: "a", status: "pending" }, { requester: "b", addressee: "me", status: "pending" },
    { requester: "c", addressee: "me", status: "accepted" }];
  assert.equal(relationship(rows, "me", "a"), "requested");
  assert.equal(relationship(rows, "me", "b"), "incoming");
  assert.equal(relationship(rows, "me", "c"), "friends");
  assert.equal(relationship(rows, "me", "z"), "none");
  assert.deepEqual(friendIds(rows, "me"), ["c"]);
  assert.equal(otherSide({ requester: "b", addressee: "me", requester_profile: { display_name: "Bo" } }, "me").name, "Bo");
});

test("a friend's share becomes a walk to reuse, never theirs to finish", () => {
  const walk = shareToWalk({ id: "s1", title: "T", area: null, minutes: 40, owner_profile: { display_name: "Maya" },
    stops: [{ name: "A", placeId: "p1", point: [1, 2] }, { name: "B", placeId: "p2", point: [3, 4] }] });
  assert.equal(walk.id, "share:s1");
  assert.equal(walk.sharedBy, "Maya");
  assert.deepEqual(walk.path, [[1, 2], [3, 4]]);
  assert.ok(!("completedAt" in walk) && !("activityId" in walk));
});

test("shared day, never time", () => {
  const today = new Date(2026, 11, 3, 15);
  assert.equal(sharedDay("2026-12-03", today), "Today");
  assert.equal(sharedDay("2026-12-02", today), "Yesterday");
  assert.equal(sharedDay("2026-11-20", today), "Nov 20");
});

test("save for later: your own copy, places and order only, with where it came from", () => {
  const share = { id: "s1", title: "Cannoli run", area: "North End", minutes: 70, owner_profile: { display_name: "Maya" },
    stops: [{ name: "Mike's Pastry", placeId: "p1", point: [42.36, -71.05] }, { name: "Modern Pastry", placeId: "p2", point: [42.363, -71.054] }] };
  const copy = savedCopy(share);
  assert.equal(copy.id, savedId(share));
  assert.equal(copy.id, "saved:s1");
  assert.equal(copy.category, "Custom walk");
  assert.equal(copy.savedFrom, "Maya");
  assert.equal(copy.shareId, undefined); // not tied to the share: unsharing doesn't take it away
  assert.deepEqual(copy.stops.map(stop => stop.name), ["Mike's Pastry", "Modern Pastry"]);
  assert.ok(copy.stops.every(stop => !("note" in stop)));
});

test("share photos: fit 1200 px on the long side, never enlarged; junk sizes are refused", () => {
  assert.deepEqual(fitWithin(4032, 3024), { width: 1200, height: 900 });
  assert.deepEqual(fitWithin(3024, 4032), { width: 900, height: 1200 });
  assert.deepEqual(fitWithin(480, 360), { width: 480, height: 360 });
  assert.equal(fitWithin(0, 100), null);
  assert.equal(fitWithin(NaN, 100), null);
});

test("share photos: the path is owner/share/file.jpg, the shape the storage policies check", () => {
  const owner = "11111111-1111-4111-8111-111111111111", share = "22222222-2222-4222-8222-222222222222";
  const path = sharePhotoPath(owner, share, "33333333-3333-4333-8333-333333333333");
  assert.equal(path, `${owner}/${share}/33333333-3333-4333-8333-333333333333.jpg`);
  assert.match(path, /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[A-Za-z0-9_-]{1,64}\.jpg$/); // the migration's check
  assert.match(sharePhotoPath(owner, share), /\.jpg$/);
});

test("share photos: a path the viewer may not read gets no URL; an error gives none at all", async () => {
  const client = urls => ({ storage: { from: () => ({ createSignedUrls: async () => urls }) } });
  assert.deepEqual(await sharePhotoUrls(client({ data: [{ path: "a", signedUrl: "https://x/a" }, { path: "b", signedUrl: null, error: "Not found" }] }), ["a", "b"]),
    { a: "https://x/a" });
  assert.deepEqual(await sharePhotoUrls(client({ error: new Error("offline") }), ["a"]), {});
  assert.deepEqual(await sharePhotoUrls(client({ data: [] }), []), {});
});

test("username check at sign-up: invalid is never free; can't-tell is null, not a yes", async () => {
  const calls = [];
  const client = answer => ({ rpc: async (name, args) => { calls.push([name, args]); return answer; } });
  assert.equal(await usernameAvailable(client({ data: true }), "  @Maya_K "), true);
  assert.deepEqual(calls.at(-1), ["username_available", { name: "maya_k" }]);
  assert.equal(await usernameAvailable(client({ data: false }), "maya_k"), false);
  assert.equal(await usernameAvailable(client({ error: new Error("offline") }), "maya_k"), null);
  assert.equal(await usernameAvailable(client({ data: true }), "ab"), false); // too short: never asks
  assert.equal(calls.length, 3);
});

test("a link share never names who shared it", async () => {
  const { shareToWalk, savedCopy } = await import("./social.mjs");
  const share = { id: "s1", byLink: true, title: "Coffee crawl", area: "Back Bay", minutes: 60, owner_profile: { display_name: "Sam" },
    stops: [{ name: "A", placeId: "p1", point: [42.35, -71.07] }, { name: "B", placeId: "p2", point: [42.351, -71.071] }] };
  const walk = shareToWalk(share);
  assert.equal(walk.sharedBy, null);
  assert.doesNotMatch(JSON.stringify(walk) + JSON.stringify(savedCopy(share)), /Sam/);
});

// N3 (re-review 2026-12-19): the heart on a link walk kept over a reload saves the same copy it would have before.
test("a link walk kept over a reload saves the same copy as the share itself", async () => {
  const { shareToWalk, savedCopy, shareFromWalk } = await import("./social.mjs");
  const stops = [{ name: "A", placeId: "p1", point: [42.35, -71.07] }, { name: "B", placeId: "p2", point: [42.351, -71.071] }];
  for (const area of ["Back Bay", null]) {
    const share = { id: "s1", byLink: true, title: "Coffee crawl", area, minutes: 60, stops };
    assert.deepEqual(savedCopy(shareFromWalk(shareToWalk(share))), savedCopy(share));
  }
});

test("a redrawn photo is drawn over white: a PNG's clear parts never turn black in the JPEG", async () => {
  const calls = [];
  const context = {
    fillStyle: "#000000",
    fillRect: (...area) => calls.push(["fillRect", context.fillStyle, ...area]),
    drawImage: (_, ...area) => calls.push(["drawImage", ...area]),
  };
  globalThis.createImageBitmap = async () => ({ width: 800, height: 600, close() {} });
  globalThis.document = { createElement: () => ({ getContext: () => context, toBlob: (done, type) => done(new Blob(["jpeg"], { type })) }) };
  await cleanSharePhoto(new Blob(["png"], { type: "image/png" }), { max: 512 });
  assert.deepEqual(calls, [["fillRect", "white", 0, 0, 512, 384], ["drawImage", 0, 0, 512, 384]]);
});

test("a friend's phone can write anything: what isn't a named place on Earth never reaches the map", async () => {
  const { realStops, sharedWith } = await import("./social.mjs");
  const { placesFromLobby } = await import("./lobby.mjs");
  const { project, tileLayout } = await import("../app/map-math.js");
  const good = { name: "Old North Church", placeId: "p", point: [42.3663, -71.0544] };
  const bad = [null, 7, "x", {}, { ...good, point: null }, { ...good, point: [1e300, 1e300] }, { ...good, point: ["42", "-71"] }, { ...good, name: "  " }, { ...good, placeId: 3 }];
  assert.deepEqual(realStops([...bad, good]), [good]);
  assert.deepEqual(realStops("nope"), []);
  assert.equal(placesFromLobby({ stops: [...bad, good] }).length, 1);
  assert.ok(project([0, 1e300], 12).every(Number.isFinite));
  assert.ok(tileLayout({ center: [42, 1e300], zoom: 12 }, { width: 390, height: 600 }).tiles.length < 50); // used to never end
  assert.deepEqual(["friends", "link", "public", undefined].map(sharedWith), ["Shared with friends", "Shared by link", "Shared with everyone", "Shared with friends"]);
});
