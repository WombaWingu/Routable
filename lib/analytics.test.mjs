// The device side of analytics (docs/designs/2026-12-19-p0-analytics-foundation.md §3, §5), against a fake log_events.
// supabase/tests/analytics-contract.test.mjs runs the same module against the real one.
import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { analyticsAllowed, analyticsWalkId, bostonDay, checkProps, createAnalytics, dayEventId, linkInstall, tokenOk } from "./analytics.mjs";
import { NEEDS_SESSION } from "./analytics-allowlist.mjs";

const memory = () => {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), get size() { return m.size; } };
};

/** Storage where the first-launch line has been seen, so usage data may go. */
const seen = () => { const m = memory(); m.setItem("rt2:analytics:told", "1"); return m; };

/** log_events as the database answers it: needs_session without a token, a cap that returns the batch's tail, dedupe by id. */
function server() {
  const s = { calls: [], seen: new Set(), offline: false, capLeft: Infinity, invalid: new Set(), tokenless: false, hang: null,
    rows: [], log: [], forgetFails: null, expired: new Set() };
  const user = token => token?.replace("token-", "") ?? null;
  /** forget_my_analytics: the caller is whoever the token says; their rows, and this browser's rows with no user. */
  s.erase = async (install, token) => {
    s.log.push(`forget ${user(token) ?? "visitor"}`);
    if (s.hang) await s.hang;
    if (s.offline) throw new TypeError("Failed to fetch");
    if (s.expired.has(token)) throw Object.assign(new Error("expired"), { status: 401 });
    if (s.forgetFails) throw Object.assign(new Error("failing"), { status: s.forgetFails });
    const before = s.rows.length;
    s.rows = s.rows.filter(row => !((token && row.user === user(token)) || (row.user === null && row.install === install)));
    return before - s.rows.length;
  };
  s.send = async (events, token) => {
    s.log.push(`events ${user(token) ?? "visitor"}`);
    s.calls.push({ names: events.map(e => e.name), ids: events.map(e => e.event_id), events, token });
    if (s.hang) await s.hang;
    if (s.offline) throw new TypeError("Failed to fetch");
    const r = { inserted: 0, ignored: 0, invalid: 0, capped: 0, needs_session: 0 };
    for (const [i, e] of events.entries()) {
      if ((!token || s.tokenless) && NEEDS_SESSION.includes(e.name)) { r.needs_session++; continue; }
      if (s.capLeft <= 0) { r.capped = events.length - i; break; }
      if (s.invalid.has(e.name)) { r.invalid++; continue; }
      if (s.seen.has(e.event_id)) { r.ignored++; continue; }
      s.seen.add(e.event_id); s.capLeft--; r.inserted++; s.rows.push({ user: user(token), install: e.install_id, name: e.name });
    }
    return r;
  };
  return s;
}

function setup({ storage = seen(), srv = server(), user = null, ...options } = {}) {
  const clock = { day: "2026-12-19", t: 1_000_000 };
  const auth = { user, upgraded: false };   // users named G… are guests (anonymous JWTs) until upgraded in place
  const a = createAnalytics({ storage, send: srv.send, erase: srv.erase, enabled: () => true, today: () => clock.day, now: () => clock.t, warn: () => {}, capMs: 50, link: async () => {},
    session: async () => (auth.user ? { userId: auth.user, token: `token-${auth.user}`, anonymous: auth.user.startsWith("G") && !auth.upgraded } : null), ...options });
  return { a, srv, storage, clock, auth };
}
const started = (options = {}) => {
  const win = new EventTarget(), doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  return { ...setup({ win, doc, ...options }), win, doc };
};
const settle = () => new Promise(resolve => setImmediate(resolve));
const walkStart = (walk_session = "s1") => ["walk_started", { walk_session, walk_id: "esplanade", source_kind: "premade", origin: "catalogue" }];

// ---- ids, days and the gates ------------------------------------------------------------------------------------------------
test("bostonDay is Boston's date, from formatToParts, across midnight UTC and daylight saving", () => {
  assert.equal(bostonDay(new Date("2026-12-20T03:30:00Z")), "2026-12-19");
  assert.equal(bostonDay(new Date("2026-12-20T05:30:00Z")), "2026-12-20");
  assert.equal(bostonDay(new Date("2026-07-04T03:59:00Z")), "2026-07-03");
});

test("dayEventId is a UUIDv7 whose timestamp is midnight UTC of the day, so no time of day is inside it", () => {
  const id = dayEventId("2026-12-19");
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(parseInt(id.replace(/-/g, "").slice(0, 12), 16), Date.UTC(2026, 11, 19));
  assert.notEqual(dayEventId("2026-12-19"), id);
});

