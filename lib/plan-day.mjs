// Planning ahead: which day you're looking at (Today or one of the next 13), the moment that means in Boston, and
// the one-line hours note for it. Days are "YYYY-MM-DD" keys in Boston time; null means Today, i.e. "now".

export const DEFAULT_START_MIN = 720; // 12:00 pm
export const TIME_STEP_MIN = 15;
const DAYS = 14;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const keyFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
const offsetFormat = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" });

const parts = key => key.split("-").map(Number);
const utcOf = key => { const [y, m, d] = parts(key); return Date.UTC(y, m - 1, d); };
const weekdayOf = key => new Date(utcOf(key)).getUTCDay();
const addDays = (key, n) => new Date(utcOf(key) + n * 86_400_000).toISOString().slice(0, 10);

/** "YYYY-MM-DD" for the Boston calendar day `date` falls on. */
export const bostonDayKey = date => keyFormat.format(date);

/** Today, then the next count - 1 days: [{ key, label: "Today" | "Sat 12", isToday }]. */
export function planDays(now, count = DAYS) {
  const today = bostonDayKey(now);
  return Array.from({ length: count }, (_, i) => {
    const key = addDays(today, i);
    return { key, label: i === 0 ? "Today" : `${WEEKDAY[weekdayOf(key)]} ${parts(key)[2]}`, isToday: i === 0 };
  });
}

/** The picked day if it's still one of the coming days after today; otherwise null (Today). */
export function keepDay(dayKey, now) {
  if (!dayKey) return null;
  return planDays(now).some(day => !day.isToday && day.key === dayKey) ? dayKey : null;
}

/** The moment you're planning for: now on Today, else `minutes` past midnight on that Boston day. */
export function planWhen(dayKey, minutes, now) {
  if (!dayKey) return now;
  const [y, m, d] = parts(dayKey);
  // shortcut: the offset is read at noon, so times before 2 am on the two daylight-saving switch days are an hour off;
  // fine for planning a walk, upgrade if events ever start at 1 am on those nights.
  const name = offsetFormat.formatToParts(new Date(Date.UTC(y, m - 1, d, 12))).find(p => p.type === "timeZoneName").value;
  const [, sign, hours, mins = "0"] = name.match(/GMT([+-])(\d+)(?::(\d+))?/);
  const offsetMin = (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(mins));
  return new Date(Date.UTC(y, m - 1, d, 0, minutes) - offsetMin * 60_000);
}

const FIXED = { "01-01": "New Year's Day", "06-19": "Juneteenth", "07-04": "Independence Day", "11-11": "Veterans Day",
  "12-24": "Christmas Eve", "12-25": "Christmas", "12-31": "New Year's Eve" };
// [month, weekday, nth (or "last")]
const NTH = [[1, 1, 3, "Martin Luther King Jr. Day"], [2, 1, 3, "Presidents' Day"], [5, 1, "last", "Memorial Day"],
  [9, 1, 1, "Labor Day"], [10, 1, 2, "Columbus Day"], [11, 4, 4, "Thanksgiving"]];

/** US federal holidays (on the day itself, not the observed day), Christmas Eve and New Year's Eve. */
export function holidayOn(dayKey) {
  const [, m, d] = parts(dayKey);
  const fixed = FIXED[dayKey.slice(5)];
  if (fixed) return fixed;
  const weekday = weekdayOf(dayKey);
  const nth = NTH.find(([month, wd, n]) => month === m && wd === weekday
    && (n === "last" ? parts(addDays(dayKey, 7))[1] !== m : Math.ceil(d / 7) === n));
  return nth ? nth[3] : null;
}

/** The quiet line under the day row: the holiday by name on any day, usual hours on other days, nothing otherwise. */
export function hoursNote(dayKey, now) {
  const holiday = holidayOn(dayKey ?? bostonDayKey(now));
  if (holiday) return `${holiday}: many places close or keep short hours.`;
  return dayKey ? "Usual hours. Check holidays before you go." : null;
}

/** "now" for Today, "on Sat" for another day. */
export const dayWord = dayKey => dayKey ? `on ${WEEKDAY[weekdayOf(dayKey)]}` : "now";
