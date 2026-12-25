// Switches set at build time in .env.local (or the host's env), so a risky part can be turned off with a redeploy.
// NEXT_PUBLIC_FEED=off hides the Feed tab, friends, sharing and the Friends map scope; walks work as before.
export const feedOn = process.env.NEXT_PUBLIC_FEED !== "off";
// NEXT_PUBLIC_SHARE_PHOTOS=on lets a share carry photos. Off until the role checks in
// supabase/verify-share-photos.sql pass against the live project.
export const sharePhotosOn = feedOn && process.env.NEXT_PUBLIC_SHARE_PHOTOS === "on";
// NEXT_PUBLIC_EVENTS=on shows "On this day": events on the day you pick, and walks that start where one ends.
export const eventsOn = process.env.NEXT_PUBLIC_EVENTS === "on";
// NEXT_PUBLIC_NAV_CAMERA=off turns the walking camera off: the map frames each step as before, north up.
export const navCameraOn = process.env.NEXT_PUBLIC_NAV_CAMERA !== "off";
// NEXT_PUBLIC_GOOGLE_MAP_ID: a JavaScript *vector* map ID with cloud styles (light and dark) matching lib/map-style.mjs.
// Only a vector map can turn heading-up; but Google ignores inline styles on a map with an ID, so without one the map
// stays raster with our own styles and the walking camera follows north up.
export const navMapId = navCameraOn ? process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || null : null;
// NEXT_PUBLIC_LOBBIES=on lets friends edit a walk together ("Edit with friends"). Needs the Feed (accounts and friends),
// and supabase/migrations/20261207022444_lobbies.sql applied.
export const lobbiesOn = feedOn && process.env.NEXT_PUBLIC_LOBBIES === "on";
// Emergency switches for Google spend, optional features first (a walk in progress keeps working):
// NEXT_PUBLIC_GOOGLE_DISCOVERY=off stops Nearby Search (the map shows Google's own place icons instead).
export const googleDiscoveryOn = process.env.NEXT_PUBLIC_GOOGLE_DISCOVERY !== "off";
// NEXT_PUBLIC_GOOGLE_PHOTOS=off stops Google place photos everywhere (walks show their route drawing).
export const googlePhotosOn = process.env.NEXT_PUBLIC_GOOGLE_PHOTOS !== "off";
// NEXT_PUBLIC_LEGAL=on shows the Terms, Privacy Policy and Community Guidelines in Settings. Off until the owner's legal
// review is done: the drafts live in docs/legal/, not on the site, and
// the pages the rows open (/terms, /privacy, /guidelines) are made from the approved text first.
export const legalOn = process.env.NEXT_PUBLIC_LEGAL === "on";
// NEXT_PUBLIC_SUPPORT_EMAIL: where "Contact" in Settings writes to. No row without one.
export const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || null;
// NEXT_PUBLIC_SOCIAL=on: captions, "I’d walk this", comments, people's pages, the conversation on a walk with friends, and
// deleting an account. Its four migrations (social_base to reports_and_moderation) are live. Off, sharing works as it did before.
// Community (walks shared with everyone) stays closed even then, until the 'community' switch in the database is on.
export const socialOn = feedOn && process.env.NEXT_PUBLIC_SOCIAL === "on";
// NEXT_PUBLIC_ITEM_SYNC=on keeps one record per walk, favorite and plan in the account instead of one row for all of them
// (app/use-saved.js). Off until supabase/migrations/20261219190000_profile_items.sql is live; steps and the way back:
// docs/architecture/deploy-and-rollback.md.
export const itemSyncOn = process.env.NEXT_PUBLIC_ITEM_SYNC === "on";
// NEXT_PUBLIC_KEEP_PHOTOS=on offers to keep the photos from your walks in your account (lib/kept-photos.mjs); nothing is
// sent before a person says yes. Needs item saving, and supabase/migrations/20261222130000_journey_photos.sql live.
export const keepPhotosOn = itemSyncOn && process.env.NEXT_PUBLIC_KEEP_PHOTOS === "on";
// NEXT_PUBLIC_RECOMMENDER=on picks walks with the founder's algorithm (lib/itinerary.mjs) instead of lib/suggest.mjs and
// lib/discover.mjs: the first screen's three (lib/for-you.mjs), and "Walks from here" with what you like, today's choices
// and hard limits (lib/outing.mjs). In .env.production since 22 Dec 2026, on the founder's word; the numbers it works with
// (lib/place-facts.mjs) are drafts, with a ✓ where the founder has checked the place.
export const recommenderOn = process.env.NEXT_PUBLIC_RECOMMENDER === "on";

// ---------- On in .env.production since 25 Dec 2026, on the founder's word, but for the two that say so ----------
// NEXT_PUBLIC_PLACES_LAYER=on: "Places" on the map while you put a walk together (lib/places-layer.mjs): what's around, from our own lists,
// to look at and add. Never a request to Google.
export const placesLayerOn = process.env.NEXT_PUBLIC_PLACES_LAYER === "on";
// NEXT_PUBLIC_OPEN_PLACES: our own list of places (docs/architecture/places.md) in suggested walks, only where the walks we made
// ourselves give fewer than three. "checked": places a person has looked at. "preview": also those two sources agree on, for
// looking at ourselves, never for a release. Anything else is off, and the list isn't even loaded for it.
export const openPlaces = ["checked", "preview"].includes(process.env.NEXT_PUBLIC_OPEN_PLACES) ? process.env.NEXT_PUBLIC_OPEN_PLACES : "off";
// Not set: NEXT_PUBLIC_LIST_RULES=near,once: which of the rules in lib/more-walks.mjs (POLICIES) those walks are put together with, by name; "none" for
// none of them. Without it, the four they were built with (ASKED). Each is a change to what's recommended and has the founder's yes, or not, by itself.
export const listRules = process.env.NEXT_PUBLIC_LIST_RULES?.split(",").map(name => name.trim()).filter(Boolean);
// Off, nobody has said yes: NEXT_PUBLIC_DAYLIGHT=on: a park nobody listed hours for is suggested only while there's light and, where the city runs it, only when it may be
// entered, instead of from six to nine all year (lib/daylight.mjs; docs/architecture/temporal-data.md). Dark is never called closed.
// For our own walks: those from the list keep out of the dark without it.
export const daylightOn = process.env.NEXT_PUBLIC_DAYLIGHT === "on";
// NEXT_PUBLIC_EVENT_PLANS=on: "Walk before it" beside "Walk after it": walks that end at an event's door in time (lib/around-event.mjs),
// and a kept one that says when its event has moved or gone. Your own events and the city's; needs NEXT_PUBLIC_EVENTS.
export const eventPlansOn = eventsOn && process.env.NEXT_PUBLIC_EVENT_PLANS === "on";
// NEXT_PUBLIC_LIVING_CITY=on: your walks as lights on a Boston of our own, in Me and at the end of a replay (docs/architecture/living-city.md).
export const livingCityOn = process.env.NEXT_PUBLIC_LIVING_CITY === "on";
