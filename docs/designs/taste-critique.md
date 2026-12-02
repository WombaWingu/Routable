# Whole-app critique against /design-taste-frontend

Generated 2026-12-02. Rules from the tasteskill 2.5 references (`copy.md`, `system.md`, `motion.md`) and its checker
(`consistency.mjs` on the welcome screen at 390). The rest of the app was checked with the same rules in the browser at
375×812, screen by screen, with a script that looks for:
- controls without a name
- images without alt text
- tap targets under 44px
- text under 13px
- all-caps labels
- heading jumps

**Screens checked:**
- welcome
- Explore (peek and full)
- filters
- search
- the place card
- the walk page, walking, and arrival at a stop
- the finish card (dev harness)
- Profile
- Log (from code; nothing submitted)

## How the rules map onto an app

The skill is written for marketing pages: a hero, one section per screen, a nav, a footer and a dealt moment. Routable
is a phone app (`kind: software`, Operate). Three groups of rules:

- **Apply as written:**
  - copy rules (headings, buttons, form labels, no questions or exclamations, sentence case)
  - type floor (nothing under 13px, reading text 16px)
  - body text at 7:1
  - tap targets 44px
  - the keyboard and head rules (skip link, headings in order, names, alt text, share tags)
  - one system for buttons, links and focus
  - the hover layer (fine pointer only)
  - no captions on pictures
  - never violet
- **Translate:** "the hero" is the welcome screen, and "the dealt moment" is the roll developing on the finish card,
  which shipped last round.
- **Not applicable:**
  - one section per screen, `.wrap` sections, nav and footer anatomy: an app has a map and a sheet, not sections
  - the place action bar
  - photo counts per page
  - effects and scenes
  - the address rule: no house numbers or phone numbers. That rule is about a fictional client's own contacts. The app
    shows real, public business data from Google (an address, a Call button), which is the point of a place card.

## Checker results (welcome, 390)

The checker found 15 FAILs and 4 WARNs. Those that apply:

- **copy-headline / copy-fact:** "Welcome to Routable" doesn't say what the app is, and the first screen has no hard
  fact.
- **text-contrast:** the pitch is `--muted` #575B53 on white, 6.94:1. Body text needs 7:1.
- **container-edges:** the welcome card's content sits 49px from each edge at 390. It should be 16-24px.
- **hover:** the buttons don't answer the pointer.
- **skip-link:** the first Tab stop is a button, and there's no skip link.
- **share-meta:** there are no og or twitter tags, so a shared link shows no picture or title.

Not applicable: `hero-screen`, `section-height`, `one-section`, `empty-area` (the topo art is the background) and the
`.wrap` part of `container-edges`. These need marketing sections. Passed: the 320 walk, a11y-name, lang, page-meta,
menu-toggle and focus-hidden.

## Changes, by rule

### 1. Copy

| # | Where | Now | Change |
|---|---|---|---|
| 1 | Welcome h1 | "Welcome to Routable" | "Boston walks, ready to go" (category and place), with a hard fact in the pitch: the real walk count |
| 2 | Welcome pitch | grey #575B53 body text | ink-colored text, with the count: "37 walks, 2 to 5 stops each: …" |
| 3 | Explore h1 | "What now?" (a question) | "Your next stop" |
| 4 | Company chips label | "Who’s with you?" (a question) | "Walking with" |
| 5 | Explore list heading | "Explore Boston" (a bare command; "Explore" is banned) | "Walks in Boston" |
| 6 | Finish card | "Favorite stop?" | "Your favorite stop" |
| 7 | Profile compare | "Which walk was better?" | "Compare two walks" |
| 8 | Log form labels | "How did you get here?", "What day did you go?", "How much did it cost?", "How many people did you go with?", "How do you intend to get there?" | "Getting there", "Date", "Cost", "People", "Getting there" |
| 9 | Keep going line | "Not done yet? Add a short stretch…" | "Add a short stretch nearby, picked from where people go next and what’s open." |
| 10 | Meta | title "Routable \| Boston walks", description "Explore Boston one walk at a time." | title "Routable: walking routes around Boston"; description "Short walks around Boston with the stops in order, the route between them and the nearest T." |

### 2. Type and contrast

11. **Nothing under 13px.** `--text-xs` goes from 12px to 13px. That covers T chips, stop badges, card meta, review
    lines, credits, the profile footer and nav labels.
12. **Reading text at 16px.** These paragraphs move from 14px to `--text-md`:
    - the keep-going line
    - the color-hunt line
    - the getting-there note
    - the place card's "Start here" hint
    - the travel line
    - the profile footer

    Meta lines (times, counts, "On 2 walks") stay at 14px.
13. **Body text at 7:1.** `--muted` darkens from #575B53 to a value at 7:1 or more on both white and the cream
    `--canvas`, so every grey sentence passes.
