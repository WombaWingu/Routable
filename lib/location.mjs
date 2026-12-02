export const locationWatchOptions = Object.freeze({
  enableHighAccuracy: true,
  maximumAge: 5000,
  timeout: 15000,
});

export function locationErrorMessage(error) {
  // Denied: the browser won't ask again, so say where to turn it back on rather than offering a button that can't.
  if (error?.code === 1) return "Location is off for Routable. Turn it on in your browser’s site settings to see yourself on the map.";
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
        onLocation([latitude, longitude], Number.isFinite(accuracy) ? accuracy : null);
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
      error => reject(new Error(error?.code === 1 ? "Location is off for Routable. Turn it on in your browser’s site settings, or pick a starting place instead." : `${locationErrorMessage(error)} Try again.`)),
      { enableHighAccuracy: true, maximumAge: 60_000, timeout: 15_000 },
    );
  });
}

// A location message a Retry can help with (timed out, not found); denied and insecure need the person, not a retry.
export const locationRetryable = message => message === "Finding your location timed out." || message === "Couldn’t find your location.";
