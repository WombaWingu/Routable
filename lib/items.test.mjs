// lib/items.mjs: keys, the legacy mapping both ways (sync spec §2.1, §6.1), the view diff that turns updateProfile's edits
// into item writes (§5.3, the guard rail against a field that silently doesn't sync) and the merge (§4.3).
import test from "node:test";
import assert from "node:assert/strict";
import { buildView, diffViews, explodeLegacy, kindOf, merge3, same } from "./items.mjs";

// ---- keys and equality -------------------------------------------------------------------------------------------------
test("the kind is the part before the first colon, so a legacy custom:<uuid> id stays a custom item", () => {
  assert.equal(kindOf("custom:custom:5d1c"), "custom");
  assert.equal(kindOf("member:list:1|esplanade"), "member");
});

test("values compare by content, not key order (jsonb comes back with its keys reordered)", () => {
  assert.ok(same({ walk: "walk:1", type: "note" }, { type: "note", walk: "walk:1" }));
  assert.ok(!same({ a: [1, 2] }, { a: [2, 1] }));
  assert.ok(same(null, undefined));
});

// ---- merge3 ------------------------------------------------------------------------------------------------------------
const rec = (value, deleted = false) => ({ value, deleted });

test("merge: a record deleted on the server stays deleted whatever this device changed (delete wins, T4)", () => {
  assert.deepEqual(merge3("walk", rec({ visited: [] }), rec({ visited: ["a"] }), rec(null, true)), { deleted: true, value: null });
  assert.deepEqual(merge3("memory", rec({ type: "note" }), rec({ type: "note", prompt: "x" }), rec(null, true)), { deleted: true, value: null });
});

test("merge: restore (an explicit undo) brings a deleted record back", () => {
  assert.deepEqual(merge3("walk", rec(null, true), { value: { status: "completed" }, deleted: false, restore: true }, rec(null, true)),
    { deleted: false, value: { status: "completed" } });
});

test("merge: a flag turned on again here beats the server's un-heart (arrival order, D2)", () => {
  assert.deepEqual(merge3("fav", rec(null, true), rec({}), rec(null, true)), { deleted: false, value: {} });
  assert.deepEqual(merge3("fav", rec({}), rec(null, true), rec({})), { deleted: true, value: null });
});

test("merge: fields three-way, so two devices editing different fields of one plan both keep theirs (D6)", () => {
  const base = { walkId: "a", day: "2026-12-24", with: null };
  const out = merge3("plan", rec(base), rec({ ...base, with: "friends" }), rec({ ...base, day: "2026-12-26" }));
  assert.deepEqual(out, { deleted: false, value: { walkId: "a", day: "2026-12-26", with: "friends" } });
});

test("merge: visited and skipped merge as sets; a stop removed here stays removed (T3b)", () => {
  const out = merge3("walk", rec({ visited: ["a", "b"] }), rec({ visited: ["a", "c"] }), rec({ visited: ["a", "b", "d"] }));
  assert.deepEqual(out.value.visited.sort(), ["a", "c", "d"]);
});

test("merge: with no base (a create that met a row), every local field wins and the server's extra fields stay", () => {
  assert.deepEqual(merge3("walk", null, rec({ status: "completed", minutes: 40 }), rec({ status: "in_progress", device: "x" })),
    { deleted: false, value: { status: "completed", minutes: 40, device: "x" } });
});

// ---- the legacy mapping ------------------------------------------------------------------------------------------------
const uuid = i => `5d1c0000-0000-4000-8000-${String(i).padStart(12, "0")}`;

