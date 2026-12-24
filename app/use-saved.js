"use client";

// Everything the app keeps about a person's walks, behind one hook with two back ends, chosen when the app is built
// (lib/features.mjs itemSyncOn): "rows" keeps the whole profile as one JSON row in the account, as production does today;
// "items" keeps one record per walk, favorite and plan (lib/saved.mjs), and needs the profile_items migration.
// The page never knows which: it reads `profile`, changes it with updateProfile, and asks where a walk is.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { analytics } from "../lib/analytics.mjs";
import { itemSyncOn, keepPhotosOn } from "../lib/features.mjs";
import { foundInBrowser, keepFound } from "../lib/finds.mjs";
import { addGuestWalks, claimPreview, guestSession, GUEST_SESSION } from "../lib/guest-claim.mjs";
import { moveNamespace } from "../lib/item-store.mjs";
import { dropPhotos, onePhoto } from "../lib/kept-photos.mjs";
import { clearPerson, forgetMemories, loadMark, photosChanged, photosHere, saveMark, sessionHere, setAside, setOwner, showAccountPhotos, takeBack, takeGuestThings } from "../lib/own-storage.mjs";
import { emptyProfile, loadProfile, savedElsewhere, saveProfile, storedOwner, withCompletion } from "../lib/profile-store.mjs";
import { accountMark, deleteHistory, hasHistory, mergeProfiles, mergeTabs, pullProfile, pushProfile, remoteShape, sameProfile, unsavedIn, withRetries, withTurns } from "../lib/profile-sync.mjs";
import { roomy } from "../lib/roomy-storage.mjs";
import { backToProfile, createSaved } from "../lib/saved.mjs";
import { cleanSharePhoto } from "../lib/social.mjs";
import { originalOf, photosInBrowser, saveWalkPhotos } from "../lib/stop-photos.mjs";
import { stillPlanned, upcoming } from "../lib/walk-days.mjs";

const within = (promise, ms) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error("Took too long.")), ms))]);
const photosIn = who => ({ // this browser's photos, for lib/kept-photos.mjs
  album: () => photosInBrowser(), found: foundInBrowser,
  saveAlbum: album => { saveWalkPhotos(album); photosChanged(); }, saveFound: found => { keepFound(found); photosChanged(); },
  show: photos => showAccountPhotos(photos, who),
});
/** Photos whose walk was just deleted, out of this browser. The account's go with the walk's record (lib/kept-photos.mjs). */
export const removeShots = shots => dropPhotos(photosIn(null), { times: new Set(shots.map(shot => Date.parse(shot.at))) });
/** What the account keeps of a photo: the full one while this page still has it, else the small copy; no place or camera in the file. */
const KEPT_SIZE = { max: 1080, maxBytes: 600 * 1024 };
const redraw = item => { const full = originalOf(item.run, item.value.at); return full ? cleanSharePhoto(full, KEPT_SIZE).catch(() => cleanSharePhoto(item.photo, KEPT_SIZE)) : cleanSharePhoto(item.photo, KEPT_SIZE); };
const SIGN_OUT_WAIT = 4000; // what isn't in the account by then is asked about, never dropped

/**
 * Whose things these are, before anything reads them (lib/own-storage.mjs). joins: the one shared copy of the walks too
 * ("rows"). Another account's is set aside before any of it shows or is added to: this person is another account, or a
 * guest where that account's session is gone. While its session is still here, a guest's view is its own owner waiting for
 * a weak signal, and keeps showing their walks.
 */
function openOwnThings(userId, { joins }) {
  const waitingFor = userId || joins ? null : sessionHere();
  let last = storedOwner(); // the account whose copy this browser holds, from before each had its own
  if (last && (joins || last === (userId ?? waitingFor))) takeGuestThings(last); // one record each: a guest's own stay with the guest
  if (joins && last && last !== (userId ?? sessionHere())) {
    const earlier = takeBack(last);
    setAside(last, earlier ? mergeProfiles(loadProfile(), earlier.profile) : loadProfile());
    last = null;
  } else if (!last && userId && joins) takeGuestThings(userId);
  setOwner(userId ?? (joins ? last : waitingFor));
  return waitingFor;
}

/**
 * Returns { profile, loaded, updateProfile, recordWalk, accountReady, accountFailed, whereIs(walkId), wasDeleted(id, at), retrySave,
 * unsaved(), signedOut(), deleteWalks({ guestId, keepRun, server }), claim, settled(), neverSaved() }. accountReady: the account has answered.
 * settled: it has, or there's none to wait for.
 * neverSaved: no walk has ever had this person's heart, on any of their devices, as far as their account has said; false after a deleted history, which may have held one.
 * openedAsGuest: when a guest's planner that a late sign-in replaced had opened; client is set whenever userId is.
 */