test("analyticsAllowed: the production build, on the production host, a person, outside Europe, not switched off", () => {
  const yes = { env: "on", nav: { webdriver: false, userAgent: "Mozilla/5.0 (iPhone)" }, loc: { hostname: "ontheway.one" }, zone: "America/New_York" };
  assert.equal(analyticsAllowed(yes), true);
  const no = { "no build flag": { env: undefined }, "flag not 'on'": { env: "1" }, automation: { nav: { webdriver: true, userAgent: "x" } },
    crawler: { nav: { userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1)" } }, "headless browser": { nav: { userAgent: "HeadlessChrome/131" } },
    "another host": { loc: { hostname: "localhost" } }, Europe: { zone: "Europe/Dublin" }, "switched off": { consent: "off" }, "switching off": { consent: "stopping" } };
  for (const [why, change] of Object.entries(no)) assert.equal(analyticsAllowed({ ...yes, ...change }), false, why);
});

test("switched off by default: without NEXT_PUBLIC_ANALYTICS=on nothing is recorded, stored or sent", async () => {
  const storage = memory(), srv = server();
  const a = createAnalytics({ storage, send: srv.send, session: async () => null });
  assert.equal(a.track("feed_opened"), false);
  await a.flush();
  assert.equal(storage.size, 0);
  assert.equal(srv.calls.length, 0);
});

// ---- identity ---------------------------------------------------------------------------------------------------------------
test("an event carries a day, a day-only id, the install, the app open and its order, the flags; the owner stays on the device", () => {
  const { a, storage } = setup();
  storage.setItem("rt2:internal", "1"); storage.setItem("rt2:tester", "kqzmvxwpta");
  a.track("walk_opened", { walk_id: "esplanade", source: "catalogue", rank: 2 });
  a.track("feed_opened");
  const [one, two] = a.queued();
  assert.deepEqual(Object.keys(one).sort(), ["app_version", "event_id", "install_id", "internal", "name", "occurred_on", "props", "seq", "session_id", "tester"]);
  assert.deepEqual([one.occurred_on, one.internal, one.tester, one.install_id], ["2026-12-19", true, "kqzmvxwpta", storage.getItem("rt2:install")]);
  assert.equal(parseInt(one.event_id.replace(/-/g, "").slice(0, 12), 16), Date.UTC(2026, 11, 19));
  assert.deepEqual([two.session_id, two.seq, two.install_id], [one.session_id, one.seq + 1, one.install_id]);
  assert.match(one.app_version, /^[A-Za-z0-9._-]{1,40}$/);
});

test("readLinkFlags stores ?internal=1 and a valid ?tester= code, strips both from the address bar, and records tester_code_entered (via link)", () => {
  const { a, storage } = setup();
  const replaced = [], history = { state: { view: "walk" }, replaceState: (state, _, url) => replaced.push([state, String(url)]) };
  a.readLinkFlags(new URL("https://x.test/?walk=esplanade&tester=kqzmvxwpta&internal=1"), history);
  assert.deepEqual([storage.getItem("rt2:tester"), storage.getItem("rt2:internal")], ["kqzmvxwpta", "1"]);
  assert.deepEqual(replaced, [[{ view: "walk" }, "https://x.test/?walk=esplanade"]]);
  assert.deepEqual(a.queued().map(e => [e.name, e.props.via, e.tester]), [["tester_code_entered", "link", "kqzmvxwpta"]]);
  a.readLinkFlags(new URL("https://x.test/?walk=esplanade"), history);
  assert.equal(replaced.length, 1);   // no flags: the address bar is left alone
});

test("a malformed tester code from a link is never stored or recorded, and is still stripped", () => {
  const { a, storage } = setup();
  const replaced = [];
  for (const code of ["Alice%20Smith", "pilot01", "kqzmvxwpt", "kqzmvxwptab", "k7q2m9x4pq"])   // P4-7: 10 lowercase letters only
    a.readLinkFlags(new URL(`https://x.test/?tester=${code}`), { state: null, replaceState: (s, _, url) => replaced.push(String(url)) });
  assert.equal(storage.getItem("rt2:tester"), null);
  assert.equal(a.queued().length, 0);
  assert.deepEqual(replaced, Array(5).fill("https://x.test/"));
});

test("Profile: a re-entered tester code is checked against the enrolled shape, stored, and recorded as tester_code_entered (via profile)", () => {
  const { a, storage } = setup();
  // P4-7: exactly the enrolled shape, 10 lowercase letters (decision 19); a near miss never replaces a stored code
  for (const bad of ["ab12", "not a code", "abcdefghijklm", "alice@example.com", "", "pilot01", "kqzmvxwpt", "kqzmvxwptab", "k7q2m9x4pq"]) assert.equal(a.enterTesterCode(bad), false, bad);
  assert.deepEqual([storage.getItem("rt2:tester"), a.queued().length], [null, 0]);
  assert.equal(a.enterTesterCode(" KQZMVXWPTA "), "kqzmvxwpta");   // what storage holds now, so "Saved" is true
  assert.equal(storage.getItem("rt2:tester"), "kqzmvxwpta");
  assert.deepEqual(a.queued().map(e => [e.name, e.props.via, e.tester]), [["tester_code_entered", "profile", "kqzmvxwpta"]]);
});

// ---- walk ids and props -----------------------------------------------------------------------------------------------------
test("analyticsWalkId: valid ids as they are, a friend's walk as share:<id>, a refused id as its prefix and a stop-list hash, the same on every device", async () => {
  const u = "5e550000-0000-4000-8000-123456789012", stops = [{ id: "google:ChIJa" }, { id: "google:ChIJb" }];
  for (const id of ["esplanade", `logged:${u}`, `custom:${u}`, `share:${u}`]) assert.equal(await analyticsWalkId({ id, stops }), id);
  assert.equal(await analyticsWalkId({ id: `saved:${u}`, stops }), `share:${u}`);
  const phone = await analyticsWalkId({ id: "custom:1766170927512", stops }), laptop = await analyticsWalkId({ id: "custom:1766170927512", stops: stops.map(s => ({ ...s })) });
  assert.match(phone, /^custom:[a-p]{16}$/);
  assert.equal(phone, laptop);
  assert.notEqual(await analyticsWalkId({ id: "custom:1766170927512", stops: [...stops].reverse() }), phone);
  const others = [await analyticsWalkId({ id: "draft:node/1|node/2", stops }), await analyticsWalkId({ id: `preview:${Date.now()}`, stops }),
    await analyticsWalkId({ id: "x".repeat(70), stops })];
  assert.deepEqual(others.map(id => id.split(":")[0]), ["draft", "preview", "walk"]);
  for (const id of [phone, ...others]) assert.ok(tokenOk(id), id);
});

test("P4-11: only listed shapes go as they are (a catalogue slug; logged, custom, share or lobby with a UUID); everything else is hashed", async () => {
  const u = "5e550000-0000-4000-8000-123456789012", stops = [{ id: "google:ChIJN1t_tDeuEmsRUsoyG83frY4" }];
  for (const id of ["esplanade", "freedom-trail-lite", "frog-pond-skate-and-cocoa", `lobby:${u}`]) assert.equal(await analyticsWalkId({ id, stops }), id);
  const hashed = {
    "draft:google:ChIJN1t_tDeuEmsRUsoyG83frY4": "draft",   // a single-place draft: the database would take it, but it names a place
    "google:ChIJN1t_tDeuEmsRUsoyG83frY4": "google",
    "custom:my-walk": "custom", [`walk:${u}`]: "walk", "Esplanade": "walk", "node/123": "walk", "osm_node_42": "walk",
  };
  for (const [id, prefix] of Object.entries(hashed)) {
    const sent = await analyticsWalkId({ id, stops });
    assert.match(sent, new RegExp(`^${prefix}:[a-p]{16}$`), id);
    assert.ok(!sent.includes("ChIJ"), id);
  }
});

test("W-7: a suggested walk's id (preview:) is keyed by this install's own secret: the stops alone or another install can't give it, this install keeps it, an erase replaces it, and it's never sent", async () => {
  const stops = [{ id: "google:ChIJwhereIam" }, { id: "google:ChIJb" }];   // Pick a place: the first stop is where the person is
  const phone = setup(), laptop = setup();
  const here = await analyticsWalkId({ id: "preview:6f1c", stops }, phone.a.walkSecret());
  assert.match(here, /^preview:[a-p]{16}$/);
  assert.equal(await analyticsWalkId({ id: "preview:90ab", stops: stops.map(s => ({ ...s })) }, phone.a.walkSecret()), here);   // the same walk here
  assert.equal(phone.a.walkSecret(), phone.a.walkSecret());
  assert.notEqual(await analyticsWalkId({ id: "preview:6f1c", stops }, laptop.a.walkSecret()), here);                          // another install
  // anyone with a list of places hashes the stops alone: that isn't this id
  const unkeyed = (await analyticsWalkId({ id: "custom:6f1c", stops }, phone.a.walkSecret())).replace(/^custom:/, "preview:");
  assert.notEqual(unkeyed, here);
  // a walk you made stays the same on every device (re-review F39)
  assert.equal(await analyticsWalkId({ id: "custom:6f1c", stops }, laptop.a.walkSecret()), await analyticsWalkId({ id: "custom:6f1c", stops }, phone.a.walkSecret()));
  const secret = phone.a.walkSecret();
  phone.a.track("walk_opened", { walk_id: here, source: "suggestion" });
  await phone.a.flush();
  assert.equal(phone.srv.calls.length, 1);
  assert.ok(!JSON.stringify(phone.srv.calls).includes(secret));
  (await phone.a.forgetQueued())();                                                                                          // usage data erased
  assert.notEqual(phone.a.walkSecret(), secret);
  assert.notEqual(await analyticsWalkId({ id: "preview:6f1c", stops }, phone.a.walkSecret()), here);
  // storage that refuses it: one secret for the page's life, so an open and its start still share an id
  const refusing = setup({ storage: { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem: () => {} } });
  assert.equal(refusing.a.walkSecret(), refusing.a.walkSecret());
});

test("V-3: the key to a suggested walk's id is stored only where the install id may be, and once the first-launch line was seen; until then the page keeps one, so an open and its start still share an id", () => {
  const SECRET = "rt2:analytics:secret";
  const refused = { "switched off": [s => s.setItem("rt2:analytics", "off")], "its last note still waiting": [s => s.setItem("rt2:analytics", "stopping")],
    "not allowed here (Europe, or a build without usage data)": [() => {}, { enabled: () => false }], "before the first-launch line": [s => s.removeItem("rt2:analytics:told")] };
  for (const [where, [set, options]] of Object.entries(refused)) {
    const storage = seen();
    set(storage);
    const keys = storage.size, { a } = setup({ storage, ...options }), secret = a.walkSecret();
    assert.ok(secret, where);
    assert.equal(a.walkSecret(), secret, where);
    assert.equal(storage.getItem(SECRET), null, where);
    assert.equal(storage.size, keys, where);
    assert.notEqual(setup({ storage, ...options }).a.walkSecret(), secret, where);   // the page's, not the browser's
  }
  const { a, storage } = setup({ storage: memory() }), before = a.walkSecret();
  a.markTold();
  assert.equal(a.walkSecret(), before);                                              // a walk opened under the line starts after it: one id
  assert.equal(storage.getItem(SECRET), before);
  storage.removeItem(SECRET);                                                        // another tab's delete took it
  assert.notEqual(a.walkSecret(), before);
});

test("a prop the database would refuse is dropped, not the event; a missing or refused required prop drops the event", () => {
  assert.deepEqual(checkProps("walk_opened", { walk_id: "esplanade", source: "catalogue", rank: 1001, colour: "red" }),
    { props: { walk_id: "esplanade", source: "catalogue" }, dropped: ["rank", "colour"] });
  assert.deepEqual(checkProps("walk_ended", { walk_session: "s1", status: "completed", minutes: 12.5, stops_total: -1, kept: true, where: undefined, reason: null }),
    { props: { walk_session: "s1", status: "completed", kept: true }, dropped: ["minutes", "stops_total"] });
  assert.equal(checkProps("walk_started", { walk_session: "s1", walk_id: "custom:1766170927512", origin: "catalogue" }), null);   // a clock in the id
  assert.equal(checkProps("walk_started", { walk_session: "s1", walk_id: "esplanade" }), null);                                // no origin
  assert.equal(checkProps("walk_started", { walk_session: "s1", walk_id: "esplanade", origin: "elsewhere" }), null);           // not a listed value
  assert.equal(checkProps("tester_code_entered", { via: "email" }), null);
  assert.equal(checkProps("page_viewed", {}), null);
});

test("no names, coordinates or time of day: free text, decimals and clock times are dropped even where the database allows a token", () => {
  const { dropped } = checkProps("error_shown", { area: "Beacon Hill", kind: "42.3601", where: "18:42" });
  assert.deepEqual(dropped, ["area", "kind", "where"]);
  assert.deepEqual(checkProps("walk_opened", { walk_id: "esplanade", source: "-71.0589", rank: 1 }).dropped, ["source"]);
  assert.deepEqual(checkProps("saved", { what: "walk", where: "2026-12-19T18:42:07Z" }).dropped, ["where"]);
});

// ---- the queue and the server's answers ------------------------------------------------------------------------------------
test("server outcomes: inserted and ignored leave the queue, invalid is dropped and logged once", async () => {
  const warnings = [];
  const { a, srv } = setup({ user: "A", warn: w => warnings.push(w) });
  a.track("feed_opened");
  srv.seen.add(a.queued()[0].event_id);   // already delivered by another tab: ignored
  srv.invalid.add("walk_created");
  a.track("walk_created", { stops: 3 }); a.track("walks_browsed", { surface: "list" });
  await a.flush();
  assert.equal(a.queued().length, 0);
  a.track("walk_created", { stops: 4 });
  await a.flush();
  assert.deepEqual([a.queued().length, warnings.length], [0, 1]);
});

test("capped: the batch's tail stays at the front and waits for the next Boston day", async () => {
  const { a, srv, clock } = setup({ user: "A" });
  srv.capLeft = 1;
  a.track("feed_opened"); a.track("walks_browsed", { surface: "list" }); a.track("walk_created", { stops: 2 });
  await a.flush();
  assert.deepEqual(a.queued().map(e => e.name), ["walks_browsed", "walk_created"]);
  await a.flush();
  assert.equal(srv.calls.length, 1);   // the same day: held, not resent
  srv.capLeft = Infinity; clock.day = "2026-12-20";
  await a.flush();
  assert.deepEqual([a.queued().length, srv.calls.at(-1).names], [0, ["walks_browsed", "walk_created"]]);
});

test("needs_session: the batch's walk and memory events stay until there is a session; the rest leave", async () => {
  const { a, srv } = setup({ user: "G" });
  srv.tokenless = true;   // the server saw no session after all
  a.track(...walkStart()); a.track("feed_opened"); a.track("memory_created", { kind: "photo", phase: "walking", walk_session: "s1" });
  await a.flush();
  assert.deepEqual(a.queued().map(e => e.name), ["walk_started", "memory_created"]);
  srv.tokenless = false;
  await a.flush();
  assert.equal(a.queued().length, 0);
});

test("the queue survives a reload, and an event keeps its event_id across failed attempts", async () => {
  const storage = seen(), srv = server();
  srv.offline = true;
  const before = setup({ storage, srv, user: "A" }).a;
  before.track("feed_opened");
  await before.flush();
  const id = before.queued()[0].event_id;
  const after = setup({ storage, srv, user: "A" }).a;   // a reload
  assert.equal(after.queued()[0].event_id, id);
  srv.offline = false;
  await after.flush();
  assert.deepEqual(srv.calls.map(c => c.ids), [[id], [id]]);
  assert.equal(after.queued().length, 0);
});

test("network errors back off at 1, 4 and 10 s, then every 30 s", async () => {
  const { a, srv, clock } = setup({ user: "A" });
  srv.offline = true;
  a.track("feed_opened");
  const tries = [];
  for (const wait of [0, 999, 1, 3999, 1, 9999, 1, 29999, 1, 29999, 1]) { clock.t += wait; await a.flush(); tries.push(srv.calls.length); }
  assert.deepEqual(tries, [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6]);
});

test("an event more than 7 Boston days old is dropped before sending (decision 18); one 7 days old still goes", async () => {
  const { a, srv, clock } = setup({ user: "A" });
  clock.day = "2026-12-11"; a.track("feed_opened");
  clock.day = "2026-12-12"; a.track("walks_browsed", { surface: "list" });
  clock.day = "2026-12-19";
  await a.flush();
  assert.deepEqual(srv.calls.map(c => c.names), [["walks_browsed"]]);
  assert.equal(a.queued().length, 0);
});

test("at most 100 events a call, all with one owner", async () => {
  const { a, srv } = setup({ user: "A" });
  for (let i = 0; i < 250; i++) a.track("feed_opened");
  await a.flush();
  assert.deepEqual(srv.calls.map(c => [c.names.length, c.token]), [[100, "token-A"], [100, "token-A"], [50, "token-A"]]);
});

// ---- owners: sign-in, sign-out, offline ------------------------------------------------------------------------------------
test("each event goes under the session it was recorded in: a visitor's without a token, a guest's leftovers dropped after signing in to an account (F34)", async t => {
  const links = [];
  const { a, srv, auth, win, storage } = started({ link: async install => links.push(install) });
  const stop = await a.start();                            // no session yet: a visitor
  t.after(stop);
  a.track("app_opened", { entry: "direct" });
  auth.user = "G"; a.signedIn("G");                        // the walk made the guest
  a.track(...walkStart()); a.track("feed_opened");
  srv.offline = true;
  await a.beforeAuthChange();                              // flushed first, under the guest; offline, so nothing went
  auth.user = "A"; a.signedIn("A", { permanent: true });
  a.track("walks_browsed", { surface: "list" });
  srv.offline = false; win.dispatchEvent(new Event("online"));
  await a.flush();
  assert.deepEqual(srv.calls.slice(-2).map(c => [c.token, c.names]), [[null, ["app_opened"]], ["token-A", ["walks_browsed"]]]);
  assert.equal(srv.calls.some(c => c.names.includes("walk_started") || c.names.includes("feed_opened")), false);   // the guest's, never under A
  assert.deepEqual([a.queued().length, links], [0, [storage.getItem("rt2:install")]]);   // the account links this browser
});

test("sign-out (D5): the queue goes first under the session that is still valid; what couldn't be sent is dropped and the tester code cleared", async () => {
  const { a, srv, auth, storage } = setup({ user: "A" });
  a.signedIn("A", { permanent: true });
  storage.setItem("rt2:tester", "kqzmvxwpta");
  a.track("app_opened", { entry: "direct" });
  auth.user = null; a.signedOut(); auth.user = "A"; a.signedIn("A", { permanent: true });   // signed out and back in: the tester code went
  assert.equal(storage.getItem("rt2:tester"), null);
  storage.setItem("rt2:tester", "kqzmvxwpta");
  a.track("walk_ended", { walk_session: "s1", status: "completed" });
  await a.beforeAuthChange();
  assert.deepEqual([srv.calls.at(-1).token, srv.calls.at(-1).names, a.queued().length], ["token-A", ["walk_ended"], 0]);
  let release; srv.hang = new Promise(r => { release = r; });   // a request that doesn't come back in time
  a.track("feed_opened");
  const t0 = Date.now();
  await a.beforeAuthChange();
  assert.ok(Date.now() - t0 < 1000, "the 5 s cap (50 ms here) returns without the answer");
  auth.user = null; a.signedOut();
  assert.deepEqual([a.queued().length, storage.getItem("rt2:tester")], [0, null]);
  release();
});

test("offline walk (F27): walk events wait for a session; the guest sign-in is retried on the next trigger and when back online", async t => {
  let online = false, tries = 0;
  const env = started({ ensureSession: async () => { tries++; if (!online) throw new TypeError("offline"); env.auth.user = "G"; } });
  const { a, srv, win, clock } = env;
  const stop = await a.start();
  t.after(stop);
  a.track("app_opened", { entry: "direct" }); a.track(...walkStart());
  srv.offline = true;
  await a.flush();
  assert.equal(tries, 1);
  clock.t += 500; await a.flush();
  assert.equal(tries, 1);                                    // backing off
  online = true; srv.offline = false;
  win.dispatchEvent(new Event("online"));
  await a.flush();
  assert.equal(tries, 2);
  assert.equal(srv.calls.some(c => c.token === null && c.names.includes("walk_started")), false);   // never without a session
  assert.deepEqual(srv.calls.slice(-2).map(c => [c.token, c.names]), [[null, ["app_opened"]], ["token-G", ["walk_started"]]]);
  assert.equal(a.queued().length, 0);
});

test("M3: a walk recorded before any session (offline, before the guest sign-in) becomes the guest's that the walk start creates, and only theirs", async t => {
  const { a, srv, auth } = started();
  t.after(await a.start());
  srv.offline = true;
  a.track(...walkStart("s9"));                              // no session: a first walk, offline, before its guest sign-in
  await a.flush();                                           // waits
  auth.user = "G"; a.signedIn("G", { permanent: false });    // the walk start's guest sign-in succeeded
  srv.offline = false; await a.flush();
  assert.deepEqual([srv.calls.at(-1).token, srv.calls.at(-1).names, a.queued().length], ["token-G", ["walk_started"], 0]);
  auth.user = null; a.signedOut();
  a.track(...walkStart("s10"));                             // ownerless again; its guest sign-in succeeds...
  auth.user = "G2"; a.signedIn("G2", { permanent: false });
  auth.user = "A"; await a.flush();                          // ...but the next flush finds an account: it never takes G2's walk
  assert.equal(srv.calls.some(c => c.token === "token-A"), false);
  assert.equal(a.queued().length, 0);
});

test("M3: an ownerless walk is never given to an account: an account signing in first drops it, and a flush under an account never sends it", async t => {
  const { a, srv, auth, win } = started();
  t.after(await a.start());
  a.track(...walkStart("s1"));
  auth.user = "G"; a.signedIn("G", { permanent: false });    // the guest it belongs to
  srv.offline = true;
  await a.beforeAuthChange();                                // offline: nothing went
  auth.user = "A"; a.signedIn("A", { permanent: true });     // an account on the same browser
  a.track(...walkStart("s2"));                               // the account's own walk
  auth.user = null; a.signedOut();
  a.track("memory_created", { kind: "photo", phase: "walking", walk_session: "s3" });   // ownerless again
  auth.user = "A";                                           // and an account session found at the next flush (no signedIn)
  srv.offline = false; win.dispatchEvent(new Event("online"));
  await a.flush();
  assert.equal(srv.calls.some(c => c.token === "token-A" && c.events.some(e => ["s1", "s3"].includes(e.props.walk_session))), false);
  assert.equal(a.queued().length, 0);
});

test("P4-6: the flush before a sign-in, sign-up, claim or sign-out never creates a guest, nor does one while the sign-in runs; the walk waits", async () => {
  let tries = 0;
  const env = setup({ ensureSession: async () => { tries++; env.auth.user = "G"; } });
  const { a, srv, clock } = env;
  a.track("app_opened", { entry: "direct" }); a.track(...walkStart("s1"));   // no session yet: the walk is ownerless
  await a.beforeAuthChange();
  assert.equal(tries, 0);
  assert.deepEqual(srv.calls.map(c => [c.token, c.names]), [[null, ["app_opened"]]]);
  assert.deepEqual(a.queued().map(e => e.name), ["walk_started"]);
  clock.t += 30_000; await a.flush();                        // the 30 s flush while the sign-in request runs
  assert.equal(tries, 0);
  a.signedOut();                                              // the sign-in failed and the app says so (or 60 s pass)
  a.track(...walkStart("s2"));
  await a.flush();                                            // an ordinary flush may make the walks' guest again (F27)
  assert.deepEqual([tries, srv.calls.at(-1).token, srv.calls.at(-1).events.map(e => e.props.walk_session)], [1, "token-G", ["s1", "s2"]]);
});

test("P4-6: the app's instance gets the walk start's guest sign-in (excursionSession) when none is passed", async t => {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) return t.skip("Supabase is configured here: this would sign in for real");
  const warnings = [];
  const a = createAnalytics({ storage: seen(), send: server().send, session: async () => null, enabled: () => true, warn: w => warnings.push(w) });
  a.track(...walkStart("s1"));
  await a.flush();
  assert.deepEqual(warnings.filter(w => /guest sign-in/.test(w)).length, 1, "excursionSession ran (and, unconfigured here, refused)");
  assert.match(warnings.find(w => /guest sign-in/.test(w)), /can’t be saved here yet/);
});

