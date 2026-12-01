# Critique: the main map screen

`/impeccable critique the main map screen`, 2026-12-01.
Method: dual-agent (A: design review · B: detector and browser), the main map screen only, live build
(routable.boston-routable.workers.dev), at 390×844 and 320×568.
Snapshot: `.impeccable/critique/2026-12-01T14-26-34Z__app-route-list-jsx.md`.

## Score: 23/40, with one P0

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility | 2 | "Loading the map…" and the location-off message render under the sheet at its first, mid height |
| 2 | Real world | 3 | Plain local language; "+ Log" is unclear to a newcomer |
| 3 | Control | 3 | Good clear buttons and handle; nothing resets the map to show all walks |
| 4 | Consistency | 2 | Filters say "With friends / Visiting family", the chips say "Friends / Family"; the Map key doesn't match the map's symbols |
| 5 | Error prevention | 2 | The map goes blank after a search or filter (the P0) |
| 6 | Recognition | 2 | Near me is icon-only; the category icons on map pins are never explained |
| 7 | Flexibility | 2 | Search scrolls away in a 37-card list; no sort by distance or "open now" |
| 8 | Minimalist | 3 | Calm; cut-off photo credits add noise |
| 9 | Error recovery | 2 | Great empty search; the Near me error says "pick a starting place" but gives no button for it |
| 10 | Help | 2 | Nothing on this screen explains the "what now?" idea |
| | **Total** | **23/40** | |

**Specificity:** the Boston character is real: Young Serif, MBTA line chips, neighbourhood labels, local copy. But the
layout is the stock map-plus-sheet setup, and the product's own idea ("what now?", Who's with you?) only shows up as an
unlabeled walker icon.

**Automated scan:** clean on the five screen files (`app/page.jsx`, `route-list.jsx`, `route-filters.jsx`, `map-key.jsx`,
`google-boston-map.jsx`), apart from one style flag on the heart animation in `styles.css`. Clean on the live page at both
sizes. The in-page overlay couldn't load, because an https page can't pull from localhost.

## Priority issues

1. **[P0] The map goes blank grey after a search or "Show N walks".** Both reviewers hit it independently.
   - **Cause** (confirmed in `app/google-boston-map.jsx:65`): when the map fits the walks on screen, it adds the sheet's
     coverage to the bottom margin (`sheetInset`, `:73`). With the sheet at full height that's about 620 px, plus 120 at
     the top, on a 684 px map, so the fit lands nowhere.
   - **Origin:** introduced when the map became full height under the sheet.
   - **Fix:** cap that margin so the top and bottom always leave visible map between them (top + bottom ≤ map height − 120),
     and never count more than the sheet covers at its mid height.
2. **[P1] Map notices hide under the sheet.**
   - **Cause:** the buttons ride up with the sheet only on scroll, so a notice that appears later ("Loading the map…",
     "Location is off") stays under it. That's why the first few seconds look like a broken blank map.
   - **Fix:** lift notices when they appear, or anchor them at the top, under Map key.
3. **[P1] The "what now?" entry is invisible.**
   - **What:** on phones Near me is a 44 px icon with no label, and Start here and Who's with you? sit two or three steps
     deep.
   - **Fix:** a labeled "Near me · Pick a place" action at the top of the sheet, with Date / Friends / Family visible
     before location.
4. **[P2] Words and symbols don't match.** There are two wordings for who you're with. The Map key lacks the category
   pins and draws the T differently from the map.
5. **[P2] Search puts far-off Google places above walks.** "cannoli" lists Weymouth, Natick and Chelsea before the walk
   that matches. Show walks first, cap places at about 3, and bias them to central Boston.

## Personas

- **A first-timer:** sees a blank map with no loading text, an icon-only Near me, and "+ Log" with no object.
- **A stress tester:** a typo, then clear, leaves the map blank. At 320 px, "37 walks" wraps and the nav covers the first
  card.
- **One-handed, outdoors:** the Map key is top-right, out of thumb reach, and pale routes wash out in sun.
- **Someone outside a restaurant asking "what now?":** gets 37 citywide walks with no distance or "open now", and Start
  here is three steps away.

## Minor

