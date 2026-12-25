# ontheway design rules

Rules the founder has set for ontheway's UI. Each one has its reason and the source. `lib/design-rules.test.mjs` enforces the ones that can be checked in code.

## Color

- **The brand accent is deep lagoon: `--accent` `#0A7F95` fills (primary buttons, the logo mark, selected and done states) with white `--accent-ink` text on them (4.7:1), `--accent-dark` `#086A7C` for small text, links, borders and focus rings, and `--accent-line` `#3E9AAD` for edges (3.3:1). Walk routes are `--route` ultramarine (`#5B6CF0`), mirrored by `ROUTE_THEME` in `lib/map-style.mjs`; ultramarine is only for the map line and the marks that mirror it (map key, legend, done stop pins, stop rings, direction rails). Hearted walks use rose `--favorite` `#C2546B`, and their first stop carries a heart. No purple.**
  Why: research (2026-12-01) found aqua, mint and green crowded (Beli, AllTrails, Citymapper, Transit, the MBTA ferry); deep lagoon holds up in daylight (4.4:1 on the cream) and reads as harbor water rather than any one app. Ultramarine keeps the route cool next to the lagoon but clearly apart from it, from Google Maps blue and from every T line, and passes on the map (3.9:1) and against the navy pins (3.3:1). Coral was the color-wheel opposite but sits between the Red and Orange Lines and next to the rose favorites.
- **Walks you've finished are drawn in the walked green `--walked` / `ROUTE_THEME.walked` (#22A06B) on the map: their line, stop rings and glow. It wins over the favorite rose; the heart on stop 1 stays rose.** A walk's glow always has its line's color, also a saved one's: blue left around rose reads as purple.
  Why: at a glance you see which walks you've done. It's the same green the walk already uses for legs walked and stops done, lighter than the Green Line.
  <!-- 2026-12-02: "every route a user completed it should be green … on the general map" -->
- **Selected states are never a tint alone: a selected chip or toggle gets the `--accent-dark` edge at 2px (border plus a 1px inset shadow) or a full `--accent` fill.**
  Why: the tint is about 1.1:1 against white and disappears outdoors.
  <!-- 2026-12-01: "Aqua + blue route", "Deeper rose + heart badge", "Palette + selected chips" -->

- **Dark mode ("harbor at dusk") is a second set of values for the same tokens, in `:root[data-theme="dark"]`: blue-charcoal canvas `#101820`, surface `#19242D`, raised `#23313B` (dialogs), off-white ink `#F2F3EE`. The lagoon fill `#0A7F95` and the navy stops and banner stay exactly as they are; links, focus and selected edges use the lighter lagoon `#78CDD8`, the route the night ultramarine `#7889FF` on a dark casing, favorites `#E68196`. Text on an `--ink` fill uses `--on-ink`, never `--on-accent`; a word to tap there (Undo) uses `--yellow-on-ink`. Appearance is System / Light / Dark in Profile.**
  Why: the light theme stays unchanged; the dark one keeps the harbor identity and holds the same contrast targets (New features/Routable_Dark_Mode_Colour_Strategy.docx).
- **The map has its own dark palette (`DARK_MONO_STYLE`, `ROUTE_THEMES.dark` in `lib/map-style.mjs`), never `invert()` or an overlay: that would flip the route, photos and T colors.**

- **Illustrations have their own palette, `--art-*` (mint, amber, rose, ultramarine and lagoon over cream and night), used only inside drawings (`app/boston-art.jsx`).** They are original, flat, cut-paper scenes of Boston; dark mode is the same city at dusk with its windows lit. Controls, text and states never use an `--art-*` colour. A drawing also stands in for a Google photo that hasn't loaded, was refused or is over the cost ceiling, so a card is never a black or grey box.
  Why: lagoon stays the brand; the drawings bring the warmth without giving four more colours a meaning in the interface.

## Tokens

- **Colors and font sizes come from the tokens on `:root` in `app/styles.css`. No raw hex colors or font sizes anywhere else in the stylesheet.**
  Why: round 3 found 113 hex colors and 52 font sizes, and the drift showed. A small set keeps every screen speaking the same language.
  <!-- 2026-11-29: UI round 3, Phase 1 (typeset + colorize) -->
- **Type scale: six steps, `--text-xs` 12 · `--text-sm` 14 · `--text-md` 16 · `--text-lg` 20 · `--text-xl` 28 · `--text-2xl` 40.** Fluid headings may `clamp()` between two steps.
- **Colors by role:** `--ink`, `--muted`, `--faint`, `--surface`, `--canvas`, `--sunk`, `--line`, `--line-strong`, `--route` (map ultramarine only), the lagoon `--accent` / `--accent-ink` / `--accent-dark` / `--accent-press` with `--accent-soft` / `--accent-line`, and `--success` / `--danger` / `--warning` with their `-soft` fills. Map and MBTA colors have their own tokens because the world fixes them.

## Type

- **Titles (`h1`, `h2`) use Young Serif, self-hosted from `public/fonts`, at its one weight (400). Body text stays on the phone's own face (`--font-body`).**
  Why: a warm North End bakery-window serif gives the titles Boston character; the system face keeps body text fast and readable on Android, where Avenir is missing.
  <!-- 2026-11-29: founder picked Young Serif over Fraunces and Bricolage Grotesque -->

- **Nothing on screen is under 13px (`--text-xs`), sentences people read are 16px, and labels are sentence case: no tracked all-caps.**
  Why: /design-taste-frontend's type floor; 12px chips and spaced capitals were hard to read outdoors.
  <!-- 2026-12-02: "using /design-taste-frontend rules critique the whole app … implement ALL" -->