test("L6: installId() is what reset_walk_history and forget_my_analytics get as p_install: read only, null until an event was recorded", () => {
  const { a, storage } = setup({ user: "A", storage: memory() });
  assert.equal(a.installId(), null);                         // never sent anything: nothing of this browser's to keep
  assert.equal(storage.size, 0);
  a.track("feed_opened");
  assert.equal(a.installId(), storage.getItem("rt2:install"));
  assert.equal(a.installId(), a.queued()[0].install_id);
});

test("M4: a hash walk id is never refused: 200,000 stop lists give letters only, where the spec's hex form refused about 3%", async () => {
  let refusedHex = 0;
  for (let i = 0; i < 200_000; i++) {
    const stops = [{ id: `google:${i}` }, { id: `osm:${i * 7}` }];
    const id = await analyticsWalkId({ id: `custom:${1766170927512 + i}`, stops });
    assert.ok(tokenOk(id) && /^custom:[a-p]{16}$/.test(id), id);
    const hex = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(stops.map(s => s.id)))))].slice(0, 8)
      .map(b => b.toString(16).padStart(2, "0")).join("");
    if (!tokenOk(`custom:${hex}`)) refusedHex++;
  }
  assert.ok(refusedHex / 200_000 > 0.02 && refusedHex / 200_000 < 0.04, `hex refused ${refusedHex}`);
});

