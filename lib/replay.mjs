// Journey Replay: one finished walk retold as a short sequence (app/journey-replay.jsx). This module is pure: it turns
// what the app already kept (the walk's route, its stops, your photos on the way, your other finished walks) into a
// story, and the story into a timeline where every frame is a function of the time t. So pause, skip, scrub, Watch
// again and reduced motion are all just "draw the frame at t", and nothing in it can drift.
//
// Honesty (the founder's rule, PROGRESS R7): a finish keeps the walk's planned route line, not a GPS track, so the
// line is never called "where you walked". A photo is pinned where it was taken only if location was on; otherwise it
// sits on the stretch it was taken on (it knows the two stops). Photos with neither go to the ending, off the map.

const R = 6371000, RAD = Math.PI / 180;
const isPoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);

// ---------- which photos belong to this finish ----------

/**
 * The photos taken on the time through the walk that ended in this completion. Since 20 Dec a shot's run is the walk
 * session's id, which is also the completion's id, so those match exactly. Older shots (a per-screen run id, or none
 * after a reload) are matched by time: taken after the previous finish of the same walk, at most 4 hours before this
 * one, and of those runs only the latest, so an attempt ended earlier that day never lends its photos.
 */
export function shotsForCompletion(album, completion, completions = []) {
  const shots = album?.[completion?.walkId]?.shots ?? [];
  if (!shots.length || !completion?.completedAt) return [];
  const byTime = list => list.slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const exact = shots.filter(shot => shot.run === completion.id);
  if (exact.length) return byTime(exact);
  const ids = new Set(completions.map(item => item.id));
  const end = Date.parse(completion.completedAt) + 2 * 60_000; // the last photo can land a moment after Finish
  const before = completions
    .filter(item => item.walkId === completion.walkId && item.id !== completion.id && item.completedAt < completion.completedAt)
    .map(item => Date.parse(item.completedAt)).sort((a, b) => b - a)[0] ?? -Infinity;
  const near = shots.filter(shot => {
    const at = Date.parse(shot.at);
    return !ids.has(shot.run) && at > before && at <= end && end - at <= 4 * 3600_000;
  });
  const latest = near.filter(shot => shot.run).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]?.run;
  return byTime(near.filter(shot => !shot.run || shot.run === latest));
}

// ---------- geometry: metres on a flat plane around the walk ----------

/** A projection to metres (x east, y south, so it draws straight into SVG) centred on `origin` [lat, lng]. */
export function projector([lat0, lng0]) {
  const kx = Math.cos(lat0 * RAD) * R * RAD, ky = R * RAD;
  return ([lat, lng]) => [(lng - lng0) * kx, -(lat - lat0) * ky];
}

/** A polyline with its length, a point at any fraction of it, and the fraction nearest any point. */
export function measure(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = lengths.at(-1) || 1e-9;
  function pointAt(f) {
    const d = Math.min(1, Math.max(0, f)) * total;
    let i = 1;
    while (i < points.length - 1 && lengths[i] < d) i++;
    const span = lengths[i] - lengths[i - 1] || 1e-9, k = (d - lengths[i - 1]) / span;
    return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * k, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * k];
  }
  // nearest point on the line; `after`: search only from this fraction on, so a walk that doubles back keeps its order
  function nearest([x, y], after = 0) {
    let best = { f: after, d: Infinity };
    for (let i = 1; i < points.length; i++) {
      if (lengths[i] < after * total) continue;
      const [ax, ay] = points[i - 1], [bx, by] = points[i];
      const vx = bx - ax, vy = by - ay, len2 = vx * vx + vy * vy || 1e-9;
      const k = Math.min(1, Math.max(0, ((x - ax) * vx + (y - ay) * vy) / len2));
      const d = Math.hypot(x - (ax + vx * k), y - (ay + vy * k));
      const f = (lengths[i - 1] + (lengths[i] - lengths[i - 1]) * k) / total;
      if (d < best.d && f >= after) best = { f, d };
    }
    return best;
  }
  return { total, lengths, pointAt, nearest };
}

