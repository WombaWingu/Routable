// A guest's walks into an account (sync spec §7). A new account keeps the guest's user id (§7.1: updateUser with an email,
// "check your email", then the same id with a password), so its server rows never move. A guest signing in to an account
// that already has walks sees what would move and chooses (§7.2, 3B): begin_guest_claim as the guest, redeem_guest_claim
// as the account, then the local move; the redeem waits in the outbox (meta.claim) until it lands, and the guest keeps its
// copies until then (P5-3).
import { inHistory, kindOf } from "./items.mjs";
import { moveNamespace } from "./item-store.mjs";
import { retryable } from "./sync.mjs";
import { stillPlanned } from "./walk-days.mjs";

export const GUEST_SESSION = "rt2:guest:session", PENDING = "rt2:guest:pending";
// shortcut: placeholder words until the designer's (P5-3): shown once when a hand-over is refused for good
export const CLAIM_REFUSED = "Couldn’t add your walks to your account. They’re still in this browser, so you can try again.";
const RESEND_MS = 60_000;   // Supabase rate-limits the email; the button waits
const read = (storage, key) => { try { return JSON.parse(storage.getItem(key) ?? "null"); } catch { return null; } };

// ---- §7.1 ------------------------------------------------------------------------------------------------------------------
/** Sends Supabase's "Change email address" message. { exists: true }: that email has an account, so sign in instead. */
export async function askForAccount({ client, storage, email, now = Date.now }) {
  const { error } = await client.auth.updateUser({ email });
  if (error?.code === "email_exists") return { exists: true };
  if (error) throw error;
  storage.setItem(PENDING, JSON.stringify({ email, sentOn: now() }));   // never a password
  return { sent: true };
}
export const pendingAccount = storage => read(storage, PENDING);
/** How long "Resend" waits. */
export const resendWait = (storage, now = Date.now) => Math.max(0, (pendingAccount(storage)?.sentOn ?? -Infinity) + RESEND_MS - now());
/** The 6-digit code from the same email: the dependable path when a mail app opens links in its own browser. */
export async function confirmWithCode({ client, email, code }) {
  const { error } = await client.auth.verifyOtp({ email, token: String(code).trim(), type: "email_change" });
  if (error) throw error;
}
/**
 * On focus, visibility, or after the link or the code: refresh the session (until then the token still says anonymous
 * and put_profile_items refuses it). Once the account is confirmed, everything the guest had moves under the same id.
 * account: the item store for that id. The password step is the screen's (updateUser({ password })).
 */
export async function finishUpgrade({ client, storage, guest, account }) {
  const { data, error } = await client.auth.refreshSession();
  if (error) throw error;
  const user = data?.user ?? data?.session?.user;
  if (!user || user.is_anonymous) return { ready: false };
  const moved = moveNamespace(guest, account, { walks: null, saved: true });   // a new account keeps everything (decided)
  storage.removeItem(PENDING);
  return { ready: true, userId: user.id, moved };
}

// ---- §7.2 ------------------------------------------------------------------------------------------------------------------
/** Before signing in to an account: the guest's tokens, so this browser's guest stays one guest until sign-out. */
export function keepGuestSession(storage, session) {
  if (!session?.refresh_token || !session.user?.is_anonymous) return false;
  storage.setItem(GUEST_SESSION, JSON.stringify({ access_token: session.access_token, refresh_token: session.refresh_token, user_id: session.user.id }));
  return true;
}
export const guestSession = storage => read(storage, GUEST_SESSION);

