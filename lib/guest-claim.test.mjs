// lib/guest-claim.mjs: a guest becoming an account (sync spec §7.1: same user id, through "check your email") and a guest
// signing in to an account that has walks (§7.2: see what would move, then choose; the redeem is an outbox entry).
import test from "node:test";
import assert from "node:assert/strict";
import { createItemStore } from "./item-store.mjs";
import { addGuestWalks, askForAccount, CLAIM_REFUSED, claimPreview, claimToken, confirmWithCode, finishUpgrade, GUEST_SESSION, guestSession,
  keepGuestSession, PENDING, redeemPending, resendWait } from "./guest-claim.mjs";
import { retryable } from "./sync.mjs";

function memoryStorage() {
  const m = new Map();
  return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), dump: () => [...m.values()].join("\n") };
}
const walk = (title, at) => ({ status: "completed", walkId: "esplanade", title, completedAt: at });
function guestWithWalks(storage = memoryStorage()) {
  const guest = createItemStore({ owner: "guest", storage });
  guest.write("walk:w1", { value: walk("One", "2026-12-01T10:00:00Z") });
  guest.write("walk:w2", { value: walk("Two", "2026-12-03T10:00:00Z") });
  guest.write("walk:w3", { value: walk("Three", "2026-12-02T10:00:00Z") });
  guest.write("memory:p1", { value: { walk: "walk:w2", type: "photo" } });
  guest.write("memory:n1", { value: { walk: "walk:w2", type: "note" } });
  guest.write("fav:a", { value: {} });
  guest.write("plan:a", { value: { walkId: "a", day: "2026-12-24" } });
  return guest;
}
// like supabase-js: rpc returns a builder that runs when awaited and has only then (P5-1)
function rpcClient(answers = {}) {
  const c = { calls: [] };
  const run = async (name, args) => { c.calls.push([name, args]); const a = answers[name]; return typeof a === "function" ? a(args) : a ?? { data: null, error: null, status: 200 }; };
  c.rpc = (name, args) => ({ then: (res, rej) => run(name, args).then(res, rej) });
  return c;
}

// ---- §7.1 a new account keeps its user id --------------------------------------------------------------------------------
test("ask: the email goes through updateUser, the device remembers only the email and when; no password is ever kept", async () => {
  const storage = memoryStorage();
  const asked = [];
  const client = { auth: { updateUser: async a => { asked.push(a); return { data: {}, error: null }; } } };
  assert.deepEqual(await askForAccount({ client, storage, email: "a@example.invalid", now: () => 1000 }), { sent: true });
  assert.deepEqual(asked, [{ email: "a@example.invalid" }]);
  assert.deepEqual(JSON.parse(storage.getItem(PENDING)), { email: "a@example.invalid", sentOn: 1000 });
  assert.equal(resendWait(storage, () => 31_000), 30_000);
  assert.equal(resendWait(storage, () => 61_000), 0);
  assert.doesNotMatch(storage.dump(), /password/i);
});

test("an email that already has an account says so and routes to sign-in; nothing is pending", async () => {
  const storage = memoryStorage();
  const client = { auth: { updateUser: async () => ({ data: null, error: { code: "email_exists", status: 422, message: "exists" } }) } };
  assert.deepEqual(await askForAccount({ client, storage, email: "a@example.invalid" }), { exists: true });
  assert.equal(storage.getItem(PENDING), null);
});

test("the 6-digit code confirms the email change", async () => {
  const asked = [];
  const client = { auth: { verifyOtp: async a => { asked.push(a); return { data: {}, error: null }; } } };
  await confirmWithCode({ client, email: "a@example.invalid", code: " 123456 " });
  assert.deepEqual(asked, [{ email: "a@example.invalid", token: "123456", type: "email_change" }]);
});

test("until the email is confirmed the guest stays a guest; then, after refreshing the session, every guest item moves under the same user id", async () => {
  const storage = memoryStorage();
  const guest = guestWithWalks(storage);
  storage.setItem(PENDING, JSON.stringify({ email: "a@example.invalid", sentOn: 1 }));
  const user = { id: "g1", is_anonymous: true };
  let refreshed = 0;
  const client = { auth: { refreshSession: async () => { refreshed++; return { data: { user, session: { user } }, error: null }; } } };
  const account = createItemStore({ owner: "g1", storage });
  assert.deepEqual(await finishUpgrade({ client, storage, guest, account }), { ready: false });
  assert.equal(guest.entries().length, 7);
  user.is_anonymous = false;
  const done = await finishUpgrade({ client, storage, guest, account });
  assert.deepEqual([done.ready, done.userId, done.moved, refreshed], [true, "g1", 7, 2]);
  assert.equal(guest.entries().length, 0);
  assert.equal(account.pending().length, 7);
  assert.equal(storage.getItem(PENDING), null);
});