export function bounds(lines, pad = 0) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const line of lines) for (const [x, y] of line) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  if (!Number.isFinite(minX)) return null;
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

// ---------- the story ----------

const DAY_PARTS = [[5, "morning"], [12, "afternoon"], [17, "evening"], [21, "night"]];
// Each is made once, when it's first wanted: making one costs more than all the rest of a visit, and Me asks for every visit there is.
const inBoston = how => { let format; return date => (format ??= new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", ...how })).format(date); };
const hourOf = inBoston({ hour: "numeric", hourCycle: "h23" }), weekdayOf = inBoston({ weekday: "long" }), dayOf = inBoston({ month: "short", day: "numeric" }), datedOf = inBoston({ month: "short", day: "numeric", year: "numeric" });

/**
 * When it ended, in Boston: the light the replay is lit by, and its first line ("Saturday afternoon · Dec 14").
 * timed: false for a walk whose hour nobody recorded (a logged walk keeps a date only; a friends' walk is marked walked
 * whenever it's swiped): then the day alone, and no light.
 */
export function whenLine(iso, now = new Date(), timed = true) {
  const date = new Date(iso);
  const hour = Number(hourOf(date));
  const part = [...DAY_PARTS].reverse().find(([from]) => hour >= from)?.[1] ?? "night"; // 0–5 is still night
  const weekday = weekdayOf(date), day = (date.getFullYear() !== now.getFullYear() ? datedOf : dayOf)(date);
  return timed ? { light: part, line: `${weekday} ${part} · ${day}` } : { light: null, line: `${weekday} · ${day}` };
}

/** Whether a finish knows its hour: only a walk finished live in the app does. */
export const finishedLive = completion =>
  completion?.category !== "Logged excursion" && !String(completion?.walkId ?? "").startsWith("lobby:");

/** Whether a finished walk has a line to replay: a route of two points or more, or two stops to draw between. */
export function canReplay(completion, walk = null) {
  return (completion?.path ?? []).filter(isPoint).length > 1 || stopsWalked(completion, walk).length > 1;
}

/**
 * The stops this finish visited, with names and points. Since 20 Dec a finish keeps them (`completion.walked`, skipped
 * stops left out). An older finish has only a count, so the walk's stops are used only when it still has that many;
 * otherwise (the walk was edited, or is gone) none are named or lit.
 */
export function stopsWalked(completion, walk = null) {
  const kept = Array.isArray(completion?.walked) ? completion.walked : (walk?.stops ?? []).length === completion?.stops ? walk.stops : [];
  // a logged walk's notes are the log's own filler ("A stop on this walk."), not the walker's words
  return kept.filter(stop => isPoint(stop?.point)).map(stop => logged(completion) ? { ...stop, note: "" } : stop);
}
const logged = completion => completion?.category === "Logged excursion";
/**
 * Where a finish's stops come from, which decides what they may claim: "visited" (kept at the finish, or logged by hand:
 * the walker named every place), or "planned" with why: "marked" (a walk with friends, marked walked) or "older" (a
 * finish from before stops were kept, which kept only a count).
 */
export function stopsSource(completion) {
  if (Array.isArray(completion?.walked) || logged(completion)) return { state: "visited" };
  return { state: "planned", why: String(completion?.walkId ?? "").startsWith("lobby:") ? "marked" : "older" };
}

/**
 * Everything the replay draws, in metres around the walk.
 * completion: the finish (profile.completions); walk: the walk it was (its stops), or null when it's gone;
 * shots: shotsForCompletion(); others: your other finishes' lines (lat/lng), for the ending.
 */
export function buildStory({ completion, walk = null, shots = [], others = [], uploaded = [], now = new Date() }) {
  if (!canReplay(completion, walk)) return null;
  const named = stopsWalked(completion, walk);
  const routed = (completion.path ?? []).filter(isPoint).length > 1;
  const route = routed ? completion.path.filter(isPoint) : named.map(stop => stop.point);
  // a friends' walk keeps its stops as its path, and a finish with no path is joined stop to stop: neither is streets
  const straight = !routed || String(completion.walkId ?? "").startsWith("lobby:");
  const all = [...route, ...named.map(stop => stop.point)];
  const origin = [all.reduce((s, p) => s + p[0], 0) / all.length, all.reduce((s, p) => s + p[1], 0) / all.length];
  const to = projector(origin);
  const line = route.map(to);
  const path = measure(line);

  // stops in walking order; each is found on the line after the one before it
  let after = 0;
  const stops = named.map((stop, index) => {
    const hit = path.nearest(to(stop.point), after);
    after = hit.f;
    return { index, name: stop.name, note: stop.note || "", at: hit.f, xy: to(stop.point) };
  });

  // photos: where they were taken (location on, and near the line), else on their stretch, else to the ending
  const stretchOf = name => stops.find(stop => stop.name === name);
  const placed = [], loose = [];
  for (const shot of shots) {
    const where = isPoint(shot.point) ? to(shot.point) : null;
    const hit = where ? path.nearest(where) : null;
    if (hit && hit.d < 250) { placed.push({ shot, at: hit.f, xy: where, exact: true }); continue; }
    const end = stretchOf(shot.to), start = stretchOf(shot.from);
    if (end) { placed.push({ shot, stretch: [start?.at ?? 0, end.at], key: `${shot.from}>${shot.to}` }); continue; }
    loose.push({ shot });
  }
  // several photos on one stretch share it evenly, in the order they were taken
  const byStretch = new Map();
  for (const item of placed.filter(item => item.stretch)) byStretch.set(item.key, [...(byStretch.get(item.key) ?? []), item]);
  for (const group of byStretch.values()) group.forEach((item, k) => {
    const [a, b] = item.stretch;
    item.at = a + (b - a) * (k + 1) / (group.length + 1);
    item.xy = path.pointAt(item.at);
  });
  const moments = placed.sort((a, b) => a.at - b.at).map(({ shot, at, xy, exact = false }, index) => ({
    index, at, xy, exact, src: shot.photo, remote: Boolean(shot.inAccount), prompt: shot.prompt ?? null,
    alt: shot.prompt ?? (shot.to ? `On the way to ${shot.to}` : "On the way"),
    // where it sits, said plainly: a pin is only exact when the phone knew where the photo was taken
    where: exact ? "Taken here" : shot.to ? `Somewhere on the way to ${shot.to}` : "Somewhere on the way",
    tilt: [-3.5, 2.5, -1.5, 3, -2.5, 1.5][index % 6], // prints pinned on the map, never quite square
  }));

  const othersXY = others.map(points => points.filter(isPoint).map(to)).filter(points => points.length > 1);
  const when = whenLine(completion.completedAt, now, finishedLive(completion));
  const photoCount = shots.length + uploaded.length;
  // visited: the finish kept the stops reached. planned: an older finish kept only a count, so its stops are the plan's
  const source = stopsSource(completion), stopsState = source.state;
  const stopCount = Array.isArray(completion.walked) ? completion.walked.length : completion.stops ?? named.length;
  const miles = completion.miles;
  const facts = [
    stopCount > 0 && `${stopCount} ${stopCount === 1 ? "stop" : "stops"}${stopsState === "planned" ? " planned" : ""}`,
    // the distance is the itinerary's, never measured: say which
    Number.isFinite(miles) && (straight ? `about ${miles < 0.1 ? "0.1" : miles} mi stop to stop`
      : `${miles < 0.1 ? "under 0.1" : miles} mi ${logged(completion) ? "route" : "planned route"}`),
    photoCount > 0 && `${photoCount} ${photoCount === 1 ? "photo" : "photos"}`,
  ].filter(Boolean);
  const legend = [
    straight ? "The line joins the stops in order; it isn’t the streets walked."
      : logged(completion) ? "The line and distance are a walking route between the places you logged, not a GPS track."
      : completion.status === "ended_early" ? "The line is the planned route as far as the last stop you reached, not a GPS track."
      : "The line and distance are the planned route, not a GPS track. A skipped stop’s legs are still in the distance.",
    stopsState === "planned" && named.length > 0 && (source.why === "marked"
      ? "This walk was marked as walked, so its stops are shown as planned."
      : "This walk was saved before ontheway kept which stops you reached, so they’re shown as planned."),
    moments.some(moment => !moment.exact) && "Photos without a location sit along the stretch they were taken on.",
  ].filter(Boolean);
  return {
    title: completion.title, area: completion.area ?? walk?.area ?? null, when: when.line, light: when.light, facts, legend,
    day: whenLine(completion.completedAt, now, false).line, // the date alone, for a postcard: no part of the day
    stopsState, origin, line, straight, length: path.total, path, stops, moments,
    loose: [...loose.map(({ shot }) => ({ src: shot.photo, alt: shot.prompt ?? "On the way" })), ...uploaded],
    others: othersXY,
  };
}

/**
 * A friend's shared walk, replayed from exactly what the share holds (lib/social.mjs shareProjection): the title, the
 * area, its named stops in order, the day it was shared and, if they chose one, one photo with no location. Nothing
 * else of theirs (no route, times, other walks or photos) is ever looked up, and none of yours is mixed in.
 */
export function storyFromShare(share, { photo = null, sharedOn = "", now = new Date() } = {}) {
  const stops = (share?.stops ?? []).filter(stop => isPoint(stop?.point)).map(({ name, point }) => ({ name, note: "", point }));
  if (stops.length < 2) return null;
  const story = buildStory({
    completion: { id: `share:${share.id}`, walkId: `share:${share.id}`, title: share.title, area: share.area ?? null, path: [], walked: stops, completedAt: now.toISOString() },
    uploaded: photo ? [{ src: photo, alt: `The photo shared with ${share.title}`, remote: true }] : [], now,
  });
  return { ...story, when: sharedOn, day: sharedOn, light: null, stopsState: "shared",
    facts: [`${stops.length} stops`, photo && "1 photo"].filter(Boolean),
    legend: ["Their stops, joined in order. The streets they walked, their times and their other walks stay with them."] };
}

// ---------- the timeline ----------

export const BEATS = {
  opening: 2600,   // the title over the city, before anything moves
  depart: 1300,    // down to street level at the first stop
  stop: 1300,      // a stop's name sets
  photo: 2300,     // a photo develops out of the map and goes back to its spot
  reflect: 3000,   // the whole walk, drawn
  city: 3400,      // this walk among your others
  maxPhotos: 10,   // past this, a photo is pinned on the way without a moment of its own
};

const easeInOut = k => k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
const easeOut = k => 1 - (1 - k) ** 3;

/**
 * The replay's beats in order, each { kind, start, end, at?, index? }: opening, depart, then legs that draw the line
 * between events (stops and photos, each pausing the line), reflect, and city when there are other walks.
 */
export function timeline(story) {
  const drawMs = Math.min(12000, Math.max(5000, story.length * 3)); // ~3 s a kilometre, never rushed, never a slog
  const events = [
    ...story.stops.map(stop => ({ kind: "stop", at: stop.at, index: stop.index })),
    ...story.moments.map((moment, n) => ({ kind: n < BEATS.maxPhotos ? "photo" : "pin", at: moment.at, index: moment.index })),
  ].sort((a, b) => a.at - b.at || (a.kind === "stop" ? -1 : 1));
  const beats = [];
  let t = 0;
  const add = (kind, ms, extra = {}) => { beats.push({ kind, start: t, end: t + ms, ...extra }); t += ms; };
  add("opening", BEATS.opening);
  add("depart", BEATS.depart);
  let from = 0;
  for (const event of events) {
    if (event.at > from + 1e-4) add("leg", Math.max(250, (event.at - from) * drawMs), { from, to: event.at });
    from = Math.max(from, event.at);
    if (event.kind === "stop") add("stop", story.stops.length > 8 ? 900 : BEATS.stop, { at: event.at, index: event.index });
    else if (event.kind === "photo") add("photo", BEATS.photo, { at: event.at, index: event.index });
  }
  if (from < 1 - 1e-4) add("leg", Math.max(250, (1 - from) * drawMs), { from, to: 1 });
  add("reflect", BEATS.reflect);
  if (story.others.length) add("city", BEATS.city);
  return { beats, total: t };
}

/** Which beat t falls in, and how far through it (0..1). Past the end: the last beat, finished. */
export function beatAt(beats, t) {
  const index = beats.findIndex(beat => t < beat.end);
  const beat = beats[index === -1 ? beats.length - 1 : index];
  return { beat, index: index === -1 ? beats.length - 1 : index, k: Math.min(1, Math.max(0, (t - beat.start) / (beat.end - beat.start || 1))) };
}

/** How much of the line is drawn at t (0..1): eased per leg, so the line slows into each stop like someone arriving. */
export function drawnAt(beats, t) {
  const { beat, k } = beatAt(beats, t);
  if (beat.kind === "opening" || beat.kind === "depart") return 0;
  if (beat.kind === "leg") return beat.from + (beat.to - beat.from) * easeInOut(k);
  if (beat.kind === "reflect" || beat.kind === "city") return 1;
  return beat.at;
}

const lerp = (a, b, k) => a + (b - a) * k;
const lerpCam = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), span: Math.exp(lerp(Math.log(a.span), Math.log(b.span), k)) });

