import test from "node:test";
import assert from "node:assert/strict";
import { accountMark, hasHistory, mergeProfiles, mergeTabs, pushProfile, remoteShape, sameProfile, unsavedIn, walkSource, withTombstone, withTurns } from "./profile-sync.mjs";
import { stillPlanned, withPlan } from "./walk-days.mjs";

const done = (id, walkId, completedAt) => ({ id, walkId, completedAt });

test("a guest's two local walks survive signing in to an account with its own walk", () => {
  const local = { completions: [done("a", "w1", "2026-12-01"), done("b", "w2", "2026-12-03")] };
  const remote = { completions: [done("c", "w3", "2026-12-02")] };
  const merged = mergeProfiles(local, remote);
  assert.deepEqual(merged.completions.map(item => item.id), ["b", "c", "a"]); // newest first
});

test("the same walk finished on both devices is kept once", () => {
  const same = done("a", "w1", "2026-12-01");
  const merged = mergeProfiles({ completions: [same] }, { completions: [{ ...same }] });
  assert.equal(merged.completions.length, 1);
});

test("ranking: the account's order wins, walks ranked only here go at the end", () => {
  const merged = mergeProfiles({ ranking: ["w2", "w1", "w9"] }, { ranking: ["w1", "w2"] });
  assert.deepEqual(merged.ranking, ["w1", "w2", "w9"]);
});

test("something deleted on one device stays deleted after a merge", () => {
  const local = { completions: [done("a", "w1", "2026-12-01")], removed: [] };
  const remote = { completions: [], removed: ["a", "custom:1"] };
  const merged = mergeProfiles({ ...local, customWalks: [{ id: "custom:1" }] }, remote);
  assert.equal(merged.completions.length, 0);
  assert.equal(merged.customWalks.length, 0);
});

test("favorites and saved walks are unions; a planned day keeps the newest choice", () => {
  const merged = mergeProfiles(
    { favorites: ["w1"], plans: [{ walkId: "w1", day: "2026-12-20", savedAt: "2026-12-18T10:00:00Z" }] },
    { favorites: ["w2", "w1"], plans: [{ walkId: "w1", day: "2026-12-19", savedAt: "2026-12-17T10:00:00Z" }, { walkId: "w2", day: null, savedAt: "x" }] },
  );
  assert.deepEqual(merged.favorites, ["w1", "w2"]);
  assert.equal(merged.plans.find(plan => plan.walkId === "w1").day, "2026-12-20");
  assert.equal(merged.plans.length, 2);
});

test("the guest name never goes to the account", () => {
  assert.equal("name" in remoteShape({ name: "Pat", completions: [] }), false);
});

test("walk source is read from the walk's id", () => {
  assert.equal(walkSource({ id: "north-end-loop" }), "premade");
  assert.equal(walkSource({ id: "custom:123" }), "custom");
  assert.equal(walkSource({ id: "saved:abc" }), "shared_copy");
});

test("an empty profile has nothing to keep; a deletion still has to travel", async () => {
  const { hasHistory } = await import("./profile-sync.mjs");
  assert.equal(hasHistory({ completions: [], removed: [] }), false);
  assert.equal(hasHistory({ completions: [], removed: ["a"] }), true);
  assert.equal(hasHistory({ taste: { off: [], notFor: [] } }), false);
  assert.equal(hasHistory({ taste: { off: [], notFor: ["w1"] } }), true, "a walk you hid is hidden on your other phones too");
});

test("an un-hearted walk or a cleared day doesn't come back from another phone", () => {
  const merged = mergeProfiles({ favorites: [], plans: [], removed: ["fav:w1", "plan:w2"] },
    { favorites: ["w1"], plans: [{ walkId: "w2", day: "2026-12-20", savedAt: "a" }] });
  assert.deepEqual(merged.favorites, []);
  assert.deepEqual(merged.plans, []);
});

// ---- taken back, then given again ----

