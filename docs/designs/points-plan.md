# Routable — Winning back the missing points

## UI/UX improvement plan · Revised

**Baseline:** Third two-reviewer `/impeccable critique` at 390×844, November 30, 2026.

**Current result:** 28/40 · No P0s · Two P1s

**Release target:** 32+/40 · No P0s · At most one P1

**Internal quality target:** 34–35/40, providing margin against reviewer variability.

Snapshot: `.impeccable/critique/2026-11-30T20-50-06Z__app-page-jsx.md`

---

## 1. Objective

Make Routable feel dependable, intuitive, and consistent throughout the entire walking experience, from discovering a walk to completing it.

The objective is not simply to improve the critique score. It is to eliminate moments where users:

- Don't know whether an action worked.
- Don't understand their current state.
- Lose progress or context unexpectedly.
- Cannot recover from an error.
- Struggle to operate the interface while walking.
- Encounter inconsistent behavior between different walk types.

### Guiding principles

1. Every action is acknowledged.
2. Every state is understandable.
3. Every recoverable mistake has a recovery path.
4. The same concept behaves consistently everywhere.
5. The interface must work while moving, outdoors, and one-handed.
6. Accessibility is part of implementation, not a finishing task.
7. Remove unnecessary complexity before adding new functionality.

### Design constraints

- Preserve Routable's existing visual identity.
- Reuse existing components, tokens, and interaction patterns.
- Avoid unnecessary new components or dependencies.
- Prefer progressive disclosure over additional permanent UI.
- Follow `DESIGN.md` motion guidance.
- Keep the December 13 release scope focused.

---

## 2. Understanding the current score

The same implementation has received scores of 25, 26, and 28 without intervening code changes.

This suggests meaningful reviewer variability. The highest score should not be treated as a guaranteed baseline, and the observed spread should not be treated as a formal statistical confidence interval.

Plan for improvements that are clearly observable, independently verifiable, and meaningful to users.

| Heuristic | Current | Target |
|---|---:|---:|
| H1 — Visibility of system status | 3 | 4 |
| H2 — Match with the real world | 3 | 4 |
| H3 — User control and freedom | 3 | 4 |
| H4 — Consistency and standards | 2 | 3–4 |
| H5 — Error prevention | 3 | 4 |
| H6 — Recognition rather than recall | 3 | 4 |
| H7 — Flexibility and efficiency | 3 | 3–4 |
| H8 — Aesthetic and minimalist design | 3 | 3–4 |
| H9 — Error recognition and recovery | 2 | 3–4 |
| H10 — Help and documentation | 3 | 3–4 |

Heuristic improvements overlap. Estimated point gains are planning guidance, not guaranteed additive results.

---

# 3. Workstreams

## A. One walk, one identity

**Priority:** Critical  
**Primary heuristics:** H4, H2  
**Estimated effort:** Small

A catalog, suggested, or custom walk should feel like the same product entity regardless of how it was created.

### A1. Draw the route line for every walk type

The map currently draws lines from `availableWalks`, excluding suggested walks in certain states.

- Review the `mapWalks` memo in `app/page.jsx`.
- Include `previewWalk` when a suggested or custom walk is open.
- Avoid duplicate route rendering.
- Remove stale route lines when switching walks.
- Ensure the preview and active walk represent the correct route.
- Do not display an invented route if route geometry is unavailable.

This addresses an existing P1.

### A2. One consistent walk name

Generate suggested walk titles using the actual first and final stops, including the starting place.

Example:

“Boston Public Market to Bova's Bakery”

Use the same name across suggestion cards, walk previews, navigation, arrival screens, completion summaries, and sharing.

Preserve editorial names for catalog walks.

### A3. Share on every walk page

Expose Share consistently across catalog, suggested, and custom walks.

- Catalog walks retain their existing public links.
- Suggested and custom walks use the existing `shareWalk` text-only path when a public link is unavailable.
- Provide a copy-text fallback if native sharing is unavailable.
- Confirm successful copying.
- Do not share the user's live location or private information automatically.

### A4. Ask for the favorite once

Investigate why reviewers encountered both “Favorite so far?” and “Favorite stop?”