test("L4: the browser is linked on any session whose JWT is permanent, once per user: an upgrade in place found at a flush, retried if refused", async () => {
  const links = [];
  let refuse = 1;
  const { a, auth, storage } = setup({ user: "G", link: async install => { if (refuse-- > 0) throw new Error("not yet permanent"); links.push(install); } });
  a.track("feed_opened"); await a.flush();
  assert.equal(links.length, 0);                             // a guest can't link
  auth.upgraded = true;                                      // the same id, now permanent
  a.track("feed_opened"); await a.flush();                   // refused (the token from before the refresh)
  a.track("feed_opened"); await a.flush();
  a.track("feed_opened"); await a.flush();
  a.signedIn("G", { permanent: true });
  assert.deepEqual(links, [storage.getItem("rt2:install")]);
});

test("P4-5: the real link (supabase-js) answers a refusal with { error } and doesn't throw; it counts as failed and is retried at the next flush", async () => {
  const answers = [403, 201], requests = [];
  const fetch = async (url, init) => {
    requests.push([new URL(url).pathname, init.method]);
    const status = answers.shift() ?? 201;
    return status === 403
      ? new Response(JSON.stringify({ code: "42501", message: "new row violates row-level security policy" }), { status, headers: { "content-type": "application/json" } })
      : new Response(null, { status });
  };
  const client = createClient("https://stub.invalid", "publishable-key", { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch } });
  const { a } = setup({ user: "A", link: install => linkInstall(install, client) });
  const settled = async () => { for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve)); };
  a.track("feed_opened"); await a.flush(); await settled();
  assert.deepEqual(requests, [["/rest/v1/analytics_installs", "POST"]]);   // refused with 403
  a.track("feed_opened"); await a.flush(); await settled();
  assert.equal(requests.length, 2, "retried at the next flush, not recorded as linked");
  a.track("feed_opened"); await a.flush(); await settled();
  assert.equal(requests.length, 2, "linked once it landed");
});

// ---- the first-launch line (screens spec §3.5, item 1) -----------------------------------------------------------------------
test("told: before the first-launch line was seen, no event goes and no account is linked, not even before a sign-in; then what waited goes", async t => {
  const links = [];
  const { a, srv, storage, win } = started({ storage: memory(), user: "A", link: async install => links.push(install) });
  a.track("app_opened", { entry: "direct" });
  t.after(await a.start());
  a.signedIn("A", { permanent: true });                      // linkOnce's own path, with no flush
  win.dispatchEvent(new Event("online")); await a.flush();
  await a.beforeAuthChange();
  await settle();
  assert.deepEqual([srv.calls.length, links.length, a.queued().length], [0, 0, 1]);
  a.markTold();
  await a.flush(); await settle();
  assert.deepEqual([srv.calls.flatMap(c => c.names), links], [["app_opened"], [storage.getItem("rt2:install")]]);
  const reloaded = setup({ storage, srv, user: "A" }).a;     // remembered: the next page sends at once
  reloaded.track("feed_opened"); await reloaded.flush();
  assert.deepEqual(srv.calls.at(-1).names, ["feed_opened"]);
});

