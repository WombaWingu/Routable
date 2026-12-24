// Google Maps-style place profiles from Places API (New), fetched in the browser with the Maps key.
// Rating, hours, reviews, website and phone bill at a higher Places tier than name/location,
// so each place is fetched once per session and cached.

import { loadGoogleMaps } from "./google-maps.mjs";
import { stopStatus } from "./availability.mjs";
import { googlePhotosOn } from "./features.mjs";
import { isOurs } from "./our-ids.mjs";

const RICH_FIELDS = [
  "id", "displayName", "formattedAddress", "location", "photos", "rating", "userRatingCount", "priceLevel",
  "regularOpeningHours", "utcOffsetMinutes", "websiteURI", "nationalPhoneNumber", "googleMapsURI",
  "editorialSummary", "primaryTypeDisplayName", "primaryType", "reviews",
];
const BASIC_FIELDS = ["id", "displayName", "formattedAddress", "location", "photos", "primaryType"];

const PRICE = { FREE: "Free", INEXPENSIVE: "$", MODERATE: "$$", EXPENSIVE: "$$$", VERY_EXPENSIVE: "$$$$" };
export const priceLabel = level => PRICE[String(level ?? "").replace(/^PRICE_LEVEL_/, "")] ?? null;

const cache = new Map(), known = new Map(); // place id → what was asked, and what came back

/** Google Maps' own page for a place: a plain link, which costs nothing. One of ours goes by its name; Google wouldn't know our id. */
export const googlePlaceLink = (placeId, name) => isOurs(placeId)
  ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, Boston, MA`)}` : `https://www.google.com/maps/place/?q=place_id:${placeId}`;

/** Normalized profile for a place. Cached; falls back to basic fields if the rich ones fail. One of our own places comes from our own list: here, and in the two below, is where Google is kept out of it. */
export function fetchPlaceProfile(placeId) {
  if (!cache.has(placeId)) {
    const request = load(placeId).then(profile => { known.set(placeId, profile); return profile; })
      .catch(error => { cache.delete(placeId); throw error; });
    cache.set(placeId, request);
  }
  return cache.get(placeId);
}
/** A place you've looked at before, without waiting for it, or null. */
export const knownPlace = placeId => known.get(placeId) ?? null;
/** Whether Google has been asked about it already: asking again costs nothing. */
export const placeAsked = placeId => cache.has(placeId);

async function load(placeId) {
  if (isOurs(placeId)) return import("./open-places.mjs").then(({ ourProfile }) => ourProfile(placeId)).then(profile => ({ ...profile, mapsUrl: googlePlaceLink(placeId, profile.name) }));
  const maps = await loadGoogleMaps();
  const { Place } = await maps.importLibrary("places");
  const withPhotos = fields => (googlePhotosOn ? fields : fields.filter(field => field !== "photos"));
  let place = new Place({ id: placeId });
  let rich = true;
  try {
    await place.fetchFields({ fields: withPhotos(RICH_FIELDS) });
  } catch {
    rich = false; // e.g. the key isn't allowed the higher tier: still show name, address and photos
    place = new Place({ id: placeId });
    await place.fetchFields({ fields: withPhotos(BASIC_FIELDS) });
  }

  // Place.isOpen() is beta-only in the Maps JS API, so work it out from the weekly hours in Boston time.
  const periods = place.regularOpeningHours?.periods;
  // "open" | "closes-soon" | "closed"; null when Google gave no hours (never shown as closed)
  const status = rich && periods?.length ? stopStatus({ periods }, new Date()) : null;

  // Google answered with nothing usable (e.g. the key refused this site): fail, so callers fall back to what they knew.
  if (!place.displayName && !place.location) throw new Error("No details for this place.");

  return {
    placeId,
    name: place.displayName || "",
    address: place.formattedAddress || "",
    point: place.location ? [place.location.lat(), place.location.lng()] : null,
    type: place.primaryTypeDisplayName || null,
    primaryType: place.primaryType || null,
    rating: Number.isFinite(place.rating) ? place.rating : null,
    ratingCount: place.userRatingCount ?? null,
    price: priceLabel(place.priceLevel),
    status: status === "unknown" ? null : status,
    hours: place.regularOpeningHours?.weekdayDescriptions ?? [],
    website: place.websiteURI || null,
    phone: place.nationalPhoneNumber || null,
    mapsUrl: place.googleMapsURI || googlePlaceLink(placeId),
    summary: typeof place.editorialSummary === "string" ? place.editorialSummary : place.editorialSummary?.text ?? null,
    photos: (place.photos ?? []).slice(0, 6).map(photo => ({
      src: photo.getURI({ maxWidth: 800, maxHeight: 600 }),
      authors: (photo.authorAttributions ?? []).map(author => ({ name: author.displayName || "Google Maps contributor", uri: author.uri || "" })),
    })),
    reviews: (place.reviews ?? []).slice(0, 3).map(review => ({
      author: review.authorAttribution?.displayName || "Google user",
      authorUri: review.authorAttribution?.uri || "",
      authorPhoto: review.authorAttribution?.photoURI || "",
      rating: review.rating ?? null,
      when: review.relativePublishTimeDescription || "",
      text: typeof review.text === "string" ? review.text : review.text?.text ?? "",
    })),
    attributions: place.attributions ?? [],
  };
}

