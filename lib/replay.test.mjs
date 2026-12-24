import assert from "node:assert/strict";
import test from "node:test";
import { beatAt, buildStory, cameraAt, canReplay, chapters, drawnAt, shotsForCompletion, storyFromShare, timeline, whenLine } from "./replay.mjs";

// a walk along Hanover St, about 600 m north-east
const path = [[42.3605, -71.0560], [42.3620, -71.0550], [42.3635, -71.0540], [42.3650, -71.0530]];
const walk = { id: "w1", title: "North End", area: "North End", stops: [
  { name: "Mike's", point: [42.3605, -71.0560], note: "Cannoli" },
  { name: "Old North", point: [42.3635, -71.0540] },
  { name: "Langone", point: [42.3650, -71.0530] },
] };
const completion = { id: "c1", walkId: "w1", title: "North End", area: "North End", path, stops: 3, miles: 0.4, minutes: 12,
  completedAt: "2026-12-12T20:30:00.000Z" }; // 3:30 pm in Boston

test("the photos of a finish are the run that ended at it, not an earlier or later time through the walk", () => {
  const shot = (run, at) => ({ photo: "data:x", run, at, from: null, to: "Old North" });
  const album = { w1: { title: "North End", shots: [
    shot("old", "2026-12-05T18:00:00.000Z"),
    shot("this", "2026-12-12T20:10:00.000Z"), shot("this", "2026-12-12T20:20:00.000Z"),
    shot("later", "2026-12-12T23:00:00.000Z"),
  ] } };
  const earlier = { ...completion, id: "c0", completedAt: "2026-12-05T18:30:00.000Z" };
  assert.deepEqual(shotsForCompletion(album, completion, [completion, earlier]).map(s => s.at), ["2026-12-12T20:10:00.000Z", "2026-12-12T20:20:00.000Z"]);
  assert.deepEqual(shotsForCompletion(album, earlier, [completion, earlier]).map(s => s.run), ["old"]);
  // the same walk finished again later with no photos: it never borrows the photos of the time before
  const again = { ...completion, id: "c2", completedAt: "2026-12-13T15:00:00.000Z" };
  assert.deepEqual(shotsForCompletion(album, again, [completion, earlier, again]), []);
  assert.deepEqual(shotsForCompletion({}, completion), []);
});

test("a replay needs a line: a route, or two stops", () => {
  assert.equal(canReplay(completion), true);
  assert.equal(canReplay({ ...completion, path: [] }, walk), true);
  assert.equal(canReplay({ ...completion, path: [] }, { stops: [walk.stops[0]] }), false);
  assert.equal(buildStory({ completion: { ...completion, path: null } }), null);
});

test("stops keep walking order on the line, and photos go where they were taken, else on their stretch", () => {
  const shots = [
    { photo: "a", at: "2026-12-12T20:10:00Z", from: "Mike's", to: "Old North", prompt: "Something red" },
    { photo: "b", at: "2026-12-12T20:12:00Z", from: "Mike's", to: "Old North" },
    { photo: "c", at: "2026-12-12T20:20:00Z", point: [42.3645, -71.0534], from: "Old North", to: "Langone" },
    { photo: "d", at: "2026-12-12T20:25:00Z", from: "Nowhere", to: "Elsewhere" },
  ];
  const story = buildStory({ completion, walk, shots });
  assert.deepEqual(story.stops.map(s => s.name), ["Mike's", "Old North", "Langone"]);
  assert.ok(story.stops[0].at < story.stops[1].at && story.stops[1].at < story.stops[2].at);
  const [a, b, c] = story.moments;
  // two on one stretch share it, in the order taken, between its stops
  assert.ok(story.stops[0].at < a.at && a.at < b.at && b.at < story.stops[1].at);
  assert.equal(a.alt, "Something red");
  assert.equal(c.exact, true); // location was on: pinned where it was taken
  assert.ok(c.at > story.stops[1].at);
  // a photo that fits nowhere on the line goes to the ending, never to a made-up spot
  assert.deepEqual(story.loose.map(item => item.src), ["d"]);
});

test("the facts are what was kept: stops, miles and photos, never a time that wasn't measured", () => {
  const story = buildStory({ completion, walk, shots: [{ photo: "a", at: "2026-12-12T20:10:00Z", to: "Old North" }] });
  // an older finish kept a count only: its stops are the plan's, and the distance is always the route's, never measured
  assert.deepEqual(story.facts, ["3 stops planned", "0.4 mi planned route", "1 photo"]);
  assert.equal(story.stopsState, "planned");
  assert.equal(story.facts.some(fact => /min|h\b/.test(fact)), false);
  const kept = buildStory({ completion: { ...completion, walked: walk.stops }, walk });
  assert.deepEqual(kept.facts, ["3 stops", "0.4 mi planned route"]);
  assert.equal(kept.stopsState, "visited");
  assert.match(kept.legend[0], /planned route, not a GPS track/);
  assert.match(story.legend.join(" "), /shown as planned/);
  assert.match(story.legend.join(" "), /stretch they were taken on/); // its one photo has no location
  assert.equal(story.moments[0].where, "Somewhere on the way to Old North");
});

