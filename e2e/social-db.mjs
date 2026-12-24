// The social features against the real migrations: one Postgres in this process (PGlite, supabase/tests/pglite.mjs),
// answered to each page as that page's own account, the way PostgREST would. So what a stranger, a friend or a removed
// person gets on screen is what row level security gives them, not what a mock was told to say. Live changes
// (websockets) aren't modelled: pages fall back to asking again.
import { readFileSync } from "node:fs";
import { authKey, fakeUser, sessionFor } from "./fake-supabase.mjs";
import { SUPABASE } from "./test.mjs";
import { actor, boot } from "../supabase/tests/pglite.mjs";

const embeds = { // the joined selects the app makes, by table
  friendships: ", (select to_jsonb(p) from public.profiles p where p.id = t.requester) as requester_profile, (select to_jsonb(p) from public.profiles p where p.id = t.addressee) as addressee_profile",
  lobby_members: ", (select to_jsonb(l) from public.lobbies l where l.id = t.lobby_id) as lobby",
};
const OPS = { eq: "=", lt: "<", gt: ">" };
const NOT_FILTERS = ["select", "order", "limit", "on_conflict", "columns"];
const ident = name => { if (!/^[a-z_]+$/.test(name)) throw new Error(`column ${name}`); return `"${name}"`; };

function where(params, args) {
  const parts = [];
  const add = value => { args.push(value); return `$${args.length}`; };
  for (const [key, value] of params) {
    if (NOT_FILTERS.includes(key)) continue;
    if (key === "or") { // or=(and(requester.eq.x,addressee.eq.y),and(…))
      const either = [...value.matchAll(/and\(([^)]*)\)/g)].map(([, inner]) => inner.split(",").map(part => {
        const [column, , wanted] = part.split(".");
        return `t.${ident(column)}::text = ${add(wanted)}`;
      }).join(" and "));
      parts.push(`(${either.map(part => `(${part})`).join(" or ")})`);
      continue;
    }
    const [, op, wanted] = /^(eq|lt|gt|in)\.(.*)$/s.exec(value) ?? [];
    if (!op) throw new Error(`filter ${key}=${value}`);
    if (op === "in") parts.push(`t.${ident(key)}::text = any(${add(wanted.replace(/^\(|\)$/g, "").split(",").map(item => item.replace(/^"|"$/g, "")))}::text[])`);
    else parts.push(`t.${ident(key)}${op === "eq" ? "::text" : ""} ${OPS[op]} ${add(wanted)}`);
  }
  return parts.length ? ` where ${parts.join(" and ")}` : "";
}

const GUEST = "00000000-0000-4000-9000-";
let guests = 0;
/** Whose request it is, by the session it carries. */
const tokenOf = request => { try { return JSON.parse(Buffer.from(request.headers().authorization.split(".")[1], "base64url")).sub ?? null; } catch { return null; } };
const PHOTO = readFileSync(new URL("../public/profile-avatars/swan-boats.png", import.meta.url)); // any picture: what's tested is who gets it

