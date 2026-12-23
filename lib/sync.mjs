// The sync cycle (docs/designs/2026-12-19-p0-sync-foundation.md §5): pull what changed since the cursor, send this
// device's changes in first-dirty order through put_profile_items, act on each outcome (§4.1), then flush the walk log
// and the other queues. Also what the person is told (§5.5), a reset heard from another device (§8.2), and "Delete my
// walk history" on this one (§8.1). One instance per owner; the store is lib/item-store.mjs.
import { kindOf } from "./items.mjs";

const PAGE = 500, BATCH_ITEMS = 100, BATCH_BYTES = 512 * 1024, ROUNDS = 3;
const BACKOFF = [1000, 4000, 10_000, 30_000, 60_000];   // then every 60 s, ±20%
const DEBOUNCE_MS = 1500, SAVING_MS = 3000, WALKQ_MAX = 200;
const NOT_DELETED = "Couldn’t delete your history from your account, so nothing was deleted. Try again.";
const TOO_BIG = "This is too big to save to your account.";   // shortcut: placeholder words until the designer's
const bytes = s => new TextEncoder().encode(s).length;

/**
 * server − device, from each response's Date header (1 s resolution) when the browser can read it; Supabase's gateway
 * doesn't list Date in Access-Control-Expose-Headers, so a browser may never see it, and the sync cycle then learns the
 * offset from each put's server_now (Op 29). Read only by the reset rule for unsynced items.
 */
export const serverClock = { offset: null };
/** For createClient(url, key, { global: { fetch: clockedFetch() } }). */
export function clockedFetch(base = globalThis.fetch) {
  return async (...args) => {
    const res = await base(...args);
    const date = Date.parse(res.headers?.get?.("date") ?? "");
    if (Number.isFinite(date)) serverClock.offset = date - Date.now();
    return res;
  };
}

/**
 * One retry rule for the outboxes beside the items, the walk log and the claim's redeem (P5-11): no answer, an expired
 * session, a timeout, rate limiting and server errors wait for the next cycle; any other refusal can never change.
 */
export const retryable = status => status == null || status === 0 || status === 401 || status === 408 || status === 429 || status >= 500;

/**
 * A failed request: network (supabase-js answers a failed fetch with status 0 and never throws it), auth (expired
 * session) or server. Nothing else is "network" (P5-5): a TypeError from a bug once showed "offline" forever.
 */
export function failure(error, status) {
  const message = error?.message ?? String(error);
  const kind = status === 0 ? "network" : status === 401 || /^PGRST30[13]$/.test(error?.code ?? "") ? "auth" : "server";
  return Object.assign(new Error(message), { kind, status });
}

/**
 * client: the Supabase client signed in as uid. null: a guest with no session, or an account whose session hasn't answered
 * yet (a weak signal), and then everything waits here as it does offline. owner: uid, or "guest". install: this
 * browser's install id (rt2:install), which owns the walks it runs (§2.2). guestSync:
 * SYNC_GUESTS (off, decision 9). flushers: more queues to run after the push (analytics, a pending claim). hooks:
 * onReset({ R, T, local, kept, removed }) to clear photos and finds; memoriesGone(keys) for bytes; forgetAnalytics({
 * keepWalkSession, resetAt }) is analytics.forgetQueued (P4-2): awaited before the server erases, and on a reset heard later;
 * eraseAnalytics() is analytics.forget, for a guest's delete (an account's erases in reset_walk_history's transaction).
 * prepare: runs before each pull, inside the cycle, so its failure is retried and told like any other (the one-time import).
 */
