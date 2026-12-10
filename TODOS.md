# TODOS

Deferred from /plan-ceo-review on 2026-11-29 (plan: Dec 13 friend walk). Revisit after the Dec 13 notes.

- **Start here: preview routes on the map.** Draw each suggested route before you tap it. Effort M. Deferred to keep the 5th feature slot free during finals.
- **Group walk.** Friends join one walk and see each other's progress live (Supabase realtime). Effort L. Deferred because the Dec 13 walk is in person.

Parked from the collectibles brainstorm on 2026-11-29 (the curated-finds version is planned in docs/prompts/ui-round-3.md):

- **Group race for finds.** The first friend to photograph a find wins it. Needs shared state between phones.
- **Open "spot it" prompts.** Generic targets on any walk (a red door, a T sign). No curation needed, but less Boston-specific and hard to verify.
- **AI photo checking for finds.** Only worth it if the honor system plus a distance check gets abused.

Deferred from /qa on 2026-12-10 (live site):

- **Photo credit cut off on walk-list covers.** The credit chip shows "Joh…", "mo…". Google requires the photo's author to be shown; the walk page shows the full name. Low.
- **Welcome scene is blank without WebGL.** The 3D scene leaves an empty dark panel when WebGL fails (seen in a headless browser). Check on a real phone in low-power mode before adding a static fallback. Low.
