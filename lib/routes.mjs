const foodPattern = /cannoli|cocoa|dessert|hot-pot|brewery|tea-party/i;
const waterfrontPattern = /harbor|waterfront|seaport|fan-pier|eastie|beach|esplanade|riverbank|smoot-bridge/i;
const naturePattern = /arboretum|fens|garden|cemetery|community-path|tree-lighting/i;
const shoppingPattern = /book|market|thrift|window-walk/i;
const culturePattern = /art|museum|library|freedom-trail|mit-corridor/i;

function categoryFor(plan) {
  const text = `${plan.slug || ""} ${plan.name || ""} ${plan.neighborhood || ""}`;
  if (foodPattern.test(text)) return "Food";
  if (waterfrontPattern.test(text)) return "Waterfront";
  if (naturePattern.test(text)) return "Nature";
  if (shoppingPattern.test(text)) return "Shopping";
  if (culturePattern.test(text)) return "Culture";
  return "City";
}

function symbolFor(category) {
  if (category === "Food") return "cone";
  if (category === "Waterfront") return "waves";
  return "route";
}

function normalizeStop(stop, index) {
  const rawLatitude = stop.latitude ?? stop.lat;
  const rawLongitude = stop.longitude ?? stop.lng;
  const latitude = Number(rawLatitude);
  const longitude = Number(rawLongitude);
  if (!stop.name || rawLatitude == null || rawLongitude == null
    || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;

  return {
    id: stop.id || stop.placeId || `${stop.name}-${index + 1}`,
    placeId: stop.placeId || null,
    priceLevel: stop.priceLevel ?? null,
    // place details from enrich: "Keep going" uses them for what fits next and what's open
    primaryType: stop.primaryType ?? null,
    hours: stop.hours ?? null,
    name: stop.name,
    address: stop.address || stop.query || "",
    note: stop.note || "A stop on this walk.",
    point: [latitude, longitude],
  };
}

function normalizeRoutePath(route, stops) {
  if (route?.type !== "LineString" || !Array.isArray(route.coordinates)) {
    return stops.map(stop => stop.point);
  }

  const path = route.coordinates.flatMap(coordinate => {
    if (!Array.isArray(coordinate) || coordinate.length < 2) return [];
    const [rawLongitude, rawLatitude] = coordinate;
    const latitude = Number(rawLatitude);
    const longitude = Number(rawLongitude);
    if (rawLatitude == null || rawLongitude == null
      || !Number.isFinite(latitude) || !Number.isFinite(longitude)
      || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return [];
    return [[latitude, longitude]];
  });

  return path.length >= 2 ? path : stops.map(stop => stop.point);
}

// Today in Boston as YYYY-MM-DD, so a season's dates compare as plain strings.
const bostonDay = date => date.toLocaleDateString("en-CA", { timeZone: "America/New_York" });

// A seasonal walk shows only between its season's start and end; one without a known start (a rink that hasn't
// announced its opening) stays hidden.
const inSeason = (season, day) => Boolean(season?.start) && day >= season.start && (!season.end || day <= season.end);

const plansIn = payload => Array.isArray(payload) ? payload : payload?.plans;
const planId = (plan, index) => plan.id || plan.slug || `route-${index + 1}`;

export function normalizeRoutePayload(payload, today = new Date()) {
  const plans = plansIn(payload);
  if (!Array.isArray(plans)) throw new Error("routes.json must contain a plans array.");
  const day = bostonDay(today);

  return plans.flatMap((plan, planIndex) => {
    if (plan.status && plan.status !== "active" && !(plan.status === "seasonal" && inSeason(plan.season, day))) return [];
    const orderedStops = [...(plan.stops || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const stops = orderedStops.map(normalizeStop).filter(Boolean);
    if (stops.length < 2) return [];

    const id = planId(plan, planIndex);
    const title = plan.title || plan.name || id;
    const area = plan.area || plan.neighborhood || "Boston";
    const category = plan.category || categoryFor(plan);
    const description = plan.description || `${stops.length} stops through ${area}: ${stops.map(stop => stop.name).join(", ")}.`;

    return [{
      id,
      title,
      area,
      category,
      symbol: plan.symbol || symbolFor(category),
      description,
      stops,
      path: normalizeRoutePath(plan.route, stops),
      source: "routes.json",
      durationMin: plan.durationMin ?? null,
      walkMi: plan.walkMi ?? null,
      cost: plan.cost ?? null,
      costNote: plan.costNote ?? null,
      tags: plan.tags || [],
      tStation: plan.tStation || null,
      tLines: plan.tLines || [],
      seasonal: plan.status === "seasonal", // in season now (out-of-season ones are left out above)
      hoursAsOf: payload?.generated ?? null, // when the stops' hours were collected (scripts/enrich.ts): said on the walk page
    }];
  });
}

/** { routes, ids }: the walks to show now, and every walk's id, the ones out of season too. */
export async function loadRoutes({ fetcher = fetch, signal } = {}) {
  const response = await fetcher("/routes.json", { signal, cache: "no-store" });
  if (!response.ok) throw new Error(`Couldn’t load routes.json (${response.status}).`);
  const payload = await response.json();
  return { routes: normalizeRoutePayload(payload), ids: new Set(plansIn(payload).map(planId)) };
}

/**
 * Whether a walk you took is known to be gone: your own that isn't in your walks, or a catalogue walk that isn't in the
 * catalogue (ids: null until it has loaded). A friend's (one you'd saved too), a link's or a suggestion may well still be there.
 */
export const walkIsGone = (walkId, ids) => Boolean(ids) && (walkId.startsWith("custom:") || (!walkId.includes(":") && !ids.has(walkId)));

export function filterRoutesByCategory(routes, disabledCategories) {
  const disabled = new Set(disabledCategories);
  return routes.filter(route => !disabled.has(route.category));
}

// "~$6 each" from a cost note that gives a total for a group ("About $18 for three"); null otherwise, never a guess.
const PEOPLE = { two: 2, three: 3, four: 4, five: 5, six: 6 };
export function perPersonCost(note) {
  const match = /about \$(\d+) for (\d+|two|three|four|five|six)\b/i.exec(note ?? "");
  if (!match) return null;
  const people = PEOPLE[match[2].toLowerCase()] ?? Number(match[2]);
  return people > 1 ? `~$${Math.round(Number(match[1]) / people)} each` : null;
}

export function routesForMap(routes, selectedId, routeResults = {}) {
  const visible = selectedId ? routes.filter(route => route.id === selectedId) : routes;
  return visible.map(route => routeResults[route.id] ? { ...route, ...routeResults[route.id] } : route);
}
