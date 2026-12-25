"use client";

// Plan detail inside the bottom sheet: header, getting there by T, the stops, "Keep going"
// suggestions from the last stop, and a sticky Modify / Start walk bar.

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./icons";
import { HeartButton } from "./heart-button";
import { Keepsake } from "./keepsake";
import { HugeiconsIcon } from "@hugeicons/react";
import { Share08Icon } from "@hugeicons/core-free-icons";
import { distanceLabel, minutesLabel } from "../lib/directions.mjs";
import { LEG_MODES, LONG_WALK_M, bikeNotQuicker, navSteps } from "../lib/legs.mjs";
import { LINES, NOT_WALKED, RouteSketch, lineChipColors, lineFamily, duration, costLabel } from "./route-list";
import { groupOf, suggestRoutes, walkMinutes } from "../lib/suggest.mjs";
import { onTheme } from "../lib/suggest-data.mjs";
import { walksFromStart } from "../lib/itinerary-data.mjs";
import { isOurs } from "../lib/our-ids.mjs";
import { recommenderOn } from "../lib/features.mjs";
import { ActivityPhotos, walkedOn } from "./profile";
import { RoutePicture } from "./your-map";
import { ReplayButton } from "./replay-button";
import { fetchPlacePhoto } from "../lib/place-profile.mjs";
import { FINDS, ORDER_LINES } from "../lib/walk-content.mjs";
import { findsForLeg, findsForWalk, foundCount, shrinkPhoto } from "../lib/finds.mjs";
import { keepOriginal, loadWalkPhotos, makeShot, originalsFor, saveWalkPhotos, shotsFor, withShot } from "../lib/stop-photos.mjs";
import { cameoFor, dareFor, hereLabel, promptFor, voiceOf } from "../lib/prompts.mjs";
import { availabilityLabel, clockWords, hoursCheckedNote, hoursUnknownAt, stopHoursLine, walkAvailability } from "../lib/availability.mjs";
import { bostonDayKey, dayWord, planDays } from "../lib/plan-day.mjs";
import { ConfirmStep } from "./confirm-step";
import { endedAs, endedEarly } from "../lib/walk-record.mjs";
import { ArrivalCard, ColorCameo, FindsRow, FinishCard, NextLeg, SnapButton } from "./walk-moments";
import { analytics } from "../lib/analytics.mjs";
import { resultShareText, shareWalk, walkLink } from "../lib/share-link.mjs";
import { CopyFallback } from "./copy-fallback";
import { usePhotos } from "./use-photos";
import { PhotoCredit } from "./photo-credit";

const PRICE = {
  PRICE_LEVEL_FREE: "free", PRICE_LEVEL_INEXPENSIVE: "$", PRICE_LEVEL_MODERATE: "$$",
  PRICE_LEVEL_EXPENSIVE: "$$$", PRICE_LEVEL_VERY_EXPENSIVE: "$$$$",
};

// One short reason for a suggested route: "Next on an ontheway walk" (the engine counts curated walks, not people), else
// "Open now", else the first reason.
// "Open now" is no reason to visit a park, so it's skipped for outdoor stops.
function reasonFor(route, typeOf) {
  const first = route.stops[0];
  const outdoors = first && groupOf(typeOf(first.placeId)) === "outdoors";
  const reasons = (first?.reasons ?? []).filter(reason => !(outdoors && reason === "Open now"));
  return (reasons.some(reason => reason.includes("went here next")) ? "Next on an ontheway walk" : null) ?? reasons.find(reason => reason === "Open now")
    ?? reasons.find(reason => !reason.endsWith("min walk")) ?? "Nearby";
}

const MODE = { WALKING: ["Walk", "walk"], BICYCLING: ["Bike", "bike"], TRANSIT: ["T", "train"] };

// Between two stops: how long it takes, how you're going (walk, bike or T), and its steps on request.
function LegRow({ leg, current, onMode, onSteps, landmarks = [] }) {
  const [open, setOpen] = useState(false);
  const { mode, entry, minutes } = leg;
  const result = entry?.status === "ready" ? entry.result : null;
  const ride = result?.segments.find(segment => segment.kind === "transit");
  const long = mode === "WALKING" && leg.straightMeters > LONG_WALK_M;
  const summary = entry?.status === "loading" ? "Getting route…"
    // never the raw API error: the walking estimate if there is one, else a plain sentence
    : entry?.status === "error" ? (minutes != null ? `${minutesLabel(minutes)} (estimate)` : "Couldn’t get directions")
    : [minutes != null ? minutesLabel(minutes) : null, result ? distanceLabel(result.meters) : null].filter(Boolean).join(" · ");
  return <li className={`plan-leg ${current ? "current" : ""}`}>
    <span className="plan-leg-rail" aria-hidden="true"><Icon name={MODE[mode][1]} size={14}/></span>
    <div className="plan-leg-body">
      <div className="plan-leg-head">
        <span className="plan-leg-time">
          {ride && <span className="dir-line-chip" style={{ background: ride.line.color, color: ride.line.textColor }}>{ride.line.short ?? ride.line.name}</span>}
          {summary}
        </span>
        <button type="button" className="dir-steps-toggle" aria-expanded={open} onClick={() => { if (!open) onSteps(); setOpen(value => !value); }}>
          {open ? "Hide" : "Options"}<Icon name={open ? "chevronUp" : "chevronDown"} size={14}/>
        </button>
      </div>
      {/* walking is almost always right for a 2-4 min leg, so the choice waits until asked for */}
      {open && <span className="leg-modes" role="group" aria-label={`Getting from ${leg.from.name} to ${leg.to.name}`}>
        {LEG_MODES.map(value => <button key={value} type="button" aria-pressed={mode === value}
          onClick={() => onMode(value)}><Icon name={MODE[value][1]} size={14}/>{MODE[value][0]}</button>)}
      </span>}
      {long && <p className="plan-leg-hint">Long walk. The T or a bike may be quicker.</p>}
      {mode === "TRANSIT" && result && !ride && <p className="plan-leg-hint">No T ride helps here, so this is walking the whole way.</p>}
      {mode === "BICYCLING" && bikeNotQuicker(leg, entry) && <p className="plan-leg-hint">
        Walking is quicker here (about {minutesLabel(leg.estimateMin)}): bikes have to go around one-way streets and walk-only paths.</p>}
      {/* what you'll pass between these stops, so the stretch is part of the walk and not only time (the photo check comes on the walk) */}
      {landmarks.length > 0 && <ul className="leg-landmarks" aria-label={`On the way to ${leg.to.name}`}>
        {landmarks.map(find => <li key={find.id}>
          <span className="leg-landmark-mark" aria-hidden="true"><Icon name="star" size={14}/></span>
          <span><strong>{find.name}</strong><small>{find.why ?? find.hint}</small></span>
        </li>)}
      </ul>}
      {open && result && <ol className="dir-steps">{navSteps(result, leg.to.name).slice(0, -1).map((step, i) => <li key={i}>
        <span>{step.instruction}{step.note && <small>{step.note}</small>}</span>
        {step.meters > 0 && <em>{distanceLabel(step.meters)}</em>}
      </li>)}</ol>}
    </div>
  </li>;
}

