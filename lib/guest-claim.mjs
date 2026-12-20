// A guest's walks into an account (sync spec §7). A new account keeps the guest's user id (§7.1: updateUser with an email,
// "check your email", then the same id with a password), so its server rows never move. A guest signing in to an account
// that already has walks sees what would move and chooses (§7.2, 3B): begin_guest_claim as the guest, redeem_guest_claim
// as the account, then the local move; the redeem waits in the outbox (meta.claim) until it lands.
import { inHistory, kindOf } from "./items.mjs";
import { moveNamespace } from "./item-store.mjs";

export const GUEST_SESSION = "rt2:guest:session", PENDING = "rt2:guest:pending";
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
    favourites: of("fav").length, plans: of("plan").length, photos: of("memory").filter(([, r]) => r.v?.type === "photo").length };
}

/** 32 random bytes as hex: a capability, so not a UUID (RFC 9562 §8). Lives only in memory and the outbox. */
export const claimToken = (crypto = globalThis.crypto) =>
  [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");

/**
 * Add: guestClient is a second client on the kept guest session (persistSession: false). walks: the chosen walk session
 * ids, or null for all; saved: favourites, plans, lists and saved outings too. Throws, moving nothing, if begin fails.
 * Returns { moved, redeemed } (redeemed null: it waits in the outbox and goes at the next sync).
 */
export async function addGuestWalks({ guestClient, client, guest, account, walks = null, saved = true, token = claimToken() }) {
  const begun = await guestClient.rpc("begin_guest_claim", { p_token: token });
  if (begun.error) throw new Error("Couldn’t bring your walks over. They’re still on this phone. Try again.");
  account.setMeta({ claim: { token, walks, saved } });
  const moved = moveNamespace(guest, account, { walks, saved });
  return { moved, redeemed: await redeemPending({ client, store: account }).catch(() => null) };
}

/**
 * The outbox's redeem, also run by the sync cycle (pass it in flushers). A retry of the same code is a no-op on the server
 * ({ already: true }). Throws to try again later (network, server, session); a refusal for good (expired, not a guest's)
 * is dropped and returned as { error }.
 */
export async function redeemPending({ client, store }) {
  const claim = store.meta().claim;
  if (!claim) return null;
  const { data, error, status } = await client.rpc("redeem_guest_claim", { p_token: claim.token, p_walks: claim.walks, p_saved: claim.saved });
  if (error && (status === 0 || status === 401 || status >= 500 || status == null)) throw Object.assign(new Error(error.message), { status });
  store.setMeta({ claim: null });
  return error ? { error: error.message } : data;
}
