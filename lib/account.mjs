// Deleting an account: the photo files first (SQL can't remove files, and the database refuses until they're gone), then
// everything else in one call. The caller then clears this browser and signs out. In the database:
// (public.delete_my_account, supabase/migrations/20261220090000_social_base.sql).

const BUCKETS = ["share-photos", "activity-photos", "profile-avatars"];
const FOLDER = 1000;

/** Every file under a folder: storage lists one level at a time, folders as entries without an id. */
async function filesUnder(bucket, folder) {
  const { data, error } = await bucket.list(folder, { limit: FOLDER });
  if (error) throw error;
  const inside = await Promise.all(data.map(entry => entry.id ? [`${folder}/${entry.name}`] : filesUnder(bucket, `${folder}/${entry.name}`)));
  return inside.flat();
}

/** Everything a person uploaded, in these buckets (each keeps a person's files under a folder with their id). */
export async function deleteFiles(client, me, buckets = BUCKETS) {
  for (const name of buckets) {
    const bucket = client.storage.from(name);
    // again until none are left: a folder with more than one page of files takes more than one round
    for (let paths = await filesUnder(bucket, me), rounds = 0; paths.length && rounds < 20; paths = await filesUnder(bucket, me), rounds++) {
      for (let i = 0; i < paths.length; i += 100) {
        const { error } = await bucket.remove(paths.slice(i, i + 100));
        if (error) throw error;
      }
    }
  }
}

export async function deleteAccount(client, me) {
  await deleteFiles(client, me);
  const { error } = await client.rpc("delete_my_account");
  if (error) throw error;
}
