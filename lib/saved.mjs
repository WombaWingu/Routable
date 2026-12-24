// What the app keeps for one person: their walks, favorites, lists, plans and the rest, one record each (lib/items.mjs),
// in this browser first (lib/item-store.mjs) and then in their account (lib/sync.mjs). No React in here, so several
// devices can be tested against the real database functions (supabase/tests/saved.test.mjs); app/use-saved.js is the hook.
import { redeemPending } from "./guest-claim.mjs";
import { createItemStore, moveNamespace } from "./item-store.mjs";
import { diffViews, inHistory, kindOf } from "./items.mjs";
import { createKeptPhotos } from "./kept-photos.mjs";
import { confirmImport, importLegacy, importLocal } from "./legacy-import.mjs";
import { emptyProfile } from "./profile-store.mjs";
import { given } from "./profile-sync.mjs";
import { createSync } from "./sync.mjs";

const LIKES = "setting:preferences";

/**
 * client: signed in as userId (null: a guest, whose things stay in this browser). userId without a client: an account whose
 * session hasn't answered yet; its own things show, and what's done to them waits here for it. storage: lib/roomy-storage.mjs.
 * onReset({ local, kept, removed }): the history was deleted, here or on another device: photos and finds go too.
 * photos: what lib/kept-photos.mjs needs from this browser ({ here, redraw }), or null for a build that never keeps them.
 */
export function createSaved({ client = null, userId = null, storage, install = null, onReset = () => {}, forgetAnalytics, photos: keeping = null, now = Date.now, ...options }) {
  const owner = userId ?? "guest";
  const store = createItemStore({ owner, storage, now });
  const guest = userId ? createItemStore({ owner: "guest", storage, now }) : null;
  const listeners = new Set();
  let view = null, basis = null, ready = false, version = 0, stopTabs = () => {};

  importLocal({ store, storage });
  if (guest) importLocal({ store: guest, storage });   // a guest's old copy stays the guest's: the claim step offers it

  /** Rebuilds the view when a record changed (here, in another tab, or by a sync). True when it did. */
  function read() {
    const next = store.load();
    const changed = !basis || basis.size !== next.basis.size || [...next.basis].some(([key, rec]) => basis.get(key)?.rev !== rec.rev);
    basis = next.basis;
    if (changed) view = { ...emptyProfile(), ...next.view, name: store.meta().name ?? emptyProfile().name, owner: userId ?? undefined };
    return changed;
  }
  const tell = () => { read(); version++; for (const fn of listeners) fn(); };

  const photos = keeping && client && userId ? createKeptPhotos({ client, uid: userId, store, now, tell, changed: () => sync.changed(), ...keeping }) : null;
  const sync = createSync({ client: userId ? client : null, owner, uid: userId, store, install, now,
    prepare: userId ? async () => { if (await importLegacy({ store, client, uid: userId })) read(); } : null,
    flushers: [
      async () => { ready = true; },   // runs only after a whole cycle went through
      async () => { confirmImport({ store }); },
      ...(guest ? [async () => { await redeemPending({ client, store, guest }); }] : []),
      ...(photos ? [async () => { void photos.run(); }] : []),   // beside the sync, never in its way
    ],
    hooks: { onReset, forgetAnalytics, memoriesGone: keys => photos?.refused(keys), eraseAnalytics: async () => true /* lib/profile-sync.mjs deleteWalkHistory does it */ },
    ...options });

  read();
  let stopHearing = sync.subscribe(tell);
  const walkKey = id => `walk:${id}`;
  const self = {
    owner, store, sync,
    /** Photos kept in the account (lib/kept-photos.mjs); null for a guest, and in a build that never keeps them. */
    photos,
    /** Their answer: keep them in the account, or only here (then the account's copies go). A guest has no account to ask for. */
    keepPhotos(keep) { if (photos) self.update(photos.choose(keep)); },
    profile: () => view,
    /** Goes up whenever the profile or its saving state may have changed. */
    version: () => version,
    refresh: tell,
    /** The account answered at least once since this opened (always true for a guest). */
    ready: () => ready || !userId,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** An edit in the profile's own shape ({ favorites: … }, or old => …): only the records it changes are written. */
    update(change) {
      read();   // another tab may have written since
      const patch = typeof change === "function" ? change(view) : change;
      if ("name" in patch) store.setMeta({ name: patch.name });
      if (photos && patch.completions) {
        const left = new Set(patch.completions.map(done => done.id)), gone = view.completions.filter(done => !left.has(done.id));
        if (gone.length) photos.walksGone(gone, view.completions);
      }
      store.writeAll(diffViews(view, { ...view, ...patch }), { basis });
      if ("name" in patch) basis = null;
      tell();
      sync.changed();
    },
    /** One time through a walk, as it ended: the same id again is the same walk, never a second one. */
    record(walk) {
      store.write(walkKey(walk.id), { value: walk }, { basis });
      tell();
      return sync.finished();
    },

    /** Try again: first this browser, for what it had no room for, then the account. */
    retry() {
      storage.retry?.();
      tell();
      return sync.syncOnce();
    },

    /** Where it's kept, in the finish card's words; walkId: for that walk alone. */
    where(walkId = null) {
      const key = walkId ? walkKey(walkId) : null;
      const at = (key && sync.walkState(key)) ?? sync.state();
      const notHere = key ? storage.held?.(`rt2:${owner}:i:${key}`) : store.entries().some(([k, r]) => (r.dirty || !userId) && storage.held?.(`rt2:${owner}:i:${k}`));
      if (notHere && at !== "synced") return "full";   // no room in this browser, and not in the account yet
      return at === "slow" ? "trying" : at;
    },

    /** Whether a walk kept before `at` (ms) was deleted since, here or on another device. Not there for want of room isn't deleted. */
    wasDeleted(id, at) {
      const row = store.get(walkKey(id));
      return row ? Boolean(row.d) : (store.meta().resetAt ?? 0) > at;
    },

    /** What signing out now would lose: nothing here is in the account yet. Guest walks left in this browser go too. */
    unsaved() {
      const waiting = [...store.pending(), ...store.rejected()];
      const walks = waiting.filter(([key, r]) => kindOf(key) === "walk" && !r.d);
      const left = guest ? guest.entries().filter(([key, r]) => kindOf(key) === "walk" && !r.d && inHistory(r.v)) : [];
      return { walks: [...left, ...walks].map(([, r]) => r.v.title), others: waiting.filter(([key]) => !["walk", "memory"].includes(kindOf(key))).length }; // photos are counted by themselves
    },

    /** Something a guest here saved in this page before a late sign-in answered: it was this account's all along. */
    adopt(since) {
      const mine = new Set(guest.entries().filter(([, r]) => r.t >= since).map(([key]) => key));
      if (!mine.size) return 0;
      const moved = moveNamespace({ entries: () => guest.entries().filter(([key]) => mine.has(key)), remove: guest.remove }, store);
      tell();
      sync.changed();
      return moved;
    },
    /** What a guest left in this browser, for the claim step; null when there's nothing to ask about. */
    guestLeft() {
      if (!guest || store.meta().claim || store.meta().claimLeft) return null;
      // of the settings only what you like is worth asking for, and not over what the account already has
      const live = guest.entries().filter(([key, r]) => !r.d && (kindOf(key) !== "setting" || (key === LIKES && !store.get(LIKES)?.v)));
      return live.length ? guest : null;
    },
    guest,

    async start() {
      stopTabs(); stopHearing(); // started again after a stop
      stopTabs = store.onChange(tell);
      stopHearing = sync.subscribe(tell);
      photos?.start();
      await sync.start();
    },
    /** Before the session changes, and when the page goes. */
    stop() { stopTabs(); stopHearing(); return Promise.all([sync.stop(), photos?.stop()]); },
  };
  return self;
}

