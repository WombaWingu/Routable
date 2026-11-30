// Links that open one walk: https://<site>/?walk=<id>. Only premade walks are shareable;
// a person's own logged or custom walks stay private to their device and account.

export function walkLink(origin, id) {
  const url = new URL("/", origin);
  url.searchParams.set("walk", id);
  return url.href;
}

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
export async function shareWalk({ title, url }, nav = globalThis.navigator) {
  if (nav?.share) {
    try {
      await nav.share({ title, text: `${title} on Routable`, url });
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
    }
  }
  try {
    await nav.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}
