// Photos taken on the way, kept in the person's account once they say so (docs/architecture/photos.md). Off until then,
// and always off for a guest. One private file per photo and one record beside its walk ('memory' in lib/items.mjs), so
// deleting the photo, its walk or the whole history takes the file with it, on every device.
//
// The queue is what's in this browser and not yet in the account, worked out afresh each time: nothing to lose or to
// get out of step. A photo's name comes from its walk and the moment it was taken, so sending it twice is sending it once.
import { shotsForCompletion } from "./replay.mjs";

export const CHOICE = "photoKeeping";   // in the profile: { keep, round, at }. round goes up when the account's copies are deleted
const RETRY_MS = [30_000, 120_000, 600_000];
const LINK_S = 3600, LINK_SPARE_MS = 300_000;
const ms = at => Date.parse(at);
const clean = id => String(id).replace(/[^\w-]/g, "_");
/** A record's file, from its key alone: the walk, the moment and the round. */
export const fileOf = key => { const [, id, rest] = /^memory:(.+?)-((?:\d{12,}-)?\d+)$/.exec(key); return id.startsWith("find-") ? `finds/${clean(id.slice(5))}-${rest}.jpg` : `${clean(id)}/${rest}.jpg`; };
const exists = error => String(error?.statusCode) === "409" || /already exists/i.test(error?.message ?? "");

/**
 * Every photo in this browser that belongs to a finished walk, and the finds: [{ key, value, photo, run }]. The exact
 * place it was taken stays here: the record has the two stops it was taken between.
 */
export function photosToKeep({ album = {}, found = {}, completions = [], round = 0 }) {
  const shots = completions.flatMap(done => shotsForCompletion(album, done, completions).filter(shot => shot.photo && Number.isFinite(ms(shot.at))).map(shot => ({
    key: `memory:${done.id}-${ms(shot.at)}-${round}`, photo: shot.photo, run: shot.run,
    value: { walk: `walk:${done.id}`, type: "photo", walkId: done.walkId, title: album[done.walkId]?.title ?? done.title ?? null, at: shot.at,
      from: shot.from ?? null, to: shot.to ?? null, prompt: shot.prompt ?? null, ...(shot.cameo && { cameo: shot.cameo }) } })));
  const finds = Object.entries(found).filter(([, find]) => find?.photo).map(([id, find]) => ({
    key: `memory:find-${id}-${round}`, photo: find.photo, value: { type: "find", find: id, at: find.foundAt } }));
  return [...shots, ...finds];
}

/** Takes photos out of this browser: { times: the moments they were taken (ms), finds: their ids }. */
export function dropPhotos(here, { times = new Set(), finds = new Set() }) {
  const album = here.album(), found = here.found();
  const left = Object.fromEntries(Object.entries(album).map(([walk, entry]) => [walk, { ...entry, shots: (entry.shots ?? []).filter(shot => !times.has(ms(shot.at))) }]).filter(([, entry]) => entry.shots.length));
  const count = a => Object.values(a).reduce((n, entry) => n + (entry.shots?.length ?? 0), 0);
  if (count(left) !== count(album)) here.saveAlbum(left);
  if (Object.keys(found).some(id => finds.has(id))) here.saveFound(Object.fromEntries(Object.entries(found).filter(([id]) => !finds.has(id))));
}
/** One photo, as the viewer names it: { at } for one taken on the way, { find } for a find. */
export const onePhoto = ({ at = null, find = null }) => ({ times: new Set(at && !find ? [ms(at)] : []), finds: new Set(find ? [find] : []) });

/**
 * store: lib/item-store.mjs, the account's. here: { album(), found(), saveAlbum(a), saveFound(f), show({ shots, found }) }, this
 * browser's photos. redraw(item): the JPEG to send. changed(): records were written, sync them. tell(): something to show changed.
 */