/** What can be taken back and given again, as app/page.jsx changes it: [whether it's there, how it changes]. */
const flips = {
  "fav:w1": [p => p.favorites.includes("w1"), on => ({ favorites: on ? ["w1"] : [] })],
  "plan:w1": [p => p.plans.some(plan => plan.walkId === "w1"), (on, now) => ({ plans: on ? withPlan([], { walkId: "w1", day: "2026-12-30" }, new Date(now)) : [] })],
  "saved:s1": [p => p.customWalks.some(walk => walk.id === "saved:s1"), on => ({ customWalks: on ? [{ id: "saved:s1" }] : [] })],
  "notfor:w1": [p => p.taste.notFor.includes("w1"), on => ({ taste: { off: [], notFor: on ? ["w1"] : [] } })],
};
/** A phone as app/use-saved.js runs it: a tap changes the copy here; a save merges with the account's and takes the answer in, unless it's lost. */
function phone(key, start) {
  const [has, change] = flips[key];
  let here = structuredClone(start);
  return {
    on: () => has(here),
    tap: now => { const on = !has(here); here = withTurns(here, { ...here, ...change(on, now), removed: withTombstone(here.removed, key, !on) }, now); return on; },
    save(account, lost = false) {
      const merged = mergeProfiles(here, account.data);
      account.data = structuredClone(remoteShape(merged));
      if (!lost) here = mergeProfiles(here, account.data);
    },
  };
}
const NOBODY = { completions: [], ranking: [], customWalks: [], favorites: [], myEvents: [], plans: [], removed: [], lists: [], taste: { off: [], notFor: [] } };

test("what you take back and give again stays: a heart, a day, a friend's walk you kept, Not for me", () => {
  for (const [key, [has]] of Object.entries(flips)) {
    const mine = phone(key, NOBODY), account = { data: {} };
    for (const [now, wanted] of [true, false, true, false, true].entries()) {
      assert.equal(mine.tap(now + 1), wanted);
      mine.save(account);
      assert.deepEqual([mine.on(), has(account.data)], [wanted, wanted], `${key}, tap ${now + 1}`);
    }
  }
});

test("one taken back before times were kept can be given again too", () => {
  for (const [key, [has]] of Object.entries(flips)) {
    const mine = phone(key, { ...NOBODY, removed: [key] }), account = { data: { ...NOBODY, removed: [key] } };
    mine.save(account);
    assert.equal(mine.on(), false, "until then it stays gone");
    mine.tap(1);
    mine.save(account);
    assert.deepEqual([mine.on(), has(account.data), account.data.removed], [true, true, []], key);
  }
});

test("two phones, taps and saves in any order, answers lost on the way: both end up as you last left it", () => {
  const steps = [["tap", 0], ["tap", 1], ["save", 0], ["save", 1], ["lost", 0]];
  for (const [key, [has, change]] of Object.entries(flips)) for (const start of [NOBODY, { ...NOBODY, ...change(true, 0) }, { ...NOBODY, removed: [key] }]) { // never given; given, or taken back, before times were kept
    for (let order = 0; order < steps.length ** 5; order++) {
      const phones = [phone(key, start), phone(key, start)], account = { data: structuredClone(start) }, taken = [];
      let wanted = phones[0].on();
      for (let i = 0, rest = order; i < 5; i++, rest = Math.floor(rest / steps.length)) {
        const [what, who] = steps[rest % steps.length];
        taken.push(what + who);
        if (what === "tap") wanted = phones[who].tap(i + 1); else phones[who].save(account, what === "lost");
      }
      for (const who of [0, 1, 0]) phones[who].save(account);
      const ended = [phones[0].on(), phones[1].on(), has(account.data)];
      if (ended.some(on => on !== wanted)) assert.deepEqual(ended, [wanted, wanted, wanted], `${key}: ${taken.join(", ")}`);
    }
  }
});

test("a phone whose clock is behind still has the last word when it's the last one you used", () => {
  const ahead = phone("fav:w1", { ...NOBODY, favorites: ["w1"] }), behind = phone("fav:w1", { ...NOBODY, favorites: ["w1"] }), account = { data: { ...NOBODY, favorites: ["w1"] } };
  ahead.tap(5000);
  ahead.save(account);
  behind.save(account);
  assert.equal(behind.on(), false);
  behind.tap(20);
  behind.save(account);
  ahead.save(account);
  assert.deepEqual([behind.on(), ahead.on()], [true, true]);
});

