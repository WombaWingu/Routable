import assert from "node:assert/strict";
import test from "node:test";
import { answered, deleteSavedOuting } from "./save-outing.mjs";

// The caller's own activities (RLS already limits a delete to them): a delete removes every row its filters match.
function activities(rows, user = { id: "me", is_anonymous: false }) {
  const requests = [];
  const client = {
    auth: { getSession: async () => ({ data: { session: user && { user } }, error: null }) },
    from: table => ({
      delete: () => {
        const filters = [];
        const query = {
          eq: (column, value) => { filters.push([column, value]); return query; },
          then: (resolve, reject) => {
            requests.push({ table, filters });
            const left = rows.filter(row => !filters.every(([column, value]) => row[column] === value));
            rows.splice(0, rows.length, ...left);
            return Promise.resolve({ error: null }).then(resolve, reject);
          },
        };
        return query;
      },
    }),
  };
  return { client, rows, requests };
}
const planned = { id: "p1", name: "Harbor loop", status: "planned" };
const logged = { id: "c1", name: "Harbor loop", status: "completed" }; // a walk you logged, with photos and shares under it

test("deleting a saved walk never deletes a finished walk with the same title", async () => {
  const { client, rows } = activities([{ ...planned }, { ...logged }]);
  await deleteSavedOuting(client, { id: "custom:1", title: "Harbor loop", outingId: "p1" });
  assert.deepEqual(rows.map(row => row.id), ["c1"]);
});

test("a walk saved before its id was kept is found among saved (planned) rows only", async () => {
  const { client, rows } = activities([{ ...planned }, { ...logged }]);
  await deleteSavedOuting(client, { id: "custom:1", title: "Harbor loop" });
  assert.deepEqual(rows.map(row => row.id), ["c1"]);
});

test("a guest's saved walk is deleted too, so saving that name again works", async () => {
  const { client, rows } = activities([{ ...planned }], { id: "guest-1", is_anonymous: true });
  await deleteSavedOuting(client, { id: "custom:1", title: "Harbor loop", outingId: "p1" });
  assert.deepEqual(rows, []);
});

test("with no session nothing online can be this walk's, so nothing is asked", async () => {
  const { client, requests } = activities([{ ...planned }], null);
  await deleteSavedOuting(client, { id: "custom:1", title: "Harbor loop", outingId: "p1" });
  assert.equal(requests.length, 0);
});

// supabase-js answers "no session" too when it couldn't reach the sign-in service to renew one that ran out: the row is still
// there and still this guest's. Only a session the server has refused is gone for good.
test("a session that can't be renewed for want of an answer isn't no session: the delete fails", async () => {
  const { client, requests } = activities([{ ...planned }], null);
  const walk = { id: "custom:1", title: "Harbor loop", outingId: "p1" };
  client.auth.getSession = async () => ({ data: { session: null }, error: Object.assign(new Error("Load failed"), { name: "AuthRetryableFetchError" }) });
  await assert.rejects(deleteSavedOuting(client, walk), /Load failed/);
  client.auth.getSession = () => new Promise(() => {}); // it goes on trying for up to 30 s
  await assert.rejects(deleteSavedOuting(client, walk, 5), /No answer/);
  client.auth.getSession = async () => ({ data: { session: null }, error: Object.assign(new Error("Invalid Refresh Token"), { name: "AuthApiError" }) });
  await deleteSavedOuting(client, walk);
  assert.equal(requests.length, 0);
});

test("a friend's walk saved for later never had a row, so a saved walk of yours with its title stays", async () => {
  const { client, rows, requests } = activities([{ ...planned }]);
  await deleteSavedOuting(client, { id: "saved:share-1", title: "Harbor loop" });
  assert.equal(rows.length, 1);
  assert.equal(requests.length, 0);
});

// M1 (review 2026-12-19): a walk that was never saved online must never delete anything on the server.
const placed = (...ids) => ids.map(id => ({ id: `google:${id}`, placeId: id, name: id }));
const savedOnline = { id: "act-A", name: "My walk", status: "planned" };

test("a walk with a stop that isn't a Google place was never saved online, so deleting it sends nothing", async () => {
  const { client, rows, requests } = activities([{ ...savedOnline }], { id: "guest-1", is_anonymous: true });
  const deviceOnly = { id: "custom:1797700099999", title: "My walk", stops: [{ id: "pin-1", placeId: null, name: "Dropped pin" }, ...placed("c")] };
  await deleteSavedOuting(client, deviceOnly);
  assert.deepEqual(rows.map(row => row.id), ["act-A"]);
  assert.equal(requests.length, 0);
});

test("a walk kept on this device only since ids are kept (outingId: null) sends nothing, even with every stop a place", async () => {
  const { client, rows, requests } = activities([{ ...savedOnline }]);
  await deleteSavedOuting(client, { id: "custom:1797700099999", title: "My walk", outingId: null, stops: placed("a", "b") });
  assert.deepEqual(rows.map(row => row.id), ["act-A"]);
  assert.equal(requests.length, 0);
});

test("a walk saved online before ids were kept (no outingId at all, every stop a place) still goes by title", async () => {
  const { client, rows } = activities([{ ...savedOnline }, { ...logged, name: "My walk" }]);
  await deleteSavedOuting(client, { id: "custom:1765000000000", title: "My walk", stops: placed("a", "b") });
  assert.deepEqual(rows.map(row => row.id), ["c1"]);
});

test("a save that never answers stops being waited for; one that answers or is refused is passed on", async () => {
  await assert.rejects(answered(new Promise(() => {}), 5), /No answer/);
  assert.equal(await answered(Promise.resolve("row-1"), 1000), "row-1");
  assert.equal(await answered("row-1", 1000), "row-1");
  await assert.rejects(answered(Promise.reject(Object.assign(new Error("Taken."), { code: "name_taken" })), 1000), { code: "name_taken" });
});