export async function socialDb({ community = true } = {}) {
  const db = await boot(), as = actor(db);
  if (community) await db.query("update private.app_switches set is_on = true where name = 'community'");
  const columns = await db.query("select table_name || '.' || column_name as key, udt_name from information_schema.columns where table_schema = 'public'");
  const types = new Map(columns.rows.map(row => [row.key, row.udt_name]));
  const cast = (table, column, n) => `$${n}::${types.get(`${table}.${column}`) ?? "text"}`;
  const own = await db.query("select t.relname as name, a.attname as key from pg_index i join pg_class t on t.oid = i.indrelid join pg_attribute a on a.attrelid = t.oid and a.attnum = any(i.indkey) where i.indisprimary and t.relnamespace = 'public'::regnamespace");
  const keysOf = table => own.rows.filter(row => row.name === table).map(row => row.key);
  const plain = value => value !== null && typeof value === "object" ? JSON.stringify(value) : value;

  async function person(id, name, username) {
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [id, `${username}@example.invalid`, JSON.stringify({ username, display_name: name })]);
    return id;
  }
  const friends = (a, b) => db.query("insert into public.friendships (requester, addressee, status) values ($1, $2, 'accepted')", [a, b]);
  const share = async (who, { title, area, stops, audience = "friends", caption = null, minutes = 45 }) => (await as(who,
    "insert into public.walk_shares (source_key, title, area, stops, minutes, audience, caption) values ($1, $2, $3, $4, $5, $6, $7) returning id",
    [crypto.randomUUID(), title, area, JSON.stringify(stops), minutes, audience, caption])).rows[0].id;

  /** Puts one photo on a share, as setSharePhoto does. */
  async function photograph(who, shareId) {
    const name = `${who}/${shareId}/${crypto.randomUUID()}.jpg`;
    await db.query("insert into storage.objects (bucket_id, name) values ('share-photos', $1)", [name]);
    await as(who, "update public.walk_shares set photo_path = $1 where id = $2", [name, shareId]);
  }

  async function rpc(id, name, body) {
    const given = Object.entries(body ?? {});
    const known = (await db.query("select proretset from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace", [name])).rows[0];
    if (!known) return [404, { code: "PGRST202", message: `Could not find the function public.${name} in the schema cache` }];
    const params = given.map(([key], i) => `${ident(key)} => $${i + 1}`).join(", ");
    const { rows } = await as(id, `select to_jsonb(r) as r from public.${ident(name)}(${params}) r`, given.map(([, value]) => plain(value)));
    return [200, known.proretset ? rows.map(row => row.r) : rows[0]?.r ?? null];
  }

  async function rest(id, name, { method, params, body, single, prefer }) {
    const table = `public.${ident(name)}`, args = [];
    const back = prefer.includes("return=representation") ? " returning *" : "";
    if (method === "GET") {
      const [by, way] = params.get("order")?.split(".") ?? [];
      const order = by ? ` order by t.${ident(by)} ${way === "desc" ? "desc" : "asc"}` : "";
      const { rows } = await as(id, `select to_jsonb(q) as row from (select t.*${embeds[name] ?? ""} from ${table} t${where(params, args)}${order} limit ${Number(params.get("limit")) || 1000}) q`, args);
      if (!single) return [200, rows.map(item => item.row)];
      return rows[0] ? [200, rows[0].row] : [406, { code: "PGRST116", message: "0 rows" }];
    }
    if (method === "POST") {
      const made = [], conflict = params.get("on_conflict")?.split(",") ?? keysOf(name); // unnamed: the table's own key, as Supabase does it
      for (const row of [body].flat()) {
        const keys = Object.keys(row);
        const merge = prefer.includes("resolution=merge") ? `do update set ${keys.map(key => `${ident(key)} = excluded.${ident(key)}`)}` : "do nothing";
        const upsert = conflict.length && prefer.includes("resolution=") ? ` on conflict (${conflict.map(ident)}) ${merge}` : "";
        const { rows } = await as(id, `insert into ${table} (${keys.map(ident)}) values (${keys.map((key, i) => cast(name, key, i + 1))})${upsert}${back}`, keys.map(key => plain(row[key])));
        made.push(...rows);
      }
      return [201, back ? (single ? made[0] : made) : undefined];
    }
    if (method === "PATCH") {
      const sets = Object.entries(body).map(([key, value]) => { args.push(plain(value)); return `${ident(key)} = ${cast(name, key, args.length)}`; });
      const { rows } = await as(id, `update ${table} t set ${sets}${where(params, args)}${back}`, args);
      return [200, back ? (single ? rows[0] : rows) : []];
    }
    if (method === "DELETE") {
      const filter = where(params, args);
      if (!filter) return [400, { code: "21000", message: "DELETE requires a WHERE clause" }]; // as Supabase answers it
      const { rows } = await as(id, `delete from ${table} t${filter}${back}`, args);
      return [back ? 200 : 204, back ? rows : undefined];
    }
    return [405, null];
  }

  /** Answer this page's requests as `id`. flags.offline: every request drops, as with no signal. flags.failWrites: only changes do.
   *  flags.lateAnswer: the change is made at once and its answer comes that many ms later.
   *  guest: nobody is signed in. The first save makes a guest id, as the app does; signing up or in makes them `id`. */
  async function open(page, account, { guest = false } = {}) {
    let id = guest ? null : account;
    const log = [], sent = [], flags = { offline: false, slow: 0, failWrites: false, lateAnswer: 0 };
    if (!guest) await page.addInitScript(([key, session]) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem(key, session);
    }, [authKey, JSON.stringify(sessionFor(fakeUser(id)))]);
    await page.routeWebSocket(SUPABASE, ws => ws.close());
    await page.route(SUPABASE, async route => {
      const request = route.request(), url = new URL(request.url()), path = url.pathname, method = request.method();
      const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: body === undefined ? "" : JSON.stringify(body) });
      if (flags.offline || (flags.failWrites && method !== "GET" && path.startsWith("/rest/"))) return route.abort("internetdisconnected");
      if (flags.slow) await new Promise(done => setTimeout(done, flags.slow));
      const from = tokenOf(request), anonymous = who => who.startsWith(GUEST);
      if (path === "/auth/v1/signup") {
        if (JSON.parse(request.postData() || "{}").email) id = account;
        else await db.query("insert into auth.users (id, is_anonymous) values ($1, true)", [id = `${GUEST}${String(++guests).padStart(12, "0")}`]);
        return json(200, sessionFor(fakeUser(id, anonymous(id))));
      }
      if (path === "/auth/v1/user") return json(200, fakeUser(from ?? id, anonymous(from ?? id)));
      if (path === "/auth/v1/token") {
        if (url.searchParams.get("grant_type") === "password") id = account;
        return json(200, sessionFor(fakeUser(id, anonymous(id))));
      }
      if (path.startsWith("/auth/v1/")) return json(204);
      if (path.startsWith("/storage/v1/object/sign/") && method === "GET") return route.fulfill({ contentType: "image/png", body: PHOTO });
      if (path.startsWith("/storage/v1/object/sign/") && method === "POST") { // a link only for the files this account may read
        const bucket = path.split("/").at(-1), { paths } = JSON.parse(request.postData());
        const { rows } = await as(id, "select name from storage.objects where bucket_id = $1 and name = any($2)", [bucket, paths]);
        const may = new Set(rows.map(row => row.name));
        return json(200, paths.map(name => may.has(name) ? { path: name, signedURL: `/object/sign/${bucket}/${name}?token=t`, error: null } : { path: name, signedURL: null, error: "Either the object does not exist or you do not have access to it" }));
      }
      if (path.startsWith("/storage/v1/object/activity-photos")) { // the files behind photos kept in the account
        const name = decodeURIComponent(path.slice("/storage/v1/object/activity-photos/".length));
        try {
          if (method === "GET") return (await as(id, "select 1 from storage.objects where bucket_id = 'activity-photos' and name = $1", [name])).rows.length ? route.fulfill({ contentType: "image/png", body: PHOTO }) : json(400, { statusCode: "404", error: "not_found", message: "Object not found" });
          if (method === "DELETE") {
            const { prefixes } = JSON.parse(request.postData());
            return json(200, (await as(id, "delete from storage.objects where bucket_id = 'activity-photos' and name = any($1) returning name", [prefixes])).rows);
          }
          if ((await db.query("select 1 from storage.objects where bucket_id = 'activity-photos' and name = $1", [name])).rows.length) return json(400, { statusCode: "409", error: "Duplicate", message: "The resource already exists" });
          await as(id, "insert into storage.objects (bucket_id, name) values ('activity-photos', $1)", [name]);
          sent.push({ name, body: request.postDataBuffer() });
          return json(200, { Key: `activity-photos/${name}` });
        } catch (error) { return json(400, { statusCode: "403", error: "Unauthorized", message: error.message }); }
      }
      if (path.startsWith("/storage/v1/")) return json(200, []);
      const asked = from ?? id; // a guest's own token, while their walks move to the account
      const body = JSON.parse(request.postData() || "null"), name = path.replace(/^\/rest\/v1\/(rpc\/)?/, "");
      log.push({ method, path, body });
      try {
        const single = (request.headers().accept ?? "").includes("vnd.pgrst.object"), prefer = request.headers().prefer ?? "";
        const [status, answer] = path.startsWith("/rest/v1/rpc/") ? await rpc(asked, name, body) : await rest(asked, name, { method, params: url.searchParams, body, single, prefer });
        if (flags.lateAnswer && method !== "GET") await new Promise(done => setTimeout(done, flags.lateAnswer));
        return await json(status, answer).catch(() => {}); // the page may have gone while it waited
      } catch (error) {
        return json({ 42501: 403, 23505: 409 }[error.code] ?? 400, { code: error.code, message: error.message });
      }
    });
    return { log, flags, sent };
  }
  return { db, as, person, friends, share, photograph, open };
}