const stopTarget = stop => ({ name: stop.name, point: stop.point, placeId: stop.placeId ?? null, primaryType: stop.primaryType ?? null });

// The sticky plan bar's height (and room for a focus ring) as --plan-bar-clear, the page's scroll padding: whatever
// keyboard focus scrolls to stops above the bar, never under it (WCAG 2.4.11). A ref callback with its own cleanup.
export function trackPlanBar(bar) {
  const root = document.documentElement;
  const observer = new ResizeObserver(() => root.style.setProperty("--plan-bar-clear", `${Math.ceil(bar.offsetHeight) + 8}px`));
  observer.observe(bar);
  return () => { observer.disconnect(); root.style.removeProperty("--plan-bar-clear"); };
}

// Each delete says what it takes: a saved walk itself, or one walk you took out of your history (P3-4).
const DELETE_WORDS = {
  "Delete this walk": { ask: "This deletes this walk from your history.", yes: "Delete walk", busy: "Deleting…", failed: "Couldn’t delete this walk. Try again." },
  "Delete walk": { ask: "Delete this walk?", yes: "Delete", busy: "Deleting…", failed: "Couldn’t delete this walk. Try again." },
  "Remove from your history": { ask: "Remove this walk from your history?", yes: "Remove", busy: "Removing…",
    failed: "Couldn’t remove this walk from your history. Try again." },
};
// One per record (its key), so a confirm never follows you to another walk.
// detail: what goes with it and what stays, asked for when the confirm opens
// state: "busy" or "failed", kept by the page: a delete on its way when this page was opened (or took over) shows here too
function DeleteActivity({ label, onDelete, ask = null, detail, state = null, onCancel }) {
  const [confirming, setConfirming] = useState(Boolean(state));
  const [note, setNote] = useState(() => state ? detail() : "");
  const deleting = state === "busy";
  const words = DELETE_WORDS[label];
  // focus goes to the safe choice in the confirm, without moving the page (the page scroll is the sheet)
  const confirmBox = useRef(null);
  useEffect(() => {
    if (confirming) confirmBox.current?.querySelector(".activity-delete-cancel")?.focus({ preventScroll: true });
  }, [confirming]);

  return <div className="plan-delete-control">
    {confirming
      ? <div ref={confirmBox} className="activity-delete-confirm" role="alertdialog" aria-labelledby="delete-confirm-title">
          <p id="delete-confirm-title">{ask ?? words.ask}<span>{note && `${note} `}This can’t be undone.</span></p>
          {state === "failed" && <p className="activity-delete-error" role="alert">{words.failed}</p>}
          <div>
            <button type="button" className="activity-delete-cancel" disabled={deleting}
              onClick={() => { setConfirming(false); onCancel(); }}>Cancel</button>
            <button type="button" className="activity-delete-button" disabled={deleting} onClick={onDelete}>
              {deleting ? words.busy : words.yes}
            </button>
          </div>
        </div>
      : <button type="button" className="activity-delete-button" onClick={() => { setNote(detail()); setConfirming(true); }}>{label}</button>}
  </div>;
}

// A T line's chip: its color, with dark text where white wouldn't be readable (Orange, Silver).
function tChipColors(lineId) {
  return lineChipColors(lineId);
}

// M2: a walk you took on a walk that isn't here: gone (your saved walk deleted since, a catalogue walk retired), or only
// not known to be (B2: still loading, a friend's, out of season). Decision 10 keeps it, so it opens from its own record:
// what you walked and when, and taking it out of your history. No "Walk it again", with no walk to walk.
export function PastWalk({ completion: c, gone, onBack, onRemove, deleteConfirm, replayWalk = null, onReplay = null }) {
  const date = walkedOn(c.completedAt);
  return <div className="plan-detail past-walk">
    <button type="button" className="back-link" onClick={onBack}><Icon name="arrowLeft" size={18}/>All walks</button>
    <section className="activity excursion-detail-card" aria-labelledby="walk-title">
      <header>
        <div>
          <small>{[date, c.area, endedAs(c)].filter(Boolean).join(" · ")}</small>
          <h2 id="walk-title" tabIndex={-1}>{c.title}</h2>
        </div>
      </header>
      <div className="activity-stats">
        {Number.isFinite(c.miles) && <div><span>Route</span><strong>{c.miles} mi</strong></div>}
        <div><span>Stops</span><strong>{c.walked?.length ?? c.stops}</strong></div>{/* the stops reached, when the finish kept them */}
        {c.took ? <div><span>Time</span><strong>{minutesLabel(c.took)}</strong></div>
          : !endedEarly(c) && <div><span>Est. time</span><strong>{minutesLabel(c.minutes)}</strong></div>}{/* the route’s estimate, when nothing was timed */}
      </div>
      {c.tStation && <span className="t-chip" style={tChipColors(c.tLines?.[0])}><Icon name="train" size={14}/>{c.tStation}</span>}
      {onReplay && <ReplayButton walk={{ path: c.path, stops: replayWalk?.stops ?? [] }} onReplay={onReplay}/>}
      {c.comments && <p className="activity-comments">{c.comments}</p>}
      <ActivityPhotos paths={c.photoPaths} activityId={c.activityId} title={c.title}/>
      {c.path?.length > 1 && <div className="activity-map"><RoutePicture path={c.path}/></div>}
    </section>
    <p className="past-walk-gone">{gone ? "This walk is no longer in ontheway, so it can’t be walked again from here." : "Only your record of this walk is here."}</p>
    <div className="plan-delete-footer">
      <DeleteActivity key={c.id} label="Remove from your history" onDelete={onRemove} {...deleteConfirm}/>
    </div>
  </div>;
}

