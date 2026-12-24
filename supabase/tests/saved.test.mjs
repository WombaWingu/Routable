// What a person must never lose, on one device and on several, through the app's own core (lib/saved.mjs) and the real
// database functions. Each test is one promise of the foundation brief (§4, §16). Not covered here: Auth, Storage's API,
// two connections at once (supabase/pg17), and the page itself (e2e/sync.items.spec.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { boot } from "./pglite.mjs";
import { memoryStorage, postgrestOver } from "./postgrest.mjs";
import { roomy } from "../../lib/roomy-storage.mjs";
import { mergeProfiles } from "../../lib/profile-sync.mjs";
import { backToProfile, createSaved } from "../../lib/saved.mjs";

const db = await boot();
const { postgrest } = postgrestOver(db);
const uuid = () => crypto.randomUUID();
const quiet = { set: () => 0, clear: () => {} }; // cycles run when a test says so
const PROFILE = "routable-profile";

async function account() {
  const id = uuid();
  await db.query("insert into auth.users (id, is_anonymous) values ($1, false)", [id]);
  return id;
}
/** One browser. The same `disk` again is the same browser after a reload. */
function phone(userId, { disk = memoryStorage(), onReset, install = uuid(), answered = true } = {}) { // answered: the session has
  const net = { up: true };
  const client = userId && answered ? postgrest({ user: userId, anonymous: false }) : null;
  const saved = createSaved({ client, userId, storage: roomy(disk), install, onReset, timers: quiet, locks: null, win: null, doc: null,
    online: () => net.up, serverOffset: () => null });
  if (client) for (const name of ["rpc", "from"]) { // no signal: every request drops, as supabase-js answers it
    const real = client[name];
    client[name] = (...args) => net.up ? real(...args) : new Proxy({}, { get: (_t, key) => key === "then"
      ? (done, no) => Promise.resolve({ data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 }).then(done, no)
      : () => client[name]() });
  }
  return { saved, disk, net, client, sync: () => saved.sync.syncOnce(), profile: () => saved.profile(), titles: () => saved.profile().completions.map(c => c.title) };
}
const walk = (title, extra = {}) => ({ id: uuid(), walkId: "esplanade", title, area: "Back Bay", miles: 1.2, minutes: 40, stops: 3, status: "completed", completedAt: new Date().toISOString(), measured: false, ...extra });
const inAccount = async user => (await db.query("select key, value, deleted from public.profile_items where user_id = $1 and not deleted order by key", [user])).rows;

test("a walk finished on the phone is on the laptop, once, however often either of them syncs", async () => {
  const me = await account(), iphone = phone(me), laptop = phone(me);
  const done = walk("Esplanade at dusk");
  iphone.saved.record(done);
  iphone.saved.record(done);                                    // tapped twice
  for (const device of [iphone, laptop, iphone, laptop, iphone]) await device.sync();
  assert.deepEqual(iphone.titles(), ["Esplanade at dusk"]);
  assert.deepEqual(laptop.titles(), ["Esplanade at dusk"]);
  assert.equal((await inAccount(me)).length, 1);
  assert.equal(iphone.saved.where(done.id), "synced");
});

test("finished with no signal: kept here, never called saved to the account, and sent when the signal is back, after a restart too", async () => {
  const me = await account(), iphone = phone(me), done = walk("Seaport loop");
  iphone.net.up = false;
  iphone.saved.record(done);
  await iphone.sync();
  assert.equal(iphone.saved.where(done.id), "offline");
  assert.deepEqual(iphone.saved.unsaved(), { walks: ["Seaport loop"], others: 0 });
  const again = phone(me, { disk: iphone.disk });               // the browser was closed; this one has signal
  assert.deepEqual(again.titles(), ["Seaport loop"], "there before the account answers");
  await again.sync();
  assert.equal(again.saved.where(done.id), "synced");
  assert.deepEqual(again.saved.unsaved(), { walks: [], others: 0 });
  assert.equal((await inAccount(me)).length, 1);
});