/**
 * The camera at t: { x, y, span, lift } with span the metres across the screen's short side and lift (0..1) how far the
 * picture has moved up to leave the lower part of the screen to the ending's words. Street level follows the line's
 * drawing end, smoothed over the stretch just drawn so corners don't jerk; the opening and the ending frame the walk.
 * still: reduced motion, the walk framed whole the whole time (the camera never moves).
 */
export function cameraAt(story, plan, t, { still = false } = {}) {
  const fit = bounds([story.line]);
  const whole = { x: fit.x, y: fit.y, span: Math.max(fit.w, fit.h) * 1.35 + 120 };
  const { beat, k } = beatAt(plan.beats, t);
  const lift = beat.kind === "reflect" ? easeInOut(Math.min(1, k * 1.6)) : beat.kind === "city" ? 1 : 0;
  if (still) return { ...whole, lift: 1 }; // reduced motion: framed above the words the whole time, never moving
  const street = Math.min(whole.span, Math.max(420, Math.min(1100, story.length * 0.45)));
  const follow = f => {
    const lag = 60 / story.length; // average over the last ~60 m drawn
    const pts = [0, 1, 2, 3].map(i => story.path.pointAt(Math.max(0, f - lag * i)));
    return { x: pts.reduce((s, p) => s + p[0], 0) / 4, y: pts.reduce((s, p) => s + p[1], 0) / 4, span: street };
  };
  const wide = { ...whole, span: whole.span * 1.9 }; // the opening: the walk small in its part of the city
  const at = cam => ({ ...cam, lift });
  if (beat.kind === "opening") return at(lerpCam(wide, { ...wide, span: wide.span * 0.92 }, easeOut(k))); // a slow settle
  if (beat.kind === "depart") return at(lerpCam({ ...wide, span: wide.span * 0.92 }, follow(0), easeInOut(k)));
  if (beat.kind === "reflect") return at(lerpCam(follow(1), whole, easeInOut(Math.min(1, k * 1.6))));
  if (beat.kind === "city") {
    const city = bounds([story.line, ...story.others]);
    return at(lerpCam(whole, { x: city.x, y: city.y, span: Math.max(city.w, city.h) * 1.15 + 300 }, easeInOut(Math.min(1, k * 1.4))));
  }
  return at(follow(drawnAt(plan.beats, t)));
}

/** Where each beat starts that a person can skip to: the opening, each stop and photo, and the ending. */
export function chapters(plan) {
  // a photo's chapter lands once it has arrived and developed, so a skip (or a pause there) shows the photo itself
  return plan.beats.filter(beat => ["opening", "stop", "photo", "reflect"].includes(beat.kind))
    .map(beat => beat.kind === "photo" ? beat.start + PHOTO_SETTLED : beat.start);
}
export const PHOTO_SETTLED = 1300; // ms into a photo beat: arrived (520) and developed (120 + 1100)
