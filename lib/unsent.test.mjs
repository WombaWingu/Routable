import test from "node:test";
import assert from "node:assert/strict";
import { dropItem, keep, keepDraft, keepItem, kept, keptOf, sendWords } from "./unsent.mjs";

const store = new Map();
globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) };
const item = (id, minutesAgo = 0) => ({ id, body: id, created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString() });

test("half a message and unsent ones are kept per walk and per account", () => {
  keepDraft("talk", "L", "ana", "Ten by the"); keepItem("talk", "L", "ana", item("m1"));
  assert.equal(kept("talk", "L", "ana").draft, "Ten by the");
  assert.equal(kept("talk", "L", "ben"), null);
  assert.deepEqual(keptOf("talk", "ben"), []);
  keepDraft("talk", "L", "ana", ""); dropItem("talk", "L", "ana", "m1");
  assert.equal(kept("talk", "L", "ana"), null); // nothing left over
});

test("what's waiting goes out once; a refusal is dropped, no signal keeps it, and old words wait for you", async () => {
  for (const [walk, words] of [["A", item("m1")], ["B", item("m2")], ["C", item("old", 90)], ["open", item("m3")]]) keepItem("talk", walk, "ana", words);
  const refused = error => error.code === "42501", sent = [];
  await sendWords("talk", "ana", { except: "open", refused, send: async () => { throw new Error("offline"); } });
  assert.equal(keptOf("talk", "ana").length, 4);
  await sendWords("talk", "ana", { except: "open", refused, send: async (id, words) => { if (id === "B") throw Object.assign(new Error("no"), { code: "42501" }); sent.push(words.id); } });
  assert.deepEqual(sent, ["m1"]);
  assert.deepEqual(keptOf("talk", "ana").map(([id]) => id), ["C", "open"]);
  keep("talk", "C", "ana", null); keep("talk", "open", "ana", null);
});
