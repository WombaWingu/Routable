import test from "node:test";
import assert from "node:assert/strict";
import { photoFiles, signOutWords } from "./sign-out.mjs";

test("signing out names what would be lost, and nothing when there's only photos", () => {
  const one = signOutWords({ walks: ["Harbor Loop"] });
  assert.equal(one.text, "Harbor Loop hasn’t reached your account yet, so signing out now would remove it from this browser.");
  assert.deepEqual([one.action, one.stay, one.again, one.save], ["Sign out and remove it", "Stay signed in", "Try saving it again", null]);
  assert.equal(signOutWords({ walks: ["Harbor Loop", "B", "C"], offline: true }).text,
    "You’re offline, so Harbor Loop and 2 other walks haven’t reached your account yet. Signing out now would remove them from this browser.");
  assert.equal(signOutWords({ others: 3 }).text, "Your latest changes haven’t reached your account yet, so signing out now would remove them from this browser.");
  const photos = signOutWords({ photos: 4 });
  assert.equal(photos.text, "4 photos from your walks are kept only in this browser. Save them before you sign out.");
  assert.deepEqual([photos.action, photos.stay, photos.again, photos.save], ["Sign out without them", "Cancel", null, "Save 4 photos"]);
  assert.match(signOutWords({ walks: ["Harbor Loop"], photos: 1 }).text, /^Harbor Loop hasn’t .* A photo from your walks is kept only in this browser\. Save it before you sign out\.$/);
});

test("photos become files without a request", async () => {
  const [file] = photoFiles([`data:image/jpeg;base64,${btoa("hello")}`]);
  assert.deepEqual([file.name, file.type, await file.text()], ["ontheway-1.jpg", "image/jpeg", "hello"]);
});
