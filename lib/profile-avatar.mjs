import { cleanSharePhoto, isHeic } from "./social.mjs";

export const PROFILE_AVATAR_BUCKET = "profile-avatars";
export const MAX_PROFILE_AVATAR_BYTES = 5 * 1024 * 1024; // the bucket's limit, on the redrawn copy that's stored
// The picture as picked: only its redrawn copy is stored, so a full-size phone photo is fine (a 48 MP JPEG is ~12-20 MB).
export const MAX_PROFILE_AVATAR_SOURCE_BYTES = 20 * 1024 * 1024;

export const DEFAULT_PROFILE_AVATARS = Object.freeze([
  { id: "swan-boats", label: "Swan Boats", src: "/profile-avatars/swan-boats.png" },
  { id: "citgo-sign", label: "Citgo sign", src: "/profile-avatars/citgo-sign.png" },
  { id: "sailboat", label: "Sailboat", src: "/profile-avatars/sailboat.png" },
  { id: "red-sox-cap", label: "Red Sox cap", src: "/profile-avatars/red-sox-cap.png" },
  { id: "lobster-roll", label: "Lobster roll", src: "/profile-avatars/lobster-roll.png" },
  { id: "boston-finish", label: "Boston finish line", src: "/profile-avatars/boston-finish.png" },
  { id: "celtics-player", label: "Celtics player", src: "/profile-avatars/celtics-player.png" },
]);

const presets = new Map(DEFAULT_PROFILE_AVATARS.map(avatar => [`preset:${avatar.id}`, avatar]));

export function presetAvatarPath(id) {
  return `preset:${id}`;
}

export function presetAvatarSource(path) {
  return presets.get(path)?.src ?? null;
}

export function isPresetAvatar(path) {
  return presets.has(path);
}

export function validateProfileAvatar(file) {
  // a HEIC with no type gets through, so it's refused for what it is once the browser tries to open it
  // in the app's words (a photo), naming the file as Log a walk does
  if (!file?.type?.startsWith("image/") && !(file && !file.type && isHeic(file))) throw new Error(`${file?.name || "That file"} isn’t a photo. Choose a photo instead.`);
  if (file.size > MAX_PROFILE_AVATAR_SOURCE_BYTES) throw new Error(`${file.name || "That photo"} is over 20 MB. Choose a smaller photo.`);
}

// Friends see your picture, so it's redrawn before upload, as a share's photo is: no EXIF (GPS, time, camera), never the
// file's own name. 512 px on the long side is sharp at its largest (104 px on a 3x screen).
async function redrawAvatar(file) {
  try {
    return await cleanSharePhoto(file, { max: 512, maxBytes: MAX_PROFILE_AVATAR_BYTES });
  } catch { // normally refused when picked (app/profile.jsx); this is the backstop
    throw new Error(avatarRefusal(file));
  }
}
/** A picture this browser can't open, said with what to choose instead. */
export const avatarRefusal = file => `${file?.name || "That photo"} ${isHeic(file) ? "is a HEIC photo, which this browser can’t open" : "couldn’t be opened"}. Choose a JPEG copy instead; most photo apps can export one.`;

export async function resolveProfileAvatar(client, path) {
  if (!path) return null;
  const preset = presetAvatarSource(path);
  if (preset) return preset;
  const { data, error } = await client.storage.from(PROFILE_AVATAR_BUCKET).createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data?.signedUrl ?? null;
}

/** Other people's pictures, many at once: { path: url | null }. Presets need no request; one that can't be read is null. */
export async function profileAvatarUrls(client, paths) {
  const urls = {};
  const uploads = [];
  for (const path of new Set(paths.filter(Boolean))) {
    const preset = presetAvatarSource(path);
    if (preset) urls[path] = preset; else uploads.push(path);
  }
  if (!uploads.length) return urls;
  const { data } = await client.storage.from(PROFILE_AVATAR_BUCKET).createSignedUrls(uploads, 60 * 60);
  for (const path of uploads) urls[path] = data?.find(item => item.path === path && !item.error)?.signedUrl ?? null;
  return urls;
}

export async function saveAccountProfile({ client, userId, name, avatarPath, avatarFile, previousAvatarPath }) {
  let nextAvatarPath = avatarPath || null;
  let uploadedPath = null;

  if (avatarFile) {
    validateProfileAvatar(avatarFile);
    const avatar = await redrawAvatar(avatarFile);
    uploadedPath = `${userId}/${crypto.randomUUID()}.jpg`; // the user's folder first: the bucket's policies check it
    const { error: uploadError } = await client.storage.from(PROFILE_AVATAR_BUCKET).upload(uploadedPath, avatar, {
      contentType: "image/jpeg",
      upsert: false,
    });
    if (uploadError) throw uploadError;
    nextAvatarPath = uploadedPath;
  }

  const { data, error } = await client.from("profiles").update({
    display_name: name,
    avatar_path: nextAvatarPath,
  }).eq("id", userId).select("display_name, avatar_path").single();

  if (error) {
    if (uploadedPath) await client.storage.from(PROFILE_AVATAR_BUCKET).remove([uploadedPath]);
    throw error;
  }

  if (previousAvatarPath && previousAvatarPath !== data.avatar_path && !isPresetAvatar(previousAvatarPath)) {
    await client.storage.from(PROFILE_AVATAR_BUCKET).remove([previousAvatarPath]);
  }

  return {
    displayName: data.display_name,
    avatarPath: data.avatar_path,
    avatarUrl: await resolveProfileAvatar(client, data.avatar_path),
  };
}