Prefer a single favorite question at completion, after the user has experienced the walk.

If the mid-walk question serves an existing product purpose:

- Preserve the selection through `pick`.
- Preselect it on completion.
- Allow changes without requiring another answer.
- Never require a favorite to finish the walk.

### A5. Credits look like credits

Separate photo attribution from place identity.

- Small camera glyph and `--text-xs`.
- Bottom-right placement over the photograph.
- Readable scrim on photographs and loading placeholders.
- Minimum 44px interactive hit area.
- Ensure attribution does not overlap other controls.
- Preserve attribution and linking requirements.

### A6. Active bottom navigation

The active tab receives:

- `--ink` foreground.
- A 3px indicator beneath its label.
- A programmatically identifiable current state.
- No decorative animation.

The active state must remain distinguishable without relying solely on color.

### Acceptance criteria

- Every walk type displays its correct route when geometry is available.
- Switching walks never leaves an unrelated route visible.
- Walk names remain consistent across all relevant screens.
- Every walk type can be shared.
- Favorite selection is optional and never unnecessarily repeated.
- Photo credits cannot be mistaken for place names.
- The active navigation destination is immediately recognizable.

---

## B. Every tap answers at once

**Priority:** Critical  
**Primary heuristic:** H1  
**Estimated effort:** Small–Medium

Users must never wonder whether Routable received their input.

### B1. Immediate suggested-walk feedback

On tapping a suggested walk:

- Apply `:active` scale 0.97 with the existing 160ms `--ease-out` timing.
- Immediately replace the duration with the existing spinner and “Building your walk…”
- Prevent duplicate generation requests.
- Preserve the card's dimensions to avoid layout shifts.
- Keep unrelated navigation available where possible.

If the request takes unusually long, communicate that it is still running.

If generation fails, restore the card's interactive state and show:

“Couldn't build this walk. Try again.”

Provide Retry and retain the user's original selection.

If the user navigates away, cancel the request where supported or ignore its stale result.

Do not allow a completed background request to unexpectedly reopen a dismissed walk.

Avoid adding a skeleton sheet for the typical 1–3 second wait.

This addresses the second existing P1.

### B2. Consistent stop numbering

Use “Stop 1 of 4” from the beginning.

Remove the special-case “First stop” terminology.

Stop numbering must stay consistent with the actual itinerary, including skipped stops.

### B3. Arrival progress

Add the Ticket prototype's progress row from git history (`ae3ef83`) beneath the arrival card's place name.

Communicate:

- Completed stops.
- Current stop.
- Upcoming stops.
- Skipped stops, if supported.

Only the changed indicator animates, using the existing 160ms timing.

Provide an accessible textual equivalent, such as “Stop 2 of 4, one stop visited.”

For long itineraries, use a compact numerical progress representation instead of overflowing dots.

### B4. Map loading and failure states

Replace the blank grey loading canvas with the existing `route-thumb` shimmer colors using `.map[data-loaded]`.

Distinguish between:

- Map loading.
- Map ready.
- Map unavailable.
- Connection interrupted.

When the map cannot load, show a clear message and Retry action.

Keep the stop list and other available walk information usable without the map.

Do not let the placeholder obscure a map that is already usable.

### Acceptance criteria

- A tap produces visible feedback by the next rendered frame under normal conditions.
- Duplicate taps do not create duplicate requests.
- Failed requests never leave permanent spinners.
- Late responses do not override current user intent.
- Walk progress is visible from the first stop.
- Users can distinguish a loading map from an unavailable map.
- Reduced-motion preferences are respected.

---

## C. Ways out and back

**Priority:** High  
**Primary heuristic:** H3  
**Estimated effort:** Medium

Users should always understand how to leave, resume, or recover their current activity.

### C1. End on the arrival card

Add the existing `EndButton` to the arrival card as a secondary action beside “Walk to…”

Keep continuing the walk visually dominant.

Use the same termination behavior across arrival and walking states.

### C2. Recover an accidentally ended walk

Replace the silent “Walk ended” notice with:

“Walk ended at stop 2 of 4 · Resume”

Reuse the existing `ArrivalToast` interaction pattern where appropriate.

