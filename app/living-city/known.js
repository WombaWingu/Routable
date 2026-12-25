// Where your places are, for Me and for the end of a replay: our own list, and what it doesn't have looked up by its name (lib/place-names.mjs).
import { findNames } from "../../lib/place-names.mjs";
import { loadOpenPlaces } from "../../lib/open-places.mjs";
import { unknownNames } from "../../lib/visits.mjs";

const PATIENCE = 3000; // ms: names that take longer stay unknown this time. The lights we're sure of don't wait for them
/** The list placesVisited needs: { …loadOpenPlaces', found, looked: the names somebody has looked up }. had: the one there is; it's given back as it was when there's nothing new to look up. Rejects without our list. */
export async function knownPlaces(completions, walks, had = null) {
  const list = had ?? await loadOpenPlaces(), names = unknownNames(completions, walks, list).filter(name => !list.looked?.has(name));
  if (!names.length) return list;
  const found = await Promise.race([findNames(names), new Promise(then => setTimeout(then, PATIENCE, new Map()))]);
  return { ...list, found: new Map([...list.found ?? [], ...found]), looked: new Set([...list.looked ?? [], ...names]) };
}
