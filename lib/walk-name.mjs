// A walk nobody named is called after its ends, "Faneuil Hall to Charles Street", and the name follows the ends as the walk
// is changed. A name someone typed never changes by itself.
export const nameFromEnds = stops => `${stops[0].name} to ${stops.at(-1).name}`;

/** The name after a change. before: the places as they were at each step, newest last; ends are only ends with two or more. */
export function nameAfter(title, before, after) {
  const were = before.findLast(places => places.length > 1);
  if (!were || after.length < 2) return title;
  const name = nameFromEnds(were), rest = title.slice(name.length);
  return title.startsWith(name) && ["", ", your version"].includes(rest) ? nameFromEnds(after) + rest : title;
}
