// Photo prompts for the walk between stops, worded for who you're with. Something to do together on the way,
// not a chore: one per stretch, skipping it is fine. Built in, so nothing waits on founder content.

export const PROMPTS = Object.freeze({
  date: [
    "Take one of both of you, wherever the street opens up",
    "Find the street you’d live on",
    "The best window on this block",
    "Something the other one hasn’t noticed yet",
    "A door you’d want to walk through",
    "The two of you in a reflection",
  ],
  friends: [
    "The weirdest sign on this block",
    "Recreate the pose of the nearest statue",
    "Something everyone walked right past",
    "Find a color that matches someone’s outfit",
    "The best name on a storefront",
    "A group shot with the city behind you",
  ],
  family: [
    "Something older than all of you",
    "The best door on this street",
    "A dog, a bird or a squirrel",
    "Whoever spots a clock first takes this one",
    "A street name you can’t pronounce",
    "Everyone in one shot, with the street behind you",
  ],
  none: [
    "Something you’d have walked past on any other day",
    "The best window on this block",
    "The oldest thing on this street",
    "A sign worth reading twice",
    "Where the light is good right now",
  ],
});

// The same prompt for the same stretch of the same walk (so it doesn't change on every render), different
// prompts down the walk.
export function promptFor(company, walkId, step) {
  const list = PROMPTS[company] ?? PROMPTS.none;
  let hash = step;
  for (const char of String(walkId)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return list[hash % list.length];
}