- The nav covers the second card at mid height and the tabs when the sheet is closed.
- The T lines "on" state is faint.
- Map pins overlap: 27 pairs, the worst at 85% (Long Wharf / New England Aquarium plaza, Mike's Pastry / Modern Pastry).
- Search suggestions lack proper list (combobox) semantics for screen readers.
- The visible title is an h2, not an h1.
- At 320 px the search placeholder cuts off ("Walks, plac").
- The map takes 5–8 s to draw, with a blank beige panel meanwhile.

## Questions to consider

- Should the first screen ask "Where are you?" instead of opening a catalog of 37 walks?
- Do All walks / Favorites deserve the top slot when a new guest has no favorites?

## Status

Nothing fixed yet. First critique of this screen alone, so there's no trend; not comparable to the earlier whole-app
scores of 28.

---

# Critique: the in-walk compass screen

`/impeccable critique the in-walk compass screen`, 2026-12-01.
Method: dual-agent (A: design review · B: detector and browser), live build, 390×844 and 320×568, with a faked GPS fix
and synthetic compass events (`deviceorientationabsolute`), on Market to Harbor stops 1 → 2 → 3 and in
"Directions to Boston Public Market". Vibration and the iPhone tap path can't be felt in a browser; those findings come
from the code and `docs/designs/compass-haptics.md`.
Snapshot: `.impeccable/critique/2026-12-01T14-39-42Z__app-nav-banner-jsx.md`.

**Scope:** the turn banner (instruction, distance, compass dial, "Use compass", the chevron with "Then …", ‹ ›, Buzz),
the map behind it, and the walking strip (Stops, "?", Snap prompt, Skip, End / We're here).

## Score: 24/40, no P0

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility | 3 | The rough fix shows (dashed ring, needle at 40%), but standing on the stop pin the banner still said "Turn left … in 210 ft", nothing said "you're here" |
| 2 | Real world | 2 | The needle points at the turn point while the words say "Turn left": at heading 0 the arrow pointed right and the text said left. Both correct, contradictory at a glance |
| 3 | Control | 3 | × hides the banner, Skip has an instant Undo, End takes two taps |
| 4 | Consistency | 2 | In compass mode the counter says 1/4 while the text names step 2; the route line is solid on a walk but dotted in Directions |
| 5 | Error prevention | 3 | Wrong-way fires once per step and ‹ › taps never buzz; rough fixes still move the distance |
| 6 | Recognition | **1** | The buzz language (left, right, wrong way) is never shown anywhere; Buzz hides behind the chevron |
| 7 | Flexibility | 3 | Compass, text and ‹ › stepping all work; the screen stays awake |
| 8 | Minimalist | 3 | Closed, the banner is dial + distance + one line; open, "Then ↱ Turn right ont…" cuts to almost nothing |
| 9 | Error recovery | 2 | The needle swings back after a missed turn; nothing helps when you're at the stop but the route ends elsewhere |
| 10 | Help | 2 | "How a walk works" says nothing about the dial, the dashed ring, the figure-8 hint or the buzzes |
| | **Total** | **24/40** | |

**Specificity:** specific, not generic. A navy banner holding an 88 px dial whose needle points at the turn point (so a
missed turn corrects itself) is a walking product, not a Google Maps copy; the serif Snap prompt and Skip-with-Undo add
to it. It slips into nav-app habits where the text still does the steering, at 14 px and cut off, and the dial has no
turn glyph and no clear "straight ahead" mark.

**Automated scan:** one advisory (`bounce-easing`, the favorite heart at `styles.css:1255`, not this screen). The URL
scan only sees the first screen. The overlay couldn't load (an https page can't pull from localhost).

**Checked and working:** the needle rotates with the heading (each +90° turns it −90°, always the short way round); the
rough-fix state appears at accuracy 60 and clears at 8; all banner text passes contrast (instruction 10.66:1, distance
14.22:1, "Then" 12.34:1); only the instruction is announced to screen readers, not every distance update.

## Priority issues

1. **[P1] The buzz codes collide.** Confirmed in `lib/heading.mjs:14-26`:
   - iPhone taps: "get ready" and "turn left" are both 2 taps; "heads-up" and "straight on" are both 1.
   - Android: "heads-up" and "straight on" are both a single 40 ms buzz.
   - Arrive (4 taps) and wrong way (5) can only be told apart by counting mid-stride.
   - The design doc says the iPhone switch-tap trick can't fire from a GPS callback, yet `app/haptics.js` uses it from
     location updates, so on iPhone it may do nothing at all. Unverified on a device.
   - **Fix:** one unique pattern per cue on each platform (e.g. drop "get ready" on iPhone, keep left 2 / right 3, make
     straight-on silent, wrong way one long pattern), then test on a real iPhone.
2. **[P1] The needle and the words disagree, and the turn isn't on the dial.**
   - The dial shows only the needle (`app/compass-dial.jsx:67-72`); the direction lives in a 14 px line cut to
     "Turn left onto Freedom Tr…" (`styles.css:448`). The street name, the thing you match to a sign, is cut first.
   - The design doc's "maneuver glyph in the dial" was never built.
   - **Fix:** put the turn glyph on the dial rim or beside the distance ("↰ in 160 ft"); let the instruction wrap to two
     lines instead of an ellipsis; make the straight-ahead mark a full-opacity 3×10 px tick (it's a 4 px dot at 50% white,
     `styles.css:451`).
3. **[P2] The step counter is off by one in compass mode.** The text shows the next step (`nav-banner.jsx:47-48`) while
   the counter shows the current one (`nav-banner.jsx:94`): "Turn left onto Freedom Trl … 1/4". **Fix:** show the next
   step's number while the compass is live, or drop the counter there.
4. **[P2] The banner swallows the map on small screens.**
   - 390 px: open, the banner is 160 px and covers 32% of the map; the next stop's marker sits partly under it, and half
     under it with the Stops list open.
   - 320 px: the banner covers 52% of the map closed and 73% open; every stop is under it or off-screen, the map zoomed
     far out instead of to the stretch, the "You" button is fully hidden behind it, and "in 450 ft" breaks onto two lines.
   - **Fix:** no-wrap on the distance, a 72 px dial and glyph-only "Then" under 360 px, and frame the stretch below the
     banner at every size.
5. **[P3] Buzz has no legend and the walk strip has two small misses.**
   - Buzz only appears behind the chevron; its off state is a line-through; help never mentions the compass or buzzes.
     **Fix:** a "Compass & buzzes" help step listing the patterns, and one demo buzz of each when a walk starts.
   - The skip note's Undo is 37×44 px and 4.47:1 (needs 4.5); the details chevron is 44×36.

## Personas

- **Couple on a date, phone mostly in pocket (the key one):** can't work as designed. A locked phone suspends the page, so
  no buzzes arrive from a pocket, and nothing says so; with the phone in hand the iPhone tap counts collide. One line,
  "Keep the screen on for buzzes", when Buzz is on would at least be honest.
- **First-timer:** sees "Turn left" with an arrow pointing right and doesn't know which to trust; the dashed ring is never
  explained.
- **Power user:** a 1/4 counter on a step-2 instruction breaks trust; the only way to turn the compass off is × on the
  whole banner.
- **Low vision:** the 4 px straight-ahead dot and the 40% rough needle (3.10:1 on the dial) wash out; the rough state is
  visual only (the dial is `aria-hidden`).
- **One-handed, outdoors:** the big distance works; ‹ › sit in the top corners, out of thumb reach.

## Minor

- Within ~30 m of the stop pin, say "You're about here, tap We're here" (the route can end away from the pin).
- Rough fixes (accuracy 60) still change "in X ft"; the design doc said fixes over 50 m shouldn't move the target.
- In Directions, the floating nav covers the end of the sheet ("Want vo…" is clipped).
- Buzz's on/off relies on line-through; a filled vs. outline vibration icon would read better.
- The Stops toggle has `aria-expanded` but no `aria-controls`.
- The skip note is inserted already filled in, so screen readers may not announce it; three live regions update at once
  on a skip.

## Questions to consider

- If the phone can't buzz in a pocket, should the compass screen own that and become a "hold it like a divining rod"
  mode (dial only, map hidden) instead of implying pocket navigation?
- On a shared walk, should two phones split the job, one buzzing and one showing the map?

## Status

Nothing fixed yet. First critique of this screen.

---

# Critique: the plan detail and the place card

`/impeccable critique the plan detail and place profile`, 2026-12-01.
Method: dual-agent (A: design review · B: detector and browser), live build, 390×844 and 320×568.
Snapshot: `.impeccable/critique/2026-12-01T18-54-21Z__app-plan-detail-jsx.md`.

**Scope:** the plan detail is a walk's page before you start it (title row with Share and heart, theme and meta lines, stop
photos, the stop list with legs and Options, "Getting there" with the T card, Modify / Start walk). The place card is the
place dialog (photos, name, "On N walks", rating, hours, the action row with Start here, summary, address, Reviews).

