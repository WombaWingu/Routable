// Counts every Google call the app makes (mock or live), per method, and in live development stops at a small
// per-tab allowance so a stray loop or an agent's browser session can't run up a bill. Production is never capped here:
// that's the billing project's quotas and alerts.
// shortcut: counted in the browser tab (sessionStorage), so a new tab starts again; server-side caps when there's a server.

export const DEV_CAPS = Object.freeze({ nearby: 20, details: 10, photos: 10, autocomplete: 20, routes: 20 });
const KEY = "routable.googleCalls.v1";

let counts = null;
function load() {
  if (counts) return counts;
  try { counts = JSON.parse(globalThis.sessionStorage?.getItem(KEY) ?? "{}"); } catch { counts = {}; }
  return counts;
}

export class BudgetError extends Error {}

/** Count one call to `method`; throws BudgetError, before the call goes out, when `capped` and the method is spent. */
export function countCall(method, { capped = false } = {}) {
  const current = load();
  const cap = DEV_CAPS[method];
  if (capped && cap != null && (current[method] ?? 0) >= cap) {
    throw new BudgetError(`Dev Google budget spent for ${method} (${cap} this tab). Open a new tab or use mock mode.`);
  }
  current[method] = (current[method] ?? 0) + 1;
  try { globalThis.sessionStorage?.setItem(KEY, JSON.stringify(current)); } catch {}
}

/** { nearby, details, photos, autocomplete, routes } so far in this tab. */
export const googleCalls = () => ({ ...load() });

export function resetGoogleCalls() {
  counts = {};
  try { globalThis.sessionStorage?.removeItem(KEY); } catch {}
}