test("explodeLegacy: production's shape (12 walks, 11 custom, 2 favourites, ranking, 3 removed, avatarPath) is 30 items, as validated", () => {
  const p = {
    completions: Array.from({ length: 12 }, (_, i) => ({ id: uuid(i), walkId: i === 3 ? `logged:${uuid(50)}` : "esplanade", category: i === 4 ? "Logged excursion" : "Food", completedAt: `2026-12-${String(20 - i).padStart(2, "0")}T15:00:00.000Z` })),
    customWalks: Array.from({ length: 11 }, (_, i) => ({ id: `custom:${uuid(100 + i)}`, title: "t" })),
    favorites: ["custom:x", "esplanade"], ranking: ["esplanade", "north-end", "seaport"],
    removed: ["notfor:jp-pond", "notfor:seaport", "notfor:back-bay"], taste: { off: [], notFor: [] },
    lists: [], plans: [], myEvents: [], avatarPath: "preset:fox", name: "Ana", owner: "u", resetAt: null, rankedAt: "2026-12-20T15:00:00.000Z", turnedAt: { "notfor:jp-pond": 1 },
  };
  const items = explodeLegacy(p);
  const count = kind => items.filter(it => kindOf(it.key) === kind).length;
  assert.deepEqual([items.length, count("walk"), count("custom"), count("fav"), count("ranking"), count("setting"), count("notfor")], [30, 12, 11, 2, 1, 1, 3]);
  assert.deepEqual(items.filter(it => it.deleted).map(it => it.key).sort(), ["notfor:back-bay", "notfor:jp-pond", "notfor:seaport"]);
  assert.deepEqual(items.filter(it => kindOf(it.key) === "walk").map(it => it.value.status).filter(s => s === "logged").length, 2);
  assert.ok(items.filter(it => kindOf(it.key) === "walk").every(it => it.value.measured === false));
  assert.equal(items.find(it => it.key === "walk:" + uuid(11)), items.find(it => kindOf(it.key) === "walk"), "oldest walk first: newer walks get newer versions");
  assert.deepEqual(items.filter(it => kindOf(it.key) === "fav").map(it => it.key), ["fav:esplanade", "fav:custom:x"], "the newest favourite is written last");
  assert.deepEqual(items.find(it => it.key === "setting:avatarPath").value, { v: "preset:fox" });
});

test("explodeLegacy: removed ids become deleted items of the right kind unless the item is live", () => {
  const items = explodeLegacy({ completions: [{ id: uuid(1), walkId: "a" }], removed: [uuid(1), uuid(2), "custom:9", "list:7", "fav:b", "saved:" + uuid(3)] });
  assert.deepEqual(items.filter(it => it.deleted).map(it => it.key).sort(),
    [`custom:custom:9`, `custom:saved:${uuid(3)}`, `event:${uuid(1)}`, `event:${uuid(2)}`, "fav:b", "list:list:7", `walk:${uuid(2)}`].sort());
});

