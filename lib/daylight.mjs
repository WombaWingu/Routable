// Outdoors after dark (docs/architecture/temporal-data.md): two facts, never one. When a park may be entered is the city's rule;
// whether there's light to see it by is the sun's. Dark isn't closed, and neither says anything about safety. No service, no clock.
import { openWindows } from "./availability.mjs";
import { bostonDayKey } from "./plan-day.mjs";

const RAD = Math.PI / 180, BOSTON = [42.3601, -71.0589], DAY_MS = 86_400_000;
/**
 * Sunrise, sunset and civil dawn and dusk (the sun six degrees down: light enough to see by without lamps) in Boston on the
 * Boston day of `when`, by the sunrise equation, within a minute or two. Dates.
 */
export function sunTimes(when) {
  const [y, m, d] = bostonDayKey(when).split("-").map(Number), [lat, lng] = BOSTON;
  const j = (Date.UTC(y, m - 1, d, 12) - lng / 360 * DAY_MS) / DAY_MS + 2440587.5 - 2451545; // that day's mean solar noon in Boston, days from J2000
  const M = (357.5291 + 0.98560028 * j) % 360, C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const L = (M + C + 180 + 102.9372) % 360, noon = j + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * L * RAD), dec = Math.asin(Math.sin(L * RAD) * Math.sin(23.4397 * RAD));
  const at = (altitude, side) => {
    const w = Math.acos((Math.sin(altitude * RAD) - Math.sin(lat * RAD) * Math.sin(dec)) / (Math.cos(lat * RAD) * Math.cos(dec))) / RAD;
    return new Date(Math.round((noon + side * w / 360 + 2451545 - 2440587.5) * DAY_MS));
  };
  return { dawn: at(-6, -1), sunrise: at(-0.833, -1), sunset: at(-0.833, 1), dusk: at(-6, 1) };
}

/** Civil dawn to dusk as [from, to] minutes after `when`, for each day that touches the next `horizon` minutes, and the one before. */
export function lightWindows(when, horizon = 1440) {
  return [-1, 0, 1, 2, 3].map(days => sunTimes(new Date(when.getTime() + days * DAY_MS))).map(({ dawn, dusk }) => [Math.round((dawn - when) / 60_000), Math.round((dusk - when) / 60_000)])
    .filter(([from, to]) => to > -1440 && from < horizon).filter((w, i, all) => all.findIndex(o => o[0] === w[0]) === i);
}

// The city's parks: nobody may "enter, or remain in, any public park between the hours of 11:30 p.m. and 6:00 a.m.", except to go
// through it on its walks (boston.gov, Parks rules and regulations, section 1(f), updated 30 Oct 2025, read 24 Dec 2026). Only
// for the parks the city's Parks Department runs (our list's `entry: "city"`): a state park, the Arboretum or a private plaza has rules
// of its own we haven't read.
export const CITY_PARK_HOURS = Object.freeze({ periods: [0, 1, 2, 3, 4, 5, 6].map(day => ({ open: { day, hour: 6, minute: 0 }, close: { day, hour: 23, minute: 30 } })) });
/** Parks and squares somebody has said are fine after dark (a lit waterfront, a square with people in it), by the id our walks or our list have for them. None yet: the founder names them. */
export const LIT = new Set();
const overlap = (a, b) => a.flatMap(([f, t]) => b.map(([g, u]) => [Math.max(f, g), Math.min(t, u)])).filter(([f, t]) => f < t);

/**
 * When an outdoor place can be suggested, as openWindows answers. Real hours, if it has any, win: a closure stays a closure.
 * Else when it may be entered (the city's parks rule, or no limit when nobody's said) and, unless it's on the list of places fine
 * after dark (`lit`), only while there's light.
 */
export function outdoorWindows(place, when, horizon = 1440, { lit = null } = {}) {
  if (place.hours?.periods?.length) return openWindows(place.hours, when, horizon);
  const entry = place.entry === "city" ? openWindows(CITY_PARK_HOURS, when, horizon) : null;
  if (lit?.has(place.placeId)) return entry;
  const light = lightWindows(when, horizon);
  return entry ? overlap(entry, light) : light;
}

/**
 * The same for a walk we put together ourselves (lib/more-walks.mjs): nobody is sent anywhere outdoors in the dark, whatever hours are
 * listed for it, unless it's one of LIT. A closure stays a closure.
 */
export function inLight(place, when, horizon = 1440) {
  const open = outdoorWindows(place, when, horizon, { lit: LIT });
  return open && !LIT.has(place.placeId) ? overlap(open, lightWindows(when, horizon)) : open;
}