test("the answer is lost after the save landed: the next sync finds it there, and makes no second walk", async () => {
  const me = await account(), iphone = phone(me), done = walk("Beacon Hill steps");
  await iphone.sync();
  iphone.client.drop = "put_profile_items";
  iphone.saved.record(done);
  await iphone.sync();
  assert.notEqual(iphone.saved.where(done.id), "synced");
  await iphone.sync();
  assert.equal(iphone.saved.where(done.id), "synced");
  assert.equal((await inAccount(me)).length, 1);
});

test("a walk deleted on the laptop stays deleted when the phone, which was offline with its old copy, comes back", async () => {
  const me = await account(), iphone = phone(me), laptop = phone(me), done = walk("Fenway evening");
  iphone.saved.record(done);
  await iphone.sync(); await laptop.sync();
  iphone.net.up = false;
  iphone.saved.update(old => ({ completions: old.completions.map(c => ({ ...c, comments: "lovely" })) }));
  laptop.saved.update(old => ({ completions: old.completions.filter(c => c.id !== done.id) }));
  await laptop.sync();
  iphone.net.up = true;
  await iphone.sync(); await laptop.sync();
  assert.deepEqual([iphone.titles(), laptop.titles()], [[], []]);
  assert.deepEqual(await inAccount(me), []);
});

test("different changes on two devices at the same time are all kept", async () => {
  const me = await account(), iphone = phone(me), laptop = phone(me);
  iphone.saved.update(old => ({ favorites: ["esplanade", ...old.favorites] }));
  laptop.saved.update(old => ({ favorites: ["seaport", ...old.favorites], plans: [{ walkId: "seaport", day: "2026-12-24" }] }));
  laptop.saved.record(walk("Harborwalk"));
  await iphone.sync(); await laptop.sync(); await iphone.sync();
  for (const device of [iphone, laptop]) {
    assert.deepEqual([...device.profile().favorites].sort(), ["esplanade", "seaport"]);
    assert.equal(device.profile().plans.length, 1);
    assert.deepEqual(device.titles(), ["Harborwalk"]);
  }
});

test("history deleted on one device goes from the other, photos and finds with it; the walk that's on there stays", async () => {
  const me = await account(), heard = [];
  const iphone = phone(me), laptop = phone(me, { onReset: event => heard.push(event) });
  iphone.saved.record(walk("Old walk"));
  await iphone.sync(); await laptop.sync();
  const now = walk("On now", { status: "in_progress", completedAt: undefined });
  laptop.saved.record(now);
  await iphone.saved.sync.deleteHistory();
  await laptop.sync(); await iphone.sync();
  assert.deepEqual([iphone.titles(), laptop.titles()], [[], []]);
  assert.equal(heard.length, 1);
  assert.deepEqual(heard[0].kept, [`walk:${now.id}`]);
  assert.deepEqual((await inAccount(me)).map(row => row.key).filter(key => key !== "reset:all"), [`walk:${now.id}`]); // reset:all is the delete's own marker
});

test("a guest who deletes their history sees it gone at once, not only after a reload", async () => {
  const guest = phone(null);
  guest.saved.record(walk("Not for long"));
  let told = 0;
  guest.saved.subscribe(() => told++);
  await guest.saved.sync.deleteHistory();
  assert.deepEqual([guest.titles(), told > 0], [[], true]);
});

test("a delete that can't reach the account deletes nothing anywhere", async () => {
  const me = await account(), iphone = phone(me);
  iphone.saved.record(walk("Kept"));
  await iphone.sync();
  iphone.net.up = false;
  await assert.rejects(iphone.saved.sync.deleteHistory(), /nothing was deleted/);
  assert.deepEqual(iphone.titles(), ["Kept"]);
  assert.equal((await inAccount(me)).length, 1);
});

