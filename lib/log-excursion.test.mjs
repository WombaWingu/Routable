import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { excursionSession, peopleDraft } from "./log-excursion.mjs";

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
