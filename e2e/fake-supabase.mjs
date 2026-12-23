// An in-memory Supabase for e2e (adapted from the 2026-12-19 review's fakesb.mjs): auth, PostgREST and Storage,
// answered on the page, after e2e/test.mjs blocks Supabase, so these answers win. Nothing leaves the machine: every
// request to the fake project is fulfilled here and its websockets are closed. It models only what the specs need:
// eq/in filters, RLS as "your own rows", and activities_user_name_unique (one planned or active walk per name).
import { buildView } from "../lib/items.mjs";
import { FAKE_SUPABASE_URL, ITEMS, SUPABASE } from "./test.mjs";

/** Requests for what an account keeps, on either build: one row, or one record per walk (E2E_ITEM_SYNC=on). */
export const PROFILE_URL = ITEMS ? /\/rest\/v1\/(profile_state|profile_items|rpc\/put_profile_items)/ : /\/rest\/v1\/profile_state/;
export const asksForProfile = entry => entry.method === "GET" && entry.path === (ITEMS ? "/rest/v1/profile_items" : "/rest/v1/profile_state");
export const savesProfile = entry => entry.method === "POST" && entry.path === (ITEMS ? "/rest/v1/rpc/put_profile_items" : "/rest/v1/profile_state");

/** For page.route: the account can't be reached. Saving one record per walk, a request that never gets out means no signal, and
 *  the app says it goes up when there is one (sync spec §5.5); there, it's a server that says it's busy, which supabase-js asks four times before the app counts one failure. */
export const cantReach = route => ITEMS ? route.fulfill({ status: 503, contentType: "application/json", body: "{}" }) : route.abort("internetdisconnected");

/** Where supabase-js keeps the session for the fake project, to start a page signed in. */
export const authKey = `sb-${new URL(FAKE_SUPABASE_URL).hostname.split(".")[0]}-auth-token`;

const b64u = value => Buffer.from(JSON.stringify(value)).toString("base64url");
export function sessionFor(user) {
  const exp = Math.floor(Date.now() / 1000) + 9 * 86_400; // past the page's pinned clock, up to a week ahead (e2e/test.mjs)
  const token = `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({ sub: user.id, role: "authenticated", aud: "authenticated", exp, is_anonymous: user.is_anonymous })}.ZmFrZQ`;
  return { access_token: token, token_type: "bearer", expires_in: 9 * 86_400, expires_at: exp, refresh_token: `refresh-${user.id}`, user };
}
export const fakeUser = (id, anonymous = false) => ({ id, aud: "authenticated", role: "authenticated", is_anonymous: anonymous,
  email: anonymous ? null : `${id}@example.test`, app_metadata: { provider: anonymous ? "anonymous" : "email" }, user_metadata: {},
  created_at: "2026-12-01T00:00:00Z" });

function filtersOf(url) {
  const filters = [];
  for (const [column, value] of url.searchParams) {
    const match = /^(eq|in)\.(.*)$/s.exec(value);
    if (match) filters.push([column, match[1], match[1] === "in" ? match[2].replace(/^\(|\)$/g, "").split(",").map(item => item.replace(/^"|"$/g, "")) : match[2]]);
  }
  return filters;
}
const matches = (row, filters) => filters.every(([column, op, value]) => op === "eq" ? String(row[column]) === value : value.includes(String(row[column])));
const nameTaken = (rows, row) => row.status !== "completed" && rows.some(other => other.user_id === row.user_id && other.status !== "completed"
  && other.name?.trim().toLowerCase() === row.name?.trim().toLowerCase());

/** A walk_shares row as shared_walks() returns it. */
export const asSharedWalk = ({ created_at, owner_profile, ...row }) => ({ caption: null, audience: null, photo_path: null, friend: true, reactions: 0, reacted: false, comments: 0, held: false,
  ...row, at: created_at, avatar_path: null, ...owner_profile });

