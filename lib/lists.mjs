// Lists you make yourself ("Waterfront", "Bookshops", "Rainy days"): optional collections of walks, kept in the profile
// and synced with it (addendum §4). No goal, no size, no deadline: a list is never something to finish.

export const LIST_NAME_MAX = 40;

/** Adds a list, or returns the existing one with that name (case ignored). Returns { lists, id }. */
export function addList(lists = [], name, now = new Date(), id = `list:${globalThis.crypto.randomUUID()}`) {
  const clean = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, LIST_NAME_MAX);
  if (!clean) return { lists, id: null };
  const same = lists.find(list => list.name.toLowerCase() === clean.toLowerCase());
  if (same) return { lists, id: same.id };
  return { lists: [...lists, { id, name: clean, walkIds: [], createdAt: now.toISOString() }], id };
}

/** Puts a walk in a list, or takes it out if it's there. Newest first. */
export const toggleInList = (lists = [], listId, walkId, now = new Date()) => lists.map(list => list.id !== listId ? list
  : { ...list, editedAt: now.toISOString(), walkIds: list.walkIds.includes(walkId) ? list.walkIds.filter(id => id !== walkId) : [walkId, ...list.walkIds] });

export const removeList = (lists = [], listId) => lists.filter(list => list.id !== listId);

/** The lists a walk is in. */
export const listsWith = (lists = [], walkId) => lists.filter(list => list.walkIds.includes(walkId));