**Read this first:** both reviewers saw the degraded state. The live site's Google Maps key now refuses the domain
(`RefererNotAllowedMapError … Your site URL to be authorized: https://routable.boston-routable.workers.dev/`, plus 403s;
confirmed on a fresh load, which fell back to the built-in map). So the stop photos, place details and Start here were
missing live, and the healthy state was judged from code. The scores reflect what a judge would see today.

## Score: 26/40, with one P0

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility | 2 | "About 16 min getting between stops" reads as settled while a leg has failed; Share's "Couldn't share" note appears at the top of the sheet, away from the button, for 2.5 s |
| 2 | Real world | 3 | "Meet at Haymarket", "2 min" read plainly; but a raw `ROUTES_COMPUTE_ROUTES: PERMISSION_DENIED` shows on a leg, and "Rainy day" is the theme of a harbor walk |
| 3 | Control | 3 | Back, close, Esc and "Not yet" all work; back from Directions resets the map to all of Boston |
| 4 | Consistency | 3 | Mostly consistent; "Getting there" (the first real step) sits after the stops |
| 5 | Error prevention | 2 | When Google fails, the card replaces data it already has (name, location) with blanks |
| 6 | Recognition | 3 | Stops, legs and the T card are visible; leg modes sit behind Options, which is fine |
| 7 | Flexibility | 3 | Walk / Bike / T per leg, Directions, a Google Maps handoff |
| 8 | Minimalist | 3 | Calm, one blue lead action; the travel line and its 12 px hint add noise above the stops |
| 9 | Error recovery | **1** | The raw error replaces the leg time, has no retry, survives reopening, and widens the page at 320 px; the place card fails silently |
| 10 | Help | 3 | "How a walk works" is a good four-step sheet; the Start here hint is one sentence |
| | **Total** | **26/40** | |

**Specificity:** specific, but only when Google loads. Young Serif titles, "Meet at Haymarket" with line dots, real stop notes
("Watch the harbor seals outside for free"), the leg rail between numbered stops. Without photos the walk page is a plain
list, and the place card falls back to a heading that literally reads "Place". The personality depends on Google photos,
with nothing designed in their place when they fail.

**Automated scan:** one advisory (`bounce-easing`, the heart at `styles.css:1255`). The URL scan only reaches the first
screen. The overlay couldn't load (an https page can't pull from localhost).

**Checked and working:** every plan-detail control is 44 px or more; Modify / Start walk is a sticky bar that stays usable at
320 px; nothing is lost under it (16 px clear at the bottom); text contrast passes (body 15.84:1, meta 6.94:1, links and
Start walk 5.19:1); the place card is a real modal `<dialog>`, focus goes to Close on open and back to the opener on close.

## Priority issues

1. **[P0] Place card + plan detail: the Google key refuses the live domain, and the card throws away what it knows.**
   - **Config:** add `https://routable.boston-routable.workers.dev/*` to the key's allowed websites and make sure the
     Places and Routes APIs are enabled for it. Only you can do this, in Google Cloud.
   - **Code** (confirmed): when Google returns nothing, `lib/place-profile.mjs:47` names the place "Place" and drops its
     location, and `app/place-profile.jsx:54` uses that instead of the name and point the app already had. With no point,
     `startable` is false (`:60`), so **Start here disappears**: the "what now?" moment is gone.
   - **Fix:** merge rather than replace (keep the known name and point when Google's are empty); return no name instead of
     "Place"; treat "no name and no location" as an error so the error path shows.
2. **[P1] Plan detail: the raw API error replaces the leg time.**
   - `app/plan-detail.jsx:51` prints `entry.error` as-is, e.g. "ROUTES_COMPUTE_ROUTES: PERMISSION_DENIED: …". It stays after
     reopening, and at 320 px the long token widens the page to 333 px and pushes Options off-screen.
   - **Fix:** fall back to the straight-line estimate ("about 10 min (estimate)"), or "Couldn't get directions · Try again";
     `overflow-wrap: anywhere` on `.plan-leg-time`; don't let the travel line claim a total when a leg failed.
3. **[P1] Plan detail: no photos means no invitation.** If the photo fetch fails, the stop strip renders nothing
   (`plan-detail.jsx:440-441`), and photos are what make a couple tap Start walk. **Fix:** a designed fallback, e.g.
   bundled photos for the demo walks in `public/`, or the route drawing with stop numbers.
4. **[P2] Plan detail: "Getting there" sits after the stops** (`plan-detail.jsx:341`, after the stop list at `:321`). A group
   outdoors scrolls past the whole walk to learn where to meet. **Fix:** a one-line "Meet at Haymarket · Directions" above
   the stops, with "How a walk works" beside it.
5. **[P2] Place card: five equal circles with 12 px labels.** Website and Call weigh the same as Directions; at 320 px the
   row scrolls sideways with no visible scrollbar (`styles.css:1093-1108`). **Fix:** Start here as a full-width primary with
   its hint inside it; Directions and Add to walk secondary; Website and Call by the address; labels at `--text-sm`.

## Personas

- **Couple outside a restaurant asking "what now?":** they search the restaurant and get a card titled "Place" with only
  Directions and Add to walk; Start here never appears on the live site today. Even when healthy, it's a 42 px circle with a
  12 px label among four others.
- **Power user:** hits the leg error, opens Options, sees the same error with Walk / Bike / T toggles that change nothing, and
  leaves for Google Maps.
- **Low vision / outdoors:** much key text is 12 px (travel hint, Options, action labels); the live card's heading announces
  "Place".
- **Distracted, one hand:** the sticky bar is well placed; the Share note at the top of the sheet is likely never seen.
- **First-timer:** "How a walk works" helps; "Rainy day" on a sunny day makes them wonder if it's the wrong walk.

## Minor

- The leg Walk / Bike / T toggles are 32 px tall (65×32, 62×32, 43×32); Options has `aria-expanded` but no `aria-controls`.
- "Keep going" suggestions only render after a finish (`plan-detail.jsx:354`), not on the page before starting.
- A stop keeps its pale-blue "selected" highlight after its place card closes.
- The theme line picks the first non-cost tag ("Rainy day"); choose the tag that fits the walk best.
- Directions' location error says "pick a starting place instead" with no way to do it there.
- "Place" and "Loading…" should never be headings; use a skeleton bar.
- "Add to walk" on the place card silently starts a new walk draft.
- The sheet handle's hit box overlaps the "All walks" back link by 89×17 px ("All walks" wins).
- No h1 on the walk page (h2 title, h3 "Getting there").

## Questions to consider

- If Google is down at demo time, what is the walk page without photos? Should the demo walks ship their own images so the
  product never depends on a third-party key?
- The place card's job here is "start a walk from here", not to clone Google Maps. What if it led with a full-width Start here
  and the walks it's on, and moved reviews, hours, website and call behind one "Details" link?

## Status

Nothing fixed yet. First critique of these screens. Re-run once the key allows the live domain, to see the healthy state.

---

# Three lenses on the same report: bolder, distill, delight

The three critiques above, read again through `/impeccable bolder`, `/impeccable distill` and `/impeccable delight`. This is a
plan, not a change: nothing here is built yet. It keeps Routable's own world (cream, the one route blue, navy stops, MBTA
line colors, Young Serif) and adds no new colors, fonts or components. It doesn't replace the bug fixes above (the blank
map, the Google key, the place card fallback, the buzz collisions); those come first.

