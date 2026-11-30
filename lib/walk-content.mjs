// Founder-written walk content: finds between stops and "Order:" lines at stops.
// Everything marked TODO(founder) is a slot waiting for the founder's words. The app hides a find until it has a
// name, a hint and a point, and falls back to the stop's own note until a stop has an order line.

// Market to Harbor (the Dec 13 walk), by Google place id.
const MARKET = "ChIJH5ZbaI9w44kR2DZHaiooMtk";   // Boston Public Market
const GREENWAY = "ChIJNdGapYdw44kRI811C71Xmao"; // Rose Kennedy Greenway
const WHARF = "ChIJiaZEVn1w44kRT-Riu2Bzf30";    // Long Wharf
const AQUARIUM = "ChIJhdC_YH1w44kRSX0V1oo9pt0"; // New England Aquarium plaza

// A find sits on the stretch between two stops (from → to, by place id), so any walk that walks that stretch gets it.
// name: what it is. hint: one glanceable line ("Look down at …"). point: [lat, lng] where it is.
// why: optional "why it matters" line, shown once it's found. area: neighborhood, for the "Your Boston" album.
export const FINDS = [
  { id: "m2h-1", from: MARKET, to: GREENWAY, area: "Downtown Waterfront",
    name: null, hint: null, point: null, why: null }, // TODO(founder)
  { id: "m2h-2", from: GREENWAY, to: WHARF, area: "Downtown Waterfront",
    name: null, hint: null, point: null, why: null }, // TODO(founder)
  { id: "m2h-3", from: GREENWAY, to: WHARF, area: "Downtown Waterfront",
    name: null, hint: null, point: null, why: null }, // TODO(founder)
  { id: "m2h-4", from: WHARF, to: AQUARIUM, area: "Downtown Waterfront",
    name: null, hint: null, point: null, why: null }, // TODO(founder)
];

// What to order at a stop, by place id. Shown on the arrival card as "Order: …".
export const ORDER_LINES = {
  [MARKET]: null, // TODO(founder)
  [GREENWAY]: null, // TODO(founder) (a park: leave null if there's nothing to order)
  [WHARF]: null, // TODO(founder)
  [AQUARIUM]: null, // TODO(founder)
};
