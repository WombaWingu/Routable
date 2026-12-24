// This browser's copy of one owner's items (sync spec §5.1): rt2:<owner>:i:<key> = { v, d, b, bv, dirty, seq, rev, src,
// bad, t, restore } — value, deleted, base version (the server's, null if it never saw the item), base value (while
// dirty), first-dirty order, revision (tabs), legacy|claim, why the server refused it, first write on server time.
// rt2:<owner>:meta = { cursor, seenReset, seq, offset, legacyRead, legacyImported, heardAt, claim, files, resetNotice }.
// heardAt: the last whole sync, by this device's clock. owner: the account's id, or "guest". Synchronous, so a tab's
// read-check-write can't interleave with its own other writes.
import { buildView, FLAG_KINDS, kindOf, merge3, same } from "./items.mjs";

const norm = s => String(s ?? "").trim().toLowerCase();   // list names match trimmed and case-insensitive (F11)

/** Claimed creates that meet the account's row (§7.2 step 3, review F11): the account's plan, ranking and settings stay;
 *  a flag is on if either side has it on; records keep the guest's fields (their UUID keys don't clash in practice). */
function claimed(kind, local, server) {
  if (kind === "plan" || kind === "ranking" || kind === "setting") return server;
  if (FLAG_KINDS.has(kind)) return server.deleted ? local : server;
  return merge3(kind, null, local, server);
}

export function createItemStore({ owner, storage = globalThis.localStorage, now = () => Date.now() }) {
  const P = `rt2:${owner}:`, I = `${P}i:`, META = `${P}meta`;
  const read = k => { try { return JSON.parse(storage.getItem(k) ?? "null"); } catch { return null; } };
  const keys = prefix => {
    if (storage.keysFrom) return storage.keysFrom(prefix);   // lib/roomy-storage.mjs
    const out = [];
    for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k?.startsWith(prefix)) out.push(k); }
    return out;
  };
  const self = {
    owner,
    storage,
    full: false,   // the last write was refused by the browser (quota): state "full", nothing claimed as saved
    get: key => read(I + key),
    put(key, rec) {
      try { storage.setItem(I + key, JSON.stringify(rec)); self.full = false; return true; } catch { self.full = true; return false; }
    },
    remove: key => storage.removeItem(I + key),
    meta: () => ({ cursor: 0, seenReset: 0, seq: 0, offset: null, ...read(META) }),
    setMeta(patch) {
      try { storage.setItem(META, JSON.stringify({ ...self.meta(), ...patch })); return true; } catch { self.full = true; return false; }
    },
    /** Every record: synced ones in version order, then changed ones in first-dirty order (so a write is newest). */
    entries: () => keys(I).map(k => [k.slice(I.length), read(k)]).filter(([, r]) => r)
      .sort(([ka, a], [kb, b]) => (a.dirty - b.dirty) || (a.dirty ? a.seq - b.seq : a.b - b.b) || ka.localeCompare(kb)),
    pending: () => self.entries().filter(([, r]) => r.dirty && !r.bad),
    rejected: () => self.entries().filter(([, r]) => r.bad),
    /** The view the app reads, and the revisions it was built from (pass them back to write). */
    load() {
      const all = self.entries();
      return { view: buildView(all.map(([key, r]) => ({ key, value: r.v, deleted: r.d }))),
        basis: new Map(all.map(([key, r]) => [key, { rev: r.rev, value: r.v, deleted: r.d }])) };
    },

    /**
     * A change made on this device. basis: the revisions the tab's view was built from; if another tab wrote the record
     * since, the two merge first (§5.3). src: "legacy" (import) or "claim" (a guest's walk), null for the person's own.
     * False when the browser refused it (storage full).
     */
    write(key, { value = null, deleted = false, restore = false } = {}, { src = null, basis = null } = {}) {
      const cur = self.get(key);
      let next = { value: deleted ? null : value, deleted: Boolean(deleted) };
      const seen = basis?.get(key);
      if (basis && cur && (!seen || seen.rev !== cur.rev))
        next = merge3(kindOf(key), seen ? { value: seen.value, deleted: seen.deleted } : null, { ...next, restore }, { value: cur.v, deleted: cur.d });
      if (cur && !restore && cur.d === next.deleted && same(cur.v, next.value)) return true;
      const meta = self.meta();
      const rec = cur ? { ...cur } : { b: null, bv: null, rev: 0, t: src === "legacy" ? 0 : now() + (meta.offset ?? 0) };
      if (!rec.dirty) {
        rec.seq = meta.seq + 1;
        rec.bv = cur?.b != null ? cur.v : null;
        if (!self.setMeta({ seq: rec.seq })) return false;
      }
      Object.assign(rec, { v: next.value, d: next.deleted, dirty: true, rev: rec.rev + 1, src, bad: null, restore: restore || (cur?.dirty && cur.restore) || undefined });
      return self.put(key, rec);
    },
    writeAll: (writes, options) => writes.every(w => self.write(w.key, w, options)),

    /** applied: clean at version, unless it changed again while the request was out (then rebased, still dirty). */
    settle(key, sent, version) {
      const cur = self.get(key);
      if (!cur) return true;
      return self.put(key, cur.rev === sent.rev
        ? { ...cur, b: version, bv: null, dirty: false, seq: null, src: null, bad: null, restore: undefined }
        : { ...cur, b: version, bv: sent.d ? null : sent.v });
    },
    /**
     * A server row (pulled, or returned by a conflict): a clean record takes it; a dirty one merges once (§4.2, §4.3).
     * A list row also takes in a claimed guest list of its name that was never sent (F11, P5-7): a claim made before this
     * browser pulled the account's lists. Each cycle pulls before it pushes, so the guest's list never reaches the server.
     */
    reconcile(key, row) {
      const ok = self.reconcileRow(key, row);
      if (!ok || kindOf(key) !== "list" || row.deleted) return ok;
      const into = key.slice(5);
      for (const [k, r] of self.entries()) {
        if (k === key || kindOf(k) !== "list" || r.src !== "claim" || r.b != null || r.d || norm(r.v?.name) !== norm(row.value?.name)) continue;
        for (const [mk, m] of self.entries()) {
          if (kindOf(mk) !== "member" || m.d || m.v?.list !== k.slice(5)) continue;
          const nk = `member:${into}|${m.v.walk}`, there = self.get(nk);
          if ((!there || there.d) && !self.write(nk, { value: { ...m.v, list: into } }, { src: "claim" })) return false;   // full: try again at the next pull
          if (m.b == null) self.remove(mk); else self.write(mk, { deleted: true });
        }
        self.remove(k);
      }
      return true;
    },
    reconcileRow(key, row) {
      const cur = self.get(key);
      const server = { value: row.deleted ? null : row.value, deleted: Boolean(row.deleted) };
      const take = () => self.put(key, { v: server.value, d: server.deleted, b: row.version, bv: null, dirty: false, t: cur?.t ?? null,
        rev: (cur?.rev ?? 0) + (cur && cur.d === server.deleted && same(cur.v, server.value) ? 0 : 1) });
      if (!cur?.dirty) return take();
      if (cur.b != null && row.version <= cur.b) return true;   // older than what this device already built on
      const kind = kindOf(key), local = { value: cur.v, deleted: cur.d, restore: cur.restore };
      const merged = cur.src === "legacy" ? server   // an import means "create if missing": it never merges
        : cur.src === "claim" ? claimed(kind, local, server)
        : merge3(kind, cur.b == null ? null : { value: cur.bv, deleted: cur.bv == null }, local, server);
      if (merged.deleted === server.deleted && same(merged.value, server.value)) return take();
      return self.put(key, { ...cur, v: merged.value, d: merged.deleted, b: row.version, bv: server.value, rev: cur.rev + 1 });
    },
    /** The server's row is gone (missing; or kept through a reset): send it again as a create. */
    rebase(key) {
      const cur = self.get(key);
      if (!cur) return true;
      const seq = cur.dirty ? cur.seq : self.meta().seq + 1;
      return (cur.dirty || self.setMeta({ seq })) && self.put(key, { ...cur, b: null, bv: null, dirty: true, seq });
    },
    reject: (key, message) => { const cur = self.get(key); return !cur || self.put(key, { ...cur, bad: String(message || "Refused") }); },

    /** Everything this owner keeps here: items, meta, and the queues beside them. */
    clear: () => keys(P).forEach(k => storage.removeItem(k)),
    /** Another tab changed this owner's items (or cleared storage): rebuild the view. */
    onChange(cb, win = globalThis.window) {
      const handler = e => { if (e.key == null || e.key.startsWith(I)) cb(); };
      win?.addEventListener("storage", handler);
      return () => win?.removeEventListener("storage", handler);
    },
  };
  return self;
}

