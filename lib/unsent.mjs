// What you wrote or changed that hasn't reached anyone yet: half a message, a comment that didn't go, a change to a walk
// you're planning with friends. Kept in this browser until it's sent, taken back, or its walk is gone, so closing a page
// or losing signal loses nothing. Each entry says whose it is: another account in this browser never sends or sees it.

const KEY = "routable.unsent.v1"; // also in lib/profile-sync.mjs, which clears it
const FRESH_MS = 60 * 60_000; // words go out by themselves within the hour; older ones wait for you to say so

const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const at = (kind, id, me) => `${kind}:${id}:${me}`;
const put = (key, value) => {
  const next = all();
  if (value == null) { if (!(key in next)) return; delete next[key]; } else next[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
};

/** kind: "walk" (a change to a shared walk), "talk" (its conversation) or "share" (comments on a shared walk). */
export const kept = (kind, id, me) => all()[at(kind, id, me)] ?? null;
export const keep = (kind, id, me, value) => put(at(kind, id, me), value);
/** [[id, value]] of everything of this kind that is yours. */
export const keptOf = (kind, me) => Object.entries(all()).map(([key, value]) => [key.split(":"), value])
  .filter(([[itsKind, , whose]]) => itsKind === kind && whose === String(me)).map(([[, id], value]) => [id, value]);

// words: { draft, items }
const words = (kind, id, me, change) => {
  const { draft = "", items = [] } = kept(kind, id, me) ?? {}, next = change({ draft, items });
  keep(kind, id, me, next.draft || next.items.length ? next : null);
};
export const keepDraft = (kind, id, me, draft) => words(kind, id, me, old => ({ ...old, draft }));
export const keepItem = (kind, id, me, item) => words(kind, id, me, old => ({ ...old, items: [...old.items.filter(other => other.id !== item.id), item] }));
export const dropItem = (kind, id, me, itemId) => words(kind, id, me, old => ({ ...old, items: old.items.filter(other => other.id !== itemId) }));
export const isFresh = (item, now = Date.now()) => now - Date.parse(item.created_at) < FRESH_MS;

/** Sends what's waiting on pages that aren't open. send(id, item) → a promise; refused(error): it can never go. */
export async function sendWords(kind, me, { except = null, send, refused }) {
  for (const [id, { items = [] }] of keptOf(kind, me)) {
    if (id === except) continue;
    for (const item of items.filter(item => isFresh(item))) {
      try { await send(id, item); } catch (error) { if (!refused(error)) return; }
      dropItem(kind, id, me, item.id);
    }
  }
}
