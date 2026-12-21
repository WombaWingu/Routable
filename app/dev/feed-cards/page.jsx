"use client";

// Dev only: feed cards (with a photo, without one, a broken photo, saved, worst-case text) and the share photo picker,
// without a signed-in account or friends. Not linked from the app, and a 404 in production builds.

import { useState } from "react";
import { notFound } from "next/navigation";
import { ShareCard } from "../../shared-walk";
import { SharePhotoPicker } from "../../share-sheet";

const svgPhoto = (label, color) => `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="340"><rect width="640" height="340" fill="${color}"/><text x="320" y="185" font-size="40" text-anchor="middle" fill="white" font-family="sans-serif">${label}</text></svg>`)}`;

const stops = [
  { name: "Mike's Pastry", placeId: "p1", point: [42.3641693, -71.0542126] },
  { name: "Modern Pastry", placeId: "p2", point: [42.3632, -71.0546] },
  { name: "Bova's Bakery", placeId: "p3", point: [42.3651, -71.0567] },
];
const base = { owner: "friend", shared_on: new Date().toISOString().slice(0, 10), area: "North End", minutes: 70, stops, owner_profile: { display_name: "Maya" } };
const cards = [
  { ...base, id: "a", title: "Cannoli showdown", photo_path: "a" },
  { ...base, id: "b", title: "Harborwalk to the North End" },
  { ...base, id: "c", title: "A broken photo falls back to the route", photo_path: "c" },
  { ...base, id: "d", title: "Saturday afternoon from Haymarket all the way round to the waterfront and back up Hanover",
    owner_profile: { display_name: "Alexandria Montgomery-Featherstonehaugh" }, area: "Downtown Waterfront and North End" },
];
const photos = { a: svgPhoto("photo", "#0A7F95"), c: "/does-not-exist.jpg" };
const shots = [["1", "#C2546B"], ["2", "#0A7F95"], ["3", "#5B6CF0"]].map(([label, color], i) =>
  ({ photo: svgPhoto(label, color), at: `2026-12-02T20:0${i}:00Z`, to: "Long Wharf" }));
const noop = async () => {};
// a preset picture, an uploaded one, one that won't load (falls back to initials), and none
const avatars = { a: { src: "/profile-avatars/swan-boats.png", contain: true }, b: { src: svgPhoto("M", "#C2546B") },
  c: { src: "/does-not-exist.jpg" }, d: null };

export default function FeedCardsDev() {
  if (process.env.NODE_ENV === "production") notFound();
  const [saved, setSaved] = useState(new Set(["d"]));
  const [photo, setPhoto] = useState({ kind: "none" });
  return <main style={{ maxWidth: 520, margin: "0 auto", padding: 16, display: "grid", gap: 14 }}>
    <section className="activity">
      <SharePhotoPicker shots={shots} photo={photo} setPhoto={setPhoto} hasShared/>
    </section>
    <ol className="feed-list">
      {cards.map(share => <li key={share.id}>
        <ShareCard share={{ reactions: 0, comments: 0, ...share }} avatars={{ [share.owner_profile.avatar_path]: avatars[share.id]?.src }} photo={photos[share.photo_path] ?? null} saved={saved.has(share.id)}
          actions={{ open: noop, person: noop, react: noop, report: noop, unshare: noop, unfriend: noop, block: noop,
            save: () => setSaved(old => { const next = new Set(old); next.has(share.id) ? next.delete(share.id) : next.add(share.id); return next; }) }}/>
      </li>)}
    </ol>
  </main>;
}