function ExcursionSummary({ walk, stats }) {
  const date = walk.completedAt ? new Date(walk.completedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null;
  const price = walk.priceCategory === "FREE" ? "Free" : walk.priceCategory;
  const group = Number.isFinite(walk.peopleWith)
    ? walk.peopleWith === 0 ? "Solo" : `With ${walk.peopleWith} ${walk.peopleWith === 1 ? "person" : "people"}`
    : null;
  return <section className="activity excursion-detail-card" aria-label={`${walk.title} walk details`}>
    <header>
      <div>
        <small>{[date, walk.area].filter(Boolean).join(" · ")}</small>
        <h2 id="walk-title" tabIndex={-1}>{walk.title}</h2>
      </div>
    </header>
    <div className="activity-stats">
      <div><span>Distance</span><strong>{stats.miles} mi</strong></div>
      <div><span>Stops</span><strong>{walk.stops.length}</strong></div>
      <div><span>Time</span><strong>{minutesLabel(stats.minutes)}</strong></div>
    </div>
    {walk.tStation && <span className="t-chip" style={tChipColors(walk.tLines?.[0])}>
      <Icon name="train" size={14}/>{walk.tStation}
    </span>}
    {(price || group) && <div className="activity-details">
      {price && <span>{price}</span>}
      {group && <span>{group}</span>}
    </div>}
    {walk.comments && <p className="activity-comments">{walk.comments}</p>}
    <ActivityPhotos paths={walk.photoPaths} activityId={walk.activityId} title={walk.title}/>
    <div className="activity-map"><RoutePicture path={walk.path}/></div>
  </section>;
}

// "Share this walk": the phone's share sheet with the result line, or the line copied where there is none.
// The finish's main action: the result and, where the phone can share files, this walk's photos with it.
function ShareResultButton({ title, text, url, files = [] }) {
  const sendable = files.length > 0 && Boolean(globalThis.navigator?.canShare?.({ files }));
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!status || status === "failed") return; // a failure waits for you: it holds the link to copy
    const timer = setTimeout(() => setStatus(""), 4000);
    return () => clearTimeout(timer);
  }, [status]);
  async function share() {
    const result = await shareWalk({ title, text, url, files: sendable ? files : [] });
    setStatus(result === "copied" ? "Copied. Paste it in your group chat." : result === "failed" ? "failed" : "");
  }
  return <>
    <button type="button" className="plan-primary is-under-thumb" onClick={share}><HugeiconsIcon icon={Share08Icon} size={19}/>{sendable ? `Send ${files.length} ${files.length === 1 ? "photo" : "photos"}` : "Share this walk"}</button>
    {status === "failed" ? <CopyFallback text={[text, url].filter(Boolean).join(" ")} onDone={() => setStatus("")}/>
      : <span className="share-status finish-share-status" role="status">{status}</span>}
  </>;
}

// "Which walk was better?" sits behind a quiet link on the finish card, so it doesn't compete with sharing.
function CompareLink({ children }) {
  const [open, setOpen] = useState(false);
  return open ? children
    : <button type="button" className="inline-link finish-compare" onClick={() => setOpen(true)}>Compare with walks you’ve done</button>;
}

// Share this premade walk: the phone's share sheet, or the link copied where there is none.
function ShareButton({ onShare, title, url }) {
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!status || status === "failed") return;
    const timer = setTimeout(() => setStatus(""), 4000);
    return () => clearTimeout(timer);
  }, [status]);
  async function share() {
    const result = await onShare();
    setStatus(result === "copied" ? "Link copied" : result === "failed" ? "failed" : "");
  }
  return <span className="share-wrap">
    <button type="button" className="share-button" aria-label={`Share ${title}`} onClick={share}>
      <HugeiconsIcon icon={Share08Icon} size={19}/>
    </button>
    {status === "failed" ? <span className="share-status is-panel"><CopyFallback text={url} onDone={() => setStatus("")}/></span>
      : <span className="share-status" role="status">{status}</span>}
  </span>;
}

