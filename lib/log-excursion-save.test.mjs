import assert from "node:assert/strict";
import test from "node:test";
// saveLoggedExcursion with Supabase configured (a fake project; every request is answered by the stub below, none sent).
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://unit.supabase.invalid";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "unit-test-key";
const requests = [];
globalThis.fetch = async (url, init = {}) => {
  requests.push(`${init.method ?? "GET"} ${new URL(url).pathname}`);
  const user = { id: "guest-1", aud: "authenticated", role: "authenticated", is_anonymous: true };
  const body = String(url).includes("/auth/v1/") ? { access_token: "a.b.c", refresh_token: "r", token_type: "bearer", expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600, user } : { id: "act-1" };
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
};
globalThis.createImageBitmap = async blob => {
  if (/hei[cf]/.test(blob.type)) throw new DOMException("The source image could not be decoded.", "InvalidStateError");
  return { width: 4032, height: 3024, close() {} };
};
globalThis.document = { createElement: () => ({
  getContext: () => ({ fillRect() {}, drawImage() {} }),
  toBlob: (done, type) => done(new Blob(["redrawn pixels"], { type })),
}) };
const { saveLoggedExcursion } = await import("./log-excursion.mjs");
const photo = (name, type) => new File(["\xFF\xD8 pixels"], name, { type });

test("a photo this browser can't open stops the save before anything reaches the server (M3)", async () => {
  await assert.rejects(saveLoggedExcursion({ name: "Heic walk", date: "2026-12-18", comments: "",
    locations: [{ placeId: "p1", label: "Long Wharf" }, { placeId: "p2", label: "Faneuil Hall" }],
    images: [photo("a.jpg", "image/jpeg"), photo("IMG_7.HEIC", "image/heic")] }), /Photo 2 is a HEIC photo/);
  assert.deepEqual(requests, []); // no sign-in, no walk row, no stops, so nothing to roll back
});
