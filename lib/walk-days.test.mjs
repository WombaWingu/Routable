import test from "node:test";
import assert from "node:assert/strict";
import { nextUp, plansToday, stillPlanned, upcoming, walkIcs, withPlan, withoutPlan } from "./walk-days.mjs";

const now = new Date("2026-12-18T15:00:00Z"); // Fri Dec 18, 10 am in Boston
const walk = { id: "north-end-loop", title: "North End, cannoli to harbor", durationMin: 75, tStation: "Haymarket",
  stops: [{ name: "Mike's Pastry" }, { name: "Paul Revere Mall, Boston" }] };

test("one day per walk: picking again replaces it; saving without a day still saves", () => {
  let plans = withPlan([], { walkId: "a", day: "2026-12-19" }, now);
  plans = withPlan(plans, { walkId: "a", day: "2026-12-20", with: "date" }, now);
  plans = withPlan(plans, { walkId: "b", day: null }, now);
  assert.equal(plans.length, 2);
  assert.equal(plans.find(plan => plan.walkId === "a").day, "2026-12-20");
  assert.equal(withoutPlan(plans, "a").length, 1);
});

test("a planned day is done once its walk was walked to the end on it or later, unless it was picked since", () => {
  const plan = { walkId: "a", day: "2026-12-18", savedAt: "2026-12-18T14:00:00.000Z" };
  const walked = (completedAt, more) => [{ id: "c1", walkId: "a", completedAt, ...more }], noon = "2026-12-18T17:00:00.000Z", late = "2026-12-19T04:30:00.000Z"; // 11.30 pm in Boston
  for (const [why, day, walks, left] of [
    ["walked on the day", {}, walked(noon), 0],
    ["late that night, the next day in UTC", {}, walked(late), 0],
    ["two days after it", {}, walked("2026-12-20T17:00:00.000Z"), 0],
    ["a day an early version kept without a time", { savedAt: undefined }, walked(noon), 0],
    ["nothing walked", {}, [], 1],
    ["another walk", {}, walked(noon, { walkId: "b" }), 1],
    ["ended early: you may go back to it", {}, walked(noon, { status: "ended_early" }), 1],
    ["walked before the day, in Boston", { day: "2026-12-19" }, walked(late), 1],
    ["picked again since, for the same day", { savedAt: "2026-12-18T18:00:00.000Z" }, walked(noon), 1],
    ["saved without a day", { day: null }, walked(noon), 1],
    ["a walk without a time", {}, walked(undefined), 1],
  ]) assert.equal(stillPlanned([{ ...plan, ...day }], walks).length, left, why);
  assert.deepEqual(stillPlanned(undefined, undefined), []);
});

test("today's walks are the ones on today's Boston date; past days drop off", () => {
  const plans = [{ walkId: "a", day: "2026-12-18", startMin: 900 }, { walkId: "b", day: "2026-12-18", startMin: 600 },
    { walkId: "c", day: "2026-12-17" }, { walkId: "d", day: null }];
  assert.deepEqual(plansToday(plans, now).map(plan => plan.walkId), ["b", "a"]);
  assert.deepEqual(upcoming(plans, now).map(plan => plan.walkId), ["a", "b", "d"]);
});

test("the calendar file has the title, the stops and a Boston start time in UTC", () => {
  const ics = walkIcs({ walk, day: "2026-12-19", startMin: 720, url: "https://example.test/?walk=north-end-loop" }, now);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART:20261219T170000Z/); // noon EST = 17:00 UTC
  assert.match(ics, /DTEND:20261219T181500Z/);
  assert.match(ics, /SUMMARY:Walk: North End\\, cannoli to harbor/);
  assert.match(ics, /1\. Mike's Pastry/);
  for (const line of ics.split("\r\n")) assert.ok(line.length <= 75, line);
});

test("Next up: soonest dated plans first, named today / tomorrow / weekday / date; past and undated left out", () => {
  const plans = [{ walkId: "far", day: "2027-01-09" }, { walkId: "sat", day: "2026-12-19" }, { walkId: "today-late", day: "2026-12-18", startMin: 1080 },
    { walkId: "today", day: "2026-12-18", startMin: 600 }, { walkId: "tomorrow", day: "2026-12-19" }, { walkId: "past", day: "2026-12-17" }, { walkId: "someday", day: null }];
  const list = nextUp(plans, now, 10);
  assert.deepEqual(list.map(plan => plan.walkId), ["today", "today-late", "sat", "tomorrow", "far"]);
  assert.deepEqual(list.map(plan => plan.label), ["Today", "Today", "Tomorrow", "Tomorrow", "Sat, Jan 9"]);
  assert.equal(nextUp([{ walkId: "x", day: "2026-12-22" }], now)[0].label, "Tuesday");
  assert.equal(nextUp(plans, now).length, 3);
});