14. **No tracked all-caps.** These seven labels become sentence case at 13px, weight 500:
    - `.search-empty h3`
    - `.plan-label`
    - the Log details header
    - filter legends
    - `.place-results h3`
    - `.hood-label`
    - `.recent-head`

    `.city` loses its letter-spacing.

### 3. Keyboard, structure and head

15. **Skip link:** add "Skip to the walks" as the first focusable item. It jumps past the map to the sheet.
16. **Heading order:** search results' "Places" goes from h3 to h2, so it no longer comes after the h1 before any h2.
17. **Share tags:** add `og:title`, `og:description`, `og:type`, `og:image` and `twitter:card` (summary_large_image),
    with `public/share.jpg` as a still of the app. Theme color and icon already exist.
18. **Focus ring:** the activity card's ring (30% lagoon, under 3:1) becomes the app's standard 3px `--accent-dark`
    ring.

### 4. Tap targets (44px)

19. The search field and its Clear button go from 42px to 44px.
20. The walk sheet's grabber is 28px tall. It keeps the 28px look and gets a 44px hit area.

Checked and already fine: the photo credit links have 44px hit areas through `::after`, and the leg mode chips do too.
The 18px the script measured there is a false alarm.

### 5. No caption or label on pictures

21. **Walk page hero:** remove the stop number and name chip on the photo. The stops list right under it names stop 1.
22. **Finish card roll:** remove the dare under each photo. The dare moves into the photo's alt text.
23. **Finish card finds:** remove the find name under each photo. It stays in alt.
24. **Profile, Your Boston:** remove "On the way to …" under each photo. It stays in alt.

Kept on purpose: Google's photo author credits on each photo. Google's terms require the attribution shown with the
photo, so the skill's "one footer line" can't apply. The map's photo cards are cards with the name inside their padding,
which the rule allows.

### 6. Motion: the hover layer (fine pointer only)

25. **Buttons:** on hover, primary and secondary buttons step up 1px and darken a step. That covers `.plan-primary`,
    `.plan-secondary`, `.catalog-button`, `.what-now-*` and `.snap-take`.
26. **Linked cards:** walk cards in the list, keep-going options and activity cards lift 2px, with a darker border.
27. **Linked photos:** the walk hero and walk card photos zoom to 1.03 inside their frame.
28. **Text links:** `.inline-link` gets an underline that draws on hover.
29. **Reduced motion:** colors still change, nothing moves.

The press stays at scale .97 (DESIGN.md), not the skill's .985. See the conflicts.

### 7. Welcome screen layout

30. The welcome card's side margins at 390 drop from 49px to 20px, so the content sits on 16-24px edges.

## Conflicts with DESIGN.md: kept, needs your call

| Skill rule | DESIGN.md decision | Why it's kept |
|---|---|---|
| Never violet: OKLCH hue 270-330 is turned to 255 | `--route` ultramarine #5B6CF0 (hue 273) and `--route-glow` (278) | At hue 255 the route becomes #007AEE: iOS and Google blue, beside the GPS dot (#1A5FD0) and the Blue Line. DESIGN.md chose ultramarine to stay apart from both. |
| Press: 1px down and scale .985 | Press scale .97 over 160ms | The founder's motion rule, already enforced by `lib/design-rules.test.mjs` |
| No scroll-snap | The Explore sheet snaps closed / peek / full | It's the sheet's drag gesture, not page decoration |
| Credits in one footer line | A credit on each Google photo | Google requires it |
| Focus ring 2px | 3px `--accent-dark` | Stronger than the rule asks, and readable outdoors |

## Build status (2026-12-02)

All 30 changes are built, plus three that came up while checking:
- review author links got a 44px hit area
- "I already have an account" became "Sign in" (buttons are a verb and an object)
- the finish card's "What now?" button became "Find a next stop"

Two new tests in `lib/design-rules.test.mjs` hold the type floor (no size under 13px, no all-caps) and the copy rule (no
question or exclamation headings or labels). The new rules are also written into DESIGN.md.

**Checker on the welcome screen at 390:** 15 FAIL / 4 WARN went down to 11 FAIL / 3 WARN.
- **Now passing:** `copy-headline`, `copy-fact`, `text-contrast`, `focus-ring`, the 16-24px edges, `share-meta`.
- **Still failing:** `text-only`, `hero-screen`, `section-height`, `one-section`, `empty-area` and the `.wrap` half of
  `container-edges`. These are the marketing-page structure rules this doc marks as not applicable.
- **Still warning:**
  - `hover`: the checker runs as a phone, and phones get the press only.
  - `moment-none`: the app's moment is the roll on the finish card, which isn't on this screen.
  - `skip-link`: the welcome card has no nav to skip. The app itself now has "Skip to the walks".

**The in-browser check on Explore, search, the place card and the walk:** nothing under 13px, no all-caps, no heading
jumps, and no tap target under 44px. The only remaining "small" ones have 44px hit areas through `::after`: the photo
credits, the reviewer names and the leg mode chips.

**Still open:** the five conflicts in the table above.
