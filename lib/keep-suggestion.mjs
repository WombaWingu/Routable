import { stillPlanned } from "./walk-days.mjs";

/**
 * A walk suggested to you is in no list. So what you keep of it, your heart or the day you gave it, has to keep the walk as well,
 * or after a reload it points at nothing. `change` is what's about to change in the profile. Returns it with the walk put among your
 * own, without the opening hours Google gave its stops, or taken out again once you've let go of both. A day you've walked is done and
 * holds nothing, though it's still in the profile; walking it takes nothing away by itself either.
 */
export function withSuggestion(profile, change, walk) {
  if (!walk.id.startsWith("preview:")) return change;
  const { favorites = [], plans = [], completions = [], customWalks = [], removed = [] } = { ...profile, ...change };
  const wanted = favorites.includes(walk.id) || stillPlanned(plans, completions).some(plan => plan.walkId === walk.id), kept = customWalks.some(item => item.id === walk.id);
  if (wanted === kept) return change;
  return wanted ? { ...change, customWalks: [...customWalks, { ...walk, stops: walk.stops.map(({ hours: _google, ...stop }) => stop) }], removed: removed.filter(id => id !== walk.id) }
    : { ...change, customWalks: customWalks.filter(item => item.id !== walk.id), removed: [...removed, walk.id] };
}
