// First-party usage events on the device (docs/designs/2026-12-19-p0-analytics-foundation.md §3, §5). Events wait in a
// localStorage queue and go to log_events in batches; nothing is recorded or sent unless analyticsAllowed(). Never a name,
// a position or a time of day: a Boston day, a day-only id, durations measured on the device, and props checked against
// the database's own lists (lib/analytics-allowlist.mjs) before they are queued.
import { ALLOWED, NEEDS_SESSION, REQUIRED, RULES } from "./analytics-allowlist.mjs";
import { googleCalls } from "./api-budget.mjs";

const QUEUE = "rt2:analytics:q", SWITCH = "rt2:analytics", INSTALL = "rt2:install", TESTER = "rt2:tester", INTERNAL = "rt2:internal",
  TOLD = "rt2:analytics:told", PROBE = "rt2:analytics:probe", OWED = "rt2:analytics:forget", SECRET = "rt2:analytics:secret";
const CODE = /^[a-z]{10}$/;   // an enrolled tester code exactly (decision 19, P4-7): a near miss never replaces a stored code
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LATE_DAYS = 7;                                  // the database refuses anything later (decision 18)
const BATCH = 100, QUEUE_MAX = 2000, EVERY_MS = 30_000, NEW_SESSION_MS = 30 * 60_000;
const BACKOFF = [1000, 4000, 10_000, 30_000];
const DEV = process.env.NODE_ENV !== "production";
const APP_VERSION = /^[A-Za-z0-9._-]{1,40}$/.test(process.env.NEXT_PUBLIC_APP_VERSION ?? "") ? process.env.NEXT_PUBLIC_APP_VERSION : "unversioned";

