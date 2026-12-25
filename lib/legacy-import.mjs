// The legacy profile into items, on the device, through the normal write path (sync spec §6.2, O1): the account's
// profile_state row once (it stays readable as the backup; nobody can write it after the deploy), and this browser's
// routable-profile whenever it exists. Creates only, marked legacy, so one that meets the server's row takes it (§4.3).
// After the sync confirms them, the local key goes (F15): the account's old history mustn't stay on a shared device.
import { explodeLegacy } from "./items.mjs";
import { whole } from "./profile-store.mjs";
import { mergeProfiles } from "./profile-sync.mjs";
import { failure } from "./sync.mjs";

export const LEGACY_KEY = "routable-profile";

/** This browser's legacy profile if it is owner's (a guest's carries no owner). */
function localCopy(storage, owner) {
  try {
    const p = JSON.parse(storage.getItem(LEGACY_KEY) ?? "null");
    return p && typeof p === "object" && !Array.isArray(p) && (p.owner ?? "guest") === owner ? whole(p) : null;
  } catch {
    return null;
  }
}

const full = () => Object.assign(new Error("This phone's storage is full."), { kind: "full" });
/** This browser's copy at once, with no signal needed: what the person sees before the account answers. How many items. */
export function importLocal({ store, storage = store.storage }) {
  const local = localCopy(storage, store.owner);
  let written = 0;
  for (const item of local ? explodeLegacy(local) : []) {
    if (store.get(item.key)) continue;   // what's here already is newer than the old copy
    if (!store.write(item.key, item, { src: "legacy" })) throw full();
    written++;
  }
  return written;
}

/** Writes what's missing here; returns how many items. Throws (writing nothing more) if the server row can't be read. */
export async function importLegacy({ store, storage = store.storage, client = null, uid = null }) {
  if (store.owner === "guest" || !client || !uid || store.meta().legacyImported) return importLocal({ store, storage });
  const { data, error, status } = await client.from("profile_state").select("data").eq("user_id", uid).maybeSingle();
  if (error) throw failure(error, status);
  const server = data?.data ? whole(data.data) : null, local = localCopy(storage, store.owner);
  if (!server && !local) { store.setMeta({ legacyImported: true }); return 0; }
  let written = 0;
  for (const item of explodeLegacy(mergeProfiles(local ?? {}, server ?? {}))) {   // the old union: deleted on either side stays deleted
    const here = store.get(item.key);
    // the copy importLocal just made and nobody touched since: deleted on another phone, it goes; given again there, it's back
    if (here && !(Boolean(item.deleted) !== here.d && here.src === "legacy" && here.b == null)) continue;
    if (!store.write(item.key, item, { src: "legacy" })) throw full();
    written++;
  }
  store.setMeta({ legacyRead: true });   // beside the records, so if they're wiped before they're sent, it goes too
  return written;
}

/** After a sync: once nothing imported is still unsent, record it and delete the local key. A guest's has no server step. */
export function confirmImport({ store, storage = store.storage }) {
  const account = store.owner !== "guest";
  if (account && (!(store.meta().legacyRead || store.meta().legacyImported) || store.pending().some(([, r]) => r.src === "legacy"))) return false;
  if (account) store.setMeta({ legacyImported: true, heardAt: Date.now() });
  if (localCopy(storage, store.owner)) storage.removeItem(LEGACY_KEY);
  return true;
}