- Entrance: 200ms rise.
- Exit: 150ms.
- Toast visibility: approximately 5 seconds.

The toast must not be the only recovery mechanism.

Keep Resume available in an appropriate existing surface after the toast disappears, until the user intentionally discards the walk, completes it, or replaces it with another active walk.

Resume must restore the relevant walk state:

- Walk identity and itinerary.
- Current stop.
- Walking or arrival state.
- Visited and skipped stops.
- Favorite selection.
- Relevant route information.
- Progress and elapsed-time data, if recorded.

Reacquire location when required rather than restoring stale coordinates as current.

Avoid duplicate completion or activity records.

### C3. Preserve search context

“Start here” must not silently clear the user's search.

Preserve:

- Search query.
- Applied filters.
- Search position, where practical.

Clear the contextual “Walks from…” panel when the user changes tabs, performs a different search, or opens another walk.

Returning from a suggestion should restore the previous discovery context.

### C4. Improve End confirmation

Retain the existing two-step confirmation unless testing demonstrates a clearer alternative.

Replace the arbitrary eight-second reset with explicit dismissal behavior.

Disarm confirmation when:

- The user cancels or taps elsewhere.
- The active stop or screen changes.
- The app is backgrounded.
- The walking session changes.

Never leave a destructive action unexpectedly armed after an interruption.

### Acceptance criteria

- End is available from both walking and arrival states.
- An accidentally ended walk remains recoverable after the toast disappears.
- Resume restores the same meaningful progress.
- Ending and resuming cannot duplicate activity records.
- Search context is preserved.
- Interrupted confirmation states cannot cause unexpected termination.

---

## D. Errors that explain what happened

**Priority:** High  
**Primary heuristics:** H9, H2  
**Estimated effort:** Small–Medium

Every error should explain what happened and offer a useful next step.

### D1. Contextual empty search

When no filters are applied:

“No walks or places match ‘zzqx’.”

Provide:

- Clear search.
- Up to three popular walks.
- Relevant neighborhood suggestions.

Clearly distinguish recommendations from actual search matches.

Avoid presenting a large collection of chips that recreates the original clutter.

### D2. Filters hiding results

When filters genuinely exclude otherwise matching results, retain:

“N more walks match with filters off · Show them”

Ensure the number reflects the actual excluded results.

Provide a clear way to remove filters without clearing the search query.

Distinguish among:

- No results.
- Results excluded by filters.
- Results still loading.
- Results unavailable due to an error.

### D3. Actionable location notice

Make the existing location notice actionable.

Before permission is requested:

“See yourself on the map · Allow”

Tapping Allow calls `getLocationOnce()`.

Handle location states separately:

| State | Response |
|---|---|
| Not requested | Allow location |
| Requesting | Finding your location… |
| Granted | Show current location when available |
| Denied | Explain how to enable location |
| Unavailable | Explain that location couldn't be found |
| Timed out | Offer Retry |
| Unsupported | Explain that location isn't available on this device |

Do not promise that tapping Allow always opens a browser prompt.

Do not repeatedly request permission after denial.

Keep browsing, walk discovery, and manual itinerary information available without location permission.

### D4. Instruction-first navigation banner

In `app/nav-banner.jsx`, place the actionable instruction first.

Example:

“Turn left onto Hanover St”  
“in 320 ft”

Keep the distance visually secondary but easily readable.

Handle long street names, larger text sizes, and missing distance information without obscuring the instruction.

### Acceptance criteria

- Empty states accurately describe their cause.
- Clearing filters does not unnecessarily reset search.
- Location denial does not prevent browsing walks.
- Permission failures have understandable next steps.
- Navigation instructions remain readable at a glance.
- No error state leaves users without a reasonable continuation or exit.

---

## E. The sheet respects the keyboard and navigation

**Priority:** Critical  
**Primary heuristics:** H5, H8  
**Estimated effort:** Medium–Large

The sheet and navigation system are foundational. They must remain usable regardless of viewport, keyboard, or device safe area.

### E1. Search focus expands the sheet

When the search input receives focus:

