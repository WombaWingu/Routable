import { countCall, detailsKind } from "./api-budget.mjs";
import { mockMaps } from "./google-mock.mjs";

const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
// Google calls are billed, so development and tests run on mock data unless asked: `npm run dev:live`
// (NEXT_PUBLIC_GOOGLE_MODE=live). Production builds use Google unless NEXT_PUBLIC_GOOGLE_MODE=mock.
const requested = process.env.NEXT_PUBLIC_GOOGLE_MODE ?? (process.env.NODE_ENV === "production" ? "live" : "mock");
/** "mock" (no key, no SDK, no Google requests) or "live". Live needs a key; without one there's no Google at all. */
export const googleMode = requested === "live" ? (apiKey ? "live" : "off") : "mock";
/** Places, photos and routes work (from Google or the mock). */
export const googleMapsConfigured = googleMode !== "off";
/** The Google map itself draws (live only: mock mode uses the app's own OSM map). */
export const googleMapRenders = googleMode === "live";
const capped = googleMode === "live" && process.env.NODE_ENV !== "production";

let loading;
const CALLBACK = "routableGoogleMapsReady";

/**
 * Starts the SDK from the page <head>, alongside the app's own JS instead of after it: on slow 4G the map's script
 * waited ~6 s and its modules ~4 s more. It only loads code and asks for the "maps" library; the billed map load is
 * still `new Map()` in app/google-boston-map.jsx. Auth failures before the app listens are flagged for loadGoogleMaps.
 */
export const googleEarlyScript = () => `(() => {
  window.__routableMaps = new Promise((resolve, reject) => {
    window.${CALLBACK} = () => { delete window.${CALLBACK}; window.google.maps.importLibrary("maps").catch(() => {}); resolve(); };
    window.gm_authFailure = () => { window.__routableMapsAuthFailed = true; window.dispatchEvent(new Event("routable-google-auth-failure")); };
    const script = document.createElement("script");
    script.async = true;
    script.src = ${JSON.stringify(googleMapsScriptUrl())};
    script.onerror = () => { script.remove(); delete window.__routableMaps; reject(new Error("Couldn’t load Google Maps.")); };
    document.head.append(script);
  });
  window.__routableMaps.catch(() => {});
})();`;

/** The SDK's URL, in one place for both loaders. */
export const googleMapsScriptUrl = () =>
  `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key: apiKey, loading: "async", callback: CALLBACK, v: "weekly" })}`;

export function loadGoogleMaps() {
  if (googleMode === "mock") return Promise.resolve(metered(mockMaps));
  if (!apiKey) return Promise.reject(new Error("Google Maps API key is missing."));
  if (loading) return loading;
  // started from the page <head> (googleEarlyScript): the same SDK, already loading or loaded
  if (window.__routableMaps) {
    loading = window.__routableMaps.then(() => metered(window.google.maps), error => { loading = undefined; throw error; });
    // a key or referrer failure that happened before this page could listen: report it now (listeners are set up)
    if (window.__routableMapsAuthFailed) setTimeout(() => window.dispatchEvent(new Event("routable-google-auth-failure")));
    return loading;
  }
  if (window.google?.maps?.importLibrary) return Promise.resolve(metered(window.google.maps));

  loading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const callback = CALLBACK;
    const previousAuthFailure = window.gm_authFailure;
    window.gm_authFailure = () => {
      previousAuthFailure?.();
      window.dispatchEvent(new Event("routable-google-auth-failure"));
    };
    window[callback] = () => {
      delete window[callback];
      resolve(metered(window.google.maps));
    };
    script.onerror = () => {
      delete window[callback];
      script.remove();
      loading = undefined;
      reject(new Error("Couldn’t load Google Maps."));
    };
    script.src = googleMapsScriptUrl();
    script.async = true;
    document.head.append(script);
  });

  return loading;
}

// Count (and in live development, cap) the billed calls by wrapping them where the SDK hands them out. Map tiles
// and other SDK-internal requests aren't visible here; the Cloud console has those.
const wrapped = new WeakSet();
function wrap(owner, name, method) {
  const original = owner?.[name];
  if (typeof original !== "function" || wrapped.has(original)) return;
  const counted = function (...args) { countCall(method, { capped }); return original.apply(this, args); };
  wrapped.add(counted);
  owner[name] = counted;
}
function meterLibrary(library) {
  wrap(library.Place, "searchNearby", "nearby");
  wrap(library.AutocompleteSuggestion, "fetchAutocompleteSuggestions", "autocomplete");
  wrap(library.Route, "computeRoutes", "routes");
  const fetchFields = library.Place?.prototype.fetchFields;
  if (fetchFields && !wrapped.has(fetchFields)) {
    const counted = async function (...args) {
      countCall(detailsKind(args[0]?.fields), { capped });
      const result = await fetchFields.apply(this, args);
      for (const photo of this.photos ?? []) wrap(photo, "getURI", "photos"); // counted when asked for: Google bills the photo it serves, so this is the most it can be
      return result;
    };
    wrapped.add(counted);
    library.Place.prototype.fetchFields = counted;
  }
  return library;
}
function metered(maps) {
  if (wrapped.has(maps)) return maps;
  const importLibrary = maps.importLibrary.bind(maps);
  maps.importLibrary = async name => meterLibrary(await importLibrary(name));
  wrapped.add(maps);
  return maps;
}

/** A Google map is about to be made: each one is a billed map load, however much it's moved afterwards. */
export const countMapLoad = () => countCall("maps", { capped });

export function mapPoint([lat, lng]) {
  return { lat, lng };
}

export function normalizeWalkingRoute(route) {
  if (!route?.path?.length) throw new Error("No walking route found for these stops.");

  return {
    path: route.path.map(({ lat, lng }) => [lat, lng]),
    meters: route.distanceMeters,
    minutes: route.durationMillis / 60000,
    warnings: route.warnings ?? [],
    legs: (route.legs ?? []).map(leg => ({
      meters: leg.distanceMeters,
      minutes: (leg.durationMillis ?? 0) / 60000,
      steps: (leg.steps ?? []).map(step => ({
        instruction: step.instructions || "Continue",
        meters: step.distanceMeters ?? 0,
        minutes: (step.staticDurationMillis ?? 0) / 60000,
      })),
    })),
  };
}

export function normalizeTripEstimate(route, travelMode) {
  if (!route || !Number.isFinite(route.durationMillis)) {
    throw new Error("No route to the starting point was found.");
  }
  return {
    travelMode,
    meters: route.distanceMeters ?? 0,
    minutes: route.durationMillis / 60000,
    warnings: route.warnings ?? [],
  };
}

export async function buildWalkingRoute(stops) {
  const maps = await loadGoogleMaps();
  const { Route } = await maps.importLibrary("routes");
  const points = stops.map(stop => mapPoint(stop.point));
  const { routes } = await Route.computeRoutes({
    origin: points[0],
    destination: points.at(-1),
    intermediates: points.slice(1, -1).map(location => ({ location })),
    travelMode: "WALKING",
    fields: ["path", "distanceMeters", "durationMillis", "warnings", "legs"],
  });
  const route = routes?.[0];
  return normalizeWalkingRoute(route);
}

export async function buildTripToStart(origin, destination, travelMode) {
  const maps = await loadGoogleMaps();
  const { Route } = await maps.importLibrary("routes");
  const { routes } = await Route.computeRoutes({
    origin: mapPoint(origin),
    destination: mapPoint(destination),
    travelMode,
    fields: ["distanceMeters", "durationMillis", "warnings"],
  });
  return normalizeTripEstimate(routes?.[0], travelMode);
}
