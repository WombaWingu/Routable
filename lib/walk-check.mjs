// A walk you've put together yourself, held against the clock and what you said you'd spend: what it comes to, and what to know
// before you go. It never changes the walk; it says. Pure.
import { atArrival, clockWords, VISIT_MIN } from "./availability.mjs";
import { minutesLabel } from "./directions.mjs";
import { closureWords } from "./open-places.mjs";
import { bostonDayKey } from "./plan-day.mjs";
import { walkMinutes } from "./suggest.mjs";

const sum = list => list.reduce((all, n) => all + n, 0);

/**
 * stops: [{ name, placeId, point }], in order. start: the point you set off from, when that isn't the first stop. when: the hour
 * you set off. about(stop): what we know of it, { visitTime, cost, hours, closed, guess }, any part of it, or null.
 * limits: only what somebody set for today, { minutes, budget, leg }; a usual limit of ours is no reason to object.
 * Returns { walkMin, stayMin, totalMin, cost, unpriced (stops whose price nobody knows), guessed (what it costs is only usual for
 * the kind of place), legs, arrive, status, shut (a dated closure in words, or null), notes: [{ kind, index, text }] }, what can't work first.
 */
export function checkWalk(stops, { start = null, when, about, limits = {}, stay = 1 }) {
  const known = stops.map(stop => about(stop) ?? {}), minutes = (a, b) => walkMinutes(a[0], a[1], b[0], b[1]);
  const legs = stops.slice(1).map((stop, i) => minutes(stops[i].point, stop.point));
  const first = start && stops.length ? minutes(start, stops[0].point) : 0;
  const stays = known.map(place => Math.round((place.visitTime ?? VISIT_MIN) * stay));
  let at = first;
  const arrive = stops.map((_, i) => at += i ? stays[i - 1] + legs[i - 1] : 0);
  const shut = known.map((place, i) => closureWords(place, bostonDayKey(new Date(when.getTime() + arrive[i] * 60_000))));
  const states = stops.map((_, i) => shut[i] ? "closed" : atArrival(known[i].hours, when, arrive[i]).state);
  const walkMin = first + sum(legs), stayMin = sum(stays), totalMin = walkMin + stayMin;
  const unpriced = stops.filter((_, i) => !Number.isFinite(known[i].cost)), cost = sum(known.map(place => place.cost ?? 0));

  const notes = [], clock = i => clockWords(new Date(when.getTime() + arrive[i] * 60_000));
  const say = (state, words) => states.forEach((now, index) => {
    if (now === state) notes.push({ kind: state, index, text: `${stops[index].name} ${shut[index] ? `is ${shut[index]}` : `${words}, about ${clock(index)}`}.` });
  });
  say("closed", "is closed when you’d get there");
  if (limits.minutes && totalMin > limits.minutes)
    notes.push({ kind: "time", text: `About ${minutesLabel(totalMin)} in all, longer than the ${minutesLabel(limits.minutes)} you set.` });
  if (limits.budget != null && cost > limits.budget)
    notes.push({ kind: "money", text: limits.budget ? `About $${cost} a person, over the $${limits.budget} you set.` : `About $${cost} a person, and you asked for free.` });
  else if (Number.isFinite(limits.budget) && unpriced.length)
    notes.push({ kind: "money", index: stops.indexOf(unpriced[0]), text: `We don’t know what ${unpriced[0].name} costs.` });
  const longest = Math.max(0, ...legs), to = legs.indexOf(longest) + 1;
  if (limits.leg && longest > limits.leg)
    notes.push({ kind: "far", index: to, text: `${longest} min on foot to ${stops[to].name}, farther than you like to walk at one go.` });
  say("closes-soon", "closes soon after you’d get there");
  return { walkMin, stayMin, totalMin, cost, unpriced: unpriced.length, guessed: known.some(place => place.guess?.includes("cost")), legs, arrive, status: states, shut, notes };
}
