// Photos kept in the account: what's promised about them, on one device and on several, through the app's own queue
// (lib/kept-photos.mjs) and the real database rules. Not covered here: Storage's API itself, and the page (e2e/photos.items.spec.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { actor, boot } from "./pglite.mjs";
import { memoryStorage, postgrestOver } from "./postgrest.mjs";
import { roomy } from "../../lib/roomy-storage.mjs";
import { createSaved } from "../../lib/saved.mjs";

const db = await boot(), as = actor(db);
const { postgrest } = postgrestOver(db);
const uuid = () => crypto.randomUUID();
const quiet = { set: () => 0, clear: () => {} };
const account = async (anonymous = false) => { const id = uuid(); await db.query("insert into auth.users (id, is_anonymous) values ($1, $2)", [id, anonymous]); return id; };

/** One browser with its own photos. album: { [walkId]: { title, shots } }, as lib/stop-photos.mjs keeps it. */
function phone(userId, { disk = memoryStorage(), photos = { album: {}, found: {} }, redraw = async item => new Blob([item.photo]) } = {}) {
  const net = { up: true, uploads: 0, before: null }, shown = { shots: [], found: {} };
  const client = userId ? postgrest({ user: userId, anonymous: false }) : null;
  if (client) {
    for (const name of ["rpc", "from"]) {
      const real = client[name];
      client[name] = (...args) => net.up ? real(...args) : new Proxy({}, { get: (_t, key) => key === "then"
        ? (done, no) => Promise.resolve({ data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 }).then(done, no) : () => client[name]() });
    }
    const storage = client.storage.from;
    client.storage.from = bucket => { const real = storage(bucket); return { ...real, upload: async (...args) => {
      await net.before?.(...args);
      if (!net.up) return { data: null, error: { message: "Failed to fetch" } };
      net.uploads++;
      return real.upload(...args);
    } }; };
  }
  const here = { album: () => photos.album, found: () => photos.found, saveAlbum: a => { photos.album = a; }, saveFound: f => { photos.found = f; }, show: next => Object.assign(shown, next) };
  const saved = createSaved({ client, userId, storage: roomy(disk), install: uuid(), timers: quiet, locks: null, win: null, doc: null, online: () => net.up, serverOffset: () => null,
    photos: { here, redraw, timers: quiet, online: () => net.up } });
  return { saved, disk, net, client, photos, shown,
    async sync() { await saved.sync.syncOnce(); await saved.photos?.run(); await saved.sync.syncOnce(); await saved.photos?.run(); },
    keep: on => saved.keepPhotos(on),
    shots: () => Object.values(photos.album).flatMap(entry => entry.shots.map(shot => shot.photo)),
    async everything() { await saved.photos.open(); return [...Object.values(photos.album).flatMap(entry => entry.shots.map(shot => shot.at)), ...shown.shots.map(item => item.shot.at)].sort(); } };
}
const at = n => new Date(Date.UTC(2026, 11, 20, 15, n)).toISOString();
const walk = (title, extra = {}) => ({ id: uuid(), walkId: "esplanade", title, area: "Back Bay", miles: 1.2, minutes: 40, stops: 3, status: "completed", completedAt: at(59), measured: false, ...extra });
const shot = (run, n, extra = {}) => ({ photo: `jpeg ${n}`, at: at(n), point: [42.355, -71.08], from: "Hatch Shell", to: "Dock", run, prompt: null, ...extra });
const snap = (device, done, n, extra) => { const { album } = device.photos, entry = album[done.walkId] ?? { title: done.title, shots: [] };
  device.photos.album = { ...album, [done.walkId]: { ...entry, shots: [...entry.shots, shot(done.id, n, extra)] } }; };
const files = async user => (await db.query("select name from storage.objects where bucket_id = 'activity-photos' and name like $1 order by name", [`${user}/%`])).rows.map(r => r.name);
const memories = async user => (await db.query("select key, value, deleted from public.profile_items where user_id = $1 and kind = 'memory' order by key", [user])).rows;