/**
 * The way back, for a build with item saving off (docs/architecture/deploy-and-rollback.md): what this browser holds as
 * records becomes the old profile again, so turning the switch off loses nothing. Null when there are none.
 */
export function backToProfile({ storage, userId = null, name = null }) {
  const store = createItemStore({ owner: userId ?? "guest", storage });
  const all = store.entries();
  if (!all.length) return null;
  const legacyId = key => /^(fav|plan|taste|notfor):/.test(key) ? key : key.slice(key.indexOf(":") + 1);
  const profile = { ...emptyProfile(), ...store.load().view, name: name ?? store.meta().name ?? emptyProfile().name, ...(userId && { owner: userId }),
    removed: all.filter(([key, r]) => r.d && !["member", "ranking", "setting"].includes(kindOf(key))).map(([key]) => legacyId(key)) };
  // Each thing stands as of this browser's last sync, or as of now if it never went up, so what another one did since wins once
  // that one opens. Before the first sync, what was read in has no time of its own: the old copy it came from is still here, and
  // knows. After it, only what the account refused is still unsent.
  const { heardAt } = store.meta(), now = Date.now();
  const asOf = new Map(all.map(([key, r]) => [legacyId(key), r.dirty ? (heardAt || r.src !== "legacy") && now : heardAt]));
  profile.turnedAt = Object.fromEntries([...given(profile).keys()].filter(key => asOf.get(key)).map(key => [key, asOf.get(key)]));
  return { profile, clear: () => store.clear() };
}