test("a walk logged by hand: its places were named by the walker, so they're reached; the log's filler notes stay out", () => {
  const notes = walk.stops.map((stop, i) => ({ ...stop, note: i ? "A stop on this walk." : "Where this walk started." }));
  const story = buildStory({ completion: { ...completion, category: "Logged excursion" }, walk: { ...walk, stops: notes } });
  assert.equal(story.stopsState, "visited");
  assert.deepEqual(story.facts, ["3 stops", "0.4 mi route"]);
  assert.ok(story.stops.every(stop => stop.note === ""));
  assert.doesNotMatch(story.legend.join(" "), /saved before|planned/);
  // a walk with friends marked walked: planned, and it says why without inventing "before"
  const marked = buildStory({ completion: { ...completion, walkId: "lobby:1" }, walk });
  assert.equal(marked.stopsState, "planned");
  assert.match(marked.legend.join(" "), /marked as walked/);
});

test("a friend's shared walk replays from the share alone: its stops, the day it was shared, its one photo", () => {
  const share = { id: "s1", title: "Their loop", area: "North End", minutes: 40, shared_on: "2026-12-19", owner: "them",
    stops: walk.stops.map(({ name, point }, i) => ({ name, point, placeId: `p${i}` })) };
  const story = storyFromShare(share, { photo: "https://signed/x.jpg", sharedOn: "Shared yesterday" });
  assert.equal(story.stopsState, "shared");
  assert.equal(story.when, "Shared yesterday");
  assert.equal(story.light, null);
  assert.equal(story.straight, true);
  assert.deepEqual(story.facts, ["3 stops", "1 photo"]);
  assert.deepEqual(story.others, []);
  assert.deepEqual(story.moments, []); // no location on a shared photo: it is never pinned
  assert.equal(story.loose[0].src, "https://signed/x.jpg");
  assert.equal(storyFromShare({ ...share, stops: share.stops.slice(0, 1) }), null);
});

test("the opening says the day and the light it ended in, in Boston time", () => {
  assert.deepEqual(whenLine("2026-12-12T20:30:00.000Z", new Date("2026-12-20")), { light: "afternoon", line: "Saturday afternoon · Dec 12" });
  assert.equal(whenLine("2026-12-13T02:00:00.000Z", new Date("2026-12-20")).light, "night"); // 9 pm
  assert.equal(whenLine("2026-12-13T07:30:00.000Z", new Date("2026-12-20")).light, "night"); // 2:30 am
  assert.match(whenLine("2025-06-01T14:00:00.000Z", new Date("2026-12-20")).line, /^Sunday morning · Jun 1, 2025$/);
});

test("the timeline has no gaps, draws the line forward only, and ends with the city when there are other walks", () => {
  const story = buildStory({ completion, walk, shots: [{ photo: "a", at: "2026-12-12T20:10:00Z", from: "Mike's", to: "Old North" }],
    others: [[[42.35, -71.06], [42.351, -71.061]]] });
  const plan = timeline(story);
  plan.beats.forEach((beat, i) => { if (i) assert.equal(beat.start, plan.beats[i - 1].end); });
  assert.deepEqual([plan.beats[0].kind, plan.beats.at(-2).kind, plan.beats.at(-1).kind], ["opening", "reflect", "city"]);
  assert.equal(plan.beats.filter(beat => beat.kind === "photo").length, 1);
  let last = 0;
  for (let t = 0; t <= plan.total; t += 50) { const f = drawnAt(plan.beats, t); assert.ok(f >= last - 1e-9, `t=${t}`); last = f; }
  assert.equal(drawnAt(plan.beats, plan.total + 1000), 1);
  assert.equal(beatAt(plan.beats, plan.total + 1).beat.kind, "city");
  assert.equal(timeline({ ...story, others: [] }).beats.at(-1).kind, "reflect");
});

test("the camera never jumps between frames, and holds still under reduced motion", () => {
  const story = buildStory({ completion, walk });
  const plan = timeline(story);
  let prev = cameraAt(story, plan, 0);
  for (let t = 16; t <= plan.total; t += 16) {
    const cam = cameraAt(story, plan, t);
    assert.ok(Math.hypot(cam.x - prev.x, cam.y - prev.y) < 40, `moved too far at ${t}`);
    assert.ok(Math.abs(Math.log(cam.span / prev.span)) < 0.05, `zoomed too fast at ${t}`);
    prev = cam;
  }
  const still = [0, plan.total / 2, plan.total].map(t => cameraAt(story, plan, t, { still: true }));
  assert.deepEqual(still[0], still[1]);
  assert.deepEqual(still[1], still[2]);
});