// "YYYY-MM-DD" in Boston, from formatToParts, so no locale's date format is assumed (review, with F10).
const BOSTON = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
export function bostonDay(date = new Date()) {
  const p = Object.fromEntries(BOSTON.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${p.year}-${p.month}-${p.day}`;
}
const addDays = (day, n) => { const t = new Date(`${day}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

/** UUIDv7 whose timestamp is the day only (midnight UTC of the Boston day): RFC 9562 §6.1 allows altering it. */
export function dayEventId(dayKey) {
  const [y, m, d] = dayKey.split("-").map(Number);
  let ms = BigInt(Date.UTC(y, m - 1, d));
  const b = crypto.getRandomValues(new Uint8Array(16));
  for (let i = 5; i >= 0; i--) { b[i] = Number(ms & 0xffn); ms >>= 8n; }
  b[6] = 0x70 | (b[6] & 0x0f); b[8] = 0x80 | (b[8] & 0x3f);
  const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** This build sends usage data (the production deploy). The screens mention usage data only then (decision 1, 20 Dec). */
export const usageBuild = process.env.NEXT_PUBLIC_ANALYTICS === "on";

// Crawlers that run JavaScript but don't set navigator.webdriver (review F21). Read on the device, never sent.
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|embedly|preview/i;

/** Sent only from the production build, on the production host, by a person, outside Europe, unless switched off. */
export function analyticsAllowed({ env = process.env.NEXT_PUBLIC_ANALYTICS, nav = globalThis.navigator, loc = globalThis.location,
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone, consent } = {}) {
  return env === "on" && !nav?.webdriver && !BOT.test(nav?.userAgent ?? "")
    && loc?.hostname === "ontheway.one"
    && !zone?.startsWith("Europe/")                      // decision 12 (review F19)
    && consent !== "off" && consent !== "stopping";
}

// ---------- props: the database's rules, plus two of the device's own ----------
const TOKEN = /^[A-Za-z0-9_:.-]{1,64}$/;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
/** A string the database takes: a short token with no clock inside, such as a Date.now() (UUIDs are random, set aside first). */
export const tokenOk = s => TOKEN.test(s) && !/[0-9]{10}/.test(s.replace(UUID, ""));
/** Refused on the device only: a decimal (a coordinate) or a clock time, which the token rule alone would let through. */
export const DEVICE_ONLY = /\d\.\d|\d:\d\d/;

function valueOk(name, key, v) {
  const shaped = typeof v === "boolean" || (Number.isInteger(v) && Math.abs(v) < 1e9) || (typeof v === "string" && tokenOk(v) && !DEVICE_ONLY.test(v));
  const rule = RULES[name]?.[key];
  if (!shaped || rule === undefined) return shaped;
  return Array.isArray(rule) ? rule.includes(v) : typeof v === "number" && v >= 0 && v <= rule;
}

/**
 * The props the database would take: a refused or unknown prop is dropped, not the event (re-review F39); null and
 * undefined mean "not set". Null when the event can't go: an unknown name, or a required prop missing or refused.
 * (At most 9 props of 64 characters, so the database's 2 KB limit can't be reached.)
 */
export function checkProps(name, props = {}) {
  const keys = ALLOWED[name];
  if (!keys) return null;
  const kept = {}, dropped = [];
  for (const [key, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null) continue;
    if (keys.includes(key) && valueOk(name, key, v)) kept[key] = v; else dropped.push(key);
  }
  return (REQUIRED[name] ?? []).every(key => key in kept) ? { props: kept, dropped } : null;
}

// the only walk ids sent as they are (P4-11): a catalogue slug, or one of these kinds with a random UUID
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LISTED = /^(?:logged|custom|share|lobby):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The walk_id every device sends for a walk (review F8; re-review F26, F39; P4-11): a catalogue slug or a listed kind
 * with a UUID as it is, a friend's walk as share:<id> whether walked from the link or the saved copy, and anything else
 * (custom:<Date.now()>, preview:, any draft: including a single place's, a place id, over 64 characters) as its prefix
 * and a hash of its stops in order, so every device holding the walk computes the same id and no time or place id is in it.
 * A suggested walk (preview:) starts where the person is, so its hash is keyed by this install's secret (review W-7):
 * the same walk keeps its id here, and a list of places can't give its stops back. secret: the app's own by default.
 */
export async function analyticsWalkId(walk, secret = null) {
  const id = String(walk?.id ?? "");
  const friend = /^(?:share|saved):(.+)$/.exec(id);
  const plain = friend ? `share:${friend[1]}` : id;
  if ((SLUG.test(plain) || LISTED.test(plain)) && tokenOk(plain)) return plain;
  const prefix = /^([a-z_]{1,20}):/i.exec(id)?.[1] ?? "walk";
  const stops = JSON.stringify((walk?.stops ?? []).map(stop => String(stop?.placeId ?? stop?.id ?? "")));
  const keyed = prefix === "preview" ? `${secret ?? analytics.walkSecret()}${stops}` : stops;   // a UUID, then the list
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(keyed)));
  // letters a–p, one per 4 bits: 16 hex digits would sometimes hold a 10-digit run, which the database refuses
  return `${prefix}:${[...hash.slice(0, 8)].map(b => "abcdefghijklmnop"[b >> 4] + "abcdefghijklmnop"[b & 15]).join("")}`;
}

// ---------- the defaults the app uses; tests pass their own ----------
async function rpc(name, body, token) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  // the headers supabase-js sends; without a session the key alone, so a visitor's events stay a visitor's (re-review F34)
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, { method: "POST", keepalive: true, signal: AbortSignal.timeout(15_000),
    headers: { apikey: key, Authorization: `Bearer ${token ?? key}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  // PostgREST's own code too: PGRST202 is a function the database doesn't have (before the migration is applied)
  if (!res.ok) throw Object.assign(new Error(`${name} answered ${res.status}`), { status: res.status, code: (await res.json().catch(() => null))?.code });
  return res.json();
}
const postEvents = (events, token) => rpc("log_events", { events }, token);
// the caller is exactly the token's: supabase-js would send the key alone when a session can't be refreshed, and the
// erase would then "succeed" as a visitor's, with the person's own events left
const postErase = (p_install, token) => rpc("forget_my_analytics", { p_install }, token);
async function supabaseSession() {
  const { supabase } = await import("./supabase.mjs");
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;   // unknown (offline refresh): wait, never drop
  const user = data.session?.user;
  return user ? { userId: user.id, token: data.session.access_token, anonymous: user.is_anonymous === true } : null;
}
/** supabase-js answers a refusal (RLS, an account's 21st browser) or a network error with { error }, never a throw (P4-5). */
export async function linkInstall(install_id, client) {
  client ??= (await import("./supabase.mjs")).supabase;
  const { error } = await client.from("analytics_installs").upsert({ install_id }, { ignoreDuplicates: true });
  if (error) throw error;
}

// the walk start's own guest sign-in, so the app's instance makes the guest a waiting walk needs (F27; P4-6)
async function guestSignIn() {
  await (await import("./log-excursion.mjs")).excursionSession();
}

/**
 * One device's analytics. send(events, token) is log_events (token null: no session), and erase(install, token) is
 * forget_my_analytics, which answers how many events went; session() is the current
 * { userId, token, anonymous } or null, and throws when it can't tell; ensureSession() makes the guest session a walk
 * needs (F27), by default the walk start's excursionSession.
 */
export function createAnalytics({ storage, send = postEvents, erase = postErase, session = supabaseSession, ensureSession = guestSignIn, link = linkInstall,
  enabled = options => analyticsAllowed(options), today = () => bostonDay(), now = () => Date.now(), win = globalThis.window, doc = globalThis.document,
  capMs = 5000, calls = googleCalls, warn = DEV ? (...args) => console.warn(...args) : () => {} } = {}) {
  const store = () => storage ?? globalThis.localStorage;
  const get = key => { try { return store()?.getItem(key) ?? null; } catch { return null; } };
  const listeners = new Set();
  /** False when the browser didn't keep it (full or blocked). */
  const put = (key, value) => {
    try { if (value == null) store().removeItem(key); else store().setItem(key, value); } catch { return false; }
    for (const heard of listeners) heard();
    return true;
  };
  // a test write, until one works: repeated on every read, two tabs' storage events would wake each other forever
  let writable = false;
  const canStore = () => (writable ||= (() => { try { store().setItem(PROBE, "1"); store().removeItem(PROBE); return true; } catch { return false; } })());
  // shortcut: one queue for every tab, read and written whole; two tabs appending in the same instant could lose one event
  const list = key => { try { return JSON.parse(get(key) ?? "[]"); } catch { return []; } };
  const load = () => list(QUEUE);
  const save = q => put(QUEUE, q.length ? JSON.stringify(q.slice(-QUEUE_MAX)) : null);   // shortcut: 2,000 events, the oldest go first
  // null: on; "stopping": analytics_off waits to be delivered; "off", also once no analytics_off is left to wait for (it
  // passed 7 days, or went with a delete or a sign-out)
  const consent = () => { const c = get(SWITCH); return c === "stopping" && !load().some(x => x.e.name === "analytics_off") ? "off" : c; };
  // the first-launch line was seen here: until then events wait on the device, and no account is linked (screens spec §3.5)
  const told = () => get(TOLD) === "1";
  // whether anything may be recorded here, and so an install id kept: switched on, and allowed in this browser
  const allowed = () => consent() === null && enabled();
  const knownInstall = () => (UUID_SHAPE.test(get(INSTALL) ?? "") ? get(INSTALL) : null);
  const installId = () => {
    let id = knownInstall();
    if (!id) { id = crypto.randomUUID(); put(INSTALL, id); }
    return id;
  };
  // erasures the server hasn't confirmed: { id, who, install, partly }. who: the user id that asked, null for a visitor,
  // "?" while this page doesn't know its session. Survives a sign-out: an id, never a token.
  let unsaved = null;   // storage refused the list: kept for this page's life
  const owed = () => unsaved ?? list(OWED);
  const saveOwed = all => { unsaved = put(OWED, all.length ? JSON.stringify(all) : null) ? null : all; };
  // the key to a suggested walk's id (analyticsWalkId, W-7): made here, never sent, replaced when usage data is erased.
  // Stored only where usage data may be kept and once the first-launch line was seen (V-3); otherwise, and where storage
  // refuses it, one for the page's life, so a walk's open and its start still share an id
  let secretHere = null;
  const walkSecret = () => {
    const kept = get(SECRET);
    if (kept) return kept;
    const fresh = secretHere ?? crypto.randomUUID();
    secretHere = allowed() && told() && put(SECRET, fresh) ? null : fresh;   // null once stored: an erase in another tab replaces it here too
    return fresh;
  };

  // owner: the session's user id when an event is recorded, null for none, "?" until the first read. Never sent.
  let owner = "?", sessionId = null, seq = 0, hiddenAt = null, openedAt = now(), once = new Set(), opens = 0;
  let reported = null;   // the Google call counts api_usage has covered, from start()
  let inflight = null, failures = 0, retryAt = 0, sessionFailures = 0, sessionRetryAt = 0, retryTimer = null, stopped = null, warnedInvalid = false;
  let linkedFor = null, linking = false, paused = false, starting = null;
  let lastGuest = null;   // the last guest session an erase was asked under, for after a sign-in replaces it; never an account's
  // set by beforeAuthChange until signedIn or signedOut (or 60 s, for a sign-in that failed quietly): no guest is made
  // while someone signs in, since the sign-in replaces it and the walk would belong to an orphan (P4-6)
  let noGuestUntil = 0;
  const heldOn = {};   // a group's Boston day when a cap stopped it; the caps are daily

  function record(name, props) {
    const checked = checkProps(name, props);
    if (!checked) { warn(`analytics: ${name} not recorded (unknown event, or a required prop missing or refused)`); return false; }
    if (checked.dropped.length) warn(`analytics: ${name} recorded without ${checked.dropped.join(", ")}`);
    sessionId ??= crypto.randomUUID();
    const day = today(), tester = get(TESTER);
    const event = { event_id: dayEventId(day), install_id: installId(), session_id: sessionId, seq: seq++, name, props: checked.props,
      occurred_on: day, app_version: APP_VERSION, internal: get(INTERNAL) === "1", tester: CODE.test(tester ?? "") ? tester : null };
    save([...load(), { e: event, o: owner }]);
    return true;
  }

  /** Queue one event; false (and nothing stored) when analytics is off, not allowed here, or the event can't go. */
  function track(name, props = {}) {
    if (name === "analytics_off" || !allowed()) return false;
    return record(name, props);
  }

  const resolveUnknown = id => { const q = load(); if (q.some(x => x.o === "?")) save(q.map(x => (x.o === "?" ? { ...x, o: id } : x))); };
  // an event goes only under the session it was recorded in; another user's never goes (re-review F34)
  const keepOnly = id => { const q = load(), kept = q.filter(x => x.o === null || x.o === id); if (kept.length < q.length) save(kept); };
  const needsSession = x => NEEDS_SESSION.includes(x.e.name);
  const orphan = x => x.o === null && needsSession(x);
  // a walk or memory event recorded with no session (a first walk offline, before its guest sign-in) is the guest's that
  // this browser's walk start creates: re-stamped when that guest session is learned, dropped if an account comes first,
  // so it never goes to an account (re-review M3)
  const adoptOrphans = (id, guest) => {
    const q = load();
    if (q.some(orphan)) save(guest ? q.map(x => (orphan(x) ? { ...x, o: id } : x)) : q.filter(x => !orphan(x)));
  };
  // the browser is linked to a permanent account once per user, on any session found permanent, a guest upgraded in place
  // included (re-review L4); a refusal (a JWT from before the upgrade, an account's 21st browser) is retried next time
  function linkOnce(userId) {
    if (linkedFor === userId || linking || !enabled() || !told() || consent() !== null || owed().length) return;
    linking = true;
    Promise.resolve().then(() => link(installId())).then(() => { linkedFor = userId; }, () => {}).finally(() => { linking = false; });
  }
  // an erase asked for before this page knew its session is the guest's who comes back. Never an account's: an account's
  // delete needs its session, so an account found here didn't ask, and only this browser's signed-out events go
  function nameOwed(userId, permanent) {
    if ((userId && permanent === undefined) || !owed().some(x => x.who === "?")) return;
    saveOwed(owed().map(x => (x.who === "?" ? { ...x, who: permanent === false ? userId : null } : x)));
  }
  // permanent: true, false, or undefined when not said, which never gets a walk recorded with no session and never links
  function learned(userId, permanent) {
    resolveUnknown(userId); nameOwed(userId, permanent);
    if (userId) adoptOrphans(userId, permanent === false);
    owner = userId; keepOnly(userId);
    if (userId && permanent === true) linkOnce(userId);
  }

  function fail() {
    retryAt = now() + BACKOFF[Math.min(failures++, BACKOFF.length - 1)];
    if (stopped) { clearTimeout(retryTimer); retryTimer = setTimeout(flush, retryAt - now()); }
  }

  const permanence = auth => (typeof auth?.anonymous === "boolean" ? !auth.anonymous : undefined);

  /**
   * The erasures still owed, before anything else goes (screens spec §3.5, item 6): the person's request, not usage data,
   * so neither the switch, the first-launch line nor the time zone holds it back. Each is asked only as who asked for it:
   * a visitor's without a session, anyone else's with their own token. Someone who isn't here keeps it owed until they
   * are: only this browser's signed-out events go meanwhile, once. False: one that could be asked for wasn't answered.
   */
  async function eraseOwed() {
    if (!owed().length) return true;
    let auth;
    try { auth = await session(); } catch { fail(); return false; }
    if (auth?.anonymous === true) lastGuest = auth;
    nameOwed(auth?.userId ?? null, permanence(auth));
    for (const { id, who, install, partly } of owed()) {
      const here = who === null || who === auth?.userId, as = here ? auth : who === lastGuest?.userId ? lastGuest : null;
      if (!here && !as && (partly || !install)) continue;
      try {
        const erased = await erase(install, who === null ? null : as?.token ?? null);
        if (!Number.isInteger(erased)) throw new Error("forget_my_analytics gave no count");
      } catch (e) {
        // no erase function on the server: nothing was ever stored there to erase (decision 1, 20 Dec), so it isn't owed
        if (e?.status === 404 && e?.code === "PGRST202") { saveOwed(owed().filter(x => x.id !== id)); continue; }
        if (here || !as) { fail(); return false; }
        if (e?.status === 401) lastGuest = null;   // expired, an hour at most after the sign-in
        continue;
      }
      failures = 0;
      saveOwed(owed().flatMap(x => (x.id !== id ? [x] : here || as ? [] : [{ ...x, partly: true }])));
    }
    return true;
  }

  async function run() {
    if (now() < retryAt || (owed().length && !(await eraseOwed()))) return;
    if (!enabled() || !told() || consent() === "off") return;
    const day = today(), oldest = addDays(day, -LATE_DAYS);
    const queue = load(), fresh = queue.filter(x => x.e.occurred_on >= oldest);
    if (fresh.length < queue.length) { warn(`analytics: ${queue.length - fresh.length} events more than ${LATE_DAYS} days old dropped`); save(fresh); }
    if (!fresh.length) return;
    let auth;
    try { auth = await session(); } catch { return fail(); }
    // a walk recorded before its guest session exists waits for one; the guest sign-in is retried with backoff (F27)
    if (!auth && ensureSession && now() >= sessionRetryAt && now() >= noGuestUntil
      && load().some(x => x.o !== "?" ? x.o === null && needsSession(x) : needsSession(x))) {
      try { await ensureSession(); sessionFailures = 0; auth = await session(); }
      catch (e) {
        warn(`analytics: the guest sign-in for a waiting walk failed (${e?.message ?? e})`);
        sessionRetryAt = now() + BACKOFF[Math.min(sessionFailures++, BACKOFF.length - 1)];
      }
    }
    const me = auth?.userId ?? null;
    learned(me, permanence(auth));
    // signed-out events have no owner, so an erase still owed to someone who isn't here would take them too: they wait
    const groups = owed().length ? [] : [{ key: "visitor", token: null, pick: x => x.o === null && !needsSession(x) }];
    if (me) groups.push({ key: "session", token: auth.token, pick: x => x.o === me });
    const holdsOff = g => load().some(x => g.pick(x) && x.e.name === "analytics_off");
    groups.sort((a, b) => holdsOff(a) - holdsOff(b));   // analytics_off is the last event sent (D4)
    for (const group of groups) {
      if (heldOn[group.key] === day) continue;
      for (;;) {
        if (paused) return;   // forgetQueued holds the queue: the kept walk's events wait for resume() (P5-6)
        const batch = load().filter(group.pick).slice(0, BATCH);
        if (!batch.length) break;
        let r;
        try { r = await send(batch.map(x => x.e), group.token); } catch { return fail(); }
        if (typeof r?.inserted !== "number") return fail();
        failures = 0;
        // the capped are the batch's tail; with needs_session, the walk and memory events stay for a session
        const answered = batch.slice(0, batch.length - (r.capped || 0));
        const waits = r.needs_session > 0 ? answered.filter(needsSession) : [];
        const done = new Set(answered.filter(x => !waits.includes(x)).map(x => x.e.event_id));
        if (r.invalid > 0 && !warnedInvalid) { warnedInvalid = true; warn(`analytics: the database refused ${r.invalid} events (dropped)`); }
        save(load().filter(x => !done.has(x.e.event_id)));
        if (get(SWITCH) === "stopping" && batch.some(x => x.e.name === "analytics_off" && done.has(x.e.event_id))) { put(SWITCH, "off"); save([]); return; }
        if (r.capped > 0) heldOn[group.key] = day;
        if (r.capped > 0 || waits.length || !done.size) break;
      }
    }
  }

  /** Send what's waiting; one flush at a time, and none while forgetQueued holds the queue. */
  function flush() {
    if (paused) return Promise.resolve();
    inflight ??= run().finally(() => { inflight = null; });
    return inflight;
  }

  const onOnline = () => { failures = 0; retryAt = 0; sessionFailures = 0; sessionRetryAt = 0; flush(); };
  // the Google calls since the last report (lib/api-budget.mjs counts them per tab); no Google call is added
  const reportUsage = () => {
    if (!reported) return;
    const counts = calls() ?? {}, props = {};
    for (const key of ALLOWED.api_usage) {
      const made = (counts[key] ?? 0) - (reported[key] ?? 0);
      if (made > 0) props[key] = Math.min(made, RULES.api_usage[key]);   // shortcut: past 1,000 in one report the rest isn't counted
    }
    reported = counts;
    if (Object.keys(props).length) track("api_usage", props);
  };
  const onHide = () => { reportUsage(); flush(); };
  const onVisibility = () => {
    if (doc.visibilityState === "hidden") { hiddenAt = now(); reportUsage(); }
    else {
      if (hiddenAt !== null && now() - hiddenAt >= NEW_SESSION_MS) {   // a return after 30 min is a new app open, which the app records (S1)
        sessionId = null; seq = 0; openedAt = now(); once = new Set(); opens++;
        for (const heard of listeners) heard();
      }
      hiddenAt = null;
    }
    flush();
  };

  return {
    track,
    /** track, once per app open (a page load, or a return after 30 minutes away) for each key. */
    trackOnce(name, props = {}, key = name) {
      if (once.has(key) || !track(name, props)) return false;
      once.add(key);
      return true;
    },
    /** Which app open of this page load it is: 0, then one more for each return after 30 minutes away (subscribe hears it). */
    appOpen: () => opens,
    /** Milliseconds since this app open began, for ms_since_open: measured on the device, never a time of day. */
    msSinceOpen: () => now() - openedAt,
    flush,
    /** What's waiting, oldest first (without owners). */
    queued: () => load().map(x => x.e),
    /** p_install for every reset_walk_history and forget_my_analytics call (re-review L6); null if this browser never recorded one. */
    installId: knownInstall,
    /** This install's key to suggested walks' ids (analyticsWalkId): never sent. */
    walkSecret,

    /**
     * "Delete my walk history" (P4-2), before the server erases: no flush starts, the batch in flight lands, then the queue
     * goes except keepWalkSession's events (the walk kept on through the reset). With resetAt (ms), a reset heard later:
     * only events dated on or before its Boston day go. Resolves to resume(), which the caller runs once the server has
     * answered, so nothing goes between the two.
     */
    async forgetQueued({ keepWalkSession = null, resetAt = null } = {}) {
      paused = true; clearTimeout(retryTimer);
      secretHere = null; put(SECRET, null);   // a suggested walk after the erase can't be tied to one before it (W-7)
      const through = resetAt == null ? null : bostonDay(new Date(resetAt));
      // the run in flight stops before its next batch (paused), so only the batch already sent lands before the erasure
      save(load().filter(x => (keepWalkSession != null && x.e.props?.walk_session === keepWalkSession) || (through != null && x.e.occurred_on > through)));
      if (inflight) await inflight;
      let resumed = false;
      return () => { if (resumed) return; resumed = true; paused = false; flush(); };
    },

    /**
     * "Delete my walk history", once the walks are gone and before resume(): this person's usage data on the server.
     * Written down first, so no signal, a failing server or a closed tab means it's asked again at the next start, online
     * or flush, before anything else goes. True once the server has erased it.
     */
    async forget() {
      const install = knownInstall(), id = crypto.randomUUID(), who = owner;
      if (!install && (who === null || who === "?")) return true;   // nothing was ever recorded here
      saveOwed([...owed().filter(x => x.who !== who || x.install !== install), { id, who, install }]);
      await eraseOwed();
      return !owed().some(x => x.id === id);
    },

    /** Learns the session, listens for the flush triggers and flushes; resolves to a stop function. */
    start() {
      // once: a second call while the first is under way (React's development double effect) gets the same stop
      return (starting ??= (async () => {
        reported ??= calls() ?? {};   // before any await: a call the page makes while the session loads is this page's (QA D3)
        try { const auth = await session(); owner = auth?.userId ?? null; resolveUnknown(owner); } catch { /* learned at the next flush */ }
        const listeners = [[win, "online", onOnline], [win, "pagehide", onHide], [doc, "visibilitychange", onVisibility]];
        for (const [target, type, fn] of listeners) target?.addEventListener(type, fn);
        const every = setInterval(() => { if (load().length || owed().length) flush(); }, EVERY_MS);
        const stop = () => {
          for (const [target, type, fn] of listeners) target?.removeEventListener(type, fn);
          clearInterval(every); clearTimeout(retryTimer); stopped = null; starting = null;
        };
        stopped = stop;
        await flush();
        return stop;
      })());
    },

    /**
     * What the screens show (screens spec §3.5), as one string, so useSyncExternalStore can compare it: state "on",
     * "stopping" (analytics_off is waiting) or "off"; told; sends: whether usage data goes from this browser at all, the
     * switch aside; europe: a European time zone is the only reason it doesn't; code: the tester code as storage holds it.
     */
    snapshot() {
      const sends = canStore() && enabled(), code = get(TESTER);
      return JSON.stringify({ state: consent() ?? "on", told: told(), sends, europe: !sends && canStore() && enabled({ zone: null }),
        code: CODE.test(code ?? "") ? code : null });
    },
    /** fn() after anything here or in another tab that may change snapshot(); returns how to stop. */
    subscribe(fn) {
      const heard = () => fn();
      listeners.add(heard); win?.addEventListener("storage", heard);
      return () => { listeners.delete(heard); win?.removeEventListener("storage", heard); };
    },

    /** The first-launch line was seen, or one of its links tapped: remembered for this browser, and what waited goes. */
    markTold() { put(TOLD, "1"); flush(); },

    /** ?internal=1 and ?tester=<code> are read once, stored, and removed from the address bar (review F19, D3). */
    readLinkFlags(url = new URL(globalThis.location.href), history = globalThis.history) {
      const tester = url.searchParams.get("tester");
      if (url.searchParams.get("internal") === "1") put(INTERNAL, "1");
      if (tester && CODE.test(tester)) { put(TESTER, tester); track("tester_code_entered", { via: "link" }); }
      if (!url.searchParams.has("internal") && !url.searchParams.has("tester")) return;
      url.searchParams.delete("internal"); url.searchParams.delete("tester");
      history?.replaceState(history.state, "", url);   // a shared or bookmarked link can't enrol or exclude someone else
    },

    /**
     * Profile: a tester enters their code again (decision 17). The code as storage now holds it; false unless it is 10
     * lowercase letters (P4-7); null if the browser didn't keep it, and then the code held before is unchanged.
     */
    enterTesterCode(input) {
      const code = String(input ?? "").trim().toLowerCase();
      if (!CODE.test(code)) return false;
      if (!put(TESTER, code) || get(TESTER) !== code) return null;
      track("tester_code_entered", { via: "profile" });
      return code;
    },

    /** Before any sign-in, sign-up, claim or sign-out: what's waiting goes under the session it was recorded in, within 5 s. */
    beforeAuthChange() {
      failures = 0; retryAt = 0; noGuestUntil = now() + 60_000;
      return Promise.race([flush(), new Promise(resolve => setTimeout(resolve, capMs))]);
    },
    /**
     * Any auth change with a session (sign-in, sign-up, claim, token refresh, upgrade in place): permanent is
     * !user.is_anonymous, always passed. Another user's events are dropped; walks recorded with no session become this
     * guest's, or are dropped for an account (M3); a permanent session links this browser, once (L4).
     */
    signedIn(userId, { permanent } = {}) {
      noGuestUntil = 0;
      learned(userId, permanent);
    },
    /** Signed out (D5): what couldn't be sent would go under the next session, so it's dropped; the tester code goes too. */
    signedOut() {
      noGuestUntil = 0;
      owner = null; keepOnly(null); nameOwed(null); put(TESTER, null);
    },

    /**
     * The Profile switch (D4): one last analytics_off and nothing else. What was queued before the switch is dropped, not
     * sent (P4-1, the lead's call); a batch already in flight still lands. Nothing is sent once analytics_off has landed.
     * Using the switch is being told: its row says what is sent.
     */
    async switchOff() {
      put(TOLD, "1");
      if (consent() !== null) return;
      if (!enabled() || !record("analytics_off", {})) { put(SWITCH, "off"); save([]); return; }
      save(load().filter(x => x.e.name === "analytics_off"));
      put(SWITCH, "stopping"); failures = 0; retryAt = 0;
      if (inflight) await inflight;   // it may end before reaching analytics_off's group
      await flush();
    },
    switchOn() { put(TOLD, "1"); put(SWITCH, null); },
  };
}

/** The app's analytics: off unless NEXT_PUBLIC_ANALYTICS=on on the production host (analyticsAllowed). */
export const analytics = createAnalytics();
