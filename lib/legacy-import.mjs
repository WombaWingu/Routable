// The legacy profile into items, on the device, through the normal write path (sync spec §6.2, O1): the account's
// profile_state row once (it stays readable as the backup; nobody can write it after the deploy), and this browser's
// routable-profile whenever it exists. Creates only, marked legacy, so one that meets the server's row takes it (§4.3).
// After the sync confirms them, the local key goes (F15): the account's old history mustn't stay on a shared device.
import { explodeLegacy } from "./items.mjs";
import { mergeProfiles } from "./profile-sync.mjs";

export const LEGACY_KEY = "routable-profile";

/** This browser's legacy profile if it is owner's (a guest's carries no owner). */
function localCopy(storage, owner) {
  try {
    const p = JSON.parse(storage.getItem(LEGACY_KEY) ?? "null");
    return p && typeof p === "object" && !Array.isArray(p) && (p.owner ?? "guest") === owner ? p : null;
  } catch {
    return null;
  }
}

/** Writes what's missing here; returns how many items. Throws (writing nothing) if the server row can't be read. */
export async function importLegacy({ store, storage = store.storage, client = null, uid = null }) {
  const account = store.owner !== "guest";
  const local = localCopy(storage, store.owner);
  let server = null;
  if (account && client && uid && !store.meta().legacyImported) {
    const { data, error } = await client.from("profile_state").select("data").eq("user_id", uid).maybeSingle();
    if (error) throw error;
    server = data?.data ?? null;
    if (!server && !local) { store.setMeta({ legacyImported: true }); return 0; }
  }
  if (!local && !server) return 0;
  let written = 0;
  for (const item of explodeLegacy(mergeProfiles(local ?? {}, server ?? {}))) {   // the old union: deleted on either side stays deleted
    if (store.get(item.key)) continue;   // what's here already is newer than the backup
    if (!store.write(item.key, item, { src: "legacy" })) throw new Error("This phone's storage is full.");
    written++;
  }
  return written;
}

/** After a sync: once nothing imported is still unsent, record it and delete the local key. A guest's has no server step. */
export function confirmImport({ store, storage = store.storage }) {
  const account = store.owner !== "guest";
  if (account && store.pending().some(([, r]) => r.src === "legacy")) return false;
  if (account) store.setMeta({ legacyImported: true });
  if (localCopy(storage, store.owner)) storage.removeItem(LEGACY_KEY);
  return true;
}
