import assert from "node:assert/strict";
import test from "node:test";
import { deleteNote, photoNote } from "./delete-note.mjs";

test("removing a walk you took says what happens to its share", () => {
  assert.equal(deleteNote({ shared: "friends", goes: true }), "Friends won’t see it any more.");
  assert.equal(deleteNote({ shared: "link", goes: true }), "Friends and anyone with the link won’t see it any more.");
  assert.equal(deleteNote({ shared: "friends", goes: false }), "It stays shared with friends.");
  assert.equal(deleteNote({ shared: "link", goes: false }), "It stays shared with friends and anyone with the link.");
  assert.equal(deleteNote({ shared: "unknown", goes: true }), "Anything you shared from it goes too."); // your shares couldn't be read
  assert.equal(deleteNote({ shared: "unknown", goes: false }), "");
  assert.equal(deleteNote({ shared: null, goes: true }), ""); // not shared: nothing to say
});

test("photos taken on the way stay, and that's said only when there are any", () => {
  const stay = "photos taken on the way stay in Your Boston.";
  assert.equal(deleteNote({ photos: true }), `P${stay.slice(1)}`);
  assert.equal(deleteNote({ shared: "friends", goes: true, photos: true }), `Friends won’t see it any more, but ${stay}`);
  assert.equal(deleteNote({ shared: "friends", goes: false, photos: true }), `It stays shared with friends, and ${stay}`);
  assert.equal(deleteNote({ taken: true, photos: true }), `The walks you took on it stay in your history, and ${stay}`);
  assert.equal(deleteNote({}), "");
});

test("a saved walk's and a logged walk's own lines are as they were", () => {
  assert.equal(deleteNote({ taken: true }), "The walks you took on it stay in your history.");
  assert.equal(deleteNote({ logged: true, shared: "friends", goes: true }), "Its photos and anything you shared from it go too.");
});

test("photos kept in the account go with their walk, and the confirm says so", () => {
  assert.equal(deleteNote({ photos: "go" }), "Photos taken on the way go with it.");
  assert.equal(deleteNote({ shared: "friends", goes: true, photos: "go" }), "Friends won’t see it any more, and photos taken on the way go with it.");
});

test("deleting one photo says everywhere it goes from, and about a share only when there is one", () => {
  assert.equal(photoNote({}), "This deletes the photo from this browser, the only place it’s kept.");
  assert.equal(photoNote({ kept: true }), "This deletes the photo from your account and every phone you sign in on.");
  assert.match(photoNote({ kept: true, shared: true }), /stop sharing the walk to take it off there too\.$/);
});
