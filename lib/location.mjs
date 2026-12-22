export const locationWatchOptions = Object.freeze({
  enableHighAccuracy: true,
  maximumAge: 5000,
  timeout: 15000,
});

export const LOCATION_OFF = "Location is off for this site, so the map can’t show you.";
export const LOST_MS = 30_000; // a position this much older than its last good fix isn't where you are

export function locationErrorMessage(error) {
  // Denied: the browser won't ask again, so say where to turn it back on rather than offering a button that can't.
  if (error?.code === 1) return LOCATION_OFF;
  if (error?.code === 3) return "Finding your location timed out.";
  return "Couldn’t find your location.";
}

export function watchUserLocation(geolocation, { onLocation, onError }) {
  const watchId = geolocation.watchPosition(
    position => {
      const latitude = Number(position?.coords?.latitude);
      const longitude = Number(position?.coords?.longitude);
      const accuracy = Number(position?.coords?.accuracy); // meters, 68% confidence
      if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
        // course and speed are null when standing still or unsupported: unknown, never 0 (lib/nav-camera.mjs)
        const finite = value => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);
        const at = Number(position?.timestamp);
        onLocation([latitude, longitude], Number.isFinite(accuracy) ? accuracy : null, {
          course: finite(position?.coords?.heading), speed: finite(position?.coords?.speed), at: Number.isFinite(at) && at > 0 ? at : Date.now(),
        });
      } else {
        onError("Couldn’t find your location.");
      }
    },
    error => onError(locationErrorMessage(error)),
    locationWatchOptions,
  );

  return () => geolocation.clearWatch(watchId);
}

/**
 * One-time location for directions: a single getCurrentPosition, never watched, stored or logged.
 * Resolves [lat, lng]; rejects with a friendly message.
 */
export function getLocationOnce(geolocation = globalThis.navigator?.geolocation) {
  return new Promise((resolve, reject) => {
    if (!globalThis.isSecureContext || !geolocation) {
      reject(new Error("Location needs a secure connection (HTTPS) or localhost."));
      return;
    }
    geolocation.getCurrentPosition(
      position => {
        const latitude = Number(position?.coords?.latitude);
        const longitude = Number(position?.coords?.longitude);
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) resolve([latitude, longitude]);
        else reject(new Error("Couldn’t get your location. Try again."));
      },
      error => reject(new Error(error?.code === 1 ? "Location is off for ontheway, so directions can’t start from where you are." : `${locationErrorMessage(error)} Try again.`)),
      { enableHighAccuracy: true, maximumAge: 60_000, timeout: 15_000 },
    );
  });
}

// A location message a Retry can help with (timed out, not found); denied and insecure need the person, not a retry.
export const locationRetryable = message => message === "Finding your location timed out." || message === "Couldn’t find your location.";
