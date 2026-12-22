import test from "node:test";
import assert from "node:assert/strict";
import { nameAfter, nameFromEnds } from "./walk-name.mjs";
const [hall, house, street] = ["Faneuil Hall", "Omni Parker House", "Charles Street"].map(name => ({ name }));

test("a name made from the ends follows them, a typed one doesn't", () => {
  assert.equal(nameFromEnds([hall, house]), "Faneuil Hall to Omni Parker House");
  assert.equal(nameAfter("Faneuil Hall to Omni Parker House", [[hall, house]], [hall, house, street]), "Faneuil Hall to Charles Street");
  assert.equal(nameAfter("Faneuil Hall to Omni Parker House, your version", [[hall, house]], [house, street]), "Omni Parker House to Charles Street, your version");
  assert.equal(nameAfter("Faneuil Hall to Omni Parker House", [[hall, house]], [hall, street, house]), "Faneuil Hall to Omni Parker House");
  for (const typed of ["Sunday with Ben", "Faneuil Hall to Omni Parker House with Ben", ""]) assert.equal(nameAfter(typed, [[hall, house]], [hall, street]), typed);
});
test("down to one stop and up again, it still knows it was the walk's own name", () => {
  assert.equal(nameAfter("Faneuil Hall to Omni Parker House", [[hall, house]], [hall]), "Faneuil Hall to Omni Parker House");
  assert.equal(nameAfter("Faneuil Hall to Omni Parker House", [[hall, house], [hall]], [hall, street]), "Faneuil Hall to Charles Street");
  assert.equal(nameAfter("My walk", [[hall]], [hall, street]), "My walk"); // started from one place: never named after ends
});
