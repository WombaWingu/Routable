// One time through a walk, as it really went: what's kept when it ends, whoever or whatever ended it. The route's own
// distance and minutes stay under `planned`; what happened (when it began and ended, which stops were reached) is beside
// them, and nothing here is guessed (docs/architecture/journey-data.md).
import { minutesLabel } from "./directions.mjs";
import { completionFor } from "./profile-store.mjs";
import { distanceM } from "./suggest.mjs";

const names = stops => stops.map(stop => stop.name);

/** The stops reached so far: every one before this one, and this one once you're there, but not the skipped. */
export const reached = ({ step, arrived, skipped = [] }) =>
  Array.from({ length: (step ?? 0) + (arrived ? 1 : 0) }, (_, index) => index).filter(index => !skipped.includes(index));

/** The route's line as far as the last stop reached: the streets after it weren't walked. */
function lineTo(walk, stops) {
  const path = walk.path ?? [];
  let from = 0;
  for (const stop of stops) { // in walking order, so a route that passes a stop twice isn't cut at the wrong time
    let best = from, near = Infinity;
    for (let i = from; i < path.length; i++) {
      const far = distanceM(path[i][0], path[i][1], stop.point[0], stop.point[1]);
      if (far < near) [near, best] = [far, i];
    }
    from = best;
  }
  return stops.length ? path.slice(0, from + 1) : [];
}

/**
 * run: { activityId, startedAt }, the walk session: its id is the record's, so ending, resuming and finishing one walk is
 * one entry. finished: every stop was reached or skipped and Finish tapped; otherwise it ended early (reason: "user", or
 * "timeout" for a walk nobody came back to, closed at its last stop).
 */
export function walkRecord(walk, stats, { run, step, arrived, skipped = [], finished = false, reason = "user", endedAt = new Date().toISOString() }) {
  const visited = finished ? walk.stops.map((_, index) => index).filter(index => !skipped.includes(index)) : reached({ step, arrived, skipped });
  const walked = visited.map(index => walk.stops[index]);
  const took = Math.round((Date.parse(endedAt) - Date.parse(run.startedAt)) / 60_000);
  const plan = completionFor(walk, stats, new Date(endedAt), run.activityId);
  return {
    ...plan,
    status: finished ? "completed" : "ended_early",
    startedAt: run.startedAt ?? null,
    endedAt,
    took: took >= 0 ? Math.max(1, took) : null, // a clock set back, or no start kept: unknown, never made up
    measured: took >= 0,
    planned: { miles: plan.miles, minutes: plan.minutes, stops: walk.stops.length },
    visited,
    skipped,
    walked: walked.map(({ name, note, point, placeId }) => ({ name, note: note ?? "", point, ...(placeId && { placeId }) })),
    // a skipped stop or a T ride makes the walked part unknowable, so an ended-early walk gives no distance
    ...(!finished && { endReason: reason, miles: null, path: lineTo(walk, walked) }),
  };
}

/**
 * Finished walks as Me can show them. A record that says its day in words nobody can read, or has an empty stop or a line that's no line, costs itself and not the page
 * it's on; what's kept isn't touched. One without a day at all is shown as it always was.
 */
export const legible = completions => completions.filter(item => item && (item.completedAt == null || !Number.isNaN(Date.parse(item.completedAt))))
  .map(item => {
    const mended = { title: words(item.title), area: words(item.area), walked: sound(item.walked, Boolean, undefined), path: sound(item.path, at => Array.isArray(at) && at.length > 1 && at.every(Number.isFinite), []) };
    return Object.keys(mended).every(key => mended[key] === item[key]) ? item : { ...item, ...mended };
  });
const words = value => value && typeof value === "object" ? undefined : value;
/** The very same list when all of it will do, what's left of it when not, and `none` for what's no list at all. */
const sound = (list, ok, none) => list == null || Array.isArray(list) && list.every(ok) ? list : Array.isArray(list) ? list.filter(ok) : none;

export const endedEarly = record => record?.status === "ended_early";
/** "Ended at Long Wharf", on a walk that did; null for one walked to its end. */
export const endedAs = record => !endedEarly(record) ? null : record.walked?.length ? `Ended at ${record.walked.at(-1).name}` : "Ended before the first stop";
/** Whether a walk that ended early goes to Your Boston: a stop was reached, or something was made on the way (decision 10). */
export const keepable = (record, made = 0) => record.walked.length > 0 || made > 0;

/** "1.4 mi route · 4 stops · 1 h 10 min": the time out when it was kept, else the route's own, said as an estimate. */
export const factsOf = record => {
  const stops = record.walked?.length ?? record.stops;
  return [Number.isFinite(record.miles) && `${Math.round(record.miles * 10) / 10} mi route`,
    `${stops} ${stops === 1 ? "stop" : "stops"}`,
    record.took ? minutesLabel(record.took) : Number.isFinite(record.minutes) && !endedEarly(record) && `about ${minutesLabel(record.minutes)}`].filter(Boolean).join(" · ");
};

/** What ending now would keep, said before you do (durability spec §9.1). */
export function endPanel(walk, { step, arrived, skipped, photos = 0 }) {
  const been = names(reached({ step, arrived, skipped }).map(index => walk.stops[index]));
  const yours = photos === 1 ? "your photo" : `your ${photos} photos`;
  if (!been.length) return photos ? `You haven’t reached a stop yet. Y${yours.slice(1)} ${photos === 1 ? "goes" : "go"} to your Boston with this walk.`
    : "You haven’t reached a stop yet, so this walk won’t go to your Boston.";
  const [a, b, ...more] = been;
  const who = !b ? a : !more.length ? `${a} and ${b}` : `${a}, ${b} and ${more.length} other ${more.length === 1 ? "stop" : "stops"}`;
  return `${who} ${b ? "go" : "goes"} to your Boston${photos ? `, with ${yours}` : ""}.`;
}