test("told: tapping On or Off in Profile counts as told, so the last note isn't stuck behind a line nobody will see", async () => {
  const off = setup({ storage: memory(), user: "A" });
  off.a.track("feed_opened");
  await off.a.switchOff();
  assert.deepEqual([off.srv.calls.flatMap(c => c.names), off.storage.getItem("rt2:analytics")], [["analytics_off"], "off"]);
  const on = setup({ storage: memory(), user: "A" });
  on.a.track("feed_opened"); on.a.switchOn(); await on.a.flush();
  assert.deepEqual(on.srv.calls.flatMap(c => c.names), ["feed_opened"]);
});

// ---- what the screens read (screens spec §3.5, items 2 to 5) ----------------------------------------------------------------
const shown = a => JSON.parse(a.snapshot());
/** Storage that reads but refuses every write, as a full or blocked one does. */
const refusing = (from = memory()) => ({ getItem: from.getItem, removeItem: from.removeItem, setItem: () => { throw new DOMException("full", "QuotaExceededError"); } });

test("item 5: a tester code the browser didn't keep is never given back as saved, and no event claims it was entered", () => {
  const held = memory(); held.setItem("rt2:tester", "abcdefghij");
  for (const storage of [refusing(), refusing(held)]) {
    const { a } = setup({ storage });
    assert.equal(a.enterTesterCode("kqzmvxwpta"), null);
    assert.equal(a.queued().length, 0);
  }
  assert.equal(shown(setup({ storage: refusing(held) }).a).code, "abcdefghij");   // the row still shows what's held
});

test("item 2: 'stopping' with no analytics_off left to send is off: the note passed 7 days, went with the history, or went at sign-out", async () => {
  const ways = {
    "older than 7 days": async ({ a, clock }) => { clock.day = "2026-12-27"; clock.t += 60_000; await a.flush(); },
    "deleted with the history": async ({ a }) => { (await a.forgetQueued())(); },
    "signed out": async ({ a, auth }) => { auth.user = null; a.signedOut(); },
  };
  for (const [why, lose] of Object.entries(ways)) {
    const env = setup({ user: "A" });
    env.srv.offline = true;
    await env.a.flush(); env.a.signedIn("A", { permanent: true });
    await env.a.switchOff();
    assert.equal(shown(env.a).state, "stopping", why);
    await lose(env);
    assert.equal(shown(env.a).state, "off", why);
    assert.equal(shown(setup({ storage: env.storage }).a).state, "off", `${why}, after a reload`);
    assert.equal(env.a.track("feed_opened"), false, why);
    env.srv.offline = false; env.clock.t += 60_000; const before = env.srv.calls.length;
    await env.a.flush();
    assert.equal(env.srv.calls.length, before, why);
    env.a.switchOn();
    assert.equal(shown(env.a).state, "on", why);
  }
});

test("item 3: the screen learns whether this browser sends at all, and whether a European time zone is the only reason it doesn't", () => {
  const at = (options = {}) => { const { state, told, code, ...rest } = shown(setup(options).a); return rest; };
  const place = allowed => ({ zone = "Europe/Paris" } = {}) => allowed && !zone?.startsWith("Europe/");
  assert.deepEqual(at(), { sends: true, europe: false });
  assert.deepEqual(at({ enabled: place(true) }), { sends: false, europe: true });
  assert.deepEqual(at({ enabled: place(false) }), { sends: false, europe: false });   // another host, in Europe: a new time zone changes nothing
  assert.deepEqual(at({ storage: refusing() }), { sends: false, europe: false });
  assert.deepEqual(at({ storage: refusing(), enabled: place(true) }), { sends: false, europe: false });
  const real = { nav: { userAgent: "Mozilla/5.0 (iPhone)" }, env: "on", loc: { hostname: "ontheway.one" } };
  assert.deepEqual([analyticsAllowed({ ...real, zone: "Europe/Paris" }), analyticsAllowed({ ...real, zone: null })], [false, true]);
  const { a, storage } = setup({ storage: memory() });
  a.snapshot();
  assert.equal(storage.size, 0);                             // the test write leaves nothing behind
});

test("item 4: the screen hears the switch, the code and 'seen' change in this tab, and the last note landing", async () => {
  const { a, srv } = setup({ storage: memory(), user: "A" });
  const heard = [];
  const stop = a.subscribe(() => { const now = a.snapshot(); if (heard.at(-1) !== now) heard.push(now); });
  a.enterTesterCode("kqzmvxwpta"); a.markTold();
  srv.offline = true; await a.switchOff();
  srv.offline = false; await a.beforeAuthChange();           // the note lands
  a.switchOn(); a.signedOut();
  const seen = heard.map(s => JSON.parse(s)).map(({ state, told, code }) => [state, told, code]);
  assert.deepEqual(seen, [["on", false, "kqzmvxwpta"], ["on", true, "kqzmvxwpta"], ["stopping", true, "kqzmvxwpta"], ["off", true, "kqzmvxwpta"],
    ["on", true, "kqzmvxwpta"], ["on", true, null]]);
  stop(); a.markTold(); a.switchOff();
  assert.equal(heard.length, 6);
});

test("item 4: another tab's change is heard too, through the browser's storage event, without start()", () => {
  const storage = memory(), win = new EventTarget();
  const here = setup({ storage, win }).a, there = setup({ storage }).a;
  let heard = 0;
  const stop = here.subscribe(() => heard++);
  here.snapshot();
  there.switchOn(); there.enterTesterCode("kqzmvxwpta"); win.dispatchEvent(new Event("storage"));
  assert.deepEqual([heard > 0, shown(here).told, shown(here).code], [true, true, "kqzmvxwpta"]);
  const before = heard;
  here.snapshot(); here.snapshot();
  assert.equal(heard, before, "reading never writes again, or two tabs would wake each other forever");
  stop(); win.dispatchEvent(new Event("storage"));
  assert.equal(heard, before);
});

// ---- switching off (D4) ----------------------------------------------------------------------------------------------------
test("switching off: analytics_off is recorded last and kept until delivered, across a reload; nothing is recorded after the switch, nothing sent after it lands", async () => {
  const storage = seen(), srv = server();
  srv.offline = true;
  const { a } = setup({ storage, srv, user: "A" });
  a.track("feed_opened");
  await a.switchOff();
  assert.equal(a.track("walks_browsed", { surface: "list" }), false);
  assert.deepEqual(a.queued().map(e => e.name), ["analytics_off"]);
  assert.notEqual(storage.getItem("rt2:analytics"), "off");
  const reloaded = setup({ storage, srv, user: "A" }).a;
  assert.equal(reloaded.track("feed_opened"), false);
  srv.offline = false;
  await reloaded.flush();
  assert.deepEqual(srv.calls.at(-1).names, ["analytics_off"]);   // P4-1: what was queued before the switch is dropped
  assert.deepEqual([storage.getItem("rt2:analytics"), reloaded.queued().length], ["off", 0]);
  const calls = srv.calls.length;
  assert.equal(reloaded.track("feed_opened"), false);
  await reloaded.flush();
  assert.equal(srv.calls.length, calls);
  reloaded.switchOn();
  assert.equal(reloaded.track("feed_opened"), true);
});

test("P4-1: a walk recorded offline, then switching off once back online, sends analytics_off and nothing else", async () => {
  const { a, srv } = setup({ user: "G" });
  srv.offline = true;
  a.track("app_opened", { entry: "direct" }); a.track(...walkStart("s1")); a.track("walks_browsed", { surface: "list" });
  a.track("walk_ended", { walk_session: "s1", status: "completed", stops_reached: 3, stops_total: 3 });
  await a.flush();                                           // offline: all four wait
  srv.offline = false;                                       // back online, before the next trigger
  const before = srv.calls.length;
  await a.switchOff();
  assert.deepEqual(srv.calls.slice(before).flatMap(c => c.names), ["analytics_off"]);
  assert.deepEqual(a.queued(), []);
});

test("P4-1: switching off while a batch is in flight: that batch lands, the rest of the queue never goes", async () => {
  const { a, srv } = setup({ user: "A" });
  for (let i = 0; i < 150; i++) a.track("walks_browsed", { surface: "list" });
  let release;
  srv.hang = new Promise(resolve => { release = resolve; });
  const flushing = a.flush();                                // the first 100 are in flight
  await new Promise(resolve => setImmediate(resolve));
  const off = a.switchOff();
  srv.hang = null; release();
  await Promise.all([flushing, off]);
  assert.deepEqual(srv.calls.map(c => c.names.length), [100, 1]);
  assert.deepEqual(srv.calls.at(-1).names, ["analytics_off"]);
});

