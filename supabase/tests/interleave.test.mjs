// T1 at the SQL level: three devices, every interleaving of their pull and push steps, against the real m1 functions.
// The device model is the spec's client protocol in miniature: a coalesced dirty item per key with its base version and
// base value, pull-before-push, and a three-way merge on conflict (merge logic lives only on the client).
import { boot, actor, ok } from "./pglite.mjs";

const db = await boot();
const as = actor(db);

const RECORD_KINDS = new Set(["walk", "memory", "custom", "list", "event"]);
const SET_FIELDS = new Set(["visited", "skipped"]);
const eq = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const setMerge = (base = [], local = [], server = []) => {
  const added = [...local, ...server].filter(x => !base.includes(x));
  const removed = base.filter(x => !local.includes(x) || !server.includes(x));
  return [...new Set([...base, ...added])].filter(x => !removed.includes(x) || added.includes(x));
};
/** base/local/server: { value, deleted }. Returns the merged intent. */
export function merge3(kind, base, local, server) {
  if (server.deleted && RECORD_KINDS.has(kind) && !local.restore) return { deleted: true, value: null }; // delete wins
  if (local.deleted) return { deleted: true, value: null };
  if (server.deleted) return { deleted: false, value: local.value }; // a flag turned on again: arrival order wins
  const out = {};
  for (const f of new Set([...Object.keys(server.value ?? {}), ...Object.keys(local.value ?? {})])) {
    const b = base.value?.[f], l = local.value?.[f], s = server.value?.[f];
    out[f] = SET_FIELDS.has(f) ? setMerge(b, l, s) : eq(l, b) ? s : l;
  }
  return { deleted: false, value: out };
}

function device(user) {
  return { user, cursor: 0, seen: 0, items: new Map() }; // key -> { value, deleted, version, baseValue, baseDeleted, dirty }
}
async function pull(d) {
  const rows = (await as(d.user, `select key, value, deleted, version from public.profile_items where version > $1 order by version`, [d.cursor])).rows;
  for (const row of rows) {
    d.cursor = Math.max(d.cursor, Number(row.version));
    const kind = row.key.split(":")[0];
    const mine = d.items.get(row.key);
    const server = { value: row.value, deleted: row.deleted };
    if (!mine?.dirty) d.items.set(row.key, { ...server, version: Number(row.version), baseValue: row.value, baseDeleted: row.deleted, dirty: false });
    else {
      const merged = merge3(kind, { value: mine.baseValue, deleted: mine.baseDeleted }, mine, server);
      const same = merged.deleted === server.deleted && eq(merged.value, server.value);
      d.items.set(row.key, { ...merged, version: Number(row.version), baseValue: row.value, baseDeleted: row.deleted, dirty: !same, restore: mine.restore });
    }
  }
}
async function push(d) {
  for (let round = 0; round < 3; round++) {
    const dirty = [...d.items].filter(([, it]) => it.dirty);
    if (!dirty.length) return;
    const body = dirty.map(([key, it]) => ({ key, value: it.value, deleted: it.deleted, base: it.version || null }));
    const res = (await as(d.user, `select * from public.put_profile_items($1::jsonb, $2)`, [JSON.stringify(body), d.seen])).rows;
    for (const r of res) {
      const it = d.items.get(r.item_key);
      if (r.outcome === "applied") Object.assign(it, { version: Number(r.item_version), baseValue: it.value, baseDeleted: it.deleted, dirty: false });
      else if (r.outcome === "conflict") {
        const server = { value: r.item_value, deleted: r.item_deleted };
        const merged = merge3(r.item_key.split(":")[0], { value: it.baseValue, deleted: it.baseDeleted }, it, server);
        const same = merged.deleted === server.deleted && eq(merged.value, server.value);
        d.items.set(r.item_key, { ...merged, version: Number(r.item_version), baseValue: r.item_value, baseDeleted: r.item_deleted, dirty: !same });
      } else throw new Error(`unexpected ${r.outcome}`);
    }
  }
}
const live = d => JSON.stringify([...d.items].filter(([, it]) => !it.deleted).map(([k, it]) => [k, it.value]).sort());