/** The claim step's preview, from this browser: the 2 newest walks, how many more, and counts. ids: every walk to choose from. */
export function claimPreview(guest) {
  const live = guest.entries().filter(([, r]) => !r.d);
  const of = kind => live.filter(([k]) => kindOf(k) === kind);
  const when = v => String(v?.completedAt ?? v?.endedAt ?? v?.startedAt ?? "");
  const walks = of("walk").filter(([, r]) => inHistory(r.v) || r.v?.status === "in_progress")
    .map(([k, r]) => ({ id: k.slice(5), title: r.v?.title ?? "", at: when(r.v) })).sort((a, b) => b.at.localeCompare(a.at));
  return { walks: walks.slice(0, 2), more: Math.max(0, walks.length - 2), ids: walks.map(w => w.id),
    favourites: of("fav").length, plans: stillPlanned(of("plan").map(([, r]) => r.v), of("walk").map(([, r]) => r.v)).length, photos: of("memory").filter(([, r]) => r.v?.type === "photo").length,
    likes: live.some(([k]) => k === "setting:preferences") };
}

/** 32 random bytes as hex: a capability, so not a UUID (RFC 9562 §8). Lives only in memory and the outbox. */
export const claimToken = (crypto = globalThis.crypto) =>
  [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");

/**
 * Add: guestClient is a second client on the kept guest session (persistSession: false). walks: the chosen walk session
 * ids, or null for all; saved: favourites, plans, lists and saved outings too. Throws, moving nothing, if begin fails.
 * Returns redeemPending's answer, or { moved: 0, redeemed: null } while the redeem waits in the outbox for the next sync.
 */
export async function addGuestWalks({ guestClient, client, guest, account, walks = null, saved = true, token = claimToken(), now = Date.now }) {
  let begun;
  try { begun = await guestClient.rpc("begin_guest_claim", { p_token: token }); } catch (e) { begun = { error: e }; }
  if (begun.error) throw new Error("Couldn’t add your walks to your account. They’re still in this browser. Try again.");
  account.setMeta({ claim: { token, walks, saved, at: now() }, claimNotice: null });   // at: a later delete cancels it (P7-1)
  try { return await redeemPending({ client, store: account, guest }); } catch { return { moved: 0, redeemed: null }; }
}

/**
 * The outbox's redeem, also run by the sync cycle: flushers: [() => redeemPending({ client, store: account, guest })].
 * The server moves first (§7.2 step 3.ii), then this browser (3.iii), so a claim never lands half. A retry of the same
 * code is a no-op on the server ({ already: true }) and still moves what's here. Throws to try again later (retryable:
 * the walk log's rule). Refused for good (expired, not a guest's): the walks stay the guest's, meta.claimNotice holds the
 * line to show, and the claim step comes back, as the guest still has walks and no claim is pending. Either answer clears
 * only its own claim, never a newer one. A delete of the account's history cancels a claim made before it (applyReset in
 * sync.mjs, P7-1), even with its answer on the way: nothing moves here, and the walks stay the guest's.
 * Returns null (nothing pending), { moved, redeemed } or { error }.
 */
export async function redeemPending({ client, store, guest }) {
  if (!guest) {   // a wiring mistake: stop before the server moves rows this browser couldn't follow (P6-4)
    const e = new TypeError("redeemPending needs guest, the guest's item store");
    console.error(e);   // the sync cycle swallows what its queues throw
    throw e;
  }
  const { claim, seenReset } = store.meta();
  if (!claim) return null;
  const { data, error, status } = await client.rpc("redeem_guest_claim", { p_token: claim.token, p_walks: claim.walks, p_saved: claim.saved });
  if (error && retryable(status)) throw Object.assign(new Error(error.message), { status });
  const then = store.meta(), mine = then.claim?.token === claim.token;   // a second tap on Add has its own code, still to redeem (P6-2)
  if (!then.claim && then.seenReset !== seenReset) return { moved: 0, redeemed: data };   // deleted meanwhile (P7-1)
  if (error) { if (mine) store.setMeta({ claim: null, claimNotice: CLAIM_REFUSED }); return { error: error.message }; }
  const moved = moveNamespace(guest, store, { walks: claim.walks, saved: claim.saved });
  store.setMeta({ ...(mine && { claim: null }), claimNotice: null });
  return { moved, redeemed: data };
}