// ---- erasure on the device (P4-2) -------------------------------------------------------------------------------------------
test("P4-2 visitor: forgetQueued drops yesterday's and today's queue; nothing is sent while paused, and nothing comes back after", async () => {
  const { a, srv, clock } = setup();
  clock.day = "2026-12-18"; a.track("feed_opened");
  clock.day = "2026-12-19"; a.track("walks_browsed", { surface: "list" });
  const resume = await a.forgetQueued();
  assert.deepEqual(a.queued(), []);
  a.track("feed_opened");                                    // recorded while the server erases: kept, not sent yet
  await a.flush();
  assert.equal(srv.calls.length, 0, "paused until resume()");
  resume();
  await a.flush();
  assert.deepEqual(srv.calls.flatMap(c => c.names), ["feed_opened"]);
  assert.equal(srv.calls[0].events[0].occurred_on, "2026-12-19");
});

test("P4-2 session: the queue goes except the kept walk's events, which wait for resume() and then go", async () => {
  const { a, srv } = setup({ user: "A" });
  a.track(...walkStart("s0")); a.track("walk_ended", { walk_session: "s0", status: "completed" }); a.track("feed_opened");
  a.track(...walkStart("s1")); a.track("memory_created", { kind: "photo", phase: "walking", walk_session: "s1" });
  const resume = await a.forgetQueued({ keepWalkSession: "s1" });
  assert.deepEqual(a.queued().map(e => [e.name, e.props.walk_session]), [["walk_started", "s1"], ["memory_created", "s1"]]);
  await a.flush();
  assert.equal(srv.calls.length, 0);
  resume(); resume();                                        // once is enough; twice is harmless
  await a.flush();
  assert.deepEqual(srv.calls.flatMap(c => c.names), ["walk_started", "memory_created"]);
});

test("P4-2 a batch in flight: forgetQueued waits for it to land, and the rest of the queue never goes", async () => {
  const { a, srv } = setup({ user: "A" });
  for (let i = 0; i < 150; i++) a.track("walks_browsed", { surface: "list" });
  let release, done = false;
  srv.hang = new Promise(resolve => { release = resolve; });
  const flushing = a.flush();
  await settle();
  const forgetting = a.forgetQueued().then(resume => { done = true; return resume; });
  await settle();
  assert.equal(done, false, "still waiting for the batch in flight");
  srv.hang = null; release();
  const resume = await forgetting;
  await flushing;
  assert.deepEqual(srv.calls.map(c => c.names.length), [100]);
  resume(); await a.flush();
  assert.deepEqual([srv.calls.length, a.queued().length], [1, 0]);
});

test("P5-6 a batch in flight while the walk is kept: the run sends nothing more during the pause; the kept walk goes after resume", async () => {
  const { a, srv } = setup({ user: "A" });
  for (let i = 0; i < 120; i++) a.track("walks_browsed", { surface: "list" });
  a.track("walk_started", { walk_session: "kept", walk_id: "esplanade", origin: "catalogue" });
  a.track("memory_created", { kind: "photo", phase: "walk", walk_session: "kept" });
  let release;
  srv.hang = new Promise(resolve => { release = resolve; });
  const flushing = a.flush();                                // the first 100 are in flight
  await settle();
  const forgetting = a.forgetQueued({ keepWalkSession: "kept" });
  await settle();
  srv.hang = null; release();
  const resume = await forgetting;
  await flushing;
  assert.deepEqual(srv.calls.map(c => c.names.length), [100], "nothing more went while paused, so the erasure can't take the kept walk's events");
  assert.deepEqual(a.queued().map(e => e.name), ["walk_started", "memory_created"]);
  resume(); await a.flush();
  assert.deepEqual([srv.calls.at(-1).names, a.queued().length], [["walk_started", "memory_created"], 0]);
});

test("P4-2 a reset heard later (resetAt): events dated on or before its Boston day go; later ones and the kept walk stay", async () => {
  const { a, clock } = setup({ user: "A" });
  for (const day of ["2026-12-17", "2026-12-18", "2026-12-19"]) { clock.day = day; a.track("feed_opened"); }
  clock.day = "2026-12-18"; a.track(...walkStart("s1"));
  const resume = await a.forgetQueued({ keepWalkSession: "s1", resetAt: Date.parse("2026-12-19T03:00:00Z") });   // 22:00 on the 18th in Boston
  assert.deepEqual(a.queued().map(e => [e.name, e.occurred_on]), [["feed_opened", "2026-12-19"], ["walk_started", "2026-12-18"]]);
  resume();
});

// ---- an erase the server didn't confirm (screens spec §3.5, item 6) ---------------------------------------------------------
const OWED = "rt2:analytics:forget";
const left = srv => srv.rows.map(row => `${row.user ?? "visitor"} ${row.name}`);
/** "Delete my walk history" as the app runs it: the queue held, the walks deleted here, the erase, then the queue again. */
async function deletes(a) {
  const resume = await a.forgetQueued();
  const erased = await a.forget();
  resume(); await a.flush();
  return erased;
}
/** Events on the server from this browser: one with no session, then one as user. */
async function browsed(env, user) {
  env.a.track("app_opened", { entry: "direct" }); await env.a.flush();
  if (!user) return;
  env.auth.user = user; env.a.signedIn(user, { permanent: user.startsWith("A") || user.startsWith("B") });
  env.a.track(...walkStart()); await env.a.flush();
}

test("item 6: a visitor deletes offline: it's asked again at the next start, before anything else goes, and only once", async t => {
  const env = setup();
  await browsed(env);
  env.srv.offline = true;
  env.a.track("feed_opened");                                // before the delete: never sent
  assert.equal(await deletes(env.a), false);
  env.a.track("walks_browsed", { surface: "list" });         // after it
  assert.deepEqual(left(env.srv), ["visitor app_opened"]);
  env.srv.offline = false; env.srv.log.length = 0;
  const next = started({ storage: env.storage, srv: env.srv });   // the app is opened again
  t.after(await next.a.start());
  assert.deepEqual(env.srv.log, ["forget visitor", "events visitor"]);
  assert.deepEqual([left(env.srv), env.storage.getItem(OWED)], [["visitor walks_browsed"], null]);
  next.a.track("feed_opened"); await next.a.flush();
  assert.deepEqual(env.srv.log.slice(2), ["events visitor"]);
});

test("item 6: asked again when back online; until the server answers, no event and no account link goes", async t => {
  const links = [], env = started({ user: "A", link: async () => links.push("link") });
  t.after(await env.a.start());
  env.srv.forgetFails = 503;
  assert.equal(await deletes(env.a), false);
  env.a.track("feed_opened"); env.srv.log.length = 0;
  for (let i = 0; i < 3; i++) { env.win.dispatchEvent(new Event("online")); await env.a.flush(); }
  env.a.signedIn("A", { permanent: true }); await settle();
  assert.deepEqual([env.srv.log, links], [["forget A", "forget A", "forget A"], []]);
  env.srv.forgetFails = null;
  env.win.dispatchEvent(new Event("online")); await env.a.flush(); await settle();
  assert.deepEqual([env.srv.log.slice(3), links], [["forget A", "events A"], ["link"]]);
});

test("item 6: written down before it is asked, so a tab closed while the request hangs doesn't lose it", async () => {
  const env = setup();
  await browsed(env);
  env.srv.hang = new Promise(() => {});                       // no answer, ever
  const resume = await env.a.forgetQueued();
  env.a.forget();
  assert.equal(JSON.parse(env.storage.getItem(OWED)).length, 1);
  assert.equal(typeof resume, "function");
  env.srv.hang = null;
  await setup({ storage: env.storage, srv: env.srv }).a.flush();   // the next page
  assert.deepEqual([left(env.srv), env.storage.getItem(OWED)], [[], null]);
});

test("item 6: it is the person's request, not usage data: asked with the switch off, before the line was seen, and from Europe", async () => {
  const cases = { off: s => s.setItem("rt2:analytics", "off"), "not told": s => s.removeItem("rt2:analytics:told"), Europe: () => {} };
  for (const [why, change] of Object.entries(cases)) {
    const env = setup();
    await browsed(env);
    env.srv.offline = true; await deletes(env.a); env.srv.offline = false;
    change(env.storage);
    await setup({ storage: env.storage, srv: env.srv, ...(why === "Europe" && { enabled: () => false }) }).a.flush();
    assert.deepEqual([left(env.srv), env.storage.getItem(OWED)], [[], null], why);
  }
});