function interleavings(counts) {
  const out = [];
  const walk = (left, seq) => {
    if (left.every(n => n === 0)) return out.push(seq);
    left.forEach((n, i) => { if (n) { const next = [...left]; next[i]--; walk(next, [...seq, i]); } });
  };
  walk(counts, []);
  return out;
}

let userSeq = 0;
async function scenario(name, seed, intents, check) {
  const orders = interleavings([2, 2, 2]);
  let passed = 0; const failures = [];
  for (const order of orders) {
    const user = `00000000-0000-4000-9000-${String(++userSeq).padStart(12, "0")}`;
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [user, `${userSeq}@example.invalid`]);
    if (seed.length) await as(user, `select * from public.put_profile_items($1::jsonb, 0)`, [JSON.stringify(seed)]);
    const devices = [device(user), device(user), device(user)];
    for (const d of devices) await pull(d);
    devices.forEach((d, i) => intents[i](d));
    const step = devices.map(() => 0);
    for (const i of order) { await (step[i]++ === 0 ? pull : push)(devices[i]); }
    for (let round = 0; round < 2; round++) for (const d of devices) { await pull(d); await push(d); } // one more sync round each
    for (const d of devices) await pull(d);
    const server = (await as(user, `select key, value, deleted from public.profile_items order by key`)).rows;
    const converged = devices.every(d => live(d) === live(devices[0]));
    const verdict = converged && check(server, devices[0]);
    if (verdict) passed++; else failures.push(order.join(""));
  }
  ok(`${name}: ${passed}/${orders.length} interleavings`, passed === orders.length, failures.slice(0, 3).join(" "));
}
const set = (d, key, value) => { const it = d.items.get(key) ?? { version: null, baseValue: null, baseDeleted: false }; d.items.set(key, { ...it, value, deleted: false, dirty: true }); };
const del = d => key => { const it = d.items.get(key); d.items.set(key, { ...it, value: null, deleted: true, dirty: true }); };

await scenario("different items on three devices (heart, list member, walk record): all kept, devices converge", [],
  [d => set(d, "fav:w1", {}), d => set(d, "member:list:L|w2", { list: "list:L", walk: "w2" }), d => set(d, "walk:s3", { status: "completed", walkId: "w3" })],
  server => ["fav:w1", "member:list:L|w2", "walk:s3"].every(k => server.some(r => r.key === k && !r.deleted)));

await scenario("same plan edited on two devices (day, company) plus a third heart: both field changes survive",
  [{ key: "plan:w1", value: { day: null, with: null, startMin: 720 } }],
  [d => set(d, "plan:w1", { ...d.items.get("plan:w1").value, day: "2026-12-24" }),
   d => set(d, "plan:w1", { ...d.items.get("plan:w1").value, with: "friends" }),
   d => set(d, "fav:w9", {})],
  server => { const p = server.find(r => r.key === "plan:w1").value; return p.day === "2026-12-24" && p.with === "friends"; });

await scenario("one walk, two tabs arriving at different stops, a third device picking a favourite stop: visited is the union",
  [{ key: "walk:s1", value: { status: "in_progress", visited: [], skipped: [], pick: null } }],
  [d => set(d, "walk:s1", { ...d.items.get("walk:s1").value, visited: ["a"] }),
   d => set(d, "walk:s1", { ...d.items.get("walk:s1").value, visited: ["b"] }),
   d => set(d, "walk:s1", { ...d.items.get("walk:s1").value, pick: "a" })],
  server => { const w = server.find(r => r.key === "walk:s1").value; return w.visited.includes("a") && w.visited.includes("b") && w.pick === "a"; });

await scenario("delete vs edit on a walk record: delete wins in every order",
  [{ key: "walk:s2", value: { status: "completed", note: null, visited: ["a"] } }],
  [d => del(d)("walk:s2"), d => set(d, "walk:s2", { ...d.items.get("walk:s2").value, note: "lovely" }), d => set(d, "fav:w2", {})],
  server => server.find(r => r.key === "walk:s2").deleted === true);

