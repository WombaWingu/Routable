import test from "node:test";
import assert from "node:assert/strict";
import { deleteAccount } from "./account.mjs";
import { deleteHistory } from "./profile-sync.mjs";

/** Storage and tables that remember the order things went in. `failOn`: a step that errors. */
function fake({ files, failOn = null }) {
  const steps = [], step = name => { steps.push(name); return { error: failOn === name ? new Error("no") : null }; };
  const entries = (bucket, folder) => {
    const inside = files[bucket].filter(path => path.startsWith(`${folder}/`)).map(path => path.slice(folder.length + 1));
    return [...new Set(inside.map(path => path.split("/")[0]))].map(name => ({ name, id: inside.includes(name) ? name : null }));
  };
  const table = name => ({ delete: () => ({ eq: async (column, value) => step(`${name}:${column}=${value}`) }), upsert: async () => step(`${name}:upsert`) });
  return { steps, from: table, rpc: async name => step(name), storage: { from: bucket => ({
    list: async folder => ({ data: entries(bucket, folder), error: null }),
    remove: async paths => { files[bucket] = files[bucket].filter(path => !paths.includes(path)); return step(`files:${bucket}`); },
  }) } };
}
const uploads = () => ({ "activity-photos": ["me/walk-1/a.jpg", "me/walk-2/b.jpg", "you/walk/c.jpg"], "share-photos": ["me/share/d.jpg"], "profile-avatars": ["me/e.jpg"] });

test("deleting an account removes every file of yours, in folders too, before the account, and nobody else's", async () => {
  const files = uploads(), client = fake({ files });
  await deleteAccount(client, "me");
  assert.deepEqual(files, { "activity-photos": ["you/walk/c.jpg"], "share-photos": [], "profile-avatars": [] });
  assert.equal(client.steps.at(-1), "delete_my_account");
});
test("an account whose files couldn't all go is still there", async () => {
  const client = fake({ files: uploads(), failOn: "files:share-photos" });
  await assert.rejects(deleteAccount(client, "me"));
  assert.ok(!client.steps.includes("delete_my_account"));
});
test("deleting history takes the photos, shared walks and walks with it, and keeps the picture on your profile", async () => {
  const files = uploads(), client = fake({ files });
  await deleteHistory(client, "me", { account: true });
  assert.deepEqual(files, { "activity-photos": ["you/walk/c.jpg"], "share-photos": [], "profile-avatars": ["me/e.jpg"] });
  assert.deepEqual(client.steps, ["files:activity-photos", "files:share-photos", "walk_shares:owner=me", "activities:user_id=me", "walk_events:user_id=me", "profile_state:upsert"]);
});
test("history that couldn't all go says so", async () => {
  await assert.rejects(deleteHistory(fake({ files: uploads(), failOn: "activities:user_id=me" }), "me"), /some of it is still there/);
});
