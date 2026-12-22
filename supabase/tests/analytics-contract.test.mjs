// The device and the database can't drift apart: lib/analytics-allowlist.mjs is the migration's lists, every event shape
// lib/analytics.mjs can build goes through the real log_events and comes back inserted, and the device's prop check agrees
// with private.analytics_event_ok on every prop (the device may refuse more: decimals and clock times, never less).
import { isDeepStrictEqual } from "node:util";
import { webcrypto } from "node:crypto";
import { boot, actor, ok, ids, migrationSql } from "./pglite.mjs";
import { ALLOWED, NEEDS_SESSION, REQUIRED, RULES } from "../../lib/analytics-allowlist.mjs";
import { PRICE_USD } from "../../lib/api-budget.mjs";
import { analyticsWalkId, bostonDay, checkProps, createAnalytics, DEVICE_ONLY } from "../../lib/analytics.mjs";

const db = await boot();
const as = actor(db);
const uuid = () => webcrypto.randomUUID();

// ---- the lists ---------------------------------------------------------------------------------------------------------------
const sql = migrationSql("analytics_events");
const literal = name => JSON.parse(sql.match(new RegExp(`'(\\{[^']*\\})'::jsonb as ${name}`))[1]);
const needs = sql.match(/me is null and e\.name in \(([^)]*)\)/)[1].split(",").map(s => s.trim().slice(1, -1));
const lists = { allowed: [literal("allowed"), ALLOWED], rules: [literal("rules"), RULES], required: [literal("required"), REQUIRED], needs_session: [needs, NEEDS_SESSION] };
const differ = Object.entries(lists).filter(([, [db_, device]]) => !isDeepStrictEqual(db_, device)).map(([k]) => k);
ok("the device's lists are the migration's: events and their props, values and maximums, required props, events that need a session",
  differ.length === 0, differ.join());

// the weekly spend is worked out at the device's own prices, every billed kind and no free one
const priced = Object.fromEntries([...sql.match(/create or replace view analytics\.api_spend_weekly[^;]*;/)[0].matchAll(/props ->> '(\w+)'\)::numeric, 0\) \* ([\d.]+)/g)].map(m => [m[1], Number(m[2])]));
const billed = Object.fromEntries(Object.entries(PRICE_USD).filter(([, usd]) => usd > 0));
ok("the weekly spend uses lib/api-budget.mjs's prices, and api_usage carries every billed kind",
  isDeepStrictEqual(priced, billed) && isDeepStrictEqual([...ALLOWED.api_usage].sort(), Object.keys(billed).sort()), JSON.stringify({ priced, billed }));

// ---- every shape the device builds, through the real log_events ------------------------------------------------------------
// each listed value at least once, each maximum and 0, and an unruled prop as a token, a boolean and a whole number
const sample = (name, key, i) => {
  const rule = RULES[name]?.[key];
  if (Array.isArray(rule)) return rule[i % rule.length];
  if (typeof rule === "number") return i % 2 ? 0 : rule;
  return ["x1", true, 7][i % 3];
};
// analytics_off is recorded only by switchOff, last (D4)
const shapes = Object.entries(ALLOWED).filter(([name]) => name !== "analytics_off").flatMap(([name, keys]) => {
  const n = Math.max(3, ...keys.map(k => (Array.isArray(RULES[name]?.[k]) ? RULES[name][k].length : 2)));
  return Array.from({ length: n }, (_, i) => [name, Object.fromEntries(keys.map(k => [k, sample(name, k, i)]))]);
});
const u = uuid(), stops = [{ id: "google:ChIJa" }, { id: "google:ChIJb" }];
for (const id of ["esplanade", `logged:${u}`, `custom:${u}`, `share:${u}`, `saved:${u}`, "custom:1766170927512", "draft:node/1|node/2", `preview:${Date.now()}`, "x".repeat(70)])
  shapes.push(["walk_started", { walk_session: uuid(), walk_id: await analyticsWalkId({ id, stops }), source_kind: "custom", origin: "saved" }]);

const results = [];
const send = async (events, token) => { const r = (await as(token, `select public.log_events($1::jsonb) j`, [JSON.stringify(events)])).rows[0].j; results.push(r); return r; };
const told = ["rt2:analytics:told", "1"];   // the first-launch line was seen, so events may go
const storage = (() => { const m = new Map([told]); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; })();
const device = createAnalytics({ storage, send, enabled: () => true, session: async () => ({ userId: ids.A, token: ids.A, anonymous: false }), link: async () => {}, warn: () => {} });
storage.setItem("rt2:tester", "kqzmvxwpta"); storage.setItem("rt2:internal", "1");
const kept = shapes.filter(([name, props]) => device.track(name, props));
const trimmed = device.queued().filter((e, i) => !isDeepStrictEqual(e.props, kept[i]?.[1])).map(e => e.name);
await device.flush();
await device.switchOff();
const total = results.reduce((t, r) => ({ inserted: t.inserted + r.inserted, other: t.other + r.ignored + r.invalid + r.capped + r.needs_session }), { inserted: 0, other: 0 });
ok(`every event shape the device builds (${shapes.length + 1}, all ${Object.keys(ALLOWED).length} events, every listed value and maximum, the walk ids, analytics_off last) comes back inserted`,
  kept.length === shapes.length && trimmed.length === 0 && total.inserted === shapes.length + 1 && total.other === 0 && device.queued().length === 0
  && storage.getItem("rt2:analytics") === "off",
  JSON.stringify({ kept: kept.length, shapes: shapes.length, trimmed, total, left: device.queued().length }));

