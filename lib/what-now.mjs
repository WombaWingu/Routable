// The one line that answers "what now?" above the suggestions: the first next stop and how far it is, worded for
// who you're with. Built only from what the suggestion already carries (stop names, kinds, minutes), never invented.

const DATE_WORD = { sweet: "Dessert", drink: "A drink", outdoors: "A view", culture: "Something to see", food: "A bite" };
const minutes = n => `${n} ${n === 1 ? "minute" : "minutes"}`;
const MORE = ["", "one more", "two more", "three more"];

/** route: a suggestion from routesFromStart ({ stops: [{ name, group, walkMin }], walkMin }). Null when there's none. */
export function whatNowLine(route, company) {
  const first = route?.stops?.[0];
  if (!first) return null;
  const away = Math.max(1, Math.round(Number.isFinite(first.walkMin) ? first.walkMin : route.walkMin));
  const total = Math.max(away, Math.round(route.walkMin ?? away));
  const rest = route.stops.length - 1;
  if (company === "date") return `${DATE_WORD[first.group] ? `${DATE_WORD[first.group]} at ` : ""}${first.name}, ${minutes(away)} away`;
  if (company === "friends") return rest > 0 ? `${first.name} and ${MORE[rest] ?? `${rest} more`}, all within ${minutes(total)}`
    : `${first.name}, ${minutes(away)} away`;
  if (company === "family") return `An easy one: ${first.name}, ${minutes(away)} away`;
  if (company === "solo") return `At your own pace: ${first.name}, ${minutes(away)} away`;
  return `${first.name} first, ${minutes(away)} away`;
}