- Expand the sheet to its appropriate full-height state.
- Reuse the existing drawer curve.
- Keep the input visible.
- Keep search results accessible above the keyboard.
- Prevent background scrolling.
- Preserve relevant sheet context after the keyboard closes.

Reduced motion should transition immediately without animated movement.

Test against the actual available viewport rather than assuming a fixed screen height.

### E2. Filters become their own sheet state

While filters are open:

- Hide the floating bottom navigation.
- Use a sticky “Show N walks” footer.
- Keep Clear all accessible.
- Preserve selections when returning to results.
- Ensure the footer remains above the keyboard and safe area when applicable.

Reduce the initial filter list through meaningful grouping and progressive disclosure.

Do not expose all 15+ options at once unless necessary.

### E3. Centralize bottom clearance

Every scrolling sheet must account for:

- Floating navigation height.
- Device safe area.
- Sticky action footer, when present.
- Relevant keyboard and viewport changes.

Use a shared layout convention rather than independent padding values on every screen.

Avoid double-counting safe-area padding.

The final item in every scrollable list must be fully reachable and tappable.

### E4. Simplify the discovery screen

Reduce the number of elements users encounter before the first walk.

Fold “Plan a walk from where you are” into a compact control beside the search field.

Use an explicit first-use label, such as:

“Plan near me”

Keep this action distinct from the map's “You” control, which recenters the map rather than generating walks.

Preserve discoverability after the first-use label disappears.

The first walk card should be fully visible at the reference 390×844 viewport under normal text settings, where practical.

Do not achieve this by reducing legibility or touch-target sizes.

### Acceptance criteria

- No interactive element is obscured by floating navigation.
- Search results remain reachable with the keyboard open.
- Sticky actions remain usable.
- The keyboard does not produce broken sheet positions.
- Opening and closing sheets does not unexpectedly reset context.
- Layout remains usable on narrower screens and with enlarged text.
- Behavior is verified on real iOS and Android devices.

---

## F. Recognition and help in context

**Priority:** High  
**Primary heuristics:** H6, H10, H8  
**Estimated effort:** Medium

Users should not need to remember information or discover hidden gestures to understand the walking experience.

### F1. Refocus the place card

Prioritize information that helps users decide whether a place belongs in their walk.

Recommended information hierarchy:

1. Place identity and essential details.
2. Relationship to existing walks.
3. Primary walking action.
4. Supporting actions and information.
5. Expandable reviews.

Lead with:

“On 2 walks: Market to Harbor, …”

Make related walks identifiable and accessible.

Use “Start here” as the filled primary action when appropriate.

Include the contextual explanation:

“Find short walks starting at this place.”

Keep Directions secondary.

When editing an existing walk, prioritize “Add to walk” instead, avoiding competing primary actions.

Collapse Google reviews behind:

“Reviews · 4.6 (6,925)”

Preserve access to the full review content without letting it dominate the place card.

### F2. Make the stop list discoverable

Do not rely solely on tapping an unmarked walk title.

Add an explicit itinerary disclosure to the walking strip:

“Stops · 2 of 4”

Use a chevron or equivalent expansion indicator.

The expanded list shows:

- Visited stops.
- Current stop.
- Upcoming stops.
- Skipped stops, if supported.

Keep the list within the existing pinned sheet and navigation banner constraints.

Opening the list must not interrupt the active walking session.

### F3. Contextual help during walks

Add a compact, accessible help action within the walking interface.

Reuse “How a walk works” without the Start button.

Cover only relevant guidance:

- Understanding directions.
- What happens on arrival.
- Viewing upcoming stops.
- Skipping stops, if supported.
- Ending and resuming.
- Location troubleshooting.

Closing help restores the previous walking state.

### F4. Label map controls

Add concise visible labels under map icons.

Examples:

- You
- T lines

Labels should remain readable outdoors and not depend on hover tooltips.

Use programmatic accessible names and expose toggle states where applicable.

Avoid making map controls visually compete with the primary navigation instruction.

### Acceptance criteria

- Users can understand how a place relates to walks.
- The primary action reflects the user's current context.
- Reviews no longer dominate the place card.
- Users can discover the stop list without guessing.
- Help is available without ending the walk.
- Map controls are understandable without prior knowledge.

