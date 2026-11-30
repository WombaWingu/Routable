# Routable UI round 3: design the whole outing

Paste everything below the line into a Claude Code session started in `/Users/poklacki/bostonhacks/Routable`.

---

## Goal

Take Routable's phone UI from **22/40 to 32+/40** on an independent `/impeccable critique` at 390×844, before the friend-group walk on **Sun 2026-12-13**, and ship one signature feature: **collectible finds between stops**.

**Run order (founder's choice): Phase 0 → 2 → 3 → 1 → 4 → 5 → 6 → 7.** The walking loop, finds and finish card come before the type and color system, because Dec 13 needs them most.

The last two rounds fixed listed symptoms one at a time, so the score stayed flat while each review found the next layer. This round works differently: **design the outing as one arc first, then build it.** The arc is welcome → pick a walk → start → walk between stops (finds) → arrive at each stop → finish with a winner → share.

## Read first

1. `CLAUDE.md` and `DESIGN.md`. `DESIGN.md`'s rules are binding, and `npm test` enforces the Copy and Motion ones.
2. The latest critique: `.impeccable/critique/2026-11-30T03-49-48Z__app-page-jsx.md`. Its priority issues are this round's backlog.
3. The decision memo: `docs/memos/feature-complete-first.md`. It defines Dec 13, the 5-feature cap and the Jan 31 kill/continue test. Collectibles take the 5th feature slot.

## Ground rules

- **Load the design skills before any UI edit** (the user's standing rule): `impeccable` for visual decisions and `emil-design-eng` for interaction and motion.
- **Work on a new branch** off `main` once PR #2 is merged (or off `animation-polish` if it isn't), and commit after each phase.
- **Never write test data to Supabase.** Don't finish catalog walks or tap Save walk while testing. Unsaved "Plan a walk from where you are" walks are fine to finish.
- **Don't run `next build` while the dev server is up.** They share `.next/`, and the dev server crashes.
- **Verify every phase in the browser at 390×844** before moving on, and keep `npm test` green.
- **Content is the founder's.** Never invent stop tips, "what to order" lines or collectible finds. Where they don't exist yet, build the slot and leave a clearly marked placeholder for the founder to fill in.

## Phase 0: Plan the arc (no code)

Skills: `impeccable` → `shape`, then `choreograph`.

- Use `impeccable shape` to write a one-page surface brief for **walking a walk**: the states (pre-walk, walking to stop N, finds along the way, arrived at stop N, finished), what each screen shows first, second and third, and what disappears.
- Use `choreograph` to define the motion between those states: one entrance per state change, non-uniform staggers, and exits faster than entrances.
- **Ask the user** to type `/ask-emil` with the trickiest interaction question, e.g. "How should arriving at a stop feel: a card that slides up, or the progress box morphing?" Fold the answer into the brief.
- **Ask the user** to type `/prototype` for the arrival card and the finish card, and choose between the variants before building.
- Done when: the brief is saved to `docs/designs/walking-arc.md` and the user has approved it.

## Phase 1: Foundations (type and color system)

Skills: `impeccable typeset`, then `impeccable colorize`.

- Cut the 52 font sizes to a 6-step scale (12/14/16/20/28/40) as CSS custom properties, and replace raw values.
- Tokenize the 113 hex colors into a small set (surface, muted, ink, accent, accent-dark, line, success, danger), keeping `--route` blue per DESIGN.md › Color.
- Pick one self-hosted display face with Boston character, like a T-station sign or bakery lettering, for titles only. Fetch it with `impeccable font-fetch <Family>`. Keep the system font for body text, since Avenir is missing on Android.
- Add a design-rules check: no raw `font-size` values or hex colors outside `:root`.
- Done when: the app looks the same or better at 390×844, the new check passes, and the font loads on a phone.

## Phase 2: The walking loop and collectibles (the signature)

Skills: `impeccable` (layout, delight), `emil-design-eng`, `gestures`, `mobile-native`, `animate`.

**Fix walking mode first.** Cap the sheet's height while walking so it can never cover the turn-by-turn banner (both reviewers caught this). Frame the next stop with padding for the sheet, and show a "Getting route…" state until the line draws.

**Arrival card.** "We're here" opens a card with the stop's photo, the stop's note as **"Order: …"**, and the next leg ("Next: Modern Pastry, 2 min"). Add a 5-second undo toast ("Arrived at Mike's · Undo"). Show "Best so far?" only once there are 2 or more visited stops, as full-width buttons rather than pills.

**Collectible finds between stops** (founder's idea, curated version):
- **Data:** each walk can have 3–5 `finds`, each with an id, the leg it sits on (between stop N and N+1), a name, a one-line hint, a point, and an optional "why it matters" line. Add finds for the Dec 13 walk only. The founder writes them; leave `TODO(founder)` placeholders.
- **While walking a leg:** a small "Finds on this stretch: 2" row under the banner. Tapping it shows hint cards ("Look down at Haymarket: bronze vegetables in the street"). Hints must be glanceable; only check in once stopped, never while crossing.
- **Collecting:** "I found it" opens the phone camera (`<input type="file" accept="image/*" capture="environment">`). The photo stays on the device. Accept it only within about 75 m of the find's point when location is available, otherwise on the honor system. The found card flips to show the photo.
- **Collection:** finds appear on the finish card ("4/5 found") and in Profile as a "Your Boston" album grouped by neighborhood. That's the seed of the neighborhood album idea.
- **Not this round:** AI photo checking, a group race between phones, open "spot it" prompts. They're parked in TODOS.md.
- **Tests:** find progress per leg, the distance check (inside and outside 75 m, no location), and the found count on the summary.

**Motion:** the arrival card and the found-card flip each get one considered entrance per `choreograph`, plus reduced-motion variants. Press feedback follows DESIGN.md › Motion.

Done when: a full unsaved walk can be played start to finish on a phone-size viewport, including collecting a find with a photo and seeing it on the finish card.

## Phase 3: The finish card (peak-end)

Skills: `impeccable delight` → `bolder`, `emil-design-eng`.

- On finish, snap the sheet open to a finish card. Show **"Winner: Modern Pastry"** at display size with that stop's photo, the route thumbnail, stops/distance/time, finds collected, and **Share the result** as the main button. Share text should read like "We did Cannoli Showdown on Routable: Modern Pastry won. 4/5 finds."
- Hide Get to start, the T card and the leftover chrome. Move "Which walk was better?" behind a secondary link with plain wording. Rename "Do it again" to a secondary "Walk it again", placed away from the finish button.
- Fix the finish T chip, which forces white text at 2.5:1 on Orange ([plan-detail.jsx:130](../../app/plan-detail.jsx)), and stop showing implausible "1 min" durations.
- Done when: the finish card fills the first screen and is shareable.

## Phase 4: Distill the browse surfaces

Skills: `impeccable distill` → `layout`, `design:ux-copy`.

- **Walk page:** order it photo strip → stops → "Getting there" (the T card first, as the meetup point) → travel modes collapsed into one Directions button. Set the resting height so the meta line clears the bar. Make walk-time numbers agree everywhere (card, page, summary).
- **Filters:** show only Good for and Cost, and put the rest behind "More filters", with a live **"Show N walks"** count on Done.
- **Cost:** show a per-person estimate where the data has one ("~$12 each"), and never invent figures.
- Done when: the walk page has one clear focus and Filters fits on one screen.

## Phase 5: First run and help

Skills: `impeccable onboard`, `design:ux-copy`.

- Make the welcome screen guest-first. A one-screen "how a walk works" appears on the first walk: Start → finds on the way → We're here → pick a winner.
- Add a map pin legend, plain-language ranking copy, and friendly sign-in errors instead of raw Supabase messages ([auth-gate.jsx:147](../../app/auth-gate.jsx)).
- Done when: a first-timer understands "We're here" and finds without asking.

## Phase 6: Break it, then review

Skills: `break-ui`, `design:accessibility-review`, `impeccable audit` → `polish`.

- Run `break-ui` on the arrival card, finish card and finds: long names, no photo, no location, 0 finds, 12 finds, offline.
- Run an accessibility pass on tap targets, contrast (the Silver chip is at 4.3:1), labels and focus.
- **Ask the user** to type `/review-animations` on the new motion, then apply the findings.
- Run `impeccable polish`.

## Phase 7: Prove it

- Run `/impeccable critique` with **two independent reviewers** at 390×844. Don't tell them what changed. Target: **32+/40**, with no P0 and at most one P1.
- If it falls short, fix the top issues and re-critique **once**. Then stop and report honestly, rather than looping.
- **Ask the user** to type `/learn-taste` to capture any corrections from this round into DESIGN.md.
- Push and open a PR describing the arc, the collectibles feature, the before/after scores and what wasn't tested.

## Skills summary

| Skill | How it runs | Used in |
|---|---|---|
| `impeccable` (shape, typeset, colorize, layout, delight, bolder, distill, onboard, audit, polish, critique) | Claude invokes it | Phases 0–7 |
| `emil-design-eng` | Claude invokes it | Phases 2–3 |
| `choreograph` | Claude invokes it | Phase 0, then Phase 2 motion |
| `animate`, `gestures`, `mobile-native` | Claude invokes them | Phase 2 |
| `design:ux-copy`, `design:accessibility-review` | Claude invokes them | Phases 4–6 |
| `break-ui` | Claude invokes it | Phase 6 |
| `/ask-emil`, `/prototype`, `/review-animations`, `/learn-taste` | **The user types these** (they can't be invoked by Claude) | Phases 0, 6, 7 |
| `/pick-ui-library` | **The user types it**, only if a component library is ever considered | not planned: plain CSS is enough for this round |

## Definition of done

- Independent critique ≥ 32/40, with no P0.
- One full unsaved walk can be played on a phone, including a collected find and a shareable finish card.
- `npm test` is green, with the new checks for tokens and finds.
- Nothing written to Supabase during testing.
- A PR is open with before/after scores and an honest list of what wasn't verified.
