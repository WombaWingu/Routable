// The map's look: a monochrome Google base map, blue routes and navy numbered stops.
// Google only applies `styles` to maps created without a mapId, so the map has none (see app/google-boston-map.jsx).

export const MONO_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#F4F4F2" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#1A1A1A" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#F4F4F2" }, { weight: 3 }] },
  { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#F4F4F2" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#D9D9D6" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#5E5E5A" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "poi.park", stylers: [{ visibility: "on" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#E2E3DD" }] },
  { featureType: "poi.park", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#4A4A46" }] },
  { featureType: "poi.attraction", stylers: [{ visibility: "on" }] },
  { featureType: "road", elementType: "geometry.fill", stylers: [{ color: "#FFFFFF" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#222222" }, { weight: 0.4 }] },
  { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "road.local", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "road.arterial", elementType: "labels.text.fill", stylers: [{ color: "#5E5E5A" }] },
  { featureType: "road.highway", elementType: "geometry.fill", stylers: [{ color: "#EBEBE8" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#D2D2CE" }, { weight: 0.5 }] },
  { featureType: "road.highway", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "transit.station.rail", stylers: [{ visibility: "on" }] },
  { featureType: "transit.station.bus", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.land_parcel", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.neighborhood", stylers: [{ visibility: "on" }] },
  { featureType: "administrative.neighborhood", elementType: "labels.text.stroke", stylers: [{ color: "#F4F4F2" }, { weight: 4 }] },
];

// Dark ("harbor at dusk"): the same rules re-valued: quiet slate land, roads visible but under the route, a deeper
// harbor, desaturated parks. Never invert() the map: that would also flip the route, the photos and the T colors.
export const DARK_MONO_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#202A32" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#B8C7CB" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#202A32" }, { weight: 3 }] },
  { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#202A32" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#102A37" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#9ABFCC" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "poi.park", stylers: [{ visibility: "on" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#26372F" }] },
  { featureType: "poi.park", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#ACCCB7" }] },
  { featureType: "poi.attraction", stylers: [{ visibility: "on" }] },
  { featureType: "road", elementType: "geometry.fill", stylers: [{ color: "#34414A" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#101820" }, { weight: 0.4 }] },
  { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "road.local", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "road.arterial", elementType: "labels.text.fill", stylers: [{ color: "#B8C7CB" }] },
  { featureType: "road.highway", elementType: "geometry.fill", stylers: [{ color: "#3B4953" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#101820" }, { weight: 0.5 }] },
  { featureType: "road.highway", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "transit.station.rail", stylers: [{ visibility: "on" }] },
  { featureType: "transit.station.bus", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.land_parcel", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.neighborhood", stylers: [{ visibility: "on" }] },
  { featureType: "administrative.neighborhood", elementType: "labels.text.stroke", stylers: [{ color: "#202A32" }, { weight: 4 }] },
];

// City and neighborhood names are drawn by us in the app's font (app/google-boston-map.jsx), so Google's are off.
// Street names (and highway shields) are off too: the map shows only our labels.
const OUR_AREA_LABELS = [
  { featureType: "administrative.locality", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.neighborhood", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "labels", stylers: [{ visibility: "off" }] },
  // water and natural-feature names (Charles River, Shawmut Peninsula) are ours too, so they sit on top of routes
  { featureType: "water", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "landscape.natural", elementType: "labels", stylers: [{ visibility: "off" }] },
];

/** Added from zoom 15: park and T station names are ours there (drawn on top of routes and markers), so Google's are off. */
export const HIDE_GOOGLE_PARK_T_NAMES = [
  { featureType: "poi.park", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "transit.station", elementType: "labels", stylers: [{ visibility: "off" }] },
];

// The three map modes, built from one base so light and dark keep the same visibility rules.
function modeStyles(mono) {
  return Object.freeze({
    /** Exploring: Google's place icons are off; our own markers (lib/nearby-places.mjs) take their place. */
    explore: [
      ...mono,
      { featureType: "poi.attraction", stylers: [{ visibility: "off" }] },
      ...OUR_AREA_LABELS,
    ],
    /** Exploring where our markers aren't loaded (area not searched, or Nearby Search failing): Google's own place icons. */
    googleIcons: [
      ...mono.filter(rule =>
        !(rule.featureType === "poi" && !rule.elementType)                                // "all places off"
        && !(rule.featureType === "poi.park" && rule.elementType === "labels.icon")),     // park icons off
      ...OUR_AREA_LABELS,
    ],
    /** With a walk open or a place selected, Google's own icons (attractions, T stations, highway shields) are hidden. */
    walkOpen: [
      ...mono,
      { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
      { featureType: "poi.attraction", stylers: [{ visibility: "off" }] },
      ...OUR_AREA_LABELS,
    ],
  });
}

/** Map styles by theme, then mode: MAP_STYLES.dark.walkOpen. */
export const MAP_STYLES = Object.freeze({ light: modeStyles(MONO_STYLE), dark: modeStyles(DARK_MONO_STYLE) });
export const EXPLORE_STYLE = MAP_STYLES.light.explore;
export const EXPLORE_GOOGLE_ICONS_STYLE = MAP_STYLES.light.googleIcons;
export const WALK_OPEN_STYLE = MAP_STYLES.light.walkOpen;

/** Google's own place icons only from this zoom in: farther out they crowd the map (the founder, 20 Dec). */
export const GOOGLE_ICONS_ZOOM = 16;
/** Which MAP_STYLES mode the map uses: a walk open, our markers (or no place icons, zoomed out), or Google's icons. */
export const styleMode = ({ focused, ownMarkers, zoom }) =>
  focused ? "walkOpen" : ownMarkers || zoom < GOOGLE_ICONS_ZOOM ? "explore" : "googleIcons";

/** Route and stop colors, shared by the map and (as CSS variables in app/styles.css) the rest of the UI. */
export const ROUTE_THEME = Object.freeze({
  line: "#5B6CF0",
  casing: "#FFFFFF",
  favorite: "#C2546B", // walks you've hearted (rose: 4.0:1 on the map; pink #DA8191 was too light)
  stop: "#1B2A4A",
  stopRing: "#5B6CF0",
  walked: "#22A06B",  // legs already walked and finished stops: a fresh green, lighter than the Green Line #00843D
  lineWeight: 6,     // heavier than the T lines' color stroke, so the walk is the subject when both show
  casingWeight: 10,
  popularWeightBoost: 1,
  dimOpacity: 0.35,  // routes other than the selected one
  draftOpacity: 0.7, // the editor's straight-line preview
  onLine: "#FFFFFF",  // marks drawn on a route-colored fill (stop number badges, the done check)
  gps: "#1A5FD0",    // where you are: darker than the route, so you stand out on it
  gpsRing: "#FFFFFF",
});

/** Route and stop colors by theme. Dark lifts the line, rose and green so they hold 3:1 on the dark roads; the navy
 * stop stays and gets the bright ring. Keep in step with the dark block in app/styles.css. */
export const ROUTE_THEMES = Object.freeze({
  light: ROUTE_THEME,
  dark: Object.freeze({
    ...ROUTE_THEME,
    line: "#7889FF",    // 3.4:1 on #34414A roads, 6.0:1 on its casing
    casing: "#0C151D",
    favorite: "#E68196", // 4.0:1 on the roads
    stopRing: "#7889FF", // 4.6:1 against the navy stop
    walked: "#6AA88B",  // a muted sage: quieter than the day green at night, still 3.8:1 on the roads
    onLine: "#0C151D",  // white fails on the lighter fills; the casing reads 6:1 or better on each
    gps: "#9ACBFF",
    gpsRing: "#0C151D",
  }),
});
export const routeTheme = theme => ROUTE_THEMES[theme] ?? ROUTE_THEME;

export const POPULAR_ROUTE_HALOS = [
  { extraWeight: 8, opacity: 0.22 },
];

/** A walk's line, the same on both maps: green once you've walked it, else rose once you've saved it. Those stand out at full strength, as the
 *  open one does, others are dimmed, and one you're still planning is a little lighter. `z`: what lies over what, from the ground up. */
export function lineLooks({ active, draft, popular, favorite, completed }, palette) {
  return {
    color: completed ? palette.walked : favorite ? palette.favorite : palette.line,
    opacity: draft ? palette.draftOpacity : active || popular || favorite || completed ? 1 : palette.dimOpacity,
    z: active ? 20 : draft ? 17 : completed ? 16 : favorite ? 14 : popular ? 10 : 4,
  };
}

// Show a shared stop once, even when several highlighted routes pass through it.
export function popularMapStops(walks, popularIds) {
  const stops = new Map();
  for (const walk of walks) {
    if (!popularIds?.has(walk.id)) continue;
    for (const stop of walk.stops) {
      if (!stop.point) continue;
      const key = stop.placeId ?? stop.point.join(",");
      if (!stops.has(key)) stops.set(key, { key, stop, walkId: walk.id });
    }
  }
  return [...stops.values()];
}

export const STOP_SIZE = 22;          // a numbered stop
export const STOP_SIZE_SELECTED = 28;
export const ICON_STOP_SIZE = 26;     // a stop showing its category icon (a little bigger so the icon reads)
export const ICON_STOP_SIZE_SELECTED = 32;

// ---------- category icons: Google place type -> icon ----------
// Line icons on a 24-unit grid, drawn white inside the stop circle.
export const ICON_PATHS = {
  restaurant: "M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-1.7 1-3 3.2-3 6v3h3v9M17 3v18",
  cafe: "M5 8h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V8zM16 9h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2",
  bakery: "M4 21h16M5 21v-7h14v7M5 14c2 1.5 4.5 1.5 7 0s5-1.5 7 0M12 14V10M12 7.5a1.3 1.3 0 0 1-1.3-1.3C10.7 5 12 4 12 4s1.3 1 1.3 2.2A1.3 1.3 0 0 1 12 7.5z",
  bar: "M6 6h9v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6zM15 9h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2M6 10h9",
  park: "M12 22v-6M12 2l6 9h-3l4 5H5l4-5H6z",
  museum: "M3 10h18M12 3 3 8h18zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18",
  books: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5zM19 19v2H6",
  shopping: "M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2",
  bridge: "M2 16h20M4 16v4M20 16v4M2 10c4 0 6 6 10 6s6-6 10-6M7 13.5V16M17 13.5V16",
  aquarium: "M3 12c3-4 8-5 12-3l4-3v12l-4-3c-4 2-9 1-12-3zM8 11.5v.01",
  church: "M12 2v4M10 4h4M7 21V11l5-4 5 4v10M3 21h18M10 21v-4h4v4",
  venue: "M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v10",
  landmark: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5l-5.3 2.9 1.2-6-4.5-4.1 6-.7z",
  hotel: "M3 18V6M3 13h18v5M21 18v-5a3 3 0 0 0-3-3h-7v3M7 10.5v.01",
  train: "M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM4 10h16M8 21l2-3M16 21l-2-3M8 14h.01M16 14h.01",
  street: "M12 3v18M5 5h11l3 2.5L16 10H5zM19 12H8l-3 2.5L8 17h11z",
  water: "M2 8c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 13c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 18c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2",
  place: "M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10zM12 11h.01",
};

const TYPE_ICON = [
  [/subway_station|light_rail_station|train_station|transit_station/, "train"],
  [/bakery|pastry|dessert|donut|cake|ice_cream|chocolate|confection/, "bakery"],
  [/cafe|coffee|tea_house/, "cafe"],
  [/bar$|^bar_|pub|brewery|winery|wine_bar|night_club/, "bar"],
  [/restaurant|food|diner|meal|pizza|sandwich|steak|sushi|ramen|bistro/, "restaurant"],
  [/park|garden|natural_feature|cemetery|hiking|beach|playground|dog_park|nature/, "park"],
  [/museum|gallery|art_studio/, "museum"],
  [/book|library/, "books"],
  [/market|store|shop|mall|boutique/, "shopping"],
  [/bridge/, "bridge"],
  [/aquarium|zoo/, "aquarium"],
  [/church|place_of_worship|mosque|synagogue|temple/, "church"],
  [/stadium|arena|venue|amphitheat|theater|theatre|concert|cinema|sports/, "venue"],
  [/attraction|landmark|monument|historical|tourist|plaza|observation/, "landmark"],
  [/hotel|lodging|inn|hostel/, "hotel"],
  [/government|city_hall|courthouse|capitol/, "landmark"],
  [/^route$|street_address/, "street"],
];

// Types too vague to trust (Google calls Piers Park a "sports_school"): fall back to the stop's name.
const VAGUE_TYPES = /^(intersection|premise|point_of_interest|establishment|sports_school|association_or_organization)$/;

// For stops Google gave no type: read the name ("Newbury Street", "South End dinner", "Charles River Esplanade").
const NAME_ICON = [
  [/dinner|lunch|food|pizza|taqueria|roast beef|restaurant|brunch/, "restaurant"],
  [/coffee|caf[eé]/, "cafe"],
  [/bakery|pastry|cannoli/, "bakery"],
  [/brewery|beer|\bbar\b/, "bar"],
  [/galler|guild|museum|\bart\b/, "museum"],
  [/book/, "books"],
  [/theat|cinema|rink|skate|stadium/, "venue"],
  [/market|flea|shop/, "shopping"],
  [/park|garden|esplanade|path|common|arboretum|\btrees?\b|\bhill\b/, "park"],
  [/wharf|harbor|pier|beach|riverbank|waterfront|pond|lake/, "water"],
  [/street|\bst\b|avenue|\bave\b|road|\brd\b|boulevard|lane|square|\brow\b/, "street"],
  [/state house|hall|monument|memorial|church|side$/, "landmark"],
];

/**
 * Which icon a stop gets: from its Google primaryType ("italian_restaurant" -> "restaurant"), else from its
 * name ("Newbury Street" -> "street"), else a plain place pin. Every stop gets one.
 */
export function placeIconFor(primaryType, name = "") {
  const type = String(primaryType ?? "").toLowerCase();
  if (type && !VAGUE_TYPES.test(type)) {
    const byType = TYPE_ICON.find(([pattern]) => pattern.test(type))?.[1];
    if (byType) return byType;
  }
  const text = String(name ?? "").toLowerCase();
  return NAME_ICON.find(([pattern]) => pattern.test(text))?.[1] ?? "place";
}

const iconCache = new Map();
const FONT = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";

/**
 * A stop marker as an SVG image: a navy circle with a blue ring holding the category icon (with a small blue
 * number badge so the order still shows) or just the number when the place has no category. A finished stop
 * on a walk is green with a white check. Favorite stops use rose, and stop 1 carries a heart so a hearted walk
 * doesn't rely on color alone; popular stops add a soft halo. An unnumbered
 * marker is used for a place on the overview map. Returns { url, width, height, anchor: [x, y] }. Cached.
 */
// completed: a walk you've finished, drawn in the walked green on the overview map (it wins over the favorite rose;
// the heart on stop 1 stays rose).
export function stopMarker(number, { icon = null, selected = false, done = false, favorite = false, popular = false, completed = false, theme = "light" } = {}) {
  const key = `${number}|${icon}|${selected}|${done}|${favorite}|${popular}|${completed}|${theme}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const palette = routeTheme(theme);
  const { stop, onLine } = palette;
  const line = completed ? palette.walked : favorite ? palette.favorite : palette.line;
  const stopRing = completed ? palette.walked : favorite ? palette.favorite : palette.stopRing;
  const showIcon = Boolean(icon && ICON_PATHS[icon]) && !done;
  const baseSize = showIcon ? (selected ? ICON_STOP_SIZE_SELECTED : ICON_STOP_SIZE) : (selected ? STOP_SIZE_SELECTED : STOP_SIZE);
  const size = baseSize + (popular && !selected ? 2 : 0);
  const padding = popular ? 4 : 0;
  const badge = showIcon && number != null ? 7 : 0;
  const width = size + badge + padding * 2, height = width;
  const cx = padding + size / 2, cy = padding + badge + size / 2, r = size / 2;
  let mark;
  if (done) {
    mark = `<path d="M${cx - size * 0.2} ${cy + size * 0.02} l${size * 0.13} ${size * 0.13} l${size * 0.27} -${size * 0.28}" fill="none" stroke="${onLine}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else if (showIcon) {
    const g = size * 0.54, scale = g / 24;
    mark = `<g transform="translate(${cx - g / 2} ${cy - g / 2}) scale(${scale})" fill="none" stroke="#FFFFFF" stroke-width="${(1.7 / scale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON_PATHS[icon]}"/></g>`;
    if (badge) {
      const badgeX = width - padding - badge, badgeY = padding + badge;
      mark += `<circle cx="${badgeX}" cy="${badgeY}" r="${badge - 0.5}" fill="${line}" stroke="${palette.casing}" stroke-width="1.5"/>`
        + `<text x="${badgeX}" y="${badgeY}" dy=".35em" text-anchor="middle" font-family="${FONT}" font-size="8.5" font-weight="700" fill="${onLine}">${number}</text>`;
    }
  } else {
    mark = `<text x="${cx}" y="${cy}" dy=".36em" text-anchor="middle" font-family="${FONT}" font-size="11" font-weight="500" fill="#FFFFFF">${number}</text>`;
  }
  if (favorite && number === 1) {
    const hx = cx + r * 0.55, hy = cy + r * 0.55;
    mark += `<path class="fav-heart" transform="translate(${hx - 4.5} ${hy - 4}) scale(.9)" d="M5 9C5 9 0 5.6 0 2.8A2.6 2.6 0 0 1 5 1.6A2.6 2.6 0 0 1 10 2.8C10 5.6 5 9 5 9Z" fill="${palette.favorite}" stroke="${palette.casing}" stroke-width="1.6" stroke-linejoin="round"/>`;
  }
  const halo = popular
    ? `<circle cx="${cx}" cy="${cy}" r="${r + padding}" fill="${line}" opacity=".35"/>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${halo}`
    + `<circle cx="${cx}" cy="${cy}" r="${r - 1.25}" fill="${done ? palette.walked : stop}" stroke="${stopRing}" stroke-width="2.5"/>${mark}</svg>`;
  const marker = { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`, width, height, anchor: [cx, cy] };
  iconCache.set(key, marker);
  return marker;
}

/**
 * The pin for a single place you're heading to (directions, a searched place): a teardrop in the place's
 * Google category color with its icon in white, like Google's own colored place pins. A reached stop fades.
 * Returns { url, width, height, anchor: [x, y] } with the anchor at the pin's tip. Cached.
 */
export function destinationPin(icon, color, { reached = false } = {}) {
  const key = `pin|${icon}|${color}|${reached}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const width = 34, height = 44, cx = 17, cy = 16, r = 14;
  const glyph = ICON_PATHS[icon] ?? ICON_PATHS.place;
  const g = 17, scale = g / 24;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" opacity="${reached ? 0.55 : 1}">`
    + `<path d="M${cx} ${height - 1.5} C${cx - 3} ${cy + r + 2} ${cx - r - 1.5} ${cy + 9} ${cx - r - 1.5} ${cy} A${r + 1.5} ${r + 1.5} 0 1 1 ${cx + r + 1.5} ${cy} C${cx + r + 1.5} ${cy + 9} ${cx + 3} ${cy + r + 2} ${cx} ${height - 1.5} Z" fill="${color}" stroke="#FFFFFF" stroke-width="2.5"/>`
    + `<g transform="translate(${cx - g / 2} ${cy - g / 2}) scale(${scale})" fill="none" stroke="#FFFFFF" stroke-width="${(1.9 / scale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"><path d="${glyph}"/></g></svg>`;
  const pin = { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`, width, height, anchor: [cx, height - 1.5] };
  iconCache.set(key, pin);
  return pin;
}