export function createKeptPhotos({ client, uid, store, here, redraw, changed, tell = () => {}, online = () => globalThis.navigator?.onLine !== false,
  now = Date.now, timers = { set: (f, wait) => setTimeout(f, wait), clear: id => clearTimeout(id) } }) {
  const bucket = () => client.storage.from("activity-photos");
  const links = new Map();   // file -> { url, until }
  let running = null, stopped = false, tries = 0, retry = null, failed = false, unopened = 0, opened = false;

  const choice = () => store.get(`setting:${CHOICE}`)?.v?.v ?? null;
  const wanted = () => Boolean(uid && choice()?.keep);
  const completions = () => store.load().view.completions;
  const local = () => photosToKeep({ album: here.album(), found: here.found(), completions: completions(), round: choice()?.round ?? 0 });
  const records = () => store.entries().filter(([key]) => key.startsWith("memory:"));
  const live = () => records().filter(([, r]) => !r.d && r.v?.path);
  const waiting = () => wanted() ? local().filter(item => !store.get(item.key)) : [];
  const orphans = () => store.meta().orphans ?? [];

  const dropHere = which => dropPhotos(here, which);
  function dropKeys(keys) {
    const parts = keys.map(key => ({ find: /^memory:find-(.+)-\d+$/.exec(key)?.[1], time: /-(\d{12,})-\d+$/.exec(key)?.[1] }));
    if (keys.length) dropHere({ finds: new Set(parts.map(part => part.find)), times: new Set(parts.filter(part => !part.find).map(part => Number(part.time))) });
  }
  /** A photo deleted on another device, or with its walk, goes here too. Only while they're kept: once off, each browser's are its own. */
  function tidy() {
    if (!wanted()) return;
    dropKeys(records().filter(([key, r]) => r.d && key.endsWith(`-${choice().round ?? 0}`)).map(([key]) => key));
  }

  async function pass() {
    for (const file of orphans()) {   // sent, then its photo or its walk was deleted before the record landed
      const { error } = await bucket().remove([file]);
      if (error) throw error;
      store.setMeta({ orphans: orphans().filter(other => other !== file) });
    }
    tidy();
    let sent = 0, unread = false;
    for (const item of waiting()) {
      if (stopped || !online()) break;
      const jpeg = await redraw(item).catch(() => null);
      if (!jpeg) { unread = true; continue; }   // one that can't be read doesn't hold up the others
      if (stopped) break;
      const path = `${uid}/${fileOf(item.key)}`;
      const { error } = await bucket().upload(path, jpeg, { contentType: "image/jpeg", upsert: false });
      if (error && !exists(error)) throw error;
      // meanwhile the person may have signed out, deleted it or its walk, or changed their mind: then the file goes again
      if (stopped) break;   // the next time here finds the file already there
      if (!waiting().some(other => other.key === item.key)) { orphan(path); continue; }
      store.write(item.key, { value: { ...item.value, path } });
      sent++;
      tell();
    }
    if (sent) changed();
    if (unread) throw new Error("A photo couldn’t be read.");
  }
  const orphan = file => { store.setMeta({ orphans: [...new Set([...orphans(), file])] }); again(0); };
  /** Deletes a photo's record; the account deletes its file with it, but only of a record it has heard of. */
  function drop(key, r) {
    store.write(key, { deleted: true });
    if (r.dirty) orphan(r.v.path);
  }
  function again(wait = RETRY_MS[tries++]) {
    timers.clear(retry);
    retry = wait == null || stopped ? null : timers.set(() => { retry = null; void run(); }, wait);   // after the last one it waits for the next sync
  }
  /** Sends what isn't there yet. Never in the way of a sync: it runs beside it, one photo at a time. */
  function run() {
    if (!uid || stopped) return Promise.resolve();
    running ??= pass().then(() => { tries = 0; failed = false; }, () => { failed = true; again(); })
      .finally(() => { running = null; if (stopped) return; if (opened) void open(); else { show(); tell(); } });
    return running;
  }

  /** What's in the account and not in this browser, for the pages that show photos. Links last an hour. */
  function show() {
    const have = new Set(local().map(item => item.key));
    const shots = [], found = {};
    let shut = 0;
    if (uid) for (const [key, { v }] of live()) {
      if (have.has(key)) continue;
      const url = links.get(v.path)?.url;
      if (!url) { shut++; continue; }
      if (v.type === "find") found[v.find] = { photo: url, foundAt: v.at, inAccount: true };
      else shots.push({ walkId: v.walkId, title: v.title, shot: { photo: url, at: v.at, point: null, from: v.from, to: v.to, run: v.walk.slice(5), prompt: v.prompt, ...(v.cameo && { cameo: v.cameo }), inAccount: true } });
    }
    unopened = shut;
    here.show({ shots, found });
  }
  async function open() {
    if (!uid || stopped) return;
    const have = new Set(local().map(item => item.key));
    const files = live().filter(([key, { v }]) => !have.has(key) && !(links.get(v.path)?.until > now() + LINK_SPARE_MS)).map(([, { v }]) => v.path);
    for (let i = 0; i < files.length; i += 100) {
      const { data } = await bucket().createSignedUrls(files.slice(i, i + 100), LINK_S).catch(() => ({}));
      if (stopped) return;
      for (const link of data ?? []) if (link.signedUrl) links.set(link.path, { url: link.signedUrl, until: now() + LINK_S * 1000 });
    }
    opened = true;   // from here on, one that comes from another phone is opened as it comes
    show();
    tell();
  }

  return {
    wanted, run, open, show,
    /** Whether they've been asked: true, false, or null for not yet. */
    answer: () => choice()?.keep ?? null,
    /** { kept, waiting, failed, onlyThere, unopened }: in the account for certain, still to go, the last try failed, not in this browser, and not shown yet. */
    state() {
      const have = new Set(local().map(item => item.key)), sent = live(), kept = sent.filter(([, r]) => !r.dirty);
      return { kept: kept.length, waiting: waiting().length + sent.length - kept.length, failed, onlyThere: kept.filter(([key]) => !have.has(key)).length, unopened: opened ? unopened : 0 };
    },
    /** What the next answer writes in the profile. Off deletes the account's copies; the ones in this browser stay. */
    choose(keep) {
      tries = 0; failed = false;
      const old = choice();
      if (!keep) for (const [key, r] of live()) drop(key, r);
      return { [CHOICE]: { keep, round: (old?.round ?? 0) + (!keep && old?.keep ? 1 : 0), at: new Date(now()).toISOString() } };
    },
    /** One photo, everywhere: { at } or { find }. */
    remove({ at = null, find = null }) {
      for (const [key, r] of live()) if (find ? r.v.type === "find" && r.v.find === find : r.v.type === "photo" && ms(r.v.at) === ms(at)) drop(key, r);
      dropHere(onePhoto({ at, find }));
      show();
      changed();
    },
    /** Walks about to be deleted: while photos are kept, theirs go too (the confirm says so). all: every finished walk, before the delete. */
    walksGone(gone, all) {
      const keys = new Set(gone.map(done => `walk:${done.id}`));
      for (const [key, r] of live()) if (keys.has(r.v.walk)) drop(key, r);
      if (wanted()) dropHere({ times: new Set(gone.flatMap(done => shotsForCompletion(here.album(), done, all).map(shot => ms(shot.at)))) });
      show();
    },
    /** The account refused these because their walk was deleted: the file must not stay there, nor the photo here. */
    refused(keys) {
      for (const key of keys) orphan(`${uid}/${fileOf(key)}`);
      if (wanted()) dropKeys(keys);
    },
    /** The photos only this browser has, for signing out: every one that isn't in the account for certain. */
    onlyHere() {
      const sent = new Set(local().filter(item => { const r = store.get(item.key); return r && !r.dirty && !r.d; }).map(item => item.photo));
      return [...Object.values(here.album()).flatMap(entry => entry.shots ?? []), ...Object.values(here.found())].map(item => item?.photo).filter(photo => photo && !sent.has(photo));
    },
    /** The photos only the account has, as files to save before it stops keeping them. */
    async files() {
      const have = new Set(local().map(item => item.key)), got = [];
      for (const [, { v }] of live().filter(([key]) => !have.has(key))) {
        const { data, error } = await bucket().download(v.path);
        if (error) throw error;
        got.push(new File([data], `ontheway-${got.length + 1}.jpg`, { type: "image/jpeg" }));
      }
      return got;
    },
    start() { stopped = false; show(); },
    /** Before the session changes. Resolves when the request that's out has come back. */
    stop() { stopped = true; timers.clear(retry); retry = null; return running ?? Promise.resolve(); },
  };
}

/** Where the photos are, in one sentence: { text, done, again }. state: createKeptPhotos().state(). */
export function keptLine({ answer, kept = 0, waiting = 0, failed = false, offline = false }) {
  if (!answer) return { text: "Your photos stay in this browser. You can change that in Settings." };
  if (waiting && offline) return { text: "Your photos go to your account when you’re back online. Until then they’re in this browser." };
  if (waiting && failed) return { text: "Couldn’t save every photo to your account yet. They’re in this browser.", again: true };
  if (waiting) return { text: "Saving your photos to your account…" };
  return kept ? { text: "Your photos are in your account. Only you can see them.", done: true } : { text: "Photos from your next walk go to your account. Only you can see them." };
}
