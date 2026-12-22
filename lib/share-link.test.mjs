import assert from "node:assert/strict";
import test from "node:test";
import { resultShareText, sharedWalk, shareWalk, walkIdFromSearch, walkLink } from "./share-link.mjs";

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

test("sharing a result: the share says what happened, and the copy fallback carries the text", async () => {
  const sent = [];
  await shareWalk({ title: "T", text: "We did T with ontheway: X won.", url: "u" }, { share: async data => sent.push(data) });
  assert.deepEqual(sent, [{ title: "T", text: "We did T with ontheway: X won.", url: "u" }]);
  const copied = [];
  await shareWalk({ title: "T", text: "We did T." }, { clipboard: { writeText: async text => copied.push(text) } });
  assert.deepEqual(copied, ["We did T."]);
});

test("the result line names the favorite stop and the finds, and leaves out what didn't happen, never as a share of a total", () => {
  assert.equal(resultShareText({ title: "North End", endedAt: "Old North Church", voice: "we" }), "We walked to Old North Church with ontheway.", "ended early: never the whole walk");
  assert.equal(resultShareText({ title: "Cannoli Showdown", favorite: "Modern Pastry", found: 4, total: 5, voice: "we" }),
    "We did Cannoli Showdown with ontheway. Favorite stop: Modern Pastry. 4 finds.");
  assert.equal(resultShareText({ title: "Market to Harbor", favorite: null, found: 0, total: 0, voice: "i" }), "I did Market to Harbor with ontheway.");
  assert.equal(resultShareText({ title: "Market to Harbor", favorite: "Long Wharf", found: 0, total: 3, voice: "we" }),
    "We did Market to Harbor with ontheway. Favorite stop: Long Wharf.");
});

test("share: photos go along when the phone can share files, and are left out when it can't", async () => {
  const sent = [];
  const files = ["photo"];
  await shareWalk({ title: "T", url: "u", files }, { canShare: () => true, share: async data => sent.push(data) });
  await shareWalk({ title: "T", url: "u", files }, { canShare: () => false, share: async data => sent.push(data) });
  assert.deepEqual(sent.map(data => data.files ?? null), [files, null]);
});

test("share: nobody said who's coming, so no I or we", () => {
  assert.equal(resultShareText({ title: "Market to Harbor" }), "Just did Market to Harbor with ontheway.");
});

test("share links: round trip, and only a share id comes out", async () => {
  const { shareLinkUrl, shareIdFromSearch } = await import("./share-link.mjs");
  const id = "0f8c2a9e-1111-4a2b-9c3d-123456789abc";
  const url = new URL(shareLinkUrl("https://routable.example", id));
  assert.equal(shareIdFromSearch(url.search), id);
  assert.equal(shareIdFromSearch("?walk=x"), null);
});
