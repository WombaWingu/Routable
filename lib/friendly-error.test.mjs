import { test } from "node:test";
import assert from "node:assert/strict";
import { friendlyError } from "./friendly-error.mjs";

test("our sentences pass; machine text and offline become plain words", () => {
  assert.equal(friendlyError(new Error("That walk name is taken."), "Couldn’t save.", true), "That walk name is taken.");
  assert.equal(friendlyError(new TypeError("Failed to fetch"), "Couldn’t save.", true), "Couldn’t save.");
  assert.equal(friendlyError(new Error("Supabase denied access. Check the publishable key."), "Couldn’t load places.", true), "Couldn’t load places.");
  assert.equal(friendlyError(new Error('{"code":"42501"}'), "Couldn’t save.", true), "Couldn’t save.");
  assert.equal(friendlyError(null, "Couldn’t save.", true), "Couldn’t save.");
  assert.equal(friendlyError(new Error("anything"), "Couldn’t save.", false), "You’re offline. Try again when you’re back.");
});

test("vendor errors from the feed, log and catalog never reach the screen as written", () => {
  for (const message of ['new row violates row-level security policy for table "walk_shares"', "JWT expired", "TypeError: Failed to fetch", "duplicate key value violates unique constraint \"profiles_username_key\""]) {
    assert.equal(friendlyError(new Error(message), "Couldn’t save. Try again.", true), "Couldn’t save. Try again.");
  }
  assert.equal(friendlyError(new Error("That username is taken."), "x", true), "That username is taken.");
});
