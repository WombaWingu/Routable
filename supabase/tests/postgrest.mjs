// The device's side of the SQL tests: this browser's storage in memory, and a PostgREST stand-in over PGlite's real
// functions and policies (shared by sync-contract.test.mjs and saved.test.mjs).
export function memoryStorage() {
  const m = new Map();
  return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

export function postgrestOver(db) {
// ---- a PostgREST stand-in: one transaction per request, the role and the JWT's claims as PostgREST sets them -------------
// session: { user, anonymous } — anonymous is the token's claim, which stays stale until the session is refreshed.
async function asSession(session, sql, params) {
  const claims = session.user ? { sub: session.user, role: "authenticated", is_anonymous: session.anonymous } : { role: "anon" };
  await db.exec("begin");
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await db.exec(`set local role ${session.user ? "authenticated" : "anon"}`);
    const r = await db.query(sql, params);
    await db.exec("commit");
    return r;
  } catch (e) { await db.exec("rollback"); throw e; }
}
const CAST = { events: "jsonb", items: "jsonb", seen_reset: "bigint", p_install: "uuid", p_token: "text", p_walks: "uuid[]", p_saved: "boolean" };
const SETOF = new Set(["put_profile_items"]);
const plain = v => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? Number(x) : x)));
function postgrest(session) {
  const client = { session, log: [], before: null, drop: null };
  async function run(what, sql, params, shape) {
    await client.before?.(what);
    let r;
    try { r = await asSession(session, sql, params); } catch (e) {
      client.log.push({ what, error: e.message });
      return { data: null, error: { message: e.message, code: e.code }, status: e.code === "42501" ? 403 : 400 };
    }
    const data = shape(plain(r.rows));
    client.log.push({ what, outcomes: what === "put_profile_items" ? data.map(x => x.outcome) : undefined });
    if (client.drop === what) { client.drop = null; return { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 }; }   // it ran; the answer was lost
    return { data, error: null, status: 200 };
  }
  client.rpc = (name, args = {}) => {
    const keys = Object.keys(args);
    const params = keys.map(k => (args[k] == null ? null : CAST[k] === "jsonb" ? JSON.stringify(args[k]) : CAST[k] === "uuid[]" ? `{${args[k].join(",")}}` : args[k]));
    const call = `public.${name}(${keys.map((k, i) => `${k} => $${i + 1}::${CAST[k]}`).join(", ")})`;
    // like supabase-js: a builder that runs when awaited and has only then (P5-1)
    return { then: (res, rej) => run(name, SETOF.has(name) ? `select * from ${call}` : `select ${call} as r`, params, rows => (SETOF.has(name) ? rows : rows[0]?.r ?? null)).then(res, rej) };
  };
  client.from = table => {
    const q = { where: [], params: [], order: "", limit: "" };
    const b = {
      select: cols => ((q.cols = cols), b),
      eq: (c, v) => (q.params.push(v), q.where.push(`${c} = $${q.params.length}`), b),
      gt: (c, v) => (q.params.push(v), q.where.push(`${c} > $${q.params.length}`), b),
      order: (c, { ascending = true } = {}) => ((q.order = ` order by ${c} ${ascending ? "asc" : "desc"}`), b),
      limit: n => ((q.limit = ` limit ${Number(n)}`), b),
      maybeSingle: () => ((q.single = true), b),
      upsert: (rows, { onConflict, ignoreDuplicates }) => ((q.upsert = { rows, onConflict, ignoreDuplicates }), b),
      then(resolve, reject) {
        if (q.upsert) {
          const cols = Object.keys(q.upsert.rows[0]).join(", ");
          if (!q.upsert.ignoreDuplicates) throw new Error("the device only upserts with ignoreDuplicates");
          return run(table, `insert into public.${table} (${cols}) select ${cols} from jsonb_populate_recordset(null::public.${table}, $1::jsonb)
            on conflict (${q.upsert.onConflict}) do nothing`, [JSON.stringify(q.upsert.rows)], () => null).then(resolve, reject);
        }
        const where = q.where.length ? ` where ${q.where.join(" and ")}` : "";
        return run(table, `select ${q.cols} from public.${table}${where}${q.order}${q.limit}`, q.params, rows => (q.single ? rows[0] ?? null : rows)).then(resolve, reject);
      },
    };
    return b;
  };
  // Storage's API answers with { data, error } and an error's statusCode; the rows and who may touch them are the real policies
  client.storage = { from: bucket => ({
    remove: paths => run("storage.remove",
      `delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name`, [bucket, `{${paths.map(p => `"${p}"`).join(",")}}`], rows => rows),
    upload: async (path, body, { upsert = false } = {}) => {
      const there = await db.query("select 1 from storage.objects where bucket_id = $1 and name = $2", [bucket, path]);
      if (there.rows.length && !upsert) return { data: null, error: { message: "The resource already exists", statusCode: "409" } };
      const { error, status } = await run("storage.upload", "insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3)", [bucket, path, JSON.stringify({ size: body.size })], () => ({ path }));
      return { data: error ? null : { path }, error: error && { ...error, statusCode: String(status) } };
    },
    download: async path => {
      const { data, error } = await run("storage.read", "select name from storage.objects where bucket_id = $1 and name = $2", [bucket, path], rows => rows);
      return data?.length ? { data: new Blob([path]), error: null } : { data: null, error: error ?? { message: "Object not found", statusCode: "404" } };
    },
    createSignedUrls: async paths => {
      const { data, error } = await run("storage.sign", "select name from storage.objects where bucket_id = $1 and name = any($2::text[])", [bucket, `{${paths.map(p => `"${p}"`).join(",")}}`], rows => rows.map(r => r.name));
      return { data: data && paths.map(path => data.includes(path) ? { path, signedUrl: `https://signed.test/${path}`, error: null } : { path, signedUrl: null, error: "Either the object does not exist or you do not have access to it" }), error };
    },
  }) };
  return client;
}
return { postgrest, asSession };
}
