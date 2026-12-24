import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { clearPerson, COMPANY, FINDS, forgetMemories, keepEdit, keepOnMap, keepUnseen, loadMark, onYourMap, openEdit, ownKey, photosHere, PHOTOS, RECENTS, saveMark, setAside, setOwner, takeBack, takeGuestThings, YOUR_MAP } from "./own-storage.mjs";
import { accountMark, unsavedIn } from "./profile-sync.mjs";

const box = (start = {}) => {
  const map = new Map(Object.entries(start));
  return { get length() { return map.size; }, key: i => [...map.keys()][i] ?? null, getItem: k => map.get(k) ?? null, removeItem: k => map.delete(k),
    setItem: (k, v) => map.set(k, v), keys: () => [...map.keys()].sort() };
};
const album = (run, photo = "data:p") => JSON.stringify({ w1: { title: "W", shots: [{ photo, at: `2026-12-20T10:0${run}:00Z`, run }] } });
afterEach(() => setOwner(null));

test("each account reads its own photos in this browser, and a guest the plain key", () => {
  assert.equal(ownKey(PHOTOS), PHOTOS);
  setOwner("a");
  assert.equal(ownKey(PHOTOS), `${PHOTOS}:a`);
});

test("a guest's photos join the account's, none twice, and leave the guest's key", () => {
  const storage = box({ [PHOTOS]: album("1"), [`${PHOTOS}:a`]: album("2"), [COMPANY]: "date", [RECENTS]: "[1]", [`${RECENTS}:a`]: "[2]" });
  assert.equal(takeGuestThings("a", storage), true);
  takeGuestThings("a", storage);
  assert.deepEqual(JSON.parse(storage.getItem(`${PHOTOS}:a`)).w1.shots.map(shot => shot.run), ["1", "2"]);
  assert.equal(storage.getItem(PHOTOS), null);
  assert.equal(storage.getItem(`${COMPANY}:a`), "date");
  assert.equal(storage.getItem(`${RECENTS}:a`), "[2]", "the account's own searches stay");
});

test("photos that don't fit under the account stay where they were", () => {
  const storage = box({ [PHOTOS]: album("1"), [`${PHOTOS}:a`]: album("2") }), put = storage.setItem;
  storage.setItem = (key, value) => { if (key === `${PHOTOS}:a`) throw new Error("full"); put(key, value); };
  assert.equal(takeGuestThings("a", storage), false);
  assert.deepEqual([JSON.parse(storage.getItem(PHOTOS)).w1.shots.length, JSON.parse(storage.getItem(`${PHOTOS}:a`)).w1.shots.length], [1, 1]);
});

test("signing out leaves nothing of yours, and everything of the next account's and the phone's own settings", () => {
  const storage = box({ "routable-profile": "{}", [`${PHOTOS}:a`]: album("1"), [`${PHOTOS}:b`]: album("2"), [PHOTOS]: album("3"), [`${FINDS}:a`]: "{}", "rt2:a:i:walk:1": "{}", "rt2:b:i:walk:2": "{}", "rt2:guest:i:walk:3": "{}",
    "routable.walkSession.v1.a": "{}", "routable.walkSession.v1.guest": "{}", "routable-kept:a": "{}", "routable-kept:b": "{}", "routable-synced:a": "{}", "routable.theme.v1": "dark", "rt2:analytics": "off" });
  clearPerson("a", storage);
  assert.deepEqual(storage.keys(), ["routable-kept:b", "routable.theme.v1", `${PHOTOS}:b`, "rt2:analytics", "rt2:b:i:walk:2"].sort());
});

test("deleting your history keeps the photos of the walk that's on", () => {
  const storage = box({ [PHOTOS]: JSON.stringify({ w1: { title: "W", shots: [{ photo: "a", run: "old" }, { photo: "b", run: "now" }] } }), [FINDS]: "{}" });
  forgetMemories({ who: null, keepRun: "now", storage });
  assert.deepEqual(photosHere(null, storage), ["b"]);
  assert.equal(storage.getItem(FINDS), null);
});

test("an account whose session ended keeps what it hadn't saved, for when it's back", () => {
  const storage = box();
  setAside("a", { completions: [{ id: "1" }] }, storage);
  assert.equal(takeBack("b", storage), null, "never the next account's");
  const kept = takeBack("a", storage);
  assert.equal(kept.profile.completions.length, 1);
  kept.clear();
  assert.equal(takeBack("a", storage), null);
});