- **Grey text (`--muted`) is at least 7:1 on white and on the cream.** Why: grey carries whole sentences in this app.

## Logo and opening (`lib/brand.mjs`, `app/logo.jsx`)

- **The logo is City Thread: "ow" written as one continuous line, with "ontheway" under it or beside it.** The line is one path in `lib/brand.mjs`, and every other file is made from it with `node scripts/brand.mjs`: `public/brand/` (logo, wide logo, symbol and wordmark, each for light, for dark, in black and in white) and the app icons. Never redraw, close, split, outline or recolour the line.
  Why: every journey is part of a larger story, and the mark says it in one stroke.
  <!-- 2026-12-21: "every journey is part of a larger story"; "Do not redesign the approved logo without justification" -->
- **On light the line is Lagoon (`--accent`), on dark `--accent-on-dark`; the word is `--ink`. App icons are the cream line on a Lagoon tile.** `--logo` carries the switch. Black and white versions are for one-colour printing only.
- **The app opens with the line drawing itself, then the name: 1.8 s in all, and it never holds the app back.** It's plain CSS in the page's first HTML, so it runs while the app loads. The moment the app is ready the opening lets taps through and fades over `--dur-base`, wherever the line had got to. On the welcome screen the logo carries on from that point.
  Why: a loading screen people wait for anyway may as well say who this is. One that makes them wait is a cost.
- **The same stroke belongs to a walk only when a walk is planned, made, finished or retold:** places you plan around are strung on a dashed line, which goes along with every change; once they're a walk its real path draws itself over the dashes; the finish card draws the walk, and at the end of a replay the line becomes the logo's. All use `--ease-thread` (`drawn` in `app/motion.js` where a script draws). Nothing people see many times a day draws itself. With less motion every line is simply there.

## Motion

- **Every movement is one of four. *Answer*: what you touch says so, at once and in place. *Carry*: you go somewhere, and the one thing you were looking at comes along. *Join*: the walk's own line really changes. *Keep*: something rare has happened, and it's shown once. A movement that is none of these isn't built.**
  Why: one idea behind every movement makes the app feel made by one hand, and it's the test for saying no to a pretty one (`docs/research/2026-12-21-motion/report.md`).
  <!-- 2026-12-22: "I approve the Answer, Carry, Join, Keep motion design language" -->
- **Everything you can touch answers at once: it gives a little by its size (`.97`; `.94` for things under about 50 px; `.985` for cards) and darkens a little, on in `--dur-answer`, off in `--dur-quick`. Rows and words keep their size and get a tint behind them. At night surfaces light up instead. With less motion only the shrinking goes. One recipe in `app/styles.css` does all of it and is the only place with `:active`; a control that needs a transition of its own starts it with `var(--press-ease)`. A control that can't be used doesn't answer. A tab is on from the touch, before its page is ready.**
  Why: 28 of 53 kinds of control did nothing under a finger, all 54 walk cards among them, and on a slow phone a tap gave no sign until the page changed. `e2e/answer.spec.mjs` finds a control that forgets.
- **The ring around what has the focus is for keys. A finger never draws it; the first key that's pressed does.** The focus itself is where it should be either way: on the name of what opened, and afterwards back on what you tapped, also on an iPhone, where a tapped button never gets it (`pressed()` in `app/layers.js`).
  Why: Safari drew it around the Close button of every page opened with a finger, as if that button had been chosen.
- **A button that has to wait says so at once ("Accepting…"), and says it's done only when it is. It keeps its size, its place and the focus meanwhile, and doesn't give a second time. If it fails, the button comes back with the reason beside it.**
  Why: a person shouldn't have to wonder whether a tap arrived, nor read "Friends" about someone who isn't yet.
- **When a choice changes numbers, only those numbers move: the new one crosses the old where it stands (`app/count.jsx`), from below when it grew and from above when it fell. Nothing counts up.**
  Why: it shows what the choice did, and a number that runs up has to be waited for.
- **Entrances use `var(--ease-out)`, and bottom sheets use `var(--ease-drawer)`. Never use the built-in `ease`, `ease-in` or `ease-in-out` keywords on `transform`.**
  Why: the shared curves give instant feedback and keep the whole app feeling the same. The built-in keywords are too weak and feel sluggish.
  <!-- 2026-11-29: after /review-animations, "can you apply them" -->
- **Hover effects that move or restyle a surface go inside `@media (hover: hover) and (pointer: fine)`.**
  Why: on phones a tap triggers hover, and an ungated hover leaves the element stuck in its hover state.
- **Fine pointers get the hover layer: buttons step up 1px, linked cards lift 2px, photos that open something zoom to 1.03 in their frame, text links draw an underline.**
  Why: /design-taste-frontend motion rules: every control answers the pointer.
- **Every movement has a `prefers-reduced-motion: reduce` variant that keeps fades and drops motion. That includes JS smooth scrolling (use `scrollBehavior()` in `app/page.jsx`).**
  Why: people who turn motion down still get the state changes, just without the movement.
- **Exits are faster than entrances** (e.g. the place card arrives in 200ms and leaves in 150ms; on phones 340ms in, 200ms out).
  Why: arriving is the moment the user watches, while leaving should get out of the way.