test("given for the first time on a phone that hasn't heard it was taken back on another: it stays", () => {
  for (const [key, [has]] of Object.entries(flips)) {
    const mine = phone(key, NOBODY), other = phone(key, NOBODY), account = { data: structuredClone(NOBODY) };
    other.tap(1); other.tap(2); other.save(account);
    mine.tap(3); mine.save(account); other.save(account);
    assert.deepEqual([mine.on(), other.on(), has(account.data)], [true, true, true], key);
  }
});

test("a planned day on two phones: done once it's walked, and otherwise the day picked last, whoever heard of what", () => {
  const TODAY = "2026-12-23", LATER = "2026-12-30", at = minute => Date.parse("2026-12-23T15:00:00Z") + minute * 60_000;
  const turn = (profile, change, minute) => withTurns(profile, { ...profile, ...change }, at(minute));
  const pick = (profile, day, minute) => turn(profile, { plans: withPlan(profile.plans, { walkId: "w1", day }, new Date(at(minute))), removed: withTombstone(profile.removed, "plan:w1", false) }, minute);
  const clear = (profile, minute) => turn(profile, { plans: [], removed: withTombstone(profile.removed, "plan:w1", true) }, minute);
  const walk = (profile, minute) => turn(profile, { completions: [done(`c${minute}`, "w1", new Date(at(minute)).toISOString())] }, minute);
  const today = pick(NOBODY, TODAY, 0), later = pick(NOBODY, LATER, -60);
  for (const [what, one, other, day] of [
    ["walked on a phone that hadn't heard of the day", today, walk(NOBODY, 60), null],
    ["a later day picked before the walk, on a phone that hadn't told", pick(today, LATER, 30), walk(today, 60), LATER],
    ["a later day picked after the walk, on a phone that hadn't heard of it", pick(today, LATER, 90), walk(today, 60), LATER],
    ["a later day moved up to today and walked, beside a laptop asleep since", later, walk(pick(later, TODAY, 0), 60), null],
    ["today again, after the walk", walk(today, 60), pick(walk(today, 60), TODAY, 90), TODAY],
    ["cleared, and a later day picked on a phone that still shows the old one", clear(today, 30), pick(today, LATER, 60), LATER],
    ["picked again on a phone whose clock is an hour behind the other's", pick(NOBODY, TODAY, 60), pick(pick(NOBODY, TODAY, 60), LATER, 10), LATER],
    ["cleared there first", pick(NOBODY, TODAY, 60), pick(clear(pick(NOBODY, TODAY, 60), 5), LATER, 10), LATER],
  ]) for (const [here, there] of [[one, other], [other, one]]) {
    const { plans, completions } = mergeProfiles(here, remoteShape(there));
    assert.equal(stillPlanned(plans, completions)[0]?.day ?? null, day, what);
  }
});

test("what you made is deleted for good, also from a page that keeps no times: it never gets a time that could bring it back", () => {
  const made = { completions: [done("run-1", "w1", "2026-12-20")], customWalks: [{ id: "custom:1" }, { id: "logged:1" }], myEvents: [{ id: "event-1" }], lists: [{ id: "list:1", walkIds: [] }] };
  const mine = { ...NOBODY, ...made };
  assert.equal(withTurns(NOBODY, mine), mine);
  const { completions, customWalks, myEvents, lists } = mergeProfiles(mine, { ...NOBODY, removed: ["run-1", "custom:1", "logged:1", "event-1", "list:1"] });
  assert.deepEqual([completions, customWalks, myEvents, lists], [[], [], [], []]);
});

test("a deleted walk isn't given back by anything else you change, and only what changed is noted", () => {
  const before = { ...NOBODY, removed: ["run-1"], turnedAt: { "run-1": 3 } }, next = { ...before, favorites: ["w1"] };
  assert.deepEqual(withTurns(before, next, 5).turnedAt, { "run-1": 3, "fav:w1": 5 });
  const named = { ...next, name: "Sam", ranking: ["w1"] };
  assert.equal(withTurns(next, named), named);
  assert.equal("turnedAt" in mergeProfiles(NOBODY, NOBODY), false);
  const merged = mergeProfiles({ ...NOBODY, completions: [done("run-1", "w1", "2026-12-20")] }, before);
  assert.deepEqual([merged.completions, merged.removed], [[], ["run-1"]]);
});

