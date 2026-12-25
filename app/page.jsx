"use client";

import { Component, Suspense, lazy, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { MapIcon, Settings02Icon, UserGroupIcon, UserIcon } from "@hugeicons/core-free-icons";
import { AuthGate } from "./auth-gate";
import { BostonMap } from "./boston-map";
import { letGo, lifts, openLayers, useLayers } from "./layers";
import { GoogleBostonMap, MAP_DRAWN } from "./google-boston-map";
import { ApiMonitor } from "./api-monitor";
import { Icon } from "./icons";
import { LikesPage } from "./outing";
import { FavoritesChip, OpenNowChip, RouteList, StartHere, WhatNow, routeKey } from "./route-list";
import { whatNowLine } from "../lib/what-now.mjs";
import { RouteFilters } from "./route-filters";
import { PlaceProfile } from "./place-profile";
import { useListKit, usePlacesLayer } from "./use-places-layer";
import { DirectionsPanel } from "./directions-panel";
import { PastWalk, PlanDetail } from "./plan-detail";
import { PlanEditor } from "./plan-editor";
import { DayPicker, DayPlan } from "./day-row";
import { EventsSection } from "./events-section";
import { afterWord, BUFFER_MIN, eventEnd, eventsOnDay, eventTimeLabel, lateNight, walkWhen } from "../lib/my-events.mjs";
import { MePage, RankPrompt, walkedOn } from "./profile";
import { SettingsPage } from "./settings";
import { UsageNotice } from "./usage";
import { LogPage } from "./log-page";
import { FeedPage, useSocial } from "./feed";
import { ShareSheet } from "./share-sheet";
import { addComment, blockPerson, loadFeed, loadLinkShare, otherSide, savedCopy, savedId, shareFromWalk, sharedDay, sharerName, shareToWalk, sharedWith } from "../lib/social.mjs";
import { deleteAccount } from "../lib/account.mjs";
import { completeSharedRoute, deleteLoggedExcursion } from "../lib/log-excursion.mjs";
import { walks as fallbackWalks, walkStats } from "./walks";
import { buildWalkingRoute, googleMapRenders, googleMapsConfigured } from "../lib/google-maps.mjs";
import { withSuggestion } from "../lib/keep-suggestion.mjs";
import { legFresh, legKey, legMinutes, legsOf, metersToEnd, navSteps, splitPathAtStops, travelTotal } from "../lib/legs.mjs";
import { followRoute, startTrack } from "../lib/off-route.mjs";
import { NavBanner } from "./nav-banner";
import { useMotionChoice, useThemeChoice } from "./theme";
import { compassTarget, takeCue, turnCue, wrongWay, nearStop } from "../lib/heading.mjs";
import { distanceM, walkMinutes } from "../lib/suggest.mjs";
import { buzz, canBuzz } from "./haptics";
import { ArrivalToast, HowItWorks, keptHere, markSeenHowItWorks, seenHowItWorks } from "./walk-moments";
import { hereLabel, voiceOf } from "../lib/prompts.mjs";
import { MapKey } from "./map-key";
import { FINDS } from "../lib/walk-content.mjs";
import { findsForWalk, loadFound } from "../lib/finds.mjs";
import { loadSharedRoutes, popularWalkIds, rankSharedWalks } from "../lib/popular.mjs";
import { endPlaceSearchSession, googlePlaceSuggestions, localPlaceMatches, mergePlaceResults, MIN_GOOGLE_CHARS } from "../lib/place-search.mjs";
import { fetchPlaceProfile } from "../lib/place-profile.mjs";
import { fetchDirections, timeLabel } from "../lib/directions.mjs";
import { getLocationOnce, LOCATION_OFF, locationErrorMessage, locationRetryable, LOST_MS, watchUserLocation } from "../lib/location.mjs";
import { answered, deleteSavedOuting, mayHaveRow, saveOuting } from "../lib/save-outing.mjs";
import { loadRoutes, routesForMap, walkIsGone } from "../lib/routes.mjs";
import { deleteNote, photoNote } from "../lib/delete-note.mjs";
import { loadWalkPhotos, shotsFor } from "../lib/stop-photos.mjs";
import { anyActive, applyFilters, categoryCounts, emptyFilters, matchesQuery, optionCounts, rankForCompany } from "../lib/route-filters.mjs";
import { clockWords, closedLast, mostlyClosed, walkAvailability } from "../lib/availability.mjs";
import { bostonDayKey, DEFAULT_START_MIN, hoursNote, keepDay, planDays, planWhen } from "../lib/plan-day.mjs";
import { isStale, loadEvents } from "../lib/events.mjs";
import { bestInsertIndex, buildSuggestData, chainNearby, nearbyForDraft, nextStopIdeas, routesFromStart, thirdStops, withHours } from "../lib/suggest-data.mjs";
import { addToWalk, arriveAt, limitsFrom, shutOnArrival, thirdStopsFor, walksFromStart, whatWouldHelp } from "../lib/itinerary-data.mjs";
import { placesForView } from "../lib/nearby-places.mjs";
import { sharedWalk, shareWalk, walkIdFromSearch, walkLink } from "../lib/share-link.mjs";
import { addRecent, loadRecent, removeRecent, saveRecent } from "../lib/recent-searches.mjs";
import { completionFor, guestDisplayName, toggleFavorite } from "../lib/profile-store.mjs";
import { presetAvatarSource, resolveProfileAvatar, saveAccountProfile } from "../lib/profile-avatar.mjs";
import { nearestArea, withExcursionCardMeta, withNearestTStop } from "../lib/excursion-card-meta.mjs";
import { endedAs, endedEarly, endPanel, keepable, reached, walkRecord } from "../lib/walk-record.mjs";
import { nameAfter, nameFromEnds } from "../lib/walk-name.mjs";
import { loadWalkSession, restoredWalk, RESUME_MS, saveWalkSession, sessionWalk, walkSessionKey } from "../lib/walk-session.mjs";
import { daylightOn, eventPlansOn, eventsOn, feedOn, lobbiesOn, navCameraOn, openPlaces, placesLayerOn, recommenderOn, socialOn } from "../lib/features.mjs";
import { acceptInvite, createLobby, isRefused, leaveLobby, loadLobby, loadMyLobbies, loadPeople, lobbyError, lobbyKey, lobbyStops, mergeWalk, placesFromLobby, remoteChange, removePerson, saveLate, saveLobby, saveOutcome, subscribeLobby, walkedLobby } from "../lib/lobby.mjs";
import { LobbyBar, WithFriends } from "./lobby-bar";
import { InviteSheet, JoinSheet } from "./lobby-sheets";
import { TalkButton, useTalk, WalkTalk } from "./walk-talk";
import { sendMessage, setEditing, suggestion, unreadTalk } from "../lib/talk.mjs";
import { keep, kept, keptOf, sendWords } from "../lib/unsent.mjs";
import { takesMore } from "../lib/sign-out.mjs";
import { lobbyTokenFromSearch } from "../lib/lobby.mjs";
import { excursionSession } from "../lib/log-excursion.mjs";
import { deleteWalkHistory, exportHistory, guestOwner, hasHistory, walkSource, withTombstone } from "../lib/profile-sync.mjs";
import { COMPANY, keepEdit, keepUnseen, ownKey } from "../lib/own-storage.mjs";
import { removeShots, useSaved } from "./use-saved";
import { ClaimStep } from "./claim-step";
import { newAreas, routablePicks, walkedAreas, walksFromHere } from "../lib/your-boston.mjs";
import { canReplay, shotsForCompletion } from "../lib/replay.mjs";

// Journey Replay: its own chunk, fetched when a "Replay the walk" button shows (app/replay-button.jsx)
import { loadReplay, loadedReplay, ReplayBoundary } from "./replay-button";
import { DUR, EASE, heedSwipe, move, reducedMotion, restsAt, swiped } from "./motion";
import { cardBeside as cardOnMap, NONE, TURNS, walkCard } from "./map-math";
import { mapFoot, useWalkSheet } from "./use-walk-sheet";
import { cleanPreferences, outingFor } from "../lib/outing.mjs";
import { discoverPicks, tasteDetail, tasteOf } from "../lib/discover.mjs";
import { fitFirst, pickedForYou, tasteFrom, withLearned } from "../lib/for-you.mjs";
import { addList, listsWith, removeList, toggleInList } from "../lib/lists.mjs";
import { ListSheet } from "./list-sheet";

const emptyTaste = { off: [], notFor: [] };
import { milestoneFor } from "../lib/milestones.mjs";
import { START_TIMES, nextUp, upcoming, withPlan, withoutPlan } from "../lib/walk-days.mjs";
import { WalkDaySheet } from "./walk-day-sheet";
import { friendlyError } from "../lib/friendly-error.mjs";
import { analytics, analyticsWalkId, usageBuild } from "../lib/analytics.mjs";

// If Google Maps fails (bad key, quota, offline) or throws while drawing, fall back to the built-in map instead of
// taking the whole app down with it.
class MapBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.warn("Map crashed; using the built-in map", error); this.props.onFail?.(); }
  render() { return this.state.failed ? null : this.props.children; }
}
const maxStops = 5;

// The bottom sheet moves by scrolling; jump instead of gliding when the device asks for less motion.
const scrollBehavior = () => reducedMotion() ? "auto" : "smooth";

// Moving the sheet from code (handle taps, opening a walk, search): the page's scroll snapping can catch a smooth scroll
// at the wrong resting point, or a smooth scroll can stall, so snapping is off for the move and the page lands exactly
// on `top` at the end. Finger drags still snap natively. `to` may be a function, for a resting place that can move on the
// way there (the usage line raises the sheet's rest just after the first paint): the page lands where it is by then.
let sheetMove = 0;
function scrollSheetTo(to, instant = false) {
  const at = () => typeof to === "function" ? to() : to, top = at();
  const root = document.documentElement;
  const there = () => Math.abs(window.scrollY - Math.max(0, Math.min(at(), root.scrollHeight - root.clientHeight))) <= 2;
  const move = ++sheetMove, behavior = instant ? "auto" : scrollBehavior(), rests = there(), far = window.scrollY - top;
  letGo(); // still held for a keyboard on its way out
  let timer = 0;
  root.style.scrollSnapType = "none";
  // further than a screen: go near first, so the glide ends before the timeout does
  if (!instant && Math.abs(far) > window.innerHeight) window.scrollTo({ top: top + Math.sign(far) * window.innerHeight, behavior: "instant" });
  window.scrollTo({ top, behavior });
  /** Whether the page is still this move's: a newer one may have taken over. */
  const over = () => {
    window.removeEventListener("scrollend", land);
    window.removeEventListener("touchstart", stop);
    window.removeEventListener("wheel", turned);
    clearTimeout(timer);
    return move === sheetMove;
  };
  // Once only, at scrollend or the timeout, whichever comes first: the later one would pull a scroll the person (or
  // keyboard focus) made since back to `top`. An older move doesn't ask where it was going: that may be gone.
  const land = event => {
    if (move === sheetMove && event && behavior === "smooth" && !there()) { // the end of an earlier scroll, or of the jump. Or the browser broke it off, to show the first letter you typed: on it goes
      const y = window.scrollY, on = () => { if (move === sheetMove && window.scrollY === y) window.scrollTo({ top: at(), behavior }); };
      return void requestAnimationFrame(() => requestAnimationFrame(on));
    }
    if (!over()) return;
    if (!there()) window.scrollTo(0, at());
    root.style.scrollSnapType = "";
  };
  const turned = ({ target }) => { if (target.closest(".bottom-sheet") && over()) root.style.scrollSnapType = ""; }; // a wheel: from now on the page is yours
  // A finger on the sheet stops it there and then: the page would run on under it, and Safari pull it back and forth. Once the
  // finger scrolls, the page is its own (and snaps again: Safari settles where it comes to rest as you let go). If it only touched,
  // the sheet goes on.
  const stop = ({ target, changedTouches: [finger] }) => {
    if (!target.closest(".bottom-sheet") || !over()) return;
    window.scrollTo({ top: window.scrollY + Math.sign(at() - window.scrollY), behavior: "instant" }); // a pixel on: Safari doesn't hear one that's where it is, and glides
    const what = ["touchmove", "touchend", "touchcancel"], next = ({ type, touches, changedTouches: [now] }) => {
      const scrolls = Math.abs(now.clientY - finger.clientY) > 8;
      if (type === "touchmove" ? !scrolls : touches.length) return;
      for (const type of what) window.removeEventListener(type, next);
      if (move !== sheetMove) return;
      if (scrolls) root.style.scrollSnapType = ""; else scrollSheetTo(to, instant);
    };
    for (const type of what) window.addEventListener(type, next, { passive: true });
  };
  if (rests) return land(); // nothing will scroll, so no scrollend: don't leave one waiting for the next scroll
  if ("onscrollend" in window) window.addEventListener("scrollend", land);
  window.addEventListener("touchstart", stop, { passive: true });
  window.addEventListener("wheel", turned, { passive: true });
  timer = setTimeout(land, 700); // older Safari has no scrollend
}

// A walk stop or suggested place, in the editor's place shape.
const asPlace = stop => ({
  placeId: stop.placeId,
  osm_id: stop.placeId ? `google:${stop.placeId}` : stop.id ?? stop.name, // same id as tapping that place on the map
  name: stop.name, latitude: stop.point?.[0] ?? stop.lat, longitude: stop.point?.[1] ?? stop.lng,
  address: stop.address ?? "", tags: { description: stop.note ?? "" }, primaryType: stop.primaryType,
});
const LEG_MODES_KEY = "routable.legModes.v1";
const BUZZ_KEY = "routable.buzz.v1"; // "off" when someone turned turn buzzes off
const supabaseReady = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const WALK_STILL_ON = "Your walk is still on. Tap End to stop it.";
// after "Delete my walk history", when the server hasn't confirmed erasing the usage data (the client asks again by itself)
const DELETE_OWED = {
  guest: "Your usage data couldn’t be deleted just now, so ontheway tries again whenever it’s open here.",
  account: "Your usage data couldn’t be deleted just now, so ontheway tries again whenever you’re signed in here.",
};

// Build from here: which of the map's place icons count for each intent, and what to search Google Maps for instead.
const INTENT_ICONS = { eat: ["restaurant", "cafe", "bakery"], hang: ["cafe", "bar", "park", "books", "shopping"],
  explore: ["park", "museum", "landmark", "venue", "church", "water", "aquarium", "bridge"] };
const INTENT_QUERY = { eat: "food", hang: "cafes and parks", explore: "things to do" };

// "until 11:40 PM today": how long an ended walk can be picked back up
const untilWords = (at, now) => `${timeLabel(new Date(at))} ${bostonDayKey(new Date(at)) === bostonDayKey(now) ? "today" : "tomorrow"}`;

// Where the walks we made ourselves give fewer than three, the rest are put together from our own list of places (lib/more-walks.mjs)
const fromOurList = recommenderOn && openPlaces !== "off", kitOn = fromOurList || recommenderOn && daylightOn; // parks after dark and our own list come with app/list-kit.jsx

const emptyWalk = { id: "no-route", title: "", area: "", category: "", description: "", stops: [], path: [] };

export default function Home() {
  return <AuthGate>{account => <Planner key={account.user?.id ?? "guest"} {...account}/>}</AuthGate>;
}

