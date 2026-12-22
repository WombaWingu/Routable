// Counts every Google call the app makes (mock or live), per method, and in live development stops at a small
// per-tab allowance and a 30-minute session so a stray loop or an agent's browser session can't run up a bill.
// Production is never capped here: that's the billing project's quotas and alerts.
// shortcut: counted in the browser tab (sessionStorage), so a new tab starts again; server-side caps when there's a server.

export const DEV_CAPS = Object.freeze({ maps: 5, nearby: 20, details: 10, ids: 20, photos: 10, autocomplete: 20, routes: 20 });
export const LIVE_SESSION_MS = 30 * 60_000;
// List and "Right now" card photos per page load, in production too: each is a free photo lookup and a photo, so 12 keep
// the discover journey at $0.084 and a map load, whatever the hour orders first (P3-3). Later cards show
// their route sketch. Kill switch for all Google photos: NEXT_PUBLIC_GOOGLE_PHOTOS=off.
// shortcut: per page load; a reload lets 12 more load. Replace with our own photos or list sketches (the founder's
// call: docs/reviews/2026-12-19-gap-analysis.md).
export const CARD_PHOTOS_MAX = 12;
// USD per call once the month's free allowance is used: Google's first paid tier, read from its price list on 22 Dec 2026
// (docs/architecture/google-cost.md has the source and the free allowances). A Place Details call bills at the highest
// tier among its fields: ours ask for reviews, so $0.025; only id and photos ("ids") is free. Estimates, not invoices.
export const PRICE_USD = Object.freeze({ maps: 0.007, nearby: 0.032, details: 0.025, ids: 0, photos: 0.007, autocomplete: 0.00283, routes: 0.005 });
const KEY = "routable.googleCalls.v2";

let state = null;
function load() {
  if (state) return state;
  try { state = JSON.parse(globalThis.sessionStorage?.getItem(KEY) ?? "null"); } catch {}
  state ??= { counts: {}, blocked: 0, last: null, startedAt: null };
  return state;
}
function save() {
  try { globalThis.sessionStorage?.setItem(KEY, JSON.stringify(state)); } catch {}
  try { globalThis.dispatchEvent?.(new Event("routable-google-call")); } catch {} // the dev monitor listens
}

export class BudgetError extends Error {}

/** Count one call to `method`; throws BudgetError, before the call goes out, when `capped` and the budget is spent. */
export function countCall(method, { capped = false, now = Date.now() } = {}) {
  const current = load();
  if (capped) {
    current.startedAt ??= now;
    const cap = DEV_CAPS[method];
    const reason = now - current.startedAt > LIVE_SESSION_MS ? "the 30-minute live session is over"
      : cap != null && (current.counts[method] ?? 0) >= cap ? `${method} is at its ${cap}-call cap` : null;
    if (reason) {
      current.blocked += 1;
      save();
      throw new BudgetError(`Dev Google budget: ${reason}. Open a new tab for a new session, or use mock mode.`);
    }
  }
  current.counts[method] = (current.counts[method] ?? 0) + 1;
  current.last = method;
  save();
}

/** Which Place Details a call for these fields is: only id and photos are free. */
export const detailsKind = fields => fields?.length && fields.every(field => field === "id" || field === "photos") ? "ids" : "details";

/** { maps, nearby, details, ids, photos, autocomplete, routes } so far in this tab. */
export const googleCalls = () => ({ ...load().counts });

/** Everything the dev monitor shows: counts, refused calls, the last method, and an estimated cost. */
export function googleUsage() {
  const { counts, blocked, last, startedAt } = load();
  const cost = Object.entries(counts).reduce((sum, [method, n]) => sum + n * (PRICE_USD[method] ?? 0), 0);
  return { counts: { ...counts }, blocked, last, startedAt, cost };
}

export function resetGoogleCalls() {
  state = { counts: {}, blocked: 0, last: null, startedAt: null };
  try { globalThis.sessionStorage?.removeItem(KEY); } catch {}
  save();
}
