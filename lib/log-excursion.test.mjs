import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { excursionSession, peopleDraft, uploadExcursionPhotos, usablePhoto } from "./log-excursion.mjs";

test("the People field never shows a leading zero and keeps a cleared field empty while you type", () => {
  assert.equal(peopleDraft("02"), "2");
  assert.equal(peopleDraft("00"), "0");
  assert.equal(peopleDraft(""), "");
  assert.equal(peopleDraft("1a2"), "12");
  assert.equal(peopleDraft("150"), "15");
});

// A Supabase client whose network answers come from a list, in order.
function mockAuth(responses) {
  const requests = [];
  const supabase = createClient("https://example.test", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (url, { method }) => {
        requests.push({ url: new URL(url), method });
        const [status, data] = responses.shift();
        return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
      },
    },
  });
  return { supabase, requests };
}

const anonSession = {
  access_token: "a.b.c", refresh_token: "r", token_type: "bearer", expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: "guest-1", aud: "authenticated", role: "authenticated", is_anonymous: true },
};

test("a guest with no session gets an anonymous account, so their walk can be saved", async () => {
  const { supabase, requests } = mockAuth([[200, anonSession]]);
  const { userId } = await excursionSession(supabase);
  assert.equal(userId, "guest-1");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url.pathname, "/auth/v1/signup");
});

test("an existing session is reused instead of creating another guest", async () => {
  const { supabase, requests } = mockAuth([[200, anonSession]]);
  await excursionSession(supabase);
  const { userId } = await excursionSession(supabase);
  assert.equal(userId, "guest-1");
  assert.equal(requests.length, 1, "second save made no new sign-in request");
});

test("anonymous sign-ins turned off in Supabase surfaces an error instead of saving nothing silently", async () => {
  const { supabase } = mockAuth([[422, { code: 422, error_code: "anonymous_provider_disabled", msg: "Anonymous sign-ins are disabled" }]]);
  await assert.rejects(excursionSession(supabase), /Anonymous sign-ins are disabled/);
});

// ---------- photos on a logged walk ----------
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
function photoStore() {
  const uploads = [], rows = [];
  const supabase = {
    storage: { from: bucket => ({
      upload: async (path, body, options) => { uploads.push({ bucket, path, body, options }); return { error: null }; },
      remove: async () => ({ error: null }),
    }) },
    from: table => ({ insert: async inserted => { rows.push({ table, inserted }); return { error: null }; } }),
  };
  return { supabase, uploads, rows };
}
const camera = (name, type = "image/jpeg") => new File(["\xFF\xD8 Exif GPS 42.3467,-71.0972 iPhone 15"], name, { type });

test("a logged walk's photo is uploaded redrawn, named by a random id: no EXIF, no file name", async () => {
  const drawn = fakeBrowser();
  const { supabase, uploads, rows } = photoStore();
  const file = camera("IMG_0042 at Fenway.jpg");
  const paths = await uploadExcursionPhotos(supabase, "user-1", "act-1", [file]);
  assert.equal(uploads.length, 1);
  assert.match(uploads[0].path, /^user-1\/act-1\/[0-9a-f-]{36}\.jpg$/);
  assert.notEqual(uploads[0].body, file);
  assert.equal(await uploads[0].body.text(), "redrawn pixels");
  assert.equal(uploads[0].options.contentType, "image/jpeg");
  assert.deepEqual(drawn, [[2048, 1536]]); // a memory keeps a good size: 2048 px on the long side
  assert.deepEqual(rows, [{ table: "activity_photos", inserted: [{ activity_id: "act-1", storage_path: paths[0] }] }]);
});

test("a HEIC this browser can't open stops the save with what to do, before anything is uploaded", async () => {
  fakeBrowser();
  const { supabase, uploads } = photoStore();
  await assert.rejects(uploadExcursionPhotos(supabase, "user-1", "act-1", [camera("a.jpg"), camera("IMG_7.HEIC", "image/heic")]),
    { message: "Photo 2 is a HEIC file, which this browser can’t open. Remove it, or add it as a JPEG or PNG." });
  assert.equal(uploads.length, 0);
});

test("a logged walk takes photos up to 20 MB as they come off the phone: only the redrawn copy is stored", () => {
  const sized = (size, type = "image/jpeg") => ({ type, size });
  assert.equal(usablePhoto(sized(12 * 1024 * 1024)), true); // a 48 MP photo
  assert.equal(usablePhoto(sized(20 * 1024 * 1024)), true);
  assert.equal(usablePhoto(sized(20 * 1024 * 1024 + 1)), false);
  assert.equal(usablePhoto(sized(1024, "text/plain")), false);
});
