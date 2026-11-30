import assert from "node:assert/strict";
import test from "node:test";
import { FALLBACK, friendlyAuthError } from "./auth-errors.mjs";

test("sign-in errors say what happened and what to do, never the raw server text", () => {
  assert.match(friendlyAuthError({ message: "Invalid login credentials" }), /don’t match/);
  assert.match(friendlyAuthError(new Error("Email not confirmed")), /Confirm your email/);
  assert.match(friendlyAuthError({ message: "User already registered" }), /Sign in instead/);
  assert.match(friendlyAuthError({ message: "Password should be at least 6 characters." }), /at least 6/);
  assert.match(friendlyAuthError({ message: "Email rate limit exceeded" }), /Wait a minute/);
  assert.match(friendlyAuthError("Email link is invalid or has expired"), /expired/);
  assert.match(friendlyAuthError(new TypeError("Failed to fetch")), /connection/);
  assert.equal(friendlyAuthError({ message: "AuthApiError: unexpected_failure 500" }), FALLBACK);
  assert.equal(friendlyAuthError(null), FALLBACK);
});
