// Prototype only: Market to Harbor (the Dec 13 walk), arriving at stop 2. Stops copied from public/routes.json.
import { distanceInMeters } from "../../walks";

export const stops = [
  { name: "Boston Public Market", note: "New England vendors, grab lunch", placeId: "ChIJH5ZbaI9w44kR2DZHaiooMtk", point: [42.3616719, -71.0575375] },
  { name: "Rose Kennedy Greenway", note: "Walk the park toward the water", placeId: "ChIJNdGapYdw44kRI811C71Xmao", point: [42.3627003, -71.056709] },
  { name: "Long Wharf", note: "Harbor views off the Harborwalk", placeId: "ChIJiaZEVn1w44kRT-Riu2Bzf30", point: [42.3599853, -71.0496945] },
  { name: "New England Aquarium plaza", note: "Watch the harbor seals outside for free", placeId: "ChIJhdC_YH1w44kRSX0V1oo9pt0", point: [42.3592478, -71.0491475] },
];

export const step = 1; // arrived at stop 2 of 4
export const here = stops[step];
export const next = stops[step + 1];
export const visited = stops.slice(0, step + 1);
export const nextMinutes = Math.max(1, Math.round(distanceInMeters(here.point, next.point) / 75));
export const path = stops.map(stop => stop.point);
// TODO(founder): "Order: …" lines per stop. None yet, so the cards fall back to the stop's note.
export const order = null;