test("nothing is sent until the person says so, and then everything is, once, however often it runs", async () => {
  const me = await account(), iphone = phone(me), done = walk("Esplanade at dusk");
  snap(iphone, done, 1); snap(iphone, done, 2);
  iphone.saved.record(done);
  await iphone.sync();
  assert.deepEqual(await files(me), []);
  assert.equal(iphone.saved.photos.answer(), null, "not asked yet");
  iphone.keep(true);
  await iphone.sync(); await iphone.sync();
  assert.equal((await files(me)).length, 2);
  assert.equal(iphone.net.uploads, 2);
  assert.deepEqual(iphone.saved.photos.state(), { kept: 2, waiting: 0, failed: false, onlyThere: 0, unopened: 0 });
  assert.equal(iphone.shots().length, 2, "still in this browser too");
});

test("the record says between which stops, never the exact place", async () => {
  const me = await account(), iphone = phone(me), done = walk("Esplanade");
  snap(iphone, done, 1);
  iphone.saved.record(done); iphone.keep(true);
  await iphone.sync();
  const [{ value }] = await memories(me);
  assert.equal(value.from, "Hatch Shell"); assert.equal(value.walk, `walk:${done.id}`);
  assert.doesNotMatch(JSON.stringify(value), /42\.355|71\.08|point/);
});

test("another device shows them on the right walk, and doesn't keep a copy", async () => {
  const me = await account(), iphone = phone(me), laptop = phone(me), first = walk("First time", { completedAt: at(10) }), second = walk("Second time", { completedAt: at(50) });
  snap(iphone, first, 5); snap(iphone, second, 40);
  iphone.saved.record(first); iphone.saved.record(second); iphone.keep(true);
  await iphone.sync(); await laptop.sync();
  assert.deepEqual(await laptop.everything(), [at(5), at(40)]);
  assert.deepEqual(laptop.shown.shots.map(item => [item.shot.run, item.shot.at]).sort(), [[first.id, at(5)], [second.id, at(40)]].sort());
  assert.deepEqual(laptop.photos.album, {});
  await laptop.sync();
  assert.equal(laptop.net.uploads, 0);
});

test("taken with no signal: they wait, survive a restart, and go when it's back", async () => {
  const me = await account(), iphone = phone(me), done = walk("No signal");
  iphone.keep(true); await iphone.sync();
  iphone.net.up = false;
  snap(iphone, done, 1); snap(iphone, done, 2);
  iphone.saved.record(done);
  await iphone.sync();
  assert.deepEqual(await files(me), []);
  assert.equal(iphone.saved.photos.state().waiting, 2);
  const again = phone(me, { disk: iphone.disk, photos: iphone.photos });
  await again.sync();
  assert.equal((await files(me)).length, 2);
  assert.equal(again.saved.photos.state().kept, 2);
});

test("the page closed after the file landed and before its record: the same photo isn't sent as a second one", async () => {
  const me = await account(), iphone = phone(me), done = walk("Interrupted");
  snap(iphone, done, 1);
  iphone.saved.record(done); iphone.keep(true);
  iphone.net.before = async () => { iphone.net.before = null; iphone.saved.photos.stop(); };   // gone while it's on its way
  await iphone.saved.sync.syncOnce();
  await iphone.saved.photos.run();
  assert.equal((await files(me)).length, 1); assert.equal((await memories(me)).length, 0);
  const again = phone(me, { disk: iphone.disk, photos: iphone.photos });
  await again.sync();
  assert.equal((await files(me)).length, 1);
  assert.equal(again.saved.photos.state().kept, 1);
});

test("one photo deleted goes from the account, its file too, and from every device that had it; the others stay", async () => {
  const me = await account(), iphone = phone(me), laptop = phone(me), done = walk("Three photos");
  snap(iphone, done, 1); snap(iphone, done, 2); snap(iphone, done, 3);
  iphone.saved.record(done); iphone.keep(true);
  await iphone.sync(); await laptop.sync();
  laptop.saved.photos.remove({ at: at(2) });
  await laptop.sync(); await iphone.sync();
  assert.deepEqual(await iphone.everything(), [at(1), at(3)]);
  assert.deepEqual(iphone.shots(), ["jpeg 1", "jpeg 3"]);
  assert.equal((await files(me)).length, 2);
  await iphone.sync();
  assert.equal((await files(me)).length, 2, "and it doesn't come back");
});

test("a walk deleted takes its photos everywhere and no other walk's", async () => {
  const me = await account(), iphone = phone(me), laptop = phone(me), gone = walk("Goes"), stays = walk("Stays", { completedAt: at(30) });
  snap(iphone, stays, 20); snap(iphone, gone, 50);
  iphone.saved.record(stays); iphone.saved.record(gone); iphone.keep(true);
  await iphone.sync(); await laptop.sync();
  laptop.saved.update(old => ({ completions: old.completions.filter(c => c.id !== gone.id) }));
  await laptop.sync(); await iphone.sync();
  assert.deepEqual(await iphone.everything(), [at(20)]);
  assert.deepEqual(await laptop.everything(), [at(20)]);
  assert.equal((await files(me)).length, 1);
});

