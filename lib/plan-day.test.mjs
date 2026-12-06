import assert from "node:assert/strict";
import test from "node:test";
import { bostonDayKey, dayWord, holidayOn, hoursNote, keepDay, planDays, planWhen } from "./plan-day.mjs";

const sunMorning = new Date("2026-12-06T15:00:00Z"); // Sun 6 Dec, 10:00 Boston
const lateSat = new Date("2026-12-06T03:00:00Z");    // Sat 5 Dec, 22:00 Boston

test("days start today in Boston time", () => {
  assert.equal(bostonDayKey(lateSat), "2026-12-05");
  const days = planDays(sunMorning);
  assert.equal(days.length, 14);
  assert.deepEqual(days[0], { key: "2026-12-06", label: "Today", isToday: true });
  assert.deepEqual(days[6], { key: "2026-12-12", label: "Sat 12", isToday: false });
  assert.equal(days[13].key, "2026-12-19");
});

test("a picked day falls back to Today when it's past or out of range", () => {
  assert.equal(keepDay("2026-12-12", sunMorning), "2026-12-12");
  assert.equal(keepDay("2026-12-06", sunMorning), null);
  assert.equal(keepDay("2026-12-05", sunMorning), null);
  assert.equal(keepDay("2026-12-20", sunMorning), null);
  assert.equal(keepDay(null, sunMorning), null);
});

test("a picked day and time is that moment in Boston, across daylight saving", () => {
  assert.equal(planWhen(null, 720, sunMorning), sunMorning);
  assert.equal(planWhen("2026-12-13", 720, sunMorning).toISOString(), "2026-12-13T17:00:00.000Z");
  assert.equal(planWhen("2027-03-14", 720, sunMorning).toISOString(), "2027-03-14T16:00:00.000Z");
  assert.equal(planWhen("2026-12-13", 20 * 60 + 15, sunMorning).toISOString(), "2026-12-14T01:15:00.000Z");
});

test("holidays: federal ones plus Christmas Eve and New Year's Eve", () => {
  assert.equal(holidayOn("2026-11-26"), "Thanksgiving");
  assert.equal(holidayOn("2026-12-24"), "Christmas Eve");
  assert.equal(holidayOn("2026-12-25"), "Christmas");
  assert.equal(holidayOn("2026-12-31"), "New Year's Eve");
  assert.equal(holidayOn("2027-01-18"), "Martin Luther King Jr. Day");
  assert.equal(holidayOn("2027-07-05"), null); // observed days are not listed; the 4th itself is
  assert.equal(holidayOn("2027-07-04"), "Independence Day");
  assert.equal(holidayOn("2026-12-12"), null);
  assert.equal(holidayOn("2027-05-31"), "Memorial Day"); // last Monday of May
  assert.equal(holidayOn("2027-05-24"), null);
});

test("the hours note: usual hours on other days, the holiday by name on any day", () => {
  assert.equal(hoursNote(null, sunMorning), null);
  assert.equal(hoursNote("2026-12-12", sunMorning), "Usual hours. Check holidays before you go.");
  assert.equal(hoursNote("2026-12-24", sunMorning), "Christmas Eve: many places close or keep short hours.");
  assert.equal(hoursNote(null, new Date("2026-12-25T15:00:00Z")), "Christmas: many places close or keep short hours.");
  assert.equal(dayWord(null), "now");
  assert.equal(dayWord("2026-12-12"), "on Sat");
});