test("chapters are the opening, each stop and photo, and the ending, in time order", () => {
  const story = buildStory({ completion, walk, shots: [{ photo: "a", at: "2026-12-12T20:10:00Z", from: "Mike's", to: "Old North" }] });
  const plan = timeline(story);
  const marks = chapters(plan);
  assert.equal(marks[0], 0);
  assert.equal(marks.length, 1 + 3 + 1 + 1);
  assert.deepEqual([...marks].sort((a, b) => a - b), marks);
});

test("past ten photos, the rest are pinned on the way without a moment of their own", () => {
  const shots = Array.from({ length: 14 }, (_, i) => ({ photo: String(i), at: `2026-12-12T20:${String(10 + i).padStart(2, "0")}:00Z`, from: "Mike's", to: "Langone" }));
  const plan = timeline(buildStory({ completion, walk, shots }));
  assert.equal(plan.beats.filter(beat => beat.kind === "photo").length, 10);
  assert.ok(plan.total < 60_000);
});

test("photos match their finish by the walk session's id first; older ones by time, never from an attempt ended hours before", () => {
  const shot = (run, at) => ({ photo: `p-${run}-${at}`, run, at, to: "Old North" });
  const tagged = { w1: { shots: [shot("c1", "2026-12-12T19:00:00.000Z"), shot("other", "2026-12-12T20:20:00.000Z")] } };
  assert.deepEqual(shotsForCompletion(tagged, completion, [completion]).map(s => s.run), ["c1"]); // exact, whatever the time
  // no run id (a reload mid-walk before 20 Dec): every one of them on the way counts, not just one
  const untagged = { w1: { shots: [shot(null, "2026-12-12T20:05:00.000Z"), shot(null, "2026-12-12T20:15:00.000Z"), shot(null, "2026-12-12T20:25:00.000Z")] } };
  assert.equal(shotsForCompletion(untagged, completion, [completion]).length, 3);
  // an attempt ended at 10 am lends nothing to a 3:30 pm finish
  const ended = { w1: { shots: [shot("morning", "2026-12-12T15:10:00.000Z")] } };
  assert.deepEqual(shotsForCompletion(ended, completion, [completion]), []);
  // a photo tagged with another finish's id stays with that finish
  const theirs = { w1: { shots: [shot("c9", "2026-12-12T20:10:00.000Z")] } };
  assert.deepEqual(shotsForCompletion(theirs, completion, [completion, { ...completion, id: "c9" }]), []);
});

test("only the stops a finish visited are named: skipped ones never, and an edited walk's new stops never", () => {
  const walked = [walk.stops[0], walk.stops[2]].map(({ name, point }) => ({ name, note: "", point }));
  const story = buildStory({ completion: { ...completion, walked }, walk });
  assert.deepEqual(story.stops.map(s => s.name), ["Mike's", "Langone"]);
  assert.equal(story.facts[0], "2 stops");
  // an older finish with a count only: the walk's stops if it still has that many, else none at all
  assert.equal(buildStory({ completion, walk }).stops.length, 3);
  const edited = { ...walk, stops: [...walk.stops, { name: "New", point: [42.366, -71.052] }] };
  assert.equal(buildStory({ completion, walk: edited }).stops.length, 0);
});

test("a walk with no recorded hour says the day alone; a line joined stop to stop says so", () => {
  const logged = buildStory({ completion: { ...completion, category: "Logged excursion" }, walk, now: new Date("2026-12-20T17:00:00Z") });
  assert.equal(logged.when, "Saturday · Dec 12");
  assert.equal(buildStory({ completion: { ...completion, category: "Logged excursion" }, walk, now: new Date("2027-01-20T17:00:00Z") }).when, "Saturday · Dec 12, 2026", "looked back at from another year");
  assert.equal(logged.light, null);
  assert.equal(buildStory({ completion, walk }).straight, false);
  assert.equal(buildStory({ completion: { ...completion, path: [] }, walk }).straight, true);
  const lobby = buildStory({ completion: { ...completion, walkId: "lobby:9", path: walk.stops.map(s => s.point) }, walk: null, now: new Date("2026-12-20T17:00:00Z") });
  assert.equal(lobby.straight, true);
  assert.equal(lobby.when, "Saturday · Dec 12");
  assert.equal(lobby.stops.length, 0); // no walk to name them from, no record of them: the line alone
});