test("a walk deleted on a device that hadn't heard of its photo yet: the photo goes too", async () => {
  const me = await account(), iphone = phone(me), laptop = phone(me), done = walk("Not heard of");
  iphone.saved.record(done); iphone.keep(true);
  await iphone.sync(); await laptop.sync();
  laptop.saved.update(() => ({ completions: [] }));   // with no signal yet
  snap(iphone, done, 1); await iphone.sync();
  await laptop.sync(); await iphone.sync();
  assert.deepEqual(await files(me), []); assert.deepEqual(await iphone.everything(), []); assert.deepEqual(await laptop.everything(), []);
});

test("a walk deleted elsewhere while this phone was sending its photo: the photo doesn't outlive it", async () => {
  const me = await account(), iphone = phone(me), laptop = phone(me), done = walk("Race");
  iphone.keep(true); iphone.saved.record(done);
  await iphone.sync(); await laptop.sync();
  snap(iphone, done, 1);
  iphone.net.before = async () => { iphone.net.before = null;
    laptop.saved.update(old => ({ completions: [] })); await laptop.saved.sync.syncOnce(); };
  await iphone.saved.photos.run();       // the file landed; its walk is gone
  await iphone.sync(); await iphone.sync();
  assert.deepEqual(await files(me), []);
  assert.deepEqual((await memories(me)).filter(m => !m.deleted), []);
});

test("deleted here while it was being sent: the file goes again", async () => {
  const me = await account(), iphone = phone(me), done = walk("Changed my mind");
  snap(iphone, done, 1);
  iphone.saved.record(done); iphone.keep(true);
  iphone.net.before = async () => { iphone.net.before = null; iphone.saved.photos.remove({ at: at(1) }); };
  await iphone.saved.sync.syncOnce();
  await iphone.saved.photos.run();
  await iphone.sync();
  assert.deepEqual(await files(me), []); assert.deepEqual(iphone.shots(), []);
});

test("turned off: the account's copies go, each browser keeps its own; on again sends them afresh", async () => {
  const me = await account(), iphone = phone(me), laptop = phone(me), done = walk("On and off");
  snap(iphone, done, 1);
  iphone.saved.record(done); iphone.keep(true);
  await iphone.sync(); await laptop.sync();
  laptop.keep(false);
  await laptop.sync(); await iphone.sync();
  assert.deepEqual(await files(me), []);
  assert.deepEqual(iphone.shots(), ["jpeg 1"], "the phone's own photo stays on the phone");
  iphone.keep(true);
  await iphone.sync(); await laptop.sync();
  assert.equal((await files(me)).length, 1);
  assert.deepEqual(iphone.shots(), ["jpeg 1"]);
  assert.deepEqual(await laptop.everything(), [at(1)]);
});

test("before the account stops keeping them, the ones only it has can be saved; signing out asks only about what it doesn't have", async () => {
  const me = await account(), iphone = phone(me), done = walk("Esplanade");
  snap(iphone, done, 1); iphone.saved.record(done); iphone.keep(true);
  assert.equal(iphone.saved.photos.onlyHere().length, 1, "not there yet");
  await iphone.sync();
  assert.deepEqual(iphone.saved.photos.onlyHere(), []);
  snap(iphone, walk("Still on"), 2);
  assert.deepEqual(iphone.saved.photos.onlyHere(), ["jpeg 2"], "a walk that isn't finished has its photos only here");
  const laptop = phone(me);
  await laptop.sync();
  assert.equal(laptop.saved.photos.state().onlyThere, 1);
  assert.deepEqual((await laptop.saved.photos.files()).map(file => file.name), ["ontheway-1.jpg"]);
  assert.deepEqual(await iphone.saved.photos.files(), [], "this phone has its own");
});