test("offline, signing out names only the walks the account never got", () => {
  const storage = box(), one = { id: "1", title: "One", completedAt: "2026-12-20T10:00:00Z" }, two = { id: "2", title: "Two", completedAt: "2026-12-21T10:00:00Z" };
  assert.deepEqual(unsavedIn({ completions: [one] }, null).walks, ["One"], "never heard from the account");
  saveMark("a", accountMark({ completions: [one], favorites: ["x"] }), storage);
  assert.deepEqual(unsavedIn({ name: "Guest", owner: "a", favorites: ["x"], completions: [one] }, loadMark("a", storage)), { walks: [], others: 0 });
  assert.deepEqual(unsavedIn({ favorites: ["x", "y"], completions: [two, one] }, loadMark("a", storage)), { walks: ["Two"], others: 1 });
  assert.deepEqual(unsavedIn({ favorites: ["x"], completions: [{ ...one, completedAt: "2026-12-20T11:00:00Z" }] }, loadMark("a", storage)).walks, ["One"], "ended, saved, then finished since");
});

test("an open edit comes back whole, and anything that isn't one is nothing", () => {
  const storage = box(), stop = { name: "A", latitude: 42.36, longitude: -71.06 };
  const open = { view: "edit", draftPlaces: [stop], draftTitle: "Mine", editHistory: [{ places: [stop, stop], message: "Removed B" }], owner: "a" };
  keepEdit(open, storage);
  assert.deepEqual(openEdit(storage), open);
  keepEdit(null, storage);
  assert.equal(openEdit(storage), null);
  for (const broken of ["{", "[]", JSON.stringify({ ...open, draftPlaces: [{ name: "A" }] }), JSON.stringify({ ...open, view: "detail" }), JSON.stringify({ ...open, editHistory: [{}] })]) {
    storage.setItem("routable.edit.v1", broken);
    assert.equal(openEdit(storage), null, broken);
  }
  assert.equal(openEdit(undefined), null);
});

test("signing out never deletes another account's walks still kept here", () => {
  const storage = box({ "routable-profile": JSON.stringify({ owner: "a", completions: [{ id: "1" }] }), "routable-kept:c": "{}" });
  clearPerson("b", storage);
  assert.ok(storage.getItem("routable-profile"));
  assert.ok(storage.getItem("routable-kept:c"));
  clearPerson("a", storage);
  assert.equal(storage.getItem("routable-profile"), null);
});

test("set aside in a browser with no room for two copies: it moves, so nothing is lost", () => {
  const profile = { owner: "a", completions: [{ id: "1", title: "x".repeat(400) }] };
  const storage = box({ "routable-profile": JSON.stringify(profile) });
  const put = storage.setItem;
  storage.setItem = (key, value) => { // room for one copy
    const used = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(k => k !== key).reduce((n, k) => n + storage.getItem(k).length, 0);
    if (used + value.length > 600) throw new Error("QuotaExceededError");
    put.call(storage, key, value);
  };
  setAside("a", profile, storage);
  assert.deepEqual(takeBack("a", storage).profile, profile);
});

test("what Me's map remembers is this phone's and this person's: what it still has to set down, and where the pictures stood", () => {
  const storage = box(), nothing = { unseen: {}, spots: {} };
  assert.deepEqual(onYourMap(storage), nothing);
  for (const damaged of ["{", "null", "7", '"x"', "[1,2]", '{"spots":null,"unseen":null}', '{"spots":"x","unseen":[1]}', '{"spots":{"Back Bay":"x","Fenway":[1],"Allston":[1,null],"Seaport":null}}'])
    assert.deepEqual(onYourMap(box({ [YOUR_MAP]: damaged })), nothing, `${damaged}: Me opens all the same`);
  keepUnseen(["Back Bay"], "w1", storage);
  keepOnMap({ spots: { "North End": [.5, -.25] } }, storage);
  keepUnseen(["Fenway", "Allston"], "w2", storage);
  assert.deepEqual(onYourMap(storage), { unseen: { "Back Bay": "w1", Fenway: "w2", Allston: "w2" }, spots: { "North End": [.5, -.25] } });
  setOwner("a");
  assert.deepEqual(onYourMap(storage), nothing, "nobody else's");
  takeGuestThings("a", storage);
  assert.deepEqual(Object.keys(onYourMap(storage).unseen), ["Back Bay", "Fenway", "Allston"], "a guest's walks and this come along to the account");
  forgetMemories({ storage });
  assert.deepEqual(onYourMap(storage), nothing);
  keepUnseen(["Back Bay"], "w1", storage);
  clearPerson("a", storage);
  assert.equal(storage.getItem(`${YOUR_MAP}:a`), null, "nothing of yours stays after signing out");
  storage.setItem = () => { throw new Error("full"); };
  assert.doesNotThrow(() => keepUnseen(["Back Bay"], "w1", storage));
});
