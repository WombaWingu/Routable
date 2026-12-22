// Links that open one walk: https://<site>/?walk=<id>. Only premade walks are shareable;
// a person's own logged or custom walks stay private to their device and account.

export function walkLink(origin, id) {
  const url = new URL("/", origin);
  url.searchParams.set("walk", id);
  return url.href;
}

/** A walk someone shared by link: https://<site>/?share=<uuid>. Revoked when they stop sharing it. */
export function shareLinkUrl(origin, shareId) {
  const url = new URL("/", origin);
  url.searchParams.set("share", shareId);
  return url.href;
}
export const shareIdFromSearch = search => new URLSearchParams(search).get("share")?.trim() || null;

export function walkIdFromSearch(search) {
  const id = new URLSearchParams(search).get("walk")?.trim();
  return id || null;
}

// The premade walk a link points to, or null when it's missing, unknown or private.
export function sharedWalk(catalogWalks, id) {
  if (!id || id.startsWith("logged:")) return null;
  return catalogWalks.find(walk => walk.id === id) ?? null;
}

// Native share sheet on phones; copies the link elsewhere. Returns what happened.
// text: what the share says (defaults to "<title> with ontheway"); url is optional for walks that have no public link.
// files: photos to send along, where the phone can share files (most phones can; desktops often can't).
export async function shareWalk({ title, url, text = `${title} with ontheway`, files = [] }, nav = globalThis.navigator) {
  if (nav?.share) {
    const withFiles = files.length > 0 && nav.canShare?.({ files }) ? { files } : {};
    try {
      await nav.share({ title, text, ...(url ? { url } : {}), ...withFiles });
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
    }
  }
  try {
    await nav.clipboard.writeText(url && text === `${title} with ontheway` ? url : [text, url].filter(Boolean).join(" "));
    return "copied";
  } catch {
    return "failed";
  }
}

// What sharing a finished walk says: "We did Cannoli Showdown with ontheway. Favorite stop: Modern Pastry. 4/5 finds."
// voice: "i" (solo), "we" (with company) or null (nobody said): "I did …", "We did …", "Just did …".
export function resultShareText({ title, endedAt = null, favorite, found = 0, total = 0, voice = null }) {
  return [endedAt ? `${{ i: "I walked", we: "We walked" }[voice] ?? "Just walked"} to ${endedAt} with ontheway.` // ended early: as far as it went
    : `${{ i: "I did", we: "We did" }[voice] ?? "Just did"} ${title} with ontheway.`, favorite ? `Favorite stop: ${favorite}.` : "", found ? `${found} ${found === 1 ? "find" : "finds"}.` : ""]
    .filter(Boolean).join(" ");
}
