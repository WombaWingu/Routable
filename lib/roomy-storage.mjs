// localStorage that never loses a write to this page. What the browser refuses (no room, private mode) is held in memory:
// the walk goes on, a signed-in change still reaches the account, and `held` lets the app say what would go with the tab.
export function roomy(real) {
  const memory = new Map();
  const quietly = fn => { try { return fn(); } catch { return undefined; } };
  const keysFrom = (prefix = "") => {
    const out = new Set();
    quietly(() => { for (let i = 0; i < real.length; i++) { const k = real.key(i); if (k?.startsWith(prefix)) out.add(k); } });
    for (const k of memory.keys()) if (k.startsWith(prefix)) out.add(k);
    return [...out];
  };
  return {
    keysFrom,
    /** Whether this key's latest value is only in memory. */
    held: key => memory.has(key),
    /** Someone made room and asks again: what was refused is written now, or stays held. */
    retry() { for (const [key, value] of [...memory]) { try { real.setItem(key, value); memory.delete(key); } catch { /* still no room */ } } },
    getItem: key => memory.has(key) ? memory.get(key) : quietly(() => real.getItem(key)) ?? null,
    setItem(key, value) {
      try { real.setItem(key, value); memory.delete(key); } catch { memory.set(key, String(value)); }
    },
    removeItem(key) { memory.delete(key); quietly(() => real.removeItem(key)); },
    get length() { return keysFrom().length; },
    key: i => keysFrom()[i] ?? null,
  };
}