---

## G. Flexibility and efficiency

**Priority:** Optional for December 13  
**Primary heuristic:** H7  
**Estimated effort:** Small–Medium

Add these features only after the reliability and accessibility improvements are stable.

### G1. Skip this stop

Add “Skip this stop” to the walking strip's overflow menu.

When activated:

- Mark the current stop as skipped.
- Advance to the next available stop.
- Update navigation and remaining route information.
- Preserve the original itinerary.
- Show the skipped state in the stop list.
- Exclude skipped stops from visited counts.

Example completion summary:

“3 of 4 stops visited · 1 skipped”

Provide a recovery option if a stop is skipped accidentally, where restoring it is practical.

Handle skipping the final stop explicitly.

Never automatically treat a skipped stop as visited.

### G2. Recent searches

Display the last five searches on search focus.

- Store locally on the device.
- Deduplicate repeated searches.
- Exclude blank queries.
- Prefer retaining searches that were meaningfully submitted or selected.
- Allow individual removal or Clear recent searches.
- Do not automatically associate private search history with shared walks.

Hide recent searches while the user is actively entering a new query when they would interfere with results.

### Acceptance criteria

- Skipping does not corrupt itinerary progress or completion statistics.
- Recent searches improve repeated discovery without creating clutter.
- Users can remove locally stored search history.
- Optional features do not introduce new P0 or P1 issues.

---

## H. Accessibility and interaction hardening

**Priority:** Critical  
**Primary heuristics:** H4, H5  
**Estimated effort:** Small–Medium

Accessibility is a release requirement across all workstreams, not a separate visual polishing exercise.

### H1. Touch targets

Preserve a product-wide minimum target size of 44×44 CSS pixels for mobile interactive controls wherever practical.

Fix existing scanner findings:

| Control | Existing finding | Target |
|---|---|---|
| Place card close | Overlaps Add to walk | 44px, no overlap |
| Hours toggle | Undersized | 44px |
| Review More | Undersized | 44px |
| Open in Google Maps | Undersized | 44px |
| Clear search | 28px | 44px |
| Clear all | 25px | 44px |
| Profile back | 38px | 44px |
| Profile pencil | 32px | 44px |
| Exit guest mode | 38px | 44px |
| Clear activity | Undersized | 44px |
| Log circle | 42px wide | 44px |

Increasing hit areas must not create overlapping interaction regions.

### H2. Contrast and outdoor readability

- Target at least 4.5:1 contrast for normal text.
- Target at least 3:1 for qualifying large text and essential non-text controls.
- Darken meaningful empty star glyphs or treat them as decorative when the numerical rating conveys the same information.
- Verify map overlays and attribution against varied backgrounds.
- Avoid communicating visited, active, skipped, or selected states using color alone.

### H3. Screen-reader communication

Provide appropriate accessible announcements for:

- Walk generation.
- Loading failures.
- Location status.
- Arrival.
- Progress changes.
- End and Resume.
- Walk completion.

Avoid repeatedly announcing every distance update.

Progress dots must have a meaningful accessible text equivalent.

### H4. Focus and overlay management

While a modal Profile surface is open, mark inactive background content `inert`.

Apply appropriate focus behavior to modal sheets, help dialogs, and overlays.

- Move focus to relevant content when a modal opens.
- Prevent interaction with inactive background content.
- Restore focus when the modal closes.
- Keep a visible keyboard focus indicator.
- Ensure users can dismiss overlays predictably.

Nonmodal sheets should not unnecessarily trap focus.

### H5. Navigation semantics

The Map and Profile buttons already contain visible text labels.

Verify their computed accessible names rather than adding redundant labels based solely on the scanner report.

Expose active navigation state using appropriate semantics.

### H6. Enlarged text and reduced motion

Test enlarged text settings across:

- Walking banner.
- Place card.
- Arrival card.
- Bottom navigation.
- Progress indicators.
- Confirmation actions.
- Filter footer.

Respect reduced motion across every new animated interaction, including card scaling, map shimmer, drawers, progress indicators, and toasts.

### Acceptance criteria