test("one account never gets another's history: in the same browser, and by asking the database", async () => {
  const [ana, ben] = [await account(), await account()], disk = memoryStorage();
  const anas = phone(ana, { disk });
  anas.saved.record(walk("Ana's walk"));
  anas.net.up = false;                                          // never reached Ana's account
  const bens = phone(ben, { disk });
  await bens.sync();
  assert.deepEqual(bens.titles(), []);
  assert.deepEqual(await inAccount(ben), []);
  const { data } = await postgrest({ user: ben, anonymous: false }).from("profile_items").select("key").eq("user_id", ana);
  assert.deepEqual(data, []);
});

test("today's saved profile comes over whole: this browser's at once, the account's at the first sync; the old copy goes only then", async () => {
  const me = await account(), disk = memoryStorage();
  const here = walk("Only on this phone"), there = walk("From the laptop"), gone = walk("Deleted on the laptop");
  disk.setItem(PROFILE, JSON.stringify({ owner: me, name: "Sam", completions: [here, gone], favorites: ["esplanade"] }));
  await db.query("insert into public.profile_state (user_id, data) values ($1, $2)", [me, JSON.stringify({ completions: [there], favorites: ["seaport"], removed: [gone.id] })]);
  const iphone = phone(me, { disk });
  assert.ok(iphone.titles().includes("Only on this phone"), "no wait for the account");
  assert.ok(disk.getItem(PROFILE));
  iphone.net.up = false;
  await iphone.sync();
  assert.ok(disk.getItem(PROFILE), "offline: the old copy stays until everything is in the account");
  iphone.net.up = true;
  await iphone.sync();
  assert.deepEqual(iphone.titles().sort(), ["From the laptop", "Only on this phone"]);
  assert.deepEqual([...iphone.profile().favorites].sort(), ["esplanade", "seaport"]);
  await iphone.sync();
  assert.equal(disk.getItem(PROFILE), null);
  const laptop = phone(me);
  await laptop.sync();
  assert.deepEqual(laptop.titles().sort(), ["From the laptop", "Only on this phone"]);
});

test("the way back: with item saving off again, what's here becomes the old profile, deletions included", async () => {
  const me = await account(), iphone = phone(me), kept = walk("Kept"), gone = walk("Gone");
  iphone.saved.record(kept); iphone.saved.record(gone);
  iphone.saved.update(old => ({ completions: old.completions.filter(c => c.id !== gone.id), favorites: ["esplanade"] }));
  const back = backToProfile({ storage: iphone.disk, userId: me, name: "Sam" });
  assert.deepEqual(back.profile.completions.map(c => c.title), ["Kept"]);
  assert.deepEqual([back.profile.owner, back.profile.name, back.profile.favorites], [me, "Sam", ["esplanade"]]);
  assert.deepEqual(back.profile.removed, [gone.id]);
  assert.equal(backToProfile({ storage: memoryStorage() }), null);
  // the account's old row still says it was given again, before item saving
  assert.deepEqual(mergeProfiles(back.profile, { completions: [gone], turnedAt: { [gone.id]: Date.now() - 1000 } }).completions.map(c => c.title), ["Kept"]);
});

test("the way back on two phones: what you gave again since stays, what you took back stays gone, whichever of them opens first", async () => {
  const me = await account(), pause = () => new Promise(done => setTimeout(done, 5));
  const row = { removed: ["fav:esplanade", "plan:seaport"], turnedAt: { "fav:esplanade": Date.now() - 1000 } }; // the account's old row: both taken back before item saving
  await db.query("insert into public.profile_state (user_id, data) values ($1, $2)", [me, JSON.stringify(row)]);
  const iphone = phone(me), laptop = phone(me);
  await iphone.sync();
  iphone.saved.update({ favorites: ["esplanade", "north-end", "common"], plans: [{ walkId: "seaport", day: "2026-12-30", savedAt: new Date().toISOString() }] });
  await iphone.sync();
  await laptop.sync(); // hears of it all, then stays away
  await pause();
  iphone.saved.update({ favorites: ["esplanade", "common"] });
  await iphone.sync();
  iphone.net.up = false;
  iphone.saved.update({ favorites: ["esplanade"] }); // never sent
  await pause();
  const old = async ({ disk }) => { await pause(); return backToProfile({ storage: disk, userId: me }).profile; };
  for (const [first, second] of [[iphone, laptop], [laptop, iphone]]) {
    const saved = mergeProfiles(await old(first), row), { favorites, plans } = mergeProfiles(await old(second), saved);
    assert.deepEqual([favorites, plans.map(plan => plan.walkId)], [["esplanade"], ["seaport"]]);
  }
});