const LOADING_WALKS = "Loading premade walks…";
const hereForNow = () => `Saved ${keptHere()}. Couldn’t reach your account yet.`; // the finish card's words
// The address this page loaded is one the app wrote (its history entries carry { routable: true }, and keep it through a
// reload), not a link from someone: read once, before the app pushes any entry of its own.
const ownAddressAtLoad = typeof window !== "undefined" && window.history.state?.routable === true;
// The origin the walk on that address was opened with: each entry the app writes keeps it (S3, D4), so a reload or
// Forward starts the walk as it was opened, never as a link. null for an entry from before this was kept.
const originAtLoad = ownAddressAtLoad ? window.history.state.origin ?? null : null;
// The cue a start acted on (analytics spec §7.1, F13): Next up opens its walk as "today", the finish's From here as
// "from_here", and nothing else opens with those origins, so any other open clears the prompt.
const PROMPT_OF = { today: "next_up", from_here: "finish_suggestion" };
function Planner({ user, client, guestName, onSignOut, onExitGuest, link = null, onLinkUsed = () => {}, guestOpen, walkOn, sessionEnded = false, onSessionOver }) {
  const [themeChoice, setThemeChoice] = useThemeChoice(); // System / Light / Dark, set in Settings
  const [motionChoice, setMotionChoice] = useMotionChoice(); // System / Less, set in Settings
  const userId = user?.id;
  // What a guest had open when this account's session answered late (AuthGate): empty for any other start. A guest who was
  // looking at another account's walks, still kept in this browser, leaves only the page behind.
  const [carried] = useState(() => {
    const open = guestOpen.current;
    return !open.owner || open.owner === userId ? open : { page: open.page, layers: open.layers };
  });
  const tookOver = (carried.view ?? "list") !== "list"; // a walk or an edit was open: no link or older walk opens over it
  const nowOpen = {}; // the same, of this planner, by name
  const useCarried = (name, initial) => {
    const state = useState(carried[name] ?? initial);
    nowOpen[name] = state[0];
    return state;
  };
  const [mapFailed, setMapFailed] = useState(false); // Google Maps broke: show the built-in map
  const [routeCatalog, setWalks] = useState([]); // none until they load: one opened or started before would be gone when they arrived
  const [catalogIds, setCatalogIds] = useState(null); // every catalogue walk's id, out-of-season ones too; null until loaded
  const [sharedRoutes, setSharedRoutes] = useState([]);
  const rankedWalks = useMemo(() => rankSharedWalks(routeCatalog, sharedRoutes), [routeCatalog, sharedRoutes]);
  const popularityRequest = useRef(0);
  const [walksStatus, setWalksStatus] = useState(LOADING_WALKS);
  const [selectedWalkId, setSelectedWalkId] = useCarried("selectedWalkId", null);
  const [selectedCompletionId, setSelectedCompletionId] = useCarried("selectedCompletionId", null);
  const [filters, setFilters] = useCarried("filters", emptyFilters); // one set of filters for the list and the map
  const [selected, setSelected] = useCarried("selected", null);
  // Location is off until you ask for it: the locate button on the map (follow me), or doing a walk (turn-by-turn
  // follows you). It's kept in memory only while one of those is on, never stored or sent anywhere.
  const [following, setFollowing] = useState(false);
  const [location, setLocation] = useState(null);
  const [accuracy, setAccuracy] = useState(null); // meters, from the same fix as location
  const [motion, setMotion] = useState(null); // { course, speed, at } from the same fix: the walking camera's direction
  const [locationStatus, setLocationStatus] = useState("");
  const [step, setStep] = useCarried("step", null);
  const [arrived, setArrived] = useCarried("arrived", false); // at stop `step` (the arrival card is up), not yet walking on
  const [skipped, setSkipped] = useCarried("skipped", []); // stop indexes passed by with Skip this stop (never counted as visited)
  const [skipToast, setSkipToast] = useState(null); // { at, key }: "Skipped … · Undo"
  const [showHowTo, setShowHowTo] = useState(false); // "How a walk works", from the ? and the walk page's link
  const [firstWalk, setFirstWalk] = useCarried("firstWalk", false); // this walk is the first on this device: one-line hints in place
  const [complete, setComplete] = useCarried("complete", false);
  const [finishMilestone, setFinishMilestone] = useCarried("finishMilestone", null);
  const [finishId, setFinishId] = useCarried("finishId", null); // whose finish card is up: the walk just finished or ended
  const [daySheetFor, setDaySheetFor] = useState(null); // walk id: "Pick a day" is open for it
  const [listSheetFor, setListSheetFor] = useState(null); // walk id: "Add to a list" is open for it
  const walkRun = useRef(carried.run ?? null);
  const [openedAt] = useState(() => Date.now());
  // Everything kept about your walks, here and in the account (app/use-saved.js)
  const saved = useSaved({ client: supabaseReady ? client : null, userId, guestName, sessionEnded, openedAsGuest: carried.openedAt ?? null, walkingRun: () => walkRun.current?.activityId ?? null });
  const { profile, loaded: profileLoaded, updateProfile, accountReady: historySynced, accountFailed: pullFailed } = saved;
  const [accountName, setAccountName] = useState(null);
  const [accountAvatarPath, setAccountAvatarPath] = useState(null);
  const [accountAvatarUrl, setAccountAvatarUrl] = useState(null);
  const [nameLoading, setNameLoading] = useState(Boolean(userId));
  const [nameError, setNameError] = useState("");
  const signupName = user?.user_metadata?.display_name;
  const displayName = userId ? accountName || (typeof signupName === "string" && signupName.trim()) || "You" : guestDisplayName(profile.name);
  const [showProfile, setShowProfile] = useState(carried.page === "profile");
  const [showSettings, setShowSettings] = useState(carried.page === "settings");
  const [showLog, setShowLog] = useState(carried.page === "log");
  const logOpened = useRef(false); // Log a past walk has a Google map of its own, a billed load: not before someone opens it
  if (showLog) logOpened.current = true;
  // Friends: a signed-in account only (guests and anonymous sessions have no one to share with)
  const signedIn = supabaseReady && Boolean(userId);
  const social = useSocial(feedOn && signedIn ? client : null, feedOn && signedIn ? userId : null); // off: no share button, no Friends scope
  const [showFeed, setShowFeed] = useState(carried.page === "feed");
  const [shareFor, setShareFor] = useState(null); // { walk, completion }: the share sheet is open
  const [replayFor, setReplayFor] = useState(null); // a completion id: Journey Replay is open
  // the replay's code, when the button hasn't fetched it yet; a failed fetch makes a new one, as lazy() keeps its failure
  const [replayTry, setReplayTry] = useState(0);
  // the replay that's open: there at once if its code is (no Suspense round), else once it comes; and the same one until another opens, or its film would start over at the page's next change
  const Replay = useMemo(() => loadedReplay() ?? lazy(() => loadReplay().then(component => ({ default: component }))), [replayFor, replayTry]); // eslint-disable-line react-hooks/exhaustive-deps
  // Public / Friends: whose walks the list and the map show. Only offered once you have a friend; filters never change it.
  const [scope, setScope] = useState("public");
  const [friendShares, setFriendShares] = useState([]);
  const friendsScope = social.friends.length > 0 && scope === "friends";
  useEffect(() => {
    if (!friendsScope) return;
    let stale = false;
    loadFeed(client, { limit: 30 }).then(({ items }) => { if (!stale) setFriendShares(items.filter(item => item.owner !== userId)); }).catch(() => {});
    return () => { stale = true; };
  }, [friendsScope, client, userId, social.friendships]);
  const friendWalks = useMemo(() => friendShares.map(shareToWalk), [friendShares]);
  const [draftPlaces, setDraftPlaces] = useCarried("draftPlaces", []);
  const [savingOuting, setSavingOuting] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null);
  const [planNotice, setPlanNotice] = useState("");
  const [linkNotice, setLinkNotice] = useState(""); // a friend's link that didn't open, said on the walk in progress (P3-7)
  // After a delete: back where the walk was opened (Profile or the list), and one quiet line there says what went
  // (research R14). `profile`: which of the two it belongs to; it goes when you open a walk or leave that place.
  const [doneNote, setDoneNote] = useState(null);
  const [deletion, setDeletion] = useState({}); // { [record]: "busy" or "failed" }: only that record's own page shows it
  const returnTo = useRef(null); // "profile" when Profile opened the walk that's showing
  const [placeProfile, setPlaceProfile] = useState(null); // the place card (app/place-profile.jsx): the place, and `back`, where the page was before it came
  const [savedOuting] = useState(() => carried.savedOuting ?? { current: null }); // { key, id }: the row Save walk made
  const [building, setBuilding] = useState(false);
  const [justMade, setJustMade] = useState(null); // { id, at, joined }: the walk just built, whose line draws itself on the map (app/use-thread.js)
  const [routeError, setRouteError] = useState("");
  const [view, setView] = useCarried("view", "list"); // sheet shows: "list" of walks, one plan's "detail", or the plan "edit"or
  const [forkOf, setForkOf] = useCarried("forkOf", null);    // { heading } for the editor
  const [draftTitle, setDraftTitle] = useCarried("draftTitle", "");
  const [editHistory, setEditHistory] = useCarried("editHistory", []); // earlier drafts, newest last: Undo steps back one change
  const [changedStop, setChangedStop] = useState(null); // the stop your last change was about; null after a friend's
  const [editStart, setEditStart] = useCarried("editStart", null);   // what the editor opened with, to tell a real edit from none
  const [mapPicking, setMapPicking] = useState(false); // "Pick on the map": a prompt over the map until a place is added or Done
  const [discarded, setDiscarded] = useState(null);   // a cancelled draft with changes, for "Edits discarded · Undo"
  const [editFrom, setEditFrom] = useCarried("editFrom", "list");
  // In-app directions: where to, how, and the result. Your location is used for the request only, never stored.
  const [dirTarget, setDirTarget] = useState(null);        // { name, point, placeId? }
  const [dirMode, setDirMode] = useState("WALKING");
  const [dirState, setDirState] = useState({ status: "idle" });
  const [dirOrigin, setDirOrigin] = useState(null);
  const [dirFocus, setDirFocus] = useState(null);
  const [dirFrom, setDirFrom] = useState("list");
  // Getting between stops: how you travel each leg (kept for this browser session) and the routes fetched for them.
  // Walking legs need no Google call until you ask for their steps or follow them on the walk.
  const [legModes, setLegModes] = useState({});   // { walkId: { legIndex: "TRANSIT" } }, walking when unset
  const [legRoutes, setLegRoutes] = useState({}); // legKey -> { status, result, error, at }
  const legRoutesRef = useRef(legRoutes);
  legRoutesRef.current = legRoutes;
  const [navIndex, setNavIndex] = useState(0);    // the turn-by-turn step you're on during a walk
  const trackRef = useRef(startTrack());          // where you are against the leg's route (lib/off-route.mjs), and the same for render
  const [track, setTrack] = useState(trackRef.current);
  const [rerouting, setRerouting] = useState(null); // null | "busy" | "failed": the new directions you asked for
  const [navHidden, setNavHidden] = useState(false);
  const [buzzOn, setBuzzOn] = useState(null);     // null where the phone can't buzz or tap at all
  const [navCue, setNavCue] = useState(null);     // { name, at }: the banner plays it
  const navKeyNow = useRef(null);
  const cuesFired = useRef({ key: null, fired: new Set(), history: [] });
  const lastTurnAt = useRef(0);
  const catalogWalks = useMemo(() => rankedWalks.map(item => withNearestTStop(item, rankedWalks)), [rankedWalks]);
  const suggestData = useMemo(() => buildSuggestData(catalogWalks), [catalogWalks]);
  // "Add a stop" in the editor: stops from our walks a short walk from the draft
  const customWalks = useMemo(() => profile.customWalks.map(item => withExcursionCardMeta(item, catalogWalks)), [profile.customWalks, catalogWalks]);
  const [linkShare, setLinkShare] = useCarried("linkShare", null); // a walk someone sent you by link, as loaded
  const [preview, setPreviewWalk] = useState(carried.walk ?? null); // a Start here route opened without saving it; carried: the open walk, until the lists have it
  const listedWalks = useMemo(() => [...catalogWalks, ...customWalks, ...friendWalks], [catalogWalks, customWalks, friendWalks]);
  const previewWalk = listedWalks.some(item => item.id === preview?.id) ? null : preview; // never twice: the map draws each walk it's given
  const allWalks = useMemo(() => previewWalk ? [...listedWalks, previewWalk] : listedWalks, [listedWalks, previewWalk]);
  // Catalog walks get every filter; your own plans only the search (they have no category/tags).
  // Favorites: walks you've hearted (this browser). The Favorites tab narrows the list and the map to them.
  const [listTab, setListTab] = useState("all");
  const favoriteIds = useMemo(() => new Set(profile.favorites ?? []), [profile.favorites]);
  const completedIds = useMemo(() => new Set(profile.completions.filter(item => !endedEarly(item)).map(item => item.walkId)), [profile.completions]); // green on the map: walked to the end
  // Next up: walks you picked a day for, today and after (Pick a day), at most three rows at the top of Home.
  const nextWalks = useMemo(() => {
    const known = new Map(allWalks.map(item => [item.id, item]));
    return nextUp(profile.plans.filter(item => known.has(item.walkId)))
      .map(plan => ({ ...plan, walk: known.get(plan.walkId), time: START_TIMES.find(([minutes]) => minutes === plan.startMin)?.[1]?.toLowerCase() ?? null }));
  }, [profile.plans, allWalks]);
  // "Walking with" (Solo / Date / Friends / Family): one control for who's coming. It ranks the walk list and the next
  // stops and words the photo prompts. Kept on this device, so the answer carries to the next walk.
  const [company, setCompany] = useState(null);
  // What today's walk is for, said beside the suggestions: it lives while the app is open and never changes what you like.
  const [today, setToday] = useState({ mood: null, minutes: null, budget: null, walking: null });
  // What you like: your own picks, else what the walks you hearted or finished say (ours and your own, not a friend's).
  const learned = useMemo(() => recommenderOn ? tasteFrom(profile, [...catalogWalks, ...customWalks]) : [], [profile, catalogWalks, customWalks]);
  const likes = useMemo(() => withLearned(profile.preferences, learned), [profile.preferences, learned]);
  const asked = useMemo(() => ({ saved: likes, today: { ...today, company } }), [likes, today, company]);
  const wanted = useDeferredValue(asked); // the chip answers first, then the walks are worked out
  const [likesOpen, setLikesOpen] = useState(false);
  // Choosing what you like: "held" keeps every card from asking for a new photo, so no tap costs a Google call; "past" is
  // when you've scrolled on down the list, choices still out. It ends with Done, or by going anywhere else.
  const [choosing, setChoosing] = useState(null);
  const saveLikes = preferences => {
    setChoosing("held");
    updateProfile({ preferences: { ...preferences, at: new Date().toISOString() } });
  };
  useEffect(() => { try { setCompany(localStorage.getItem(ownKey(COMPANY))); } catch {} }, []);
  function chooseCompany(next) {
    setCompany(next);
    try { if (next) localStorage.setItem(ownKey(COMPANY), next); else localStorage.removeItem(ownKey(COMPANY)); } catch {}
  }
  // "Open now" (opt-in): each walk checked against its stops' hours at the time you'd reach them, re-checked each minute.
  const [openNow, setOpenNow] = useState(false);
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setClock(new Date()), 60_000); return () => clearInterval(timer); }, []);
  // Planning ahead: the day you're looking at (null = Today, i.e. now) and when you'd set off that day.
  const [planDay, setPlanDay] = useState(null);
  const [planMinutes, setPlanMinutes] = useState(DEFAULT_START_MIN);
  useEffect(() => { setPlanDay(day => keepDay(day, clock)); }, [clock]); // past midnight, a day that's gone falls back to Today
  const when = useMemo(() => planWhen(planDay, planMinutes, clock), [planDay, planMinutes, clock]);
  // what to add next: ideas that carry the walk on from your last stop, else whatever's close to any stop
  useListKit(kitOn, false); // right after the first screen, so whatever it decides is decided before anybody asks for a walk
  const { kit: ideasKit } = useListKit(kitOn && view === "edit", fromOurList);
  const draftNearby = useMemo(() => {
    if (view !== "edit") return [];
    const draft = draftPlaces.map(place => ({ placeId: place.placeId, name: place.name, point: [Number(place.latitude), Number(place.longitude)] }));
    const ideas = recommenderOn ? ideasKit?.ideas(draft, suggestData, when, wanted) ?? addToWalk(draft, suggestData, when, wanted) : nextStopIdeas(suggestData, draft, { company });
    return ideas.length ? ideas : nearbyForDraft(suggestData.places, draft);
  }, [view, draftPlaces, suggestData, company, when, wanted, ideasKit]);
  // "Start here" after an event uses the event's end; everything else keeps the day you picked
  const [afterEvent, setAfterEvent] = useState(null); // the event "Start here" begins after, if any
  const startWhen = useMemo(() => afterEvent ? eventEnd(afterEvent, when) : null, [afterEvent, when]);
  // the city's events for Today and the picked day; a failed load leaves just your own, with no error card
  const [cityEvents, setCityEvents] = useState({}); // dayKey -> events
  const todayKey = bostonDayKey(clock);
  useEffect(() => {
    if (!eventsOn || !client) return;
    let stale = false;
    for (const day of new Set([todayKey, planDay].filter(Boolean))) {
      loadEvents(client, day).then(list => { if (!stale) setCityEvents(old => ({ ...old, [day]: list })); }).catch(() => {});
    }
    return () => { stale = true; };
  }, [client, todayKey, planDay]);
  const dayEvents = useMemo(() => [...profile.myEvents, ...Object.values(cityEvents).flat().filter(event => !isStale(event, clock))], [profile.myEvents, cityEvents, clock]);
  const availability = useMemo(() => new Map(catalogWalks.map(item => [item.id, walkAvailability(item, when).status])), [catalogWalks, when]);
  // "Right now": three walks for someone with no plan, judged against the clock (not the day picked for the list)
  const rightNow = useMemo(() => {
    const hidden = new Set(profile.taste?.notFor ?? []);
    if (recommenderOn) return pickedForYou(catalogWalks, { saved: likes, company, hidden, known: new Set([...completedIds, ...favoriteIds]), now: clock });
    const byId = new Map(catalogWalks.map(item => [item.id, item]));
    return discoverPicks(catalogWalks, { company, done: completedIds, now: clock,
      availability: new Map(catalogWalks.map(item => [item.id, walkAvailability(item, clock).status])),
      taste: tasteOf(profile, byId), examples: new Map([...tasteDetail(profile, byId)].map(([category, item]) => [category, item.example])),
      hidden, walkedAreas: new Set(walkedAreas(profile.completions, catalogWalks).map(area => area.name)) });
  }, [catalogWalks, company, completedIds, favoriteIds, clock, profile, likes]);
  const listLikes = recommenderOn ? profile.preferences : undefined; // the list follows only what you picked yourself, so a heart never reshuffles it
  // the walks every list, map and count starts from: one eligible set, so the map, the list and the chip counts agree
  const eligibleWalks = useMemo(() => openNow ? catalogWalks.filter(item => availability.get(item.id) !== "closed") : catalogWalks,
    [catalogWalks, openNow, availability]);
  const availableWalks = useMemo(() => {
    if (friendsScope) return friendWalks.filter(item => matchesQuery(item, filters.query));
    const ranked = closedLast(rankForCompany(fitFirst(applyFilters(eligibleWalks, filters), listLikes), company), id => availability.get(id));
    const all = [...ranked, ...customWalks.filter(item => matchesQuery(item, filters.query))];
    return listTab === "favorites" ? all.filter(item => favoriteIds.has(item.id)) : all;
  }, [eligibleWalks, filters, company, customWalks, listTab, favoriteIds, friendsScope, friendWalks, availability, listLikes]);
  // Searching with filters on: how many catalog walks the search alone would show that the filters (Open now too) hide.
  const hiddenByFilters = useMemo(() => !filters.query.trim() || listTab !== "all" || friendsScope ? 0
    : applyFilters(catalogWalks, { ...emptyFilters, query: filters.query }).length - applyFilters(eligibleWalks, filters).length,
  [catalogWalks, eligibleWalks, filters, listTab, friendsScope]);
  // category chip counts follow the tab: on Favorites they count favorites
  const tabWalks = useMemo(() => listTab === "favorites" ? eligibleWalks.filter(item => favoriteIds.has(item.id)) : eligibleWalks, [eligibleWalks, listTab, favoriteIds]);
  const counts = useMemo(() => categoryCounts(tabWalks, filters), [tabWalks, filters]);
  const panelCounts = useMemo(() => optionCounts(tabWalks, filters), [tabWalks, filters]);
  const popularIds = useMemo(() => popularWalkIds(catalogWalks), [catalogWalks]);
  const baseWalk = useMemo(() => {
    const stored = withHours(allWalks.find(item => item.id === selectedWalkId) ?? null, suggestData.places); // a filter never closes the plan you're looking at
    if (!stored || stored.category !== "Logged excursion") return stored;
    const related = profile.completions.filter(item => item.walkId === stored.id);
    const activity = related.find(item => item.photoPaths?.length || item.activityId || item.comments
      || item.priceCategory || Number.isFinite(item.peopleWith)) ?? related[0];
    if (!activity) return stored;
    return {
      ...stored,
      completedAt: activity.completedAt ?? stored.completedAt,
      priceCategory: activity.priceCategory ?? stored.priceCategory,
      peopleWith: Number.isFinite(activity.peopleWith) ? activity.peopleWith : stored.peopleWith,
      comments: activity.comments ?? stored.comments,
      photoPaths: activity.photoPaths?.length ? activity.photoPaths : stored.photoPaths,
      activityId: activity.activityId ?? stored.activityId,
    };
  }, [allWalks, selectedWalkId, profile.completions, suggestData]);
  const walk = baseWalk;
  // A walk kept for one of the city's events: that day's are asked for once more, so it can say when its event has moved or gone.
  const eventDay = eventPlansOn && walk?.event && walk.event.source !== "mine" && Date.parse(walk.event.startsAt) > clock ? bostonDayKey(new Date(walk.event.startsAt)) : null;
  useEffect(() => {
    if (!eventDay || !client) return;
    let stale = false;
    loadEvents(client, eventDay).then(list => { if (!stale) setCityEvents(old => ({ ...old, [eventDay]: list })); }).catch(() => {}); // not known, so nothing is said
    return () => { stale = true; };
  }, [client, eventDay]);
  const { kit: newsKit } = useListKit(Boolean(eventDay), false), eventNote = eventDay ? newsKit?.news(walk.event, cityEvents[eventDay] ?? null, clock)?.say : null;
  const selectedCompletion = selectedCompletionId ? profile.completions.find(item => item.id === selectedCompletionId) ?? null : null;
  // A walk you logged is a memory, its walk and its history entry in one: nothing starts it again, and a delete takes both.
  const loggedWalk = walk?.category === "Logged excursion";
  const tookWalk = loggedWalk ? null : selectedCompletion; // what this page's delete takes out of your history, if not the walk itself
  const recordId = tookWalk?.id ?? walk?.id ?? null;
  // B2: a past walk opened from its record, and its walk is here now (the walks were still loading): on to its own page,
  // as the same past walk. Focus goes along when it was on that view.
  const itsWalkCame = useRef(false);
  const pastWalkArrived = view === "past" && allWalks.some(item => item.id === selectedCompletion?.walkId);
  useEffect(() => {
    if (!pastWalkArrived) return;
    itsWalkCame.current = true;
    setSelectedWalkId(selectedCompletion.walkId);
    setView("detail");
  }, [pastWalkArrived]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { // as the page is drawn, and asked only now: up to here a frame may still have put the focus on the heading that's gone
    if (view !== "detail" || !itsWalkCame.current) return;
    itsWalkCame.current = false;
    const at = document.activeElement;
    if (at === document.body || sheet.current?.contains(at)) document.querySelector("#walk-title")?.focus({ preventScroll: true });
  }, [view]);
  const stats = walk ? walkStats(walk) : null;
  // While editing, the map shows the draft: straight dashes from stop to stop. It keeps its id through every change, so the map holds
  // still and its line goes along (app/use-thread.js); `changed` says which stop that was about.
  const draftWalk = useMemo(() => {
    if (view !== "edit") return null;
    const stops = draftPlaces.map(place => ({ id: place.osm_id, placeId: place.placeId, name: place.name, address: place.address, primaryType: place.primaryType, point: [Number(place.latitude), Number(place.longitude)] }));
    return { id: `draft:${editStart?.ids}`, area: "Draft walk", category: "Draft", symbol: "route", stops, path: stops.map(stop => stop.point), changed: changedStop };
  }, [view, draftPlaces, editStart?.ids, changedStop]);

  // ---------- legs between stops ----------
  const legs = useMemo(() => legsOf(walk), [walk]);
  // the walk's own leg times, keyed by stop pair, so the editor shows the same minutes as the walk page for legs it kept
  const knownLegs = useMemo(() => new Map(legs.map(leg => [`${asPlace(leg.from).osm_id}>${asPlace(leg.to).osm_id}`, leg.estimateMin])), [legs]);
  const walkLegModes = walk ? legModes[walk.id] : null;
  const modeOf = useCallback(index => walkLegModes?.[index] ?? "WALKING", [walkLegModes]);
  const entryOf = useCallback((leg, mode) => legRoutes[legKey(leg.from, leg.to, mode)] ?? null, [legRoutes]);
  const legRows = useMemo(() => legs.map(leg => {
    const mode = modeOf(leg.index), entry = entryOf(leg, mode);
    return { ...leg, mode, entry, minutes: legMinutes(leg, mode, entry) };
  }), [legs, modeOf, entryOf]);
  const travel = useMemo(() => travelTotal(legs, modeOf, entryOf), [legs, modeOf, entryOf]);
  // On the map, legs you ride or bike are drawn from their route; walking legs keep the walk's own line, unless you asked
  // for a new route from where you were. `ways`: where those went instead, for what turns green once you've walked it. A ride never does.
  const riddenLegs = legRows.filter(leg => (leg.mode !== "WALKING" || leg.entry?.from) && leg.entry?.status === "ready");
  const legSegments = useMemo(() => riddenLegs.flatMap(leg => leg.entry.result.segments), [legRows]); // eslint-disable-line react-hooks/exhaustive-deps
  const walkForMap = useMemo(() => {
    if (!walk || !riddenLegs.length) return walk;
    const ways = new Map(riddenLegs.map(({ index, mode, entry }) => [index, mode === "WALKING" ? entry.result.segments.flatMap(({ path }) => path) : []]));
    return { ...walk, ways, paths: splitPathAtStops(walk.path, walk.stops).filter((_, index) => !ways.has(index)) };
  }, [walk, legRows]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- turn-by-turn while doing a walk: from the stop you left to the one you're heading to ----------
  // "Directions from where you are" uses the same banner, compass and buzzes, from your location to the place.
  const dirLeg = useMemo(() => view === "directions" && dirTarget && dirOrigin && dirState.status === "ready"
    ? { index: -1, from: { name: "Your location", point: dirOrigin }, to: dirTarget } : null, [view, dirTarget, dirOrigin, dirState.status]);
  const walkLeg = view === "detail" && step != null && step > 0 && !arrived ? legs[step - 1] ?? null : null;
  const navLeg = walkLeg ?? dirLeg;
  // "You're here?": close to the stop on a good fix, the banner asks instead of pointing at a spot the route ends near.
  // It never moves on by itself; the walker taps Here. Once per stop (a new leg starts it over).
  // Directions to the first stop of the walk you came from: arriving there opens its arrival card, the walk started.
  const firstStopClosed = useMemo(() => walk?.stops.length ? walkAvailability(walk, walkWhen(walk, when)).stops[0] === "closed" : false, [walk, when]);
  const toFirstStop = view === "directions" && dirFrom === "detail" && walk && !loggedWalk && step == null && dirTarget
    && (dirTarget.placeId ? dirTarget.placeId === walk.stops[0].placeId : dirTarget.name === walk.stops[0].name);
  const hereLeg = walkLeg ?? (toFirstStop ? dirLeg : null);
  const [nearHere, setNearHere] = useState(false);
  useEffect(() => { setNearHere(false); }, [walkLeg?.index, hereLeg?.to.name]);
  useEffect(() => {
    if (!hereLeg || !location || !hereLeg.to.point) return;
    const meters = distanceM(location[0], location[1], hereLeg.to.point[0], hereLeg.to.point[1]);
    setNearHere(shown => nearStop(shown, meters, accuracy));
  }, [location, accuracy, hereLeg]);
  const navMode = walkLeg ? modeOf(walkLeg.index) : dirLeg ? dirMode : null;
  const navEntry = useMemo(() => walkLeg ? entryOf(walkLeg, navMode) : dirLeg ? { status: "ready", result: dirState.result } : null,
    [walkLeg, dirLeg, navMode, entryOf, dirState]);
  const navKey = walkLeg ? legKey(walkLeg.from, walkLeg.to, navMode) : dirLeg ? `dir:${dirTarget.placeId ?? dirTarget.name}:${dirMode}` : null;
  const navList = useMemo(() => navEntry?.status === "ready" ? navSteps(navEntry.result, navLeg.to.name) : [], [navEntry, navLeg]);
  const walking = view === "detail" && step != null;
  const trackLocation = following || walking || Boolean(dirLeg);
  const navFollow = useMemo(() => ({ index: navIndex, metersLeft: metersToEnd(navList[navIndex], trackLocation ? location : null) }), [navList, navIndex, trackLocation, location]);
  const navStep = navList[navFollow.index];
  // Compass and turn buzzes: walking legs only, once the steps are in and you have a location.
  const compassOn = navMode === "WALKING" && navList.length > 0 && trackLocation;
  const compass = useMemo(() => compassOn ? compassTarget(navList, navFollow.index, location, accuracy, navLeg.to.point) : null,
    [compassOn, navList, navFollow.index, location, accuracy, navLeg]);
  // Frame the turn you're on and the stop you're walking to, so where you're going is always on screen (before the
  // leg's route is in: both stops).
  const navFocus = useMemo(() => !walkLeg || navHidden ? null : navEntry?.status === "ready"
    ? [...(navStep?.path ?? []), navLeg.to.point] : [navLeg.from.point, navLeg.to.point], [walkLeg, navLeg, navHidden, navEntry, navStep]);

  // The walking camera (app/use-navigation-camera.js): on a walking leg the map follows you, route ahead. It never
  // moves a step on or marks a stop; the banner and the leg stay the authority for those.
  const navOverview = useMemo(() => navLeg ? [navLeg.from.point, navLeg.to.point, ...navList.flatMap(item => item.path ?? [])].filter(Boolean) : null,
    [navLeg, navList]);
  const navFix = useMemo(() => location ? { point: location, accuracy, ...motion } : null, [location, accuracy, motion]);
  const navCamera = useMemo(() => navCameraOn && navLeg && navMode === "WALKING"
    ? { session: navKey, fix: navFix, metersToTurn: navFollow.metersLeft, overview: navOverview } : null,
  [navLeg, navMode, navKey, navFix, navFollow.metersLeft, navOverview]);

  const mapWalk = view === "directions" ? emptyWalk : draftWalk ?? (view === "detail" ? walkForMap : null) ?? emptyWalk;
  const mapWalks = useMemo(() => view === "directions" ? []
    : draftWalk ? [draftWalk]
    // B3: a past walk opened from its record: the path you walked, never another walk's
    : view === "past" && selectedCompletion ? (selectedCompletion.path?.length > 1 ? [{ id: selectedCompletion.walkId, path: selectedCompletion.path, stops: [] }] : [])
    // a suggested walk isn't in the list, so add it while it's the one open, or its line never draws
    : routesForMap(previewWalk?.id === selectedWalkId ? [...availableWalks, previewWalk] : availableWalks, view === "detail" ? selectedWalkId : null)
      .map(item => item.id === walkForMap?.id ? walkForMap : item),
  [draftWalk, availableWalks, previewWalk, view, selectedWalkId, walkForMap, selectedCompletion]);
  /** Show one full page over the map (profile, feed, settings, log), or none: they never stack. */
  const showPage = useCallback(page => {
    setChoosing(null); // leaving the list, or Settings with What you like in it, ends choosing
    setShowProfile(page === "profile"); setShowFeed(page === "feed"); setShowSettings(page === "settings"); setShowLog(page === "log");
  }, []);
  const openPage = showLog ? "log" : showProfile ? "profile" : showFeed ? "feed" : showSettings ? "settings" : null;
  // The tab under a finger is on at once, before its page is ready: an attribute, not state, so the page isn't rendered
  // twice. It goes when the page has changed, when the finger leaves, or when no click followed after all.
  const tabBar = useRef(null), noClick = useRef(0);
  const untouch = () => { clearTimeout(noClick.current); tabBar.current?.querySelector("[data-touched]")?.removeAttribute("data-touched"); };
  const tabAt = event => document.elementFromPoint(event.clientX, event.clientY)?.closest(".bottom-nav-button");
  useLayoutEffect(untouch, [openPage]);
  const closeProfile = useCallback(() => setShowProfile(false), []);
  const closeSettings = useCallback(() => { setShowSettings(false); setChoosing(null); }, []);
  const [usageOpen, setUsageOpen] = useState(false); // Settings opened from the first-launch line: its row opens
  const [historyNote, setHistoryNote] = useState(null); // what "Delete my walk history" did, said in Settings while it's open
  useEffect(() => { if (!showSettings) { setUsageOpen(false); setHistoryNote(null); } }, [showSettings]);
  const closeFeed = useCallback(() => setShowFeed(false), []);
  const mapWalkRef = useRef(mapWalk);
  mapWalkRef.current = mapWalk;
  // A place's card. On a phone it stands beside the map, which stays in use, so the next place is one tap away: the card
  // stays and its words change. `back`: where the page was when a row or a search result was chosen, to come back to; from
  // the map you stay at the map.
  const closeCard = useRef(null); // the way out of the card that's up
  const openCard = useCallback((place, back = null) => {
    const beside = window.matchMedia("(max-width: 600px)").matches;
    if (window.scrollY > peekY() + 2 && !curtain.current?.opens) { if (beside) drawCurtain(true); else scrollSheetTo(peekY()); }
    setPlaceProfile(card => ({ ...place, back, beside: card?.beside ?? beside }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- they only ask refs
  // Tapping a stop (pin or list row) highlights it and opens its place card when it's a Google place.
  const selectStop = useCallback((index, back) => {
    setSelected(index);
    const walkNow = mapWalkRef.current;
    const stop = walkNow?.stops[index];
    // A stop opened from a walk leads with where it sits on the walk and Routable's own note.
    if (stop?.placeId && googleMapsConfigured) openCard({ placeId: stop.placeId, fallback: { name: stop.name, address: stop.address, point: stop.point, primaryType: stop.primaryType },
      onWalk: { position: index + 1, total: walkNow.stops.length, title: walkNow.title, note: stop.note } }, back);
    else { closeCard.current?.(true); scrollSheetTo(peekY()); } // no card of its own, and the last one's isn't about it
  }, [openCard]); // eslint-disable-line react-hooks/exhaustive-deps
  const openPlace = useCallback((placeId, fallback) => openCard({ placeId, fallback }), [openCard]);

  // ---------- finding places by name from the search bar ----------
  // Stops on our walks match instantly; Google's suggestions come in after a short pause in typing.
  const [placeSearch, setPlaceSearch] = useState({ query: "", google: [] }); // Google's answer, and what it answers
  const asksGoogle = googleMapsConfigured && filters.query.trim().length >= MIN_GOOGLE_CHARS;
  const [searchedPlace, setSearchedPlace] = useState(null); // { placeId, name, point }: pinned on the map
  const { kit: searchKit } = useListKit(fromOurList && Boolean(filters.query.trim()));
  const localPlaces = useMemo(() => [...localPlaceMatches(suggestData.places, filters.query), ...(fromOurList && searchKit?.search(filters.query) || [])], [suggestData, filters.query, searchKit]);
  const placeResults = useMemo(() => filters.query.trim()
    ? mergePlaceResults(localPlaces, placeSearch.query === filters.query ? placeSearch.google : []) : [],
  [filters.query, localPlaces, placeSearch]);
  useEffect(() => {
    const query = filters.query;
    setSearchedPlace(null);
    if (!asksGoogle || view !== "list") return;
    let stale = false;
    const timer = setTimeout(() => {
      googlePlaceSuggestions(query).catch(() => []) // our own stops still show
        .then(google => { if (!stale) setPlaceSearch({ query, google }); });
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [filters.query, view]);

  // Recent searches (this device): a search is kept once it led somewhere (a place or a walk was opened from it).
  const [recents, setRecents] = useState([]);
  useEffect(() => { setRecents(loadRecent()); }, []);
  function rememberSearch() {
    if (filters.query.trim()) setRecents(list => saveRecent(addRecent(list, filters.query)));
  }
  function pickPlace(place) {
    rememberSearch();
    endPlaceSearchSession();
    if (picking) { startFromPicked(place); return; }
    openCard({ placeId: place.placeId, fallback: { name: place.name, address: place.detail, point: place.point, primaryType: place.primaryType } }, window.scrollY);
    setSearchedPlace({ placeId: place.placeId, name: place.name, point: place.point });
    sheet.current?.scrollTo({ top: 0, behavior: scrollBehavior() });
    // Google's suggestions come without a location: the place card fetches it anyway (cached), so reuse that.
    if (!place.point) fetchPlaceProfile(place.placeId).then(profile => {
      if (profile.point) setSearchedPlace(old => old?.placeId === place.placeId ? { ...old, point: profile.point, type: profile.primaryType } : old);
    }).catch(() => {});
  }
  // ---------- "Start here": routes from your location or a picked place ----------
  const [start, setStart] = useState(null); // { name, point, placeId? }; no point yet: a place of Google's that is still being asked where it is
  const [startLocating, setStartLocating] = useState(false);
  const [startError, setStartError] = useState("");
  const [locationOff, setLocationOff] = useState(false); // Near me failed: Pick a place leads until the next try
  const [picking, setPicking] = useState(false); // the search is asking where you are (true) or where you go next ("next")
  // Pick a place, then optionally a second place you already know (B): the third stop is picked for the whole outing.
  const [next, setNext] = useState(null); // { name, point, placeId }
  const beginAt = place => { setStart(place); setNext(null); }; // another start, or none, is another walk
  // "Walk before it": the walks end at an event's door instead of starting somewhere. It holds for that start and is over with it.
  const [toward, setToward] = useState(null); // { start, event, buffer: minutes at the door before it begins }
  const aim = toward && toward.start === start ? toward : null;
  const looking = [start, next].some(place => place && !place.point), chosenNow = useRef([]); // chosenNow: whoever answers late asks whether it's still wanted
  chosenNow.current = [start, next];
  useEffect(() => { setChoosing(null); }, [view, start]); // a walk opened, or a start named: done choosing
  const setOff = startWhen ?? when;
  const { kit, due: late, coming, asking: askingList, retry: askForList } = useListKit(Boolean(start?.point) && (kitOn || Boolean(aim)), fromOurList); // where our own walks are few, the rest come from our list
  const due = late && (daylightOn || Boolean(aim)); // what it decides can't be shown before it's here
  const [waitedFor, setWaitedFor] = useState(null); // the start whose own walks have waited long enough for the list's: they come together, but not at any price
  useEffect(() => { const soon = setTimeout(setWaitedFor, 1200, start); return () => clearTimeout(soon); }, [start]);
  const thirds = useMemo(() => looking || due || !start || !next ? [] : recommenderOn ? kit?.thirds(start, next, suggestData, setOff, wanted) ?? thirdStopsFor(start, next, suggestData, setOff, wanted)
    : thirdStops(start, next, suggestData, { company, when: setOff }), [start, next, suggestData, company, setOff, wanted, kit, due]); // eslint-disable-line react-hooks/exhaustive-deps -- looking is about start and next
  const nextMin = start && next && !looking ? walkMinutes(start.point[0], start.point[1], next.point[0], next.point[1]) : null;
  // "Build from here": no curated walk near the start, so one is put together from Google's places nearby on request.
  const [build, setBuild] = useState(null); // { intent, status: "building" | "none" | "error", mapsLink }
  useEffect(() => { setBuild(null); }, [start]);
  useEffect(() => { if (!start) setAfterEvent(null); }, [start]);
  const startRoutes = useMemo(() => !start?.point || due ? [] : aim ? kit?.before(aim.event, suggestData, { now: clock, buffer: aim.buffer, wants: wanted }) ?? [] : recommenderOn ? kit?.walks(start, suggestData, setOff, wanted) ?? walksFromStart(start, suggestData, setOff, wanted)
    : routesFromStart(start, suggestData, setOff, company), [start, aim, aim && clock, suggestData, setOff, company, wanted, kit, due]); // eslint-disable-line react-hooks/exhaustive-deps -- the minute counts only when there's somewhere to be
  const offered = (next ? thirds : startRoutes).length, gathering = due || (kitOn || Boolean(aim)) && coming && offered < 3 && (!offered || waitedFor !== start); // there may be more
  const unreached = Boolean(aim) && askingList === "failed" && !startRoutes.length; // a start has what it had before our list; before an event there's nothing else
  // the places you chose, in order: numbered on the map and beside their names from the moment you pick them
  const anchors = useMemo(() => view !== "list" ? [] : [start?.placeId && start, next].filter(place => place?.point)
    .map(place => ({ ...place, id: `google:${place.placeId}`, primaryType: suggestData.places.find(known => known.placeId === place.placeId)?.primaryType })), [view, start, next, suggestData]);
  const swapAnchor = (index, place) => (start?.placeId && index === 0 ? setStart : setNext)(place);

  // ---------- "Places": what's around, on the map, while you put a walk together (app/use-places-layer.js) ----------
  // From the first place you choose on, and in the editor. A place you add goes after the stop you've chosen, else at the end.
  const planning = placesLayerOn && (view === "edit" || view === "list" && Boolean(start?.point) && !aim && !friendsScope);
  const planStops = planning ? view === "edit" ? draftWalk.stops : anchors : NONE;
  const afterStop = view === "edit" && selected != null && selected < planStops.length ? selected : planStops.length - 1;
  const setsOffAt = view === "list" && !start?.placeId ? start?.point ?? null : null; // where you're standing is no stop
  const layer = usePlacesLayer({ active: planning, curated: suggestData.places, stops: planStops, from: planStops[afterStop]?.point ?? setsOffAt, ownMap: !googleMapRenders || mapFailed });
  const closer = useRef(null); // the map's way to come closer, for someone who's too far out to see any: to a point, or where it is
  const comeCloser = () => { const from = planStops[afterStop]?.point ?? setsOffAt; closer.current?.(from && layer.sees(from) ? from : undefined); }; // to where the next stop would be reached from, if that's in the picture
  const holds = useMemo(() => { // only what you set yourself is held against a walk you put together
    const { asked, constraints, stay } = outingFor(wanted.saved, wanted.today);
    return { stay, limits: { minutes: asked.maxTime ? constraints.maxTime : null, budget: asked.maxBudget && Number.isFinite(constraints.maxBudget) ? constraints.maxBudget : null, leg: asked.maxWalkingTime ? constraints.maxLeg : null } };
  }, [wanted]);
  const checked = useCallback(stops => layer.kit.check(stops, { start: setsOffAt, when: setOff, about: layer.about, ...holds }), [layer.kit, setsOffAt, setOff, layer.about, holds]); // only asked once there's a kit: `sure`, or a place on the map
  const planCheck = useMemo(() => planning && layer.kit && layer.sure && view === "edit" && planStops.length ? checked(planStops) : null, [planning, layer.kit, layer.sure, view, planStops, checked]);
  /** What a place would mean for the walk: where it goes in, how far it is, when you'd be there, and the first thing it would break. */
  const fitOf = spot => {
    const at = afterStop + 1, was = checked(planStops), now = checked([...planStops.slice(0, at), spot, ...planStops.slice(at)]), facts = layer.about(spot);
    const had = new Set(was.notes.map(note => note.kind)), clash = now.notes.find(note => note.index === at ? note.kind !== "closed" && note.kind !== "closes-soon" : !had.has(note.kind));
    return { number: at + 1, after: planStops[afterStop]?.name ?? (setsOffAt ? start.name : null), walkMin: at ? now.legs[at - 1] : now.arrive[0], clock: clockWords(new Date(setOff.getTime() + now.arrive[at] * 60_000)),
      status: now.status[at], shut: now.shut[at], minutes: facts.visitTime ?? null, cost: facts.cost ?? null, clash: clash?.text ?? null };
  };
  const openSpot = (spot, back = null) => openCard({ placeId: spot.placeId, spot, fallback: { name: spot.name, address: spot.address, point: spot.point, primaryType: spot.primaryType } }, back);
  const lookAround = () => { if (!layer.on) layer.toggle(); collapseSheet(); }; // to the map, with the places on it
  const { PlacesNearby, PlacesSwitch } = layer.kit ?? {}, fromMap = planning && PlacesNearby && <PlacesNearby layer={layer} from={planStops[afterStop]?.name} onOpen={spot => openSpot(spot, window.scrollY)}/>;
  const fit = useMemo(() => {
    if (!recommenderOn || !start) return null;
    const { saved, today } = wanted, chosen = [start.placeId && start, next].filter(place => place?.point), facts = kit?.facts(chosen);
    return { limits: limitsFrom(chosen, suggestData, setOff, { saved, facts, today: { ...today, minutes: null, budget: null } }), // what holds while a chip is unanswered
      shut: start.point ? shutOnArrival(chosen, start, suggestData, setOff, wanted) : null,
      help: start.point && !next && !due && !startRoutes.length ? whatWouldHelp(start, suggestData, setOff, { ...wanted, search: (from, data, at, asked) => aim ? kit?.before(aim.event, data, { now: clock, buffer: aim.buffer, wants: asked }) ?? [] : kit?.walks(from, data, at, asked) ?? walksFromStart(from, data, at, asked) }) : null };
  }, [start, next, suggestData, setOff, wanted, startRoutes, kit, due]);
  // The Near me error belongs to that tap: it goes after a few seconds, or with the next search or tab.
  useEffect(() => {
    if (!startError) return;
    const timer = setTimeout(() => setStartError(""), 6000);
    return () => clearTimeout(timer);
  }, [startError]);
  useEffect(() => { setStartError(""); }, [listTab]);
  useEffect(() => { if (filters.query) setStartError(""); }, [filters.query]); // picking a place empties the search: what is said about that place stays
  // A new search or the other tab is a new question: the "Walks from …" panel goes, unless you chose a place in it. Then
  // it steps aside for the search and is back after it: a place you chose only goes when you take it out.
  const startContext = useRef(null);
  useEffect(() => {
    const now = `${listTab}|${filters.query}`;
    if (!start || start.placeId || next || picking) { startContext.current = null; return; } // typing where you go next keeps the start
    if (startContext.current === null) startContext.current = now;
    else if (startContext.current !== now) beginAt(null);
  }, [start, next, listTab, filters.query, picking]);
  async function startFromLocation() {
    setStartError("");
    setLocationOff(false);
    setPicking(false);
    setStartLocating(true);
    setAfterEvent(null);
    try {
      const [before] = chosenNow.current, point = location ?? await getLocationOnce(), [now] = chosenNow.current;
      if (now && now !== before && !(now.placeId && now.placeId === before?.placeId)) return; // you've picked a place meanwhile (the same one, found by now, is none)
      beginAt({ name: "your location", point, here: true });
      showAnswer(); // it comes up, not left under the nav
    } catch {
      setLocationOff(true);
    } finally {
      setStartLocating(false);
    }
  }
  // "Pick a place": focus search straight from the tap (iOS opens the keyboard only then), and ask where you are. On a phone the page
  // glides there: the browser's own way is a cut.
  function beginPicking(kind = true) {
    setPicking(kind);
    const glides = onPhone() && !lifts();
    document.querySelector(".route-filter-bar input[type=search]")?.focus({ preventScroll: glides });
    if (glides) requestAnimationFrame(() => scrollSheetTo(searchTop));
  }
  // A place picked while "Pick a place" is on goes straight to walks from it: no place card in between. Its number and its name
  // take the search results' place at once. Where it is, our own places say themselves; for Google's it's asked, and the pin and
  // the walks come with the answer, unless you've taken the place out by then or picked another.
  function startFromPicked({ name, point, placeId }) {
    const second = picking === "next", mine = { name, point, placeId }, set = second ? setNext : setStart;
    const focus = id => requestAnimationFrame(() => document.getElementById(id)?.focus({ preventScroll: true })); // it lands on what changed
    setPicking(false);
    setFilters(f => ({ ...f, query: "" }));
    setStartError("");
    showAnswer(true);
    if (second && placeId && placeId === start?.placeId) { setStartError(`${name} is already on your walk.`); focus("start-here-title"); return; } // never a silent swap
    if (second) setNext(mine); else { setAfterEvent(null); setLocationOff(false); beginAt(mine); }
    focus(second ? "thirds-title" : "start-here-title");
    if (point) return;
    fetchPlaceProfile(placeId).then(profile => {
      if (!profile.point) throw new Error("no point");
      set(old => old === mine ? { ...mine, point: profile.point } : old);
    }).catch(() => {
      if (!chosenNow.current.includes(mine)) return;
      set(null);
      setStartError(`Couldn’t find ${name} on the map. Try another place.`);
      if (!second) { scrollSheetTo(sheetTop()); sheet.current?.scrollTo(0, 0); } // to where you can pick another
      focus(second ? "start-here-title" : "what-now-title");
    });
  }
  async function buildFromHere(intent) {
    const [lat, lng] = start.point;
    const where = start.placeId ? start.name : `${lat.toFixed(4)},${lng.toFixed(4)}`;
    const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${INTENT_QUERY[intent]} near ${where}`)}`;
    if (!googleMapsConfigured) { setBuild({ intent, status: "none", mapsLink }); return; }
    setBuild({ intent, status: "building", mapsLink });
    try {
      const d = 0.006; // about 650 m each way: a few of the nearby search's cells, cached for the session
      const { places, failed } = await placesForView({ north: lat + d, south: lat - d, east: lng + d * 1.35, west: lng - d * 1.35 }, [lat, lng]);
      const stops = chainNearby(start, places.filter(place => INTENT_ICONS[intent].includes(place.icon)));
      if (stops.length < 2) { setBuild({ intent, status: failed ? "error" : "none", mapsLink }); return; }
      setBuild(null);
      await planFromStart({ stops }, { category: "Nearby places", area: "not an ontheway walk", // said under the title
        description: "Not an ontheway walk: nearby places from Google Maps, put in walking order. Their hours and the paths between them aren’t checked." });
    } catch {
      setBuild({ intent, status: "error", mapsLink });
    }
  }
  function startFromPlace(place) {
    setAfterEvent(null);
    setStartError("");
    setLocationOff(false);
    beginAt(place);
    setFilters(old => old.query ? { ...old, query: "" } : old); // the search has done its job; while it's on, it hides the walks from here
    setView("list");
    dropCurtain();
    showAnswer();
  }
  // "Find stops after it": suggestions start at the venue, timed for when the event lets out
  function planAround(event) {
    startFromPlace({ name: event.venueName, point: event.point, placeId: event.placeId ?? undefined });
    setAfterEvent(event);
    sheet.current?.scrollTo({ top: 0, behavior: scrollBehavior() }); // the side panel (wide screens) is scrolled down to the event
  }
  // "Walk before it": suggestions end at the venue, a little before the event begins
  function planTowards(event) {
    const venue = { name: event.venueName, point: event.point }; // no id: it's where you're going, not your first stop
    startFromPlace(venue);
    setToward({ start: venue, event, buffer: BUFFER_MIN });
    sheet.current?.scrollTo({ top: 0, behavior: scrollBehavior() });
  }
  // A suggested route opens as a walk you can start right away. Saving is optional: Modify opens the editor.
  // suggesting: the suggestion being built (its card shows a spinner); buildToken drops a result nobody waits for any more.
  const [suggesting, setSuggesting] = useState(null);
  const [buildError, setBuildError] = useState(null);
  const buildToken = useRef(0);
  useEffect(() => { buildToken.current += 1; setSuggesting(null); }, [start, view]);
  // origin: "made" for Start with 2 stops, where you chose both stops and none of the suggestions (review M-1)
  async function planFromStart(route, meta, origin = "suggestion") {
    const key = routeKey(route);
    if (suggesting) return;
    const token = ++buildToken.current;
    setSuggesting(key);
    setBuildError(null);
    try {
      await openSuggestion(route, token, meta, origin);
    } catch {
      if (token === buildToken.current) setBuildError(key);
    } finally {
      if (token === buildToken.current) setSuggesting(null);
    }
  }
  async function openSuggestion(route, token, meta = {}, origin = "suggestion") {
    const details = withDetails(route.stops);
    // the starting place keeps its own note when it's one of our stops (a tip beats "where you're starting")
    const startStop = start.placeId ? { ...withDetails([start])[0], note: withDetails([start])[0].note || "Your starting point." } : null;
    const stops = [...(startStop ? [startStop] : []), ...details].map(stop => ({
      id: stop.placeId ? `google:${stop.placeId}` : stop.name, placeId: stop.placeId ?? null, name: stop.name,
      point: stop.point ?? [stop.lat, stop.lng], address: stop.address ?? "", note: stop.note || (stop.say && stop.area ? `${stop.say} in ${stop.area}` : "A stop picked from where you are."),
      hours: stop.hours ?? null, primaryType: stop.primaryType ?? null, // so the walk page can say what's open
    }));
    if (route.event) stops.push({ id: `event:${route.event.id}`, placeId: aim?.event.placeId ?? null, name: route.event.venueName, point: aim.event.point, address: "", note: `${route.event.name}, ${eventTimeLabel(route.event)}`, hours: null, primaryType: null });
    let built;
    try {
      built = await buildWalkingRoute(stops);
    } catch {
      built = { path: stops.map(stop => stop.point), warnings: [] }; // offline or quota: straight lines still show the order
    }
    if (token !== buildToken.current) return; // you went elsewhere while it built: don't pull you back
    // Named after where it goes, so Profile isn't a column of "From …". straightEstimate: time it the way its
    // suggestion card did, so the card's minutes and the walk page's agree.
    const walk = { ...built, id: `preview:${crypto.randomUUID()}`, title: nameFromEnds(stops), area: "Suggested for you",
      category: "Custom walk", symbol: "route", description: "Stops picked from where you are.", stops, straightEstimate: true,
      ...(route.fromList && { fromList: true }), ...(recommenderOn && { arriveMin: arriveAt(stops, start, suggestData, setOff, { ...wanted, facts: kit?.facts(stops) }) }), // the card's minutes, so the page's hours are the card's
      // before an event: it's timed back from the door, and its hours are judged for when you'd leave (walkWhen)
      ...(route.event && { title: `Before ${route.event.name}`, event: route.event, leaveAt: route.leaveAt, thereAt: route.thereAt, afterEventAt: route.leaveAt, arriveMin: [...route.stops.map(stop => stop.arriveMin), route.durationMin] }),
      ...(startWhen && { afterEventAt: startWhen.toISOString() }), ...meta }; // its hours are judged when the event lets out
    walkOrigin.current = origin; // its own, never the walk opened before it (P3-8)
    // Build from here's walk is a suggestion shown as it opens, so acceptance has it in both counts (review M2)
    if (meta.category === "Nearby places") analytics.track("suggestions_shown", { surface: "build_from_here", count: 1, via: "view" });
    trackWalk("walk_opened", walk, { source: origin });
    setPreviewWalk(walk);
    changeRoute(walk.id);
    setJustMade({ id: walk.id, at: performance.now() + 200, joined: anchors.length }); // its line runs out from the places you chose
    setView("detail");
    placeSheet();
  }
  const { placeId: cardId, fallback: cardPlace, beside: cardBeside = false, onWalk: cardStop } = placeProfile ?? {};
  const underCard = (cardBeside && !placeProfile.leaving) || undefined; // a card stands beside the map: what it covers is out of reach, the map isn't
  const found = searchedPlace?.placeId === cardId ? searchedPlace : null, cardPoint = found ? found.point : cardPlace?.point, cardType = found?.type ?? cardPlace?.primaryType;
  const onMap = useMemo(() => cardId && cardPoint ? { placeId: cardId, name: cardPlace?.name ?? "", type: cardType, point: cardPoint, beside: cardBeside } : null, [cardId, cardPlace, cardPoint, cardType, cardBeside]);
  // While exploring, or picking a place for your walk, the place whose card is up is marked on the map (a walk's stops have
  // their own pins). The mark outlives the card: closing it leaves you at the place you looked at.
  const exploring = view === "list" || mapPicking || layer.on, selectedPlace = exploring && !cardStop ? onMap : null;
  const [markedPlace, setMarkedPlace] = useState(null);
  useEffect(() => { if (!exploring) setMarkedPlace(null); else if (selectedPlace) setMarkedPlace(selectedPlace); }, [exploring, selectedPlace]);
  // On the list the map goes to what you've just chosen, once: a place found in the search, or one you plan around, which is
  // marked, too. Closing a card, taking a place out or coming back to the list leaves the map where it is.
  const [placeFocus, setPlaceFocus] = useState(null); // { path, plan }
  useLayoutEffect(() => { setPlaceFocus(searchedPlace?.point ? { path: [searchedPlace.point] } : null); }, [searchedPlace, exploring]);
  const planned = useRef([]);
  useLayoutEffect(() => { // before it's drawn, so the pin is there chosen
    const chosen = anchors.find(place => !planned.current.includes(place.placeId));
    planned.current = anchors.map(place => place.placeId);
    setMarkedPlace(chosen ?? null);
    const here = planning && !anchors.length && setsOffAt; // where you're standing has no pin, and it's what the places are around
    setPlaceFocus(old => chosen ? { path: anchors.map(place => place.point), plan: true } : here ? old?.here === here ? old : { path: [here], here } : old?.plan || old?.here ? null : old); // one taken out is forgotten; to where you are the map goes once
  }, [start, next]); // eslint-disable-line react-hooks/exhaustive-deps -- coming back to the list isn't choosing them again
  /** The card sets off: the page under it is in use again and, unless you go somewhere from the card, where it was. */
  function leavePlace(away) {
    setPlaceProfile(card => card && { ...card, leaving: true });
    const { back } = placeProfile ?? {};
    if (away || back == null) return; // you stay at the map, or go on from there: the curtain goes with the next frame (below)
    if (cardBeside && back > peekY() + 2 && !swiped()) return drawCurtain(false, back);
    dropCurtain(back);
    scrollSheetTo(back, true);
  }
  function closePlace() {
    setPlaceProfile(null);
    setSearchedPlace(null);
    // a walk or a start chosen in the card couldn't have the focus while the card was open
    requestAnimationFrame(() => { if (document.activeElement === document.body) (document.querySelector("#walk-title") ?? sheet.current)?.focus({ preventScroll: true }); });
  }
  const destination = walk ? walk.stops[step ?? selected ?? 0] : null;
  const directionsMap = useMemo(() => view === "directions" && dirTarget ? {
    destination: dirTarget.point, destinationName: dirTarget.name, destinationPlaceId: dirTarget.placeId ?? null,
    destinationType: dirTarget.primaryType ?? null, origin: dirOrigin,
    segments: dirState.status === "ready" ? dirState.result.segments : [], focus: dirFocus,
  } : null, [view, dirTarget, dirOrigin, dirState, dirFocus]);

  useEffect(() => {
    const controller = new AbortController();
    loadRoutes({ signal: controller.signal }).then(({ routes, ids }) => {
      if (controller.signal.aborted) return;
      setWalks(routes);
      setCatalogIds(ids);
      setWalksStatus(old => old === LOADING_WALKS ? "" : old); // a link's line that came first stays
    }).catch(error => {
      if (controller.signal.aborted) return;
      setWalks(fallbackWalks);
      setWalksStatus(`${friendlyError(error, "Couldn’t load the latest walks.")} Showing built-in walks.`);
      trackError("sync", "walks");
    });
    return () => controller.abort();
  }, []);

  // The walk a link opened this page with (?walk=<id> or ?share=<uuid>), as AuthGate read it before any planner took it
  // off the address bar (a planner can remount once the session answers: D1). A walk in progress coming back after a
  // reload never wins over a link.
  const linkAtLoad = useRef(undefined);
  if (linkAtLoad.current === undefined) linkAtLoad.current = link?.walk ?? (link?.share ? `share:${link.share}` : null); // null once spent
  const dropParam = name => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(name)) return;
    url.searchParams.delete(name); // the link has done its job; later taps shouldn't reopen it
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  };
  // A share link that can't open leaves the walk in progress to come back as it would have without the link (N5); the
  // list says why, and so does that walk's page when it's the one showing (P3-7).
  const linkFailed = (reason, onList) => {
    linkAtLoad.current = null;
    pendingSession.current = undefined; // read again: the restore offers it with Resume
    setLinkNotice(reason);
    setWalksStatus(onList);
  };
  // A walk shared by link (?share=<uuid>): open it as a preview anyone can walk, signed in or not. It's read through
  // walk_share_by_link only; a stopped share comes back empty and says so.
  const shareHandled = useRef(tookOver);
  useEffect(() => {
    const id = link?.share;
    if (!id || !supabaseReady || shareHandled.current) return;
    shareHandled.current = true;
    dropParam("share");
    import("../lib/supabase.mjs").then(({ supabase }) => loadLinkShare(supabase, id)).then(share => {
      onLinkUsed(userId ?? "guest");
      if (!share) { linkFailed("That walk isn’t shared anymore, so here’s the walk you were on.", "That walk isn’t shared anymore, so here are all the walks."); return; }
      const walk = shareToWalk(share);
      setLinkShare(share);
      walkOrigin.current = "link";
      trackWalk("walk_opened", walk, { source: "link" });
      analytics.track("share_link_opened", { kind: "share", recipient_state: userId ? "signed_in" : "guest" });
      setPreviewWalk(walk);
      changeRoute(walk.id);
      setView("detail");
      placeSheet();
    }).catch(() => { onLinkUsed(userId ?? "guest"); linkFailed("Couldn’t open that walk link, so here’s the walk you were on.", "Couldn’t open that walk link. Here are all the walks."); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshSharedRoutes = useCallback(async () => {
    if (!client) return;
    const request = ++popularityRequest.current;
    try {
      const routes = await loadSharedRoutes(client);
      if (request === popularityRequest.current) setSharedRoutes(routes);
    } catch {
      // The bundled catalog remains available if Supabase is unreachable.
    }
  }, [client]);

  useEffect(() => {
    void refreshSharedRoutes();
    window.addEventListener("focus", refreshSharedRoutes);
    return () => {
      popularityRequest.current += 1;
      window.removeEventListener("focus", refreshSharedRoutes);
    };
  }, [refreshSharedRoutes]);

  // A link (?walk=<id>) opens that premade walk once the walks have loaded; your own walk's id (its page's address,
  // reloaded) opens it from your profile (D3): a custom walk, a friend's walk saved for later, a logged walk. Signed in
  // on a fresh browser, your walks are only in the account until its first pull lands, so an id that isn't here yet
  // waits for that pull (or for it to give up) before it's called a mismatch (D6).
  const linkHandled = useRef(tookOver);
  const [linkWaiting, setLinkWaiting] = useState(false); // the list says so while it waits (L1)
  const [settled, setSettled] = useState(tookOver); // what this page's address or a walk in progress opens has opened, or can't
  useEffect(() => {
    if (linkHandled.current || walksStatus === LOADING_WALKS || !profileLoaded) return;
    const id = link?.walk;
    const known = id && (sharedWalk(catalogWalks, id) || customWalks.some(item => item.id === id));
    if (id && !known && signedIn && !historySynced && !pullFailed) { setLinkWaiting(true); return; }
    linkHandled.current = true;
    setLinkWaiting(false);
    setSettled(true);
    if (!id) return;
    if (!pushedLayers.current) dropParam("walk"); // after a reload it's this entry's own walk
    onLinkUsed(userId ?? "guest");
    if (!ownAddressAtLoad) analytics.track("share_link_opened", { kind: "walk", recipient_state: userId ? "signed_in" : "guest" });
    // the app's own address reloaded is the walk it showed, opened as it was then (D4): not a link, and not a new open
    if (sharedWalk(catalogWalks, id)) openWalk(id, false, null, ownAddressAtLoad ? originAtLoad ?? "catalogue" : "link", ownAddressAtLoad); // at peek: the route on the map is the first thing a link shows
    else if (known) openWalk(id, false, null, ownAddressAtLoad ? originAtLoad ?? "saved" : "saved", ownAddressAtLoad);
    else setWalksStatus("That walk link doesn’t match any walk, so here are all of them.");
  }, [walksStatus, catalogWalks, profileLoaded, historySynced, pullFailed]); // eslint-disable-line react-hooks/exhaustive-deps
  // Where the walk on screen was opened from, for walk_started.origin: feed, catalogue, suggestion, from_here, saved, today, link, made.
  // The walk log (walk_events) isn't written any more (wiring commit 9): usage data has the starts and ends, and obeys Off.
  const walkOrigin = useRef(carried.origin ?? "catalogue");
  // the origin a walk saved from the editor starts with: the Feed's Walk this keeps the friend's post as its cue; any
  // other way into the editor clears it, and the walk is one you made (decision 3; the lead, 20 Dec)
  const editOrigin = useRef(carried.editOrigin ?? null);
  // Usage data (lib/analytics.mjs). A walk's id always goes through analyticsWalkId: no time or place id in it.
  const trackWalk = (name, walkItem, props) => {
    if (walkItem) analyticsWalkId(walkItem).then(walk_id => analytics.track(name, { ...props, walk_id })).catch(() => {});
  };
  // an error someone is shown (where friendlyError words it): offline, or failed
  const trackError = (area, where) => analytics.track("error_shown", { area, kind: navigator.onLine === false ? "offline" : "failed", where });
  // a walk that's on: how far it got, for walk_ended (a skipped stop isn't reached)
  const walkEnd = (run, status, reached) => ({ walk_session: run.activityId, status, stops_reached: reached, stops_total: walk.stops.length,
    ms_since_start: Date.now() - Date.parse(run.startedAt), minutes: Math.round((Date.now() - Date.parse(run.startedAt)) / 60_000), reason: "user", where: "walk" });

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    async function loadAccountProfile() {
      try {
        const { data, error } = await client.from("profiles").select("display_name, avatar_path")
          .eq("id", userId).abortSignal(controller.signal).single();
        if (error) throw error;
        if (!controller.signal.aborted) {
          setAccountName(data.display_name);
          setAccountAvatarPath(data.avatar_path);
          const avatarUrl = await resolveProfileAvatar(client, data.avatar_path).catch(() => null);
          if (!controller.signal.aborted) setAccountAvatarUrl(avatarUrl);
        }
      } catch {
        if (!controller.signal.aborted) setNameError("Couldn’t load your account profile.");
      } finally {
        if (!controller.signal.aborted) setNameLoading(false);
      }
    }
    loadAccountProfile();
    return () => controller.abort();
  }, [client, userId]);

  async function saveProfileSettings({ name, avatarPath, avatarFile }) {
    if (!userId) {
      if (avatarFile) throw new Error("Sign in to upload your own profile picture.");
      updateProfile({ name, avatarPath });
      return;
    }
    const saved = await saveAccountProfile({
      client, userId, name, avatarPath, avatarFile, previousAvatarPath: accountAvatarPath,
    });
    setAccountName(saved.displayName);
    setAccountAvatarPath(saved.avatarPath);
    setAccountAvatarUrl(saved.avatarUrl);
    setNameError("");
  }

  // A leg's route is fetched once when it's needed (a mode other than walking, its steps, or following it),
  // then reused; transit routes are fetched again after a couple of minutes because departure times change.
  const ensureLeg = useCallback(async (from, to, mode) => {
    const key = legKey(from, to, mode);
    if (!googleMapsConfigured || legFresh(legRoutesRef.current[key], mode)) return;
    legRoutesRef.current = { ...legRoutesRef.current, [key]: { status: "loading" } }; // no double request in the same tick
    setLegRoutes(old => ({ ...old, [key]: { status: "loading" } }));
    try {
      const result = await fetchDirections(from.point, to.point, mode);
      setLegRoutes(old => ({ ...old, [key]: { status: "ready", result, at: Date.now() } }));
    } catch (error) {
      const quota = /quota|RESOURCE_EXHAUSTED/i.test(error?.message ?? "");
      setLegRoutes(old => ({ ...old, [key]: { status: "error", error: quota ? "Google’s directions limit is used up for today." : friendlyError(error, "Couldn’t get this route. Try again.") } }));
      trackError("map", "leg");
    }
  }, []);

  useEffect(() => {
    try { setLegModes(JSON.parse(sessionStorage.getItem(LEG_MODES_KEY) ?? "{}")); } catch {}
  }, []);

  function setLegMode(index, mode) {
    const leg = legs[index];
    if (!walk || !leg) return;
    setLegModes(old => {
      const forWalk = { ...old[walk.id], [index]: mode };
      if (mode === "WALKING") delete forWalk[index];
      const next = { ...old, [walk.id]: forWalk };
      try { sessionStorage.setItem(LEG_MODES_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    if (mode !== "WALKING") ensureLeg(leg.from, leg.to, mode);
  }

  // Opening a walk where you picked the T or a bike for a leg: get those routes (walking legs stay free).
  useEffect(() => {
    if (view !== "detail") return;
    for (const leg of legs) if (modeOf(leg.index) !== "WALKING") ensureLeg(leg.from, leg.to, modeOf(leg.index));
  }, [view, legs, modeOf, ensureLeg]);

  // Each new leg of the walk starts at its first step, with its route fetched.
  useEffect(() => {
    setNavIndex(0);
    setNavHidden(false);
    setRerouting(null);
    navKeyNow.current = navKey;
    lastTurnAt.current = Date.now();
    if (walkLeg) ensureLeg(walkLeg.from, walkLeg.to, navMode); // directions already have their route
  }, [navKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Each fix against the leg's route: it moves the step on, and says when you've left the route (once, with the same buzz as
  // the wrong way). Only location moves the step here (a ‹ › tap sets navIndex itself), so this is where "turn now" buzzes.
  useEffect(() => {
    if (!navList.length || !navFix) return;
    const same = trackRef.current.key === navKey, before = same ? trackRef.current : { ...startTrack(), key: navKey };
    const index = same ? navIndex : 0, next = followRoute(before, { steps: navList, index, fix: navFix });
    if (next === before) return;
    trackRef.current = next;
    setTrack(next);
    if (next.off && !before.off && compassOn) signal("wrong");
    if (!next.off) setRerouting(null);
    if (next.index === index) return;
    if (compassOn) {
      signal(turnCue(navList[next.index]));
      lastTurnAt.current = Date.now();
    }
    setNavIndex(next.index);
  }, [navFix, navList]); // eslint-disable-line react-hooks/exhaustive-deps

  // Off the route, new directions come only from a tap: they're billed, and most detours are on purpose. The ones you had
  // stay until the new ones are in.
  async function newDirections() {
    const leg = navLeg, key = navKey, mode = navMode, from = location;
    if (!from || rerouting === "busy") return;
    setRerouting("busy");
    try {
      const result = await fetchDirections(from, leg.to.point, mode);
      if (leg.index >= 0) setLegRoutes(old => ({ ...old, [key]: { status: "ready", result, at: Date.now(), from } }));
      if (navKeyNow.current !== key) return; // you're on another leg by now
      if (leg.index < 0) { setDirOrigin(from); setDirState({ status: "ready", result }); }
      setTrack(trackRef.current = { ...startTrack(), key });
      setNavIndex(0);
      setRerouting(null);
    } catch {
      if (navKeyNow.current === key) setRerouting("failed");
      trackError("map", "leg");
    }
  }
  const keepGoing = () => setTrack(trackRef.current = { ...trackRef.current, quiet: true });

  // the leg's directions failed for want of a signal: asked for again when it's back, once
  useEffect(() => {
    if (!walkLeg || navEntry?.status !== "error") return;
    const again = () => ensureLeg(walkLeg.from, walkLeg.to, navMode);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [walkLeg, navEntry, navMode, ensureLeg]);

  // Heads-up at 60 m, get ready at 30 m, and one "nope" if you're walking away from the turn. Each once per step.
  useEffect(() => {
    if (!compassOn || !navStep) return;
    const key = `${navKey}:${navFollow.index}`;
    const state = cuesFired.current;
    if (state.key !== key) Object.assign(state, { key, fired: new Set(), history: [] });
    const { metersLeft } = navFollow;
    const name = takeCue(metersLeft, navStep.meters ?? 0, state.fired);
    if (name) signal(name);
    state.history = [...state.history.slice(-4), { metersLeft, accuracy }];
    if (!state.fired.has("wrong") && wrongWay(state.history, Date.now() - lastTurnAt.current)) {
      state.fired.add("wrong");
      signal("wrong");
    }
  }, [location]); // eslint-disable-line react-hooks/exhaustive-deps -- once per fix

  useEffect(() => {
    if (!canBuzz()) return;
    let saved = null;
    try { saved = localStorage.getItem(BUZZ_KEY); } catch {}
    setBuzzOn(saved !== "off");
  }, []);
  function toggleBuzz() {
    setBuzzOn(on => {
      try { localStorage.setItem(BUZZ_KEY, on ? "off" : "on"); } catch {}
      return !on;
    });
  }
  function signal(name) {
    setNavCue({ name, at: Date.now() });
    if (buzzOn) buzz(name);
  }

  const [locationTry, setLocationTry] = useState(0); // Retry on the map's location message starts the watch again
  const [locationLost, setLocationLost] = useState(""); // why there's no fix while tracking: stays until one comes, unlike the timed message
  const lastFixAt = useRef(0);
  useEffect(() => {
    if (!trackLocation) return;
    if (!window.isSecureContext || !navigator.geolocation) {
      setLocationStatus("Location needs a secure connection (HTTPS) or localhost.");
      setLocationLost(LOCATION_OFF);
      setFollowing(false);
      return;
    }
    setLocationStatus("");
    const stop = watchUserLocation(navigator.geolocation, {
      onLocation: (nextLocation, nextAccuracy, nextMotion) => {
        setLocation(nextLocation);
        setAccuracy(nextAccuracy);
        setMotion(nextMotion ?? null);
        setLocationStatus("");
        setLocationLost("");
        lastFixAt.current = Date.now();
      },
      onError: message => {
        setLocationStatus(message);
        setLocationLost(message);
        setFollowing(false);
      },
    });
    return () => { stop(); setLocation(null); setMotion(null); setLocationLost(""); }; // turned off: forget where you were
  }, [trackLocation, locationTry]);
  // A position that stopped updating isn't where you are: gone at once when location was switched off, else after a moment.
  useEffect(() => {
    if (!locationLost || !location) return;
    const timer = setTimeout(() => { setLocation(null); setMotion(null); }, locationLost === LOCATION_OFF ? 0 : LOST_MS);
    return () => clearTimeout(timer);
  }, [locationLost, location]);
  // Back from another app or a locked phone: some browsers never pick the watch up again, so it starts over.
  useEffect(() => {
    if (!trackLocation) return;
    const back = () => { if (document.visibilityState === "visible" && Date.now() - lastFixAt.current > LOST_MS) setLocationTry(count => count + 1); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [trackLocation]);
  function retryLocation() {
    setLocationStatus("");
    if (!walking) setFollowing(true); // the error turned following off; while walking the watch runs anyway
    setLocationTry(count => count + 1);
  }

  // Location messages ("Allow location access…") get out of the way after a few seconds.
  useEffect(() => {
    if (!locationStatus) return;
    const timer = setTimeout(() => setLocationStatus(""), locationRetryable(locationStatus) ? 10000 : 6000); // a Retry gets longer to reach
    return () => clearTimeout(timer);
  }, [locationStatus]);
  // Said from the step on that starts looking for you: that step's view of the map counts it (map-math.js, messageTop).
  const locationNote = locationStatus || (trackLocation && !location && !locationLost ? "Finding your location…" : "");

  const sheet = useRef(null);
  // Phones scroll the page to move the sheet; on desktop the sheet scrolls by itself.
  const sheetTop = () => (sheet.current?.offsetTop ?? 0) - 64;
  function collapseSheet() {
    scrollSheetTo(peekY());
    sheet.current?.scrollTo({ top: 0, behavior: scrollBehavior() });
  }
  const onPhone = () => globalThis.matchMedia?.("(max-width: 899px)").matches;
  // Searching, the sheet is up past what you could do now, so the field and its answers have room above the keyboard. The first letter
  // takes that away, and the page is at its resting place.
  const searchTop = () => { const list = document.querySelector(".list-search"); return sheetTop() + list.offsetTop - list.parentElement.offsetTop; };
  // On a phone: open the sheet all the way.
  function expandSheet(searching = false) {
    if (!onPhone() || (searching && lifts())) return; // an iPhone's own lift and this one would add up
    const top = searching ? searchTop : sheetTop;
    // next frame: the browser's own scroll-the-focused-field-into-view would otherwise cancel this one
    if (window.scrollY < top() - 4) requestAnimationFrame(() => scrollSheetTo(top));
  }
  // Explore (phones) has three resting places the page scroll snaps to, so dragging the sheet is the finger moving the
  // page 1:1 with the browser's own momentum: closed (a slim bar, the whole map), peek (scrollY at the mark), full.
  const peekMark = useRef(null);
  const peekY = () => peekMark.current?.offsetParent ? peekMark.current.offsetTop : 0;
  function toggleSheet() {
    const y = window.scrollY, peek = peekY();
    if (y < peek - 20) scrollSheetTo(peek); // closed: up to peek
    else if (y > peek + 20) collapseSheet();
    else scrollSheetTo(sheetTop());
  }
  // From a row or a search result to the map beside its card, and back: what's on the sheet stays where it is and only the
  // sheet's edge travels, like a curtain, down behind the card and up again. It's open for as long as the card is up: taking
  // the page to its top instead would open Safari's address bar, in the middle of nothing. (What's cut away takes no taps.)
  const curtain = useRef(null); // { opens, across }: open or opening, or closing; and how wide the window was
  /** Where the page is, for whoever remembers it for the way back: at rest while a card's curtain hides a list that's still pulled up. */
  const pageAt = () => curtain.current?.opens ? peekY() : window.scrollY;
  function drawCurtain(opens, y) {
    if (!opens) scrollSheetTo(y, true);
    const el = sheet.current, top = el.getBoundingClientRect().top;
    const cut = edge => ({ clipPath: `inset(${Math.max(-30, edge - top)}px 0px 0px round 22px 22px 0px 0px)` }); // -30: with its shadow
    const shut = cut(-22), open = cut(window.innerHeight); // -22: the round corners leave the screen, too
    const mine = curtain.current = { opens, across: window.innerWidth };
    move(el, opens ? open : shut, { from: opens ? shut : open, ms: opens ? DUR.large : DUR.base, ease: opens ? EASE.drawer : EASE.out })
      .then(() => { if (curtain.current === mine && !opens) dropCurtain(); });
  }
  /** The list is back, or it isn't what comes next: the sheet is whole, and under a card that's still there it's at rest, or at `y`. */
  function dropCurtain(y = peekY()) {
    const was = curtain.current, el = sheet.current;
    if (!was) return;
    curtain.current = null;
    for (const run of el.getAnimations()) run.cancel();
    el.style.clipPath = "";
    if (was.opens) scrollSheetTo(y, true); else lift();
  }
  // Near me and Pick a place bring up their walks. With the recommender's choices above them the top of the sheet isn't
  // far enough: the first walk stayed under the tabs. Drawn first, then measured, so it's an effect.
  const [answerDue, setAnswerDue] = useState(null);
  // instant: it takes the place of what you were looking at (search results), so there's no way to go.
  const showAnswer = (instant = false) => { if (recommenderOn) setAnswerDue({ at: ".start-here", instant }); else scrollSheetTo(sheetTop(), instant); };
  useLayoutEffect(() => {
    if (!answerDue) return;
    const top = () => document.querySelector(answerDue.at)?.getBoundingClientRect().top;
    scrollSheetTo(() => top() == null ? sheetTop() : top() + window.scrollY - 76, answerDue.instant);
    // wide screens: the list scrolls by itself, and a search may have left it further down than where the answer begins
    const above = sheet.current.getBoundingClientRect().top + 16 - top();
    if (above > 0) sheet.current.scrollBy(0, -above);
  }, [answerDue]);
  // Coming back to the list (or first load) rests at peek, not closed.
  useLayoutEffect(() => {
    if (view === "list" && window.scrollY < 2) scrollSheetTo(peekY, true);
    if (view === "directions") scrollSheetTo(peekY());
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  // What stands along the map's foot (its buttons, Google's credits, a message) is never under what covers it: it rides up with
  // the sheet on the list and in directions, with a place's card, and with the card you walk with (which moves them itself on its way).
  // Direct transform writes, no re-render. The map already runs --sheet-tuck under the sheet's corners; CSS has lifted them that far.
  const gliding = useRef(0), liftedFor = useRef({});
  function lift(glide = false) {
    const panel = document.querySelector(".map-panel"), way = curtain.current;
    if (!panel || walkCard.held || way && !way.opens) return; // a closing curtain covers them where they are, and dropCurtain() puts them right
    const card = cardOnMap(), sheetTop = walkCard.edge ?? (way || !peekMark.current?.offsetParent ? Infinity // no list over the map: a card's curtain is open, a walk's page, a wide screen
      : sheet.current.getBoundingClientRect().top);
    const foot = mapFoot(panel), edge = Math.min(sheetTop, restsAt(card) ?? Infinity), up = foot.up(edge), transform = up ? `translateY(${-up}px)` : "none";
    if (glide) gliding.current = performance.now() + DUR.large;
    for (const el of foot.things) {
      if (glide) move(el, { transform }, card ? { ms: DUR.large, ease: EASE.drawer } : {}); // with the card, on its own curve
      else if (performance.now() < gliding.current) move(el, { transform }, { ms: 0 });
      else el.style.transform = transform;
    }
    foot.aside(edge);
  }
  useLayoutEffect(() => {
    const was = liftedFor.current;
    liftedFor.current = { view, underCard };
    if (!underCard && curtain.current?.opens) dropCurtain();
    lift(was.view === view && was.underCard !== underCard && !curtain.current && !swiped()); // only a card that comes or goes takes them along
  }, [view, underCard, locationNote]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let frame = 0;
    const next = () => { frame ||= requestAnimationFrame(() => { frame = 0; lift(); }); }, onScroll = () => { if (peekMark.current?.offsetParent) next(); }, now = () => lift();
    const size = new ResizeObserver(() => {
      if (curtain.current?.opens && curtain.current.across !== window.innerWidth) dropCurtain(); // turned on its side: it was cut for the old page
      next();
    });
    size.observe(document.querySelector(".map-panel"));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener(MAP_DRAWN, now); // Google adds its credits after the first tiles; the map's own buttons and messages come and go
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener(MAP_DRAWN, now);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- it only asks refs and the page
  // The turns take room from the map's buttons as they come, grow or go.
  const turnsShown = Boolean(navLeg && !navHidden);
  useLayoutEffect(() => {
    lift();
    if (!turnsShown) return;
    const size = new ResizeObserver(() => lift());
    size.observe(document.querySelector(TURNS));
    return () => size.disconnect();
  }, [turnsShown]); // eslint-disable-line react-hooks/exhaustive-deps


  // While you walk, the sheet is pinned to the foot of a phone's screen, as a card or its strip (app/use-walk-sheet.js). When the walk
  // changes state (start, arrive, walk on, undo, finish) it goes there from the edge you could see, which markSheet() notes.
  const walkPhase = view !== "detail" ? null : step != null ? arrived ? "arrived" : "walking" : complete ? "finished" : null;
  const sheetTopBefore = useRef(null);

  // Keep the screen on while walking a leg: a locked phone stops location and the compass. Hiding the tab drops the
  // lock, so take it again on return.
  useEffect(() => {
    if ((walkPhase !== "walking" && !dirLeg) || !navigator.wakeLock) return;
    let lock = null, done = false;
    const take = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then(next => { if (done) next.release(); else lock = next; }).catch(() => {});
    };
    take();
    document.addEventListener("visibilitychange", take);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", take);
      lock?.release().catch(() => {});
    };
  }, [walkPhase, Boolean(dirLeg)]); // eslint-disable-line react-hooks/exhaustive-deps
  function markSheet() {
    dropCurtain();
    if (sheet.current) sheetTopBefore.current = sheet.current.getBoundingClientRect().top;
  }
  const { folded, grab, toggle } = useWalkSheet({ sheet, before: sheetTopBefore, phase: walkPhase, step, lift });
  // What you pressed to arrive, to take that back, to walk on or to finish is gone, and the focus with it: on to the stop's or the walk's name or, on your way, to "I'm here".
  useLayoutEffect(() => {
    if (!walkPhase || document.activeElement !== document.body || !navigator.userActivation?.hasBeenActive) return;
    sheet.current?.querySelector(walkPhase === "walking" ? ".plan-bar .plan-primary" : "#walk-title")?.focus({ preventScroll: true });
  }, [walkPhase, step]);

  function resetWalkInteraction() {
    markSheet();
    setSkipped([]);
    setSkipToast(null);
    setArrived(false);
    walkRun.current = null;
    setPlanNotice("");
    setLinkNotice("");
    setDoneNote(note => note?.profile === null ? note : null); // null: not seen yet
    setDeletion(old => Object.fromEntries(Object.entries(old).filter(([, state]) => state === "busy")));
    setSelected(null);
    setStep(null);
    setComplete(false);
  }

  // Ending keeps where you were, so Resume (the toast, then a line on the walk page) brings it back as it was.
  // It's dropped when you start a walk (this one or another: one walk at a time) or finish it. Opening other walks
  // keeps it, so it's still there on its own page and after a reload.
  const [ended, setEnded] = useCarried("ended", null); // { walkId, step, arrived, run, at, kept }; kept: its record is in your history
  // Its record was deleted since, here or on another device: nothing to pick back up, and resuming would bring it back.
  const endedGone = Boolean(ended?.kept && ended.run && saved.wasDeleted(ended.run.activityId, ended.at));
  useEffect(() => { if (endedGone) setEnded(null); }, [endedGone]);
  const resumable = ended && !endedGone && walk?.id === ended.walkId && step === null && view === "detail" && clock - ended.at < RESUME_MS ? ended : null;
  const lastReached = resumable ? walk.stops[reached(resumable).at(-1)]?.name ?? null : null;
  const finishRecord = complete ? profile.completions.find(item => item.id === finishId) ?? null : null;
  // Kept whole, so it comes back at once: before the premade walks have loaded, or for one in no list (a suggestion, a
  // friend's link). Your own are in this browser anyway.
  const keptWith = item => customWalks.some(other => other.id === item.id) ? {} : { walk: sessionWalk(item) };
  const sessionNow = () => ({ walkId: walk.id, step, arrived, skipped, run: walkRun.current, at: Date.now(), origin: walkOrigin.current, ...keptWith(walk) });
  // what was made on this time through a walk: its photos and its finds
  const madeOn = (item, run) => !run ? 0 : shotsFor(loadWalkPhotos(), item.id, run.activityId).length
    + Object.values(loadFound()).filter(find => run.startedAt && String(find?.foundAt) >= run.startedAt).length;
  // A walk that stops before its end is kept as far as it went (lib/walk-record.mjs): the stops reached, or what was made on
  // the way. Returns its record, or null when there's nothing to keep. The same walk ended again is the same record.
  function keepEnded(item, session, reason) {
    const run = session.run ?? { activityId: crypto.randomUUID(), startedAt: null };
    const record = walkRecord(item, walkStats(item), { ...session, run, reason, endedAt: new Date(session.at).toISOString() });
    if (!keepable(record, madeOn(item, run))) return null;
    saved.recordWalk(record);
    return record;
  }
  const newOnMap = record => {
    const earlier = profile.completions.filter(item => item.id !== record.id);
    // For Me, which sets them down once. This walk counts as earlier here, as far as it went before you took it up again.
    const unseen = newAreas(record, profile.completions, allWalks);
    if (unseen.length) keepUnseen(unseen, record.id);
    return milestoneFor({ count: earlier.length + 1, added: newAreas(record, earlier, allWalks) });
  };
  // An ended or interrupted walk makes way (another starts, this one starts over, or you sign out): never dropped unseen.
  function keepLeftBehind(reason, left = ended) {
    const item = left && !left.kept ? allWalks.find(other => other.id === left.walkId) ?? (left.walk ? restoredWalk(left.walk) : null) : null;
    if (item && left.step < item.stops.length) keepEnded(item, left, reason);
  }
  function endWalk() {
    const snapshot = sessionNow();
    const reach = arrived ? step + 1 : step;
    if (walkRun.current) analytics.track("walk_ended", walkEnd(walkRun.current, "ended_early", reach - skipped.filter(index => index < reach).length));
    const record = keepEnded(walk, snapshot, "user");
    resetWalkInteraction();
    setEnded({ ...snapshot, kept: Boolean(record) });
    if (!record) return placeSheet(); // nothing to keep: back on the walk's page, with Resume
    setFinishMilestone(newOnMap(record));
    setFinishId(record.id);
    setSelectedCompletionId(record.id); // its card can delete it, as its page in Me can
    setComplete(true);
  }
  function resumeWalk() {
    if (!ended) return;
    const away = Date.now() - ended.at;
    if (ended.run) analytics.track("walk_resumed", { walk_session: ended.run.activityId, where: ended.restored ? "reload" : "walk_page",
      minutes_away: away < 2 * 60_000 ? "0_1" : away < 8 * 60_000 ? "2_7" : away < 31 * 60_000 ? "8_30" : "31_plus" });
    markSheet();
    walkRun.current = ended.run ?? { activityId: crypto.randomUUID(), startedAt: null }; // without one, it could never be finished
    setSelectedCompletionId(null);
    if (ended.origin) walkOrigin.current = ended.origin; // a reload doesn't make a link or suggested walk a catalogue one (N10)
    setStep(ended.step);
    setSelected(ended.step);
    setArrived(ended.arrived);
    setSkipped(ended.skipped);
    setComplete(false);
    setEnded(null);
    collapseSheet();
  }

  // A reload or a killed tab mid-walk comes back to that walk's page with Resume, never a fresh start.
  // The walk is kept on this phone per account; it's cleared on finish or when no walk is in progress.
  const sessionKey = walkSessionKey(userId);
  const pendingSession = useRef(carried.step == null ? undefined : null); // undefined: not read yet; null: nothing to restore
  useEffect(() => {
    if (pendingSession.current === undefined) pendingSession.current = loadWalkSession(sessionKey) ?? loadWalkSession(sessionKey, undefined, undefined, { expired: true });
    const saved = pendingSession.current;
    if (!saved || !profileLoaded) return;
    const late = Date.now() - saved.at >= RESUME_MS;
    if (ended?.at > saved.at) { pendingSession.current = null; return; } // carried over, and newer than the account's own
    const known = allWalks.find(item => item.id === saved.walkId);
    const savedWalk = known ?? (saved.walk ? restoredWalk(saved.walk) : null);
    const forget = () => { pendingSession.current = null; saveWalkSession(sessionKey, null); };
    // its walk may still be loading; once the walks and your own have loaded, one that isn't there can't come back
    if (!savedWalk) { if (profileLoaded && walksStatus === "") forget(); return; }
    pendingSession.current = null;
    if (saved.step >= savedWalk.stops.length || savedWalk.category === "Logged excursion") { forget(); return; } // the walk changed, or can't be walked
    if (late) { // nobody came back to it: it ended at its last stop, and it's kept without a word (decision 10)
      if (!saved.kept) keepEnded(savedWalk, saved, "timeout");
      forget();
      return;
    }
    setEnded({ ...saved, restored: true }); // kept either way: Resume is on its page even when a link opens another walk first
    if (saved.run) analytics.track("walk_resume_offered", { walk_session: saved.run.activityId, where: "reload" });
    // a reload on the walk's own link (?walk=) is the same walk: still offer it back; a link to another walk wins
    if (tookOver) return;
    const linked = selectedWalkId ?? linkAtLoad.current;
    if (linked && linked !== saved.walkId) return;
    if (!linked && view !== "list") return;
    if (!known) setPreviewWalk(savedWalk);
    if (saved.origin) walkOrigin.current = saved.origin; // Start over is the same walk from the same place, as Resume is
    setSelectedWalkId(saved.walkId);
    setView("detail");
    placeSheet();
  }, [allWalks, profileLoaded, walksStatus]); // eslint-disable-line react-hooks/exhaustive-deps
  // profile null: it shows in Profile or on the list, whichever comes first, then goes with it like any other
  useEffect(() => setDoneNote(note => !note || note.profile === showProfile ? note
    : note.profile !== null ? null : showProfile || view === "list" ? { ...note, profile: showProfile } : note), [doneNote, showProfile, view]);
  useEffect(() => {
    if (step != null) pendingSession.current = null; // a new walk started: it replaces any unrestored one
    else if (pendingSession.current) return; // don't overwrite the saved walk before it has been offered back
    saveWalkSession(sessionKey, step != null && walk ? sessionNow() : ended);
  }, [step, arrived, skipped, ended, complete, walk?.id, previewWalk, sessionKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Skip this stop: on to the next one; the skipped stop stays on the walk, marked, and never counts as visited.
  // The last stop has no skip (Finish the walk or End say what you mean there).
  function skipStop() {
    if (step == null || step >= walk.stops.length - 1) return;
    markSheet();
    setSkipped(list => [...list, step]);
    setSkipToast({ at: step, key: Date.now() });
    setArrived(false);
    setStep(step + 1);
    setSelected(step + 1);
  }
  // Back to a skipped stop: right after skipping (the Undo in the walk strip, 8 s), or any time from the Stops list.
  function goBackTo(index) {
    if (step == null || !skipped.includes(index)) return;
    markSheet();
    setSkipped(list => list.filter(item => item !== index));
    setStep(index);
    setSelected(index);
    setArrived(false);
    setSkipToast(null);
  }
  useEffect(() => {
    if (!skipToast) return;
    const timer = setTimeout(() => setSkipToast(null), 8000);
    return () => clearTimeout(timer);
  }, [skipToast]);

  // Only End ends a walk. Whatever else would leave one in progress (the Map tab, a walk opened from Profile, the
  // Feed or the map) brings you back to it and says so, as Back does.
  function keepWalkOn() {
    if (step == null) return false;
    showPage(null);
    setView("detail");
    setLocationStatus(WALK_STILL_ON);
    collapseSheet();
    return true;
  }

  // false: a walk is in progress, so nothing changed (you're back on it). Another walk is never the past one that was
  // showing (B1: its delete took that one's record and photos); openWalk and Profile set theirs right after this.
  function changeRoute(id) {
    if (keepWalkOn()) return false;
    setSelectedWalkId(id);
    setSelectedCompletionId(null);
    returnTo.current = null;
    resetWalkInteraction();
    return true;
  }

  function openMapScreen() {
    if (!changeRoute(null)) return;
    showPage(null);
    setView("list");
    collapseSheet();
  }

  function logPreviousExcursion({ name, locations, legModes = [], route, date, priceCategory = "FREE", peopleWith = 0, comments, photoPaths = [], activityId = null }) {
    if (activityId) void refreshSharedRoutes();
    const daysAgo = (Date.parse(bostonDayKey(new Date())) - Date.parse(date)) / 86_400_000;
    analytics.track("walk_logged", { ...(activityId && { walk_session: activityId }), has_photos: photoPaths.length > 0,
      days_ago: daysAgo < 2 ? "0_1" : daysAgo < 8 ? "2_7" : daysAgo < 31 ? "8_30" : "31_plus" });
    const walkId = `logged:${crypto.randomUUID()}`;
    const stops = locations.map((location, index) => ({
      id: location.placeId ? `google:${location.placeId}` : `${walkId}:${index}`,
      placeId: location.placeId,
      name: location.label,
      address: location.address,
      point: location.point,
      note: index === 0 ? "Where this walk started." : "A stop on this walk.",
    }));
    const cardMeta = withExcursionCardMeta({ id: walkId, category: "Logged excursion", stops, minutes: route.minutes }, catalogWalks);
    const walk = {
      ...route,
      id: walkId,
      title: name,
      area: cardMeta.area,
      category: "Logged excursion",
      symbol: "route",
      description: comments || "A past walk you logged.",
      completedAt: new Date(`${date}T12:00:00`).toISOString(),
      priceCategory,
      peopleWith,
      comments,
      photoPaths,
      activityId,
      legModes,
      stops,
      durationMin: Math.max(1, Math.round(route.minutes)),
      tStation: cardMeta.tStation,
      tLines: cardMeta.tLines,
    };
    const completion = {
      id: crypto.randomUUID(),
      walkId,
      title: name,
      area: cardMeta.area,
      category: "Logged excursion",
      tStation: cardMeta.tStation,
      tLines: cardMeta.tLines,
      path: route.path,
      stops: stops.length,
      miles: Number((route.meters / 1609.344).toFixed(1)),
      minutes: Math.max(1, Math.round(route.minutes)),
      completedAt: new Date(`${date}T12:00:00`).toISOString(),
      priceCategory,
      peopleWith,
      comments,
      photoPaths,
      activityId,
    };
    updateProfile(old => ({
      customWalks: [...old.customWalks, walk],
      completions: [completion, ...old.completions],
    }));
  }

  // ---------- in-app directions ----------
  // Open directions to a stop or place. Your location is looked up once for the request.
  function openDirections(target, mode = "WALKING") {
    if (!target?.point || !googleMapsConfigured) return;
    setDirTarget(target);
    setDirMode(mode);
    setDirFocus(null);
    setDirFrom(view === "directions" ? dirFrom : view);
    setView("directions"); // the sheet settles at peek once it renders (below)
    sheet.current?.scrollTo({ top: 0 });
    loadDirections(target, mode, null);
  }

  async function loadDirections(target, mode, knownOrigin) {
    setDirFocus(null);
    let origin = knownOrigin;
    try {
      if (!origin) {
        setDirState({ status: "locating" });
        origin = await getLocationOnce();
        setDirOrigin(origin);
      }
      setDirState({ status: "loading" });
      const result = await fetchDirections(origin, target.point, mode);
      setDirState({ status: "ready", result });
    } catch (error) {
      const quota = /quota|RESOURCE_EXHAUSTED/i.test(error?.message ?? "");
      // no fix on where you are: the panel stops claiming "from your location" and the mode chips can't help
      const noLocation = !origin, denied = noLocation && /is off for ontheway|secure connection/.test(error?.message ?? "");
      setDirState({ status: "error", noLocation, denied, error: quota ? "Google’s directions limit is used up for today. Try again later, or use Google Maps below."
        : friendlyError(error, "Couldn’t get directions. Try again.") });
      trackError("map", "directions");
    }
  }

  function changeDirMode(mode) {
    if (mode === dirMode) return;
    setDirMode(mode);
    loadDirections(dirTarget, mode, dirOrigin);
  }

  // At the first stop from its directions: straight to its arrival card, the walk started, no Back and Start.
  function arriveFromDirections() {
    closeDirections();
    advance(); // not walking yet: starts the walk at stop 1
    setArrived(true);
  }

  function closeDirections() {
    setView(dirFrom === "directions" ? "list" : dirFrom);
    setDirTarget(null);
    setDirState({ status: "idle" });
    setDirOrigin(null); // don't keep the user's location around
    setDirFocus(null);
    placeSheet();
  }

  // reopen: the walk this page's own address showed before a reload, so it isn't recorded as opened again
  function openWalk(id, expand = false, completionId = null, origin = "catalogue", reopen = false) {
    const another = id !== selectedWalkId || view !== "detail";
    setJustMade(null); // drawn once, when it was made
    if (view === "list") {
      rememberSearch();
      if (!reopen) {
        const card = placeProfile ? null : cardOf(id)?.getBoundingClientRect(); // from a place's card nothing of the list was tapped
        listPlace.current = { id, y: placeProfile?.back ?? pageAt(), top: sheet.current?.scrollTop ?? 0, card: card?.bottom > 0 && card.top < window.innerHeight ? downTheList(id) : null };
      }
      titleFrom.current = shownTitle(id);
    }
    // M2: a walk you took on a walk that's gone opens from its own record
    const pastOnly = !allWalks.some(item => item.id === id) && profile.completions.some(item => item.id === completionId);
    if (!pastOnly && !allWalks.some(item => item.id === id)) return false;
    if (!changeRoute(pastOnly ? null : id)) return true; // mid-walk: back on the walk in progress
    walkOrigin.current = origin;
    const past = completionId && profile.completions.find(item => item.id === completionId);
    if (past) { // a walk you took, opened from your history: its photos and notes
      const days = (Date.now() - Date.parse(past.completedAt)) / 86_400_000;
      analytics.track("memory_viewed", { surface: "past_walk", age_bucket: days < 2 ? "0_1" : days < 8 ? "2_7" : days < 31 ? "8_30" : "31_plus",
        ...(past.activityId && { walk_session: past.activityId }) });
    }
    if (another && !pastOnly && !reopen) trackWalk("walk_opened", allWalks.find(item => item.id === id), { source: origin });
    setSelectedCompletionId(completionId);
    setView(pastOnly ? "past" : "detail");
    setShowProfile(false);
    setShowFeed(false);
    if (expand) {
      sheet.current?.scrollTo({ top: 0 });
      requestAnimationFrame(() => requestAnimationFrame(() => {
        scrollSheetTo(sheetTop());
      }));
    } else placeSheet();
    return true;
  }

  // Opening a walk from the list and going back is one place seen closer, then from where you were: its title travels from
  // the card to the head of its page, and Back finds the list where you left it, on the same card.
  const listPlace = useRef(globalThis.history?.state?.list ?? null); // { id, y, top, card: how far down the card you tapped was }; the walk's own entry keeps it through a reload
  const cardOf = id => document.querySelector(`.route-card[data-walk="${CSS.escape(id)}"]`);
  const downTheList = id => cardOf(id) && Math.round(cardOf(id).getBoundingClientRect().top - sheet.current.getBoundingClientRect().top + sheet.current.scrollTop);
  const titleFrom = useRef(null);
  const [opened, setOpened] = useState(null); // state, so it's drawn with the page it's for: a redraw in between once used it up on the page before
  function placeSheet(at) { markSheet(); setOpened(at ?? {}); } // another page is about to show. at: a place to go back to; without one, the page's own
  function shownTitle(id) {
    return [...document.querySelectorAll(`[data-walk="${CSS.escape(id)}"] [data-walk-title]`)]
      .map(el => ({ box: el.getBoundingClientRect(), size: parseFloat(getComputedStyle(el).fontSize) }))
      .find(({ box }) => box.width && box.bottom > 0 && box.top < window.innerHeight && box.left >= 0 && box.right <= window.innerWidth) ?? null; // from beyond the side ("Right now" scrolls) it would stretch the page as it came
  }
  // Before anything is measured or painted: the page in its place, and the sheet on its way there from the top edge you could see.
  useLayoutEffect(() => {
    const to = opened;
    if (!to) return;
    if (to.id) { // back to the list, at once: the card you tapped is where it was on the screen, whatever has come or gone above it since
      const place = () => {
        const moved = to.card == null ? 0 : (downTheList(to.id) ?? to.card) - to.card, phone = onPhone();
        scrollSheetTo(to.y + (phone ? moved : 0), true);
        sheet.current.scrollTop = to.top + (phone ? 0 : moved);
      };
      place();
      for (const animation of sheet.current.getAnimations()) animation.cancel(); // turned back half-way
      sheetTopBefore.current = null;
      const frame = requestAnimationFrame(() => {
        place(); // once more before it's painted: an iPhone has put its own idea of the scroll back since (pushEntry)
        cardOf(to.id)?.focus({ preventScroll: true });
        cardOf(to.id)?.animate([{ backgroundColor: "var(--accent-soft)" }, {}], { duration: DUR.moment, easing: "ease" });
      });
      return () => cancelAnimationFrame(frame); // you're on another page already
    }
    const old = Math.max(0, sheetTopBefore.current ?? 0); // the top edge you could see
    scrollSheetTo(to.y ?? peekY(), true); // on a phone the page scrolls…
    sheet.current.scrollTop = to.top ?? 0; // …on a wide screen the panel does
    sheetTopBefore.current = null;
    const rests = restsAt(sheet.current), shift = walkPhase || rests < 0 ? 0 : old - rests; // the card you walk with has its own way there; and back far down a page its top edge isn't on the screen: nothing to carry
    const still = { scrollSnapAlign: "none" }; // while it travels the page mustn't rest on it
    if (shift && !reducedMotion() && !swiped()) sheet.current.animate([{ transform: `translateY(${shift}px)`, ...still }, { transform: "none", ...still }],
      { duration: DUR.large, easing: EASE.drawer });
    // the page you came from is gone, and the focus with it: on to the new one's name. After a link or a reload nobody has touched the page yet, and the focus stays where a page starts
    const name = view === "list" ? "#what-now-title, #more-walks" : "#walk-title";
    if (navigator.userActivation?.hasBeenActive) requestAnimationFrame(() => (document.querySelector(name) ?? sheet.current)?.focus({ preventScroll: true })); // the sheet is called "Edit walk" while you plan
  }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const from = titleFrom.current, title = document.querySelector("#walk-title");
    titleFrom.current = null;
    if (view !== "detail" || !from || !title || swiped()) return;
    const page = title.closest(".plan-detail"), to = title.getBoundingClientRect(), scale = from.size / parseFloat(getComputedStyle(title).fontSize);
    const less = reducedMotion(), bar = page?.querySelector(".plan-bar");
    // the rest comes once the title has passed over it; of the bar only its line and its buttons: half-shown itself, what's behind it shows through
    for (const part of [...page?.children ?? [], ...bar?.children ?? []]) if (!part.contains(title)) part.animate(part === bar ? [{ boxShadow: "none" }, {}] : [{ opacity: 0 }, { opacity: 1 }], { duration: DUR.quick, delay: less ? 0 : DUR.quick, fill: "backwards", easing: EASE.out });
    if (!less) title.animate([{ transformOrigin: "0 0", zIndex: 4, transform: `translate(${from.box.left - to.left}px, ${from.box.top - to.top}px) scale(${scale})` },
      { transformOrigin: "0 0", zIndex: 4, transform: "none" }], { duration: DUR.large, easing: EASE.drawer }); // 4: over the bar
  }, [view, selectedWalkId]);
  /** You've gone on, or back, before what this page's address asks for could open: it won't any more. */
  function dropLink() {
    linkHandled.current = true;
    setLinkWaiting(false);
    setSettled(true);
    if (!pushedLayers.current) dropParam("walk");
    onLinkUsed(userId ?? "guest");
  }
  function backToList() {
    if (!linkHandled.current) dropLink();
    const place = listPlace.current;
    changeRoute(null);
    setView("list");
    setPlaceProfile(null); // a stop's card still on its way out goes with its walk, or it keeps the focus from the list
    listPlace.current = null;
    placeSheet(place);
  }

  // Deletes what this page is about. The walk is marked deleted and goes only once the server has confirmed: a mark made
  // sooner reaches the account, and the walk is lost even when the delete fails. A reload before the answer shows it again.
  // The answer may come after you've left the page, so it's dealt with by the page as it is then.
  /** The photos taken on these times through a walk. The walk that's on keeps its own (the oldest photos say no run). */
  const photosFrom = times => {
    const album = loadWalkPhotos();
    return times.flatMap(done => shotsForCompletion(album, done, profile.completions)).filter(shot => !shot.run || shot.run !== walkRun.current?.activityId);
  };
  async function runDelete(remove) {
    const id = recordId;
    const failed = tookWalk ? `Couldn’t remove ${tookWalk.title} (${walkedOn(tookWalk.completedAt)}) from your history. Try again.`
      : `Couldn’t delete ${walk.title}. Try again.`;
    setDeletion(old => ({ ...old, [id]: "busy" }));
    let answer;
    try { answer = await remove(); } catch { answer = { text: failed, failed: true }; }
    if (answer.change) {
      const left = new Set(answer.change(profile).completions.map(done => done.id));
      const shots = photosFrom(profile.completions.filter(done => !left.has(done.id)));
      updateProfile(answer.change);
      removeShots(shots); // only now: a delete that failed takes no photo
    }
    deleteAnswered.current({ id, ...answer });
  }
  const deleteAnswered = useRef(null);
  deleteAnswered.current = ({ id, text, failed = false, walkId = null }) => {
    setDeletion(({ [id]: _, ...rest }) => failed ? { ...rest, [id]: "failed" } : rest);
    const itsPage = recordId === id, onPage = view === "detail" || view === "past";
    if (itsPage && onPage && step == null && !showProfile && !showFeed && !showLog) return failed ? undefined : landAfterDelete(text); // a failure: its confirm says so
    // You've moved on: you stay where you are, and the list or Profile says it. Only a page that's gone makes way underneath.
    const under = failed ? null : itsPage ? "list" : walk?.id === walkId && selectedCompletion ? "past" : null;
    if (under && step != null) { // walking it meanwhile: the walk goes on
      if (walk.id === walkId) setPreviewWalk(walk);
      if (tookWalk?.id === id) setSelectedCompletionId(null);
    } else if (under) {
      if (itsPage) changeRoute(null);
      else setSelectedWalkId(null);
      if (onPage) setView(under);
      setEditFrom(from => from === "list" ? from : under);
      setDirFrom(from => from === "list" ? from : under);
    }
    setDoneNote({ text, failed, profile: null });
  };

  async function deleteSelectedActivity() {
    const activity = profile.completions.find(item => item.id === selectedCompletionId);
    if (!activity) throw new Error("This activity could not be found.");
    const logged = walk?.category === "Logged excursion"; // no walk: a past walk whose walk is gone (M2), only its record goes
    const activityId = activity.activityId ?? (logged ? walk.activityId : null);
    if (activityId) {
      await deleteLoggedExcursion({ activityId, photoPaths: activity.photoPaths ?? walk?.photoPaths ?? [] });
      void refreshSharedRoutes();
    }
    const change = old => logged ? {
      removed: [...new Set([...(old.removed ?? []), walk.id, ...old.completions.filter(item => item.walkId === walk.id).map(item => item.id)])],
      completions: old.completions.filter(item => item.walkId !== walk.id),
      customWalks: old.customWalks.filter(item => item.id !== walk.id),
      ranking: old.ranking.filter(id => id !== walk.id),
      favorites: (old.favorites ?? []).filter(id => id !== walk.id),
    } : {
      removed: [...new Set([...(old.removed ?? []), activity.id])],
      completions: old.completions.filter(item => item.id !== activity.id),
      ranking: old.completions.filter(item => item.id !== activity.id).some(item => item.walkId === activity.walkId)
        ? old.ranking : old.ranking.filter(id => id !== activity.walkId),
    };
    setEnded(old => old?.run?.activityId === activity.id ? null : old); // deleted: nothing to pick back up
    analytics.track("walk_deleted", { where: "walk", status: logged ? "logged" : endedEarly(activity) ? "ended_early" : "completed", had_photos: (activity.photoPaths ?? walk?.photoPaths ?? []).length > 0 });
    return { change, walkId: logged ? walk.id : null, text: logged ? `Deleted ${walk.title}.` : `Removed your ${walkedOn(activity.completedAt)} walk from your history.` };
  }

  // Back where the walk was opened: Profile (its line takes focus there) or the list.
  function landAfterDelete(text) {
    const toProfile = returnTo.current === "profile";
    changeRoute(null);
    setView("list");
    placeSheet();
    setDoneNote({ text, profile: toProfile });
    if (toProfile) setShowProfile(true);
  }

  // What talks to the server, also for a tap that comes before it has loaded, or after that failed: a delete without it would take
  // this browser's copy, say so, and leave the server's.
  const server = () => client ?? import("../lib/supabase.mjs").then(({ supabase }) => supabase);
  async function deleteSelectedCustomWalk() {
    if (!walk || !profile.customWalks.some(item => item.id === walk.id)) throw new Error("This walk could not be found.");
    // A walk you logged is its own history entry, so it goes with it. The walks you took on a walk you saved stay
    // (P3-1): each finished walk keeps its own title, path and stats.
    const taken = walk.category === "Logged excursion" ? profile.completions.filter(item => item.walkId === walk.id).map(item => item.id) : [];
    // Online, only this walk's own row, by id (never by title, which also took a logged walk of the same name with its
    // photos and shares): a logged walk goes with its photos, as from Profile; a saved one is its own planned row.
    if (walk.category === "Logged excursion") {
      if (walk.activityId) { await deleteLoggedExcursion({ activityId: walk.activityId, photoPaths: walk.photoPaths ?? [] }); void refreshSharedRoutes(); }
    } else if (supabaseReady && mayHaveRow(walk)) await deleteSavedOuting(await server(), walk);
    if (savedOuting.current?.id === walk.outingId) savedOuting.current = null; // its row is gone: never reuse that id
    const change = old => ({
      removed: [...new Set([...(old.removed ?? []), walk.id, ...taken])],
      customWalks: old.customWalks.filter(item => item.id !== walk.id),
      completions: old.completions.filter(item => !taken.includes(item.id)),
      ranking: old.ranking.filter(id => id !== walk.id),
      favorites: (old.favorites ?? []).filter(id => id !== walk.id),
      plans: withoutPlan(old.plans, walk.id),
    });
    analytics.track("walk_deleted", { where: "walk", ...(walk.category === "Logged excursion" && { status: "logged" }), had_photos: (walk.photoPaths ?? []).length > 0 });
    return { change, walkId: walk.id, text: `Deleted ${walk.title}.` };
  }

  function advance() {
    if (step === null && loggedWalk) return; // a logged walk walked again would share its account row and photos
    setSkipToast(null); // moving on: a skip can't be undone from here any more
    markSheet();
    if (step !== null && !arrived) {
      setArrived(true); // Here (the last stop too): the arrival card comes up; "Walk to …" or "Finish the walk" moves on
      return;
    }
    if (step === walk.stops.length - 1) {
      const run = walkRun.current;
      if (!run) return; // already finished: a second tap on Finish never saves the walk twice
      // how long it took, and the stops actually visited (a skipped one never counts). The session's id: finishing twice is one entry
      const completion = walkRecord(walk, stats, { run, step, arrived, skipped, finished: true });
      saved.recordWalk(completion);
      setFinishId(completion.id);
      // one quiet line for the finish card, only when true: a first, fifth or tenth walk, or a new neighborhood
      setFinishMilestone(newOnMap(completion));
      analytics.track("walk_ended", walkEnd(run, "completed", walk.stops.length - skipped.length));
      walkRun.current = null;
      setStep(null);
      setArrived(false);
      setSelected(null);
      setComplete(true);
      // Saved above, before anything moves or asks the network: the walk's public "finished" count follows on its own.
      // A count that fails leaves your walk as it is. shortcut: no retry of the count, add a queue if those counts start to matter.
      if (walk.popularRouteId) completeSharedRoute({ ...run, popularRouteId: walk.popularRouteId }).then(() => {
        updateProfile(old => ({ completions: old.completions.map(item => item.id === completion.id ? { ...item, activityId: run.activityId } : item) }));
        void refreshSharedRoutes();
      }).catch(() => {});
      return;
    }
    if (step === null) {
      keepLeftBehind("replaced");
      setEnded(null); // starting over: the ended walk can't be resumed any more
      setSkipped([]);
      walkRun.current = { activityId: crypto.randomUUID(), startedAt: new Date().toISOString() };
      const run = walkRun.current, started = { walk_session: run.activityId, source_kind: walkSource(walk), origin: walkOrigin.current,
        prompt: PROMPT_OF[walkOrigin.current], ms_since_open: analytics.msSinceOpen() };
      // kept with the run: a history delete while the walk is on records it again (wiring commit 4)
      analyticsWalkId(walk).then(walk_id => { run.started = { ...started, walk_id }; analytics.track("walk_started", run.started); }).catch(() => {});
      setFirstWalk(!seenHowItWorks()); // the first walk explains itself in place instead of a manual up front
      markSeenHowItWorks();
      collapseSheet(); // walking: the map and directions come first
    }
    const next = step === null ? 0 : step + 1;
    setArrived(false);
    setStep(next);
    setSelected(next);
    setComplete(false);
  }

  // "Save for later" on a friend's share: a copy in your walks (places and order only); tap again to remove it
  /** What you keep of a walk: your heart, or a day. A suggested one is kept along with it (lib/keep-suggestion.mjs), and stays open when you let it go. */
  function keepOf(item, change) {
    if (item.id.startsWith("preview:")) setPreviewWalk(item);
    updateProfile(old => withSuggestion(old, change(old), item));
  }

  const savedIds = useMemo(() => new Set(profile.customWalks.map(item => item.id)), [profile.customWalks]);
  function saveForLater(share) {
    const copy = savedCopy(share);
    if (!profile.customWalks.some(item => item.id === copy.id)) trackWalk("saved", copy, { what: "copy", where: showFeed ? "feed" : "walk" });
    updateProfile(old => old.customWalks.some(item => item.id === copy.id)
      ? { customWalks: old.customWalks.filter(item => item.id !== copy.id), removed: [...(old.removed ?? []), copy.id] }
      : { customWalks: [...old.customWalks, copy], removed: (old.removed ?? []).filter(id => id !== copy.id) });
  }

  // "Walk this" on a friend's share: your own editable copy, never started for you
  function walkThis(share) {
    setShowFeed(false);
    startEditing(shareToWalk(share).stops.map(asPlace), share.title, `${sharerName(share)}’s walk, your version`);
    editOrigin.current = "feed";
  }

  function startEditing(places, title, heading) {
    editOrigin.current = null;
    setDraftPlaces(places.slice(0, maxStops));
    setDraftTitle(title);
    setSaveFeedback(null);
    setForkOf({ heading });
    setEditHistory([]);
    setChangedStop(null);
    setLobby(null); // a private edit is never saved into a shared walk (openLobby sets it again right after)
    setLobbyPeople([]);
    setEditStart({ ids: places.slice(0, maxStops).map(place => place.osm_id).join("|"), title, y: pageAt(), top: sheet.current?.scrollTop });
    setDiscarded(null);
    setRouteError("");
    setEditFrom(view === "edit" ? editFrom : view);
    setView("edit");
    setSelected(null);
    placeSheet();
  }

  // Tapping "Add to walk" on a map place: add it to the plan being edited, or start a new plan with it.
  // after: from the places on the map, the stop it comes after (-1: it's the first), as its card said.
  function addPlace(place, after = null) {
    if (building || savingOuting) return;
    if (view !== "edit") { // with the places you've chosen for "Walks from …", which the map has numbered
      const chosen = withDetails(anchors).map(asPlace).filter(item => item.osm_id !== place.osm_id);
      if (after === null) return startEditing([...chosen, place], "My walk", "New walk");
      startEditing(chosen, "My walk", "New walk"); // the places you'd chosen, and then the one you add: that's the change Undo takes back
      setEditHistory([{ places: chosen, message: `Added ${place.name} as stop ${chosen.length + 1}`, stop: place.osm_id }]);
      setDraftPlaces([...chosen, place]);
      setChangedStop(place.osm_id);
      return;
    }
    if (lobby && !canEditLobby) { // you can talk and suggest here: a place you pick becomes a suggestion
      const suggested = suggestion(place);
      if (suggested) { talk.say({ place: suggested }); setTalkOpen(true); }
      return;
    }
    if (draftPlaces.length >= maxStops || draftPlaces.some(item => item.osm_id === place.osm_id)) return;
    if (lobby && !place.placeId) { setRouteError("Only named places can go in a shared walk."); return; }
    // where its card said; else where it adds the least walking, not blindly at the end (stop 1 stays: it's where you meet)
    const index = after !== null ? after + 1 : bestInsertIndex(draftPlaces.map(item => [Number(item.latitude), Number(item.longitude)]),
      [Number(place.latitude), Number(place.longitude)]);
    changeDraft([...draftPlaces.slice(0, index), place, ...draftPlaces.slice(index)], `Added ${place.name} as stop ${index + 1}`, place.osm_id);
    setRouteError("");
    if (after !== null) setSelected(null); // said once: the next one goes at the end again, unless you choose a stop
    setMapPicking(false); // picked on the map: you're looking at it, so the list stays down and you see the line come to it
  }

  useEffect(() => { if (view !== "edit") setMapPicking(false); }, [view]);

  const addPlaceRef = useRef(addPlace);
  addPlaceRef.current = addPlace;

  // a walk called after its ends stays called after them (lib/walk-name.mjs)
  const rename = next => setDraftTitle(nameAfter(draftTitle, [...editHistory.map(edit => edit.places), draftPlaces], next));

  // Every edit can be undone, one step at a time; the message says what the last change was, `stop` which one it was about.
  function changeDraft(next, message, stop) {
    setEditHistory(history => [...history.slice(-19), { places: draftPlaces, message, stop }]);
    rename(next);
    setDraftPlaces(next);
    setChangedStop(stop);
  }

  // From the editor's search: our own stops come with a point; Google's need one looked up first.
  function addFromSearch(result) {
    // through the ref: the lookup can finish after more edits, and must add to the draft as it is then
    const add = point => addPlaceRef.current(asPlace({ placeId: result.placeId, name: result.name, point, address: result.detail, primaryType: result.primaryType }));
    if (result.point) return add(result.point);
    fetchPlaceProfile(result.placeId).then(profile => profile.point ? add(profile.point) : Promise.reject())
      .catch(() => setRouteError(`Couldn’t add ${result.name}. Try again.`));
  }

  // What the place card's add button says: add it, it's already in the plan, or the plan is full.
  function addLabelFor(placeId) {
    if (building || savingOuting) return "Saving…";
    if (view !== "edit") return "Add to walk"; // starts a new plan with this place
    if (draftPlaces.some(place => place.placeId === placeId || place.osm_id === `google:${placeId}`)) return "In your walk";
    return draftPlaces.length >= maxStops ? "Walk is full" : "Add to walk";
  }

  function moveStop(index, change) {
    const target = index + change;
    if (target < 0 || target >= draftPlaces.length) return;
    const next = [...draftPlaces];
    next.splice(target, 0, ...next.splice(index, 1)); // any distance (a drag), same as a swap for one step
    changeDraft(next, `Moved ${draftPlaces[index].name} to stop ${target + 1}`, draftPlaces[index].osm_id);
    setSelected(null);
  }

  function removeStop(index) {
    changeDraft(draftPlaces.filter((_, i) => i !== index), `Removed ${draftPlaces[index].name}`, draftPlaces[index].osm_id);
    setSelected(null);
  }

  function undoEdit() {
    const last = editHistory.at(-1);
    if (!last) return;
    rename(last.places);
    setDraftPlaces(last.places);
    setChangedStop(last.stop ?? null);
    setEditHistory(history => history.slice(0, -1));
  }

  function cancelEditing() {
    // Edits made: keep them a moment, so a slip of the thumb on Cancel can be undone.
    const changed = draftPlaces.map(place => place.osm_id).join("|") !== editStart?.ids || draftTitle !== editStart?.title;
    // with its origin: the Feed's Walk this brought back is still the friend's walk (QA N4). With its start: it's still
    // judged against the walk it was made from, so a Modify brought back can be saved as it is (QA N6)
    setDiscarded(changed ? { places: draftPlaces, title: draftTitle, heading: forkOf?.heading ?? "New walk", from: editFrom, at: Date.now(), origin: editOrigin.current, start: editStart } : null);
    setDraftPlaces([]);
    setEditHistory([]);
    setRouteError("");
    setView(editFrom === "edit" ? "detail" : editFrom);
    placeSheet(changed ? null : editStart);
  }

  // ---------- editing a walk with friends (a lobby) ----------
  // Every change saves for the whole group straight away; others' changes arrive live. Only named places go in.
  // guests (no account) take part through the anonymous session the app already uses to save their walks
  const [guestLobbyId, setGuestLobbyId] = useState(null);
  useEffect(() => {
    if (!lobbiesOn || !client || userId) return;
    client.auth.getSession().then(({ data }) => { if (data.session?.user?.is_anonymous) setGuestLobbyId(data.session.user.id); }).catch(() => {});
  }, [client, userId]);
  const lobbyMe = userId ?? guestLobbyId;
  const lobbySession = useCallback(async () => {
    if (userId) return;
    const { userId: id } = await excursionSession(client);
    setGuestLobbyId(id);
  }, [client, userId]);
  const [inviteOpen, setInviteOpen] = useState(false);
  // a shared link (?lobby=<token>) opens the join sheet once; nothing is joined without a tap
  const [joinToken, setJoinToken] = useState(null);
  useEffect(() => {
    if (!lobbiesOn || !client) return;
    const url = new URL(window.location.href);
    const token = lobbyTokenFromSearch(url.search);
    if (!url.searchParams.has("lobby")) return;
    url.searchParams.delete("lobby");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    if (token) setJoinToken(token);
  }, [client]);
  // friend requests waiting for your answer: a count on the Feed tab, so a request is never missed
  const friendRequests = social.friendships.filter(row => row.status === "pending" && row.addressee === userId).length;
  const friendList = useMemo(() => social.friendships.filter(row => row.status === "accepted").map(row => otherSide(row, userId)),
    [social.friendships, userId]);
  const [lobby, setLobby] = useState(null);           // the lobby row being edited, or null
  const [lobbyPeople, setLobbyPeople] = useState([]);
  const [lobbyNotice, setLobbyNotice] = useState("");
  const [lobbyRetry, setLobbyRetry] = useState(0); // your last change didn't save: counts the tries, 0 when it's saved
  const [myLobbies, setMyLobbies] = useState({ joined: [], invited: [] });
  const [friendsNotice, setFriendsNotice] = useState("");
  const [friendsUndo, setFriendsUndo] = useState(null); // { text, id }: "Marked … as walked · Undo"
  // friends' walks you marked walked (on any of your phones: completions sync) stay out of the With friends list
  const walkedLobbyIds = useMemo(() => new Set(profile.completions.filter(item => String(item.walkId).startsWith("lobby:"))
    .map(item => item.walkId.slice(6))), [profile.completions]);
  const [lobbyBusy, setLobbyBusy] = useState(null);
  const [lobbyUnread, setLobbyUnread] = useState({}); // new messages per walk, for the With friends list
  const [talkOpen, setTalkOpen] = useState(false);
  const talk = useTalk(socialOn ? client : null, lobby?.id ?? null, lobbyMe, () => askAgain.current?.());
  const askAgain = useRef(null); // the walk and who's in it, for when live changes don't arrive
  // until the list of people is here, and on a database without can_edit, everyone who joined can change the walk
  const canEditLobby = lobbyPeople.find(person => person.user_id === lobbyMe)?.can_edit !== false;
  useEffect(() => { if (!lobby) setTalkOpen(false); }, [lobby]);
  const lobbyRef = useRef(null);
  lobbyRef.current = lobby;
  const putLobby = row => { lobbyRef.current = row; setLobby(row); }; // the ref at once, so a save straight after sends the new version
  const peopleRef = useRef([]);
  peopleRef.current = lobbyPeople;
  const draftRef = useRef(null);  // the walk as you have it on screen
  draftRef.current = { title: draftTitle, stops: lobbyStops(draftPlaces).stops };
  const syncedKey = useRef("");   // what the group has, as far as you know
  const savingKey = useRef(null); // what's being saved right now, if anything
  const inFlight = useRef(Promise.resolve());
  const sendingLate = useRef(Promise.resolve()); // changes on their way after their walk was closed
  const lobbyReady = lobbiesOn && Boolean(client && lobbyMe);

  const refreshLobbies = useCallback(() => {
    if (!lobbyReady) return;
    loadMyLobbies(client, lobbyMe).then(setMyLobbies).catch(() => {}); // the list just stays as it was
    if (socialOn) unreadTalk(client, lobbyMe).then(setLobbyUnread).catch(() => {});
  }, [lobbyReady, client, lobbyMe]);
  useEffect(() => { refreshLobbies(); }, [refreshLobbies, view]);
  useEffect(() => { // "I've invited you" is said somewhere else: coming back here shows it
    const onFocus = () => { if (document.visibilityState === "visible") refreshLobbies(); };
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
  }, [refreshLobbies]);

  // The ref at once here too: a second change that comes before the first is drawn would find a friend's new stop missing from your
  // walk, take that for something you did, and take it out for everyone.
  function putDraft({ title, stops }) {
    draftRef.current = { title, stops };
    setDraftPlaces(placesFromLobby({ stops }));
    setDraftTitle(title);
  }
  function showLobby(row) {
    putLobby(row);
    syncedKey.current = lobbyKey(row.title, row.stops);
    putDraft(row);
    setEditHistory([]);
    setChangedStop(null);
    setLobbyRetry(0);
  }
  // Someone else's version arrived: theirs, with whatever you'd changed and not yet saved done to it too (the save effect
  // then sends that). Returns the words for it, or "" when you had nothing waiting.
  function takeIn(row, base = lobbyRef.current, mine = draftRef.current) {
    const waiting = base && lobbyKey(mine.title, mine.stops) !== lobbyKey(base.title, base.stops);
    showLobby(row);
    if (!waiting) return "";
    const both = mergeWalk(base, mine, row);
    putDraft(both);
    return both.left.length ? `The walk is full, so ${both.left.map(stop => stop.name).join(" and ")} didn’t fit.` : "Your change is in it too.";
  }
  function openLobby(row) {
    startEditing(placesFromLobby(row), row.title, "With friends");
    const unsaved = kept("walk", row.id, lobbyMe); // a change from last time that never got through
    if (unsaved) takeIn(row, unsaved.base, unsaved); else showLobby(row);
    setLobbyNotice("");
    setLobbyPeople([]);
  }
  async function openFresh(row) {
    try { await sendingLate.current; openLobby(await loadLobby(client, row.id)); } catch (error) { setFriendsNotice(lobbyError(error)); }
  }
  function closeLobby(message = "") {
    if (message && lobbyRef.current) keep("walk", lobbyRef.current.id, lobbyMe, null); // it ended: nothing left to save to
    putLobby(null);
    setLobbyPeople([]);
    setDraftPlaces([]);
    setEditHistory([]);
    setRouteError("");
    setFriendsNotice(message);
    setView("list");
    placeSheet();
    refreshLobbies();
  }
  const startingLobby = useRef(false); // two quick taps are one walk
  async function startLobby() {
    if (startingLobby.current) return;
    startingLobby.current = true;
    const { stops, dropped } = lobbyStops(walk.stops.map(asPlace));
    try {
      const row = await createLobby(client, { title: walk.title, stops });
      openLobby(row);
      setInviteOpen(true);
      setLobbyNotice(dropped ? `${dropped === 1 ? "1 stop isn’t a named place" : `${dropped} stops aren’t named places`}, so ${dropped === 1 ? "it’s" : "they’re"} left out.` : "");
    } catch (error) { setPlanNotice(lobbyError(error)); } finally { startingLobby.current = false; }
  }
  async function walkLobby() {
    if (await createWalk()) { putLobby(null); setLobbyPeople([]); }
  }
  async function leaveThisLobby() {
    try { await leaveLobby(client, lobby.id); keep("walk", lobby.id, lobbyMe, null); closeLobby(); } catch (error) { setLobbyNotice(lobbyError(error)); }
  }
  async function removeFromThisLobby(person) {
    try { await removePerson(client, lobby.id, person.user_id); reloadPeople(); } catch (error) { setLobbyNotice(lobbyError(error)); }
  }
  // from something they said: on your walk they leave it, on anyone else's you do (leave_lobbies_on_block)
  async function blockFromTalk(id) {
    await blockPerson(client, id);
    void social.reload();
    if (lobbyRef.current?.owner === lobbyMe) reloadPeople(); else closeLobby("You left that walk.");
  }
  // from the With friends list: the owner deletes the walk for everyone, anyone else leaves it (same call, leave_lobby)
  // swipe right (or the tick): the walk happened, so it joins your history and leaves the With friends list; Undo takes it back
  function markLobbyWalked(row) {
    const walked = walkedLobby(row, nearestArea);
    const completion = completionFor(walked, walkStats(walked));
    updateProfile(old => ({ completions: [completion, ...old.completions] }));
    setFriendsNotice("");
    setFriendsUndo({ text: `Marked “${row.title}” as walked.`, id: completion.id });
  }
  function undoLobbyWalked() {
    const id = friendsUndo?.id;
    if (id) updateProfile(old => ({ completions: old.completions.filter(item => item.id !== id), removed: withTombstone(old.removed, id, true) }));
    setFriendsUndo(null);
  }
  async function deleteLobbyFromList(row) {
    setLobbyBusy(row.id);
    try {
      await leaveLobby(client, row.id);
      setMyLobbies(old => ({ ...old, joined: old.joined.filter(item => item.id !== row.id) }));
      setFriendsNotice(row.owner === lobbyMe ? `Deleted “${row.title}”.` : `You left “${row.title}”.`);
    } catch (error) { setFriendsNotice(lobbyError(error)); } finally { setLobbyBusy(null); refreshLobbies(); }
  }
  async function answerInvite(row, join) {
    setLobbyBusy(row.id);
    try {
      if (join) { await acceptInvite(client, row.id); await openFresh(row); } else await leaveLobby(client, row.id);
      refreshLobbies();
    } catch (error) { setFriendsNotice(lobbyError(error)); } finally { setLobbyBusy(null); }
  }

  // who's in it: now, and whenever someone joins, leaves or is removed (you, removed, means the lobby is gone for you)
  const reloadPeople = useCallback(() => {
    const id = lobbyRef.current?.id;
    if (!id) return;
    loadPeople(client, id).then(people => {
      if (lobbyRef.current?.id !== id) return;
      if (!people.some(person => person.user_id === lobbyMe)) closeLobby("You were removed from that walk, or it ended.");
      else setLobbyPeople(people);
    }).catch(() => {});
  }, [client, lobbyMe]);
  useEffect(() => {
    if (!lobby?.id) return;
    reloadPeople();
    const id = lobby.id;
    const onLobby = row => {
      const change = remoteChange(row, lobbyRef.current, savingKey.current);
      if (change === "ignore") return;
      if (change === "echo") { syncedKey.current = lobbyKey(row.title, row.stops); putLobby(row); return; }
      setLobbyNotice(takeIn(row));
    };
    askAgain.current = () => { reloadPeople(); loadLobby(client, id).then(row => { if (lobbyRef.current?.id === id) onLobby(row); }).catch(() => {}); };
    return subscribeLobby(client, id, {
      onLobby,
      onPeople: reloadPeople,
      onGone: () => closeLobby("That walk was ended."),
      seats: () => peopleRef.current.map(person => person.seat).filter(Boolean),
    });
  }, [lobby?.id, client, reloadPeople]);

  // leaving the editor any other way (a place's walk list, the map) leaves the lobby too
  useEffect(() => {
    if (view !== "edit" && lobbyRef.current) { putLobby(null); setLobbyPeople([]); }
  }, [view]);

  // One save at a time, sent with the latest version; an answer for a lobby you've left is dropped.
  function saveDraft(title, stops) {
    const sent = lobbyRef.current;
    if (!sent || savingKey.current) return inFlight.current;
    savingKey.current = lobbyKey(title, stops);
    inFlight.current = (async () => {
      try {
        const result = await saveLobby(client, sent, { title, stops });
        const outcome = saveOutcome(result, sent.id, lobbyRef.current?.id);
        if (outcome === "saved") {
          syncedKey.current = lobbyKey(result.lobby.title, result.lobby.stops);
          putLobby(result.lobby); // re-runs the save effect, which sends any change made meanwhile
          setLobbyNotice("");
          setLobbyRetry(0);
        } else if (outcome === "conflict") { // someone changed it first: theirs, with yours done to it, never instead of it
          const who = peopleRef.current.find(person => person.user_id === result.lobby.updated_by);
          setLobbyNotice([`${who?.display_name?.trim() || who?.username || "Someone"} just changed this walk.`, takeIn(result.lobby)].filter(Boolean).join(" "));
        } else if (result.applied) { // you'd left by then: anything after this change builds on it
          const unsaved = kept("walk", sent.id, lobbyMe);
          if (unsaved) keep("walk", sent.id, lobbyMe, { ...unsaved, base: result.lobby });
        }
      } catch (error) {
        if (lobbyRef.current?.id !== sent.id) return;
        if (isRefused(error)) { setLobbyNotice(lobbyError(error)); askAgain.current?.(); } // taken off it, or it ended
        else { setLobbyNotice("Your last change isn’t saved yet."); setLobbyRetry(n => n + 1); }
      } finally { savingKey.current = null; }
    })();
    return inFlight.current;
  }
  // save each change for the group a moment after it's made (typing a name waits until you pause)
  useEffect(() => {
    if (!lobby || !canEditLobby || view !== "edit" || !draftTitle.trim()) return;
    const { stops } = lobbyStops(draftPlaces);
    const saved = lobbyKey(draftTitle, stops) === syncedKey.current;
    // written down before it's sent, so closing the editor, the tab or the phone loses nothing
    keep("walk", lobby.id, lobbyMe, saved ? null : { base: lobby, title: draftTitle, stops });
    if (saved) return;
    const timer = setTimeout(() => saveDraft(draftTitle, stops), lobbyRetry ? 10_000 : 600);
    const now = () => void saveDraft(draftTitle, stops);
    window.addEventListener("online", now);
    return () => { clearTimeout(timer); window.removeEventListener("online", now); };
  }, [lobby, canEditLobby, view, draftPlaces, draftTitle, client, lobbyRetry]); // eslint-disable-line react-hooks/exhaustive-deps

  // What was changed or written on a walk that's no longer open goes out from here: when you leave it, when the app
  // opens, and when the signal comes back.
  const sendLate = useCallback(() => {
    if (!lobbyReady) return;
    sendingLate.current = sendingLate.current.then(async () => { // one round at a time
      await inFlight.current;
      for (const [id, unsaved] of keptOf("walk", lobbyMe)) {
        if (id === lobbyRef.current?.id) continue;
        try {
          await saveLate(client, unsaved.base, unsaved);
          keep("walk", id, lobbyMe, null);
          setFriendsNotice("");
          refreshLobbies();
        } catch (error) {
          if (isRefused(error)) { keep("walk", id, lobbyMe, null); setFriendsNotice(`Your last change to “${unsaved.base.title}” couldn’t be saved: ${lobbyError(error)}`); }
          else setFriendsNotice(`Your last change to “${unsaved.base.title}” isn’t saved yet. It goes out when you’re back online.`);
        }
      }
      if (!socialOn) return;
      await sendWords("talk", lobbyMe, { except: lobbyRef.current?.id, send: (id, item) => sendMessage(client, id, item), refused: isRefused });
      await sendWords("share", lobbyMe, { send: (id, item) => addComment(client, id, item.id, item.body), refused: isRefused });
    }).catch(() => {}); // it stays written down
  }, [lobbyReady, client, lobbyMe, refreshLobbies]);
  useEffect(() => {
    if (!lobby?.id) sendLate();
    window.addEventListener("online", sendLate);
    return () => window.removeEventListener("online", sendLate);
  }, [lobby?.id, sendLate]);
  // your own last change goes out first, before you decide on someone's suggestion
  async function flushLobby() {
    const { stops } = lobbyStops(draftPlaces);
    if (!canEditLobby || !draftTitle.trim() || lobbyKey(draftTitle, stops) === syncedKey.current) return;
    await inFlight.current;
    if (lobbyKey(draftTitle, stops) !== syncedKey.current) await saveDraft(draftTitle, stops);
  }
  // a place to suggest, from the catalogue or a search result: only Google's needs a look-up for where it is
  async function placeToSuggest(found) {
    const known = suggestion(found);
    if (known) return known;
    const { point } = await fetchPlaceProfile(found.placeId);
    const place = suggestion({ ...found, point });
    if (!place) throw new Error("no point");
    return place;
  }

  // Modify: copy this plan's stops into the editor.
  // Continue: start a follow-up plan from this plan's last stop plus the picked "Keep going" stops.
  const withDetails = stops => {
    const details = new Map(suggestData.places.map(place => [place.placeId, place]));
    return stops.map(stop => ({ ...(details.get(stop.placeId) ?? kit?.list?.byId.get(stop.placeId)), ...stop }));
  };
  function fork(extra = []) {
    if (extra.length) {
      const last = walk.stops.at(-1);
      startEditing([last, ...withDetails(extra)].map(asPlace), `After ${walk.title}`, `Continue from ${last.name}`);
    } else {
      // a suggestion isn't kept anywhere yet, so there's no other version of it
      // one that was for an event is a walk like any other once you change it: its times were for the stops it had
      startEditing(walk.stops.map(asPlace), walk.event ? nameFromEnds(walk.stops) : walk.id === previewWalk?.id ? walk.title : `${walk.title}, your version`, `Modifying ${walk.title}`);
    }
  }

  const gone = useRef(false); // the account's planner took over mid-save: it finishes it (see guestOpen)
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  // One "Save walk": saves the outing to Supabase (when it's set up), then builds the walking route,
  // keeps the plan on this device and opens it. Without Supabase it still saves locally.
  async function savePlan() {
    if (savingOuting || building || draftPlaces.length < 2 || !draftTitle.trim()) return;
    setSaveFeedback(null);
    // an account's walks go up with its history even without a row of their own (lib/profile-sync.mjs)
    let notice = signedIn ? "Walk saved." : "Saved in this browser only, so it won’t show on your other devices.";
    const placeIds = draftPlaces.map(stop => stop.placeId);
    let outingId = null;
    if (supabaseReady && placeIds.every(Boolean)) {
      const key = `${draftTitle.trim()}|${placeIds.join(",")}`;
      // don't save twice if only the route step failed and they retry. The id is a promise until it's here, so a save the
      // guest started is waited for by the account's planner, not made again
      if (savedOuting.current?.key !== key) savedOuting.current = { key, id: saveOuting(draftTitle, placeIds) };
      const row = savedOuting.current;
      setSavingOuting(true);
      try {
        row.id = await answered(row.id);
      } catch (error) {
        savedOuting.current = null;
        if (gone.current) return;
        trackError("save", "editor");
        if (error?.code === "name_taken") { setSaveFeedback({ error: true, message: error.message }); return; }
        // the row is an extra: the walk is kept without it, and a row made after we stopped waiting is taken back
        Promise.resolve(row.id).then(id => deleteSavedOuting(client, { outingId: id })).catch(() => {});
        row.id = null;
        if (signedIn) notice = hereForNow(); // it goes up by itself
      } finally {
        setSavingOuting(false);
      }
      if (gone.current) return;
      outingId = row.id; // the walk keeps its row's id, so Delete removes exactly that row
      if (outingId) notice = "Walk saved.";
    }
    const stopCount = draftPlaces.length;
    const result = await createWalk(outingId);
    if (!result) return;
    analytics.track("walk_created", { stops: stopCount });
    savedOuting.current = null; // the cache is only for a retry after the route step fails: a later save makes its own row
    setPlanNotice(notice + (typeof result === "string" ? result : ""));
  }

  async function createWalk(outingId = null) {
    if (building || draftPlaces.length < 2 || !draftTitle.trim()) return false;
    const stops = draftPlaces.map(place => ({
      id: place.osm_id, placeId: place.placeId ?? null, primaryType: place.primaryType, name: place.name, point: [Number(place.latitude), Number(place.longitude)],
      address: place.address || [place.tags?.["addr:housenumber"], place.tags?.["addr:street"]].filter(Boolean).join(" "),
      // a walk planned with friends carries only names and places; what we know of a stop comes back here
      note: place.tags?.description || suggestData.places.find(known => known.placeId === place.placeId)?.note || "A stop on your custom walk.",
    }));
    setBuilding(true);
    setRouteError("");
    try {
      // If Google can't build the walking route (offline, quota), still save: straight lines between stops.
      let route, routeNote = "";
      try {
        route = await buildWalkingRoute(stops);
      } catch {
        route = { path: stops.map(stop => stop.point), warnings: [] };
        routeNote = " Walking route unavailable right now, so the map shows straight lines.";
      }
      if (gone.current) return false;
      const saved = {
        ...route, id: `custom:${crypto.randomUUID()}`, title: draftTitle.trim(), area: "Your walk", category: "Custom walk",
        // outingId always set (null: kept on this device only), so Delete never looks for a row it never made
        symbol: "route", description: "Visit your selected places in the order shown.", stops, outingId,
      };
      updateProfile(old => ({ customWalks: [...old.customWalks, saved] }));
      walkOrigin.current = editOrigin.current ?? "made"; // never the walk it was modified from (P3-8)
      changeRoute(saved.id);
      setJustMade({ id: saved.id, at: performance.now() + 200 }); // once the sheet is down
      setView("detail");
      setDraftPlaces([]);
      setEditHistory([]);
      placeSheet();
      return routeNote || true;
    } catch {
      setRouteError("Couldn’t get a walking route for these stops. Try again, or swap a stop that’s far away.");
      return false;
    } finally {
      setBuilding(false);
    }
  }

  // What the map frames: the whole walk before starting, after End/Finish and on the way to the first stop (there's no leg to frame yet),
  // then the turn you're on. At a stop it keeps the frame you walked by; the map only makes room for the card (app/use-arrival.js).
  // A walk you're changing has a rule of its own (map-math.js › framesDraft).
  const walkFrame = useMemo(() => view === "detail" && walk ? walk.stops.map(stop => stop.point)
    : null, [view, walk?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- by id: re-frame only when the walk changes, not on every rebuild
  const framed = useRef({}), frameOf = view === "detail" ? walk?.id : null;
  if (walkPhase !== "arrived" || framed.current.of !== frameOf) framed.current = { of: frameOf, path: walkLeg ? navFocus : walkFrame };
  // How far you've got, for the map: the stops behind you, with this one once you're there. A walk that's over stays as far as you got.
  const stopNow = view === "detail" ? step : null;
  const doneStops = stopNow != null ? stopNow + (arrived ? 1 : 0) : view === "detail" ? (finishRecord?.visited?.at(-1) ?? -1) + 1 : 0;
  const MapView = googleMapRenders && !mapFailed ? GoogleBostonMap : BostonMap, screenPath = useRef(null); // the map's answer to where a path lies on the screen
  // Share with friends: the walk you just finished, or a finished one opened from Profile
  const shareCompletion = !walk || social.status !== "ready" || (complete && !finishRecord?.walked?.length) ? null
    : complete ? finishRecord
    : selectedCompletionId ? profile.completions.find(item => item.id === selectedCompletionId) : null;
  // What a delete's confirm says goes too, and what stays. Called when it opens: the photos are a big read.
  const deleteDetail = () => {
    const item = walk ?? selectedCompletion, walkId = walk?.id ?? selectedCompletion.walkId;
    const shareId = social.myShares.get(selectedCompletion?.id);
    return deleteNote({
      logged: item.category === "Logged excursion", // a gone one too, known only by its record
      taken: !selectedCompletion && profile.completions.some(done => done.walkId === walkId),
      shared: shareId ? (social.myAudiences.get(shareId) ?? "friends") : ["loading", "error"].includes(social.status) ? "unknown" : null,
      goes: Boolean(selectedCompletion?.activityId),
      // a finished walk's photos go with it; a saved walk's stay with the times you walked it
      photos: selectedCompletion ? photosFrom([selectedCompletion]).length > 0 && "go" : shotsFor(loadWalkPhotos(), walkId).length > 0,
    });
  };
  const keeping = sessionEnded ? null : saved.photos; // photos kept in the account: nothing to say of them without a session
  const photoRemoval = photo => ({ run: () => saved.removePhoto(photo),
    text: photoNote({ kept: photo.inAccount || saved.photos?.wanted(), shared: Boolean(photo.run && social.myShares?.has(photo.run)) }) });
  const deleteConfirm = {
    detail: deleteDetail, state: deletion[recordId],
    onCancel: () => setDeletion(({ [recordId]: _, ...rest }) => rest),
    ...(tookWalk && { ask: `Remove your ${walkedOn(tookWalk.completedAt)} walk from your history?` }),
  };
  // Journey Replay: the walk you just finished, or the time you walked it that Profile opened (a gone walk: its record)
  const replayCompletion = view === "past" ? selectedCompletion : !walk ? null
    : complete ? finishRecord : selectedCompletionId ? selectedCompletion : null;
  const replayWalk = replayCompletion ? allWalks.find(item => item.id === replayCompletion.walkId) ?? null : null;
  const onReplay = replayCompletion && canReplay(replayCompletion, replayWalk) ? () => setReplayFor(replayCompletion.id) : null;
  const shareButton = shareCompletion && <button type="button" className="plan-secondary share-open"
    onClick={() => setShareFor({ walk, completion: shareCompletion })}>
    {social.myShares.has(shareCompletion.id) ? <><Icon name="check" size={16}/>{sharedWith(social.myAudiences.get(social.myShares.get(shareCompletion.id)))}</> : "Share with friends"}</button>;
  // the turn banner already says location is off (with Next turn): one notice, not a second one over the map
  // (only the location messages: the same notice also carries others, like "Your walk is still on")
  const onTrack = track.key === navKey ? track : null;
  const noFix = locationLost && !location ? locationLost === LOCATION_OFF ? "off" : "none" : onTrack?.vague ? "vague" : null;
  const manualTurns = Boolean(navLeg && !navHidden && noFix && navEntry?.status === "ready");
  const offRoute = Boolean(onTrack?.off && !onTrack.quiet && location && !nearHere && navMode !== "TRANSIT" && navEntry?.status === "ready");
  // and at a stop you've said yourself where you are
  const hushed = (manualTurns || walkPhase === "arrived") && [{ code: 1 }, { code: 3 }, {}].some(error => locationErrorMessage(error) === locationStatus);
  // stepping turns by hand on a walk: Next turn sits in the bar under your thumb, not at the top of the screen
  const nextTurn = manualTurns && walkLeg && navFollow.index < navList.length - 1 ? () => setNavIndex(navFollow.index + 1) : null;
  // "Delete my walk history", with the usage data sent so far (wiring commit 4)
  async function deleteAll() {
    // a guest's walk log sits under the anonymous session, when there is one; one that can't be read fails (fault 1)
    const guest = !signedIn && supabaseReady ? await server() : null, guestId = guest && await guestOwner(guest);
    // One line in Settings, where the button was (screens spec §3.4): it can't wait for the erase, which can take 15 s, so the first
    // sentence is up a second after the walks go; if the erase then isn't confirmed, the second joins while it's up.
    const key = crypto.randomUUID(), owed = signedIn ? DELETE_OWED.account : DELETE_OWED.guest;
    const done = signedIn ? "Your walk history is deleted from your account and this browser." : "Your walk history is deleted from this browser.";
    let timer = null, shown = false;
    const { erased } = await deleteWalkHistory({ analytics, keep: walkRun.current?.started ?? null,
      remove: () => saved.deleteWalks({ guestId, keepRun: walkRun.current?.activityId ?? null, server: guest ?? client }),
      onWalksGone: () => {
        setEnded(old => old?.kept ? null : old); // its record went with the rest
        timer = setTimeout(() => { shown = true; setHistoryNote({ text: done, key }); }, 1000);
      } });
    clearTimeout(timer);
    // a build that sends no usage data doesn't mention it (the user's decision, 20 Dec; QA N3): the erase is retried quietly
    const untold = erased || !usageBuild;
    if (!shown) setHistoryNote({ text: done, owed: untold ? null : owed, key });
    else if (!untold) setHistoryNote(note => note?.key === key ? { ...note, owed } : note); // gone already (Settings closed): stays gone
    if (signedIn) social.reload();
  }
  // Signing out takes everything of yours off this browser, so first what your account doesn't have yet gets one more try.
  // Resolves with what would be lost ({ walks, others, photos, offline }) for Settings to ask about, or null once signed out.
  // asked: what that question named, once you've said it may go. If another tab has kept more since, it's asked again.
  async function leaveAccount(asked = { walks: [], others: 0, photos: 0 }) {
    if (step != null) keepEnded(walk, sessionNow(), "user"); // a walk that's on is kept as far as it's gone; Stay signed in goes on with it
    else keepLeftBehind("user", loadWalkSession(sessionKey) ?? ended); // the one another tab is on, too
    await new Promise(done => setTimeout(done)); // that record is in the profile before it's compared with the account
    const left = { ...await saved.unsaved(), photos: saved.photosOnlyHere().length, offline: navigator.onLine === false };
    // a change to a shared walk, or a comment, that was sent and never got there
    left.others += keptOf("walk", userId).length + ["talk", "share"].flatMap(kind => keptOf(kind, userId)).filter(([, words]) => words.items?.length).length;
    if (takesMore(left, asked)) return left;
    await onSignOut({ said: left.walks.length || left.others || left.photos ? "Signed out." : "Signed out. Your walks are in your account." });
    await saved.signedOut();
    return null;
  }
  // a page over the map and the sheet (Me, the Feed, Settings, Log a past walk): what it covers is inert, for the keyboard,
  // screen readers and the on-screen rule alike (review S-3)
  const overlay = showProfile || showFeed || showSettings || showLog || undefined;
  // photos kept in the account and not in this browser are fetched when something that shows them opens
  const showsPhotos = Boolean(showProfile || replayFor || shareFor);
  useEffect(() => { if (showsPhotos) void saved.photos?.open(); }, [showsPhotos, saved.accountReady]); // eslint-disable-line react-hooks/exhaustive-deps
  // the first-launch line's screen (screens spec §3.1): the list with no other status line up (what just happened goes
  // first), or a walk's page; never over a page, in Edit or directions, or while a walk is on or just done
  const listLineUp = linkWaiting || (walksStatus && walksStatus !== LOADING_WALKS) || (doneNote && !doneNote.profile);
  const usageScreen = overlay || walkPhase ? null : view === "detail" && walk ? `walk:${walk.id}` : view === "list" && !listLineUp ? "list" : null;
  // The browser's Back steps out one layer (a page like Profile, then the editor, then the walk) instead of leaving the
  // site, and an open walk is in the URL (?walk=id), so it can be bookmarked or reopened. Each layer opened pushes one
  // entry; closing a layer in the app pops ours, so Back never has stale entries to wade through. Mid-walk, Back keeps
  // the walk: it's ended with End, never by a stray gesture.
  const above = useLayers(); // sheets, photos, neighborhoods, settings pages… open over the page, the last one on top (app/layers.js)
  const pageLayers = (view !== "list" ? 1 : 0) + (view === "edit" ? 1 : 0) + (showProfile || showFeed || showLog || showSettings ? 1 : 0) + (showHowTo ? 1 : 0) + (replayFor ? 1 : 0);
  const layers = pageLayers + above.length;
  // L1: opened or started something else while a link waited for the account: the link is dropped, so it never takes over.
  const movedOn = layers > 0 || Boolean(placeProfile || picking || build || filters.query.trim());
  useEffect(() => {
    if (linkWaiting && movedOn) dropLink();
  }, [linkWaiting, movedOn]); // eslint-disable-line react-hooks/exhaustive-deps
  const replayOver = useRef(0); // how many of those layers the replay opened on top of: they wait until it closes
  if (!replayFor) replayOver.current = above.length;
  // How many entries of ours are under this page. The guest's are ours now: Back closes what they opened. After a reload they're all
  // still there, more than what opens again: the entry itself says how many.
  const pushedLayers = useRef(carried.layers ?? globalThis.history?.state?.layers ?? 0);
  const ignorePop = useRef(false);
  const closeTopLayer = useRef(null);
  const layerHref = useRef(null);
  const openWalkRef = useRef(null);
  openWalkRef.current = id => openWalk(id, false, null, window.history.state?.origin ?? "catalogue");
  // every entry the app writes: its own (routable), how the walk it shows was opened, for a reload or Forward (S3), and for a reload how deep it is and where the list was left
  const entryState = () => ({ routable: true, origin: walkOrigin.current, layers: pushedLayers.current, list: listPlace.current });
  /** One more entry. On an iPhone the one it covers lets the browser restore its scroll, or Safari has no picture of it under a finger
   *  that swipes back, only bare ground. The app still does it itself: the entry on top never lets the browser (onPop). */
  function pushEntry(href) {
    pushedLayers.current += 1;
    if (lifts()) window.history.scrollRestoration = "auto";
    window.history.pushState(entryState(), "", href);
    window.history.scrollRestoration = "manual";
  }
  closeTopLayer.current = () => {
    if (above.length && !(replayFor && above.length <= replayOver.current)) { above.at(-1).close(); return; }
    if (replayFor) { setReplayFor(null); return; } // the replay is on top of whatever opened it
    if (showHowTo) { setShowHowTo(false); return; }
    if (showProfile || showFeed || showLog || showSettings) { showPage(null); return; }
    if (view === "edit") { if (lobby) closeLobby(); else cancelEditing(); return; } // a shared walk is already saved, or on its way (sendLate)
    if (step != null) { // say why nothing closed: the walk is ended with End, never by Back
      pushEntry(layerHref.current);
      setLocationStatus(WALK_STILL_ON);
      return;
    }
    backToList();
  };
  useEffect(() => {
    window.history.scrollRestoration = "manual"; // the app puts every page back itself
    const onPop = event => {
      window.history.scrollRestoration = "manual"; // before Safari gets to it (pushEntry)
      heedSwipe(event);
      if (ignorePop.current) { // our own step back: the entry it lands on gets what's open now (after Save, your version: P3-5)
        ignorePop.current = false;
        if (layerHref.current && layerHref.current !== window.location.pathname + window.location.search + window.location.hash)
          window.history.replaceState(entryState(), "", layerHref.current);
        return;
      }
      const forwardTo = walkIdFromSearch(window.location.search);
      if (pushedLayers.current === 0) { // Forward, onto a walk we'd stepped out of: reopen it, on the entry that's already there
        if (forwardTo && openWalkRef.current) { pushedLayers.current = 1; if (!openWalkRef.current(forwardTo)) pushedLayers.current = 0; }
        return;
      }
      const ahead = (event.state?.layers ?? 0) - pushedLayers.current;
      if (ahead > 0) { ignorePop.current = true; window.history.go(-ahead); return; } // Forward, onto a sheet or an edit that's been closed: nothing opens again, so quietly back
      pushedLayers.current -= 1;
      closeTopLayer.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    const url = new URL(window.location.href);
    // only a catalogue walk's or your own walk's id is a link (?walk=); a suggestion or a friend's link walk has none
    if (view !== "list" && selectedWalkId && !/^(preview|share):/.test(selectedWalkId)) url.searchParams.set("walk", selectedWalkId);
    else url.searchParams.delete("walk");
    const href = url.pathname + url.search + url.hash;
    layerHref.current = href;
    const layers = pageLayers + openLayers(); // counted now: what closed in this render may have opened something in its place (Share, from the replay)
    if (layers > pushedLayers.current) {
      while (pushedLayers.current < layers) pushEntry(href);
    } else if (layers < pushedLayers.current) {
      if (!settled) return; // just loaded again: what was open is on its way back
      ignorePop.current = true; // closed in the app: drop our own entries, quietly
      window.history.go(layers - pushedLayers.current);
      pushedLayers.current = layers;
    } else if (linkHandled.current && href !== window.location.pathname + window.location.search + window.location.hash) { // a link's ?walk waits for its handler
      window.history.replaceState(entryState(), "", href); // another walk at the same depth
    }
  }, [layers, view, selectedWalkId, settled]);
  // Late sign-in (AuthGate): a guest's planner leaves what's open for the account's, which starts from it. Directions close
  // to the walk they came from (their route is still loading, or stale); a walk edited with friends is saved for the group.
  useEffect(() => {
    guestOpen.current = user ? {} : { ...nowOpen, openedAt, walk, owner: profile.owner, page: openPage, layers: pushedLayers.current,
      view: view === "directions" ? (dirFrom === "directions" ? "list" : dirFrom) : lobby ? "list" : view,
      run: walkRun.current, origin: walkOrigin.current, editOrigin: editOrigin.current, savedOuting, saving: savingOuting || building };
  });
  // The account's session ended by itself: the walk that's on goes on, and Sign in waits for its end (AuthGate).
  const walkUp = step != null || complete;
  useEffect(() => { walkOn.current = walkUp; return () => { walkOn.current = false; }; }, [walkUp, walkOn]);
  useEffect(() => { if (sessionEnded && !walkUp) onSessionOver(); }, [sessionEnded, walkUp]); // eslint-disable-line react-hooks/exhaustive-deps
  // The edit that's open, kept for this tab (a refresh comes back to it). One made with friends is saved for the group.
  useEffect(() => {
    const passing = /^(preview|share|draft):/.test(selectedWalkId ?? ""); // its page can't come back: Cancel goes to the list
    keepEdit(view !== "edit" || lobby ? null : { view, draftPlaces, draftTitle, editHistory, forkOf, editStart, savedOuting,
      ...(!passing && { editFrom, selectedWalkId }), editOrigin: editOrigin.current, owner: userId ?? profile.owner });
  }, [view, lobby, draftPlaces, draftTitle, editHistory]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tookOver) onLinkUsed(userId ?? "guest");
    if (carried.step != null || carried.ended) saveWalkSession(walkSessionKey(null), null); // the account's now, not the next guest's
    if (carried.saving) { carried.saving = false; void savePlan(); } // once: Strict Mode runs this twice
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <main className="app" data-walk={walkPhase ?? undefined} data-page={openPage ?? undefined}>
    {/* keyboard: the first Tab stop jumps past the map's controls to the walks */}
    <a className="skip-link" href="#sheet">Skip to the walks</a>
    {/* inert under Me, the Feed, Settings or Log (a page over it): screen readers and taps skip what it covers */}
    <div className="map-panel" inert={overlay}>
      {/* before the map, though it stands over it: by keyboard it's the first thing there, not the one after eighty pins */}
      {planning && PlacesSwitch && <PlacesSwitch layer={layer} onCloser={comeCloser}/>}
      {planning && layer.failed && <div className="places-layer"><div className="places-note" role="status"><span>The places didn’t load. <button type="button" className="inline-link" onClick={layer.retry}>Try again</button></span></div></div>}
      <MapBoundary key={mapFailed ? "fallback" : "google"} onFail={() => setMapFailed(true)}>
      <MapView onFail={() => setMapFailed(true)} walk={mapWalk} walks={mapWalks} selected={selected} onSelect={selectStop} location={trackLocation ? location : planning && start?.here ? start.point : null}
        cardFor={underCard ? onMap : null} picking={mapPicking} onMapClick={underCard ? () => closeCard.current?.() : undefined}
        onLocate={() => setFollowing(value => !value)}
        activeWalkId={view === "detail" ? selectedWalkId : view === "edit" ? draftWalk?.id ?? null : view === "past" ? selectedCompletion?.walkId ?? null : null} onOpenWalk={id => { const here = view === "detail" && id === selectedWalkId; if (underCard) { closeCard.current?.(!here); if (here) return; } openWalk(id); }} /* editing keeps a walk open, so the map frames the draft instead of jumping back to all of Boston */
        legSegments={view === "detail" ? legSegments : null} focusPath={view === "list" ? placeFocus?.path : view === "past" ? selectedCompletion?.path ?? null /* M2: where you walked */ : framed.current.path}
        focusOf={view === "detail" && walkLeg ? `${navKey} ${navFollow.index}` : anchors.length && (!placeFocus || placeFocus.plan) ? "plan" : null}
        marked={selectedPlace ?? markedPlace} anchors={anchors}
        stopNow={stopNow} doneStops={doneStops} skippedStops={step != null ? skipped : finishRecord?.skipped ?? NONE} popularIds={popularIds} favoriteIds={favoriteIds} completedIds={completedIds} screenPath={screenPath}
        onPlaceClick={openPlace} directions={directionsMap} justMade={view === "detail" ? justMade : null}
        spots={layer.spots} onSpot={openSpot} onView={layer.on ? layer.look : null} closer={closer}
        following={following} navCamera={navCamera} locationStatus={view === "directions" && dirState.status === "error" || hushed ? "" : locationNote} onLocationRetry={locationRetryable(locationStatus) ? retryLocation : null} />
      </MapBoundary>
      {!walkPhase && (view === "list" || view === "detail") && <MapKey/>}
      {view === "edit" && mapPicking && <div className="map-pick-note" role="status">
        <span>Tap a place on the map to add it to your walk.</span>
        <button type="button" onClick={() => { setMapPicking(false); expandSheet(); }}>Done</button>
      </div>}
      {navLeg && !navHidden && <NavBanner leg={navLeg} mode={navMode} entry={navEntry} steps={navList} index={navFollow.index}
        metersLeft={navFollow.metersLeft} onIndex={setNavIndex} onHide={() => setNavHidden(true)} nextBelow={Boolean(nextTurn)}
        onRetry={() => walkLeg ? ensureLeg(walkLeg.from, walkLeg.to, navMode) : loadDirections(dirTarget, dirMode, dirOrigin)}
        compass={compass} cue={navCue} buzz={compassOn ? buzzOn : null} onBuzz={toggleBuzz} lost={noFix}
        off={offRoute ? { state: rerouting, onNew: newDirections, onKeep: keepGoing } : null}
        here={hereLeg && nearHere ? { name: hereLeg.to.name, onArrive: walkLeg ? advance : arriveFromDirections, label: hereLabel(company) } : null}/>}
      {walkPhase === "arrived" && <ArrivalToast key={`${walk.id}:${step}`} text={`Arrived at ${walk.stops[step].name}`}
        onAction={() => { markSheet(); setArrived(false); }}/>}
      {discarded && view !== "edit" && <ArrivalToast key={`discarded:${discarded.at}`} text="Edits discarded" low
        onAction={() => { startEditing(discarded.places, discarded.title, discarded.heading); editOrigin.current = discarded.origin; setEditStart(discarded.start); }}/>}
      {resumable && !complete && !resumable.restored && <ArrivalToast key={`ended:${ended.at}`} text={lastReached ? `Walk ended at ${lastReached}` : "Walk ended before the first stop"}
        action="Resume" onAction={resumeWalk} low/>}
    </div>

    {/* Phones: transparent space over the map; scrolling the page pulls the sheet up over it. */}
    <div className="sheet-spacer" aria-hidden="true"><span ref={peekMark} className="sheet-peek-mark"/></div>

    <section id="sheet" tabIndex={-1} className="bottom-sheet" ref={sheet} inert={overlay || underCard} aria-label={view === "edit" ? "Edit walk" : undefined}
      aria-labelledby={view === "detail" || view === "past" ? "walk-title" : view === "list" ? "more-walks" : view === "directions" ? "directions-title" : undefined}
      onPointerDown={grab}>
      {walkPhase === "walking" || walkPhase === "arrived"
        ? <button type="button" className="sheet-handle" data-sheet-drag aria-expanded={!folded}
            aria-label={folded ? "Show the card" : "Show the map"} onClick={toggle}><span/></button>
        : <button type="button" className="sheet-handle" onClick={toggleSheet} aria-label="Expand or collapse the panel"><span/></button>}
      <UsageNotice screen={usageScreen} onDetails={() => { setUsageOpen(true); showPage("settings"); }}/>
      {view === "directions" && dirTarget
        ? <DirectionsPanel target={dirTarget} mode={dirMode} onMode={changeDirMode} state={dirState}
            focus={dirFocus} onFocus={index => { setDirFocus(index); collapseSheet(); }}
            onBack={closeDirections} onRetry={() => loadDirections(dirTarget, dirMode, dirOrigin)}
            arrive={toFirstStop ? { label: hereLabel(company), onArrive: arriveFromDirections, near: nearHere } : null}/>
        : view === "edit"
        ? <PlanEditor signedIn={signedIn} heading={forkOf?.heading ?? "New walk"} title={draftTitle} onTitle={setDraftTitle}
            places={draftPlaces} maxStops={maxStops} onMove={moveStop} onRemove={removeStop}
            lastChange={editHistory.at(-1)?.message ?? null} changed={changedStop} onUndo={undoEdit} onCancel={lobby ? () => closeLobby() : cancelEditing} onSave={lobby ? walkLobby : savePlan}
            nearby={draftNearby} catalogPlaces={suggestData.places} searchOurs={fromOurList ? ideasKit?.search : null} canSearchGoogle={googleMapsConfigured}
            onAddPlace={addPlace} onAddSearch={addFromSearch} onPickOnMap={() => { setMapPicking(true); collapseSheet(); }}
            unchanged={forkOf?.heading?.startsWith("Modifying") && draftPlaces.map(place => place.osm_id).join("|") === editStart?.ids && draftTitle === editStart?.title}
            lobbyMode={Boolean(lobby)} knownLegs={knownLegs}
            lobbySlot={lobby && <LobbyBar lobby={lobby} people={lobbyPeople} me={lobbyMe} now={clock} notice={lobbyNotice} onRetry={lobbyRetry ? () => void saveDraft(draftTitle, lobbyStops(draftPlaces).stops) : null}
              onInvite={userId ? () => setInviteOpen(true) : null} onLeave={leaveThisLobby} onRemove={removeFromThisLobby}
              talkSlot={socialOn && <TalkButton talk={talk} people={lobbyPeople} me={lobbyMe} onOpen={() => setTalkOpen(true)}/>}/>}
            onSuggest={socialOn && lobby && !canEditLobby ? () => setTalkOpen(true) : null}
            building={building} error={routeError} check={planCheck} fromMap={fromMap}
            savingOuting={savingOuting} saveFeedback={saveFeedback}/>
        : view === "past" && selectedCompletion
        ? <PastWalk completion={selectedCompletion} gone={walkIsGone(selectedCompletion.walkId, catalogIds)} onBack={backToList} onRemove={() => runDelete(deleteSelectedActivity)} deleteConfirm={deleteConfirm} replayWalk={replayWalk} onReplay={onReplay}/>
        : view === "detail" && walk
        ? <PlanDetail likes={likes} walkSession={walkRun.current?.activityId ?? null} walk={walk} eventNote={eventNote} runId={step != null ? walkRun.current?.activityId ?? null : null} when={walkWhen(walk, when)} now={clock} planDay={planDay} stats={stats} suggestData={suggestData} step={step} arrived={arrived} location={trackLocation ? location : null}
            complete={complete} selected={selected}
            shareUrl={sharedWalk(catalogWalks, walk.id) ? walkLink(window.location.origin, walk.id) : null}
            // someone's shared walk (by link or a friend's, also one kept over a reload): the heart keeps your own copy in
            // your walks, which stays if they stop sharing (N3)
            favorite={walk.shareId ? savedIds.has(savedId({ id: walk.shareId })) : favoriteIds.has(walk.id)}
            onFavorite={walk.shareId ? () => saveForLater(linkShare?.id === walk.shareId ? linkShare : friendShares.find(share => share.id === walk.shareId) ?? shareFromWalk(walk))
              : () => { if (!favoriteIds.has(walk.id)) trackWalk("saved", walk, { what: "favorite", where: "walk" }); keepOf(walk, old => ({ favorites: toggleFavorite(old.favorites, walk.id),
              removed: withTombstone(old.removed, `fav:${walk.id}`, (old.favorites ?? []).includes(walk.id)) })); }}
            // "Saved and next" is for walks you haven't taken (app/your-boston.jsx › ComingUp)
            savedWords={walk.shareId ? ["Saved to your walks."] : profile.completions.some(item => item.walkId === walk.id) ? ["Saved to your favorites."] : ["Saved", "It’s in Me, under Saved and next."]}
            firstSave={walk.shareId ? null : saved.neverSaved} screenPath={screenPath}
            onDirections={openDirections}
            onWithFriends={lobbyReady && userId && walk.stops.some(stop => stop.placeId) ? startLobby : null}
            onBack={backToList}
            onSelectStop={index => selectStop(index, window.scrollY)}
            onAdvance={advance}
            onEndWalk={endWalk} onFork={fork} company={company} firstWalk={firstWalk} record={finishRecord} endWords={photos => endPanel(walk, { step, arrived, skipped, photos })} madeHere={() => madeOn(walk, walkRun.current)}
            resume={resumable ? { until: untilWords(resumable.at + RESUME_MS, clock), onResume: resumeWalk } : null} skipped={skipped} onGoBack={goBackTo} skipNote={skipToast && walkPhase === "walking" ? { at: skipToast.at, name: walk.stops[skipToast.at].name } : null} onSkip={step != null && step < walk.stops.length - 1 ? skipStop : null}
            onShare={sharedWalk(catalogWalks, walk.id) ? () => shareWalk({ title: walk.title, url: walkLink(window.location.origin, walk.id) })
              // your own and suggested walks have no public link: share the stops as text
              : walk.category === "Logged excursion" ? null
              : () => shareWalk({ title: walk.title, text: `${{ i: "I’m walking", we: "We’re walking" }[voiceOf(company)] ?? "Walking"} ${walk.stops.map(stop => stop.name).join(" → ")} with ontheway` })}
            legs={legRows} travel={travel} onLegMode={setLegMode}
            onLegSteps={index => legs[index] && ensureLeg(legs[index].from, legs[index].to, modeOf(index))}
            calm={/* a turn coming up: no color cameo */ !navStep || !Number.isFinite(navFollow.metersLeft) || navFollow.metersLeft >= 80}
            onNextTurn={nextTurn} savedWhere={saved.whereIs(finishRecord?.id)} onRetrySave={saved.retrySave} keeping={keeping} onKeepPhotos={saved.keepPhotos} photoRemoval={photoRemoval} onSignInAgain={onSessionOver} navHidden={navHidden && Boolean(navLeg)} onShowNav={() => { setNavHidden(false); collapseSheet(); }}
            recordId={recordId} deleteConfirm={deleteConfirm}
            onDeleteActivity={selectedCompletionId ? () => runDelete(deleteSelectedActivity) : null}
            onDeleteWalk={!selectedCompletionId && profile.customWalks.some(item => item.id === walk.id) ? () => runDelete(deleteSelectedCustomWalk) : null}
            linkNote={linkNotice || null}
            walkedNote={tookWalk ? [`You walked this ${walkedOn(tookWalk.completedAt)}`, endedAs(tookWalk) ?? (Number.isFinite(tookWalk.miles) && `${tookWalk.miles} mi`)].filter(Boolean).join(" · ") : null}
            notices={<>
                {planNotice && <p className="plan-notice" role="status"><Icon name="check" size={16}/>{
                  signedIn && ["offline", "failed"].includes(saved.whereIs()) ? planNotice.replace("Walk saved.", hereForNow()) : planNotice}</p>}
                {shareButton}

                {walk.warnings?.length > 0 && <p className="route-warning">{walk.warnings.join(" ")}</p>}
            </>}
            onHowItWorks={() => setShowHowTo(true)}
            routing={step == null && !firstStopClosed && <button className="catalog-button directions-start" type="button" disabled={!googleMapsConfigured}
                onClick={() => openDirections({ name: walk.stops[0].name, point: walk.stops[0].point, placeId: walk.stops[0].placeId })}>
                <Icon name="walk" size={16}/><span><strong>Get directions</strong><small>to {walk.stops[0].name}</small></span>
              </button>}
            shareSlot={complete && shareButton} onReplay={onReplay} finishSeen={Boolean(carried.complete) && carried.finishId === finishId /* it was up already when you signed in */}
            milestone={complete ? finishMilestone : null} onSeeBoston={() => showPage("profile")}
            fromHere={complete && finishRecord?.walked?.length !== 0 ? walksFromHere((finishRecord?.walked?.at(-1) ?? walk.stops.at(-1))?.point, catalogWalks, { exclude: walk.id, done: completedIds, walked: walk.stops }) : []}
            onOpenWalk={id => openWalk(id, false, null, "from_here")}
            onAddToList={walk.id.startsWith("draft:") || walk.id.startsWith("preview:") ? null : () => setListSheetFor(walk.id)}
            inLists={listsWith(profile.lists, walk.id)}
            onPickDay={() => setDaySheetFor(walk.id)} plannedDay={(profile.plans ?? []).find(item => item.walkId === walk.id)?.day ?? null}
            // comparing is asked at most every third finished walk, so it never becomes the price of finishing one
            rankSlot={complete && !endedEarly(finishRecord) && !profile.ranking.includes(walk.id) && (profile.ranking.length < 2 || profile.completions.length % 3 === 0) && <RankPrompt newId={walk.id} ranking={profile.ranking}
              titleOf={id => allWalks.find(item => item.id === id)?.title ?? profile.completions.find(c => c.walkId === id)?.title ?? id}
              onDone={ranking => updateProfile({ ranking, rankedAt: new Date().toISOString() })}/>}/>
        : <RouteList walks={availableWalks} selectedId={selectedWalkId} status={walksStatus === LOADING_WALKS ? walksStatus : ""} linkLine={linkWaiting ? "Opening your walk link…" : walksStatus === LOADING_WALKS ? "" : walksStatus} onOpen={openWalk} notice={doneNote && !doneNote.profile ? doneNote : null}
            places={placeResults} placesLoading={asksGoogle && placeSearch.query !== filters.query} onPickPlace={pickPlace}
            favoriteIds={favoriteIds} picking={picking} holdPhotos={choosing === "held"}
            whatNow={<WhatNow quiet={choosing === "held"} next={nextWalks} onOpenNext={id => openWalk(id, false, null, "today")} picks={start ? [] : rightNow /* a start is a plan: its walks lead */} onOpenPick={id => openWalk(id, false, null, "discover")}
              onHidePick={id => updateProfile(old => ({ taste: { ...emptyTaste, ...old.taste, notFor: [...new Set([...(old.taste?.notFor ?? []), id])] },
                removed: withTombstone(old.removed, `notfor:${id}`, false) }))} locating={startLocating} locationOff={locationOff} company={company} onCompany={chooseCompany}
              problem={locationOff ? "Location isn’t available, so pick where you are instead." : !start && startError}
              onNearMe={startFromLocation} onPickPlace={beginPicking}
              forYou={recommenderOn && !start && catalogWalks.length > 0 ? { saved: likes, open: Boolean(choosing), onToggle: () => setChoosing(was => was ? null : "held"), onPast: () => setChoosing(was => was && "past"),
                onPick: picked => { saveLikes({ ...cleanPreferences(profile.preferences), likes: picked }); setAnswerDue({ at: ".right-now" }); } } : null}/>}
            startSlot={<StartHere start={start} aim={aim && { ...aim, tight: Date.parse(aim.event.startsAt) - aim.buffer * 60_000 - clock < 45 * 60_000, onBuffer: buffer => setToward({ ...aim, buffer }) }} looking={looking} gathering={gathering} onRetry={unreached ? () => askForList(fromOurList) : null} error={startError} routes={startRoutes} lead={fit ? afterEvent && afterWord(afterEvent) : afterEvent
              ? [afterWord(afterEvent), whatNowLine(startRoutes[0], company)].filter(Boolean).join(": ") : whatNowLine(startRoutes[0], company)}
              note={afterEvent && lateNight(startWhen) ? (startRoutes.length ? "Most places are closed by then. Here’s what’s open late." : "Most places are closed by then.") : null}
              fit={fit && { ...fit, today, saved: likes, busy: wanted !== asked, onToday: change => setToday(old => ({ ...old, ...change })), onSwap: swapAnchor, onLikes: () => setLikesOpen(true) }}
              onClear={() => { beginAt(null); document.getElementById("what-now-title")?.focus({ preventScroll: true }); }} onPick={planFromStart} building={suggesting} buildError={buildError}
              company={company} onCompany={chooseCompany} popular={catalogWalks.filter(item => popularIds.has(item.id)).slice(0, 3)} onOpenWalk={id => openWalk(id, false, null, "suggestion")}
              next={next} nextMin={nextMin} onAddNext={aim ? null : () => beginPicking("next")} onRemoveNext={() => setNext(null)} thirds={thirds}
              onStartTwo={() => planFromStart({ stops: [next] }, undefined, "made")} build={build} onBuild={buildFromHere} fromMap={fromMap} onPickOnMap={planning ? lookAround : null}
              surface={aim ? "before_event" : afterEvent ? "after_event" : start?.placeId ? "pick_a_place" : "near_me"}/>}
            availability={availability} companyNote={[{ date: "date walks first", friends: "group walks first", solo: "solo walks first", family: "family walks first" }[company], cleanPreferences(listLikes).likes.length > 0 && (company ? "then what you like" : "what you like first")].filter(Boolean).join(", ")}
            filtered={anyActive(filters) || openNow} onClear={() => { setFilters(emptyFilters); setOpenNow(false); }}
            query={filters.query.trim()} filterCount={anyActive({ ...filters, query: "" }) ? 1 : 0}
            suggestions={[...catalogWalks.filter(item => popularIds.has(item.id)), ...catalogWalks].filter((item, i, all) => all.indexOf(item) === i).slice(0, 3)}
            hiddenByFilters={hiddenByFilters} onShowHidden={() => { setFilters(f => ({ ...emptyFilters, query: f.query })); setOpenNow(false); }}
            filterBar={<RouteFilters filters={filters} onChange={setFilters} counts={counts} optionCounts={panelCounts} resultCount={availableWalks.length} onExpand={expandSheet}
              recents={recents}
              onRemoveRecent={query => setRecents(list => saveRecent(removeRecent(list, query)))} onClearRecents={() => setRecents(saveRecent([]))}
              placeholder={picking === "next" ? `Where are you going after ${start?.placeId ? start.name : "here"}?` : picking ? "Where are you now?" : "Walks, places"} onLeave={() => setPicking(false)}
              beside={<FavoritesChip on={listTab === "favorites"} count={favoriteIds.size}
                onToggle={() => setListTab(tab => tab === "favorites" ? "all" : "favorites")}/>}/>}
            tab={friendsScope ? "friends" : listTab} onExplorePublic={() => setScope("public")}
            scopeBar={social.friends.length > 0 && <div className="scope-switch" role="group" aria-label="Whose walks">
              {[["public", "Public"], ["friends", "Friends"]].map(([value, label]) =>
                <button key={value} type="button" aria-pressed={scope === value} onClick={() => setScope(value)}>{label}</button>)}
            </div>}
            planDay={planDay}
            friendsSlot={lobbyReady && !friendsScope && <WithFriends joined={myLobbies.joined.filter(row => !walkedLobbyIds.has(row.id))} invited={myLobbies.invited} notice={friendsNotice}
              onOpen={openFresh} onAccept={row => answerInvite(row, true)} onDecline={row => answerInvite(row, false)} busyId={lobbyBusy}
              me={lobbyMe} unread={lobbyUnread} onDelete={deleteLobbyFromList} onWalked={markLobbyWalked}
              undo={friendsUndo && { text: friendsUndo.text, onUndo: undoLobbyWalked }}/>}
            daySlot={!friendsScope && <>
              <DayPlan planDay={planDay} minutes={planMinutes} onMinutes={setPlanMinutes} note={hoursNote(planDay, clock)}/>
              {eventsOn && (planDay || eventsOnDay(dayEvents, planDays(clock)[0].key).length > 0) &&
                <EventsSection events={dayEvents} dayKey={planDay ?? planDays(clock)[0].key} now={clock} onPlanAround={planAround} onPlanBefore={eventPlansOn ? planTowards : null}
                  onAdd={event => updateProfile(old => ({ myEvents: [...old.myEvents, event], removed: withTombstone(old.removed, event.id, false) }))}
                  onRemove={id => updateProfile(old => ({ myEvents: old.myEvents.filter(event => event.id !== id), removed: withTombstone(old.removed, id, true) }))}
                  places={suggestData.places} canSearchGoogle={googleMapsConfigured} account={Boolean(userId)}/>}
            </>}
            listControl={<div className="list-controls">
              {!friendsScope && <DayPicker days={planDays(clock)} planDay={planDay} onDay={setPlanDay}/>}
              <OpenNowChip on={openNow} later={Boolean(planDay)} onToggle={() => setOpenNow(on => !on)}/>
            </div>}/>}
    </section>
    {showHowTo && (showSettings || walk) && <HowItWorks hasFinds={showSettings || findsForWalk(FINDS, walk).length > 0} walking={step != null} canStart={!showSettings}
      onStart={() => { setShowHowTo(false); advance(); }} onClose={() => setShowHowTo(false)}/>}
    {placeProfile && <PlaceProfile place={placeProfile} SpotFacts={layer.kit?.SpotFacts} closer={closeCard} onLeave={leavePlace} onClose={closePlace}
      addLabel={placeProfile.spot && addLabelFor(cardId) === "Add to walk" ? "Add stop" : addLabelFor(cardId)} onStart={view === "list" && !placeProfile.spot ? place => { setShowFeed(false); startFromPlace(place); } : undefined}
      fit={placeProfile.spot && planning ? fitOf(placeProfile.spot) : null} editing={view === "edit" || Boolean(placeProfile.spot)} onOpenWalk={id => { setShowFeed(false); openWalk(id); }}
      onWalks={catalogWalks.filter(item => item.stops.some(stop => stop.placeId === cardId)).map(item => ({ id: item.id, title: item.title }))}
      onDirections={place => { setShowFeed(false); setTalkOpen(false); openDirections({ name: place.name, point: place.point, placeId: cardId }); }}
      onAdd={placeProfile.onWalk ? undefined : placeProfile.spot ? () => addPlace(asPlace(placeProfile.spot), afterStop) : place => { setShowFeed(false); addPlace({
        osm_id: `google:${cardId}`, placeId: cardId, name: place.name,
        latitude: place.point?.[0], longitude: place.point?.[1], address: place.address ?? "",
        tags: { description: place.summary ?? "" }, primaryType: place.primaryType,
      }); }}/>}
    {listSheetFor && allWalks.some(item => item.id === listSheetFor) && <ListSheet walk={allWalks.find(item => item.id === listSheetFor)}
      lists={profile.lists ?? []} onClose={() => setListSheetFor(null)}
      onToggle={listId => updateProfile(old => ({ lists: toggleInList(old.lists, listId, listSheetFor) }))}
      onCreate={name => updateProfile(old => { // a new list starts with this walk in it (an existing name just gets the walk)
        const made = addList(old.lists, name);
        if (!made.id) return {};
        const has = made.lists.find(list => list.id === made.id).walkIds.includes(listSheetFor);
        return { lists: has ? made.lists : toggleInList(made.lists, made.id, listSheetFor) };
      })}/>}
    {likesOpen && <LikesPage saved={profile.preferences} signedIn={signedIn} onChange={saveLikes} onClose={() => { setLikesOpen(false); setChoosing(null); }}/>}
    {daySheetFor && allWalks.some(item => item.id === daySheetFor) && <WalkDaySheet walk={allWalks.find(item => item.id === daySheetFor)}
      plan={(profile.plans ?? []).find(item => item.walkId === daySheetFor) ?? null} company={company}
      onSave={plan => {
        if (plan.day) trackWalk("plan_saved", allWalks.find(item => item.id === plan.walkId),
          { days_ahead: Math.round((Date.parse(plan.day) - Date.parse(bostonDayKey(new Date()))) / 86_400_000) });
        keepOf(allWalks.find(item => item.id === plan.walkId), old => ({ plans: withPlan(upcoming(old.plans), plan), removed: withTombstone(old.removed, `plan:${plan.walkId}`, false) }));
      }}
      onRemove={walkId => keepOf(allWalks.find(item => item.id === walkId), old => ({ plans: withoutPlan(old.plans, walkId), removed: withTombstone(old.removed, `plan:${walkId}`, true) }))}
      onClose={() => setDaySheetFor(null)}/>}
    {showProfile && <MePage keeping={keeping} photoRemoval={photoRemoval} profile={{ ...profile, name: displayName }} walks={allWalks} onClose={closeProfile}
      avatarPath={userId ? accountAvatarPath : profile.avatarPath ?? null}
      avatarUrl={userId ? accountAvatarUrl : presetAvatarSource(profile.avatarPath)} canUploadAvatar={Boolean(userId)}
      onSaveProfile={saveProfileSettings} nameLoading={nameLoading} nameError={nameError}
      signedIn={Boolean(onSignOut)} settled={saved.settled()} onExitGuest={onExitGuest} savingOuting={savingOuting}
      onOpenWalk={(id, completionId) => { const opened = openWalk(id, false, completionId, "saved"); if (opened) returnTo.current = "profile"; return opened; }}
      notice={doneNote?.profile ? doneNote : null} onSample={data => updateProfile(data)} onChange={updateProfile} onReplay={setReplayFor}
      onListToggle={(listId, walkId) => updateProfile(old => ({ lists: toggleInList(old.lists, listId, walkId) }))}
      onDeleteList={listId => updateProfile(old => ({ lists: removeList(old.lists, listId), removed: withTombstone(old.removed, listId, true) }))}
      onLogPast={() => showPage("log")} sharedAs={social.status === "ready" ? id => social.myShares.has(id) ? social.myAudiences.get(social.myShares.get(id)) ?? "friends" : null : null}/>}
    {showSettings && <SettingsPage usageOpen={usageOpen} notice={historyNote} client={client} email={user?.email} signedIn={Boolean(onSignOut)} profile={profile} walks={allWalks} onClose={closeSettings}
      theme={themeChoice} onTheme={setThemeChoice} motion={motionChoice} onMotion={setMotionChoice}
      onSignOut={onSignOut ? leaveAccount : null} photosHere={saved.photosOnlyHere} keeping={keeping} onKeepPhotos={saved.keepPhotos} onExitGuest={onExitGuest} savingOuting={savingOuting}
      sharedCount={social.status === "ready" ? social.myShares.size : null} onOpenFeed={() => showPage("feed")} onChangedPeople={social.reload}
      savedWhere={!hasHistory(profile) && historySynced ? "synced" : saved.whereIs()} onRetrySave={saved.retrySave} onHowItWorks={() => setShowHowTo(true)} buzzOn={buzzOn} onBuzz={toggleBuzz}
      onLikes={recommenderOn ? saveLikes : null} learned={recommenderOn ? learned : null}
      onForgetTaste={category => updateProfile(old => ({ taste: { ...emptyTaste, ...old.taste, off: [...new Set([...(old.taste?.off ?? []), category])] },
        removed: withTombstone(old.removed, `taste:${category}`, false) }))}
      onUnhideAll={() => updateProfile(old => ({ taste: { ...emptyTaste, ...old.taste, notFor: [] },
        removed: [...(old.removed ?? []), ...(old.taste?.notFor ?? []).map(id => `notfor:${id}`)] }))}
      onDownload={async () => {
        const json = await exportHistory(signedIn ? client : null, userId, saved.kept);
        const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([json], { type: "application/json" })), download: "ontheway-walks.json" });
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 4000);
      }}
      onDeleteAccount={socialOn && signedIn ? async () => {
        await saved.withPhotosStill(() => deleteAccount(client, userId));
        try { await onSignOut(); } finally { await saved.signedOut(); } // this browser's copy, photos and all
      } : null}
      onDeleteHistory={async () => {
        const scope = signedIn ? "account" : "browser";   // as history_delete_opened's, from the same source (review W-4)
        try { await deleteAll(); analytics.track("history_deleted", { scope }); } catch (error) {   // no counts (decision 5)
          analytics.track("history_delete_failed", { scope, kind: navigator.onLine === false ? "offline" : "failed" });
          throw error;
        }
      }}/>}
    {showFeed && <FeedPage client={client} me={userId} social={social} guest={!signedIn} onClose={closeFeed}
      onSignIn={onExitGuest ?? null} onWalkThis={walkThis} savedIds={savedIds} onSave={saveForLater}
      picks={routablePicks(catalogWalks, { done: completedIds })} onOpenWalk={id => openWalk(id, false, null, "feed")}
      onPlace={stop => setPlaceProfile({ placeId: stop.placeId, fallback: { name: stop.name, point: stop.point, address: "" } })}
      onReplay={(share, photo) => setReplayFor({ share, photo })}/>}
    {inviteOpen && lobby && <InviteSheet client={client} lobby={lobby} people={lobbyPeople} friends={friendList}
      isOwner={lobby.owner === lobbyMe} onClose={() => setInviteOpen(false)}
      onEditing={socialOn ? async (person, allowed) => { await setEditing(client, lobby.id, person.user_id, allowed); reloadPeople(); } : null}/>}
    {talkOpen && lobby && <WalkTalk client={client} talk={talk} lobby={lobby} stops={draftPlaces} people={lobbyPeople} me={lobbyMe} canEdit={canEditLobby}
      search={{ nearby: draftNearby, places: suggestData.places, canSearchGoogle: googleMapsConfigured, resolve: placeToSuggest }}
      beforeDecide={flushLobby} onBlock={signedIn ? blockFromTalk : null} onDecide={row => {
        const before = lobbyRef.current;
        if (row.id !== before?.id || !(Number(row.version) > Number(before.version))) return;
        takeIn(row);
        // whoever adds the place renames the walk, so two phones never both do
        const { title, stops } = draftRef.current;
        putDraft({ title: nameAfter(title, [placesFromLobby(before)], placesFromLobby(row)), stops });
      }}
      onPlace={place => setPlaceProfile({ placeId: place.placeId, fallback: { name: place.name, point: place.point, address: "" } })} onClose={() => setTalkOpen(false)}/>}
    {joinToken && <JoinSheet client={client} token={joinToken} session={lobbySession} onClose={() => setJoinToken(null)}
      onJoined={openLobby}/>}
    {saved.claim && step == null && <ClaimStep claim={saved.claim} onAdded={text => setDoneNote({ text, profile: null })}/>}
    {shareFor && (() => {
      const sharedId = social.myShares.get(shareFor.completion.id) ?? null;
      return <ShareSheet client={client} me={userId} walk={shareFor.walk} completion={shareFor.completion}
        sharedId={sharedId} sharedPhoto={sharedId ? social.myPhotos.get(sharedId) ?? null : null} sharedAs={social.myAudiences.get(sharedId) ?? null}
        sharedCaption={social.myCaptions.get(sharedId) ?? null} community={social.community} username={social.username}
        onClose={() => setShareFor(null)}
        onShared={(id, photoPath, audience, caption) => social.setState(old => {
          const myShares = new Map(old.myShares), myPhotos = new Map(old.myPhotos), myAudiences = new Map(old.myAudiences), myCaptions = new Map(old.myCaptions);
          if (id) { myShares.set(shareFor.completion.id, id); myPhotos.set(id, photoPath ?? null); myAudiences.set(id, audience); myCaptions.set(id, caption?.trim() || null); }
          else { const gone = myShares.get(shareFor.completion.id); for (const map of [myPhotos, myAudiences, myCaptions]) map.delete(gone); myShares.delete(shareFor.completion.id); }
          return { ...old, myShares, myPhotos, myAudiences, myCaptions };
        })}/>;
    })()}
    {replayFor?.share && (() => {
      // a friend's walk: only what they shared (lib/replay.mjs storyFromShare); nothing of yours goes in, no Share, no postcard
      const { share, photo } = replayFor;
      return <ReplayBoundary key={`share:${share.id}`} onFail={() => { setReplayFor(null); setReplayTry(n => n + 1); }}><Suspense fallback={null}>
        <Replay share={share} sharePhoto={photo} sharedOn={share.byLink ? "Shared with you" : `${sharerName(share)} · ${sharedDay(share.shared_on)}`}
          onClose={() => setReplayFor(null)} onWalkThis={() => { setReplayFor(null); walkThis(share); }}/></Suspense></ReplayBoundary>;
    })()}
    {typeof replayFor === "string" && (() => {
      const completion = profile.completions.find(item => item.id === replayFor);
      if (!completion) return null;
      const replayOf = allWalks.find(item => item.id === completion.walkId) ?? null;
      return <ReplayBoundary key={replayFor} onFail={() => { setReplayFor(null); setReplayTry(n => n + 1); }}><Suspense fallback={null}><Replay completion={completion} walk={replayOf} completions={profile.completions} walks={allWalks}
        neighborhoods={walkedAreas(profile.completions, allWalks).length} onClose={() => setReplayFor(null)}
        // Share hands over to the share sheet (who sees it is chosen there, as from the finish card)
        onShare={social.status === "ready" && replayOf ? () => { setReplayFor(null); setShareFor({ walk: replayOf, completion }); } : null}/></Suspense></ReplayBoundary>;
    })()}
    <div hidden={!showLog}>{logOpened.current && <LogPage visible={showLog} sharedRoutes={sharedRoutes} onLog={logPreviousExcursion}
      onClose={() => showPage("profile")}/>}</div>
    <nav ref={tabBar} className="bottom-nav" aria-label="Primary navigation" inert={underCard} onPointerCancel={untouch}
      onPointerDown={event => { if (!event.isPrimary || event.button) return; untouch(); tabAt(event)?.setAttribute("data-touched", ""); }}
      onPointerUp={event => { if (tabAt(event)?.hasAttribute("data-touched")) noClick.current = setTimeout(untouch, 400); else untouch(); }}>
      <button type="button" className="bottom-nav-button" aria-current={!showProfile && !showLog && !showFeed && !showSettings ? "page" : undefined}
        onClick={openMapScreen}>
        <HugeiconsIcon icon={MapIcon} size={22}/><span className="bottom-nav-label">Map</span>
      </button>
      {/* Map | Feed | Me | Settings. Starting a walk lives on Map; logging a past one lives in Me, beside your journeys. */}
      {feedOn && <button type="button" className="bottom-nav-button" aria-current={showFeed ? "page" : undefined}
          aria-label={friendRequests > 0 ? `Feed, ${friendRequests} friend ${friendRequests === 1 ? "request" : "requests"} waiting` : undefined}
          onClick={() => { if (!showFeed) analytics.track("feed_opened"); showPage("feed"); }}>
          <HugeiconsIcon icon={UserGroupIcon} size={22}/><span className="bottom-nav-label">Feed</span>
          {friendRequests > 0 && <span className="nav-count" aria-hidden="true">{friendRequests > 9 ? "9+" : friendRequests}</span>}
        </button>}
      <button type="button" className="bottom-nav-button" aria-current={showProfile || showLog ? "page" : undefined}
        onClick={() => showPage("profile")}>
        <HugeiconsIcon icon={UserIcon} size={22}/><span className="bottom-nav-label">Me</span>
      </button>
      <button type="button" className="bottom-nav-button" aria-current={showSettings ? "page" : undefined}
        onClick={() => showPage("settings")}>
        <HugeiconsIcon icon={Settings02Icon} size={22}/><span className="bottom-nav-label">Settings</span>
      </button>
    </nav>
    {process.env.NODE_ENV !== "production" && <ApiMonitor/>}
  </main>;
}
