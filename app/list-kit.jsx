"use client";

// Everything that only our own list of places needs, in one piece of code that's fetched with it (useListKit in app/use-places-layer.js).
// The first screen carries none of it, with the switches on or off. A kit holds the list; while there's none, or when it can't be had, the
// same questions are answered from the places of our own walks.

import { PlacesNearby, PlacesSwitch, SpotFacts } from "./places-nearby";
import { eventNews, planBefore } from "../lib/around-event.mjs";
import { outdoorWindows } from "../lib/daylight.mjs";
import { daylightOn, listRules, openPlaces } from "../lib/features.mjs";
import { parksByDaylight } from "../lib/itinerary-data.mjs";
import { addMore, factsWith, listMatches, moreWalks, thirdMore } from "../lib/more-walks.mjs";
import { PLACE_FACTS } from "../lib/place-facts.mjs";
import { around, layerPlaces, listOf, spotsFor, wholeNames } from "../lib/places-layer.mjs";
import { checkWalk } from "../lib/walk-check.mjs";

export { loadOpenPlaces } from "../lib/open-places.mjs";

// Our list has woods and wilds in it: with it, outdoors is only suggested while there's light. Which places are fine after dark (`lit`) is the
// founder's to say: none yet.
if (daylightOn || openPlaces !== "off") parksByDaylight(outdoorWindows);

/** list: loadOpenPlaces' answer, or null. What it's allowed to suggest, and by which rules, are the switches in lib/features.mjs. */
export const kitFor = list => ({
  list,
  walks: (start, data, when, wants) => moreWalks(start, data, when, wants, list, openPlaces, listRules),
  thirds: (a, b, data, when, wants) => thirdMore(a, b, data, when, wants, list, openPlaces, listRules),
  ideas: (draft, data, when, wants) => addMore(draft, data, when, wants, list, openPlaces, listRules),
  before: (event, data, options) => planBefore(event, data, { ...options, list, level: openPlaces, policies: listRules }),
  facts: stops => factsWith(list, stops),
  search: query => listMatches(list, query, openPlaces),
  places: (curated, options) => layerPlaces(curated, list, PLACE_FACTS, options),
  seen: (places, view, stops) => wholeNames(around(spotsFor(places, view.zoom, stops), view), view),
  rows: listOf, check: checkWalk, news: eventNews,
  PlacesNearby, PlacesSwitch, SpotFacts,
});
