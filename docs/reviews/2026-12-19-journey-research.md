# Journey research: Mobbin benchmarks and Design Arc, 19 December 2026

What was inspected: Mobbin iOS flow previews (evenly spaced screens per flow, low-res). These are product **patterns**, not proof of conversion or retention. Nothing here is copied: no layouts, copy, assets or brands.

## Sources inspected

| App, flow | Screens seen | Useful principle | Rejected |
|---|---|---|---|
| AllTrails, Filtering trails ([1](https://mobbin.com/flows/be0ecd51-e871-4d45-87b8-5fd011db4de0), [2](https://mobbin.com/flows/d890ab02-de8e-4041-aaf7-be1b95f2de09)) | 4 of 11, 5 of 15 | (a) The filter sheet's button carries the live result count ("Show 65 trails"). (b) Chosen filters become removable chips on the list. (c) Accessibility is a filter group (wheelchair, stroller, paved). | Star ratings and "45 new activities" social counts on every card. Routable shows no fabricated or popularity-as-quality signals. |
| Beli, Feed and Liking ([1](https://mobbin.com/flows/1f104d4c-33de-4d74-848d-0f7dc0a643c5), [2](https://mobbin.com/flows/24c989c0-b066-4f6e-b3f8-cd01b24b8eb1)) | 3 of 8, 2 of 2 | Each feed item names the friend, the place and who they went with, and carries a bookmark (save for later) beside the social actions. | Leaderboard tab, numeric scores, "3 invites left" unlock gamification, likes counts. The plan forbids rankings that create obligation. |
| Wanderlog, Saving a location; Adding a place ([1](https://mobbin.com/flows/609c277f-7cba-45a8-83c3-9e26d0a921bc), [2](https://mobbin.com/flows/23c441df-12a9-46ab-a60e-19b43fcc65dd)) | 3 of 3, 3 of 6 | Saving a place asks **where it goes**: a list *or a day*. A place becomes a plan in one sheet. | A dense multi-section trip document; too heavy for a two-hour walk. |
| Polarsteps, Trip detail; Marking visited ([1](https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff), [2](https://mobbin.com/flows/bea22d1a-d3a5-4aa4-9533-3fc4b41cf404)) | 2 of 2, 3 of 4 | The archive is a map of places actually visited (check-marked stops). The trip end is a dated, named moment. | Stats banner (miles, views, likes) and the paid Travel Book upsell. |
| Letterboxd, Adding a film to diary ([1](https://mobbin.com/flows/8e45b2f5-0680-40de-8d2c-ff1015c03dae)) | 4 of 10 | Logging is one sheet: date, optional like, optional words, Save. Confirmation is a single quiet line ("added to your diary") and you're back where you were. | Five-star rating as a required-looking row. |
| Partiful, Home and invites ([1](https://mobbin.com/flows/7d464237-d9cd-4546-a8b5-4663c03f75b9)) | 3 of 3 | **"Next Up" leads Home: your dated plans first, before anything trending.** Invites are separate from general activity. | "Trending in the Bay" counts, notification badges as pull. |

Earlier (phase 0): Google Maps and Apple-style walking navigation for the walking screen. Plan §1 inspected Hypelist, Mozi, Garmin and Strava.

**Not inspected:** full-resolution screens, and any flow past what the previews showed. Version and date: Mobbin's capture, as served on 19 Dec 2026.

## Design Arc per journey

Each journey lists: where Routable stands, three directions, the choice, and why.

### Return (weakest: chosen for this round)
**Today:** "Pick a day" saved a day, but Home showed it **only on that day**. So for 13 of the 14 days you could pick, a saved walk was invisible. The plan's "My next walk" queue was missing (gap analysis §2).
- **A. A Plans tab.** Rejected: it adds a competing entry point, and the plan asks for one way to start.
- **B. A reminder notification.** Rejected: the plan says no default notifications; reminders only when asked.
- **C. "Next up" above Find a walk (chosen).** Dated plans from today on, soonest first, at most three. Today's row keeps the filled lagoon; later days are a quiet outlined row. One tap opens the walk. Precedent: Partiful's Next Up (plans lead Home); Wanderlog (a saved place can go to a day). Evidence for the plan's **H5** ("user-selected plans lower planning friction") needs a pilot measure: starts from Next up. Today's start source is `"today"` in `walk_events.origin`.

**Shipped:** `lib/walk-days.mjs nextUp` (unit test: order, Today/Tomorrow/weekday/date labels, past and undated left out). `e2e/next-up.spec.mjs` covers save for tomorrow at 3 pm, then Home shows "Tomorrow, around 3 pm", then one tap opens the walk. Screenshot `shots/2026-12-19-next-up.png`. Impeccable detector on the running app: no findings.

### Discovery
**Today:** Find a walk, then Near me / Pick a place, then Right now (3 picks with reasons), then the list. Filters exist, but the sheet doesn't show the result count, and there's no accessibility group (no data).
- A. AllTrails-style rich filter sheet: rejected as the default; it turns a 2-hour walk decision into a form.
- B. Intent-only (Walking with + time), no filters: rejected; it removes control.
- **C. Keep intent first; add the live count to the filter button and removable chips (proposed, next).** Accessibility filters wait on real step-free data. Labelling unverified stops as accessible would be dishonest.

> **Correction (lead, 19 Dec, Mobbin audit):** both were already built. The Filters sheet's button has read "Show N walks" since 29 Nov (`5e3429f`), and active filters have shown as removable chips since the first commit. So this finding changed nothing. See `docs/reviews/2026-12-19-mobbin-usage-audit.md` §5.

### Planning (Pick a place)
**Today:** one or two anchors, reasons in two lines, undo, up/down plus drag. **Gap:** "popularity" means "appears in many walks" (plan §3 forbids calling it popularity). Weights also differ from the plan.
- **Proposed:** relabel to what it measures ("on N Routable walks") or drop it from the reason text. Keep the weights until fixtures show a better order. The plan's weights are a hypothesis, not data.

### Friends feed
**Today:** username requests, invite link, Try this walk, Save for later, labelled Explore. RLS proven (23/23).
- Beli shows the value of "who with" plus a save button on each item; Routable already has the save. **Rejected:** scores, likes counts, leaderboards.
- **Gap that matters more than visuals:** 8 accounts exist; the feed's value can't be judged until there are real friends. Plan Phase 4: prioritise curated Explore while the network is sparse. Explore is already separate.

### Completion
**Today:** an honest save state, idempotent, deletable. **Gap:** ending a walk early records nothing (no partial walk).
- Letterboxd's lesson: one sheet, one line of confirmation, back to where you were.
- **Proposed (next):** "End walk" keeps a partial record ("2 of 4 stops"), shown as partial in Your Boston, never as completed.

### Your Boston
**Today:** history, Log a past walk, export, delete. Polarsteps' lesson: the archive is the map of reached places. Your Boston already shows reached stops and areas without a denominator. **No change this round.**

## Not done, and why
- **SVG Lab and Design Arc as tools:** not available in this session. Directions were compared in writing, and validated on the rendered app instead (the plan's stated fallback).
- **A second reviewer and real users:** none. Nothing here is called validated.
