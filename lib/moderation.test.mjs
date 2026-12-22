import test from "node:test";
import assert from "node:assert/strict";
import { caseWords, decideReport, holdBack, openReports } from "./moderation.mjs";

const item = { kind: "comment", target: "c1", person: "p1", name: " ", username: "cy_c", place: "Cannoli", last_at: "2026-12-21T12:00:00.123456+00:00", decision: 7, person_decision: null };
const client = answer => { const calls = []; return { calls, rpc: async (name, args) => { calls.push([name, args]); return answer; } }; };

test("a case names the person and the place it was said, and nothing more of a conversation", () => {
  assert.deepEqual(caseWords(item), { title: "cy_c’s comment", where: "On “Cannoli”" });
  assert.deepEqual(caseWords({ ...item, place: null }), { title: "cy_c’s comment", where: null }); // its walk is gone
  assert.match(caseWords({ ...item, kind: "message", place: null }).where, /stays private/);
  assert.equal(caseWords({ kind: "share", name: null, username: null, place: "public" }).title, "Someone’s walk");
});
test("a decision covers only the reports that were read, and says which decision it follows; holding a person back from their comment closes no report about them", async () => {
  const sent = client({ data: null, error: null });
  await decideReport(sent, item, true, "  why ");
  await holdBack(sent, item, true);
  await holdBack(sent, { ...item, kind: "person", target: "p1" }, false);
  assert.deepEqual(sent.calls.map(([, args]) => args), [
    { kind: "comment", target: "c1", hide: true, note: "why", seen: item.last_at, decision: 7 },
    { kind: "person", target: "p1", hide: true, note: null, seen: "-infinity", decision: null },
    { kind: "person", target: "p1", hide: false, note: null, seen: item.last_at, decision: null },
  ]);
});
test("no Reports row for anyone else, nor when the database hasn't got it", async () => {
  assert.equal(await openReports(client({ data: null, error: null })), null);
  assert.equal(await openReports(client({ data: null, error: { code: "PGRST202" } })), null);
  assert.equal(await openReports(client({ data: 0, error: null })), 0);
});