// ---- view <-> items, and the diff (seeded random, §10's guard rail) -------------------------------------------------------
function prng(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const iso = n => new Date(Date.UTC(2026, 10, 1) + n * 3_600_000).toISOString();
const STATUSES = ["completed", "logged", "ended_early"];

/** One edit of the kind the app makes (one updateProfile call), on a view as buildView makes it. */
function randomEdit(r, view, t) {
  const n = k => Math.floor(r() * k), pick = a => a[n(a.length)];
  const walks = ["esplanade", "north-end", "custom:1", "logged:2", "beacon-hill", "seaport"];
  const v = structuredClone(view);
  const toggle = (list, x, front) => (list.includes(x) ? list.filter(y => y !== x) : front ? [x, ...list] : [...list, x]);
  switch (n(12)) {
    case 0: v.completions = [{ id: `c${t}`, walkId: pick(walks), title: `Walk ${t}`, completedAt: iso(t), status: pick(STATUSES), measured: r() < 0.5 }, ...v.completions]; break;
    case 1: if (v.completions.length) v.completions.splice(n(v.completions.length), 1); break;
    case 2: v.favorites = toggle(v.favorites, pick(walks), true); break;
    case 3: v.ranking = walks.filter(() => r() < 0.5); break;
    case 4: { const walkId = pick(walks); v.plans = [...v.plans.filter(p => p.walkId !== walkId), { walkId, day: iso(t).slice(0, 10), with: pick([null, "friends"]), savedAt: iso(t) }]; break; }
    case 5: if (v.plans.length) v.plans.splice(n(v.plans.length), 1); break;
    case 6: v.customWalks = r() < 0.6 || !v.customWalks.length ? [...v.customWalks, { id: `custom:${t}`, title: `Custom ${t}` }] : v.customWalks.filter((_, i, all) => i !== all.length - 1); break;
    case 7: { const at = n(v.lists.length || 1);
      v.lists = r() < 0.4 || !v.lists.length ? [...v.lists, { id: `list:${t}`, name: `List ${t}`, createdAt: iso(t), walkIds: [] }]
        : v.lists.map((l, i) => (i !== at ? l : r() < 0.3 ? { ...l, name: `${l.name}!` } : { ...l, walkIds: toggle(l.walkIds, pick(walks), true) })); break; }
    case 8: if (v.lists.length && r() < 0.5) v.lists.splice(n(v.lists.length), 1); break;
    case 9: v.taste = r() < 0.5 ? { ...v.taste, off: toggle(v.taste.off, pick(["Food", "Parks", "Art"]), false) } : { ...v.taste, notFor: toggle(v.taste.notFor, pick(walks), false) }; break;
    case 10: v.myEvents = r() < 0.6 || !v.myEvents.length ? [...v.myEvents, { id: `e${t}`, name: `Gig ${t}` }] : v.myEvents.slice(1); break;
    case 11: v.avatarPath = `preset:${pick(["fox", "owl", "cat"])}`; break;
  }
  return v;
}
const EMPTY = { completions: [], customWalks: [], favorites: [], ranking: [], plans: [], lists: [], taste: { off: [], notFor: [] }, myEvents: [] };
/** What a store holds after the writes land: a written key gets the newest version (moves last); a delete removes it. */
function apply(items, writes) {
  const m = new Map(items.map(it => [it.key, it.value]));
  for (const w of writes) { m.delete(w.key); if (!w.deleted) m.set(w.key, w.value); }
  return [...m].map(([key, value]) => ({ key, value, deleted: false }));
}

test("diffViews: 400 seeded runs of 60 app edits, each diffed and applied as item writes, rebuild exactly the app's view", () => {
  const r = prng(19);
  for (let run = 0; run < 400; run++) {
    let view = EMPTY, items = [];
    for (let step = 0; step < 60; step++) {
      const next = randomEdit(r, view, run * 100 + step);
      items = apply(items, diffViews(view, next));
      view = next;
      assert.deepEqual(buildView(items), view, `run ${run}, step ${step}`);
    }
    // and the round trip both ways on what the run built
    const exploded = explodeLegacy(view);
    assert.deepEqual(buildView(exploded), view);
    assert.deepEqual(explodeLegacy(buildView(exploded)), exploded);
  }
});

test("diffViews writes only what changed, and ignores removed (tombstones retire, §5.3)", () => {
  const before = buildView(explodeLegacy({ favorites: ["a"], customWalks: [{ id: "custom:1", title: "x" }] }));
  assert.deepEqual(diffViews(before, { ...before, removed: ["custom:1", "fav:z"] }), []);
  assert.deepEqual(diffViews(before, { ...before, favorites: [] }), [{ key: "fav:a", value: null, deleted: true }]);
  assert.deepEqual(diffViews(before, { ...before, favorites: ["b", "a"] }), [{ key: "fav:b", value: {}, deleted: false }]);
});

test("buildView: history shows completed, logged and kept ended-early walks, newest first; never one in progress or unkept", () => {
  const view = buildView([
    { key: "walk:1", value: { id: "1", status: "completed", completedAt: iso(1) } },
    { key: "walk:2", value: { id: "2", status: "in_progress", startedAt: iso(5) } },
    { key: "walk:3", value: { id: "3", status: "ended_early", kept: false, endedAt: iso(6) } },
    { key: "walk:4", value: { id: "4", status: "ended_early", kept: true, endedAt: iso(7) } },
    { key: "walk:5", value: { id: "5", status: "logged", completedAt: iso(3) } },
    { key: "walk:6", value: null, deleted: true },
  ]);
  assert.deepEqual(view.completions.map(c => c.id), ["4", "5", "1"]);
});

test("merge: a set field that isn't a list (null, a string) on any side counts as an empty list, never a crash (P5-5)", () => {
  const rec = visited => ({ value: { visited }, deleted: false });
  assert.deepEqual(merge3("walk", rec(["x"]), rec(["x", "y"]), rec(null)).value, { visited: ["y"] });
  assert.deepEqual(merge3("walk", rec("ab"), rec(["a"]), rec(["b"])).value, { visited: ["a", "b"] });
  assert.deepEqual(merge3("walk", null, rec(7), rec(null)).value, { visited: [] });
});
