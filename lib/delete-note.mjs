// What a delete's confirm adds to its question: what goes with the walk and what stays, in one sentence.

/**
 * logged: a walk you logged. taken: you've walked the saved walk being deleted.
 * shared: who can see the walk you took: "friends", "link" (friends too), "public" (everyone), null, or "unknown" when that couldn't be read.
 * goes: its account row goes, and the database deletes a share with its row. photos: there are photos taken on the way
 * ("go": on the walk you took that's being deleted; true: on times you walked this saved walk, and those stay).
 */
export function deleteNote({ logged = false, taken = false, shared = null, goes = false, photos = false }) {
  if (logged) return "Its photos and anything you shared from it go too.";
  const who = { link: "friends and anyone with the link", public: "other people" }[shared] ?? "friends";
  const first = taken ? "the walks you took on it stay in your history"
    : shared === "unknown" ? goes && "anything you shared from it goes too"
    : shared && (goes ? `${who} won’t see it any more` : `it stays shared with ${who}`);
  const note = [first, photos && `photos taken on the way ${photos === "go" ? "are deleted too" : "stay in Your Boston"}`].filter(Boolean).join(photos === "go" && !goes ? ", but " : ", and "); // "It stays shared with friends, but photos … are deleted too"
  return note && `${note[0].toUpperCase()}${note.slice(1)}.`;
}

/** What deleting one photo does. kept: it's in the account, or on its way there. shared: the walk it's from is shared. */
export const photoNote = ({ kept = false, shared = false }) => [
  kept ? "This deletes the photo from your account and every phone you sign in on." : "This deletes the photo from this browser, the only place it’s kept.",
  shared && "If you shared it, stop sharing the walk to take it off there too."].filter(Boolean).join(" ");