export function useSaved(options) {
  const saved = useKept(options), { profile } = saved;
  // plans: only the days still ahead, for every screen at once. kept: what's saved, with the days that are done (as updateProfile's `old`)
  return { ...saved, kept: profile, profile: useMemo(() => ({ ...profile, plans: upcoming(stillPlanned(profile.plans, profile.completions)) }), [profile]) };
}
const useKept = itemSyncOn ? useItems : useRows;

// ---------- one row for the whole profile (production today) ----------
/** This tab's copy and what another tab of this browser has saved since it last did; `mine` itself when there's nothing. */
const withOtherTab = mine => { const other = savedElsewhere(mine.owner); return other ? mergeTabs(other, mine) : mine; };

function useRows({ client, userId, guestName, sessionEnded = false }) {
  const [profile, setProfile] = useState(emptyProfile);
  const [loaded, setLoaded] = useState(false);
  const [full, setFull] = useState(false); // this browser refused the last write: nothing here says "saved" then
  useState(() => openOwnThings(userId, { joins: true }));
  useEffect(() => {
    let stored = loadProfile();
    const back = backToProfile({ storage: localStorage, userId }); // item saving was on here, and is off again
    if (back) {
      stored = mergeProfiles(back.profile, stored);
      if (saveProfile(stored)) back.clear();
    }
    const kept = userId ? takeBack(userId) : null; // set aside when someone else signed in here
    if (kept) {
      stored = mergeProfiles(stored, kept.profile);
      if (saveProfile(stored)) kept.clear();
    }
    if (userId) stored = { ...stored, owner: userId }; // from the first moment: a guest's walks are this account's now, and stay so if it never answers
    setProfile(guestName === null ? stored : { ...stored, name: guestName }); // browser-only, so after the first render
    setLoaded(true);
  }, [guestName, userId]);
  // Every change is saved through here: this tab's copy may be older than what's there, and written over it, it took a walk
  // finished in another tab with it. What came from there shows here too.
  const keep = mine => {
    const all = withOtherTab(mine);
    setFull(!saveProfile(all));
    if (all !== mine && !sameProfile(all, mine)) setProfile(old => mergeTabs(all, old));
  };
  useEffect(() => {
    if (loaded) keep(profile);
  }, [profile, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  // Back on this tab: what another one saved meanwhile shows here before you tap anything. Not the moment it's saved
  // (a "storage" event): two tabs that answered each other's saves could go on without end.
  useEffect(() => {
    if (!loaded) return;
    const back = () => {
      const other = document.visibilityState === "visible" && savedElsewhere(latest.current.owner);
      if (other) setProfile(old => mergeTabs(old, other));
    };
    window.addEventListener("focus", back); // two windows side by side
    document.addEventListener("visibilitychange", back);
    return () => { window.removeEventListener("focus", back); document.removeEventListener("visibilitychange", back); };
  }, [loaded]);

  // Signed in: the account's history joins this browser's once (and again on return), then every change goes up after a
  // short pause. Each is tried three times before the finish card says it couldn't reach the account (§9.5).
  const [historySynced, setHistorySynced] = useState(false);
  const [pullFailed, setPullFailed] = useState(false); // the account's first pull gave up after its tries (a link stops waiting)
  const [syncTry, setSyncTry] = useState(0); // Try again, or back online: pull and save again
  const inAccount = mark => saveMark(userId, mark); // what the account last said it holds: the sign-out check compares with it
  // A save's state, and which save it is: "Saving…" counts its 3 s from the moment a save starts, never from page load (N1).
  const [sync, setSync] = useState({ state: "idle", id: 0 }); // idle (nothing to save yet) | saving | synced | failed
  useEffect(() => {
    if (!loaded || !client || !userId || sessionEnded) return; // no session: nothing would be let in
    const toSave = hasHistory(profile);
    if (historySynced && !toSave) return; // never writes an empty row (after "Delete my walk history" too)
    if (toSave) setSync(old => old.state === "saving" ? old : { state: "saving", id: old.id + 1 });
    let active = true;
    const run = historySynced ? () => pushProfile(client, userId, profile) : () => pullProfile(client, userId);
    const timer = setTimeout(() => withRetries(run, () => active).then(result => {
      if (!active) return;
      inAccount(accountMark(result));
      if (!historySynced) {
        setProfile(old => ({ ...mergeProfiles(old, result ?? {}), owner: userId })); // it goes up next
        setHistorySynced(true);
        return;
      }
      setSync(old => ({ ...old, state: "synced" }));
      // another phone added something: show it here too (only when it differs, or this would save forever)
      if (!sameProfile(result, profile)) setProfile(old => mergeProfiles(old, remoteShape(result)));
    }, () => {
      if (!active) return;
      if (!historySynced) setPullFailed(true);
      setSync(old => old.state === "saving" ? { ...old, state: "failed" } : old);
    }), historySynced ? 1500 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [client, userId, loaded, profile, historySynced, syncTry, sessionEnded]);
  useEffect(() => {
    if (!historySynced) return;
    const back = () => { if (document.visibilityState === "visible") setHistorySynced(false); }; // pulls and merges again
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [historySynced]);
  // Back online, or back on the page: what hasn't gone up goes, and an account that never answered (the app was opened
  // with no signal) is asked again, with or without something to save (D8).
  const settled = historySynced && (sync.state === "idle" || sync.state === "synced");
  useEffect(() => {
    if (!userId || settled) return;
    const again = () => { if (document.visibilityState === "visible") setSyncTry(value => value + 1); };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    return () => { window.removeEventListener("online", again); document.removeEventListener("visibilitychange", again); };
  }, [userId, settled]);
  const [slowSave, setSlowSave] = useState(0); // the save that's been going 3 s
  useEffect(() => {
    if (sync.state !== "saving") return;
    const timer = setTimeout(() => setSlowSave(sync.id), 3000);
    return () => clearTimeout(timer);
  }, [sync.state, sync.id]);
  // Where your history is, said on the finish card (durability spec §9.5): "device" (a guest, or no account set up),
  // "saving" (3 s at most), "trying" (still going, nothing to tap), "synced", "offline" (goes up by itself when the
  // connection is back), "failed" (its tries are spent: Try again), "full" (this browser had no room for it).
  const where = client && userId && sync.state === "synced" && !sessionEnded ? "synced" : full ? "full" : !client || !userId ? "device" : sessionEnded ? "signed_out"
    : globalThis.navigator?.onLine === false ? "offline" : sync.state === "failed" ? "failed"
    : sync.state === "saving" && slowSave === sync.id ? "trying" : "saving";

  const latest = useRef(profile);
  latest.current = profile;
  const updateProfile = change => setProfile(old => withTurns(old, { ...old, ...(typeof change === "function" ? change(old) : change) }));
  return {
    profile, loaded, updateProfile, accountReady: historySynced, accountFailed: pullFailed,
    recordWalk: walk => updateProfile(old => ({ completions: withCompletion(old.completions, walk) })),
    whereIs: () => where,
    wasDeleted: (id, at) => (profile.removed ?? []).includes(id) || Date.parse(profile.resetAt ?? "") > at,
    retrySave: () => { keep(latest.current); setSyncTry(value => value + 1); },
    settled: () => loaded && (!userId || historySynced),
    neverSaved: () => loaded && (!userId || historySynced) && !profile.resetAt && !profile.favorites?.length && !(profile.removed ?? []).some(key => key.startsWith("fav:")),
    /** Signing out: one more try, then what the account still doesn't have ({ walks: titles, others: how many }). */
    async unsaved() {
      const mine = withOtherTab(latest.current); // signing out clears what the other tab saved, too
      if (!hasHistory(mine)) return { walks: [], others: 0 };
      try { inAccount(accountMark(await within(pushProfile(client, userId, mine), SIGN_OUT_WAIT))); } catch { return unsavedIn(mine, loadMark(userId)); }
      return { walks: [], others: 0 }; // it's all there now
    },
    /** After signing out, or the account is deleted: nothing of it stays in this browser. */
    signedOut: async () => clearPerson(userId),
    async deleteWalks({ guestId = null, keepRun = null, server = client }) {
      const resetAt = await deleteHistory(userId || guestId ? server : null, userId ?? guestId, { account: Boolean(userId), keepRun });
      if (userId) inAccount(accountMark({ resetAt }));
      setProfile(old => ({ ...emptyProfile(), name: old.name, owner: old.owner, avatarPath: old.avatarPath, ...(old.preferences && { preferences: old.preferences }), resetAt }));
      return resetAt;
    },
    photos: null, keepPhotos: () => {}, photosOnlyHere: () => photosHere(), removePhoto: photo => dropPhotos(photosIn(userId ?? null), onePhoto(photo)),
    withPhotosStill: task => task(),
    claim: null, // a guest's walks join the account by themselves (above)
  };
}

// ---------- one record each (after the profile_items migration) ----------
function useItems({ client, userId, guestName, sessionEnded = false, openedAsGuest = null, walkingRun = () => null }) {
  const [storage] = useState(() => roomy(localStorage));
  const running = useRef(walkingRun);
  running.current = walkingRun;
  const [saved] = useState(() => {
    const waitingFor = openOwnThings(userId, { joins: false }), who = userId ?? waitingFor ?? null;
    const mine = createSaved({ client: waitingFor ? null : client, userId: who, storage, install: analytics.installId(),
      onReset: ({ local }) => { if (!local) forgetMemories({ who, keepRun: running.current() }); },
      photos: keepPhotosOn ? { here: photosIn(who), redraw } : null,
      forgetAnalytics: event => event.resetAt ? analytics.forgetQueued(event) : null }); // our own delete does this around it
    if (guestName) mine.update({ name: guestName });
    if (openedAsGuest) mine.adopt(openedAsGuest);
    return mine;
  });
  useSyncExternalStore(saved.subscribe, saved.version, saved.version);
  useEffect(() => {
    if (!userId) saved.store.setMeta({}); // a guest's first visit leaves its mark, so the next one skips Welcome (auth-gate.jsx)
    void saved.start();
    return () => { void saved.stop(); };
  }, [saved, userId]);

  const claiming = Boolean(userId && saved.ready() && saved.guestLeft());
  const add = async () => {
    const kept = guestSession(storage); // a guest who saved something online has rows in the account they were given
    if (kept) {
      const { createClient } = await import("@supabase/supabase-js");
      const guestClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "rt2-guest-claim" } });
      const { error } = await guestClient.auth.setSession({ access_token: kept.access_token, refresh_token: kept.refresh_token });
      if (error) throw error;
      await addGuestWalks({ guestClient, client, guest: saved.guest, account: saved.store });
      storage.removeItem(GUEST_SESSION);
    } else moveNamespace(saved.guest, saved.store);
    takeGuestThings(userId);
    photosChanged();
    saved.refresh();
    void saved.sync.syncOnce();
  };
  return {
    profile: saved.profile(), loaded: true, updateProfile: saved.update, recordWalk: saved.record,
    accountReady: Boolean(userId) && saved.ready(), accountFailed: Boolean(userId) && !saved.ready() && saved.sync.unreachable(),
    whereIs: id => { const where = saved.where(id); return sessionEnded && !["synced", "full"].includes(where) ? "signed_out" : where; }, wasDeleted: saved.wasDeleted,
    retrySave: () => void saved.retry(),
    settled: () => saved.ready(),
    neverSaved: () => saved.ready() && !saved.store.meta().resetAt && !saved.store.entries().some(([key]) => key.startsWith("fav:")), // one taken back is still a record
    async unsaved() {
      const send = async () => {
        await saved.sync.syncOnce();
        if (saved.photos?.state().waiting) { await saved.photos.run(); await saved.sync.syncOnce(); }
      };
      await within(send(), SIGN_OUT_WAIT).catch(() => {});
      return saved.unsaved();
    },
    async signedOut() {
      await within(Promise.resolve(saved.stop()), SIGN_OUT_WAIT).catch(() => {});
      clearPerson(userId, storage);
    },
    async deleteWalks({ guestId = null, keepRun = null, server = client }) {
      if (guestId) await deleteHistory(server, guestId, { keepRun }); // a guest's rows, under the session they were given
      await saved.sync.deleteHistory();
      forgetMemories({ keepRun });
      return new Date().toISOString();
    },
    /** Photos in the account (lib/kept-photos.mjs), or null; their answer; and the ones that signing out would lose. */
    photos: saved.photos, keepPhotos: saved.keepPhotos, photosOnlyHere: () => saved.photos ? saved.photos.onlyHere() : photosHere(),
    /** One photo, { at } or { find }: from this browser, and from the account and every phone when it's there. */
    removePhoto: photo => saved.photos ? saved.photos.remove(photo) : dropPhotos(photosIn(saved.guest ? saved.owner : null), onePhoto(photo)),
    /** The account is about to go, and its files first: no photo may land behind them. */
    async withPhotosStill(task) {
      await within(Promise.resolve(saved.photos?.stop()), SIGN_OUT_WAIT).catch(() => {});
      try { return await task(); } catch (error) { saved.photos?.start(); throw error; }
    },
    claim: claiming ? { ...claimPreview(saved.guest), photos: photosHere(null).length, notice: saved.store.meta().claimNotice ?? null, emptyAccount: !hasHistory(saved.profile()), add,
      leave: () => { saved.store.setMeta({ claimLeft: true }); saved.refresh(); } } : null,
  };
}
