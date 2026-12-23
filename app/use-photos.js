"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { loadFound } from "../lib/finds.mjs";
import { onPhotos, photosVersion } from "../lib/own-storage.mjs";
import { loadWalkPhotos } from "../lib/stop-photos.mjs";

/** The photos there are to show, this browser's and the account's, read again when either changes: { album, found }. */
export function usePhotos() {
  const version = useSyncExternalStore(onPhotos, photosVersion, () => 0);
  const [kept, setKept] = useState({ album: {}, found: {} }); // read after the first render: none on the server
  useEffect(() => setKept({ album: loadWalkPhotos(), found: loadFound() }), [version]);
  return kept;
}
