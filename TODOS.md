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

Deferred from /plan-ceo-review on 2026-12-10 (API cost balance). Revisit after the Dec 13 notes.

- **Our own cover photos for the curated walks.** A browse visit loads about 7 Google photos ($0.007 each after 1,000 free a month), so photos are the first limit we'd hit. Licensed or team-shot covers for the curated walks would remove most of them. Effort M (sourcing photos plus credits). Deferred because of the feature freeze until Dec 13.
- **Load reviews only when opened.** RICH_FIELDS (lib/place-profile.mjs:9-13) asks for reviews on every place tap, which bills at the highest Places tier. Fetch reviews only when the reviews section is opened. Effort S. It changes UI behaviour, so it waits until after the freeze.
