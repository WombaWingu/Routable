// What a delete's confirm adds to its question: what goes with the walk and what stays, in one sentence.

/**
 * logged: a walk you logged. taken: you've walked the saved walk being deleted.
 * shared: who can see the walk you took: "friends", "link" (friends too), "public" (everyone), null, or "unknown" when that couldn't be read.
 * goes: its account row goes, and the database deletes a share with its row. photos: there are photos taken on the way.
 */
export function deleteNote({ logged = false, taken = false, shared = null, goes = false, photos = false }) {
  if (logged) return "Its photos and anything you shared from it go too.";
  const who = { link: "friends and anyone with the link", public: "other people" }[shared] ?? "friends";
  const first = taken ? "the walks you took on it stay in your history"
    : shared === "unknown" ? goes && "anything you shared from it goes too"
    : shared && (goes ? `${who} won’t see it any more` : `it stays shared with ${who}`);
  const note = [first, photos && "photos taken on the way stay in Your Boston"].filter(Boolean).join(goes ? ", but " : ", and ");
  return note && `${note[0].toUpperCase()}${note.slice(1)}.`;
}