**How the lenses fit together:** distill clears each screen down to one job; bolder makes that one job unmistakable; delight
adds a moment of character only where it earns it. On every screen they point the same way: Routable is "a friend who knows
what's next", and each screen should say that before anything else.

## Bolder: turn up the one thing each screen is for

Rule: raise one part per screen to the strength the rest of the app already has, in the app's own vocabulary; quiet what's
around it. No new effects.

### Main map screen: "what now?" becomes the headline
- **Flat today:** the product's core idea is a 44 px walker icon. The biggest things on screen are "Explore Boston" and the
  All walks / Favorites switch.
- **Bolder:** put a full-width "What now?" block at the top of the sheet, set in Young Serif like the screen titles, with two
  answers as real buttons: **Near me** and **Pick a place**, and the Date · Friends · Family chips right under it. It uses
  type and chips the app already has, at full strength.
- **Quiet around it:** "Explore Boston · 37 walks" becomes the list's quieter heading below; the tab switch shrinks (see
  distill).
- **Skeleton test:** with the words removed, a large serif block with two buttons over a list still says "start here".

### In-walk compass: the dial carries the turn
- **Flat today:** the dial is a needle alone; the turn ("Turn left") is a 14 px line that gets cut off.
- **Bolder:** the dial becomes the whole instruction: the needle, plus the turn glyph from the existing icon set on the dial's
  rim (↰ ↱ ↑), plus a bold full-opacity "straight ahead" tick. The distance stays the big number beside it. The written
  instruction drops to a supporting line that may wrap to two lines.
- **Quiet around it:** "Use compass", Buzz and ‹ › stay behind the chevron.

### Plan detail: the walk sells itself before the stops
- **Flat today:** without photos the page is a list; "Meet at Haymarket", the most Boston-specific thing here, is buried
  after stop 4.
- **Bolder:** open the page with the first stop's photo full-bleed under the title (the arrival card already does this
  well), and put "Meet at Haymarket" with its Orange / Green line dots as a strong line directly under the title, the first
  real-world instruction. When photos fail, the route drawing with numbered stops takes the photo's place at the same size,
  so the page never collapses to a list.