test("a photo that can't be read doesn't hold up the others", async () => {
  const me = await account(), iphone = phone(me, { redraw: async item => { if (item.photo === "jpeg 1") throw new Error("unreadable"); return new Blob([item.photo]); } }), done = walk("Esplanade");
  snap(iphone, done, 1); snap(iphone, done, 2); iphone.saved.record(done); iphone.keep(true);
  await iphone.sync();
  assert.deepEqual({ ...iphone.saved.photos.state(), unopened: 0 }, { kept: 1, waiting: 1, failed: true, onlyThere: 0, unopened: 0 });
});

test("deleted after the file landed and before the account heard of it: the file goes too, whichever way it was deleted", async () => {
  for (const drop of [
    (device, done) => device.saved.update(old => ({ completions: old.completions.filter(item => item.id !== done.id) })),
    device => device.saved.photos.remove({ at: at(1) }),
    device => device.keep(false),
  ]) {
    const me = await account(), iphone = phone(me), done = walk("Esplanade");
    iphone.saved.record(done); iphone.keep(true); await iphone.sync();
    snap(iphone, done, 1);
    await iphone.saved.photos.run();   // the file is there; its record is still only here
    assert.equal((await files(me)).length, 1); assert.deepEqual(await memories(me), []);
    drop(iphone, done);
    await iphone.sync();
    assert.deepEqual(await files(me), []);
  }
});

test("Delete my walk history takes every photo and find, and a phone that hears later sends none back", async () => {
  const me = await account(), iphone = phone(me), laptop = phone(me), done = walk("All of it");
  snap(iphone, done, 1); iphone.photos.found = { swan: { photo: "a swan", foundAt: at(3) } };
  iphone.saved.record(done); iphone.keep(true);
  await iphone.sync(); await laptop.sync();
  assert.equal((await files(me)).length, 2);
  await laptop.saved.sync.deleteHistory(); await laptop.sync();
  iphone.photos.album = {}; iphone.photos.found = {};   // what the app does when it hears (app/use-saved.js onReset)
  await iphone.sync();
  assert.deepEqual(await files(me), []);
  assert.equal((await memories(me)).length, 0);
});

test("a guest's photos stay in the browser until they have an account and say yes", async () => {
  const photos = { album: {}, found: {} }, disk = memoryStorage(), guest = phone(null, { disk, photos }), done = walk("As a guest");
  snap(guest, done, 1); guest.saved.record(done); guest.keep(true);
  await guest.sync();
  const me = await account(), mine = phone(me, { disk, photos });
  const { moveNamespace } = await import("../../lib/item-store.mjs");
  moveNamespace(mine.saved.guest, mine.saved.store);
  await mine.sync();
  assert.deepEqual(await files(me), [], "a guest's yes isn't the account's");
  mine.keep(true); await mine.sync();
  assert.equal((await files(me)).length, 1);
});

test("nobody else can read, sign, replace or delete them, and one person can't fill the bucket", async () => {
  const me = await account(), other = await account(), iphone = phone(me), done = walk("Mine");
  snap(iphone, done, 1); iphone.saved.record(done); iphone.keep(true); await iphone.sync();
  const [file] = await files(me), theirs = postgrest({ user: other, anonymous: false }).storage.from("activity-photos");
  assert.equal((await theirs.createSignedUrls([file], 60)).data[0].signedUrl, null);
  assert.deepEqual((await theirs.remove([file])).data, []);
  assert.ok((await theirs.upload(`${me}/evil.jpg`, new Blob(["x"]))).error);
  await db.query("insert into storage.objects (bucket_id, name) select 'activity-photos', $1 || '/f/' || n || '.jpg' from generate_series(1, 2999) n", [me]);
  await assert.rejects(as(me, "insert into storage.objects (bucket_id, name) values ('activity-photos', $1)", [`${me}/one-more.jpg`]), /row-level security/);
  await as(other, "insert into storage.objects (bucket_id, name) values ('activity-photos', $1)", [`${other}/fine.jpg`]);
  // a record can only ever queue a file of its own
  await as(me, "select public.put_profile_items($1::jsonb)", [JSON.stringify([{ key: "memory:x", value: { type: "photo", path: `${other}/fine.jpg` }, base: null }])]);
  const [{ version }] = (await db.query("select version from public.profile_items where user_id = $1 and key = 'memory:x'", [me])).rows;
  await as(me, "select public.put_profile_items($1::jsonb)", [JSON.stringify([{ key: "memory:x", value: null, deleted: true, base: Number(version) }])]);
  assert.equal((await db.query("select 1 from public.file_deletions where path = $1", [`${other}/fine.jpg`])).rows.length, 0);
});
