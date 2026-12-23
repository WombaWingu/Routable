// A real Postgres 17.12 (embedded-postgres; no network at run time) in a temporary folder on a free port of this machine.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const freePort = () => new Promise((resolve, reject) => {
  const s = createServer().once("error", reject).listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

export async function localPostgres() {
  const dir = await mkdtemp(join(tmpdir(), "routable-pg17-")), password = randomBytes(12).toString("hex"), port = await freePort(), conns = [];
  const server = new EmbeddedPostgres({ databaseDir: join(dir, "data"), port, password, persistent: false,
    initdbFlags: ["--encoding=UTF8", "--no-locale"],
    postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", `unix_socket_directories=${dir}`],
    onLog: () => {}, onError: () => {} });
  async function connect() {
    const c = new pg.Client({ host: "127.0.0.1", port, user: "postgres", password, database: "postgres" });
    c.on("error", () => {});
    await c.connect();
    conns.push(c);
    return c;
  }
  /** Open transactions end with their connections, then the server stops and its folder goes. */
  async function stop() {
    await Promise.all(conns.map(c => c.end().catch(() => {})));
    await server.stop().catch(() => {});
    await rm(dir, { recursive: true, force: true });
  }
  try {
    await server.initialise();
    await server.start();
    const { rows: [{ server_version: version }] } = await (await connect()).query("show server_version");
    assert.match(version, /^17\.12/);
  } catch (error) { await stop(); throw error; }
  return { connect, stop };
}