test("noting the time never keeps a phone saving, or warns about a heart you'd lose by signing out when there's none", () => {
  const first = { ...NOBODY, favorites: ["w1"] }, off = withTurns(first, { ...first, favorites: [], removed: ["fav:w1"] }, 1), on = withTurns(off, { ...off, favorites: ["w1"], removed: [] }, 2);
  for (const profile of [first, off, on]) assert.equal(sameProfile(mergeProfiles(profile, remoteShape(profile)), profile), true);
  assert.deepEqual(unsavedIn(on, accountMark(first)), { walks: [], others: 0 });
  assert.deepEqual(unsavedIn(off, accountMark(first)), { walks: [], others: 1 });
});

test("history deleted on another phone stays deleted; walks done after the reset survive", () => {
  const local = { completions: [done("old", "w1", "2026-12-01T10:00:00Z"), done("new", "w2", "2026-12-19T10:00:00Z")], favorites: ["w1"], customWalks: [{ id: "custom:1" }] };
  const merged = mergeProfiles(local, { resetAt: "2026-12-18T12:00:00Z" });
  assert.deepEqual(merged.completions.map(item => item.id), ["new"]);
  assert.deepEqual(merged.favorites, []);
  assert.deepEqual(merged.customWalks, []);
  assert.equal(merged.resetAt, "2026-12-18T12:00:00Z");
});

test("tombstones: undoing adds one, redoing takes it away", async () => {
  const { withTombstone } = await import("./profile-sync.mjs");
  assert.deepEqual(withTombstone([], "fav:a", true), ["fav:a"]);
  assert.deepEqual(withTombstone(["fav:a"], "fav:a", false), []);
});

// ---------- two tabs of one browser ----------
const earlier = { completions: [done("a", "w1", "2026-12-01T12:00:00Z")], favorites: ["w1"], customWalks: [{ id: "custom:1" }] };

test("two tabs: a walk finished in one stays when the other saves its older copy with a new heart", () => {
  const walked = { ...earlier, completions: [done("b", "w2", "2026-12-24T12:00:00Z"), ...earlier.completions] };
  const both = mergeTabs(walked, { ...earlier, favorites: ["w9", "w1"] });
  assert.deepEqual(both.completions.map(item => item.id), ["b", "a"]);
  assert.deepEqual(both.favorites, ["w9", "w1"]);
});

test("two tabs: a history deleted in one is gone from both, whichever saves next, and a walk finished after it stays", () => {
  const emptied = { completions: [], favorites: [], resetAt: "2026-12-24T12:00:00Z" };
  const walked = { ...earlier, completions: [done("b", "w2", "2026-12-24T12:05:00Z"), ...earlier.completions] };
  for (const both of [mergeTabs(walked, emptied), mergeTabs(emptied, walked)]) {
    assert.deepEqual(both.completions.map(item => item.id), ["b"]);
    assert.deepEqual([both.favorites, both.customWalks, both.resetAt], [[], [], emptied.resetAt]);
  }
});

test("a guest's deleted history takes nothing from the account they then sign in to", () => { // why tabs have a merge of their own
  const merged = mergeProfiles({ completions: [], favorites: [], resetAt: "2026-12-24T12:00:00Z" }, earlier);
  assert.deepEqual([merged.completions.length, merged.favorites, merged.customWalks.length], [1, ["w1"], 1]);
});

test("two tabs: a guest's name and picture are the ones chosen last, in the tab that deletes the history too", () => {
  for (const deleted of [{}, { completions: [], favorites: [], customWalks: [], resetAt: "2026-12-24T12:00:00Z" }]) {
    const both = mergeTabs({ ...earlier, name: "Guest", avatarPath: "preset:sailboat" }, { ...earlier, name: "Sam", avatarPath: null, ...deleted });
    assert.deepEqual([both.name, both.avatarPath], ["Sam", null]);
  }
});

test("lists and taste merge across phones; a deleted list and a forgotten taste stay gone", () => {
  const local = { lists: [{ id: "list:1", name: "Water", walkIds: ["a"], createdAt: "1", editedAt: "3" }], taste: { off: ["Food"], notFor: [] }, removed: ["list:2"] };
  const remote = { lists: [{ id: "list:1", name: "Water", walkIds: [], createdAt: "1", editedAt: "2" }, { id: "list:2", name: "Old", walkIds: [], createdAt: "1" }],
    taste: { off: [], notFor: ["z"] } };
  const merged = mergeProfiles(local, remote);
  assert.deepEqual(merged.lists.map(list => [list.id, list.walkIds]), [["list:1", ["a"]]]);
  assert.deepEqual(merged.taste, { off: ["Food"], notFor: ["z"] });
});

