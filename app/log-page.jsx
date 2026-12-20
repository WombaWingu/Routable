"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadGoogleMaps } from "../lib/google-maps.mjs";
import { distanceLabel, fetchDirections, minutesLabel } from "../lib/directions.mjs";
import { getLocationOnce, watchUserLocation } from "../lib/location.mjs";
import { endPlaceSearchSession, googlePlaceSuggestions, MIN_GOOGLE_CHARS } from "../lib/place-search.mjs";
import { fetchPlaceProfile } from "../lib/place-profile.mjs";
import { GoogleBostonMap } from "./google-boston-map";
import { TRAVEL_MODES } from "./directions-panel";
import { Icon } from "./icons";
import { ConfirmStep } from "./confirm-step";
import { matchSharedRoute } from "../lib/popular.mjs";
import { addActiveExcursionStop, loadActiveExcursionStopIds, loggedExcursionDatabaseReady, peopleDraft, refusedPhotosMessage, saveLoggedExcursion, startActiveExcursion, updateActiveExcursion, usablePhoto } from "../lib/log-excursion.mjs";
import { friendlyError } from "../lib/friendly-error.mjs";

const BUILDER_ROUTE_IDS = new Set(["log-builder"]);
const EMPTY_ROUTE = { status: "idle", path: [] };
const EMPTY_WALK = { id: "active-excursion", stops: [], path: [] };
const NO_WALKS = [];
const noop = () => {};
const todayValue = () => {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
};