// ---- §7.2 an existing account: see, then choose --------------------------------------------------------------------------
test("the guest's session is kept before signing in to an account (only an anonymous one, only its tokens)", () => {
  const storage = memoryStorage();
  assert.equal(keepGuestSession(storage, { access_token: "a", refresh_token: "r", user: { id: "a1", is_anonymous: false } }), false);
  assert.equal(keepGuestSession(storage, { access_token: "a", refresh_token: "r", user: { id: "g1", is_anonymous: true, email: "x" } }), true);
  assert.deepEqual(guestSession(storage), { access_token: "a", refresh_token: "r", user_id: "g1" });
  assert.ok(storage.getItem(GUEST_SESSION));
});

test("the preview is read from the device: the 2 newest walks, 'and k more', favourites, plans and photos", () => {
  const guest = guestWithWalks();
  guest.write("plan:esplanade", { value: { walkId: "esplanade", day: "2026-12-02", savedAt: "2026-12-01T09:00:00Z" } }); // walked that day: no plan any more
  const p = claimPreview(guest);
  assert.deepEqual(p.walks.map(w => w.title), ["Two", "Three"]);
  assert.deepEqual([p.more, p.favourites, p.plans, p.photos], [1, 1, 1, 1]);
  assert.deepEqual(p.ids.sort(), ["w1", "w2", "w3"]);
});

test("the hand-over code is 32 random bytes as hex, never a UUID (RFC 9562 §8)", () => {
  const a = claimToken(), b = claimToken();
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, b);
});

test("Add, one walk: begin as the guest, redeem as the account with that walk only, then move it here; the rest stays the guest's", async () => {
  const storage = memoryStorage();
  const guest = guestWithWalks(storage), account = createItemStore({ owner: "a1", storage });
  const guestClient = rpcClient(), client = rpcClient({ redeem_guest_claim: { data: { walk_events: 1, activities: 0, items: 0 }, error: null, status: 200 } });
  const r = await addGuestWalks({ guestClient, client, guest, account, walks: ["w2"], saved: false, token: "ab".repeat(32) });
  assert.deepEqual(guestClient.calls, [["begin_guest_claim", { p_token: "ab".repeat(32) }]]);
  assert.deepEqual(client.calls, [["redeem_guest_claim", { p_token: "ab".repeat(32), p_walks: ["w2"], p_saved: false }]]);
  assert.deepEqual(r, { moved: 3, redeemed: { walk_events: 1, activities: 0, items: 0 } });
  assert.deepEqual(account.pending().map(([k]) => k).sort(), ["memory:n1", "memory:p1", "walk:w2"]);
  assert.deepEqual(guest.entries().map(([k]) => k).sort(), ["fav:a", "plan:a", "walk:w1", "walk:w3"]);
  assert.equal(account.meta().claim, null);
});

test("begin fails: nothing moves, and the person is told the walks are still in this browser", async () => {
  const storage = memoryStorage();
  const guest = guestWithWalks(storage), account = createItemStore({ owner: "a1", storage });
  const guestClient = rpcClient({ begin_guest_claim: { data: null, error: { message: "Failed to fetch" }, status: 0 } });
  await assert.rejects(addGuestWalks({ guestClient, client: rpcClient(), guest, account }),
    { message: "Couldn’t add your walks to your account. They’re still in this browser. Try again." });   // a guest's walks aren't "on this phone" (screens spec §1)
  assert.deepEqual([guest.entries().length, account.entries().length, account.meta().claim], [7, 0, undefined]);
});

