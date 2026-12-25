import test from "node:test";
import assert from "node:assert/strict";

// Each tab of a browser runs its own copy of the code, over the same localStorage.
const tab = name => import(`./profile-store.mjs?${name}`);
async function twoTabs(run) {
  const kept = new Map();
  let full = false;
  globalThis.localStorage = { getItem: key => kept.get(key) ?? null, removeItem: key => kept.delete(key),
    setItem: (key, value) => { if (full) throw new Error("QuotaExceededError"); kept.set(key, value); } };
  try { await run({ older: await tab("older"), newer: await tab("newer"), noRoom: is => { full = is; } }); } finally { delete globalThis.localStorage; }
}
const hearts = profile => profile?.favorites ?? null;

test("a tab is told what another one saved since, until it has saved something itself", () => twoTabs(({ older, newer }) => {
  older.saveProfile({ favorites: ["w1"] });
  assert.equal(older.savedElsewhere(), null); // its own
  assert.deepEqual(hearts(newer.loadProfile()), ["w1"]);
  assert.equal(newer.savedElsewhere(), null); // it has read that one
  newer.saveProfile({ favorites: ["w1", "w2"] });
  assert.deepEqual(hearts(older.savedElsewhere()), ["w1", "w2"]);
  assert.deepEqual(hearts(older.savedElsewhere()), ["w1", "w2"]); // looking isn't taking it in
  older.saveProfile({ favorites: ["w1", "w2", "w3"] });
  assert.equal(older.savedElsewhere(), null);
  localStorage.removeItem("routable-profile"); // signed out in the other tab
  assert.equal(older.savedElsewhere(), null);
}));

test("what another tab saved for someone else is never read", () => twoTabs(({ older, newer }) => {
  older.loadProfile();
  newer.saveProfile({ owner: "acct-1", favorites: ["w1"] });
  for (const someone of [undefined, null, "acct-2"]) assert.equal(older.savedElsewhere(someone), null);
  assert.deepEqual(hearts(older.savedElsewhere("acct-1")), ["w1"]);
  newer.saveProfile({ favorites: ["w2"] }); // a guest's
  assert.equal(older.savedElsewhere("acct-1"), null);
  assert.deepEqual(hearts(older.savedElsewhere()), ["w2"]);
}));

test("a save this browser had no room for doesn't hide what another tab saved", () => twoTabs(({ older, newer, noRoom }) => {
  older.saveProfile({ favorites: ["w1"] });
  newer.saveProfile({ favorites: ["w2"] });
  noRoom(true);
  assert.equal(older.saveProfile({ favorites: ["w3"] }), false);
  assert.deepEqual(hearts(older.savedElsewhere()), ["w2"]);
}));

test("an empty or broken entry costs itself and never the rest, in any list; what's sound opens as it was kept", () => twoTabs(({ older }) => {
  const sound = { completions: [{ id: "w" }], customWalks: [{ id: "c", stops: [{ name: "One" }] }], favorites: ["c"], ranking: ["c"], plans: [{ walkId: "c", day: "2027-03-01" }], lists: [{ id: "l", walkIds: ["c"] }], removed: ["x"] };
  const open = kept => { localStorage.setItem("routable-profile", JSON.stringify({ ...sound, ...kept })); const profile = older.loadProfile(); return Object.fromEntries(Object.keys(sound).map(key => [key, profile[key]])); };
  for (const key of Object.keys(sound)) {
    assert.deepEqual(open({ [key]: [null, ...sound[key]] }), sound, `an empty one in ${key}`);
    for (const none of [null, 3, "x", true, {}]) assert.deepEqual(open({ [key]: none }), { ...sound, [key]: [] }, `${key} is ${JSON.stringify(none)}`);
  }
  assert.deepEqual(open({ customWalks: [3, [], { id: "c", stops: [null, { name: "One" }] }], lists: [{ id: "l", walkIds: [null, "c"] }], removed: ["x", 5, {}] }), sound, "nor one inside a walk or a list, nor a mark that's no word");
  const words = open({ customWalks: [{ id: "c", title: {}, tStation: [{}], tLines: ["Green", {}], stops: [{ name: {} }] }], completions: [{ id: "w", comments: {} }], plans: [{ walkId: "c", day: {} }], lists: [{ id: "l", name: {}, walkIds: "x" }] });
  assert.deepEqual([words.customWalks, words.completions, words.plans, words.lists], [[{ id: "c", title: null, tStation: null, tLines: ["Green"], stops: [{ name: null }] }], [{ id: "w", comments: null }], [{ walkId: "c", day: null }], [{ id: "l", name: null, walkIds: [] }]], "words that are none can't be shown, sorted or split");
  localStorage.setItem("routable-profile", JSON.stringify({ taste: { off: {}, notFor: ["a", null] } })); assert.deepEqual(older.loadProfile().taste, { off: [], notFor: ["a"] });
  localStorage.setItem("routable-profile", JSON.stringify({ taste: 5 })); assert.deepEqual(older.loadProfile().taste, {});
}));
