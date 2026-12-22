// An in-memory Supabase for e2e (adapted from the 2026-12-19 review's fakesb.mjs): auth, PostgREST and Storage,
// answered on the page, after e2e/test.mjs blocks Supabase, so these answers win. Nothing leaves the machine: every
// request to the fake project is fulfilled here and its websockets are closed. It models only what the specs need:
// eq/in filters, RLS as "your own rows", and activities_user_name_unique (one planned or active walk per name).
import { FAKE_SUPABASE_URL, SUPABASE } from "./test.mjs";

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
    if (path.startsWith("/rest/v1/rpc/")) {
      const name = path.slice("/rest/v1/rpc/".length);
      if (name === "shared_walks" && !rpcs[name]) return json(200, (db.walk_shares ?? []).map(asSharedWalk)); // the Feed, with social on
      if (name === "share_talk" && !rpcs[name]) return json(200, []); // no comments yet
      return json(200, rpcs[name] ? rpcs[name](JSON.parse(request.postData() || "{}")) : null);
    }
    const table = path.replace("/rest/v1/", "");
    if (!db[table]) return method === "GET" ? (single ? json(406, { code: "PGRST116" }) : json(200, [])) : json(method === "POST" ? 201 : 204);
    const filters = filtersOf(url);
    const mine = row => !("user_id" in row) || row.user_id === me?.id;
    if (method === "GET") {
      const rows = db[table].filter(row => mine(row) && matches(row, filters));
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
  const asked = page.waitForRequest(/\/rest\/v1\/profile_state/);
  await page.goto("/");
  await asked;
}
