// Mock mode: a stand-in for the parts of the Google Maps JS SDK the app calls (Places search, details, photos,
// autocomplete and Routes), so development and tests cost nothing and send nothing to Google.
// Every place is synthetic and stateless: its id encodes its name, type and point, so any id the mock handed out
// can be read back without a registry. Ids from real Google (saved walks) get a placeholder photo and no details, so the app's own
// "Google gave nothing" fallbacks run, as they would offline. The map itself is not mocked: the app draws its OSM map.

const R = 6371e3, RAD = Math.PI / 180;
export const metersBetween = ([a, b], [c, d]) => {
  const x = Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

// Hand-picked scenarios: a closed place, one with no hours, one with no photos, a T station, a bus stop, a park object.
const FIXTURES = [
  ["Mock Corner Café", "cafe", 42.3555, -71.0605],
  ["Mock Night Bar", "bar", 42.3549, -71.0632, { hours: "evening" }],
  ["Mock Bakery (no hours)", "bakery", 42.3561, -71.0619, { hours: "none" }],
  ["Mock Museum (no photos)", "museum", 42.3586, -71.0638, { photos: 0 }],
  ["Mock Common", "park", 42.3550, -71.0656],
  ["Mock Park Street", "subway_station", 42.3564, -71.0624],
  ["Mock St @ Tremont St", "transit_station", 42.3540, -71.0630],
  ["Mock Bench", "park", 42.3552, -71.0660],
  ["Mock Harbor Aquarium", "aquarium", 42.3591, -71.0498],
  ["Mock Bookshop", "book_store", 42.3500, -71.0780],
];
const FILL_TYPES = ["restaurant", "cafe", "bakery", "museum", "park", "art_gallery", "ice_cream_shop", "book_store"];

const idFor = (name, type, lat, lng, extra = {}) =>
  `mock:${lat.toFixed(5)}:${lng.toFixed(5)}:${type}:${extra.hours ?? "day"}:${extra.photos ?? 2}:${encodeURIComponent(name)}`;

/** The place a mock id stands for, or null for an id that isn't one of ours. */
export function decodeMockId(id) {
  const parts = String(id).split(":");
  if (parts[0] !== "mock" || parts.length < 7) return null;
  const [, lat, lng, type, hours, photos, ...name] = parts;
  return { name: decodeURIComponent(name.join(":")), type, point: [Number(lat), Number(lng)], hours, photos: Number(photos) };
}

const fixturePlaces = FIXTURES.map(([name, type, lat, lng, extra]) => idFor(name, type, lat, lng, extra));

// A few filler places in every searched circle, at the same spots for the same center, so any map area has results.
function fillerFor(center, radius) {
  const seed = Math.abs(Math.round(center.lat * 1e4) * 31 + Math.round(center.lng * 1e4) * 17);
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (seed + i * 137) % 360 * RAD, dist = radius * (0.25 + (seed + i * 53) % 60 / 100);
    const lat = center.lat + dist * Math.cos(angle) / 111_320;
    const lng = center.lng + dist * Math.sin(angle) / (111_320 * Math.cos(center.lat * RAD));
    const type = FILL_TYPES[(seed + i) % FILL_TYPES.length];
    return idFor(`Mock ${type.replace(/_/g, " ")} ${(seed + i) % 97}`, type, lat, lng);
  });
}

const hoursFor = kind => {
  if (kind === "none") return undefined;
  const [open, close] = kind === "evening" ? [17, 23] : [8, 20];
  return {
    periods: Array.from({ length: 7 }, (_, day) => ({ open: { day, hour: open, minute: 0 }, close: { day, hour: close, minute: 0 } })),
    weekdayDescriptions: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
      .map(day => `${day}: ${open}:00 – ${close}:00`),
  };
};

// A local SVG, never a network request.
const photoURI = (label, i) => "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="hsl(${(label.length * 47 + i * 90) % 360} 35% 62%)"/>` +
  `<text x="200" y="160" font-family="sans-serif" font-size="22" fill="#fff" text-anchor="middle">${label.replace(/[<&]/g, "")} · mock ${i + 1}</text></svg>`);

const latLng = ([lat, lng]) => ({ lat: () => lat, lng: () => lng, toJSON: () => ({ lat, lng }) });

class Place {
  constructor({ id }) { this.id = id; }

  async fetchFields({ fields }) { return this.fill(fields); }

