// The one quiet line a finish card may carry. Only ever something already true, never announced ahead, never a
// count toward a goal: first, fifth and tenth walks, or a neighborhood that's new on your map. At most one line.

const COUNTS = { 1: "Your first walk", 5: "Your fifth walk", 10: "Your tenth walk", 25: "Your twenty-fifth walk", 50: "Your fiftieth walk" };

/** count: finished walks including this one. added: neighborhoods this walk added to your map. */
export function milestoneFor({ count = 0, added = [] } = {}) {
  if (COUNTS[count]) return COUNTS[count];
  if (added.length === 1) return `${added[0]} is new on your map`;
  if (added.length === 2) return `${added[0]} and ${added[1]} are new on your map`;
  if (added.length > 2) return `${added[0]} and ${added.length - 1} more neighborhoods are new on your map`;
  return null;
}
