// Photo dares for the walk between stops, worded for who you're with. Something to do together on the way,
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
  solo: [
    "Something you’d have walked past on any other day",
    "A window you’d stop at if nobody was waiting",
    "The oldest thing on this street",
    "A sign worth reading twice",
    "Where the light is good right now",
  ],
  none: [
    "Something you’d have walked past on any other day",
    "The best window on this block",
    "The oldest thing on this street",
    "A sign worth reading twice",
    "Where the light is good right now",
  ],
});

// Toward or away from a burying ground or memorial, a playful dare ("recreate the statue's pose") is wrong.
const QUIET = /burying ground|cemetery|graveyard|memorial/i;
export const isQuiet = stop => QUIET.test(stop?.name ?? "");
const QUIET_PROMPTS = [
  "Something carved by hand",
  "Light coming through the trees",
  "A quiet corner worth remembering",
  "The oldest lettering you can find",
];

// TODO(founder): a dare written for one stretch, keyed "<from placeId>><to placeId>", e.g. the fountain on the
// Greenway. A stretch with its own line always uses it; every other stretch falls back to the lists above.
export const STRETCH_PROMPTS = Object.freeze({});

// Color cameo: no color to pick before the walk. Once per walk, on one stretch between stops (never the way to the
// first stop), a color turns up unasked: "something blue on this block". No score, no streak; ignoring it is fine.
// The --hunt-* tokens color its swatch.
export const HUNT_COLORS = Object.freeze(["red", "yellow", "green", "blue", "white"]);
const HUNT_PROMPTS = [
  "Something {c} on this stretch",
  "The most {c} thing on this block",
  "{C}, up high",
  "{C} you’d usually walk past",
  "A tiny bit of {c}",
  "{C} with one of you in it",
];

// Who the dare is for, in front of it: "You two: find the street you’d live on".
const DARE = { date: "You two", friends: "Everyone", family: "Everyone" };
export const dareFor = company => DARE[company] ?? null;

// "I" on a solo walk, "we" with company, neither while nobody has said who's coming.
export const voiceOf = company => company === "solo" ? "i" : DARE[company] ? "we" : null;
export const hereLabel = company => ({ i: "I’m here", we: "We’re here" })[voiceOf(company)] ?? "I’m here"; // never a bare "Here": here meaning what?

/** The one stretch (into stop `step`) and color a walk's cameo uses, or null on a walk too short to have a stretch. */
export function cameoFor(walkId, stopCount) {
  if (stopCount < 2) return null;
  const step = 1 + seededOrder(stopCount - 1, `${walkId}:cameo`)[0];
  return { step, color: HUNT_COLORS[seededOrder(HUNT_COLORS.length, `${walkId}:cameo-color`)[0]] };
}

// One fixed shuffle per walk (so a prompt doesn't change on every render), walked through stretch by stretch:
// no prompt repeats until the list runs out.
function seededOrder(length, seedText) {
  let seed = 7;
  for (const char of String(seedText)) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const order = Array.from({ length }, (_, index) => index);
  for (let index = length - 1; index > 0; index--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const swap = seed % (index + 1);
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  return order;
}

// step: the stop you're walking to. from/to: the stretch's stops. hunt: a color from HUNT_COLORS, or null.
export function promptFor(company, walkId, step, { from = null, to = null, hunt = null } = {}) {
  const own = from?.placeId && to?.placeId ? STRETCH_PROMPTS[`${from.placeId}>${to.placeId}`] : null;
  if (own) return own;
  if (hunt) {
    const line = HUNT_PROMPTS[seededOrder(HUNT_PROMPTS.length, `${walkId}:hunt`)[step % HUNT_PROMPTS.length]];
    return line.replace("{c}", hunt).replace("{C}", hunt[0].toUpperCase() + hunt.slice(1));
  }
  const quiet = isQuiet(from) || isQuiet(to);
  const list = quiet ? QUIET_PROMPTS : PROMPTS[company] ?? PROMPTS.none;
  return list[seededOrder(list.length, `${walkId}:${quiet ? "quiet" : company}`)[step % list.length]];
}