  fill(fields) {
    const place = decodeMockId(this.id);
    if (!place) { // a real Google id (a saved walk's stop): a placeholder photo for the photo UI, no other details
      if (fields.includes("photos")) this.photos = [{ getURI: () => photoURI("Place", 0), authorAttributions: [{ displayName: "Mock photographer", uri: "" }] }];
      return { place: this };
    }
    const all = {
      displayName: place.name,
      formattedAddress: `${Math.round(place.point[0] * 1000) % 400} Mock Street, Boston, MA`,
      location: latLng(place.point),
      primaryType: place.type,
      primaryTypeDisplayName: place.type.replace(/_/g, " "),
      types: [place.type],
      rating: 4.3, userRatingCount: 120, priceLevel: "MODERATE",
      regularOpeningHours: hoursFor(place.hours), utcOffsetMinutes: -300,
      websiteURI: "", nationalPhoneNumber: "(617) 555-0100", googleMapsURI: "",
      editorialSummary: "A mock place for development. No Google data.",
      photos: Array.from({ length: place.photos }, (_, i) => ({
        getURI: () => photoURI(place.name, i),
        authorAttributions: [{ displayName: "Mock photographer", uri: "" }],
      })),
      reviews: [], attributions: [],
    };
    for (const field of fields) if (field in all) this[field] = all[field];
    return { place: this };
  }

  static async searchNearby({ locationRestriction, includedTypes = [], maxResultCount = 20 }) {
    const { center, radius } = locationRestriction;
    const wanted = new Set(includedTypes);
    const types = id => decodeMockId(id).type;
    const inside = id => metersBetween([center.lat, center.lng], decodeMockId(id).point) <= radius;
    // a T station also answers a "transit_station" search, as Google's would
    const matches = id => wanted.has(types(id)) || (types(id) === "subway_station" && wanted.has("transit_station"));
    const ids = [...fixturePlaces.filter(inside), ...fillerFor(center, radius)].filter(matches).slice(0, maxResultCount);
    // fill(), not fetchFields(): a search returns its fields, it isn't a Details call per place
    return { places: ids.map(id => new Place({ id }).fill(["id", "displayName", "location", "primaryType"]).place) };
  }
}

class AutocompleteSessionToken {}

class AutocompleteSuggestion {
  static async fetchAutocompleteSuggestions({ input }) {
    const text = String(input).toLowerCase();
    const hits = fixturePlaces.filter(id => decodeMockId(id).name.toLowerCase().includes(text));
    // always one answer for whatever was typed, near Downtown Crossing
    hits.push(idFor(`Mock ${input}`, "restaurant", 42.3555, -71.0603));
    return {
      suggestions: hits.map(id => ({ placePrediction: {
        placeId: id, mainText: { text: decodeMockId(id).name }, secondaryText: { text: "Boston, MA (mock)" },
      } })),
    };
  }
}

const SPEED_M_PER_S = { WALKING: 1.35, BICYCLING: 4.5, TRANSIT: 6, DRIVING: 8 };
const toLiteral = p => ({ lat: typeof p.lat === "function" ? p.lat() : p.lat, lng: typeof p.lng === "function" ? p.lng() : p.lng });

class Route {
  /** Straight lines between the points at a plausible speed: enough for the directions UI, not real streets. */
  static async computeRoutes({ origin, destination, intermediates = [], travelMode = "WALKING" }) {
    const points = [origin, ...intermediates.map(item => item.location), destination].map(toLiteral);
    const speed = SPEED_M_PER_S[travelMode] ?? SPEED_M_PER_S.WALKING;
    const legs = points.slice(1).map((to, i) => {
      const from = points[i];
      const meters = Math.round(metersBetween([from.lat, from.lng], [to.lat, to.lng]) * 1.3); // streets aren't straight
      const millis = Math.round(meters / speed * 1000);
      const mid = { lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2 };
      return {
        distanceMeters: meters, durationMillis: millis,
        steps: [
          { travelMode: travelMode === "TRANSIT" ? "WALKING" : travelMode, instructions: "Head toward the next stop (mock)",
            distanceMeters: Math.round(meters / 2), staticDurationMillis: Math.round(millis / 2), path: [from, mid],
            navigationInstruction: { maneuver: "STRAIGHT", instructions: "Head toward the next stop (mock)" } },
          { travelMode: travelMode === "TRANSIT" ? "WALKING" : travelMode, instructions: "Continue to the stop (mock)",
            distanceMeters: meters - Math.round(meters / 2), staticDurationMillis: millis - Math.round(millis / 2), path: [mid, to],
            navigationInstruction: { maneuver: "STRAIGHT", instructions: "Continue to the stop (mock)" } },
        ],
      };
    });
    return { routes: [{
      path: points, legs, warnings: ["Mock route: straight lines, not real streets."],
      distanceMeters: legs.reduce((sum, leg) => sum + leg.distanceMeters, 0),
      durationMillis: legs.reduce((sum, leg) => sum + leg.durationMillis, 0),
      localizedValues: {},
    }] };
  }
}

const LIBRARIES = {
  places: { Place, AutocompleteSuggestion, AutocompleteSessionToken, SearchNearbyRankPreference: { POPULARITY: "POPULARITY" } },
  routes: { Route },
};

/** The fake `google.maps`. Anything not mocked (the map, the geocoder) fails, and its caller falls back as it would offline. */
export const mockMaps = {
  mock: true,
  async importLibrary(name) {
    if (!LIBRARIES[name]) throw new Error(`Mock mode has no "${name}" library.`);
    return LIBRARIES[name];
  },
};