/** Today's line from Google's Monday-first weekday descriptions, using Boston's day of the week. */
export function todaysHours(hours, now = new Date()) {
  if (!hours?.length) return null;
  const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long" }).format(now);
  const line = hours.find(text => text.startsWith(day));
  return line ? line.slice(day.length + 1).trim() : null;
}

// Just a place's first photo (a walk's cover when it's opened, a finished walk's favorites). Kept in memory for this
// page only: Google's terms don't allow storing photo URLs. Reuses a profile already fetched for the place card.
const photoCache = new Map();
const firstPhoto = (photo, size) => photo ? {
  src: photo.getURI({ maxWidth: size, maxHeight: size }),
  author: photo.authorAttributions?.[0] ? { name: photo.authorAttributions[0].displayName || "Google Maps contributor", uri: photo.authorAttributions[0].uri || "" } : null,
} : null;

// One photos lookup per place: the list card, walk page and arrival screen ask for different sizes of the same photo.
const photoLookups = new Map();
function lookupFirstPhoto(placeId) {
  if (!photoLookups.has(placeId)) {
    const request = (async () => {
      const maps = await loadGoogleMaps();
      const { Place } = await maps.importLibrary("places");
      const place = new Place({ id: placeId });
      await place.fetchFields({ fields: ["photos"] });
      return place.photos?.[0] ?? null;
    })().catch(error => { photoLookups.delete(placeId); throw error; });
    photoLookups.set(placeId, request);
  }
  return photoLookups.get(placeId);
}

/** { src, author } for a place's first photo (author: { name, uri } for the required credit), or null if it has none. */
export function fetchPlacePhoto(placeId, size = 240) {
  if (!googlePhotosOn || isOurs(placeId)) return Promise.resolve(null);
  const key = `${placeId}@${size}`;
  if (photoCache.has(key)) return photoCache.get(key);
  const request = (async () => {
    const profile = await cache.get(placeId)?.catch(() => null);
    if (profile) return profile.photos[0] ? { src: profile.photos[0].src, author: profile.photos[0].authors[0] ?? null } : null;
    return firstPhoto(await lookupFirstPhoto(placeId), size);
  })().catch(error => { photoCache.delete(key); throw error; });
  photoCache.set(key, request);
  return request;
}

// Just a place's Google type ("bakery", "museum"…), for its map pin. Reuses a profile already fetched for the place
// card; otherwise asks for that one field. Cached for the session.
const typeCache = new Map();
export function fetchPlaceType(placeId) {
  if (typeCache.has(placeId)) return typeCache.get(placeId);
  const request = (cache.has(placeId) || isOurs(placeId)
    ? fetchPlaceProfile(placeId).then(profile => profile.primaryType ?? null)
    : (async () => {
        const maps = await loadGoogleMaps();
        const { Place } = await maps.importLibrary("places");
        const place = new Place({ id: placeId });
        await place.fetchFields({ fields: ["primaryType"] });
        return place.primaryType || null;
      })()).catch(error => { typeCache.delete(placeId); throw error; });
  typeCache.set(placeId, request);
  return request;
}
