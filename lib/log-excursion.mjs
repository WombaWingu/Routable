import { deleteUnfinishedActivity, insertActivityStop, loadActivityStopIds, resolvePlaceIds } from "./activity-stops.mjs";
import { cleanSharePhoto, isHeic } from "./social.mjs";

const BUCKET = "activity-photos";
const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

export const loggedExcursionDatabaseReady = configured;

/** What the People field shows as you type: digits only, no leading zero ("02" → "2"), at most 99. Empty stays empty. */
export function peopleDraft(text) {
  const digits = String(text).replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 2);
  return digits;
}

export async function saveLoggedExcursion({ activityId = null, name, date, priceCategory = "FREE", peopleWith = 0, comments, locations, images = [], popularRouteId = null }) {
  if (!configured) {
    if (images.length) throw new Error("Photo uploads aren’t set up here yet. Save the walk without photos.");
    return { activityId: null, photoPaths: [] };
  }

  const photos = await redrawPhotos(images); // first: a photo this browser can't open stops the save before any request
  const { supabase, userId } = await excursionSession();

  const startedAt = new Date(`${date}T12:00:00`).toISOString();
  const companionCount = Math.max(0, Math.floor(Number(peopleWith) || 0));
  const activityChanges = {
    name: name.trim(),
    description: comments.trim() || null,
    status: "completed",
    popular_route_id: popularRouteId,
    started_at: startedAt,
    price_category: priceCategory,
    group_size: companionCount + 1,
  };
  const activityQuery = activityId
    ? supabase.from("activities").update(activityChanges).eq("id", activityId).in("status", ["active", "completed"])
    : supabase.from("activities").insert(activityChanges);
  const { data: activity, error: activityError } = await activityQuery.select("id").single();
  if (activityError) throw activityError;

  try {
    const googleStops = activityId ? [] : locations.filter(location => location.placeId);
    if (googleStops.length) {
      const placeIds = await resolvePlaceIds(supabase, googleStops.map(stop => stop.placeId));
      const seen = new Set();
      const stopRows = locations.flatMap((location, index) => {
        if (!location.placeId || seen.has(location.placeId)) return [];
        seen.add(location.placeId);
        return [{ activity_id: activity.id, place_id: placeIds.get(location.placeId), position: index + 1 }];
      });
      if (stopRows.length) {
        const { error: stopsError } = await supabase.from("activity_stops").insert(stopRows);
        if (stopsError) throw stopsError;
      }
    }

    const photoPaths = await uploadExcursionPhotos(supabase, userId, activity.id, photos);
    return { activityId: activity.id, photoPaths };
  } catch (error) {
    if (!activityId) await deleteUnfinishedActivity(supabase, activity.id);
    throw error;
  }
}

// Guests have no account: the first save signs them in anonymously so their walks still count.
export async function excursionSession(client) {
  if (!client && !configured) throw new Error("Walks in progress can’t be saved here yet.");
  const supabase = client ?? (await import("./supabase.mjs")).supabase;
  let { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) {
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
    session = data.session;
  }
  const userId = session?.user?.id;
  if (!userId) throw new Error("Couldn’t start a secure session for this walk.");

  return { supabase, userId };
}

// A photo as picked: only its redrawn copy is stored (under the bucket's 10 MB), so a full-size phone photo is fine.
// A HEIC with no type gets through here, so it's refused for what it is once the browser tries to open it.
export const usablePhoto = file => (file.type.startsWith("image/") || (!file.type && isHeic(file))) && file.size <= 20 * 1024 * 1024;

const listed = names => names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
/** Photos refused when picked because this browser can't open them: which ones, and what to add instead. */
export function refusedPhotosMessage(files) {
  if (!files.length) return "";
  const one = files.length === 1;
  const refused = `${listed(files.map(file => file.name))} ${one ? "wasn’t" : "weren’t"} added: this browser can’t open`;
  return files.every(isHeic)
    ? `${refused} HEIC photos. Add ${one ? "a JPEG copy" : "JPEG copies"} instead; most photo apps can export ${one ? "one" : "them"}.`
    : `${refused} ${one ? "it" : "them"}. Add ${one ? "a JPEG or PNG copy" : "JPEG or PNG copies"} instead.`;
}

