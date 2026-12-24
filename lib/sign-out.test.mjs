import test from "node:test";
import assert from "node:assert/strict";
import { photoFiles, signOutWords, takesMore } from "./sign-out.mjs";

test("signing out names what would be lost, and nothing when there's only photos", () => {
  const one = signOutWords({ walks: ["Harbor Loop"] });
  assert.equal(one.text, "Harbor Loop hasn’t reached your account yet, so signing out now would remove it from this browser.");
  assert.deepEqual([one.action, one.stay, one.again, one.save], ["Sign out and remove it", "Stay signed in", "Try saving it again", null]);
  assert.equal(signOutWords({ walks: ["Harbor Loop", "B", "C"], offline: true }).text,
    "You’re offline, so Harbor Loop and 2 other walks haven’t reached your account yet. Signing out now would remove them from this browser.");
  assert.equal(signOutWords({ walks: ["Harbor Loop"], others: 2 }).text, "Harbor Loop and your latest changes haven’t reached your account yet, so signing out now would remove them from this browser.");
  assert.equal(signOutWords({ walks: ["Harbor Loop", "B"], others: 1 }).text, "Harbor Loop, 1 other walk and your latest changes haven’t reached your account yet, so signing out now would remove them from this browser.");
  assert.equal(signOutWords({ others: 3 }).text, "Your latest changes haven’t reached your account yet, so signing out now would remove them from this browser.");
  const photos = signOutWords({ photos: 4 });
  assert.equal(photos.text, "4 photos from your walks are kept only in this browser. Save them before you sign out.");
  assert.deepEqual([photos.action, photos.stay, photos.again, photos.save], ["Sign out without them", "Cancel", null, "Save 4 photos"]);
  assert.match(signOutWords({ walks: ["Harbor Loop"], photos: 1 }).text, /^Harbor Loop hasn’t .* A photo from your walks is kept only in this browser\. Save it before you sign out\.$/);
});

test("signing out asks again only when it would take more than you've said may go, and in other words", () => {
  const none = { walks: [], others: 0, photos: 0 }, harbor = { ...none, walks: ["Harbor Loop"] };
  const asks = (left, asked) => takesMore({ ...none, ...left }, { ...none, ...asked });
  assert.equal(takesMore(none, none), false);
  assert.equal(takesMore(harbor, none), true);
  assert.equal(takesMore(harbor, harbor), false);
  assert.equal(asks({ walks: ["B"] }, harbor), true, "Harbor Loop got there since, another tab's walk didn't");
  assert.equal(asks({ walks: ["Harbor Loop", "B"] }, harbor), true);
  assert.equal(asks({ walks: ["B"] }, { walks: ["Harbor Loop", "B"] }), false, "less than you said");
  assert.equal(asks({ photos: 2 }, { ...harbor, photos: 2 }), false, "only the photos are left, and they were named");
  assert.equal(asks({ photos: 3 }, { photos: 2 }), true);
  assert.equal(asks({ others: 1 }, harbor), true);
  assert.equal(asks({ walks: ["Harbor Loop", "B"], others: 1 }, { walks: ["Harbor Loop", "B"] }), true);
  assert.equal(asks({ others: 2 }, { others: 1 }), false, "the same words again would look like nothing happened");
});

test("photos become files without a request", async () => {
  const [file] = photoFiles([`data:image/jpeg;base64,${btoa("hello")}`]);
  assert.deepEqual([file.name, file.type, await file.text()], ["ontheway-1.jpg", "image/jpeg", "hello"]);
});
