import assert from "node:assert/strict";
import test from "node:test";
import { locationWatchOptions, watchUserLocation } from "./location.mjs";

function fakeGeolocation() {
  const state = { cleared: [], success: null, failure: null, options: null };
  return {
    state,
    watchPosition(success, failure, options) {
      Object.assign(state, { success, failure, options });
      return 42;
    },
    clearWatch(id) {
      state.cleared.push(id);
    },
  };
}

test("streams coordinates with high-accuracy watch options", () => {
  const geolocation = fakeGeolocation();
  const locations = [];
  const stop = watchUserLocation(geolocation, {
    onLocation: (location, accuracy) => locations.push([location, accuracy]),
    onError: assert.fail,
  });

  assert.deepEqual(geolocation.state.options, locationWatchOptions);
  geolocation.state.success({ coords: { latitude: 42.3601, longitude: -71.0589, accuracy: 12 } });
  geolocation.state.success({ coords: { latitude: 42.3602, longitude: -71.0589 } });
  assert.deepEqual(locations, [[[42.3601, -71.0589], 12], [[42.3602, -71.0589], null]]);

  stop();
  assert.deepEqual(geolocation.state.cleared, [42]);
});

test("reports permission denial without throwing", () => {
  const geolocation = fakeGeolocation();
  const errors = [];
  watchUserLocation(geolocation, {
    onLocation: assert.fail,
    onError: error => errors.push(error),
  });

  geolocation.state.failure({ code: 1 });
  assert.deepEqual(errors, ["Location is off for this site, so the map can’t show you."]);
});

test("rejects invalid coordinate updates", () => {
  const geolocation = fakeGeolocation();
  const errors = [];
  watchUserLocation(geolocation, {
    onLocation: assert.fail,
    onError: error => errors.push(error),
  });

  geolocation.state.success({ coords: { latitude: null, longitude: undefined } });
  assert.deepEqual(errors, ["Couldn’t find your location."]);
});

test("passes course, speed and time along; a missing course stays null, never 0", () => {
  const geolocation = fakeGeolocation();
  const motions = [];
  watchUserLocation(geolocation, { onLocation: (_, __, motion) => motions.push(motion), onError: assert.fail });
  geolocation.state.success({ timestamp: 1000, coords: { latitude: 42.36, longitude: -71.06, accuracy: 5, heading: 92, speed: 1.4 } });
  geolocation.state.success({ timestamp: 2000, coords: { latitude: 42.36, longitude: -71.06, accuracy: 5, heading: null, speed: NaN } });
  assert.deepEqual(motions, [{ course: 92, speed: 1.4, at: 1000 }, { course: null, speed: null, at: 2000 }]);
});