test("the way back before the import ever went up: the old copy, still here, knows when, so nothing taken back elsewhere returns", async () => {
  const me = await account(), disk = memoryStorage(), early = Date.now() - 2000;
  const copy = { owner: me, favorites: ["esplanade"], removed: ["fav:common"], turnedAt: { "fav:esplanade": early, "fav:common": early } };
  disk.setItem(PROFILE, JSON.stringify(copy));
  assert.deepEqual(phone(me, { disk, answered: false }).profile().favorites, ["esplanade"]); // item saving, no answer yet
  const row = { favorites: ["common"], removed: ["fav:esplanade"], turnedAt: { "fav:esplanade": early + 1000, "fav:common": early + 1000 } };
  assert.deepEqual(mergeProfiles(mergeProfiles(backToProfile({ storage: disk, userId: me }).profile, copy), row).favorites, ["common"]);
});

test("the way back after the account refused something from before: it's still here, so it stays", async () => {
  const me = await account(), disk = memoryStorage(), early = Date.now() - 2000;
  const row = { removed: ["fav:esplanade"], turnedAt: { "fav:esplanade": early } };
  await db.query("insert into public.profile_state (user_id, data) values ($1, $2)", [me, JSON.stringify(row)]);
  disk.setItem(PROFILE, JSON.stringify({ owner: me, favorites: ["esplanade"], turnedAt: { "fav:esplanade": early + 1000 } })); // given again here
  const iphone = phone(me, { disk });
  iphone.net.up = false;
  await iphone.sync();
  iphone.saved.store.reject("fav:esplanade", "Full");
  iphone.net.up = true;
  await iphone.sync();
  assert.equal(disk.getItem(PROFILE), null, "the old copy, the only one that knew when, is gone");
  assert.deepEqual(mergeProfiles(backToProfile({ storage: disk, userId: me }).profile, row).favorites, ["esplanade"]);
});

test("a guest's walks stay in this browser, and are offered (not added) when somebody signs in", async () => {
  const disk = memoryStorage(), visitor = phone(null, { disk });
  visitor.saved.record(walk("As a guest"));
  visitor.saved.update({ name: "Sam" });
  await visitor.sync();
  assert.equal(visitor.saved.where(), "device");
  assert.equal(phone(null, { disk }).profile().name, "Sam");
  const me = await account(), signedIn = phone(me, { disk });
  await signedIn.sync();
  assert.deepEqual(signedIn.titles(), []);
  assert.deepEqual(await inAccount(me), []);
  assert.deepEqual(signedIn.saved.unsaved().walks, ["As a guest"], "signing out now would lose it");
  assert.ok(signedIn.saved.guestLeft());
});

test("saved as a guest while a slow sign-in was still answering: that was this account's walk all along", async () => {
  const disk = memoryStorage(), early = phone(null, { disk });
  early.saved.record(walk("From before"));
  await new Promise(done => setTimeout(done, 5));
  const opened = Date.now();
  early.saved.record(walk("Just now"));
  const me = await account(), late = phone(me, { disk });
  late.saved.adopt(opened);
  await late.sync();
  assert.deepEqual(late.titles(), ["Just now"]);
  assert.equal(late.saved.guestLeft().entries().length, 1);
});

test("opened before the account's session answers: your walks show, a new one waits for the account, and goes up once it answers", async () => {
  const disk = memoryStorage(), me = await account(), before = phone(me, { disk });
  before.saved.record(walk("From before"));
  await before.sync();
  const early = phone(me, { disk, answered: false }), now = walk("On a weak signal");
  assert.deepEqual(early.titles(), ["From before"]);
  early.saved.record(now);
  await early.sync();
  assert.deepEqual([early.titles().length, early.saved.where(now.id), early.saved.sync.unreachable()], [2, "trying", true]);
  await assert.rejects(early.saved.sync.deleteHistory(), /weren’t deleted|couldn’t|Nothing/i);
  assert.equal(early.titles().length, 2);
  assert.equal((await inAccount(me)).length, 1);
  const late = phone(me, { disk });
  await late.sync();
  assert.equal(late.saved.where(now.id), "synced");
  assert.equal((await inAccount(me)).length, 2);
});