test("a clean phone signing in gets the account's whole history back", async () => {
  const { emptyProfile } = await import("./profile-store.mjs");
  const remote = { completions: [done("c1", "w1", "2026-12-01T10:00:00Z")], favorites: ["w1"], plans: [{ walkId: "w2", day: "2026-12-20", savedAt: "a" }],
    lists: [{ id: "list:1", name: "Water", walkIds: ["w1"], createdAt: "1" }], ranking: ["w1"] };
  const merged = mergeProfiles(emptyProfile(), remote);
  assert.deepEqual(merged.completions.map(item => item.id), ["c1"]);
  assert.deepEqual(merged.favorites, ["w1"]);
  assert.equal(merged.plans.length, 1);
  assert.equal(merged.lists[0].name, "Water");
  assert.deepEqual(merged.ranking, ["w1"]);
});

test("finishing the same time through a walk twice (a retry, a reload mid-finish, another phone) is one history entry", async () => {
  const { completionFor, withCompletion } = await import("./profile-store.mjs");
  const walk = { id: "esplanade", title: "Esplanade", area: "Back Bay", stops: [{}, {}], path: [] };
  const first = completionFor(walk, { miles: 1, minutes: 30 }, new Date("2026-12-19T15:00:00Z"), "run-1");
  const replay = completionFor(walk, { miles: 1, minutes: 30 }, new Date("2026-12-19T15:00:05Z"), "run-1");
  const here = withCompletion(withCompletion([], first), replay);
  assert.equal(here.length, 1);
  assert.equal(mergeProfiles({ completions: here }, { completions: [replay] }).completions.length, 1);
  // a different time through the same walk is its own entry
  assert.equal(withCompletion(here, completionFor(walk, { miles: 1, minutes: 30 }, new Date(), "run-2")).length, 2);
});

// A fake profile_state table: one row per user, read and upserted like Supabase's client.
function fakeAccount() {
  const rows = new Map();
  const reads = [];
  const client = { from: () => ({
    select: () => ({ eq: (_c, id) => {
      const read = { retried: true, abortSignal: () => read, retry(on) { read.retried = on; return read; },
        maybeSingle: async () => ({ data: rows.has(id) ? { data: structuredClone(rows.get(id)) } : null, error: null }) };
      reads.push(read);
      return read;
    } }),
    upsert: row => ({ abortSignal: async () => { rows.set(row.user_id, structuredClone(row.data)); return { error: null }; } }),
  }) };
  return { client, rows, reads };
}

test("two phones open at once: a stale phone's save doesn't wipe the other's walk", async () => {
  const { client, rows } = fakeAccount();
  const walkA = { id: "a", walkId: "w1", completedAt: "2026-12-19T10:00:00Z" };
  const walkB = { id: "b", walkId: "w2", completedAt: "2026-12-19T11:00:00Z" };
  await pushProfile(client, "u", { completions: [walkA] });                 // both phones start from this
  await pushProfile(client, "u", { completions: [walkA, walkB] });          // phone B finishes a walk
  const kept = await pushProfile(client, "u", { completions: [walkA], favorites: ["w9"] }); // phone A, stale, hearts a walk
  assert.deepEqual(rows.get("u").completions.map(c => c.id).sort(), ["a", "b"]);
  assert.deepEqual(rows.get("u").favorites, ["w9"]);
  assert.deepEqual(kept.completions.map(c => c.id).sort(), ["a", "b"], "phone A gets B's walk back to show");
});

test("a deletion on one phone still reaches the account through the merge", async () => {
  const { client, rows } = fakeAccount();
  const walk = { id: "a", walkId: "w1", completedAt: "2026-12-19T10:00:00Z" };
  await pushProfile(client, "u", { completions: [walk] });
  await pushProfile(client, "u", { completions: [], removed: ["a"] });
  assert.deepEqual(rows.get("u").completions, []);
});