/** { db, log, flags }: flags.failRest aborts every write to /rest/v1, as a dropped connection would; flags.sessionOver refuses
 *  to refresh a session, as after a password change; flags.authDown drops the request instead. */
export async function fakeSupabase(page, { account = null, rpcs = {} } = {}) {
  const db = { activities: [], activity_stops: [], activity_photos: [], places: [], profiles: [], profile_state: [] };
  // One record per walk: put_profile_items, profile_items and reset_walk_history as their migration answers them (the real
  // SQL is tested in supabase/tests and *.items.spec.mjs). What an account's records add up to is written back to its
  // db.profile_state row, so a spec looks in one place on either build; the app is only ever shown the row it had before.
  const items = [];
  let version = 0;
  const itemOf = key => items.find(item => item.user_id === me?.id && item.key === key);
  const write = (key, value, deleted) => { // a changed row is the newest again
    const old = itemOf(key), row = { user_id: me?.id, key, value, deleted, version: ++version, updated_at: new Date().toISOString() };
    if (old) items.splice(items.indexOf(old), 1);
    items.push(row);
    const mine = items.filter(item => item.user_id === me?.id && item.key !== "reset:all"), state = db.profile_state.find(item => item.user_id === me?.id);
    const data = { ...buildView(mine), removed: mine.filter(item => item.deleted).map(item => item.key.replace(/^(walk|custom|event):/, "")) };
    if (state) Object.assign(state, { before: "before" in state ? state.before : state.data, data });
    else db.profile_state.push({ user_id: me?.id, before: null, data });
    return row;
  };
  const records = {
    put_profile_items: ({ items: sent, seen_reset }) => {
      const reset = itemOf("reset:all")?.version ?? 0, server_now = new Date().toISOString();
      if (reset > (seen_reset ?? 0)) return [{ item_key: "reset:all", outcome: "reset", item_version: reset, item_deleted: true, item_value: null, server_now }];
      return sent.map(({ key, value, deleted, base }) => {
        const there = itemOf(key), lands = base == null ? !there : there?.version === base;
        const row = lands ? write(key, deleted ? null : value, Boolean(deleted)) : there;
        return { item_key: key, outcome: lands ? "applied" : there ? "conflict" : "missing", item_version: row?.version ?? null, item_deleted: row?.deleted ?? null,
          item_value: lands ? null : row?.value ?? null, server_now };
      });
    },
    reset_walk_history: () => {
      for (const item of items.filter(item => item.user_id === me?.id && !item.key.startsWith("setting:"))) items.splice(items.indexOf(item), 1);
      for (const table of ["activities", "profile_state"]) db[table] = db[table].filter(row => row.user_id !== me?.id);
      return write("reset:all", {}, false).version;
    },
  };
  const log = [];
  const flags = { failRest: false, sessionOver: false, authDown: false };
  let me = account;
  let n = 0;
  await page.routeWebSocket(SUPABASE, ws => ws.close());
  await page.route(SUPABASE, async route => {
    const request = route.request();
    const url = new URL(request.url());
    const { pathname: path } = url;
    const method = request.method();
    const single = (request.headers().accept ?? "").includes("vnd.pgrst.object");
    const entry = { method, path, query: decodeURIComponent(url.search) };
    log.push(entry);
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: body === undefined ? "" : JSON.stringify(body) });
    if (path === "/auth/v1/signup" && method === "POST") { me = fakeUser(`guest-${++n}`, true); return json(200, sessionFor(me)); }
    if (path === "/auth/v1/user") return me ? json(200, me) : json(401, { msg: "no user" });
    if (path === "/auth/v1/token" && flags.authDown) return route.abort("internetdisconnected");
    if (path === "/auth/v1/token" && flags.sessionOver && url.searchParams.get("grant_type") === "refresh_token") return json(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" });
    if (path === "/auth/v1/token") return me ? json(200, sessionFor(me)) : json(400, { error: "invalid_grant" });
    if (path.startsWith("/auth/v1/")) return json(204);
    if (path.startsWith("/storage/v1/")) return json(200, method === "POST" && !path.includes("/object/list/") ? { Key: path } : []);
    if (flags.failRest && path.startsWith("/rest/v1/") && method !== "GET") return route.abort("internetdisconnected");
    if (ITEMS && !me?.is_anonymous && /profile_items|reset_walk_history/.test(path) && !/^Bearer [\w-]+\./.test(request.headers().authorization ?? "")) {
      return json(401, { code: "42501", message: "permission denied" }); // no session: only the project's own key
    }
    if (path.startsWith("/rest/v1/rpc/")) {
      const name = path.slice("/rest/v1/rpc/".length);
      if (name === "shared_walks" && !rpcs[name]) return json(200, (db.walk_shares ?? []).map(asSharedWalk)); // the Feed, with social on
      if (name === "share_talk" && !rpcs[name]) return json(200, []); // no comments yet
      const answer = rpcs[name] ?? (ITEMS ? records[name] : null);
      return json(200, answer ? answer(JSON.parse(request.postData() || "{}")) : null);
    }
    if (ITEMS && path === "/rest/v1/profile_items") {
      const after = Number(/^gt\.(\d+)$/.exec(url.searchParams.get("version") ?? "")?.[1] ?? 0);
      return json(200, items.filter(item => item.user_id === me?.id && item.version > after).slice(0, Number(url.searchParams.get("limit") ?? 1000)));
    }
    const table = path.replace("/rest/v1/", "");
    if (!db[table]) return method === "GET" ? (single ? json(406, { code: "PGRST116" }) : json(200, [])) : json(method === "POST" ? 201 : 204);
    const filters = filtersOf(url);
    const mine = row => !("user_id" in row) || row.user_id === me?.id;
    if (method === "GET") {
      const rows = db[table].filter(row => mine(row) && matches(row, filters)).flatMap(row => !("before" in row) ? row : row.before ? { ...row, data: row.before } : []);
      return single ? (rows[0] ? json(200, rows[0]) : json(406, { code: "PGRST116" })) : json(200, rows);
    }
    if (method === "POST") {
      const body = [JSON.parse(request.postData() || "[]")].flat();
      const made = body.map(row => ({ id: row.id ?? `${table}-${++n}`, ...(table === "activities" ? { user_id: me?.id, status: "planned" } : {}), ...row }));
      if (table === "activities" && made.some(row => nameTaken(db.activities, row))) {
        return json(409, { code: "23505", message: "duplicate key value violates unique constraint \"activities_user_name_unique\"" });
      }
      // an upsert (Prefer: resolution=…) on a table keyed by user_id updates that row, as Postgres does (T3)
      const upsert = /resolution=(merge|ignore)-duplicates/.exec(request.headers().prefer ?? "")?.[1];
      if (table === "places") made.forEach(row => { if (!db.places.some(place => place.google_place_id === row.google_place_id)) db.places.push(row); });
      else if (upsert && table === "profile_state") made.forEach(row => {
        const old = db[table].findIndex(other => other.user_id === row.user_id);
        if (old < 0) db[table].push(row);
        else if (upsert === "merge") db[table][old] = { ...db[table][old], ...row, id: db[table][old].id };
      });
      else db[table].push(...made);
      entry.inserted = made.map(row => row.id);
      return /return=representation/.test(request.headers().prefer ?? "") ? json(201, single ? made[0] : made) : json(201);
    }
    if (method === "DELETE") {
      const gone = db[table].filter(row => mine(row) && matches(row, filters));
      db[table] = db[table].filter(row => !gone.includes(row));
      entry.deleted = gone.map(row => row.id);
      return json(204);
    }
    return json(204);
  });
  return { db, log, flags };
}

/**
 * Opens the app signed in, and waits until the page is the account's (it asks for the account's history): app/page.jsx
 * starts the page again once the session is read, and a tap before that goes with the old one.
 */
export async function openAsAccount(page) {
  const asked = page.waitForRequest(PROFILE_URL);
  await page.goto("/");
  await asked;
}
