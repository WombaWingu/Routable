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