// a visitor's events go without a session; the walk and memory events wait
const visitorResults = [];
const visitor = createAnalytics({ storage: (() => { const m = new Map([told]); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; })(),
  send: async (events, token) => { const r = await send(events, token); visitorResults.push([token, r]); return r; }, enabled: () => true, session: async () => null, warn: () => {} });
const visitorShapes = shapes.filter(([name]) => !NEEDS_SESSION.includes(name)).slice(0, 60);
visitorShapes.forEach(([name, props]) => visitor.track(name, props));
visitor.track("walk_started", { walk_session: uuid(), walk_id: "esplanade", origin: "catalogue" });
await visitor.flush();
ok("a visitor's events go without a session and come back inserted; a walk start waits on the device for a session",
  visitorResults.every(([token]) => token === null) && visitorResults.reduce((n, [, r]) => n + r.inserted, 0) === visitorShapes.length
  && visitor.queued().map(e => e.name).join() === "walk_started", JSON.stringify({ visitorResults, left: visitor.queued().map(e => e.name) }));

// ---- the device's prop check against the database's ------------------------------------------------------------------------
const values = [true, false, 0, 7, -1, 1.5, 999999999, 1000000000, "x1", "", "a b", "x".repeat(64), "x".repeat(65), "1234567890", "12345678",
  `logged:${u}`, `a${u}1234567890`, "Ünïcode", "42.3601", "-71.0589", "18:42", "2026-12-19T18:42:07Z", "share:abc", "a/b", [], {}];
const cases = [];
for (const [name, keys] of Object.entries(ALLOWED)) {
  const base = Object.fromEntries((REQUIRED[name] ?? []).map(k => [k, sample(name, k, 0)]));
  for (const key of [...keys, "extra"]) {
    const rule = RULES[name]?.[key];
    const extra = Array.isArray(rule) ? [rule[0], `${rule[0]}x`] : typeof rule === "number" ? [rule, rule + 1] : [];
    for (const value of [...values, ...extra]) cases.push({ name, key, props: { ...base, [key]: value } });
  }
  cases.push({ name, key: null, props: {} });   // the required props missing
}
cases.push({ name: "page_viewed", key: null, props: {} });
const answers = (await db.query(`select private.analytics_event_ok(n, p::jsonb) ok from unnest($1::text[], $2::text[]) with ordinality t(n, p, i) order by i`,
  [cases.map(c => c.name), cases.map(c => JSON.stringify(c.props))])).rows.map(r => r.ok);
const deviceOk = c => { const r = checkProps(c.name, c.props); return r !== null && r.dropped.length === 0; };
const looser = cases.filter((c, i) => deviceOk(c) && !answers[i]);
const stricter = cases.filter((c, i) => !deviceOk(c) && answers[i]);
const unexplained = stricter.filter(c => !(typeof c.props[c.key] === "string" && DEVICE_ONLY.test(c.props[c.key])));
ok(`the device's prop check agrees with private.analytics_event_ok on ${cases.length} cases: never looser, stricter only for decimals and clock times`,
  looser.length === 0 && unexplained.length === 0 && stricter.length > 0,
  JSON.stringify({ looser: looser.slice(0, 5), unexplained: unexplained.slice(0, 5), stricter: stricter.length }));
// M4: hash walk ids, through the real log_events (one account, one browser: under its caps)
const hashed = [];
for (let i = 0; i < 900; i++) hashed.push(await analyticsWalkId({ id: `custom:${1766170927512 + i}`, stops: [{ id: `google:${i}` }, { id: `osm:${i * 7}` }] }));
const m4 = [];
const second = createAnalytics({ storage: (() => { const m = new Map([told]); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; })(),
  send: async (events, token) => { const r = await send(events, token); m4.push(r); return r; }, enabled: () => true,
  session: async () => ({ userId: ids.B, token: ids.B, anonymous: false }), link: async () => {}, warn: () => {} });
hashed.forEach(walk_id => second.track("walk_started", { walk_session: uuid(), walk_id, source_kind: "custom", origin: "saved" }));
await second.flush();
ok("M4: 900 hash walk ids, each a walk_started through the real log_events, all come back inserted",
  second.queued().length === 0 && m4.reduce((n, r) => n + r.inserted, 0) === 900 && m4.every(r => r.invalid === 0), JSON.stringify({ left: second.queued().length, m4: m4.slice(0, 2) }));
ok("bostonDay on the device is the database's Boston day", bostonDay() === (await db.query(`select (now() at time zone 'America/New_York')::date::text d`)).rows[0].d);