- **Durations come from the tokens in `:root`: `--dur-answer` 100ms (under the finger, words that change), `--dur-instant` / `--dur-exit` 150ms, `--dur-quick` 160ms (letting go, small things arriving), `--dur-base` 200ms, `--dur-moderate` 280ms (cards, panels), `--dur-large` 340ms (sheets, the replay's arrivals), `--dur-map` 420ms (a stretch you walked turning green), `--dur-moment` 900ms (once, and kept: the tint on the card you left), `--stagger` 50ms. Curves: `--ease-out` to enter, `--ease-in-out` to move something already on screen, `--ease-drawer` for sheets. JavaScript motion reads the same values from `app/motion.js` (`DUR`, `EASE`, `reducedMotion()`, `viewTransition()`); a design-rules test fails if the two drift apart.**
  Why: one set of numbers keeps CSS, Web Animations and rAF motion feeling like the same app, and a raw `230ms` in a new rule is a sign nobody chose it.
  <!-- 2026-12-20: motion design upgrade brief, "motion system tokens for duration, easing, press, entrance/exit, sheets, shared-element, stagger, reduced-motion" -->
- **Lists people scroll many times a day (walks, places, stops) never stagger in. Content that arrives once after a wait may: a shared walk rises 8px into the Feed over `--dur-moderate` the first time it's there since the app was opened, and only among the first five, `--stagger` apart. Switching sides or coming back plays nothing again, and what comes in further down is simply there. A reduced-motion fade only. Nothing waits on it to be tapped.**
  Why: motion on something seen tens of times a day makes the app feel slower; an arrival after "Loading…" is seen once and reads as the content landing.

- **Things keep their place when you act on them.** One pattern per relationship, all interruptible, none of them delaying the action:
  - A list row joins, leaves or moves by sliding from where it was (`app/flip-list.jsx`, `--dur-base`), and what stands round the list goes along. A stop you drag is under your finger to the pixel, and its neighbours make room. A stop that has just joined glows once.
  - What you're planning hangs on one line, like beads on a string. Add a stop and the line is pulled out to it (`--dur-large`), its number coming up as the line gets there; take one off and it pulls straight (`--dur-moderate`); every other stop stays on it all the way. The map holds still, unless the new stop is out of sight. Saved, the walk's real path draws itself over the dashes, once (`--dur-moment`).
  - A friend's idea you say yes to leaves the conversation and becomes a stop. Once the server has said yes, never before, its card loses the dashed edge where it stands and its picture goes to its number in the walk above (`--dur-large`). When someone else said yes, the stop is simply there.
  - What you say rises out of the box you wrote it in, once the others have made room. What you take back fades where it stood, and then the rest closes up. What other people say is simply there: it never moves what you're reading, nor the box you write in.
  - Opening a walk carries the card's own title to the page's title, and the page goes from where it is to its place, never by way of the top of the screen; the title takes the focus. Back finds the list where you left it, with focus on the same card, tinted for `--dur-moment`.
  - A friend's walk and a neighborhood open out of their picture: it goes to the top of the page, the same part of it at the same size, and the name with it. When you leave, both go home. There's one of each on the screen, never two. When nobody could follow them (the card is off the screen, you've read on, a panel would cut the picture off), nothing flies and the page fades.
  - A sheet or card on its way can be caught: a finger on it stops it where it is, and it goes on from there.
  - On a phone a place's card stands beside the map, and the map stays in use: tap the next place and the card stays, only its words change. Its X, Escape, one Back or a tap on the bare map closes it, however many places you looked at. On wider screens, and over a page, it's a dialog in the middle that only ever grows downward.
  - The place card leaves the way it came, and the page under it is where you were. Its way out plays before the dialog is closed (`leave` in `app/motion.js`), because Safari doesn't play a closed dialog's.
  - From a row to its place the list isn't scrolled past you. Its edge goes down like a curtain and the map is there, beside the card; closing draws it up again over the same row.
  - A sheet over the page (Share, Invite, a list, a day) goes back down the way it came. As it sets off, the focus returns to what opened it and the page takes the next tap. Opened with a finger it's there to be seen first: a field in it waits for a tap before the keyboard comes.
  - What you type in is in sight over the keyboard. The page or sheet it's on goes up and down with the keys, once each way, and what's behind it holds still. The tabs are away for as long as the keys are up.
  - The list's search comes up to the top as you go into it and stays there while you type: what stands over it leaves with the first letter and is back with the last. Clearing it is no reason to put the keyboard away.
  - A panel comes from its button while what's below makes room. On the way out it fades where it stood and the rest closes up (`slide` and `ghost` in `app/motion.js`).
  - The map moves only when there's something new to look at. A heart leaves it alone, so do filters while one of the walks left can still be seen, and after All walks it's where you left it.
  - The place whose card is up grows where it stands and wears a ring. It keeps both when the card has closed, so the map still shows where you were. As the card comes the map makes room for the walk's stops, once; after that it holds still unless the next place is covered or out of sight.
  - A walk's photo fades in over its drawing, once. When you come back to the list it's simply there.
  - Rows still on their way keep their room: two grey ones, the size of a row, and no spinner. A list you search in never gets shorter while it's open, so the field you type in stays under your eyes. "No … match" is said when everyone who was asked has answered.
  - A photo opens from its thumbnail and goes back to it (`app/photo-viewer.jsx`); a swipe down, Escape and Back close it, and nothing under it.
  - On the way to a stop you get none of this: only the instruction changes. As you arrive, the stretch you've just walked turns green, once, from the last stop to this one, and the map makes room for it above the card. Nothing hops, counts or cheers, and at any other moment what you've walked is simply there.
    <!-- 2026-12-22: "allow the completed section of a walk to transition to green once" -->
  Why: the eye follows the object, so nobody has to work out where they are.
- **A heart fills where it stands: no pop, no burst. The walk turning rose on the map is the reward.** A screen reader hears where to find it again. Only the first walk someone ever saves shows them where it went: its line comes off the map and lands, small, in a row of the walk's bar with the same words, for four seconds. Once a person, not once a phone.
  Why: people save many walks in a row, and a small firework is fun twice. The colour on the map is still there tomorrow.
- **Me stands still, but for one moment: the first time you've walked in a neighborhood, the walk that took you there draws itself on your map, and the neighborhood's picture is set down beside it. Once, on the phone you walked with, after a walk you finished there (one logged by hand is simply there).** The page has the spot in sight before anything moves, and nothing else on it does.
  Why: a map of all you've walked that drew itself at every visit made a new neighborhood look like any Tuesday.
  <!-- 2026-12-24: "Build it", after the prototype -->
- **A finish is saved before anything moves.** The walk is written first, in the same tap; the card, the drawing and the shared-route count come after. A second tap finds nothing left to finish.
- **The finish page comes up whole, and one thing on it plays, once: the walk draws itself in `--dur-moment`, and each stop lights as the line touches it.** Only the stops you were at are lit. The words are there from the first frame, and nothing waits for the line. Picking a favorite stop changes only that place on the page: the list gives way to the stop's picture where it stood, and what's below closes up.
  Why: it used to come in three layers for 1.3 seconds, with the stops lighting on a beat of their own, up to a third of a second after the line had passed.
- **On phones the map runs under the sheet's rounded corners (`--sheet-tuck`), never up to its edge.** Why: a corner with nothing behind it shows the page's own colour as a dark notch.

### Journey Replay (`app/journey-replay.jsx`, `lib/replay.mjs`)

- **Every frame is a pure function of time: `lib/replay.mjs` turns a finished walk into a timeline of beats (opening, depart, leg, stop, photo, reflect, city) and gives the camera, the drawn length and the featured photo for any moment. The component runs one rAF loop that writes transforms and opacity straight to the DOM; React renders only when the beat changes.**
  Why: pause, scrub, skip, replay and reduced motion all come free when time is the only state, and a phone never re-renders the tree 60 times a second.
- **The replay draws only what the walk recorded, and says which kind each thing is: the planned route (`completion.path`), the stops reached, the walker's photos and the finish time. No GPS trace, no duration, no pace, no steps.** The facts line names the kind: "4 stops" (reached) or "4 stops planned" (an older finish), "2.2 mi planned route" ("route" for a walk logged by hand, routed between its places) or "about 0.8 mi stop to stop": always the itinerary's, never measured, and a skipped stop's legs stay in it. "How this replay was drawn", a disclosure under the end's buttons, says the rest in a sentence each.
  - Stops: since 20 Dec a finish keeps the stops it reached (`completion.walked`, skipped ones left out). A walk logged by hand counts as reached (the walker named every place; the log's filler notes are not shown). An older finish kept only a count, and a walk with friends marked walked never knew, so their stops are the plan's, and the notes say which of the two: drawn as rings, never filled, each card says "Stop 2 · on the plan" (a place in order, never "x of y"). When the walk no longer has as many stops as the count, none is named.
  - Time of day: only a walk finished live knows its hour. A logged walk (a date only) and a friends' walk (marked walked when swiped) say the day alone, with no light wash.
  - Photos: a shot's run is the walk session's id, which is the finish's id, so they match exactly, resumes included. Older shots match by time, at most 4 hours before the finish and only the latest run, so an attempt ended earlier never lends its photos. A photo sits where it was taken if its point is within 250 m of the line ("Taken here"), else spread along the stretch it was taken on ("Somewhere on the way to Hatch Shell"), else in the roll at the end. The caption under each print says which.
  Why: the app stores the plan, not the path walked (PROGRESS R7). A replay that invented a track or a pace would be the first untrue thing the app says about someone's own day.
- **The story is AllTrails-quiet and Lapse-warm: the title and "Saturday afternoon · Dec 19" over dimmed Boston; the line draws at street level with a soft light at its head; each stop gets a card for a beat; each photo arrives as a print that develops (blur and grey to sharp) and then pins small to its place; the camera pulls back to the whole walk, then to every walk this person has done, in green. Facts wait for the end. The light wash follows the time of day the walk finished.**
  Why: the Mobbin study (AllTrails recap, Lapse, Retro, Apple Fitness): stats up front make a memory a report; photos feel like memories when they arrive as objects.
- **Controls never hide: play/pause and close at the top (44px), a scrubber with a tick per chapter, Space/K, ←/→ by chapter, Home/End; Escape and Back close the replay and nothing under it. Focus moves to Watch again at the end and back to the button that opened it on close. The end panel scrolls rather than covering Close (big text, a phone on its side). The end offers Watch again, Share with friends (signed in, social ready; it opens the existing share sheet, so the walk's own privacy rules apply) and Make a postcard (below).**
- **A friend's shared walk replays from the Feed ("Replay the walk" on a shared walk's page) from the share alone (`storyFromShare`): its title, area, named stops in order, the day it was shared and its one shared photo, if any, in the roll (a shared photo has no location, so it's never pinned). The line is drawn stop to stop. Nothing else of theirs is looked up, nothing of yours is mixed in (no Your Boston, no city beat), and there is no postcard: it ends on Watch again and Walk this. A share itself carries only the stops reached, never a skipped one.**
- **The postcard is previewed before it goes anywhere: "Make a postcard" opens the picture as it will be, with "Show the date" off by default (the date only, never the part of the day) and Share (or Save image where the phone can't share files) and Back. Two compositions at 1080×1350: with photos, the walk whole across the top and a row of up to three of your prints under it, never over it; without, the walk large with its first and last stops named. Both: the city's other walks faint behind, rings for planned stops, the area (or the date) over the title, the facts under it, "ontheway." at the top.**
- **The ending is the walk: as the end panel arrives, the camera eases (340 ms; at once under reduced motion) the whole walk, or the walk among your others, into the space between the top buttons and the panel's words, measured again when the phone turns or the notes open; the pinned prints fade, since the roll below has them; the title moves from where the reflection left it into the panel instead of blinking. A tap on the walk at the end does nothing; Space on a control is that control's.**
- **Under reduced motion the replay is a still frame: the whole walk, every stop, photos fading in at their pins, captions changing without movement. The scrubber and keys still move through the chapters.**
- **Entry: "Replay your journey" on your own walks; "Replay the walk" stays on a friend's share. On the finish card it is the opening picture (`.replay-hero`): the walk draws itself once, beside the button's words. It never plays the replay by itself. On a past walk, on a walked plan and on Me's activity cards it is a button with the walk's sketch. Its sketch is the shared element of a view transition into the replay where the browser supports it. The button preloads the replay chunk (18 KB, 7 KB gzipped, in the production build) and the page renders it without a Suspense round once it's here, so the transition sees the replay's first frame. If the chunk can't load, an error boundary says "The replay didn’t load…" for 4 s and closes, and the page under it stays; the next tap asks for the chunk again (checked against the production export). No Google call anywhere: the backdrop is the app's own city lines, T lines and area names.**

- **Motion libraries have one job each: GSAP for a rare authored moment (the color cameo's entrance, the sign-in's walk drawing); plain three.js only for the sign-in background (`app/welcome-scene.jsx`: every walk on the dark harbor, one drawn at a time in route-glow). Neither runs on the map sheet (its page-scroll snapping is native); under reduced motion they show one still frame or nothing.** Lenis and Vanta left with the old Profile cover (2026-12-20); everything else is CSS or Web Animations.
- **Less motion can be chosen in Settings, whatever the phone says (`lib/motion-choice.mjs`): it switches the same `prefers-reduced-motion` rules on. So a new movement needs no second variant, and JavaScript asks `reducedMotion()` (`app/motion.js`), never `matchMedia`.**
  Why: the research arc (2026-12-03) keeps the phone a companion, not the activity; heavy effects stay where nobody is navigating.

## Walking

- **Bottom nav is Map | Feed | Me | Settings, and each is one page over the map; they never stack. It’s glass over the map and solid over a page, so no words show through its labels. Starting a walk is Map's (Near me, Pick a place); logging a past walk is in Me, beside Journeys ("Log a past walk").**
  Why: one canonical start; the old center Log button asked people to choose between two starts before they knew which fit.
- **Who's coming is one control, "Walking with" (Solo / Date / Friends / Family): a single picker chip on the "Find a walk" heading's line, before Near me / Pick a place. It ranks the walk list and the suggestions; it is never also a filter.**
- **The day is one "Today" picker chip beside Open now in the walk list's header, not a row of day chips. Another day's start time and hours note sit right under it. Above the first walk card: the heading, Near me / Pick a place, search with Filters, and the list header; nothing else, with two exceptions: on the day you picked for a walk, one "Today" row above the heading; and "Picked for you", one swipeable row of at most three walks under Near me / Pick a place (its own rules are below; with the recommender off it's the older "Right now", never shown when nothing fits). And, first in the sheet, one line at a time about what just happened (a deleted walk, a link that didn't open) or, once per browser, the usage data line. What just happened goes first.**
- **Opening hours are said in words: Good now, Closes soon, A stop is closed, Hours unknown. Missing hours are never shown as closed. "Open now" is an opt-in filter, and map, list and counts use the same set. A walk's own page adds the listed closing time when that's the reason ("closes at 5 pm, before you’d get there"); on a holiday nothing is said to be good now, because the hours are an ordinary week's.**
  On the way to a stop, one line says when its listed hours run out, with Skip it beside it. Hours come from one function, `atArrival` (`docs/architecture/temporal-data.md`).
- **The color cameo is optional and rare: once a walk, on one calm stretch, never near a turn, no score or streak.**
- **Progress has no denominators: no points, streaks, levels, leaderboards, percentages or "x of y". Say what you have ("Walked in 4 neighborhoods", "3 finds"), never what you're missing. A milestone is named once on the finish card and never chased.**
  Why: a city isn't a checklist you can fail (research report, P2/P3); `lib/design-rules.test.mjs` checks the new screens.
- **A walk's finish ends with "From here": up to two nearby walks and "Pick a day", never a feed or a score.**
- **Lists are yours to make ("Add to a list" on a walk's page) and never a goal: no sizes, no "x of y", nothing to finish.**
- **Taste is said in words and can be undone: "Because you hearted …" only from walks you hearted or did, always naming the walk; "What ontheway has learned" in Settings lets you forget each part, and "Not for me" hides a walk from the first screen for good.**
- **Never say "people" for a count that isn't people: transitions between stops come from curated walks, so they read "Next on an ontheway walk". Catalogue hours say when they were checked.**
- **No false social proof: never "popular", "lots of people" or "walks people like most". The glow on a walk's line means one thing, someone has finished it (any account, one is enough), and the key says exactly that; lists it feeds have neutral headings ("Or one of these walks", "Walks to try instead").**
  Why: the founder's rule; `completedUsers > 0` (lib/popular.mjs) counts one finish by anyone, test traffic included. Checked by `lib/design-rules.test.mjs`.
- **A walk shared by link shows its title, named stops in order, area and duration: never who sent it, the day, a photo or anything private. Stopping sharing kills the link at once.**
- **iPhone browsers can't buzz; the app never promises a buzz. Pocket navigation hands each leg to Apple Maps or Google Maps.**
- **On a walking leg the map follows you, overhead (tilt 0), the walker centered across and 64% down the map the banner and sheet leave clear, never past zoom 17. Heading up only with a vector map ID (`NEXT_PUBLIC_GOOGLE_MAP_ID`), north up otherwise. A pan, pinch, wheel or arrow key hands the map to you until Recenter; the camera never moves a step on or marks a stop. `NEXT_PUBLIC_NAV_CAMERA=off` turns it off.**
  Why: glance and know where you are and which way to go, without fighting the map (New features/Routable_Navigation_Camera_Design_and_Build_Report.docx).
- **Orange and Silver T badges keep near-black text: white fails contrast on those exact colors.**

## Picked for you (`PickedHead` in `app/outing.jsx`, `WhatNow` in `app/route-list.jsx`; only with the recommender on)

- **The first screen has to be visibly yours. Its heading says so and why: "Picked for you" with "For history and nature" or "Because you hearted Freedom Trail Lite" (two walks when it learned from two). Until something is known it asks "What do you like?" and claims nothing.**
  Why: the founder asked for people to notice it's personal (22 Dec 2026). Before, a food lover and a stranger got the same first two walks.
- **You choose on that screen, not on a page of its own. The interests are one row of chips above the three walks; a tap changes the walks where they stand (`Swap`), brings them up from under the tabs and keeps the focus on the chip. No Save. "Done", opening a walk or naming a start puts the chips away, "Change" brings them back. The row fades at the edge, so nobody thinks four interests is all there is.**
- **Each card proves it: what it has of yours in the words you picked ("Mostly history", "Food, nature"), then the stops that are it, by name, then the hours. "Mostly" means more than half its stops. A walk with nothing of yours isn't shown, and the ones you've hearted or done come last: you know those.**
- **What was learned is never shown as something you said: its chip isn't pressed, your own pick always wins, and a heart never reshuffles the list below. The list follows only what you picked, and its heading says "what you like first".**
- **In the evening the walks are for tomorrow, and each card says so: "For tomorrow, open at noon", never "Open tomorrow", which reads as closed now. A stop about to close, and a holiday, are said too. The row is never empty because it's late.**
- **While you choose, no card on the screen, in the row or in the list, asks Google for a new photo: it keeps its drawing. The photos come with Done, or once you scroll on.**

## Suggestions and What you like (`app/outing.jsx`, `StartHere` in `app/route-list.jsx`; only with the recommender on)

- **Show walks first, ask second. Near me gives three walks at once; time, cost and mood sit beside them as picker chips that already say what holds ("About 2 hours", "About $20", "Any mood"). No wizard, no made-up wait.**
  Why: the trip planners we studied ask up to 20 screens before showing anything (`docs/reviews/2026-12-22-recommender-sources.md`); a person can only judge a question by what its answer changes.
- **A choice for today is today's: a set chip has the `--accent-dark` edge, and reloading clears it. What you like is a page of its own, always optional, says what it changes, and is cleared where it was set. Not picking something is silence, never a dislike, and the page says so ("What you don’t pick still turns up").**
- **A place you picked keeps one number everywhere: in the heading, in the list, on the map and in the walk it becomes. Yours come first, in your order; nothing we suggest moves or drops them.** It's there from the tap, where the search results stood, before Google has said where the place is. If that takes longer than a moment, "Looking…" says so in the room the walks will take, and nothing moves when they come.
- **When nothing fits, say what's in the way and offer one button with the smallest change that helps ("Make it 2 hours"). When a place you chose is closed at the time you'd get there, say so and offer one swap. Never change it for them.**
- **Choosing for yourself is as good a way on as the walks we suggest (behind `NEXT_PUBLIC_PLACES_LAYER`, off).** With a start chosen, "Pick on the map" stands beside "Add a place you already know", and "Places" at the top of the map puts what's around on it or away. On until you put it away, and then away for as long as the tab is open. It takes nothing off the walk and never moves the map.
  Why: with a start chosen the sheet covered the map, and nobody could see what was near it any more.
  <!-- 2026-12-24, Super Plan III, C3a: "a visible Places toggle shows or hides nearby candidate pins without changing the route" -->
- **A place you could add is quieter than a stop: a white dot with its kind's icon in its kind's color (`--spot-…`), 26 px to see and 44 to touch, under every pin of the walk. Few enough to read, whatever the zoom, and what isn't food goes first.** The list beside the map has the same places, for whoever doesn't use it.
- **A stop's name on the map can be read whole, or it waits.** It stands right of its pin, else left, under or over it, whichever is the first to be on no pin, no other name and none of the map's buttons; by the edge it slides in until all of it is there (`nameSides`, `app/map-math.js`). It keeps its side while that works, so nothing hops. With no room it waits for a closer zoom: the pin says the name to a screen reader and the list has it. The stop you've chosen always has its name, and what you could add makes way for all of them.
  Why: every name stood to the right of its pin. At 390 px, of the 42 walks that open close enough to show names, 30 had one that ran off the map or lay over a pin or another name (24 December 2026).
- **Looking isn't adding. A pin opens the place's card beside the map; "Add stop" adds it after the stop you've chosen, else at the end, and Undo takes it back.** The card says what the place would mean for the walk: which stop it'd be, how far, whether it's open when you'd be there. What we don't know is said ("We don’t know its hours"), a figure that's only usual for the kind of place is said to be, and a place nobody has been to says so. Google's hours, photos and reviews come when you ask for them.
- **A walk put together by hand is held only against limits you set yourself, in words, under its name. Nothing is taken out of it or changed for you.**
- **Each walk says its time in all, how far the first stop is, and at most one line of reasons, made only from what the choice was really based on. Never a score or a percentage.** Hours are said when known; a caution ("one stop closes soon after you’d get there") goes on its own line.
- **A new set takes the old one's place as one group (`Swap`): the old fades where it stood, nothing staggers, and the focus stays on the chip.**

## Me, Your Boston and Settings (`app/profile.jsx`, `app/your-boston.jsx`, `app/settings.jsx`)
- **Me is a journal of the city, not an account page. The drawn city map comes first (`app/your-map.jsx`), then neighborhoods, photographs, journeys, what's next. Anything about the account, data or appearance is in Settings.**
  Why: the page has to be worth opening when nothing needs managing (experience brief, 2026-12-20).
- **The map shows only what was walked: a neighborhood's picture appears once a stop reached there is on record, a skipped stop's doesn't, and planned walks sit under "Saved and next". Blank paper is just the city: never a gap, a count left, a lock or a grey silhouette.**
- **A picture stands near its place and on its own side of its neighbors, and it stays where you last saw it. Only then does it make room for the walks, never by more than about its own size, with a line back to its place (`beside` in `lib/your-map.mjs`). A walk that's just drawing itself is never covered.** The names move to the row under the map when they'd take too much of it: past nine, on a small phone past six, with text at 200% past two.
  Why: standing on their places, they hid two thirds of what you'd walked as soon as there were four of them. But a map that rearranges itself after every walk isn't yours.
- **The coast, river, parks and streets are hand-drawn from real coordinates (`lib/boston-shape.mjs`). Check a change against map tiles before keeping it. It's a drawing: no Google call, no tiles, and never used to find the way.**
- **Me is private. What someone else sees of a person is built from their shares alone, never from this page.**
- **A page over a page is a `PageSheet`, or `useLayer` for anything else: one Back closes one layer, and focus returns to what opened it.**
- **By month sits right under the neighborhoods, before photographs and journeys.**
  <!-- 2026-12-21: "move by month after neighborhoods" -->
- **Settings is five groups, each one panel of rows: Account, Look and feel, Privacy and sharing, Your data, Help and about. A short choice sits on its row's right; an explanation is one small note under the panel, or on the page the row opens, never a paragraph between rows. An arrow means the row opens a page.**
  Why: nine headings, some over a single sentence, made it hard to scan.
  <!-- 2026-12-21: "organize the settings page make it look clean" -->
- **Settings holds controls and plain facts. If something can't be changed, say what's true in a sentence; never show a dead switch, and never a contact, policy or promise that doesn't exist.**

## Your Boston as lights (`app/living-city/`, `NEXT_PUBLIC_LIVING_CITY`)

The founder chose this look on 25 December 2026: the city from a plane coming home, at night, made of its own roofs. How it's built and why: [living-city.md](docs/architecture/living-city.md).

- **The houses step back; only what somebody has lived is warm.** One ladder of darks, from the water up to the towers. Nothing on it is turquoise, nothing glows by itself, and nothing but a walk is warm: not a name, not a mark, not a button on the map.
  Why: the lights have to be the first thing you see, and the city the second.
- **A light is at a door.** It falls on the street there and on the walls, edges and leaves that face it. No outline is ever filled, and no window is made up. The pools of two places never meet.
  Why: a filled house is a selected shape on a map. A lit doorway is a memory.
- **One visit is one point, always of one size.** Going back adds a point beside it. A place gets denser, never larger.
  Why: a growing light is a score.
- **Nothing joins two places.** Not the planned line, not a lit street. The streets are the dark between the roofs. At the end of a replay the line is gone before the first stop lights up.
  Why: the app doesn't know the way you went, and a line would say it does.
- **Nearer shows more, not larger.** From high up whole blocks and the names of neighborhoods; from nearer houses, and a few places; from close by every part of a roof, and the places alone; then the place itself, with its days, its walks and the photographs taken there. One picture all the way: no second style, no sudden change.
- **Every roof is a real one**, from the city's and the state's own records, and the key says whose, that some heights are estimated and that the trees are drawn. Never a house that isn't there.
- **Names are quieter than the lights, few, and the same wherever you've been or not:** six neighborhoods at most from high up; a few places with them from nearer. Where you've been is named first, in the dark over its lights.
  Why: a bright name beside a dimmed one says one of them is still locked.
- **It opens as close as what you've walked lets it:** a first walk at street level, a neighborhood you know as a neighborhood, a life all over the city as the city, and never so far out that most of it is dark. A first walk is a picture by itself.
- **A light stands only where we know the place is, where its name leads and the walk bears it out, or where you put it yourself.** Anything less is a guess, and a guess is never a light: it's offered, and one tap says yes. A name can mislead all the same, so its page says that's how we found it, with "Move it" beside it. What has no light is in the list, and opens onto "Put it on the map".
  Why: a light in the wrong place is a false memory; a place you were at and can't put on your own map is a lost one.
- **Putting a place on the map: the map moves, the mark stands still, and a line says in words where that is.** The mark is pale, never warm: it's no light yet. The places round it have their names, quieter than yours, to find the way by.
- **It's night in both themes; in the light one it's an hour earlier.** Its colors live in `app/living-city/orbital.js`; what's round it uses the tokens (`--city-…`, and the replay's).
- **The empty city is whole, and says so: "The whole city is here. Each place you stop at gets a light."** Never a share, a count left, "explored" or "unlock".
- **The drawn portraits of the neighborhoods stay, beside the map and never on it:** at the head of a neighborhood's page, which its name on the map opens; in Me's row; and small, beside "The South End is on your map." at the end of a replay.
- **In Me it's a picture that stands still; the whole of it opens the map.** Every place is also in words, by neighborhood, with how often and when.
- **A replay ends in it:** the camera pulls away over the real roofs (Carry), each stop you reached lights up where it stands (Keep), and the lights from before come round them (Join). 2.3 seconds, nothing waits for it, and a tap has it done at once. With Less motion the last picture is simply there.
- **One line says what came:** "Your Boston starts here." · "The South End is on your map." · "More of Back Bay." · "You know this one." · "As far as Long Wharf." · "Marked on your map." Under it, the places and where they are. No other praise.
- **When it can't be drawn, what was there before is there, without a word.** Only a missing list of places is said, because the city without lights would be a lie.

## Feed, people and planning together (`app/feed.jsx`, `app/shared-walk.jsx`, `app/person-page.jsx`, `app/walk-talk.jsx`)
- **Friends and Community are two different pages of one Feed. A friend's card opens with the person (face, name, day); a Community card opens with the place (picture, neighborhood, length) and names the person small, after it.**
  Why: from a friend you want to know who; from the city you want to know where (experience brief, 2026-12-20).
- **A card holds one picture, a title, the person's own words, one line telling the walk from its first stop to its last, and three quiet actions. Walking it, replaying it, its places and its comments are on the page it opens into.**
- **A walk without a photo gets its route drawn on the paper city, at the same size as a photo. Never a grey box, never a stand-in photograph.**
- **The card's picture grows into the page's and goes home when you leave, and the page's photo into full screen and back. A photo and a drawn route have the same shape on the card and on the page. Back closes one thing at a time and leaves the Feed where it was, also after a trip to the map.**
- **The one reaction is "I'd walk this": it says something about the walk, not the person. The walker in its button steps off and leaves two footprints, left and then right; nothing beside it moves. When it doesn't save, the button goes back and says so right there. Counts are shown plain and never compared, ranked or announced.**
- **An empty Feed says it's empty and names the one thing to do. Never sample walks passed off as people's.**
- **Someone else's page is made from what they've shared with you. When you can't see it, it's "This page isn't available", whatever the reason, so a block can't be read from it.**
- **The same for a walk that's gone while you had it open: "This walk isn't available". It never just vanishes from under you, unless you're the one who took it away.**
- **Wherever a stranger's words can reach you (a comment, a message on a walk), "Report or block" is beside them. They may have no page to block them from. Blocking and taking someone off a walk ask first, and say what happens to the walk.**
- **Who can see a walk is always written in words where it's shared and on the walk itself. Private is the starting choice; Everyone is never preselected.**
- **In a walk's conversation the stops stay in sight above the messages. A suggested place has a dashed edge and says who suggested it; once added it has a solid edge, a check and its stop number. The two never look alike.**
- **What you send shows at once and says what became of it: "Sending…", then "sent" on your latest, or why it didn't go with "Send again" beside it. Something refused offers no second try.**

## Copy

- **The app is called "ontheway": one word, all lowercase, also at the start of a sentence. Say "with ontheway" or "from ontheway", never "on ontheway".**
  Why: the founder renamed the app, with the domain ontheway.one. "Routable" stays only in names nobody reads: folders, branches, the Cloudflare Worker, class names, storage keys and calendar ids. Renaming the storage keys would lose people's walks. Checked by `lib/design-rules.test.mjs`.
  <!-- 2026-12-20: "there is a new domain ontheway.one. So the new name is ontheway" -->
- **Headings and form labels name a thing; they're never questions ("Date", "Walking with", "Your favorite stop"), and nothing ends in an exclamation mark. One exception: a confirm before something is deleted may ask, because there the answer is the point ("Remove your Dec 12 walk from your history?"). Buttons are a verb and what you get ("Sign in", "Find a next stop").**
  Why: /design-taste-frontend copy rules: a label says what goes in, a question makes you stop and answer.
- **What the app sends its team is called "usage data". Say who gets it and where it's turned off, and never call it anonymous. Say "saved", never "correct" or "verified", for something the app can't check.**
  Why: a walk you made can be traced to its stops, so "anonymous" would be false (docs/designs/2026-12-20-analytics-screens.md §5, approved in docs/plan/2026-12-20-analytics-wiring.md).
- **No caption or label on a picture.** What a photo shows goes in its alt text; Google's author credit is the one exception (Google requires it).

- **Where a walk is kept: a guest's walks are "in this browser"; a signed-in walk still waiting for its account is "on this phone", or "in this browser" on anything that isn't a phone. Never "this device".**
  Why: clearing the browser's data is what removes a guest's walks, so that's the true scope (durability spec §11). Checked by `lib/design-rules.test.mjs` and `e2e/finish.spec.mjs`.

- **User-visible text calls it a "walk", never a plan, excursion or outing. The primary action is "Start walk"; on a walk you've taken, opened from your history, it's "Walk it again". Internal ids, variable names and stored category values may keep their old names.**
  Why: one name for one thing, so people never wonder whether a "plan" and a "walk" are different.
  <!-- 2026-11-29: design review, "the app says 'walk' everywhere instead of 'plan', 'excursion' or 'outing'"; "write all and apply all of them" -->
