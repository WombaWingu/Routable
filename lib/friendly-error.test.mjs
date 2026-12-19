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
