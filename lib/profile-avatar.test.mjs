import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_PROFILE_AVATARS,
  isPresetAvatar,
  presetAvatarPath,
  presetAvatarSource,
  saveAccountProfile,
  validateProfileAvatar,
} from "./profile-avatar.mjs";

test("every default profile picture has a stable preset path and local asset", () => {
  assert.equal(DEFAULT_PROFILE_AVATARS.length, 7);
  for (const avatar of DEFAULT_PROFILE_AVATARS) {
    const path = presetAvatarPath(avatar.id);
    assert.equal(isPresetAvatar(path), true);
    assert.equal(presetAvatarSource(path), avatar.src);
    assert.match(avatar.src, /^\/profile-avatars\/.*\.png$/);
  }
});

test("a picked profile picture can be up to 20 MB as it comes off the phone: only the redrawn copy is stored", () => {
  assert.doesNotThrow(() => validateProfileAvatar({ type: "image/png", size: 1024 }));
  assert.doesNotThrow(() => validateProfileAvatar({ type: "image/jpeg", size: 12 * 1024 * 1024 })); // a 48 MP photo
  assert.doesNotThrow(() => validateProfileAvatar({ type: "image/jpeg", size: 20 * 1024 * 1024 }));
  // QA D4 and O3 (2026-12-19): in the app's words (a photo, never an image), naming the file, as Log a walk does
  assert.throws(() => validateProfileAvatar({ name: "notes.txt", type: "text/plain", size: 12 }), { message: "notes.txt isn’t a photo. Choose a photo instead." });
  assert.throws(() => validateProfileAvatar({ name: "pier.png", type: "image/png", size: 20 * 1024 * 1024 + 1 }), { message: "pier.png is over 20 MB. Choose a smaller photo." });
  assert.throws(() => validateProfileAvatar({ type: "text/plain", size: 12 }), { message: "That file isn’t a photo. Choose a photo instead." }); // no name given
});

// ---------- an uploaded picture (friends can see it) ----------
// The browser's side, faked: a photo decodes unless it's HEIC (as in Chrome); the canvas writes a fresh JPEG of pixels only.
function fakeBrowser() {
  const drawn = [];
  globalThis.createImageBitmap = async blob => {
    if (/hei[cf]/.test(blob.type)) throw new DOMException("The source image could not be decoded.", "InvalidStateError");
    return { width: 4032, height: 3024, close() {} };
  };
  globalThis.document = { createElement: () => ({
    getContext: () => ({ fillRect() {}, drawImage: (_, x, y, width, height) => drawn.push([width, height]) }),
    toBlob: (done, type) => done(new Blob(["redrawn pixels"], { type })),
  }) };
  return drawn;
}
function accountStore() {
  const uploads = [], updates = [];
  const client = {
    storage: { from: bucket => ({
      upload: async (path, body, options) => { uploads.push({ bucket, path, body, options }); return { error: null }; },
      remove: async () => ({ error: null }),
      createSignedUrl: async path => ({ data: { signedUrl: `https://signed.test/${path}` }, error: null }),
    }) },
    from: () => ({ update: changes => {
      updates.push(changes);
      const row = { data: { display_name: changes.display_name, avatar_path: changes.avatar_path }, error: null };
      return { eq: () => ({ select: () => ({ single: async () => row }) }) };
    } }),
  };
  return { client, uploads, updates };
}
const camera = (name, type = "image/jpeg") => new File(["\xFF\xD8 Exif GPS 42.3467,-71.0972 iPhone 15"], name, { type });

test("an uploaded profile picture is redrawn and stored as <user>/<random>.jpg: no EXIF, no file name", async () => {
  const drawn = fakeBrowser();
  const { client, uploads, updates } = accountStore();
  const file = camera("IMG_0042 at Fenway.jpg");
  const saved = await saveAccountProfile({ client, userId: "user-1", name: "Pat", avatarPath: null, avatarFile: file, previousAvatarPath: null });
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].bucket, "profile-avatars");
  assert.match(uploads[0].path, /^user-1\/[0-9a-f-]{36}\.jpg$/); // the user's folder first: the bucket's policies check it
  assert.notEqual(uploads[0].body, file);
  assert.equal(await uploads[0].body.text(), "redrawn pixels");
  assert.equal(uploads[0].options.contentType, "image/jpeg");
  assert.deepEqual(drawn, [[512, 384]]); // an avatar's size: sharp at its largest (104 px at 3x), no more
  assert.equal(updates[0].avatar_path, uploads[0].path);
  assert.equal(saved.avatarPath, uploads[0].path);
});

test("a profile picture this browser can't open isn't uploaded, and the error says what to do", async () => {
  fakeBrowser();
  const { client, uploads, updates } = accountStore();
  await assert.rejects(saveAccountProfile({ client, userId: "user-1", name: "Pat", avatarPath: null,
    avatarFile: camera("IMG_7.HEIC", "image/heic"), previousAvatarPath: null }),
    { message: "IMG_7.HEIC is a HEIC photo, which this browser can’t open. Choose a JPEG copy instead; most photo apps can export one." });
  assert.equal(uploads.length, 0);
  assert.equal(updates.length, 0);
});

// L4 (review 2026-12-19): a HEIC with no type is a photo, refused for what it is rather than "not an image".
test("a profile picture with no type but a .heic name is let through to be checked as a photo", () => {
  assert.doesNotThrow(() => validateProfileAvatar({ type: "", name: "IMG_8.HEIC", size: 1024 }));
  assert.throws(() => validateProfileAvatar({ type: "", name: "notes.txt", size: 12 }), /notes.txt isn’t a photo/);
});