### Place card: Start here is the answer
- **Bolder:** Start here becomes the one full-width filled button, with its hint inside it ("Start here · short walks from
  this place"), and "On 2 walks" right above it as the reason to care. Everything else steps down a level.

## Distill: one job per screen, cut the rest

Rule: keep everything people need, remove or tuck away what competes with the one job.

### Main map screen (job: get to a next stop or a walk)
- **Cut the duplicate location ideas:** "You" (show me on the map) and "Near me" (walks near me) look like two answers to one
  question. Keep "You" as a small map control; Near me lives only in the "What now?" block.
- **All walks / Favorites:** for a new guest with no favorites this is the second-biggest control on screen. Make Favorites a
  chip next to Filters that only appears once you have one.
- **Walk card meta:** 6-7 facts on one run-on line ("3 stops · about 1.5 hrs · $ · ~$6 each · North End · 2 people
  completed"). Keep three: time, cost, neighbourhood. Stops and completions go to the walk page.
- **Photo credits on 72 px thumbnails:** keep them (Google requires attribution), but as the smallest possible mark; the
  full name lives on the walk page.
- **Search results:** walks first, at most three places, central Boston only.
- **Map key:** only rows for what's actually on the map right now.

### In-walk compass (job: know the next turn at a glance)
- **One number, one direction, one line:** distance, the dial with its glyph, the instruction. Nothing else in the closed
  banner. "Use compass" moves into the chevron once it's been answered.
- **Drop the step counter in compass mode** (it's the off-by-one source) and keep ‹ › for previewing.
- **Walk strip:** the stop name, Stops, and one action row. Snap's prompt box is the only tinted block; "?" can sit in the
  Stops row instead of floating beside the name.

### Plan detail (job: decide to start, and know where to meet)
- **Above the fold:** title, the meet point, the photo, Start walk. Everything else below.
- **Travel-time line:** fold "About 16 min getting between stops" into the meta line ("4 stops · 0.8 mi · about 16 min
  walking"); drop the "Tap Options…" hint (the Options links already say it).
- **Raw errors never show:** a failed leg shows its estimate, quietly marked.

### Place card (job: start here, or get directions)
- **Lead:** name, "On 2 walks", Start here, Directions.
- **One "Details" disclosure** holds rating, hours, website, call, summary and reviews: the Google Maps material is one tap
  away, not the first screen.
- **Remove "Add to walk" from the browse card** unless you're editing a walk (it silently starts a draft today).

## Delight: earn it at the moments that matter

**Delight thesis:** Routable should feel like a friend who knows the city: it notices where you are, has the next good place
ready, and makes the walk between feel like part of the night, not a commute. No confetti, no jokes on errors; character comes
through local knowledge, timing and the walk itself.

### Main map screen
- **Waiting, made honest and local (first 5-8 s):** instead of a blank cream panel, draw the walks' route lines and stop
  dots on the cream (the route drawings already exist) while the map tiles load, then let the real map fade in under them.
  It shows true content, not a fake spinner.
- **The "what now?" answer:** when Near me or Pick a place returns suggestions, lead with one sentence in the product's
  voice for who you're with: "Dessert's 4 minutes that way" (Date), "Food and something to do, all under 10 minutes"
  (Friends). The wording follows the Date / Friends / Family weights that already exist.

### In-walk compass
- **The turn lands:** when you reach the turn point, the needle swings to the new street and the dial gives one small
  settle, with the turn buzz at the same moment, so the buzz and the screen agree. It reuses the cue animations that already
  exist; reduced motion gets the blink version.
- **Arrival:** within about 30 m of the stop, the banner itself changes to "You're here: Rose Kennedy Greenway · We're here?"
  instead of an instruction pointing at a spot the route ends near. Useful first, and it feels like being met.
- **Honest about the pocket:** when Buzz is on, one line in the details: "Keep the screen on for buzzes." Trust is part of
  the charm.

### Plan detail and place card
- **"Meet at Haymarket" as a real-world moment:** the line dots in their MBTA colors, plus the exit or landmark when known
  ("by the Hanover St exit"), the kind of detail a friend would text you.
- **Stop notes as the voice:** the walk's existing notes ("Watch the harbor seals outside for free") are already the most
  delightful copy in the app; give them more space and the serif, rather than adding new copy.
- **The place card's reason:** "On 2 walks: Market to Harbor, Cannoli Showdown" reads as "your friends' city knows this
  place". Keep it the first thing under the name.

### What delight must not do here
- No celebration on routine taps, no sounds, nothing that delays the next step outdoors.
- Every flourish has a reduced-motion version and works one-handed in sun.
- No new claims: exits, landmarks or notes come from the founder's walk data, never invented.

## Order to build, if you go ahead
1. The fixes above (blank map, Google key, place card fallback, leg error text, buzz collisions).
2. **Distill** each screen (mostly removals and moves; low risk).
3. **Bolder** on the three headline moves: the "What now?" block, the dial with the turn glyph, the photo + meet point at
   the top of the walk page.
4. **Delight** last, starting with the loading route lines and the "You're here" arrival banner.
5. Re-run the three critiques to measure it.

---

# Plan review: is the bolder / distill / delight plan ready to build?

A design-lead review of the plan above, before anything is built. It checks the plan against the code and data, looks for
gaps, conflicts and risk, and says what to cut for the demo this weekend.

## Verdict: good direction, not ready to build as written

The direction is right and coherent: one job per screen, "what now?" first, the dial carries the turn, the walk page sells
itself. But four items are underspecified, two conflict with each other, and two depend on data that doesn't exist. Fix those
below and the top half of the plan is buildable in a day; the delight half should wait until after the demo.

| Dimension | Rating | Why |
|---|---|---|
| Direction and coherence | 9/10 | One thesis across all three screens, grounded in the critiques and the "what now?" design doc |
| Specificity (could someone build it?) | 5/10 | "What now?" block, "Pick a place", and the dial glyph lack the details that decide the build |
| States covered (loading, empty, error, denied) | 4/10 | The new block has no denied-location, no-results or loading state |
| Feasibility before the demo | 5/10 | Fixes + distill + 3 bolder moves fit; the loading route-line delight and exit/landmark copy don't |
| Risk awareness | 5/10 | Doesn't call out the sheet height budget, GPS false positives, or the map-projection cost |
| Accessibility and outdoor use | 6/10 | Mentions reduced motion and one-handed use; no heading, focus or 320 px plan for the new block |
| Measurability | 5/10 | "Re-run the critiques" is the only check; no per-change success test |

## Gaps that block building

1. **"Pick a place" isn't a flow yet.** The plan names the button but nothing exists behind it. Smallest version: tapping it
   focuses search with a hint ("Where are you now? A restaurant, a stop…"), and picking a result opens Start here for that
   place directly, skipping the place card. Decide this before building, or the button is a dead end.
2. **The "What now?" block has no states.** It needs four:
   - **Before:** two buttons and the chips.
   - **Locating:** Near me shows "Finding you…".
   - **Location denied:** say so in one line and make Pick a place the filled button (today's error text tells people to
     pick a place with no button to do it).
   - **No suggestions nearby:** say so and offer the popular walks.
3. **The dial glyph needs a rule.** Is the turn symbol fixed on the rim (always at the top, showing the turn type) or does it
   ride with the needle? Recommendation: fixed at the top of the dial, beside the straight-ahead tick, so the needle shows
   *where* and the glyph shows *what*. `maneuverIcon()` in `lib/legs.mjs:115` already maps steps to icons.
4. **The walk page photo fallback needs a size rule.** "The route drawing at the same size" only works if the hero has a fixed
   height (the arrival card's photo is 210 px); state it, so a failed photo can't shift the page.

## Conflicts inside the plan

1. **The "What now?" block vs. the sheet's height.** The sheet rests at `--peek: min(440px, 56svh)` (`styles.css:327`), sized
   so the title, search row and first walk card show above the nav. A new block of two buttons plus chips is about 140 px,
   which pushes the first walk card below the fold. Pick one:
   - make the block replace the title row and the All walks / Favorites switch (recommended: distill already removes the
     switch), or
   - raise the peek height, which shrinks the visible map.
2. **Distill trims walk cards to three facts, but "2 people completed" is social proof a judge reacts to.** Keep it as the
   third fact instead of the neighbourhood (the neighbourhood is already on the map), or keep the card as is for the demo.
3. **Distill hides hours behind "Details" on the place card, but "is it open?" is part of "what now?".** Keep a one-line
   "Open now · until 6 PM" visible next to the name; only the full weekly hours go behind Details.

## Data the plan assumes but doesn't have

- **"Meet at Haymarket, by the Hanover St exit":** there is no exit or landmark field in the walk data (only `tStation`).
  Either add it as founder content (`TODO(founder)`, like the finds) or drop the exit and keep the station and line dots.
- **"Dessert's 4 minutes that way":** "that way" implies a direction the suggestion card doesn't show. Use minutes and the
  place: "Dessert at Modern Pastry, 4 minutes" (Date), from data the suggestions already carry.

## Risks the plan should name

- **"You're here" near a stop:** with a 30 m radius, a GPS fix that's off by 30+ m will say "You're here" a block early.
  Only trigger it when the fix's accuracy is under about 20 m, and never auto-advance: it asks "We're here?", the walker
  taps.
- **Route lines while the map loads:** drawing every walk on the cream needs the same projection the map will use, or the
  lines jump when the map fades in. It's the costliest delight item. Cheaper honest version: show "Loading the map…" where
  it can be seen (the hidden-notice P1 fix) and the walk list immediately. Move the drawn lines to after the demo.
- **Favorites as a chip that appears once you have one:** today the tab also filters the map (`page.jsx:174`, `:181`). The
  chip must keep that, or Favorites stops filtering the map.
- **"Keep the screen on for buzzes":** confirm Wake Lock is held during a walk before promising it (it is, in `page.jsx`
  around the wake-lock effect); on iPhone, buzzes still need the screen on and the page open.

## Cut list for the demo this weekend

| Do before the demo | After the demo |
|---|---|
| All the bug fixes (blank map, Google key, place card fallback, leg error text, buzz collisions, hidden notices) | Loading route lines on the cream |
| Distill: You vs Near me, Favorites as a chip, three-fact cards, walks-first search | Place card "Details" disclosure (bigger layout change) |
| Bolder: the "What now?" block with all four states | "Meet at …, by the … exit" (needs founder content) |
| Bolder: the dial turn glyph and straight-ahead tick | The dial settle animation at a turn |
| Bolder: walk page photo + meet point at the top, with the drawing fallback | Search results biased to central Boston |
| Delight: the "You're here" arrival banner (with the accuracy guard) | |

## How to know each change worked

- **"What now?" block:** a first-time person finds and uses it within 10 seconds of opening the app, unprompted.
- **Dial glyph:** at a glance from arm's length, the turn direction is readable without the text line.
- **Walk page:** with Google blocked, the page still shows a hero (drawing) and the meet point above the fold.
- **Distill:** the main screen's tappable targets at mid height drop from about 13 to about 8.
- Then re-run the three critiques; the main map screen should clear 28/40 and lose its P0.

---

# Closing the gaps: the fix plan

Every gap, conflict, data hole and risk from the plan review above, with the decision and how to build it. Once these are in,
the "Do before the demo" column of the cut list is ready to build. Nothing here is built yet.

## Gaps

### G1. "Pick a place" becomes a real flow
- **Decision:** "Pick a place" means "I'm at a place; show walks from it". It reuses search, not a new screen.
- **Behaviour:**
  1. Tapping it expands the sheet and focuses search with the placeholder "Where are you now?".
  2. While in this mode, search shows places only (no walk cards), with recent places first.
  3. Picking a place skips the place card and goes straight to "Walks from {place}" (the existing Start here panel), with
     the Who's with you? chips.
  4. Clearing or leaving the search drops back to the normal list.
- **Build:** a `picking` state in `app/page.jsx`; `pickPlace` (`page.jsx:305`) calls `startFromPlace` (`:355`) directly when
  `picking` is on; the search placeholder and the "walks first" switch read `picking`.
- **Done when:** from the first screen, two taps and one search reach suggestions without opening a place card.

### G2. The "What now?" block has all four states
- **Before (default):** the heading "What now?", **Near me** (filled) and **Pick a place**, and the Date · Friends · Family
  chips under them (the existing chips, moved up).
- **Locating:** Near me shows a spinner and "Finding you…"; Pick a place stays tappable.
- **Location denied or unavailable:** one line, "Location is off, so pick where you are instead", and **Pick a place**
  becomes the filled button. No settings lecture here; the full message stays in the map notice.
- **No walks nearby:** "Nothing within 20 minutes of here yet" and the three popular walks as links (the empty-search
  pattern already does this).
- **Build:** the block replaces the compact Near me button; it lives where `StartHere` renders today (`route-list.jsx`), and
  `StartHere`'s panel opens below it once a start is set.
- **Accessibility:** "What now?" is the page's h1 (the screen has none today); the two buttons are 44 px; the chips keep
  `role="radio"`.
- **Done when:** with location blocked in the browser, a first-timer still reaches suggestions through Pick a place.

### G3. The dial's turn symbol has a fixed place
- **Decision:** the turn symbol sits fixed at the top of the dial (12 o'clock, inside the ring), beside the straight-ahead
  tick; the needle rotates underneath. The needle shows *where*; the symbol shows *what*.
- **Build:** in `app/compass-dial.jsx`, render `<Icon name={maneuverIcon(upcoming)}/>` (from `lib/legs.mjs:115`) in a small
  disc at the top of `.compass`; pass `upcoming` from `nav-banner.jsx`. Replace the 4 px dot (`styles.css:451`) with a
  3×10 px full-opacity tick. Hide the symbol for "continue straight" (the tick already says it).
- **Done when:** at arm's length the turn type is readable without the text line, and needle and symbol never point
  opposite ways for the same instruction.

### G4. The walk page hero has a fixed height
- **Decision:** the hero is 210 px, like the arrival photo (`.stop-hero`, `styles.css:1349`). States: loading (the `--sunk`
  fill), photo, and fallback (the route drawing with numbered stops, centred at the same 210 px).
- **Build:** in `app/plan-detail.jsx`, a `WalkHero` before `StopPhotos`: the first stop's photo, or `RouteSketch` at 210 px
  when there's none. `StopPhotos` (the carousel) stays below.
- **Done when:** with Google blocked, the page still opens with a hero and nothing below it moves when photos arrive.

## Conflicts

### C1. The "What now?" block fits the sheet's resting height
- **Decision:** the block *replaces* what sits above the search row today: the "Explore Boston · 37 walks" title row and the
  All walks / Favorites switch. "Explore Boston · 37 walks" becomes a small heading directly above the walk cards.
- **Budget at 390×844, peek 440 px (`styles.css:327`):** handle 26 + "What now?" block about 150 (heading 34, buttons 52,
  chips 44, gaps) + search row 52 + list heading 28 = about 256, leaving about 100 px of the first walk card above the nav.
  At 320×568 the block keeps the buttons and folds the chips into the panel that opens after Near me / Pick a place.
- **Done when:** at 390×844 the first walk card's title and photo are visible at peek.

### C2. Walk cards keep their social proof
- **Decision:** three facts per card: time, cost, and "N people completed" when there is any (the neighbourhood is already on
  the map and the walk page). Stops move to the walk page.
- **Build:** `summary()` in `route-list.jsx` and the card meta line.

### C3. "Is it open?" stays visible on the place card
- **Decision:** the "Open now · until 6 PM" line stays next to the name; only the weekly hours, rating, website, call,
  summary and reviews go behind "Details". This one waits until after the demo anyway (cut list).

## Data the plan assumed

### D1. The meet point has no exit or landmark data
- **Decision for the demo:** "Meet at Haymarket" with the line dots, no exit text.
- **After the demo:** add an optional `meetAt` note per walk (e.g. "by the Hanover St exit") as founder content, marked
  `TODO(founder)` like the finds; show it only when written. Never invent it.

### D2. The "what now?" line uses minutes and a place, not a direction
- **Decision:** the line under the chips names the first suggestion and its time, worded for who you're with:
  - Date: "Dessert at Modern Pastry, 4 minutes away"
  - Friends: "Giacomo's and two more, all within 12 minutes"
  - Family: "An easy one: the Greenway, 3 minutes"
- **Build:** a small function from the first suggested route (its first stop's name and kind, `walkMin`) and the company
  choice; one unit test for each choice and for "no suggestions".

## Risks

### R1. "You're here" can fire a block early
- **Guard:** show it only when the fix is within 30 m of the stop **and** its accuracy is under 20 m; it asks ("You're here?
  · We're here"), never advances by itself; it shows once per stop.
- **Build:** in `page.jsx`, next to the compass target, using the `accuracy` already tracked; the banner swaps its text when
  the guard holds.
- **Test:** a unit test for the guard (inside / outside 30 m, accuracy 10 vs 40 m).

### R2. Route lines while the map loads are too costly for now
- **Decision:** moved after the demo. For now, fix the hidden "Loading the map…" notice (the map-screen P1) so the wait is at
  least honest, and keep the walk list usable immediately.

### R3. Favorites as a chip must still filter the map
- **Decision:** the chip sets the same `listTab` state the tab does today (`page.jsx:174`, `:181`), so the map and the
  category counts keep following it. The chip appears only when `favoriteIds.size > 0`, and turns off by itself if the last
  favorite is removed.

### R4. "Keep the screen on for buzzes" must be true
- **Checked:** the walk already holds a Wake Lock while walking a leg (`page.jsx:713-717`), so the screen stays on while the
  page is open.
- **Wording:** "Buzzes need Routable open with the screen on", shown once in the banner's details when Buzz is on. It doesn't
  promise pocket buzzes, which a locked phone can't deliver.

## Updated build order for the demo

1. **Bug fixes:** blank map (padding cap), hidden map notices, place card fallback, leg error text, buzz collisions, the
   off-by-one step counter. Plus the Google key, which only you can fix.
2. **C1 + G2:** the "What now?" block in place of the title row and tabs, with its four states and the h1.
3. **G1:** Pick a place.
4. **D2:** the "what now?" line.
5. **G3:** the dial's turn symbol and tick.
6. **G4:** the walk page hero with the drawing fallback, and the meet point under the title (D1, no exit text).
7. **C2 + R3:** three-fact cards and the Favorites chip.
8. **R1:** the "You're here" banner with its guard.
9. Re-run the three critiques. Targets: the main map clears 28/40 with no P0; the compass and walk page each gain 2+.

---

# Motion and interaction review of the fix plan

`/emil-design-eng review the plan`, 2026-12-01. A review of the fix plan above for how it feels to use, checked against
the motion code already in the app (`styles.css`, `compass-dial.jsx`, `scrollSheetTo` in `page.jsx`). The plan is mostly
layout, so this is about the moments where something changes. Nothing here is built yet.

| Before (plan or current code) | After | Why |
|---|---|---|
| **G1:** "Pick a place" expands the sheet, then focuses search | Call `input.focus()` inside the tap handler itself; move the sheet with `scrollSheetTo(top, true)` (instant) | iOS opens the keyboard only for a focus that comes straight from the tap; focusing after a smooth scroll gives no keyboard, or a sheet and keyboard fighting |
| **G1:** search input size not stated | Font size 16 px or more on the search input | Under 16 px, iOS zooms the page when the field is tapped |
| **G1:** picking a place goes straight to "Walks from {place}" | Crossfade the results out and the panel in at the same time (~200 ms); the panel doesn't slide, since its rows already stagger in (`styles.css:496-499`) | One entrance per container: a sliding panel plus staggered rows makes you wait through two |
| **G2:** the "What now?" block | No entrance animation; it's just there | It's seen on every app open, and motion on something that frequent only slows people down |
| **G2:** Near me shows "Finding you…" | Keep the button's width fixed; swap the label with a 150 ms fade and 2 px blur; spinner at 0.6 s (now 0.8 s) | The label change shouldn't make the button jump; a faster spinner makes the wait feel shorter |
| **G2:** with location denied, "Pick a place becomes the filled button" | Swap only the two buttons' fills (`background-color 160ms ease`); don't move them | Spatial consistency: Pick a place stays where the thumb already is |
| **G2:** the new Pick a place button | Same press feedback as `.near-me`: `scale(.97)` on `:active`, 160 ms `--ease-out` | Every pressable control should feel pressed; Near me already does |
| **G3:** `shown += delta * 0.25` per frame (`compass-dial.jsx:41`) | Based on elapsed time: `shown += delta * (1 - 0.75 ** (dt / 16.7))` | As written, the needle settles twice as fast on 120 Hz iPhones as on 60 Hz Androids, so two phones on one walk won't match |
| **G3:** the turn symbol changes at each step | 150 ms fade with a 2 px blur; when the next step is "straight", fade the symbol out rather than cutting it | Without a transition two symbols flash in turn; the blur makes it read as one symbol changing |
| **G3:** a rough fix dims the dial (`.compass[data-rough] .compass-needle { opacity: .4 }`) | The turn symbol stays at full opacity during a rough fix | A rough fix makes the direction uncertain, not the kind of turn |
| **G3:** 4 px dot at 50% white (`styles.css:451`) | A 3×10 px tick at full opacity that never animates | It's a fixed reference mark |
| **G4:** fallback drawing, then the photo arrives | Layer the photo over the drawing and fade it in with the existing `arrival-photo-in` (280 ms, scale 1.04); never remove the drawing first | A layered fade can't blink or shift the layout; swapping elements can |
| **R1:** "You're here" shows within 30 m at accuracy under 20 m | Add a buffer: once shown, it stays until you're more than 50 m away. Fade the wording change over 200 ms and announce it once through `aria-live` | GPS wanders about 10 m while you stand still, so a single threshold flickers between "You're here" and "Turn left" |
| **R3:** the Favorites chip disappears when the last favorite is removed | Keep it while it's selected; hide it only once it's turned off. Enter at scale .95 + fade, 200 ms | A selected filter vanishing under your finger jumps the map back to all walks with no explanation |
| **C1:** the "What now?" block replaces the title row | Check that `.sheet-peek-mark` still sits under the new block, so the snap point lands just above the first card | The block changes the sheet's height, and the snap points depend on where that marker sits |
| **P1 fix:** lift the map notices | Move notices with `transform`, like the map buttons that follow the sheet; fade in over 150 ms with no slide | Moving them with `bottom` forces layout on every scroll frame, and a sliding notice on a loading map looks broken |

## Verdict: approve, with three conditions

- **Problems you'd feel:**
  - **G1's focus timing:** if focus doesn't come straight from the tap, Pick a place looks dead on iPhone.
  - **R1's flicker:** a banner that changes its mind while you stand still undermines trust at the most important moment
    of the walk.
- **Leave out:** an entrance for the "What now?" block, motion on the chips beyond a colour change, and the dial settle at a
  turn (already after the demo). If the settle is built later, it fires on the real turn together with the buzz, never on
  a ‹ › preview.
- **Speed:**
  - Make the needle easing independent of the refresh rate.
  - Move notices with `transform`, not `bottom`.
- **Accessibility:** under reduced motion, drop the blur and scale and keep the fades. This matches the plan's existing
  rule.
- **Left alone on purpose:**
  - The heart's bouncy pop (`styles.css:1255`, which the detector flags): it's a rare, celebratory tap and the bounce fits.
  - The 500 ms finish card: outside this plan.
- **Conditions before building:**
  - Write the G1 focus rule into G1.
  - Write the R1 50 m buffer into R1.
  - Write the R3 chip-persistence rule into R3.

  The rest can be done during the build.
- **Needs a real iPhone:** the keyboard focus and the 120 Hz needle speed can't be tested in a browser.

## Build status (2026-12-01)

Steps 1–8 of the build order are built, uncommitted, and checked in the browser at 375×812 and 320×568. Step 9 (re-run the
critiques) is still to do.

**Changes from the plan:**
- **G3:** the turn symbol sits at the **bottom** of the dial, not the top, because the needle mostly points up and would cover
  it there.
- **G4:** the hero shows stop 1, so the photo strip below starts at stop 2 and the first photo isn't shown twice.
- **Motion review:** the G1 focus rule, the R1 50 m buffer and the R3 chip-persistence rule are all built in.

**Still unchecked:** iPhone keyboard focus from Pick a place, the 120 Hz needle speed, and the new buzz patterns. All need a
real phone.

---

# Re-run: the three critiques after build steps 1–8

`/impeccable critique` re-run, 2026-12-01.

**Method:** dual-agent. There were three design reviews, one per screen, and one detector and browser pass covering all three.
They ran on the local build (localhost:3000, where the Google key works) at 390×844 and 320×568, with GPS and the compass
stubbed for the walk screen.

**Snapshots:** `.impeccable/critique/2026-12-01T20-24-30Z__*`.

| Screen | Before | Now | Plan target | Met? |
|---|---|---|---|---|
| Main map screen | 23/40, one P0 | **27/40**, no P0 | 28+, no P0 | P0 gone; one point short |
| In-walk compass | 24/40 | **22/40** | +2 | No: down 2 |
| Plan detail and place card | 26/40, one P0 | **28/40** | +2 | Yes (the P0 was the live key, which doesn't apply on localhost) |

**What worked:**
- The blank map is fixed.
- The location-denied path is now strong: Pick a place takes the fill and one plain line says why.
- Pick a place goes straight to suggestions.
- "Meet at Haymarket" under the title.
- The fixed-height hero.
- Failed legs fall back to an estimate.
- The "You're here" guard (good fix, held to 50 m, never moves on by itself).

**What the re-run found, by screen:**

- **Main map (27):**
  - **[P1] The answer doesn't answer "what now?".** Suggestions are 3-stop walks titled by their *last* stop. Two cards can
    hold the same stops reordered, and after a pastry shop the first pick is another pastry shop.
  - **[P1] Near me leaves its answer under the nav, and the map never shows the start or the suggested stops.**
  - **[P1] "Near me" fails contrast,** 3.9:1 (white on `--route`). Both reviewers and the detector caught it.
  - **[P1] Two unlinked "who" controls:** the Date / Friends / Family chips, and Filters' "Good for" group.
  - **[P2] The floating nav covers the action row at closed and the first card at peek.**
  - **Smaller:**
    - The heading order is h1 → h3 → h2.
    - Clearing the search loses focus.
- **Compass (22):**
  - **[P1] The buzz vocabulary is never taught,** and Android's wrong-way can feel like "right".
  - **[P1] The iPhone buzz path is unverified,** and the compass-haptics doc says it can't fire from GPS.
  - **[P1] At 320 px the map is 72 px tall.**
  - **[P2] My two deviations from the plan made things worse:**
    - The turn symbol at the bottom of the dial hits the needle exactly when the stop is behind you.
    - The step-counter fix now reads "2/2" while › still works. The arrive step also loses its distance.
  - **[P2] The needle keeps spinning in "You're here".**
- **Plan detail and place card (28):**
  - **[P1] The stops are below the fold behind about 370 px of photos.** The new 210 px hero added to the existing strip.
  - **[P1] The place card's five equal circles.** At 320 px, Call and Website are cut off.
  - **[P2] The fallback drawing has no stop numbers.**
  - **[P2] Haymarket, the rating and the first photo each show twice.**

**Quick fixes that would lift the scores before the demo:**
- `--route-dark` on Near me.
- Scroll the sheet after Near me succeeds.
- Count steps from `index`, and show "N ft to go" on the arrive step.
- Move the turn symbol beside the distance.
- Freeze the needle when "You're here" shows.
- Drop the stop photo strip below the hero, or the hero itself.