export function PlanDetail({ walkSession = null, walk, eventNote = null, when = undefined, now = when, planDay = null, stats, suggestData, step, arrived = false, location = null, shareUrl = null, complete, selected, onDirections,
  onBack, onSelectStop, onAdvance, onEndWalk, onSkip = null, skipped = [], onGoBack, skipNote = null, resume = null, record = null, endWords, madeHere, linkNote = null, walkedNote = null, recordId, deleteConfirm, company = null, likes = null, onFork, onHowItWorks, onNextTurn = null, savedWhere = "device", onRetrySave, onSignInAgain, firstWalk = false, rankSlot, shareSlot = null, notices, routing, legs = [], travel, onLegMode, onLegSteps, navHidden, onShowNav, calm = true,
  favorite = false, onFavorite, savedWords = [], firstSave = null, screenPath = null, onShare, onWithFriends = null, onDeleteActivity, onDeleteWalk = null,
  milestone = null, onSeeBoston = null, fromHere = [], onOpenWalk = null, onPickDay = null, plannedDay = null, onAddToList = null, inLists = [], onReplay = null, finishSeen = false, runId = null, keeping = null, onKeepPhotos = null, photoRemoval = null }) {
  const lines = [...new Set((walk.tLines ?? []).map(lineFamily))].map(id => LINES.find(line => line.id === id)).filter(Boolean);
  const theme = walk.tags?.find(tag => !["Free", "Under $40"].includes(tag)) ?? walk.category; // cost is already in the meta line
  const label = [theme, walk.area].filter(Boolean).join(" · ");
  // "with stops": the time between stops alone is the travel line further down
  const meta = [`${walk.stops.length} stops`, walk.durationMin && `${duration(walk.durationMin)} with stops`, costLabel(walk.cost, walk.costNote), `${stats.miles} mi walk`].filter(Boolean).join(" · ");

  // "Keep going": 2-stop extensions from the last stop, scored by lib/suggest (same logic as the main app):
  // where people go next, distance, popularity, what fits (bakery after a museum, bars at night), open when you'd arrive.
  const early = endedEarly(record);
  const last = record?.walked?.at(-1) ?? (early ? null : walk.stops.at(-1)); // where you are when it ends
  const keepGoing = useMemo(() => {
    if (!suggestData?.places?.length || !last) return [];
    if (recommenderOn) return complete ? walksFromStart({ ...last, stay: 0 }, suggestData, now,
      { saved: likes, today: { company }, add: 2, exclude: walk.stops.map(stop => stop.placeId).filter(Boolean), constraints: { maxLeg: 15 } }) : [];
    const routes = suggestRoutes({
      lat: last.point[0], lng: last.point[1], afterPlaceId: last.placeId ?? null,
      exclude: walk.stops.map(stop => stop.placeId).filter(Boolean), maxWalkMin: 15,
    }, suggestData.places, suggestData.transitions, { length: 2, routes: 6 });
    return onTheme(routes, walk.stops.map(stop => stop.placeId).filter(Boolean), suggestData.places, { maxWalkMin: 15 });
  }, [walk, last, suggestData, complete]); // eslint-disable-line react-hooks/exhaustive-deps -- picked once, when it ends: they don't change under your finger

  // The walk as an outing: a "best so far" pick among visited stops, for the ending.
  const [pick, setPick] = useState(null);
  const [run, setRun] = useState(null); // this time through the walk: its photos make the roll, not last time's
  // Color cameo: once a walk, a minute into one calm stretch, a color turns up unasked. A turn coming up hides it
  // (navigation always wins); Not now or a photo ends it for this walk.
  const cameo = useMemo(() => cameoFor(walk.id, walk.stops.length), [walk.id, walk.stops.length]);
  const [cameoState, setCameoState] = useState("waiting"); // "waiting" | "up" | "done"
  useEffect(() => { if (step === 0) setCameoState("waiting"); }, [step, walk.id]);
  const onCameoStretch = Boolean(cameo) && step === cameo.step && !arrived;
  useEffect(() => {
    if (!onCameoStretch || cameoState !== "waiting" || !calm) return;
    const timer = setTimeout(() => setCameoState("up"), 60_000);
    return () => clearTimeout(timer);
  }, [onCameoStretch, cameoState, calm]);
  useEffect(() => { if (cameoState === "up" && !onCameoStretch) setCameoState("done"); }, [cameoState, onCameoStretch]);
  const hunt = cameoState === "up" && calm ? cameo.color : null;
  const availability = useMemo(() => walkAvailability(walk, when), [walk, when]);
  const closedFirst = step == null && !complete && !planDay && Boolean(onPickDay) && availability.stops[0] === "closed";
  useEffect(() => {
    if (step === 0) { setPick(null); setRun(runId ?? crypto.randomUUID()); }
  }, [step, walk.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // the run is the walk session's id, which the finish keeps as its own: a resumed walk's photos still match its replay
  useEffect(() => { if (runId) setRun(runId); }, [runId]);
  const placeTypes = useMemo(() => new Map((suggestData?.places ?? []).map(place => [place.placeId, place.primaryType])), [suggestData]);
  const walking = step !== null;
  const loggedExcursion = walk.category === "Logged excursion";
  const [noted, setNoted] = useState(null); // the first walk you ever saved, while its note is up
  if (noted && (noted !== walk.id || walking)) setNoted(null);

  // Finds: the ones on the stretch you're walking now (into stop `step`), and all of this walk's for the summary.
  // What you've found lives on this device; read after the first render (no localStorage on the server).
  const [found, setFound] = useState({});
  const kept = usePhotos(); // read again when one is deleted, or comes from the account
  useEffect(() => { setFound(kept.found); }, [kept]);
  // Photos on the way (Snap in the walking strip), with the stretch and where you were; kept on this device.
  const [album, setAlbum] = useState({});
  useEffect(() => { setAlbum(kept.album); }, [kept]);
  const walkShots = shotsFor(album, walk.id, run);
  // the next stop's hours against now, not the day the list is showing: from where you are, else as if you were nearly there
  const hoursAhead = walking && !arrived && walk.stops[step] ? stopHoursLine(walk.stops[step].hours, now ?? new Date(),
    location && walk.stops[step].point ? walkMinutes(...location, ...walk.stops[step].point) : 0) : null;
  const stretch = walking ? { from: step > 0 ? walk.stops[step - 1] : null, to: walk.stops[step], hunt } : null;
  const prompt = stretch ? promptFor(company, walk.id, step, stretch) : null;
  async function snap(file) {
    const photo = await shrinkPhoto(file, 480); // the stored copy; the full-size one is kept in memory for sharing
    const shot = makeShot(photo, { from: stretch.from, to: stretch.to, point: location, run, prompt, cameo: hunt });
    setAlbum(saveWalkPhotos(withShot(loadWalkPhotos(), walk, shot)));
    keepOriginal(run, file, shot.at);
    analytics.track("memory_created", { kind: "photo", phase: "walking", ...(walkSession && { walk_session: walkSession }) });
  }
  // usage data: the finish's From here walks are a prompt, once per finish
  const FINISH_SUGGESTION = { prompt: "finish_suggestion", where: "finish" };
  const suggests = Boolean(complete && !early && fromHere.length > 0 && onOpenWalk);
  useEffect(() => { if (suggests) analytics.track("prompt_shown", FINISH_SUGGESTION); }, [suggests, run]); // eslint-disable-line react-hooks/exhaustive-deps
  const legFinds = walking && step > 0 ? findsForLeg(FINDS, walk.stops[step - 1], walk.stops[step]) : [];
  const walkFinds = useMemo(() => findsForWalk(FINDS, walk), [walk]);
  const here = walking ? walk.stops[step] : null;
  const nextStop = walking ? walk.stops[step + 1] ?? null : null;
  // Ending says what will be kept before it ends (durability spec §9.1). It belongs to this stop: moving on closes it.
  const [ending, setEnding] = useState(null);
  const endStep = ending?.at === `${step}:${arrived}` && <ConfirmStep calm title="End the walk here" text={ending.words} action="End walk" stay="Keep walking"
    onConfirm={() => { setEnding(null); onEndWalk(); }} onCancel={() => setEnding(null)}/>;
  // once it has asked it waits in its place, so the buttons beside it stay where they are
  const endButton = <button type="button" className="plan-secondary end-link" disabled={Boolean(endStep)}
    onClick={() => setEnding({ at: `${step}:${arrived}`, words: endWords(madeHere()) })}>End</button>;

  const nearby = fromHere.length > 0 && onOpenWalk && <ul className="from-here-walks">
            {fromHere.map(({ walk: next, meters }) => <li key={next.id}>
              <button type="button" onClick={() => { analytics.track("prompt_acted", FINISH_SUGGESTION); onOpenWalk(next.id); }}>
                <span className="from-here-sketch" aria-hidden="true"><RouteSketch walk={next}/></span>
                <span>
                  <strong>{next.title}</strong>
                  <small>{[meters < 120 ? "Starts right here" : `${minutesLabel(Math.max(1, Math.round(meters / 80)))} to the start`, next.durationMin && duration(next.durationMin)].filter(Boolean).join(" · ")}</small>
                </span>
              </button>
            </li>)}
          </ul>;

  return <div className={`plan-detail ${favorite ? "is-favorite" : ""} ${walking ? "is-walking" : ""}`}>
    {!walking && !complete && <button type="button" className="back-link" onClick={onBack}><Icon name="arrowLeft" size={18}/>All walks</button>}
    {walking || complete ? null : loggedExcursion
      ? <ExcursionSummary walk={walk} stats={stats}/>
      : <>
          {/* a walk you took, opened from Profile: which time it was, so two of the same walk can't be mistaken (L4). Above
              the title, as on a logged walk: below it, it opened under the bar on a phone */}
          {walkedNote && <p id="walk-walked" className="plan-walked">{walkedNote}</p>}
          <div className="plan-title-row">
            <h2 id="walk-title" tabIndex={-1} aria-describedby={walkedNote ? "walk-walked" : undefined}>{walk.title}</h2>
            {onShare && <ShareButton onShare={onShare} title={walk.title} url={typeof window === "undefined" ? "" : walkLink(window.location.origin, walk.id)}/>}
            {onFavorite && <HeartButton on={favorite} onToggle={() => { setNoted(!favorite && firstSave?.() ? walk.id : null); onFavorite(); }} label={walk.title} saved={savedWords.join(". ")}/>}
          </div>
          {/* what kind of walk and where, under the title (not a shouting label above it) */}
          {label && <p className="plan-theme">{label}</p>}
          {walk.fromList && <p className="plan-theme">{NOT_WALKED}</p>}
          {onWithFriends && <button type="button" className="inline-link with-friends-link" onClick={onWithFriends}>
            <Icon name="walk" size={16}/>Edit with friends</button>}
          {/* where to meet is the first real-world instruction, so it sits right under the title */}
          {walk.tStation && <p className="plan-meet">
            {lines.length > 0 && <span className="t-card-lines" aria-hidden="true">{lines.map(line => <span key={line.id} className="line-dot" style={{ background: line.color }}/>)}</span>}
            Meet at <strong>{walk.tStation}</strong>{lines.length > 0 && <span className="plan-meet-lines">{lines.map(line => line.id).join(" / ")} Line</span>}</p>}
          <p className="plan-meta">{meta}</p>
          {walkedNote && onReplay && <ReplayButton walk={walk} onReplay={onReplay}/>}
          {/* a friend's link that didn't open brought you back to this walk: why, where you're looking (P3-7) */}
          {linkNote && <p className="plan-link-note" role="status">{linkNote}</p>}
          {onPickDay && <button type="button" className="inline-link pick-day-link" onClick={onPickDay}>
            <Icon name="calendar" size={16}/>{plannedDay ? `Planned for ${planDays(new Date()).find(item => item.key === plannedDay)?.label ?? "a day"} · Change` : "Pick a day"}</button>}
          {onAddToList && <button type="button" className="inline-link pick-day-link" onClick={onAddToList}>
            <Icon name="bookmark" size={16}/>{inLists.length ? `In ${inLists.map(list => list.name).join(", ")} · Change` : "Add to a list"}</button>}
          {walk.event && new Date(walk.thereAt) > now && <EventTime walk={walk} now={now}/>}
          {eventNote && <p className="plan-hours is-closes-soon" role="status">{eventNote}</p>}
          {!tooLate(walk, now) && <PlanHours walk={walk} availability={availability} now={now} planDay={planDay} onSwap={step == null ? () => onFork([]) : null}/>}
          {/* the first thing to do is get to stop 1, so Directions sits up here, not under the stops */}
          {routing}
          <WalkHero walk={walk} favorite={favorite} onOpen={() => onSelectStop(0)}/>
        </>}

    {walking && !arrived && <div className="walk-strip">
      <div className="walk-strip-head" data-sheet-drag>
        <span className="walk-strip-badge" aria-hidden="true">{step + 1}</span>
        <div aria-live="polite">{/* only the stop is announced at each stretch, not the Help button beside it */}
          <h2 id="walk-title" tabIndex={-1}>{here.name}</h2>
          {/* the strip names where you're going, not where you are */}
          <small>Your next stop</small>
        </div>
        {onHowItWorks && <button type="button" className="walk-strip-help" aria-label="Help: how a walk works" onClick={onHowItWorks}><span>Help</span></button>}
      </div>
      {/* the note right under the name: folded to its strip, the card shows these two and its buttons (use-walk-sheet.js) */}
      {skipNote && <p className="walk-skip-note" role="status">Skipped {skipNote.name}.
        <button type="button" className="inline-link" onClick={() => onGoBack(skipNote.at)}>Undo</button></p>}
      {!skipNote && hoursAhead && <p className="walk-skip-note" role="status">{hoursAhead}
        {onSkip && <button type="button" className="inline-link" onClick={onSkip} aria-label={`Skip ${here.name}`}>Skip it</button>}</p>}
      {firstWalk && step === 0 && <p className="walk-hint">Follow the map to the first stop, then tap {hereLabel(company)}.</p>}
      <StopList stops={walk.stops} step={step} skipped={skipped} onGoBack={onGoBack} onSkip={onSkip}/>
      {step === 0
        ? <button type="button" className="inline-link" onClick={() => onDirections(stopTarget(here))}><Icon name="walk" size={14}/>Directions from where you are</button>
        : navHidden && <button type="button" className="inline-link" onClick={onShowNav}><Icon name="straight" size={14}/>Show turn-by-turn</button>}
      {/* one moment per stretch, so a walker glances once: this stretch's finds, else the photo dare */}
      {legFinds.length > 0
        ? <FindsRow finds={legFinds} found={found} location={location} onFound={value => {
            setFound(value);
            analytics.track("memory_created", { kind: "find", phase: "walking", ...(walkSession && { walk_session: walkSession }) });
          }}/>
        : <div className="walk-strip-actions">
            {hunt && <ColorCameo color={hunt} onDismiss={() => setCameoState("done")}/>}
            <SnapButton prompt={prompt} dare={hunt ? null : dareFor(company)} taken={walkShots.filter(shot => shot.to === here.name).length}
              roll={walkShots} onPhoto={async file => { await snap(file); if (hunt) setCameoState("done"); }}/>
          </div>}
    </div>}
    {walking && arrived && <ArrivalCard stop={here} walk={walk} order={here.placeId ? ORDER_LINES[here.placeId] : null}
      here={step} skipped={skipped} total={walk.stops.length}
      hint={firstWalk && step === 0 ? <><span className="on-phones">Drag the card down to see the map. </span>Your favorite stop gets picked at the end.</> : null}/>}
    {complete && <FinishCard onReplay={onReplay} drawnBefore={finishSeen} savedWhere={savedWhere} onRetrySave={onRetrySave} onSignInAgain={onSignInAgain} record={record} walk={walk} skipped={skipped} shots={walkShots} keeping={keeping} onKeepPhotos={onKeepPhotos} photoRemoval={photoRemoval} stats={stats} pick={pick} onPick={setPick} finds={walkFinds} found={found}
      milestone={milestone} onSeeBoston={onSeeBoston}
      actions={<>
        <div className="finish-actions">{shareSlot}</div>
        {/* From here: quieter than everything above it. The next walk is one tap from where this one ended. */}
        <section className="from-here" aria-labelledby="from-here-title">
          <h3 id="from-here-title">From here</h3>
          {/* ended early: picking it back up comes first, and other walks wait behind More */}
          {early && resume && <div className="finish-resume">
            <button type="button" className="plan-secondary" aria-describedby="resume-until" onClick={resume.onResume}>Resume walk</button>
            <p id="resume-until">You can pick it back up until {resume.until}.</p>
          </div>}
          {!early && nearby}

          <div className="finish-next-links">
            {onPickDay && <button type="button" className="inline-link" onClick={onPickDay}>{plannedDay ? "Change the day" : "Pick a day to walk it again"}</button>}
          </div>
          {/* "From here" is two walks and Pick a day; the rest waits behind one More, so the finish stays calm */}
          {(keepGoing.length > 0 || rankSlot || (early && nearby)) && <details className="finish-next">
            <summary>More from here<Icon name="chevronDown" size={16}/></summary>
            {early && nearby}
            {keepGoing.length > 0 && <p className="finish-next-label">Keep going after {last.name}</p>}
            <ul className="keep-going-list">
              {keepGoing.map(route => <li key={route.stops.map(stop => stop.placeId).join()}>
                <button type="button" onClick={() => onFork(route.stops)}>
                  <span className="keep-going-path">{route.stops.map((stop, index) => <span key={stop.placeId}>
                    {index > 0 && <Icon name="arrow" size={13}/>}{stop.name}
                  </span>)}</span>
                  <small>+{route.walkMin} min walk · {route.why ? route.why[0].toLowerCase() + route.why.slice(1) : reasonFor(route, id => placeTypes.get(id))}</small>
                </button>
              </li>)}
            </ul>
            {rankSlot && <CompareLink>{rankSlot}</CompareLink>}
          </details>}
        </section>
        {early && onDeleteActivity && <DeleteActivity key={recordId} label="Delete this walk" onDelete={onDeleteActivity} {...deleteConfirm} ask={null}/>}
      </>}/>}
    {!complete && notices}

    {!walking && !complete && legs.length > 0 && travel && <p className="plan-travel">
      <Icon name="route" size={15}/>{travel.known ? `About ${minutesLabel(travel.minutes)} getting between stops` : "Working out travel time…"}
      <span>Tap Options on a leg to go by bike or T.</span>
    </p>}
    {!walking && !complete && <ol className="plan-stops">
      {walk.stops.map((stop, index) => {
        const price = PRICE[stop.priceLevel];
        const leg = index > 0 ? legs[index - 1] : null;
        return <Fragment key={stop.id ?? stop.name}>
        {leg && <LegRow leg={leg} current={walking && step === index} onMode={mode => onLegMode(leg.index, mode)} onSteps={() => onLegSteps(leg.index)}
          landmarks={findsForLeg(FINDS, walk.stops[index - 1], stop)}/>}
        <li className="plan-stop">
          <button type="button" onClick={() => onSelectStop(index)} aria-pressed={selected === index}>
            <span className={`stop-badge ${walking && index < step ? "done" : ""}`}>{walking && index < step ? <Icon name="check" size={14}/> : index + 1}</span>
            <span>
              <strong>{stop.name}</strong>
              <small>{[stop.note, price].filter(Boolean).join(" · ")}</small>
            </span>
          </button>
        </li>
        </Fragment>;
      })}
    </ol>}

    {/* Getting there: the T stop is where the group meets, then one Directions button to the first stop */}
    {/* none on a walk you logged: the help leads to Start walk, and a logged walk isn't walked again */}
    {!walking && !complete && !loggedExcursion && onHowItWorks && <section className="getting-there" aria-label="Help">
      {/* the meeting T stop is already in the header ("Meet at Haymarket"): no second line saying it */}
      {onHowItWorks && <button type="button" className="inline-link how-link" onClick={onHowItWorks}>How a walk works</button>}
    </section>}


    {/* a walk you logged has no bar: Modify, then deleting it as the quiet last control on its page (O1) */}
    {!walking && loggedExcursion && (onDeleteActivity ?? onDeleteWalk) && <>
      <div className="excursion-footer-actions">
        <button type="button" className="plan-secondary" onClick={() => onFork([])}>Modify</button>
      </div>
      <div className="plan-delete-footer is-last">
        <DeleteActivity key={recordId} label="Delete walk" onDelete={onDeleteActivity ?? onDeleteWalk} {...deleteConfirm}/>
      </div>
    </>}
    {/* a walk you saved, or one you took opened from Profile: the bar is for walking it (X1, P3-4); deleting it, or taking
        it out of your history, sits at the end of its page, one tap and its confirm */}
    {!walking && !complete && !loggedExcursion && (onDeleteWalk || onDeleteActivity) && <div className="plan-delete-footer">
      <DeleteActivity key={recordId} label={onDeleteWalk ? "Delete walk" : "Remove from your history"} onDelete={onDeleteWalk ?? onDeleteActivity} {...deleteConfirm}/>
    </div>}

    {walking && arrived && <div ref={trackPlanBar} className="plan-bar arrival-bar">
      {endStep}
      {nextStop && <NextLeg stop={nextStop} minutes={legs[step]?.minutes ?? null}/>}
      <div className="arrival-actions">
        {/* at the last stop, End and Finish would mean the same thing: Finish alone */}
        {nextStop && endButton}
        {nextStop
          // a long name would cut off mid-word; the Next line above already names it. Its label begins with the words on it: whoever steers by voice says those
          ? <button type="button" className="plan-primary is-under-thumb" aria-label={nextStop.name.length > 18 ? `Walk to next stop, ${nextStop.name}` : undefined} onClick={onAdvance}>
              {nextStop.name.length > 18 ? "Walk to next stop" : `Walk to ${nextStop.name}`}</button>
          // the one tap that saves the walk: its own words and mark, never the same button as every Here
          : <button type="button" className="plan-primary is-finish is-under-thumb" onClick={onAdvance}>
              <Icon name="check" size={18}/>Finish the walk</button>}
      </div>
    </div>}
    {complete && !walking && <div ref={trackPlanBar} className="plan-bar">
      <button type="button" className={`${early && !last ? "plan-primary" : "plan-secondary"} is-under-thumb`} onClick={onBack}>Done</button>
      {!(early && !last) && <ShareResultButton title={walk.title} url={shareUrl} files={originalsFor(run)}
        text={resultShareText({ title: walk.title, endedAt: early ? last.name : null, favorite: pick, found: foundCount(walkFinds, found), total: walkFinds.length, voice: voiceOf(company) })}/>}
    </div>}
    {!(walking && arrived) && !(complete && !walking) && (walking || !loggedExcursion || !(onDeleteActivity ?? onDeleteWalk)) && <div ref={trackPlanBar} className={`plan-bar${!walking && resume ? " is-resume" : ""}`}>
      {noted && <Keepsake walk={walk} words={savedWords} screenPath={screenPath} onGone={() => setNoted(null)}/>}
      {/* an ended walk: picking up where you stopped is the main action, so starting over can't happen by accident. It
          comes first (read and focused first, on top when large text stacks the bar); CSS keeps it on the right otherwise */}
      {!walking && resume && <button type="button" className="plan-primary" onClick={resume.onResume}>Resume walk</button>}
      {walking
        ? <>{endStep}{endButton}
            {onNextTurn && !arrived && <button type="button" className="plan-secondary next-turn" onClick={onNextTurn}>
              Next turn<Icon name="arrow" size={16}/></button>}</>
        : resume ? <button type="button" className="plan-secondary" onClick={onAdvance}>Start over</button>
        : closedFirst ? null // Swap in the hours note is the way to change it; the bar keeps two buttons
        : <button type="button" className="plan-secondary" onClick={() => onFork([])}>Modify</button>}
      {!walking && resume
        ? null
        // the first stop is shut right now: planning a day leads, and starting is still one tap away
        : closedFirst
        ? <><button type="button" className="plan-secondary" onClick={onAdvance}>Start now</button>
            <button type="button" className="plan-primary" onClick={onPickDay}>Pick a day</button></>
        : <button type="button" className={walking ? "plan-primary is-under-thumb" : "plan-primary"} onClick={onAdvance}>
            {walking ? hereLabel(company) : onDeleteActivity ? "Walk it again" : "Start walk"}
          </button>}
    </div>}
  </div>;
}

// "Stops · Next: Long Wharf" in the walking strip: the whole walk at a glance (done, here, next) without leaving the walk.
function StopList({ stops, step, skipped = [], onGoBack, onSkip }) {
  const [open, setOpen] = useState(false);
  return <div className="walk-stops">
    <button type="button" className="walk-stops-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      Stops · {step < stops.length - 1 ? `Then: ${stops[step + 1].name}` : "Last stop"}<Icon name={open ? "chevronUp" : "chevronDown"} size={15}/>
    </button>
    {open && <ol>{stops.map((stop, index) => { const skip = skipped.includes(index);
      return <li key={stop.id ?? stop.name} className={skip ? "is-skipped" : index < step ? "is-done" : index === step ? "is-here" : ""}>
        <span aria-hidden="true">{index < step && !skip ? <Icon name="check" size={12}/> : index + 1}</span>
        <span className="walk-stops-name">{stop.name}<span className="sr-only">{skip ? ", skipped" : index < step ? ", visited" : index === step ? ", heading here now" : ""}</span></span>
        {skip && onGoBack && <button type="button" className="inline-link" onClick={() => onGoBack(index)}
          aria-label={`Go back to ${stop.name}`}>Go back</button>}
        {index === step && onSkip && <button type="button" className="inline-link" onClick={onSkip}
          aria-label={`Skip ${stop.name}`}>Skip</button>}
      </li>; })}</ol>}
  </div>;
}

// The walk's first picture, at a fixed 210 px so nothing below moves: the route drawing at once, and the first stop's
// photo fading in over it when (if) it loads. Without Google the page still opens with a picture of the walk.
function WalkHero({ walk, favorite, onOpen }) {
  const first = walk.stops[0];
  const [photo, setPhoto] = useState(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setPhoto(null); setLoaded(false);
    let active = true;
    if (first?.placeId) fetchPlacePhoto(first.placeId, 800).then(found => { if (active && found) setPhoto(found); }).catch(() => {});
    return () => { active = false; };
  }, [first?.placeId]);
  return <figure className={`walk-hero ${loaded ? "is-ready" : ""}`}>
    <button type="button" className="walk-hero-open" onClick={onOpen} aria-label={`Open stop 1, ${first?.name ?? ""}`}>
      <RouteSketch walk={walk} favorite={favorite}/>
      {/* no referrerPolicy: Google checks the referrer against the key's website restrictions */}
      {photo && <img src={photo.src} alt="" onLoad={() => setLoaded(true)} onError={() => setPhoto(null)}/>}
    </button>
    {photo && loaded && <PhotoCredit author={photo.author}/>}
  </figure>;
}

// "Available now" on the walk page: the stop that would be shut or closing when you'd get there, starting now. Hours
// come from Google; a stop without them is said to be unknown, never closed.
const tooLate = (walk, now) => Boolean(walk.event) && now - new Date(walk.leaveAt) > 5 * 60_000;
/** A walk that ends at an event: where to be, and when. Too late for all of it, it says so, and from which stop on there's still time for it. */
function EventTime({ walk, now }) {
  const at = new Date(walk.leaveAt), there = new Date(walk.thereAt), by = `by ${clockWords(there)}`, venue = walk.event.venueName, day = bostonDayKey(at) === bostonDayKey(now) ? "" : ` ${dayWord(bostonDayKey(at))}`;
  if (!tooLate(walk, now)) return <p className="plan-hours">Be at {walk.stops[0].name} at {clockWords(at)}{day}, and at {venue} {by}</p>;
  const left = (there - now) / 60_000, whole = walk.arriveMin?.at(-1), from = walk.stops.slice(0, -1).findIndex((_, i) => whole - walk.arriveMin?.[i] <= left); // the last stop is the venue
  return <p className="plan-hours is-closes-soon">{from > 0 ? `This was timed from ${clockWords(at)}. Begin at stop ${from + 1}, ${walk.stops[from].name}, to be at ${venue} ${by}.`
    : `It’s too late for this walk. Go straight to ${venue} to be there ${by}.`}</p>;
}

function PlanHours({ walk, availability, now, planDay = null, onSwap }) {
  const { status, holiday } = availability;
  const checked = hoursCheckedNote(walk.hoursAsOf); // where the hours come from, so "open" never reads as live
  const line = <PlanHoursLine walk={walk} availability={availability} now={now} planDay={planDay} onSwap={onSwap}/>;
  return status !== "unknown" && (checked || holiday) ? <div className="plan-hours-wrap">{line}
    <p className="plan-hours-source">{holiday ? `${holiday}: many places close or keep short hours, so check before you go.`
      : `${checked}. Places change them, so check before a special trip.`}</p></div> : line;
}

function PlanHoursLine({ walk, availability, now, planDay = null, onSwap }) {
  const { status, stops, arrivals, holiday } = availability;
  const then = planDay ? ` ${dayWord(planDay)}` : ""; // "when you'd get there on Sat"
  // a stop from our own list nearly never has hours: a walk with one isn't "good now" because the others are open
  const blank = hoursUnknownAt(walk.stops.filter(stop => isOurs(stop.placeId) && !stop.hours && groupOf(stop.primaryType) !== "outdoors").map(stop => stop.name));
  if (blank && ["good", "unknown"].includes(status)) return <p className="plan-hours">{blank}, so check before you go</p>;
  // a holiday's hours aren't the usual ones: no tick, and nothing is "good now"
  if (status === "good" && holiday) return <p className="plan-hours">On a usual day, every stop with hours is open when you’d get there</p>;
  if (status === "good") return <p className="plan-hours is-good"><Icon name="check" size={14}/><span>{walk.event && new Date(walk.leaveAt) > now ? "Good at that time" : availabilityLabel("good", planDay)}: every stop with hours is open when you’d get there{then}</span></p>;
  if (status === "unknown") return <p className="plan-hours">{availabilityLabel("unknown", planDay)}: check before you go</p>;
  const index = stops.indexOf(status), { openNow, closes } = arrivals[index];
  // closed, with no day picked, is browsing, not a broken walk: say it calmly and point to planning ahead. "Right now"
  // only when it's shut now; one that's open now and shuts before you'd arrive says that (L3)
  if (status === "closed" && !planDay) return <p className="plan-hours is-closes-soon">{walk.stops[index].name} {openNow ? `closes at ${clockWords(closes)}, before you’d get there` : "is closed right now"}.
    Pick a day to plan it for when it’s open.
    {onSwap && <button type="button" className="plan-swap" onClick={onSwap}>Swap {walk.stops[index].name}</button>}</p>;
  return <p className={`plan-hours is-${status}`}>{availabilityLabel(status, planDay)}: {walk.stops[index].name}
    {status === "closed" ? openNow ? ` closes at ${clockWords(closes)}, before you’d get there${then}.` : ` is closed when you’d get there${then}.`
      : ` closes at ${clockWords(closes)}, soon after you’d get there${then}.`}
    {/* a way forward, not just a warning: swap the stop in your own copy of the walk */}
    {status === "closed" && onSwap && <button type="button" className="plan-swap" onClick={onSwap}>Swap {walk.stops[index].name}</button>}</p>;
}