- All listed scanner findings are resolved or documented as verified false positives.
- No overlapping touch targets.
- Primary journeys work with VoiceOver and TalkBack.
- Focus does not disappear behind overlays.
- Essential information remains readable with enlarged text.
- Reduced-motion behavior is complete.
- No new accessibility regressions are introduced.

---

# 4. Motion and interaction rules

Follow `DESIGN.md › Motion` and the existing shared curves.

| Interaction | Timing |
|---|---|
| Card press | 160ms |
| Progress state | 160ms |
| Toast entrance | 200ms |
| Toast exit | 150ms |
| Sheet expansion | Existing drawer curve |
| Active tab | Immediate |
| Loading | Existing spinner or shimmer |
| Reduced motion | Static or immediate equivalent |

Rules:

- One coordinated entrance per container.
- Exits faster than entrances.
- Motion communicates meaningful state changes.
- Animations never delay action feedback.
- Avoid animating every child independently.
- Avoid layout shifts during loading.
- Never introduce decorative motion into active turn-by-turn navigation.
- Do not introduce new animation dependencies for this release.

---

# 5. Expected impact and implementation risk

| Workstream | Estimated gain | Effort | Risk |
|---|---:|---|---|
| A — Identity | +1–1.5 | S | Low–Medium |
| B — Feedback | +0.5–1 | S–M | Medium |
| C — Recovery | +0.5–1 | M | Medium |
| D — Errors | +1–1.5 | S–M | Medium |
| E — Sheet and keyboard | +0.5–1 | M–L | High |
| F — Recognition and help | +1–1.5 | M | Medium |
| G — Flexibility | +0.5–1 | S–M | Medium |
| H — Accessibility | Protects score | S–M | Medium |

These are directional estimates, not measured outcomes.

A and B address the existing P1s. C, D, E, and H strengthen the reliability of core user journeys. F improves discoverability and reduces cognitive load.

G is optional before December 13.

The highest implementation risks are:

- Keyboard and viewport behavior on iOS Safari.
- Restoring walking state after ending or interruption.
- Late asynchronous generation responses.
- Route rendering across different walk types.
- Skipped-stop accounting.
- Focus management across nested sheets.

---

# 6. Revised implementation order

## Phase 1 — Resolve existing P1s

Workstreams A and B.

- Consistent walk identity.
- Route rendering.
- Immediate interaction feedback.
- Loading failure and recovery.
- Visible progress.

Verify these changes in the browser before proceeding.

## Phase 2 — Establish accessibility and layout foundations

Workstreams H and E.

- Touch-target corrections.
- Active navigation semantics.
- Overlay and focus management.
- Shared bottom clearance.
- Keyboard-aware sheets.
- Real-device verification.

Address the shared layout rules before adding more controls to sheets.

## Phase 3 — Make the experience recoverable

Workstreams C and D.

- End and Resume.
- Search-context preservation.
- Confirmation hardening.
- Contextual empty states.
- Location-permission recovery.
- Instruction-first navigation.

Test interruption and recovery paths, not just successful flows.

## Phase 4 — Improve clarity and discoverability

Workstream F.

- Refocused place card.
- Visible itinerary disclosure.
- Contextual help.
- Map-control labels.
- Reduced information clutter.

## Phase 5 — Optional enhancements

Workstream G.

- Skip this stop.
- Recent searches.

Proceed only if the core experience is stable and sufficient time remains before December 13.

## Phase 6 — Release validation

- Run targeted regression tests after each workstream.
- Complete the full acceptance checklist.
- Run an accessibility scan.
- Verify on real mobile devices.
- Perform a two-reviewer `/impeccable critique`.
- Compare findings against the original snapshot.
- Report the actual score and remaining issues without selectively rerunning for a better result.

---

# 7. Testing matrix

Do not rely exclusively on the original 390×844 viewport.

### Viewports

| Viewport | Purpose |
|---|---|
| 320×568 | Constrained layout and overflow |
| 360×800 | Narrow Android layout |
| 390×844 | Original critique baseline |
| 430×932 | Larger mobile layout |
| 768×1024 | Tablet layout |
| Landscape mobile | Keyboard and viewport resilience |