test("the redeem fails at the network: nothing moves yet (§7.2 redeems before the move); the next sync redeems the same code, then moves", async () => {
  const storage = memoryStorage();
  const guest = guestWithWalks(storage), account = createItemStore({ owner: "a1", storage });
  let offline = true;
  const client = rpcClient({ redeem_guest_claim: () => (offline ? { data: null, error: { message: "Failed to fetch" }, status: 0 }
    : { data: { walk_events: 3, activities: 0, items: 0 }, error: null, status: 200 }) });
  const r = await addGuestWalks({ guestClient: rpcClient(), client, guest, account, token: "cd".repeat(32), now: () => 5 });
  assert.deepEqual(r, { moved: 0, redeemed: null });
  assert.deepEqual([guest.entries().length, account.entries().length], [7, 0], "the guest keeps its copies until the redeem lands (P5-3)");
  assert.deepEqual(account.meta().claim, { token: "cd".repeat(32), walks: null, saved: true, at: 5 });
  offline = false;
  assert.deepEqual(await redeemPending({ client, store: account, guest }), { moved: 7, redeemed: { walk_events: 3, activities: 0, items: 0 } });
  assert.deepEqual(client.calls.map(([, a]) => a.p_token), ["cd".repeat(32), "cd".repeat(32)]);
  assert.deepEqual([guest.entries().length, account.pending().length, account.meta().claim], [0, 7, null]);
  assert.equal(await redeemPending({ client, store: account, guest }), null);
});

test("one retry rule for the redeem and the walk log (P5-11): no answer, 401, 408, 429 and 5xx wait; the rest is for good", () => {
  for (const status of [0, null, undefined, 401, 408, 429, 500, 503]) assert.equal(retryable(status), true, String(status));
  for (const status of [400, 403, 404, 409, 422]) assert.equal(retryable(status), false, String(status));
});

test("a redeem answered 408 or 429 waits in the outbox like the walk log; nothing moves and the claim stays (P5-3)", async () => {
  for (const status of [408, 429]) {
    const storage = memoryStorage();
    const guest = guestWithWalks(storage), account = createItemStore({ owner: "a1", storage });
    const client = rpcClient({ redeem_guest_claim: { data: null, error: { message: "Too Many Requests" }, status } });
    const r = await addGuestWalks({ guestClient: rpcClient(), client, guest, account, token: "aa".repeat(32) });
    assert.deepEqual([r, guest.entries().length, account.entries().length, account.meta().claim?.token], [{ moved: 0, redeemed: null }, 7, 0, "aa".repeat(32)], String(status));
    await assert.rejects(redeemPending({ client, store: account, guest }));
    assert.equal(account.meta().claim?.token, "aa".repeat(32));
  }
});

test("a hand-over refused for good (expired): the walks stay the guest's, the person is told, and the claim step comes back", async () => {
  const storage = memoryStorage();
  const guest = guestWithWalks(storage), account = createItemStore({ owner: "a1", storage });
  account.setMeta({ claim: { token: "ef".repeat(32), walks: null, saved: true } });
  const client = rpcClient({ redeem_guest_claim: { data: null, error: { message: "That hand-over has expired. Your walks are still on this phone.", code: "22023" }, status: 400 } });
  assert.match((await redeemPending({ client, store: account, guest })).error, /expired/);
  assert.deepEqual([account.meta().claim, account.meta().claimNotice, account.entries().length], [null, CLAIM_REFUSED, 0]);
  assert.equal(claimPreview(guest).ids.length, 3, "what the claim step offers again");
  const again = await addGuestWalks({ guestClient: rpcClient(), client: rpcClient({ redeem_guest_claim: { data: { walk_events: 3, activities: 0, items: 0 }, error: null, status: 200 } }),
    guest, account, token: "12".repeat(32) });
  assert.deepEqual([again.moved, account.meta().claimNotice, guest.entries().length], [7, null, 0], "a new Add clears the notice");
});

test("wired without the guest store, the redeem refuses before the server moves anything, and says so out loud (P6-4)", async t => {
  const said = t.mock.method(console, "error", () => {});   // the cycle swallows a queue's throw, so the throw alone is silent there
  const account = createItemStore({ owner: "a1", storage: memoryStorage() });
  const claim = { token: "34".repeat(32), walks: null, saved: true };
  const client = rpcClient();
  await assert.rejects(redeemPending({ client, store: account }), /guest/, "even with no claim waiting");
  account.setMeta({ claim });
  await assert.rejects(redeemPending({ client, store: account }), /guest/);
  assert.deepEqual([client.calls, account.meta().claim, said.mock.callCount()], [[], claim, 2]);
});

test("the refusal line says what the button does and where a guest's walks are (screens spec §1, AC-38)", () => {
  assert.equal(CLAIM_REFUSED, "Couldn’t add your walks to your account. They’re still in this browser, so you can try again.");
});