test("an account's row with an empty entry in it still opens and takes a save, and keeps the rest", async () => {
  const { client, rows } = fakeAccount(), walk = { id: "a", walkId: "w1", completedAt: "1" }, plan = { walkId: "w2", day: "2027-03-01" };
  rows.set("u", { completions: [null, walk], plans: [null, plan], lists: [null], customWalks: [null], favorites: ["w1"] });
  const merged = await pushProfile(client, "u", { completions: [], favorites: ["w9"] });
  assert.deepEqual([merged.completions, merged.plans, merged.lists, merged.customWalks, merged.favorites], [[walk], [plan], [], [], ["w9", "w1"]]);
});

test("save, adopt what other phones added, save again: settles instead of saving forever", async () => {
  const { client } = fakeAccount();
  await pushProfile(client, "u", { completions: [{ id: "b", walkId: "w2", completedAt: "2" }], favorites: ["x"], ranking: ["r2"], lists: [{ id: "l", createdAt: "1" }] });
  let profile = { name: "me", completions: [{ id: "a", walkId: "w1", completedAt: "1" }], favorites: ["y"], ranking: ["r1"], removed: ["old"] };
  let rounds = 0;
  for (;;) {
    const merged = await pushProfile(client, "u", profile);
    if (sameProfile(merged, profile)) break;
    profile = mergeProfiles(profile, remoteShape(merged));
    assert.ok(++rounds < 3, "keeps finding differences");
  }
  assert.equal(profile.completions.length, 2);
});

// N9 (durability spec §9.5): a save is tried three times, about 1 s, 4 s and 10 s after the finish, before the finish
// card says it couldn't reach the account.
import { pullProfile, withRetries } from "./profile-sync.mjs";
test("reading the account's history leaves retrying to withRetries: the library's own retries are off", async () => {
  const { client, reads } = fakeAccount();
  await pullProfile(client, "u1");
  await pushProfile(client, "u1", { completions: [done("c1", "w1", "2026-12-19T12:00:00Z")] });
  assert.equal(reads.length, 2);
  assert.ok(reads.every(read => read.retried === false)); // else each read retries 3 more times, about 7 s, by itself
});

test("withRetries: tries three times with the waits between, then gives the last error; stops when no longer wanted", async () => {
  const waits = [];
  const wait = ms => { waits.push(ms); return Promise.resolve(); };
  let calls = 0;
  await assert.rejects(withRetries(async () => { calls++; throw new Error(`no ${calls}`); }, () => true, { wait }), /no 3/);
  assert.equal(calls, 3);
  assert.deepEqual(waits, [3000, 6000]);
  calls = 0;
  assert.equal(await withRetries(async () => { if (++calls < 2) throw new Error("once"); return "ok"; }, () => true, { wait }), "ok");
  assert.equal(calls, 2);
  calls = 0;
  let wanted = true;
  await assert.rejects(withRetries(async () => { calls++; wanted = false; throw new Error("gone"); }, () => wanted, { wait }));
  assert.equal(calls, 1); // the walk page moved on: no second request
});

// ---- "Delete my walk history" with its usage data (docs/plan/2026-12-20-analytics-wiring.md, commit 4) ------------------------
import { createAnalytics } from "./analytics.mjs";
import { deleteHistory, deleteWalkHistory, guestOwner } from "./profile-sync.mjs";

const fakeAnalytics = (log, { queued = [] } = {}) => ({
  forgetQueued: async ({ keepWalkSession }) => { log.push(`hold ${keepWalkSession}`); return () => log.push("resume"); },
  forget: async () => { log.push("forget"); return true; },
  queued: () => queued,
  track: name => { log.push(`track ${name}`); return true; },
});

test("delete: the queue is held, the walks go, the usage data is erased, then the queue goes on (P4-2's order)", async () => {
  const log = [];
  const done = await deleteWalkHistory({ analytics: fakeAnalytics(log), keep: null,
    remove: async () => { log.push("walks"); return "2026-12-20T15:00:00.000Z"; }, onWalksGone: at => log.push(`gone ${at}`) });
  assert.deepEqual(log, ["hold null", "walks", "gone 2026-12-20T15:00:00.000Z", "forget", "resume"]);
  assert.deepEqual(done, { resetAt: "2026-12-20T15:00:00.000Z", erased: true });
});

