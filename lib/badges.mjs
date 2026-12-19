// Badges on Profile: things you did, named. Earned only from history that's already true (finished walks and finds),
// shown only once earned, never as a grid of locked ones, a count, or "x of y" toward the next. Nothing to keep up.

const CAMBRIDGE_SIDE = /Harvard|Kendall|Central Square|Cambridge|Inman|Somerville|Union Square|Porter|Davis/i;
const bostonHour = iso => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" })
  .format(new Date(iso)));
const bostonMonth = iso => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "numeric" }).format(new Date(iso)));

// test(walk-so-far, completion, info) → true on the completion that earns it. Ordered as they read on Profile.
const BADGES = [
  { id: "first", name: "First walk", line: "Where it started", icon: "walk", test: (_, index) => index === 0 },
  { id: "friends", name: "Out with friends", line: "A walk you did together", icon: "heart",
    test: c => String(c.walkId).startsWith("lobby:") || c.category === "With friends" || (c.peopleWith ?? []).length > 0 },
  { id: "early", name: "Early start", line: "Finished before 9 am", icon: "sun", test: c => bostonHour(c.completedAt) >= 4 && bostonHour(c.completedAt) < 9 }, // 12:30 am is late, not early
  { id: "night", name: "After dark", line: "Finished after 8 pm", icon: "moon", test: c => bostonHour(c.completedAt) >= 20 || bostonHour(c.completedAt) < 4 },
  { id: "winter", name: "Winter coat", line: "A walk in winter", icon: "snow", test: c => [12, 1, 2].includes(bostonMonth(c.completedAt)) },
  { id: "water", name: "By the water", line: "A waterfront walk", icon: "waves", test: c => c.category === "Waterfront" },
  { id: "food", name: "Good eating", line: "A food walk", icon: "cone", test: c => c.category === "Food" },
  { id: "green", name: "Green space", line: "A walk through a park", icon: "leaf", test: c => c.category === "Nature" },
  { id: "river", name: "Both sides of the river", line: "Boston and Cambridge or Somerville", icon: "bridge",
    test: (c, index, seen) => seen.cambridge && seen.boston },
  { id: "again", name: "An old favorite", line: "The same walk, again", icon: "star", test: (c, index, seen) => seen.repeat },
  { id: "maker", name: "Your own walk", line: "A walk you made", icon: "pencil", test: c => String(c.walkId).startsWith("custom:") },
  { id: "ten", name: "Ten walks", line: "Ten times out the door", icon: "route", test: (_, index) => index === 9 },
];

/**
 * The badges earned, in the order above, each with the day it was earned (earnedAt) and the walk that earned it.
 * completions: profile.completions (any order). found: the finds record ({ [findId]: { foundAt } }).
 */
export function earnedBadges(completions = [], found = {}) {
  const ordered = [...completions].filter(c => c?.completedAt).sort((a, b) => String(a.completedAt).localeCompare(String(b.completedAt)));
  const earned = new Map();
  const walkIds = new Set();
  const seen = { cambridge: false, boston: false, repeat: false };
  ordered.forEach((completion, index) => {
    if (CAMBRIDGE_SIDE.test(completion.area ?? "")) seen.cambridge = true; else if (completion.area) seen.boston = true;
    seen.repeat = walkIds.has(completion.walkId);
    walkIds.add(completion.walkId);
    for (const badge of BADGES) if (!earned.has(badge.id) && badge.test(completion, index, seen))
      earned.set(badge.id, { earnedAt: completion.completedAt, title: completion.title });
  });
  const firstFind = Object.values(found ?? {}).map(entry => entry?.foundAt).filter(Boolean).sort()[0];
  const list = BADGES.filter(badge => earned.has(badge.id))
    .map(({ id, name, line, icon }) => ({ id, name, line, icon, ...earned.get(id) }));
  if (firstFind) list.push({ id: "find", name: "Sharp eyes", line: "Spotted a find on the way", icon: "image", earnedAt: firstFind, title: null });
  return list;
}