test("no room in this browser: the walk goes on in the account, and until it's there nothing says saved", async () => {
  const disk = memoryStorage(), me = await account(), iphone = phone(me, { disk });
  await iphone.sync();
  disk.setItem = () => { throw Object.assign(new Error("full"), { name: "QuotaExceededError" }); };
  const done = walk("Full phone");
  iphone.saved.record(done);
  assert.deepEqual(iphone.titles(), ["Full phone"]);
  assert.equal(iphone.saved.where(done.id), "full");
  await iphone.sync();
  assert.equal(iphone.saved.where(done.id), "synced");
  assert.equal((await inAccount(me)).length, 1);
});

test("a guest with no room makes some and tries again: the walk is written, and still there when the browser is opened again", async () => {
  const disk = memoryStorage(), guest = phone(null, { disk }), put = disk.setItem, done = walk("Kept after all");
  disk.setItem = () => { throw Object.assign(new Error("full"), { name: "QuotaExceededError" }); };
  guest.saved.record(done);
  await guest.saved.retry();
  assert.equal(guest.saved.where(done.id), "full", "still no room");
  disk.setItem = put;
  await guest.saved.retry();
  assert.equal(guest.saved.where(done.id), "device");
  assert.deepEqual(phone(null, { disk }).titles(), ["Kept after all"]);
});

test("an account that can't be reached is known to be, with nothing waiting to go up; and not any more once it answers", async () => {
  const iphone = phone(await account());
  iphone.net.up = false;
  await iphone.sync();
  assert.equal(iphone.saved.ready(), false);
  assert.equal(iphone.saved.sync.unreachable(), true);
  iphone.net.up = true;
  await iphone.sync();
  assert.deepEqual([iphone.saved.ready(), iphone.saved.sync.unreachable()], [true, false]);
});

test("an ended walk deleted on the laptop can't be picked back up on the phone; one that only ran out of room can", async () => {
  const me = await account(), iphone = phone(me), laptop = phone(me), at = Date.now();
  const one = walk("Deleted", { status: "ended_early" }), two = walk("In the history that went", { status: "ended_early" });
  iphone.saved.record(one);
  iphone.saved.record(two);
  await iphone.sync(); await laptop.sync();
  assert.equal(iphone.saved.wasDeleted(one.id, at), false);
  laptop.saved.update(old => ({ completions: old.completions.filter(item => item.id !== one.id) }));
  await laptop.sync(); await iphone.sync();
  assert.equal(iphone.saved.wasDeleted(one.id, at), true);
  assert.equal(iphone.saved.wasDeleted(two.id, at), false);
  assert.equal(iphone.saved.wasDeleted(uuid(), at), false, "never here: nothing says it was deleted");
  await laptop.saved.sync.deleteHistory();
  await iphone.sync();
  assert.equal(iphone.saved.wasDeleted(two.id, at), true);
});

test("the same walk ends twice (ended here, then finished after Resume): one entry, the later one", async () => {
  const me = await account(), iphone = phone(me), id = uuid();
  iphone.saved.record(walk("North End", { id, status: "ended_early", completedAt: undefined, endedAt: "2026-12-20T18:00:00.000Z", visited: [0, 1] }));
  await iphone.sync();
  iphone.saved.record(walk("North End", { id, status: "completed", completedAt: "2026-12-20T19:00:00.000Z", endedAt: undefined, visited: [0, 1, 2] }));
  await iphone.sync();
  const all = iphone.profile().completions;
  assert.equal(all.length, 1);
  assert.equal(all[0].status, "completed");
  assert.equal(all[0].endedAt, undefined);
});