test("delete: the queue goes on even when a step fails; walks that couldn't be deleted erase nothing", async () => {
  const log = [];
  await assert.rejects(deleteWalkHistory({ analytics: fakeAnalytics(log), remove: async () => { throw new Error("nothing was deleted"); } }), /nothing was deleted/);
  assert.deepEqual(log, ["hold null", "resume"]);
  const after = [], analytics = { ...fakeAnalytics(after), forget: async () => { after.push("forget"); throw new Error("offline"); } };
  assert.deepEqual(await deleteWalkHistory({ analytics, remove: async () => "t" }), { resetAt: "t", erased: false });   // the walks went: not a failure
  assert.deepEqual(after, ["hold null", "forget", "resume"]);
});

test("delete: a walk that's on keeps its events, and its start is recorded again once the erase took the one already sent", async () => {
  const sent = [];
  const storage = new Map(), store = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) };
  store.setItem("rt2:analytics:told", "1");
  const analytics = createAnalytics({ storage: store, enabled: () => true, today: () => "2026-12-20", warn: () => {}, link: async () => {},
    session: async () => ({ userId: "G1", token: "token-G1", anonymous: true }),
    send: async events => { sent.push(...events.map(e => e.name)); return { inserted: events.length, ignored: 0, invalid: 0, capped: 0, needs_session: 0 }; },
    erase: async () => { sent.length = 0; return 1; } });   // the server's copy goes
  const start = { walk_session: "s1", walk_id: "esplanade-sunset-loop", source_kind: "premade", origin: "catalogue" };
  analytics.track("walk_started", start); analytics.track("feed_opened");
  await analytics.flush();
  assert.deepEqual(sent, ["walk_started", "feed_opened"]);
  const { erased } = await deleteWalkHistory({ analytics, keep: start, remove: async () => "t" });
  await analytics.flush();
  assert.equal(erased, true);
  assert.deepEqual(sent, ["walk_started"]);                  // the walk that's on still counts; nothing from before the delete
  // its start still waiting here: it goes as it is, not twice
  analytics.track("walk_started", { ...start, walk_session: "s2" });
  const unsent = createAnalytics({ storage: store, enabled: () => true, today: () => "2026-12-20", warn: () => {}, link: async () => {},
    session: async () => ({ userId: "G1", token: "token-G1", anonymous: true }),
    send: async () => { throw new TypeError("Failed to fetch"); }, erase: async () => 1 });
  await deleteWalkHistory({ analytics: unsent, keep: { ...start, walk_session: "s2" }, remove: async () => "t" });
  assert.deepEqual(unsent.queued().map(e => [e.name, e.props.walk_session]), [["walk_started", "s2"]]);
});

test("fault 1: a guest whose session can't be read (offline, expired) gets a failed delete, never a skipped server", async () => {
  const client = error => ({ auth: { getSession: async () => ({ data: { session: error ? null : { user: { id: "G1" } } }, error }) } });
  assert.equal(await guestOwner(client(null)), "G1");
  assert.equal(await guestOwner({ auth: { getSession: async () => ({ data: { session: null }, error: null }) } }), null);
  await assert.rejects(guestOwner(client(new Error("Failed to fetch"))), error => /nothing was deleted/.test(error.message) && !/account/.test(error.message));
});

test("fault 2: a failed delete never says nothing was deleted (its steps run in turn), nor names an account to a guest", async () => {
  const client = { from: () => ({ delete: () => ({ eq: async () => ({ error: { message: "Failed to fetch" } }) }) }) };
  await assert.rejects(deleteHistory(client, "G1"), { message: "Couldn’t delete all of your history, so some of it is still there. Try again." });
  await assert.rejects(deleteHistory(client, "A1", { account: true }), { message: "Couldn’t delete all of your history, so some of it is still there. Try again." });
});

// ---- the foundation brief's integrity rules, for the saving that's live today ----