/**
 * The guest's walks into an account on this browser (§7.1: everything; §7.2 step 3: the walks chosen, by walk session id,
 * or null for all, plus the rest if saved). Writes claimed creates: the account's plan, ranking and settings stay, flags
 * union, a guest list with an account list's name merges into it. What moves leaves the guest; the rest stays for a
 * later sign-in. Repeating it moves nothing. Returns how many items were written.
 */
export function moveNamespace(from, to, { walks = null, saved = true } = {}) {
  const chosen = walkKey => walks == null || walks.some(id => `walk:${id}` === walkKey);
  const accountLists = new Map(to.entries().filter(([k, r]) => kindOf(k) === "list" && !r.d).map(([k, r]) => [norm(r.v.name), k.slice(5)]));
  const relist = new Map();
  const rank = k => ({ list: 0, walk: 1 })[kindOf(k)] ?? 2;   // lists before their members, walks before their memories
  let moved = 0;
  for (const [key, rec] of from.entries().sort(([a], [b]) => rank(a) - rank(b))) {
    const kind = kindOf(key);
    const take = kind === "walk" ? chosen(key) : kind === "memory" ? chosen(rec.v?.walk) : kind !== "reset" && saved;
    if (!take) continue;
    if (!rec.d && kind === "list" && accountLists.has(norm(rec.v.name))) {
      relist.set(key.slice(5), accountLists.get(norm(rec.v.name)));
      from.remove(key);
      continue;
    }
    let k = key, value = rec.v;
    if (kind === "member" && relist.has(value?.list)) { value = { ...value, list: relist.get(value.list) }; k = `member:${value.list}|${value.walk}`; }
    const there = to.get(k);
    if (!rec.d && (!there || (there.d && FLAG_KINDS.has(kind)))) {
      if (!to.write(k, { value }, { src: "claim" })) return moved;   // full: the rest stays with the guest
      moved++;
    }
    from.remove(key);
  }
  return moved;
}