export function createSync({ client, owner, uid, store, install = null, guestSync = false, prepare = null, flushers = [], hooks = {},
  now = () => Date.now(), random = Math.random, timers = { set: (f, ms) => setTimeout(f, ms), clear: id => clearTimeout(id) },
  locks = globalThis.navigator?.locks, online = () => globalThis.navigator?.onLine !== false,
  win = globalThis.window, doc = globalThis.document, serverOffset = () => serverClock.offset }) {
  const device = owner === "guest" && !guestSync;
  const WALKQ = `rt2:${owner}:walkq`;
  let running = null, again = false, failures = 0, lastFailure = null, triedFour = false, spent = false, signedOut = false, stopped = false;
  let retryTimer = null, debounceTimer = null, boundTimer = null, bound = null; // bound: "saving", then "slow" after 3 s, while the person waits on a change
  const listeners = new Set();

  const state = () => {
    if (device) return "device";
    if (store.full) return "full";
    if (signedOut) return "signed_out";
    if (!store.pending().length) return store.rejected().length ? "rejected" : "synced";
    if (!online() || lastFailure === "network") return "offline";
    if (!client) return "slow";   // its session hasn't answered yet
    if (failures >= 3 || spent) return "failed";
    // after 3 s, the calm "still saving to your account" line: only failed attempts make a failure, never a slow network
    return bound ?? "saving";
  };
  const emit = () => { const s = state(); for (const fn of listeners) fn(s); };
  const waiting = () => {   // the person is waiting on a change: "saving" for at most 3 s, then "slow" or the honest state
    if (bound || device || !store.pending().length) return;
    bound = "saving"; spent = false;
    timers.clear(boundTimer);
    boundTimer = timers.set(() => { bound = "slow"; emit(); }, SAVING_MS);
  };

  async function locked(fn) {
    // shortcut: no Web Locks (Safari before 15.4): two tabs may sync at once; wasteful but safe, the server's
    // compare-and-set and the revision check decide
    if (!locks?.request) return fn();
    const name = `rt2:sync:${owner}`, MISS = Symbol("busy");
    const r = await locks.request(name, { ifAvailable: true }, lock => (lock ? fn() : MISS));
    return r === MISS ? locks.request(name, fn) : r;   // another tab is syncing: wait for it once, then run (F20)
  }
  // the Date header's offset when the browser can read it; else a put's server_now, taken as the moment between sending
  // and the answer (half the round trip each way)
  const noteClock = (rows, sentAt) => {
    const serverNow = Date.parse(rows?.[0]?.server_now ?? "");
    const o = serverOffset() ?? (Number.isFinite(serverNow) ? Math.round(serverNow - (sentAt + now()) / 2) : null);
    if (o != null && o !== store.meta().offset) store.setMeta({ offset: o });
  };

  /**
   * A reset whose marker has version R and server time T (Infinity: this device asked for it). Goes: everything the
   * server had before it, and what this device never sent if it was first written here before T (an imported walk: started
   * before T), on server time. Stays: settings, a walk in progress with its memories, later things (sent again
   * as creates). Memories follow their walk. Only a walk in progress on this device stays (its record's device): one
   * running on another phone comes back when that phone hears, and one from a phone that never comes back stays gone.
   */
  // this device's walk in progress: it survives a reset (§8); another phone's comes back when that phone hears
  const walkingHere = (key, r) => kindOf(key) === "walk" && !r.d && r.v?.status === "in_progress" && (!r.v.device || r.v.device === install);
  // "in progress" means at the time of the delete (decision 10 item 6; durability §9.4 step 7; the lead, pass 5, P5-4):
  // this device's walk that ended at or after T, on server time, stays too, with its memories
  const endedAfter = (key, r, T, offset) => kindOf(key) === "walk" && !r.d && (!r.v?.device || r.v.device === install)
    && Date.parse(r.v?.completedAt ?? r.v?.endedAt ?? "") + (offset ?? 0) >= T;
  const walkSession = (all = store.entries()) => all.find(([key, r]) => walkingHere(key, r))?.[0].slice("walk:".length) ?? null;

  function applyReset(R, T, { local = false, files = true } = {}) {
    const { offset, claim } = store.meta();
    const all = store.entries();
    const live = walkSession(all);
    const kept = new Set(), removed = [];
    const after = (key, r) => {
      if (local) return false;
      // written here: its first write, so a past walk logged after the delete stays (P6-5). An import's t is 0: it predates any reset it meets
      if (r.t || kindOf(key) !== "walk") return r.t == null || r.t >= T;
      // an imported walk, or one this device only pulled: its own start
      const started = Date.parse(r.v?.startedAt ?? r.v?.completedAt ?? "");
      return !Number.isFinite(started) || started + (offset ?? 0) >= T;   // no server time learned yet: the device clock (§8.2)
    };
    for (const [key, r] of all) {
      const kind = kindOf(key);
      if (kind === "setting" || kind === "memory") continue;
      if (walkingHere(key, r) || endedAfter(key, r, T, offset) || (r.b != null ? r.b > R : after(key, r))) {
        if (kind === "walk") kept.add(key);
      } else removed.push(key);
    }
    for (const [key, r] of all) if (kindOf(key) === "memory" && !(r.b != null && r.b > R) && !kept.has(r.v?.walk)) removed.push(key);
    const gone = new Set(removed);
    for (const key of removed) store.remove(key);
    for (const [key, r] of all) if (!gone.has(key) && kindOf(key) !== "setting" && r.b != null && r.b < R) store.rebase(key);
    store.setMeta({ seenReset: Math.max(R, store.meta().seenReset), resetAt: T, files, ...(local ? {} : { resetNotice: T }),
      ...(claim && !(claim.at + (offset ?? 0) >= T) && { claim: null }) });   // an Add still waiting from before the delete: its walks stay the guest's (P7-1)
    hooks.onReset?.({ R, T, local, kept: [...kept], removed });
    if (!local) Promise.resolve(hooks.forgetAnalytics?.({ keepWalkSession: live, resetAt: T })).then(resume => resume?.(), () => {});
  }

  async function pull() {
    for (;;) {
      const { cursor } = store.meta();
      const { data, error, status } = await client.from("profile_items").select("key,value,deleted,version,updated_at")
        .eq("user_id", uid).gt("version", cursor).order("version", { ascending: true }).limit(PAGE);
      // this account's copy may be cleared already, by this tab or another (the place we asked from is gone): write nothing back
      if (stopped || store.meta().cursor !== cursor) return;
      if (error) throw failure(error, status);
      noteClock();
      let last = cursor;
      for (const row of data) {
        const version = Number(row.version);
        if (row.key === "reset:all") { if (version > store.meta().seenReset) applyReset(version, Date.parse(row.updated_at)); }
        // older than a reset already applied: that row is gone (a late answer); settings survive a reset, so never skipped (P5-8)
        else if ((version > store.meta().seenReset || kindOf(row.key) === "setting")
          && !store.reconcile(row.key, { value: row.value, deleted: row.deleted, version })) {
          store.setMeta({ cursor: last });
          throw Object.assign(new Error("Storage full"), { kind: "full" });
        }
        last = version;
      }
      if (data.length) store.setMeta({ cursor: last });
      if (data.length < PAGE) return;
    }
  }

  function batch() {
    const out = [];
    let size = 2;
    for (const [key, r] of store.pending()) {
      const item = { key, value: r.d ? null : r.v, deleted: r.d, base: r.b };
      const n = bytes(JSON.stringify(item)) + 1;
      if (n > BATCH_BYTES) { store.reject(key, TOO_BIG); continue; }
      if (out.length === BATCH_ITEMS || size + n > BATCH_BYTES) break;
      out.push([item, r]);
      size += n;
    }
    return out;
  }

  async function push() {
    for (let round = 0; round < ROUNDS; round++) {
      if (stopped) return;
      const items = batch();
      if (!items.length) return;
      const sentAt = now();
      const { data, error, status } = await client.rpc("put_profile_items", { items: items.map(([item]) => item), seen_reset: store.meta().seenReset });
      if (stopped) return;   // what landed goes once more next time, and is found already there (T10)
      if (error) throw Object.assign(failure(error, status), { once: true });   // supabase-js repeats reads, never a write
      noteClock(data, sentAt);
      if (data.length === 1 && data[0].outcome === "reset") { await pull(); continue; }   // nothing landed: hear the reset, then again
      const sent = new Map(items.map(([item, r]) => [item.key, r]));
      for (const row of data) {
        const key = row.item_key, mine = sent.get(key), version = row.item_version == null ? null : Number(row.item_version);
        if (!mine) continue;
        if (row.outcome === "applied") {
          store.settle(key, mine, version);
          if (mine.d && ["walk", "memory"].includes(kindOf(key))) store.setMeta({ files: true });   // its photos' files are queued to go
        }
        else if (row.outcome === "conflict") store.reconcile(key, { value: row.item_value, deleted: row.item_deleted, version });
        else if (row.outcome === "missing") store.rebase(key);
        else if (row.outcome === "invalid") store.reject(key, row.item_value);
        else if (row.outcome === "parent_deleted") {   // its walk was deleted: delete wins, bytes too
          if (mine.b == null) store.remove(key); else store.write(key, { deleted: true });
          hooks.memoriesGone?.([key]);
        } else throw failure({ message: `Unexpected outcome ${row.outcome}` }, 200);
      }
    }
  }

  // ---- the queues beside the items -----------------------------------------------------------------------------------
  const readQ = () => { try { return JSON.parse(store.storage.getItem(WALKQ) ?? "[]"); } catch { return []; } };
  // shortcut: 200 rows, the oldest go first; a walk logs two
  const saveQ = q => { try { if (q.length) store.storage.setItem(WALKQ, JSON.stringify(q.slice(-WALKQ_MAX))); else store.storage.removeItem(WALKQ); } catch {} };
  async function flushWalkEvents() {
    const q = readQ();
    if (!q.length || !uid) return;
    const { error, status } = await client.from("walk_events").upsert(q, { onConflict: "session_id,kind", ignoreDuplicates: true });
    const sent = new Set(q.map(r => `${r.session_id}|${r.kind}`));
    // a refusal that can never change (a check, the daily cap) is dropped so it can't block the log; the rest wait
    if (error && retryable(status)) throw failure(error, status);
    saveQ(readQ().filter(r => !sent.has(`${r.session_id}|${r.kind}`)));
  }
  async function flushFiles() {
    if (!uid || !store.meta().files) return;
    const { data, error, status } = await client.from("file_deletions").select("bucket,path");
    if (error) throw failure(error, status);
    const buckets = new Map();
    for (const f of data ?? []) buckets.set(f.bucket, [...(buckets.get(f.bucket) ?? []), f.path]);
    for (const [bucket, paths] of buckets) await client.storage.from(bucket).remove(paths);   // what's left, confirm counts
    const left = await client.rpc("confirm_file_deletions");
    if (!left.error && Number(left.data) === 0) store.setMeta({ files: false });
  }
  async function flushAll() {
    for (const fn of [flushWalkEvents, flushFiles, ...flushers]) {
      if (stopped) return;
      try { await fn(); } catch { /* each queue keeps its entries and goes again at the next cycle */ }
    }
  }

  async function cycle() {
    if (stopped) return false;
    if (device) { await flushAll(); return true; }
    if (!client) return false;
    waiting();
    const forThis = Boolean(bound);   // a try that began before they had anything to save isn't this save's failure
    emit();
    try {
      await locked(async () => { await prepare?.(); if (stopped) return; await pull(); await push(); });
    } catch (e) {
      if (stopped) return false;
      const kind = e.kind ?? "error";   // anything thrown that isn't a request's answer: a failed attempt, never "offline"
      if (kind === "auth") { signedOut = true; return false; }   // "Sign in again"; the changes stay dirty
      if (kind === "full") return false;
      failures++;
      lastFailure = kind;
      triedFour = !e.once && (kind === "network" || [503, 520].includes(e.status));
      spent = forThis && triedFour;
      const wait = BACKOFF[Math.min(failures, BACKOFF.length) - 1] * (0.8 + 0.4 * random());
      timers.clear(retryTimer);
      retryTimer = timers.set(() => { retryTimer = null; syncOnce(); }, wait);
      return false;
    }
    failures = 0; lastFailure = null; triedFour = spent = false; signedOut = false;
    timers.clear(retryTimer); retryTimer = null;
    if (!store.pending().length) { bound = null; timers.clear(boundTimer); }
    await flushAll();
    if (store.pending().length) changed();   // more than three rounds' worth, or walks a claim just brought (P6-3): they go shortly
    return true;
  }

  function syncOnce() {
    if (running) { again = true; return running; }
    running = (async () => {
      try {
        let ok;
        do { again = false; ok = await cycle(); } while (again && ok);
      } finally { running = null; emit(); }
    })();
    return running;
  }
  const wake = () => { timers.clear(retryTimer); retryTimer = null; return syncOnce(); };
  function changed() {
    if (stopped) return;
    waiting();
    emit();
    timers.clear(debounceTimer);
    debounceTimer = timers.set(() => { debounceTimer = null; if (!retryTimer) syncOnce(); }, DEBOUNCE_MS);
  }

  let unlisten = () => {};
  /**
   * Before the session changes (sign-out, another account): ends a running cycle, the first one included. A request sent
   * after that would carry the next person's session (P7-2). Resolves once the cycle is over, so wait for it, with a cap.
   */
  function stop() {
    stopped = true;
    unlisten();
    for (const t of [retryTimer, debounceTimer, boundTimer]) timers.clear(t);
    retryTimer = debounceTimer = boundTimer = null;
    return running;
  }

  return {
    state,
    /** The account doesn't answer, also when nothing waits to go up. One failed read is four tries: after no network, a 503 or a 520 supabase-js makes three more, over 7 s. A save is tried once. */
    unreachable: () => !client || signedOut || failures >= 3 || triedFour,
    stop,
    /** A walk record's own state, for its finish card (§5.5). */
    walkState(key) {
      if (device) return "device";
      const r = store.get(key);
      if (!r) return null;
      if (r.bad) return "rejected";
      if (!r.dirty) return "synced";
      const s = state();
      return s === "synced" || s === "rejected" ? "saving" : s;
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    syncOnce,
    /** After a local change: a cycle 1.5 s after the last one. */
    changed,
    /** A walk just finished: sync now, so its card reaches "synced" quickly. */
    finished: () => { waiting(); return wake(); },
    /** Listens for the triggers (online, visible, focus) and runs the first cycle; resolves to stop. */
    async start() {
      stopped = false;
      const onOnline = () => wake();
      const onVisible = () => { if (doc?.visibilityState === "visible") wake(); };
      const onFocus = () => { if (!retryTimer) syncOnce(); };
      const on = [[win, "online", onOnline], [win, "offline", emit], [win, "focus", onFocus], [doc, "visibilitychange", onVisible]];
      for (const [target, type, fn] of on) target?.addEventListener(type, fn);
      unlisten = () => { for (const [target, type, fn] of on) target?.removeEventListener(type, fn); };
      await syncOnce();
      return stop;
    },
    /** started / finished for one time through a walk: queued, sent with the next cycle, one row per kind (L10). */
    walkEvent(row) {
      const q = readQ();
      if (!q.some(r => r.session_id === row.session_id && r.kind === row.kind)) saveQ([...q, row]);
      changed();
    },
    /**
     * "Delete my walk history" (§8.1): the server first, in one transaction; only then this device, and the photo files
     * at once. If the server call fails nothing is deleted anywhere. A guest with no session has only this browser.
     */
    async deleteHistory() {
      // the analytics queue first, so a batch in flight lands before the server erases (P4-2)
      const resume = await Promise.resolve(hooks.forgetAnalytics?.({ keepWalkSession: walkSession() })).catch(() => null);
      try {
        if (!uid) {
          applyReset(store.meta().seenReset, Infinity, { local: true, files: false });
          emit();
          // then its usage data: reported, never thrown, as the walks are already gone. The analytics client asks as exactly
          // who deleted, and again until the server answers; the app always passes it.
          // shortcut: without it, asked once, and as a visitor if supabase-js can't refresh a guest's token, while the guest's
          // own events stay; drop this request once sync-contract.test.mjs goes through the hook
          const ask = hooks.eraseAnalytics ?? (async () => Boolean(client) && !(await client.rpc("forget_my_analytics", { p_install: install })).error);
          try { return { analyticsForgotten: await ask() }; } catch { return { analyticsForgotten: false }; }
        }
        await locked(async () => {
          let data, error;
          try { ({ data, error } = await client.rpc("reset_walk_history", { p_install: install })); } catch (e) { error = e; }
          if (error) throw new Error(NOT_DELETED);
          applyReset(Number(data), Infinity, { local: true });
        });
      } finally { resume?.(); }
      await flushFiles().catch(() => {});
      emit();
      return { analyticsForgotten: true };
    },
  };
}