### Devices and browsers

- Real iPhone with Safari.
- Real Android device with Chrome.
- Desktop Chrome.
- Desktop Safari, where available.
- Installed web app mode, if supported.

### Environmental conditions

- Normal connection.
- Slow connection.
- Interrupted connection.
- Map unavailable.
- Location granted.
- Location denied.
- Location unavailable.
- Keyboard open.
- Reduced motion enabled.
- Enlarged text.
- Screen reader enabled.
- Bright outdoor lighting.
- One-handed use.
- App backgrounded and reopened.

### Critical user journeys

**Journey 1 — Discover and complete**

Search → Select walk → Preview route → Start → Arrive → Continue → Complete.

**Journey 2 — Suggested walk**

Select place → Start here → Build suggestion → Preview → Start.

**Journey 3 — Generation failure**

Select suggestion → Request fails → Retry → Open walk.

**Journey 4 — Accident recovery**

Start walk → Arrive → End → Resume → Continue.

**Journey 5 — Search context**

Search → Apply filters → Open place → Start here → Return to discovery.

**Journey 6 — Location unavailable**

Deny permission → Browse walks → Open itinerary → Access available manual walk information.

**Journey 7 — Keyboard resilience**

Open search → Type query → Scroll results → Open result → Return.

**Journey 8 — Optional stop management**

Start walk → Skip stop → Continue → Complete → Verify summary.

Each applicable journey must work across catalog, suggested, and custom walks.

---

# 8. Release acceptance checklist

## Reliability

- [ ] Both original P1s are resolved.
- [ ] Every walk type uses consistent naming and route behavior.
- [ ] Every asynchronous action provides immediate feedback.
- [ ] Failed requests offer recovery.
- [ ] No permanent loading states.
- [ ] No stale route or generation results.
- [ ] No unexpected loss of search context.

## Walking experience

- [ ] Progress is visible from the first stop.
- [ ] Instructions are readable at a glance.
- [ ] The stop list is discoverable.
- [ ] End is accessible during walking and arrival.
- [ ] Resume restores meaningful progress.
- [ ] Completion statistics are accurate.
- [ ] Favorite selection is optional and not unnecessarily repeated.

## Layout

- [ ] No controls sit beneath floating navigation.
- [ ] Search remains usable with the keyboard open.
- [ ] Sticky footers remain accessible.
- [ ] Safe areas are respected.
- [ ] No unintended horizontal overflow.
- [ ] The discovery screen prioritizes actual walks.
- [ ] Layout is usable with enlarged text.

## Accessibility

- [ ] Mobile touch targets meet the intended 44px product standard.
- [ ] No overlapping hit areas.
- [ ] Active navigation is identifiable.
- [ ] Focus restoration works.
- [ ] Important state changes are announced appropriately.
- [ ] Contrast is verified.
- [ ] Reduced motion is respected.
- [ ] VoiceOver and TalkBack journeys pass.

## Release quality

- [ ] No P0 issues.
- [ ] At most one P1, documented with its impact and workaround.
- [ ] No unresolved P1 affecting a critical walking journey.
- [ ] Target critique score of 32+/40 achieved.
- [ ] No material regressions in existing functionality.
- [ ] Real-device testing completed.

A passing critique score alone does not override a failed critical user journey.

---

# 9. Explicitly out of scope

Do not introduce the following before December 13:

- Shared group walks.
- Compass and haptics functionality.
- New social functionality.
- A complete visual redesign.
- A new navigation architecture.
- Unnecessary animation frameworks.
- Additional discovery features unrelated to existing usability findings.
- Large-scale refactoring unless required to fix a critical issue.

Existing deferred items:

- Group walk in TODOS.
- `docs/designs/compass-haptics.md`.
- Your finds and “Order:” lines still to write.

---

# 10. Definition of success

Routable should feel less like an interface the user has to manage and more like a dependable companion during a walk.

Users should be able to discover, start, follow, interrupt, resume, and complete a walk without questioning what the application is doing.

The improved score should be a consequence of that experience, not the sole objective.

**Every action is acknowledged. Every state is understandable. Every recoverable mistake has a recovery path.**
