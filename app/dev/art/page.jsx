"use client";
// Dev only: every illustration, whole and cropped square, as cards use them. A 404 in production builds.
import { notFound } from "next/navigation";
import { Scene, SCENE_NAMES } from "../../boston-art";
export default function ArtDev() {
  if (process.env.NODE_ENV === "production") notFound();
  return <main style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12, padding: 12 }}>
    {SCENE_NAMES.map(name => <figure key={name} style={{ margin: 0 }}>
      <span style={{ display: "flex", gap: 6, height: 160 }}><span style={{ flex: "1 1 0", minWidth: 0 }}><Scene name={name}/></span><span style={{ width: 60, height: 60 }}><Scene name={name}/></span></span>
      <figcaption>{name}</figcaption></figure>)}
  </main>;
}
