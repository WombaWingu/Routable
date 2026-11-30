import assert from "node:assert/strict";
import test from "node:test";
import { sharedWalk, shareWalk, walkIdFromSearch, walkLink } from "./share-link.mjs";

const catalog = [{ id: "cannoli-showdown", title: "Cannoli Showdown" }, { id: "market-to-harbor", title: "Market to Harbor" }];

test("a walk link round-trips to the same walk id", () => {
  const link = walkLink("https://routable.example", "cannoli-showdown");
  assert.equal(link, "https://routable.example/?walk=cannoli-showdown");
  assert.equal(walkIdFromSearch(new URL(link).search), "cannoli-showdown");
});

test("no or blank walk param means no walk", () => {
  assert.equal(walkIdFromSearch(""), null);
  assert.equal(walkIdFromSearch("?walk=%20%20"), null);
  assert.equal(walkIdFromSearch("?other=1"), null);
});

test("only premade walks open from a link; unknown and private ids don't", () => {
  assert.equal(sharedWalk(catalog, "market-to-harbor")?.title, "Market to Harbor");
  assert.equal(sharedWalk(catalog, "no-such-walk"), null);
  assert.equal(sharedWalk([...catalog, { id: "logged:abc" }], "logged:abc"), null, "logged walks stay private");
  assert.equal(sharedWalk(catalog, null), null);
});

test("share uses the native sheet, treats cancel as cancel, and falls back to copying", async () => {
  const sent = [];
  assert.equal(await shareWalk({ title: "T", url: "u" }, { share: async data => sent.push(data) }), "shared");
  assert.equal(sent[0].url, "u");

  const abort = Object.assign(new Error("x"), { name: "AbortError" });
  assert.equal(await shareWalk({ title: "T", url: "u" }, { share: async () => { throw abort; } }), "cancelled");

  const copied = [];
  assert.equal(await shareWalk({ title: "T", url: "u" }, { clipboard: { writeText: async text => copied.push(text) } }), "copied");
  assert.deepEqual(copied, ["u"]);

  assert.equal(await shareWalk({ title: "T", url: "u" }, {}), "failed");
});