test("item 6: signed out before the retry: nobody else's session asks for the account's; signed-out usage waits; the account's own return finishes it", async () => {
  const env = setup();
  await browsed(env, "A1");
  env.srv.forgetFails = 503; await deletes(env.a); await env.a.beforeAuthChange();
  env.auth.user = null; env.a.signedOut(); env.srv.forgetFails = null; env.srv.log.length = 0;
  env.a.track("feed_opened");                                // someone, signed out: A1's erase would take it, so it waits
  env.clock.t += 60_000; await env.a.flush(); await env.a.flush();
  assert.deepEqual(env.srv.log, ["forget visitor"]);         // this browser's signed-out part, asked once, without A1
  assert.deepEqual(left(env.srv), ["A1 walk_started"]);
  assert.equal(JSON.parse(env.storage.getItem(OWED))[0].who, "A1", "still owed, not forgotten");
  env.auth.user = "A1"; env.a.signedIn("A1", { permanent: true }); env.a.track("walks_browsed", { surface: "list" });
  await env.a.flush();
  assert.deepEqual(env.srv.log.slice(1), ["forget A1", "events visitor", "events A1"]);
  assert.deepEqual([left(env.srv), env.storage.getItem(OWED)], [["visitor feed_opened", "A1 walks_browsed"], null]);
});

test("item 6: another account signs in before the retry: its events go and stay, the first account's erase waits for the first account", async () => {
  const env = setup();
  await browsed(env, "A1");
  env.srv.forgetFails = 503; await deletes(env.a);
  env.auth.user = null; env.a.signedOut(); env.auth.user = "B1"; env.a.signedIn("B1", { permanent: true });
  env.srv.forgetFails = null; env.clock.t += 60_000; env.srv.log.length = 0;
  env.a.track(...walkStart("b")); await env.a.flush();
  assert.equal(env.srv.log.includes("forget B1"), false);
  assert.deepEqual(left(env.srv), ["A1 walk_started", "B1 walk_started"]);
  env.auth.user = null; env.a.signedOut(); env.auth.user = "A1"; env.a.signedIn("A1", { permanent: true });
  await env.a.flush();
  assert.deepEqual([left(env.srv), env.storage.getItem(OWED)], [["B1 walk_started"], null]);
});

test("item 6: a guest signs in to an account before the retry: the guest's last token still asks for the guest's own; the account's stay", async () => {
  const env = setup();
  await browsed(env, "G");
  env.srv.forgetFails = 503; await deletes(env.a); await env.a.beforeAuthChange();
  env.auth.user = "A1"; env.a.signedIn("A1", { permanent: true }); env.a.track("feed_opened");
  env.srv.forgetFails = null; env.srv.log.length = 0;
  env.clock.t += 60_000; await env.a.flush();
  assert.deepEqual(env.srv.log, ["forget G", "events A1"]);
  assert.deepEqual([left(env.srv), env.storage.getItem(OWED)], [["A1 feed_opened"], null]);
});

test("item 6, the limit: once that guest's token has expired nobody can ask for it; it stays owed, and nothing of anyone else's is touched", async () => {
  const env = setup();
  await browsed(env, "G");
  env.srv.forgetFails = 503; await deletes(env.a);
  env.auth.user = "A1"; env.a.signedIn("A1", { permanent: true }); env.a.track("feed_opened");
  env.srv.forgetFails = null; env.srv.expired.add("token-G"); env.srv.log.length = 0;
  for (let i = 0; i < 4; i++) { env.clock.t += 60_000; await env.a.flush(); }
  assert.deepEqual(env.srv.log, ["forget G", "events A1", "forget visitor"]);   // one refusal, the signed-out part once, no more
  assert.deepEqual([left(env.srv), JSON.parse(env.storage.getItem(OWED))[0].who], [["G walk_started", "A1 feed_opened"], "G"]);
  assert.equal(env.storage.getItem(OWED).includes("token"), false, "no token is ever stored");
});

test("item 6: a guest signs in (or a walk makes one) after a visitor's delete: only this browser's signed-out events go, the guest's stay", async () => {
  const env = setup();
  await browsed(env);
  env.srv.offline = true; await deletes(env.a); env.srv.offline = false;
  env.auth.user = "G"; env.a.signedIn("G", { permanent: false }); env.a.track(...walkStart());
  env.srv.log.length = 0; env.clock.t += 60_000; await env.a.flush();
  assert.deepEqual([env.srv.log, left(env.srv)], [["forget visitor", "events G"], ["G walk_started"]]);
});

test("item 6: the session couldn't be read at the delete (a guest's expired token, offline): the guest who comes back is who asked; an account never is", async () => {
  for (const [back, remains] of [["G", []], ["A1", ["G walk_started", "A1 walk_started"]], [null, ["G walk_started", "A1 walk_started"]]]) {
    const env = setup();
    await browsed(env, "G");
    env.srv.rows.push({ user: "A1", install: env.storage.getItem("rt2:install"), name: "walk_started" });
    if (back === "G") env.srv.rows.pop();
    let readable = false;
    const next = setup({ storage: env.storage, srv: env.srv, session: async () => {
      if (!readable) throw new Error("Failed to refresh");
      return back ? { userId: back, token: `token-${back}`, anonymous: back === "G" } : null;
    } });
    env.srv.offline = true;
    assert.equal(await deletes(next.a), false, String(back));
    readable = true; env.srv.offline = false; next.clock.t += 60_000;
    await next.a.flush();
    assert.deepEqual([left(env.srv), env.storage.getItem(OWED)], [remains, null], String(back));
  }
});

test("item 6: the session couldn't be read at the delete, then it ended: a new guest on this browser isn't who asked", async () => {
  const env = setup();
  await browsed(env, "G");
  let readable = false;
  const next = setup({ storage: env.storage, srv: env.srv, session: async () => {
    if (!readable) throw new Error("Failed to refresh");
    return { userId: "G2", token: "token-G2", anonymous: true };
  } });
  env.srv.offline = true; await deletes(next.a); env.srv.offline = false;
  env.srv.rows.push({ user: "G2", install: env.storage.getItem("rt2:install"), name: "walk_started" });
  next.a.signedOut();                                         // G's session is refused for good
  readable = true; next.a.signedIn("G2", { permanent: false }); next.clock.t += 60_000;   // a new walk makes G2
  await next.a.flush();
  assert.deepEqual(left(env.srv), ["G walk_started", "G2 walk_started"]);
});

test("item 6: the guest became an account in place (same id): the erase is still theirs", async () => {
  const env = setup();
  await browsed(env, "G");
  env.srv.offline = true; await deletes(env.a); env.srv.offline = false;
  env.auth.upgraded = true; env.a.signedIn("G", { permanent: true }); env.clock.t += 60_000;
  await env.a.flush();
  assert.deepEqual([left(env.srv), env.storage.getItem(OWED)], [[], null]);
});

test("item 6: nothing was ever recorded here: nothing is asked or owed. A storage that refuses keeps it for this page only", async () => {
  const quiet = setup({ storage: memory() });
  quiet.srv.offline = true;
  assert.deepEqual([await deletes(quiet.a), quiet.srv.log, quiet.storage.size], [true, [], 0]);
  const env = setup();
  await browsed(env);
  const full = setup({ storage: refusing(env.storage), srv: env.srv });
  env.srv.offline = true;
  assert.equal(await deletes(full.a), false);
  env.srv.offline = false; full.clock.t += 60_000; await full.a.flush();
  assert.deepEqual(left(env.srv), []);
});

test("item 6: the real request names its caller by the token it was given, and an answer that isn't the function's is no answer", async t => {
  const before = globalThis.fetch, env = { ...process.env }, asked = [];
  t.after(() => { globalThis.fetch = before; for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]) if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; });
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://stub.invalid"; process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-key";
  let answer;
  globalThis.fetch = async (url, init) => { asked.push([url, init.headers.Authorization, JSON.parse(init.body)]); return new Response(answer, { status: 200 }); };
  const install = "6f0c4a3e-5b1d-4c2e-9a7f-0d1e2f3a4b5c";
  for (const user of [null, "G"]) {
    const storage = seen(); storage.setItem("rt2:install", install);
    const { a } = setup({ storage, user, erase: undefined });
    await a.flush(); if (user) a.signedIn(user, { permanent: false }); else a.signedOut();
    answer = user ? '{"ok":true}' : "<html>Sign in to this Wi-Fi</html>";
    const resume = await a.forgetQueued();
    assert.equal(await a.forget(), false);
    answer = "3";
    assert.equal(await a.forget(), true);
    resume();
  }
  const url = "https://stub.invalid/rest/v1/rpc/forget_my_analytics", body = { p_install: install };
  assert.deepEqual(asked, [[url, "Bearer publishable-key", body], [url, "Bearer publishable-key", body], [url, "Bearer token-G", body], [url, "Bearer token-G", body]]);
});

