import assert from "node:assert/strict";
import test from "node:test";
import { welcomeLines } from "./welcome-lines.mjs";

test("sign-in lines keep each walk's ends and stops, drop points a few metres apart, and round to about a metre", () => {
  const path = [[42.3600001, -71.06], [42.36001, -71.06], [42.3602, -71.06], [42.3610, -71.06], [42.36101, -71.06]];
  const [walk] = welcomeLines([{ path, stops: [{ point: [42.3600001, -71.06] }, { point: [42.36101, -71.06] }] }, { path: [[1, 1]], stops: [] }]);
  assert.deepEqual(walk.path, [[42.36, -71.06], [42.3610, -71.06], [42.36101, -71.06]], "start and end kept, 1 m and 22 m hops dropped");
  assert.deepEqual(walk.stops, [[42.36, -71.06], [42.36101, -71.06]]);
});