function PlaceField({ fieldId, location, number, onChange }) {
  const [search, setSearch] = useState({ results: [], loading: false, error: "" });

  useEffect(() => {
    const query = location.label.trim();
    if (location.point || query.length < MIN_GOOGLE_CHARS) {
      setSearch({ results: [], loading: false, error: "" });
      return;
    }
    let stale = false;
    setSearch(old => ({ ...old, loading: true, error: "" }));
    const timer = setTimeout(() => {
      googlePlaceSuggestions(query)
        .then(results => { if (!stale) setSearch({ results, loading: false, error: "" }); })
        .catch(() => { if (!stale) setSearch({ results: [], loading: false, error: "Couldn’t search places." }); });
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [location.label, location.point]);

  async function choosePlace(result) {
    setSearch({ results: [], loading: true, error: "" });
    try {
      const place = await fetchPlaceProfile(result.placeId);
      if (!place.point) throw new Error("This place has no map location.");
      endPlaceSearchSession();
      onChange({ label: place.name, address: place.address, point: place.point, placeId: place.placeId });
      setSearch({ results: [], loading: false, error: "" });
    } catch (error) {
      setSearch({ results: [], loading: false, error: friendlyError(error, "Couldn’t load that place. Try again.") });
    }
  }

  const listId = `${fieldId}-results`;
  return <div className="log-place-search">
    <input id={fieldId} type="text" value={location.label}
      onChange={event => onChange({ label: event.target.value, address: "", point: null, placeId: null })}
      placeholder="Search for a real place or address" autoComplete="off"
      aria-expanded={search.results.length > 0} aria-controls={listId}/>
    {search.loading && <span className="log-place-search-status" role="status">Searching places…</span>}
    {search.error && <span className="log-place-search-status error" role="status">{search.error}</span>}
    {search.results.length > 0 && <ul id={listId} className="log-place-results">
      {search.results.map(result => <li key={result.placeId}>
        <button type="button" onClick={() => choosePlace(result)}>
          <strong>{result.name}</strong>
          {result.detail && <span>{result.detail}</span>}
        </button>
      </li>)}
    </ul>}
    {location.point && <span className="log-place-selected">✓ Stop {number} set</span>}
  </div>;
}

function RouteBuilderMap({ locationNumber, locations, current, route, onPick, mapFailed: failedAbove, onMapFail }) {
  // Google Maps unavailable: the empty box hides and the form points to search (the parent also drops "Pick on the map")
  const [failedHere, setFailedHere] = useState(false);
  const mapFailed = failedAbove ?? failedHere;
  const selected = locations.filter(location => location.point);
  const stops = selected.map((location, index) => ({
    id: location.placeId ? `google:${location.placeId}` : `log-stop:${index}`,
    placeId: location.placeId,
    name: location.label,
    address: location.address,
    point: location.point,
  }));
  const walk = { id: "log-builder", title: "Excursion route", path: route.path, stops };
  const walks = route.path.length ? [walk] : [];
  const focusPath = route.path.length ? route.path : selected.map(location => location.point);

  async function pickPlace(placeId, fallback = {}) {
    try {
      const place = await fetchPlaceProfile(placeId);
      if (!place.point) return;
      onPick({ label: place.name, address: place.address, point: place.point, placeId: place.placeId });
    } catch {
      if (fallback.point) onPick({ label: fallback.name || "Selected place", address: "", point: fallback.point, placeId });
    }
  }

  async function pickMapPoint(point) {
    onPick({ point, label: "Dropped pin", address: "", placeId: null });
    try {
      const maps = await loadGoogleMaps();
      const geocoder = new maps.Geocoder();
      geocoder.geocode({ location: { lat: point[0], lng: point[1] } }, results => {
        if (!results?.[0]) return;
        const result = results[0];
        onPick({
          point,
          label: result.formatted_address || "Dropped pin",
          address: result.formatted_address || "",
          placeId: result.place_id || null,
        });
      });
    } catch {}
  }

  const status = mapFailed ? "The map isn’t available right now. Search for each stop instead."
    : !current ? (route.path.length ? `${distanceLabel(route.meters)} · ${minutesLabel(route.minutes)}. Tap “Pick on the map” under a stop to change it.` : "")
    : current.point ? `Tap another place to change stop ${locationNumber}.`
    : `Tap a place’s icon, or anywhere on the map, to choose stop ${locationNumber}.`;
  // the route's result, separate from what a tap does next
  const routeLine = route.status === "building" ? "Building the walk’s route…"
    : route.status === "ready" && route.path.length && current ? `${distanceLabel(route.meters)} · ${minutesLabel(route.minutes)}` : "";

  return <>
    <div className="log-start-map" hidden={mapFailed}>
      <GoogleBostonMap onFail={() => { setFailedHere(true); onMapFail?.(); }} walk={walk} walks={walks} selected={null} onSelect={noop} activeWalkId={null}
        onOpenWalk={noop} focusPath={focusPath} popularIds={BUILDER_ROUTE_IDS}
        onPlaceClick={pickPlace} onMapClick={pickMapPoint} showTransitToggle={false} googlePlaceIcons/>
    </div>
    <p className="log-map-status" role="status">{[routeLine, status].filter(Boolean).join(". ")}</p>
  </>;
}

function ExcursionStopPicker({ fieldId, label, stop, number, onChange }) {
  return <>
    <label htmlFor={fieldId}>{label}</label>
    <PlaceField fieldId={fieldId} location={stop} number={number} onChange={onChange}/>
    <p className="log-map-prompt">Or pick stop {number} on the map</p>
    {stop.point && !stop.placeId &&
      <p className="log-map-status">Choose a searchable place or address to save this stop.</p>}
    <RouteBuilderMap locationNumber={number} locations={[stop]} current={stop} route={EMPTY_ROUTE} onPick={onChange}/>
  </>;
}

function travelPrice(mode, fare) {
  if (mode === "WALKING" || mode === "BICYCLING") return 0;
  const dollars = /^(?:US)?\$\s*(\d+(?:\.\d{1,2})?)$/i.exec(fare?.trim() ?? "");
  return dollars ? Number(dollars[1]) : null;
}

function suggestedMode(quotes) {
  const knownPrices = quotes.filter(quote => quote.price !== null);
  const ranked = knownPrices.length ? knownPrices : quotes;
  // Trade up to five extra minutes for each dollar saved.
  return [...ranked].sort((a, b) =>
    (a.minutes + (a.price ?? 0) * 5) - (b.minutes + (b.price ?? 0) * 5))[0]?.mode;
}

function NewExcursionForm({ onBack, onBegin, initialDraft }) {
  const [name, setName] = useState(initialDraft?.name ?? "");
  const [firstStop, setFirstStop] = useState(initialDraft?.firstStop ?? { label: "", address: "", point: null, placeId: null });
  const [mode, setMode] = useState(initialDraft?.mode ?? "WALKING");
  const [comparison, setComparison] = useState(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const startId = useRef(null);
  const destination = firstStop.point;
  const current = comparison?.destination === destination ? comparison : null;

  useEffect(() => {
    if (!destination) return;
    let active = true;
    async function compareModes() {
      try {
        const origin = await getLocationOnce();
        if (!active) return;
        const results = await Promise.allSettled(TRAVEL_MODES.map(async ([mode]) => {
          const route = await fetchDirections(origin, destination, mode);
          return { ...route, mode, price: travelPrice(mode, route.fare) };
        }));
        if (!active) return;
        const quotes = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
        setComparison({ destination, origin, quotes, error: quotes.length ? "" : "Travel estimates are unavailable." });
      } catch (error) {
        if (active) setComparison({ destination, quotes: [], error: friendlyError(error, "Couldn’t compare ways to get there.") });
      }
    }
    compareModes();
    return () => { active = false; };
  }, [destination]);

  const recommended = suggestedMode(current?.quotes ?? []);

  async function begin() {
    if (starting || !name.trim() || !firstStop.point) return;
    setStarting(true);
    setStartError("");
    const activityId = startId.current ??= crypto.randomUUID();
    const startedAt = new Date().toISOString();
    const origin = current?.origin;
    const trip = current?.quotes.find(quote => quote.mode === mode);
    const excursion = { activityId, startedAt, name: name.trim(), firstStop, mode, origin, trip };
    try {
      await startActiveExcursion(excursion);
      onBegin(excursion);
    } catch (error) {
      setStartError(friendlyError(error, "Couldn’t start the walk. Check your connection and try again."));
    } finally {
      setStarting(false);
    }
  }

  return <section className="log-form-page" aria-labelledby="new-excursion-title">
    <button type="button" className="log-form-back" disabled={starting} onClick={onBack} aria-label="Back to log options">← Back</button>
    <div className="log-form-content">
      <div className="log-form-section">
        <label id="new-excursion-title" htmlFor="new-excursion-name">Name your walk</label>
        <input id="new-excursion-name" type="text" value={name} onChange={event => setName(event.target.value)}
          placeholder="Example: Saturday in the North End" autoComplete="off"/>
      </div>
      <div className="log-form-section log-location-section">
        <ExcursionStopPicker fieldId="new-excursion-first-stop" label="First stop"
          stop={firstStop} number={1} onChange={setFirstStop}/>
      </div>
      <div className="log-transport-choice">
        <span>Getting there</span>
        <div className="travel-modes" role="group" aria-label="Getting there">
          {TRAVEL_MODES.map(([value, label, icon]) => {
            const quote = current?.quotes.find(item => item.mode === value);
            return <button key={value} type="button" aria-pressed={mode === value}
              onClick={() => setMode(value)}>
              <Icon name={icon} size={15}/>{label}
              {value === recommended && <span className="excursion-recommended" aria-label="Recommended" title="Recommended"/>}
              {quote && <small>{minutesLabel(quote.minutes)} · {quote.price === 0 ? "Free" : quote.fare || "Price unknown"}</small>}
            </button>;
          })}
        </div>
        {destination && !current && <p className="log-map-status" role="status">Comparing travel times and prices…</p>}
        {current?.error && <p className="log-map-status error" role="status">{current.error}</p>}
      </div>
      {startError && <p className="log-save-error" role="alert">{startError}</p>}
      {!starting && (!name.trim() || !firstStop.point || !firstStop.placeId) && <p className="log-begin-hint" id="begin-hint">
        {!name.trim() && !firstStop.placeId ? "Name your walk and pick a first stop to begin." : !name.trim() ? "Name your walk to begin." : "Pick a first stop to begin."}
      </p>}
      <button type="button" className="log-finish" disabled={starting || !name.trim() || !firstStop.point || !firstStop.placeId}
        aria-describedby={!name.trim() || !firstStop.placeId ? "begin-hint" : undefined}
        onClick={begin}>{starting ? "Starting walk…" : "Begin"}</button>
    </div>
  </section>;
}

const emptyStop = { label: "", address: "", point: null, placeId: null };
const stopArrivalRadius = 50;

function metersBetween([lat, lng], [otherLat, otherLng]) {
  const longitudeScale = Math.cos((lat + otherLat) * Math.PI / 360);
  return 111_195 * Math.hypot(lat - otherLat, (lng - otherLng) * longitudeScale);
}

function excursionLeg(trip, origin, destination) {
  return {
    path: trip?.path?.length > 1 ? trip.path : origin ? [origin, destination] : [],
    meters: trip?.meters ?? 0,
    minutes: trip?.minutes ?? 0,
  };
}

function ActiveExcursion({ excursion, visible, onEnd, sharedRoutes }) {
  const { activityId, firstStop, mode } = excursion;
  const [stops, setStops] = useState([firstStop]);
  const [nextStop, setNextStop] = useState(emptyStop);
  const [addingStop, setAddingStop] = useState(false);
  const [name, setName] = useState(excursion.name);
  const [mapFailed, setMapFailed] = useState(false);
  const [savedName, setSavedName] = useState(excursion.name);
  const [failedName, setFailedName] = useState(null);
  const [arrivedCount, setArrivedCount] = useState(0);
  const [plannedTrips, setPlannedTrips] = useState([excursion.trip ?? null]);
  const [saving, setSaving] = useState("");
  const [saveError, setSaveError] = useState("");
  const [location, setLocation] = useState(excursion.origin ?? null);
  const [locationStatus, setLocationStatus] = useState("");
  const [liveTrip, setLiveTrip] = useState(null);
  const [tripStatus, setTripStatus] = useState("");
  const [routeStart, setRouteStart] = useState(excursion.trip ? null : excursion.origin ?? null);
  const lastOrigin = useRef(excursion.origin ?? null);
  const initialOrigin = useRef(excursion.origin ?? null);
  const busy = useRef(false);
  const routeMap = useRef(null);
  const destination = stops[arrivedCount];
  const trip = liveTrip?.destination === destination ? liveTrip?.route : plannedTrips[arrivedCount];

  useEffect(() => {
    if (!visible) return;
    if (!navigator.geolocation) {
      setLocationStatus("Your location is unavailable in this browser.");
      return;
    }
    return watchUserLocation(navigator.geolocation, {
      onLocation: point => {
        setLocation(point);
        setLocationStatus("");
        initialOrigin.current ??= point;
        const last = lastOrigin.current;
        if (!last || Math.hypot(point[0] - last[0], (point[1] - last[1]) * 0.74) >= 0.001) {
          lastOrigin.current = point;
          setRouteStart(point);
        }
      },
      onError: setLocationStatus,
    });
  }, [visible]);

  useEffect(() => {
    if (!visible || !location || !destination || metersBetween(location, destination.point) > stopArrivalRadius) return;
    lastOrigin.current = location;
    setRouteStart(location);
    setTripStatus("");
    setArrivedCount(arrivedCount + 1);
  }, [arrivedCount, destination, location, visible]);

  useEffect(() => {
    // All stops reached: nothing to look up (and a lookup that was cancelled on arrival can't leave its message behind)
    if (!destination) { setTripStatus(""); return; }
    if (!routeStart || !visible) return;
    let active = true;
    setTripStatus("Finding your route…");
    fetchDirections(routeStart, destination.point, mode).then(route => {
      if (active) {
        setLiveTrip({ destination, route });
        setPlannedTrips(current => current[arrivedCount] ? current :
          current.map((planned, index) => index === arrivedCount ? route : planned));
        setTripStatus("");
      }
    }).catch(() => {
      if (active) {
        setLiveTrip({ destination, route: null });
        setTripStatus("Directions are unavailable. The dotted line points toward the stop.");
      }
    });
    return () => { active = false; };
  }, [arrivedCount, routeStart, destination, mode, visible]);

  const directions = useMemo(() => ({
    excursionLegs: stops.map((stop, index) => {
      const current = index === arrivedCount;
      const legTrip = current ? trip : plannedTrips[index];
      const origin = (current && routeStart) || stops[index - 1]?.point || initialOrigin.current;
      return {
        destination: stop.point,
        destinationName: stop.label,
        destinationPlaceId: stop.placeId ?? null,
        path: excursionLeg(legTrip, origin, stop.point).path,
        completed: index < arrivedCount,
        duration: legTrip ? minutesLabel(legTrip.minutes) : null,
      };
    }),
  }), [arrivedCount, plannedTrips, routeStart, stops, trip]);

  const save = useCallback(async (label, action) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(label);
    setSaveError("");
    try {
      await action();
    } catch (error) {
      setSaveError(friendlyError(error, "Couldn’t update the walk. Try again."));
    } finally {
      busy.current = false;
      setSaving("");
    }
  }, []);

  const trimmedName = name.trim();
  useEffect(() => {
    if (saving || !trimmedName || trimmedName === savedName || trimmedName === failedName) return;
    const timer = setTimeout(() => {
      save("Saving name…", async () => {
        try {
          await updateActiveExcursion(activityId, { name: trimmedName });
          setSavedName(trimmedName);
        } catch (error) {
          setFailedName(trimmedName);
          throw new Error(friendlyError(error, "Couldn’t save the walk’s name. Edit it to try again."));
        }
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [activityId, failedName, save, savedName, saving, trimmedName]);

  function addStop(event) {
    event.preventDefault();
    if (!nextStop.point) return;
    save("Adding stop…", async () => {
      if (!nextStop.placeId) throw new Error("Choose a searchable place or address to save this stop.");
      if (stops.some(stop => stop.placeId === nextStop.placeId)) {
        throw new Error("This place is already a stop on this walk.");
      }
      const previousStop = stops.at(-1);
      const nextTrip = await fetchDirections(previousStop.point, nextStop.point, mode).catch(() => null);
      await addActiveExcursionStop(activityId, stops.length + 1, nextStop.placeId);
      setPlannedTrips(current => [...current, nextTrip]);
      setStops(current => [...current, nextStop]);
      setNextStop(emptyStop);
      setAddingStop(false);
      routeMap.current?.scrollIntoView({ block: "nearest" });
    });
  }

  function finishExcursion() {
    if (!name.trim()) return;
    save("Finishing walk…", async () => {
      const legs = stops.map((stop, index) => excursionLeg(
        plannedTrips[index], stops[index - 1]?.point ?? initialOrigin.current, stop.point,
      ));
      const savedIds = await loadActiveExcursionStopIds(activityId);
      const locationsById = new Map(stops.map(stop => [stop.placeId, stop]));
      const locations = savedIds.map(id => locationsById.get(id));
      if (locations.length !== stops.length || locations.some(stop => !stop)) {
        throw new Error("The saved stops could not be matched to this walk.");
      }
      const path = [];
      for (const leg of legs) {
        for (const point of leg.path) {
          if (path.at(-1)?.[0] !== point[0] || path.at(-1)?.[1] !== point[1]) path.push(point);
        }
      }
      onEnd({
        activityId, name: name.trim(), date: todayValue(), comments: "",
        locations,
        legModes: locations.slice(1).map(() => mode),
        route: {
          path: path.length ? path : locations.map(stop => stop.point),
          meters: legs.reduce((sum, leg) => sum + leg.meters, 0),
          minutes: legs.reduce((sum, leg) => sum + leg.minutes, 0),
        },
      });
    });
  }

  return <section className="log-form-page" aria-label="Walk in progress">
    <div className="log-form-content">
      <div className="log-form-section">
        <input className="active-excursion-name" type="text" aria-label="Walk name" value={name}
          readOnly={saving === "Finishing walk…"}
          onChange={event => {
            setFailedName(null);
            setName(event.target.value);
          }} required/>
        <p>{destination ? `On the way to Stop ${arrivedCount + 1} · ${destination.label}` : "All stops reached"}</p>
        {destination && <p>{TRAVEL_MODES.find(([value]) => value === mode)?.[1]}{trip && ` · ${minutesLabel(trip.minutes)} expected`}</p>}
        <div className="log-start-map" ref={routeMap} hidden={mapFailed}>
          {visible && <GoogleBostonMap onFail={() => setMapFailed(true)} walk={EMPTY_WALK} walks={NO_WALKS} selected={null} onSelect={noop}
            directions={directions} location={location} showTransitToggle={false}/>}
        </div>
        {mapFailed && <p className="log-map-status" role="status">The map isn’t available right now. Your stops still work below.</p>}
        {(locationStatus || tripStatus) && <p className="log-map-status" role="status">{locationStatus || tripStatus}</p>}
      </div>

      <div className="log-form-section">
        <div className="log-form-actions">
          <button type="button" className="log-add-location" aria-label="Add another stop"
            aria-expanded={addingStop} aria-controls="active-stop-form"
            onClick={() => setAddingStop(current => !current)}>+</button>
          <button type="button" className="log-finish" disabled={!name.trim() || Boolean(saving)}
            onClick={finishExcursion}>Finish</button>
        </div>
        <form id="active-stop-form" onSubmit={addStop} hidden={!addingStop}>
          {addingStop && <ExcursionStopPicker fieldId="active-next-stop" label={`Stop ${stops.length + 1}`}
            stop={nextStop} number={stops.length + 1} onChange={setNextStop}/>}
          <button type="submit" className="log-form-back"
            disabled={!nextStop.point || !nextStop.placeId || Boolean(saving)}>Add stop</button>
        </form>
      </div>

      {saveError && <p className="log-save-error" role="alert">{saveError}</p>}
      {saving && <p className="log-map-status" role="status">{saving}</p>}
    </div>
  </section>;
}

function PreviousExcursionForm({ onBack, onFinish, initialDraft }) {
  const [name, setName] = useState(initialDraft?.name ?? "");
  const [locations, setLocations] = useState(initialDraft?.locations ?? [
    { id: 1, label: "", address: "", point: null, placeId: null },
    { id: 2, label: "", address: "", point: null, placeId: null },
  ]);
  const [legModes, setLegModes] = useState(initialDraft?.legModes ?? ["WALKING"]);
  const [route, setRoute] = useState(initialDraft?.route ?? { status: "idle", path: [], meters: 0, minutes: 0, error: "" });
  const routeKey = locations.filter(location => location.point).map(location => location.point.join(",")).join("|")
    + `|${legModes.join("|")}`;
  const [routeTry, setRouteTry] = useState(0); // Try again on a route that failed

  useEffect(() => {
    const selected = locations.filter(location => location.point);
    if (selected.length < 2) {
      setRoute({ status: "idle", path: [], meters: 0, minutes: 0, error: "" });
      return;
    }
    let stale = false;
    setRoute(old => ({ ...old, status: "building", error: "" }));
    const timer = setTimeout(() => {
      Promise.allSettled(selected.slice(1).map((destination, index) =>
        fetchDirections(selected[index].point, destination.point, legModes[index] ?? "WALKING")))
        .then(results => {
          if (stale) return;
          // name the leg that failed, so you know which pair of places to check
          const failed = results.findIndex(result => result.status === "rejected");
          if (failed >= 0) {
            const from = selected[failed].label || `stop ${failed + 1}`, to = selected[failed + 1].label || `stop ${failed + 2}`;
            setRoute({ status: "error", path: [], meters: 0, minutes: 0, error: `Couldn’t build the route from ${from} to ${to}.` });
            return;
          }
          const legs = results.map(result => result.value);
          const path = legs.flatMap((leg, index) => index ? leg.path.slice(1) : leg.path);
          setRoute({
            status: "ready",
            path,
            meters: legs.reduce((sum, leg) => sum + leg.meters, 0),
            minutes: legs.reduce((sum, leg) => sum + leg.minutes, 0),
            warnings: legs.flatMap(leg => leg.warnings ?? []),
            legs,
            error: "",
          });
        })
        .catch(() => { if (!stale) setRoute({ status: "error", path: [], meters: 0, minutes: 0, error: "Couldn’t build one of the routes between these places." }); });
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [routeKey, routeTry]);

  function updateLocation(id, patch) {
    setLocations(current => current.map(location => location.id === id ? { ...location, ...patch } : location));
  }
  function addLocation() {
    setLocations(current => [...current, {
      id: Math.max(...current.map(location => location.id)) + 1,
      label: "", address: "", point: null, placeId: null,
    }]);
    setLegModes(current => [...current, "WALKING"]);
  }

  // Remove a stop (only while more than 2 are left). The travel mode into it goes with it; for the first stop,
  // the mode into the second one does (the new first stop has no "how did you get here").
  function removeLocation(id) {
    const index = locations.findIndex(location => location.id === id);
    if (index < 0 || locations.length <= 2) return;
    setLocations(current => current.filter(location => location.id !== id));
    setLegModes(current => current.filter((_, modeIndex) => modeIndex !== Math.max(index - 1, 0)));
  }

  function setLegMode(index, mode) {
    setLegModes(current => current.map((value, modeIndex) => modeIndex === index ? mode : value));
  }

  // The stop a map tap fills: the one you asked for, else the first still empty (none once every stop is set).
  const [pickingId, setPickingId] = useState(null);
  const [mapFailed, setMapFailed] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const backButton = useRef(null);
  const hasWork = Boolean(name.trim() || locations.some(location => location.point));
  const mapBox = useRef(null);
  const visible = locations.filter((location, index) => index === 0 || locations[index - 1].point);
  const mapTarget = visible.find(location => location.id === pickingId) ?? visible.find(location => !location.point) ?? null;
  const mapTargetNumber = mapTarget ? locations.indexOf(mapTarget) + 1 : null;
  const hasMinimumLocations = locations[0].point && locations[1].point;
  const canAdd = Boolean(locations.at(-1).point);
  const canFinish = Boolean(name.trim() && locations.every(location => location.point) && route.status === "ready");

  return <section className="log-form-page" aria-labelledby="previous-excursion-title">
    <button ref={backButton} type="button" className="log-form-back" aria-label="Back to Profile"
      onClick={() => hasWork ? setDiscarding(true) : onBack()}>← Back</button>
    {discarding && <ConfirmStep text="This walk isn’t saved yet. Going back throws away its name and stops." action="Discard walk"
      home={backButton} onConfirm={onBack} onCancel={() => setDiscarding(false)}/>}
    <div className="log-form-content">
      <div className="log-form-section">
        <label id="previous-excursion-title" htmlFor="excursion-name">Name your walk</label>
        <input id="excursion-name" type="text" value={name} onChange={event => setName(event.target.value)}
          placeholder="Example: Saturday in the North End" autoComplete="off"/>
      </div>

      {/* one map for the whole walk: it fills whichever stop is being chosen and shows the route as it grows */}
      <div className="log-form-section log-map-section" ref={mapBox}>
        <RouteBuilderMap locationNumber={mapTargetNumber} locations={locations} current={mapTarget} route={route}
          onPick={patch => { if (!mapTarget) return; updateLocation(mapTarget.id, patch); setPickingId(null); }}
          mapFailed={mapFailed} onMapFail={() => { setMapFailed(true); setPickingId(null); }}/>
      </div>
      {locations.map((location, index) => {
        if (index > 0 && !locations[index - 1].point) return null;
        const number = index + 1;
        const fieldId = `excursion-location-${location.id}`;
        return <div className="log-form-section log-location-section" key={location.id}>
          {index > 0 && <div className="log-transport-choice">
            <span>Getting there</span>
            <div className="travel-modes" role="group" aria-label={`Travel mode from stop ${index} to ${number}`}>
              {TRAVEL_MODES.map(([mode, label, icon]) => <button key={mode} type="button"
                aria-pressed={(legModes[index - 1] ?? "WALKING") === mode} onClick={() => setLegMode(index - 1, mode)}>
                <Icon name={icon} size={15}/>{label}
              </button>)}
            </div>
          </div>}
          <div className="log-location-heading">
            <label htmlFor={fieldId}>{number}. {index === 0 ? "Starting place" : "Next stop"}</label>
            {locations.length > 2 && <button type="button" className="log-remove-location"
              onClick={() => removeLocation(location.id)} aria-label={`Remove stop ${number}${location.label ? `, ${location.label}` : ""}`}>
              <Icon name="close" size={16}/>
            </button>}
          </div>
          <PlaceField fieldId={fieldId} location={location} number={number}
            onChange={patch => { updateLocation(location.id, patch); if (patch.point && pickingId === location.id) setPickingId(null); }}/>
          {!mapFailed && <button type="button" className="inline-link log-map-pick" aria-pressed={mapTarget?.id === location.id}
            onClick={() => { setPickingId(location.id); mapBox.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }}>
            <Icon name="locate" size={15}/>{mapTarget?.id === location.id ? "Choosing on the map" : "Pick on the map"}</button>}
        </div>;
      })}

      {route.status === "error" && <p className="log-route-error" role="alert">{route.error}{" "}
        <button type="button" className="inline-link" onClick={() => setRouteTry(count => count + 1)}>Try again</button></p>}
      {hasMinimumLocations && <div className="log-form-actions">
        <button type="button" className="log-add-location" onClick={addLocation} disabled={!canAdd} aria-label="Add another stop">+</button>
        <button type="button" className="log-finish" disabled={!canFinish}
          onClick={() => onFinish({ name: name.trim(), locations, legModes, route })}>Add details</button>
      </div>}
    </div>
  </section>;
}

// A picked photo's thumbnail. Its address is made and revoked by the same effect, so a remount (Strict Mode's practice
// one in development) makes a fresh one instead of showing a revoked address as a photo that can't be opened (N8).
function PhotoThumb({ file, alt, onError }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return src && <img src={src} alt={alt} onError={onError}/>;
}

function ExcursionDetails({ excursion, onBack, onSaved, sharedRoutes }) {
  const kept = excursion.details ?? {}; // what you'd entered before stepping back to the route
  const [date, setDate] = useState(kept.date ?? todayValue);
  const [priceCategory, setPriceCategory] = useState(kept.priceCategory ?? "FREE");
  const [peopleText, setPeopleText] = useState(kept.peopleText ?? "0"); // what the field shows while you type; saved as a number
  const peopleWith = Number(peopleText || 0);
  const stepPeople = by => setPeopleText(String(Math.min(99, Math.max(0, peopleWith + by))));
  const [comments, setComments] = useState(kept.comments ?? "");
  const [images, setImages] = useState(() => (kept.files ?? []).map(file => ({ file, id: crypto.randomUUID() })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [refused, setRefused] = useState([]); // photos this browser couldn't open, taken back out as soon as they were picked
  const back = () => onBack({ date, priceCategory, peopleText, comments, files: images.map(image => image.file) });
  // a refusal shows under the picker, which can sit at the bottom of the screen: bring it into view (QA O1)
  const refusal = useRef(null);
  useEffect(() => { if (refused.length) refusal.current?.scrollIntoView({ block: "nearest" }); }, [refused]);

  function addImages(event) {
    const incoming = [...event.target.files];
    event.target.value = "";
    setRefused([]);
    const valid = incoming.filter(usablePhoto);
    if (valid.length !== incoming.length) setError("Use photos no larger than 20 MB each.");
    const available = Math.max(0, 8 - images.length);
    const next = valid.slice(0, available).map(file => ({ file, id: crypto.randomUUID() }));
    setImages(current => [...current, ...next]);
  }

  // its thumbnail couldn't be drawn (a HEIC outside Safari, a broken file): it would fail at Save, so it goes now
  function refuseImage(image) {
    setRefused(files => files.includes(image.file) ? files : [...files, image.file]);
    removeImage(image.id);
  }

  function removeImage(id) {
    setImages(current => current.filter(image => image.id !== id));
  }

  async function save() {
    if (!date || saving) return;
    setSaving(true);
    setError("");
    try {
      const stored = await saveLoggedExcursion({
        activityId: excursion.activityId,
        name: excursion.name,
        locations: excursion.locations,
        popularRouteId: matchSharedRoute(sharedRoutes, excursion.locations)?.id,
        date,
        priceCategory,
        peopleWith,
        comments,
        images: images.map(image => image.file),
      });
      onSaved({ ...excursion, date, priceCategory, peopleWith, comments: comments.trim(), ...stored });
    } catch (saveError) {
      setError(friendlyError(saveError, "Couldn’t save this walk."));
    } finally {
      setSaving(false);
    }
  }

  return <section className="log-form-page" aria-labelledby="excursion-details-title">
    <button type="button" className="log-form-back" onClick={back}>← Back to route</button>
    <div className="log-details-content">
      <header>
        <p>Almost done</p>
        <h1 id="excursion-details-title">Add walk details</h1>
      </header>

      <label className="log-detail-field" htmlFor="excursion-date">
        <span>Date</span>
        <input id="excursion-date" type="date" value={date} max={todayValue()} onChange={event => setDate(event.target.value)} required/>
      </label>

      <fieldset className="log-price-field">
        <legend>Cost</legend>
        <div role="radiogroup" aria-label="Walk price">
          {[["FREE", "Free"], ["$", "$"], ["$$", "$$"], ["$$$", "$$$"]].map(([value, label]) =>
            <button key={value} type="button" role="radio" aria-checked={priceCategory === value}
              className={priceCategory === value ? "selected" : ""} onClick={() => setPriceCategory(value)}>{label}</button>)}
        </div>
      </fieldset>

      <div className="log-detail-field">
        <label htmlFor="excursion-people-with">People</label>
        {/* typed or stepped: a text field (no "02" from a number input), with − and + for one-handed taps */}
        <div className="people-stepper">
          <button type="button" aria-label="One fewer person" disabled={peopleWith <= 0} onClick={() => stepPeople(-1)}>
            <Icon name="minus" size={18}/></button>
          <input id="excursion-people-with" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off"
            aria-describedby="excursion-people-hint" value={peopleText}
            onFocus={event => event.target.select()}
            onChange={event => setPeopleText(peopleDraft(event.target.value))}
            onBlur={() => { if (!peopleText) setPeopleText("0"); }}/>
          <button type="button" aria-label="One more person" disabled={peopleWith >= 99} onClick={() => stepPeople(1)}>
            <Icon name="plus" size={18}/></button>
        </div>
        <small id="excursion-people-hint">Who came with you. 0 if you went by yourself.</small>
      </div>

      <label className="log-detail-field" htmlFor="excursion-comments">
        <span>Comments</span>
        <textarea id="excursion-comments" value={comments} onChange={event => setComments(event.target.value)}
          placeholder="What stood out? Add any memories or notes." rows={5}/>
      </label>

      <section className="log-photo-field" aria-labelledby="excursion-photos-title">
        <div>
          <h2 id="excursion-photos-title">Photos</h2>
          <p>Optional · up to 8 photos, 20 MB each</p>
        </div>
        <label className="log-photo-picker">
          <input type="file" accept="image/*" multiple onChange={addImages}/>
          <span>+ Add photos</span>
        </label>
        {images.length > 0 && <div className="log-photo-grid">
          {images.map((image, index) => <figure key={image.id}>
            <PhotoThumb file={image.file} alt={`Photo ${index + 1} of ${images.length}`} onError={() => refuseImage(image)}/>
            <button type="button" onClick={() => removeImage(image.id)} aria-label={`Remove photo ${index + 1}`}>×</button>
          </figure>)}
        </div>}
        {refused.length > 0 && <p ref={refusal} className="log-save-error" role="alert">{refusedPhotosMessage(refused)}</p>}
        {!loggedExcursionDatabaseReady && <p className="log-database-note">Photo uploads aren’t set up here yet. Your walk still saves in this browser without them.</p>}
      </section>

      {error && <p className="log-save-error" role="alert">{error}</p>}
      <button type="button" className="log-save-excursion" disabled={!date || saving} onClick={save}>
        {saving ? "Saving walk…" : "Save walk"}
      </button>
    </div>
  </section>;
}

// Log a past walk, opened from Profile's Activity. Starting a walk is Map's job (Pick a place / Near me), so the old
// "Start a new walk" choice is gone from here. shortcut: NewExcursionForm and ActiveExcursion (walk with no plan) stay
// below unreached until the founder decides whether "Walk freely" returns; delete them if it doesn't.
export function LogPage({ onLog, visible, sharedRoutes = [], onClose }) {
  const [page, setPage] = useState("previous");
  const [draft, setDraft] = useState(null);
  const [activeExcursion, setActiveExcursion] = useState(null);
  useEffect(() => {
    if (!visible) return;
    document.documentElement.classList.add("log-open");
    return () => document.documentElement.classList.remove("log-open");
  }, [visible]);

  if (page === "new") return <NewExcursionForm initialDraft={activeExcursion} onBack={() => setPage("menu")}
    onBegin={excursion => { setActiveExcursion(excursion); setPage("active"); }}/>;

  if (page === "active") return <ActiveExcursion excursion={activeExcursion} visible={visible} sharedRoutes={sharedRoutes}
    onEnd={excursion => { setDraft(excursion); setPage("details"); }}/>;

  if (page === "previous") return <PreviousExcursionForm initialDraft={draft} onBack={() => { setDraft(null); onClose?.(); }}
    onFinish={excursion => { setDraft(old => ({ ...excursion, details: old?.details })); setPage("details"); }}/>;

  if (page === "details") return <ExcursionDetails excursion={draft} sharedRoutes={sharedRoutes}
    onBack={details => { setDraft(old => ({ ...old, details })); setPage(activeExcursion ? "active" : "previous"); }}
    onSaved={excursion => { onLog?.(excursion); setActiveExcursion(null); setDraft(null); setPage("saved"); }}/>;

  if (page === "saved") return <section className="log-page" aria-labelledby="logged-title">
    <div className="log-page-content log-saved">
      <h1 id="logged-title">Walk logged</h1>
      <p>It’s in your Profile activity, marked as logged by hand.</p>
      <button type="button" className="log-page-action log-page-action-primary" onClick={() => { setPage("previous"); onClose?.(); }}>See it in Profile</button>
      <button type="button" className="log-page-action" onClick={() => setPage("previous")}>Log another walk</button>
    </div>
  </section>;

  return null;
}