// A logged walk's photos are redrawn before upload, as a share's are: no EXIF (GPS, time, camera), never the file's own
// name. 2048 px on the long side keeps them good full screen, under the bucket's 10 MB.
const MEMORY_PHOTO = { max: 2048, maxBytes: 10 * 1024 * 1024 };
export async function redrawPhotos(images) {
  const photos = [];
  for (const [index, file] of images.entries()) {
    try {
      photos.push(await cleanSharePhoto(file, MEMORY_PHOTO));
    } catch { // normally refused when picked (app/log-page.jsx); this is the backstop
      throw new Error(`Photo ${index + 1} ${isHeic(file) ? "is a HEIC photo, which this browser can’t open" : "couldn’t be opened"}. Remove it and add a JPEG copy instead; most photo apps can export one.`);
    }
  }
  return photos;
}

// photos: the redrawn copies (redrawPhotos), never the files as picked
export async function uploadExcursionPhotos(supabase, userId, activityId, photos) {
  const uploaded = [];
  try {
    for (const photo of photos) {
      const path = `${userId}/${activityId}/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, photo, {
        contentType: "image/jpeg",
        upsert: false,
      });
      if (uploadError) throw uploadError;
      uploaded.push(path);
    }
    if (uploaded.length) {
      const { error: photosError } = await supabase.from("activity_photos").insert(
        uploaded.map(storagePath => ({ activity_id: activityId, storage_path: storagePath })),
      );
      if (photosError) throw photosError;
    }
    return uploaded;
  } catch (error) {
    if (uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded);
    throw error;
  }
}

const transportModes = { WALKING: "WALK", TRANSIT: "TRANSIT", DRIVING: "DRIVE", BICYCLING: "BICYCLE" };

export async function startActiveExcursion({ activityId, name, mode, startedAt, firstStop }) {
  const googlePlaceId = firstStop.placeId;
  if (!googlePlaceId) throw new Error("Choose a place or address with a Google Place ID for your first stop.");
  const { supabase } = await excursionSession();
  const placeIds = await resolvePlaceIds(supabase, [googlePlaceId]);
  const { error } = await supabase.from("activities").upsert({
    id: activityId,
    name,
    status: "active",
    started_at: startedAt,
    preferred_transport_mode: transportModes[mode],
  }, { onConflict: "id" }).select("id").single();
  if (error) throw error;

  try {
    await insertActivityStop(supabase, activityId, 1, placeIds.get(googlePlaceId));
  } catch (stopError) {
    await deleteUnfinishedActivity(supabase, activityId);
    throw stopError;
  }
}

export async function addActiveExcursionStop(activityId, position, googlePlaceId) {
  const { supabase } = await excursionSession();
  const placeIds = await resolvePlaceIds(supabase, [googlePlaceId]);
  await insertActivityStop(supabase, activityId, position, placeIds.get(googlePlaceId));
}

export async function loadActiveExcursionStopIds(activityId) {
  const { supabase } = await excursionSession();
  return loadActivityStopIds(supabase, activityId);
}

export async function updateActiveExcursion(activityId, changes) {
  const { supabase } = await excursionSession();
  const update = supabase.from("activities").update(changes).eq("id", activityId);
  if (changes.status === "completed") update.in("status", ["active", "completed"]);
  else update.eq("status", "active");
  const { error } = await update.select("id").single();
  if (error) throw error;
}

export async function completeSharedRoute({ activityId, popularRouteId, startedAt }) {
  const { supabase } = await excursionSession();
  const { error } = await supabase.rpc("complete_shared_route", {
    p_activity_id: activityId,
    p_route_id: popularRouteId,
    p_started_at: startedAt,
  });
  if (error) throw error;
}

export async function deleteLoggedExcursion({ activityId, photoPaths = [] }) {
  if (!activityId) return;
  if (!configured) throw new Error("This walk is only on this device, so there’s nothing to delete online.");

  const { supabase } = await import("./supabase.mjs");
  let paths = photoPaths.filter(Boolean);
  if (!paths.length) {
    const { data: photos, error: photosError } = await supabase.from("activity_photos")
      .select("storage_path").eq("activity_id", activityId);
    if (photosError) throw photosError;
    paths = (photos ?? []).map(photo => photo.storage_path).filter(Boolean);
  }
  if (paths.length) {
    const { error: storageError } = await supabase.storage.from(BUCKET).remove(paths);
    if (storageError) throw storageError;
  }
  const { error: activityError } = await supabase.from("activities").delete().eq("id", activityId);
  if (activityError) throw activityError;
}