test("where you placed a walk in your ranking reaches the account: the newer order wins, whichever side has it", () => {
  const mine = { ranking: ["new", "a", "b"], rankedAt: "2026-12-21T10:00:00Z" }, account = { ranking: ["a", "b"], rankedAt: "2026-12-20T10:00:00Z" };
  assert.deepEqual(mergeProfiles(mine, account).ranking, ["new", "a", "b"]);
  assert.deepEqual(mergeProfiles(account, mine).ranking, ["new", "a", "b"]);
  assert.equal(mergeProfiles(account, mine).rankedAt, "2026-12-21T10:00:00Z", "or the next merge would forget which was newer");
});

test("one time through a walk is one entry, as it last ended: ended early, then resumed and finished", () => {
  const early = { ...done("a", "w1", "2026-12-20T18:00:00Z"), status: "ended_early" }, finished = { ...done("a", "w1", "2026-12-20T19:00:00Z"), status: "completed" };
  for (const merged of [mergeProfiles({ completions: [early] }, { completions: [finished] }), mergeProfiles({ completions: [finished] }, { completions: [early] })]) {
    assert.deepEqual(merged.completions.map(item => item.status), ["completed"]);
  }
});

test("a detail one phone added to a walk isn't lost to the other's copy of the same walk", () => {
  const plain = done("a", "w1", "2026-12-20T18:00:00Z");
  assert.equal(mergeProfiles({ completions: [plain] }, { completions: [{ ...plain, activityId: "row" }] }).completions[0].activityId, "row");
});

test("what you like: the last change wins on either side, a guest's comes along, and it outlives your history", () => {
  const older = { likes: ["food"], at: "2026-12-20T10:00:00.000Z" }, newer = { likes: ["history"], walking: "short", at: "2026-12-21T10:00:00.000Z" };
  assert.deepEqual(mergeProfiles({ preferences: older }, { preferences: newer }).preferences, newer, "an older phone doesn't put its answer back");
  assert.deepEqual(mergeProfiles({ preferences: newer }, { preferences: older }).preferences, newer);
  assert.deepEqual(mergeProfiles({ preferences: older }, {}).preferences, older, "a guest's, on signing up");
  assert.equal("preferences" in mergeProfiles({}, {}), false, "never asked isn't an answer");
  assert.deepEqual(mergeProfiles({ preferences: older, completions: [] }, { resetAt: "2026-12-20T12:00:00.000Z" }).preferences, older, "a setting: deleting walks leaves it");
  assert.equal(hasHistory({ preferences: older }), true, "on its own it's worth saving to the account");
});

test("a place put on the map by hand on one phone survives the other one's older copy, whichever saves last; the later hand wins", () => {
  const stops = spot => [{ name: "Viewpoint", placeId: "google-view", ...(spot && { spot }) }, { name: "Lantern" }], at = "2027-01-10T17:00:00Z";
  const phone = spot => ({ completions: [{ id: "a", completedAt: at, walked: stops(spot) }], customWalks: [{ id: "logged:1", title: "Sunday", stops: stops(spot) }] });
  const kept = profile => [profile.completions[0].walked[0].spot, profile.customWalks[0].stops[0].spot];
  const put = phone([42.36, -71.05, 100]), old = phone(null), later = phone([42.35, -71.04, 200]);
  for (const [mine, theirs, spot] of [[put, old, [42.36, -71.05, 100]], [old, put, [42.36, -71.05, 100]], [put, later, [42.35, -71.04, 200]], [later, put, [42.35, -71.04, 200]]]) assert.deepEqual(kept(mergeProfiles(mine, theirs)), [spot, spot]);
  assert.deepEqual(kept(mergeProfiles(old, old)), [undefined, undefined]);
  const again = { completions: [{ id: "a", completedAt: "2027-01-10T19:00:00Z", walked: [...stops(null), { name: "Copper Kettle" }] }], customWalks: [] }; // resumed on the other phone, and finished
  assert.deepEqual(mergeProfiles(again, put).completions[0].walked.map(stop => stop.spot), [[42.36, -71.05, 100], undefined, undefined], "a finish that went on keeps it");
  for (const broken of [[NaN, NaN, 9e15], { 2: 1e16 }, [42.3, -71.1, "9999999999999"], "here", [42.3, -71.1]]) for (const pair of [[put, phone(broken)], [phone(broken), put]]) assert.deepEqual(kept(mergeProfiles(...pair)), [[42.36, -71.05, 100], [42.36, -71.05, 100]], "a damaged one never wins");
});
