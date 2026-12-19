import test from "node:test";
import assert from "node:assert/strict";
import { nextUp, plansToday, upcoming, walkIcs, withPlan, withoutPlan } from "./walk-days.mjs";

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