// ---- triggers --------------------------------------------------------------------------------------------------------------
test("flushes at start, on visibilitychange and pagehide, and every 30 s while the queue isn't empty", async t => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  const { a, srv, win, doc } = started({ user: "A" });
  a.track("feed_opened");
  const stop = await a.start();
  t.after(stop);
  assert.equal(srv.calls.length, 1);
  a.track("feed_opened"); doc.dispatchEvent(new Event("visibilitychange")); await a.flush();
  a.track("feed_opened"); win.dispatchEvent(new Event("pagehide")); await a.flush();
  assert.equal(srv.calls.length, 3);
  a.track("feed_opened"); t.mock.timers.tick(30_000); await a.flush();
  assert.equal(srv.calls.length, 4);
  t.mock.timers.tick(30_000); await a.flush();
  assert.equal(srv.calls.length, 4);   // an empty queue sends nothing
});

test("an app open is a session: hidden for 30 minutes or more starts a new session_id, with seq from 0", async t => {
  const { a, srv, doc, clock } = started({ user: "A" });
  const stop = await a.start();
  t.after(stop);
  srv.offline = true;   // keep everything in the queue to read it
  const away = minutes => {
    doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"));
    clock.t += minutes * 60_000; doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange"));
  };
  a.track("feed_opened"); a.track("feed_opened");
  away(29); a.track("feed_opened");
  away(30); a.track("feed_opened");
  const q = a.queued();
  assert.deepEqual(q.map(e => e.seq), [0, 1, 2, 0]);
  assert.equal(new Set(q.slice(0, 3).map(e => e.session_id)).size, 1);
  assert.notEqual(q[3].session_id, q[0].session_id);
});

// ---- the wiring's additions (docs/plan/2026-12-20-analytics-wiring.md, commit 2) ---------------------------------------------
test("wiring: trackOnce records an event once per app open, per key; a return after 30 minutes is a new app open", async t => {
  const { a, srv, doc, clock } = started({ user: "A" });
  t.after(await a.start());
  srv.offline = true;
  assert.equal(a.trackOnce("app_opened", { entry: "direct" }), true);
  assert.equal(a.trackOnce("app_opened", { entry: "direct" }), false);
  a.trackOnce("walks_browsed", { surface: "list", result_count: 3 }, "walks_browsed:list");
  a.trackOnce("walks_browsed", { surface: "list", result_count: 4 }, "walks_browsed:list");
  a.trackOnce("walks_browsed", { surface: "search", result_count: 1 }, "walks_browsed:search");
  doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"));
  clock.t += 30 * 60_000; doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange"));
  a.trackOnce("app_opened", { entry: "direct" });
  assert.deepEqual(a.queued().map(e => [e.name, e.props.surface ?? e.props.entry]),
    [["app_opened", "direct"], ["walks_browsed", "list"], ["walks_browsed", "search"], ["app_opened", "direct"]]);
});

test("wiring: msSinceOpen counts from the app open, and again from a return after 30 minutes", async t => {
  const { a, doc, clock } = started({ user: "A" });
  t.after(await a.start());
  clock.t += 42_000;
  assert.equal(a.msSinceOpen(), 42_000);
  doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"));
  clock.t += 31 * 60_000; doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange"));
  clock.t += 5_000;
  assert.equal(a.msSinceOpen(), 5_000);
});

test("wiring: api_usage when the page is hidden or closed: the Google calls since the last report, none when there were none", async t => {
  let counts = { details: 2 };
  const { a, srv, win, doc } = started({ user: "A", calls: () => ({ ...counts }) });
  t.after(await a.start());                                  // the calls before this page opened aren't this page's
  srv.offline = true;
  win.dispatchEvent(new Event("pagehide"));
  counts = { details: 5, photos: 1, routes: 0 };
  doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"));
  doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange"));
  counts = { details: 5, photos: 1, nearby: 1500 };
  win.dispatchEvent(new Event("pagehide"));
  assert.deepEqual(a.queued().map(e => [e.name, e.props]), [["api_usage", { details: 3, photos: 1 }], ["api_usage", { nearby: 1000 }]]);
});

test("wiring: the app version is NEXT_PUBLIC_APP_VERSION, which the build sets from the package and the commit", async () => {
  const before = process.env.NEXT_PUBLIC_APP_VERSION;
  try {
    process.env.NEXT_PUBLIC_APP_VERSION = "0.1.0-a9f9b73";
    const { createAnalytics: made } = await import("./analytics.mjs?version");
    const a = made({ storage: seen(), enabled: () => true, session: async () => null, warn: () => {} });
    a.track("feed_opened");
    assert.equal(a.queued()[0].app_version, "0.1.0-a9f9b73");
  } finally {
    if (before === undefined) delete process.env.NEXT_PUBLIC_APP_VERSION; else process.env.NEXT_PUBLIC_APP_VERSION = before;
  }
  const { default: config } = await import("../next.config.mjs");
  assert.match(config.env?.NEXT_PUBLIC_APP_VERSION ?? "", /^0\.1\.0(-[0-9a-f]{7,12})?$/);
});

test("wiring: start() twice at once (React runs the first effect twice in development) listens once", async t => {
  const { a, win } = started({ user: "A" });
  let added = 0;
  const add = win.addEventListener.bind(win);
  win.addEventListener = (...args) => { added++; return add(...args); };
  const [one, two] = await Promise.all([a.start(), a.start()]);
  t.after(one);
  assert.equal(one, two);
  assert.equal(added, 2);                                    // online and pagehide, once each
});

// ---- the review's fixes (docs/reviews/2026-12-20-analytics-wiring-review.md, QA D3) -------------------------------------------
test("D3: the Google calls made while start() still waits for the session are this page's, so api_usage reports them", async t => {
  let counts = { photos: 2 }, answer;                       // 2 from an earlier page load in this tab: already reported
  const slow = new Promise(resolve => { answer = resolve; });
  const { a, srv, win } = started({ calls: () => ({ ...counts }), session: () => slow.then(() => null) });
  const starting = a.start();
  counts = { photos: 2, details: 1 };                         // the walk page asks Google while the session refreshes
  answer();
  t.after(await starting);
  srv.offline = true;
  win.dispatchEvent(new Event("pagehide"));
  assert.deepEqual(a.queued().map(e => [e.name, e.props]), [["api_usage", { details: 1 }]]);
});

test("S2, decision 1: a missing erase function (PostgREST 404, PGRST202) is nothing to erase; any other failure stays owed", async t => {
  const before = globalThis.fetch, env = { ...process.env };
  t.after(() => { globalThis.fetch = before; for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]) if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; });
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://stub.invalid"; process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-key";
  let answer;
  globalThis.fetch = async () => new Response(answer.body, { status: answer.status, headers: { "Content-Type": "application/json" } });
  const missing = { status: 404, body: JSON.stringify({ code: "PGRST202", message: "Could not find the function public.forget_my_analytics(p_install) in the schema cache" }) };
  for (const [failure, owed] of [[missing, false], [{ status: 404, body: "{}" }, true], [{ status: 503, body: "{}" }, true]]) {
    const { a, storage } = setup({ user: "A", enabled: () => false, erase: undefined });   // an analytics-off build, signed in
    await a.flush(); a.signedIn("A", { permanent: true });
    answer = failure;
    const resume = await a.forgetQueued();
    assert.equal(await a.forget(), !owed, failure.body);
    assert.equal(storage.getItem(OWED) !== null, owed, failure.body);
    resume();
  }
});

test("C2, decision 5: history_deleted carries the scope only, never how many walks or photos were erased", () => {
  assert.deepEqual(checkProps("history_deleted", { scope: "account", walks: 3, photos: 2 }), { props: { scope: "account" }, dropped: ["walks", "photos"] });
});

test("S1: a return after 30 minutes away is a new app open the app hears of (appOpen and subscribe), so it can record the open again", async t => {
  const { a, doc, clock } = started({ user: "A" });
  t.after(await a.start());
  let heard = 0;
  t.after(a.subscribe(() => { heard++; }));
  assert.equal(a.appOpen(), 0);
  const away = minutes => { doc.visibilityState = "hidden"; doc.dispatchEvent(new Event("visibilitychange"));
    clock.t += minutes * 60_000; doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange")); };
  away(5);
  assert.deepEqual([a.appOpen(), heard], [0, 0]);
  away(30);
  assert.equal(a.appOpen(), 1);
  assert.ok(heard > 0);
});
