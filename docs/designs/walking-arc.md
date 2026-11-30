# Walking arc: surface brief

Status: **draft, waiting for founder approval.** Round 3, Phase 0 (`impeccable shape` + `choreograph`). No code yet.
Scope: walking a walk, from Start walk to the shared finish card. Browse, filters, profile and type/colour are later phases.

## 1. Job and audience

- **Who:** a group of friends on the Dec 13 walk (**Market to Harbor**, 4 stops, Downtown Waterfront). **Everyone runs the walk on their own phone**, so finds and winners are per phone. Nothing syncs this round.
- **Situation:** outdoors in December, cold hands, one-handed, walking with friends and half-looking at the screen. The phone is a companion, not the activity.
- **Mode:** Operate while walking (glanceable, big targets, nothing to read mid-crossing). It turns into Experience at two moments: **arriving** and **finishing**.

## 2. Outcome and proof

- **Success:** someone who has never opened the app walks all 4 stops, collects at least one find, picks a winner and posts the finish card to the group chat without asking "what do I tap?".
- **Proof on hand:** stop photos (Google Places), stop notes (`stop.note`), legs with turn-by-turn steps, the route path. **Missing and not to be invented:** what to order at each stop, and the finds themselves. Both are `TODO(founder)` slots.
- **Product truth:** the app hands you the whole outing, not a spot. The arc should feel like an outing with a beginning, stretches and an ending, not like navigation with a checklist bolted on.

## 3. Direction (thesis)

**The map leads while you walk; the sheet leads when you stop.** Walking and stopping are two different postures, and the UI swaps who is in charge:

- **Walking a leg:** map + turn-by-turn banner own the screen. The sheet sits low as a compact strip (never higher than the banner allows) with only what's next and how many finds are on this stretch.
- **Arrived:** the sheet rises into an **arrival card** that's about the place: photo, what to order, then the next leg. This is the payoff of each stretch.
- **Finished:** the sheet snaps fully open to a **finish card** about the result: the winner, the finds, Share. This is the peak-end moment and the thing that leaves the phone.

The focal moments are the arrival card (repeated 4×, so it must stay quick) and the finish card (once, so it can take its time).

## 4. States, what shows first / second / third, what disappears

| State | 1st (biggest) | 2nd | 3rd | Gone |
|---|---|---|---|---|
| **Pre-walk** (walk page) | Title + stop photos | Stops list | "Getting there" T card, Start walk bar | — (Phase 4 distills this page) |
| **Getting route** (leg N, line not drawn yet) | Banner: "Walking to {stop}" + "Getting directions…" | Compact sheet: "Next: {stop} · {n} min" | — | Map stays framed on the whole leg; no zoom until the line draws |
| **Walking leg N** | Banner (next turn, distance) | Compact sheet strip: "Stop N of 4 · {stop}", **"Finds on this stretch: 2"** row | We're here / End | Stop list, T card, photos, "Best so far" pills, Options |
| **Finds open** (tap the row) | Hint cards for this leg ("Look down at …"), one per find, swipeable | "I found it" on each card (only usable once you stop) | Count "1 of 2 found" | Banner stays visible above; the finds sheet never covers it |
| **Find collected** | The card flips to your photo | Name + "why it matters" (if any) | "Found · 1 of 2" | Hint text (it's done its job) |
| **Arrived at stop N** | Stop photo + name | **"Order: …"** (TODO(founder) if missing) | "Next: {stop}, {n} min" + Continue; from 2+ visited stops: **"Best so far?"** full-width buttons | Banner hides (you're there); undo toast "Arrived at {stop} · Undo" for 5 s |
| **Finished** | **"Winner: {stop}"** at display size + that stop's photo | Stats row (stops · distance · time) + "3/5 finds" with thumbnails | **Share the result** (primary). Secondary: "Walk it again", "Which walk was better?" link | Get to start, T card, stop list, Keep going (moves below the fold), leftover chrome |

Rules that hold across states:
- **One primary button per state**, always in the same bottom bar spot: Start walk → We're here → Continue → We're here · finish → Share the result.
- **The sheet height is a function of the state**, not of where the user last dragged it: walking = compact strip (max height leaves the banner and the next stop visible, map padding matches), arrived = about half, finished = full.
- **Picking a winner:** "Best so far?" appears at arrival from stop 2 onward. If nobody picked by the finish, the finish card asks "Which was best?" with the visited stops as full-width buttons in place of the winner line, then becomes the winner card on tap.
- **Finds only check in when stopped.** The hint is glanceable while walking; "I found it" opens the camera; distance check ~75 m when location is on, honor system otherwise. Photos stay on the device.
- **Timing honesty:** never show durations under 3 min as "1 min" on the finish card; show the real elapsed time, or omit it if the walk was tapped through in under 3 min.

## 5. Ranges and edge states

- Stops 2–6 (Dec 13: 4). Finds per walk 0–5 (Dec 13: 3–5, placed on legs 1–3). Legs with 0 finds hide the finds row entirely.
- Stop with no photo: arrival card leads with the name at display size on a plain surface, no grey placeholder box.
- No "Order:" content yet: show `stop.note` alone; the `TODO(founder)` lives in data, never on screen.
- Location off/denied: finds use the honor system with no warning nag; "We're here" works as now.
- Long names (e.g. "Christopher Columbus Waterfront Park"): wrap to two lines on the arrival and finish cards, never truncate the winner.
- Offline / route error: banner shows the existing error + Try again; the compact sheet still lets you tap We're here.
- Unsaved "Plan a walk from where you are" walks get the same arc with no finds.

## 6. Motion (choreograph)

Shared family: entrances `var(--ease-out)`, sheet moves `var(--ease-drawer)`, presses 0.97 / 160ms (DESIGN.md › Motion). Exits are shorter than entrances and leave all at once. No motion library: CSS transitions/keyframes with a per-item `--delay`.

### Walking leg starts (Start walk / Continue)

| Element | Role | Starts | Duration | Motion | Relationship |
|---|---|---|---|---|---|
| Sheet → compact strip | Lead | 0 | 340ms | height/translate, drawer curve | — |
| Turn-by-turn banner | Support | 120ms | 240ms | fade + 8px drop from top | Overlaps sheet (cause → effect: sheet clears, directions appear) |
| Finds row | Decoration | with sheet | — | none, carried by the strip | Carry |
| Route line / map framing | Static | — | — | map's own camera move | — |

### Arrival (We're here)

| Element | Role | Starts | Duration | Motion | Relationship |
|---|---|---|---|---|---|
| Banner | exit | 0 | 150ms | fade + 8px up | Leaves first, simultaneous with sheet start |
| Sheet → arrival height | Lead | 0 | 340ms | drawer curve | **Carries** the card content (one entrance per container) |
| Stop photo | Support | 60ms | 280ms | fade + scale 1.04 → 1 | Overlaps sheet; the only inner movement |
| "Order:", Next, buttons | Static | — | — | carried | No stagger: seen 4× per walk |
| Undo toast | Decoration | 200ms | 200ms in / 150ms out | fade + 6px rise | Lands as the sheet settles |
| Previous stop badge → check | Decoration | 0 | 160ms | fade only | Together with the tap |

### Find collected (photo taken)

| Element | Role | Starts | Duration | Motion | Relationship |
|---|---|---|---|---|---|
| Find card | Lead | when photo decoded | 420ms | 3D flip on Y (hint face → photo face) | Sequence after the photo is ready, never on a blank face |
| Count "1 of 2 found" | Support | 300ms | 160ms | number fade swap | Lands with the end of the flip |
| Everything else | Static | — | — | — | — |

### Finish (We're here · finish)

| Element | Role | Starts | Duration | Motion | Relationship |
|---|---|---|---|---|---|
| Sheet → full | Lead | 0 | 400ms | drawer curve | — |
| Winner line | Support | 140ms | 500ms | fade + 12px rise | Overlaps sheet (seen once per walk: may take room) |
| Winner photo | Support | 200ms | 500ms | fade + scale 1.04 → 1 | 60ms behind the title |
| Stats + finds thumbnails | Support | 300ms | 360ms | fade + 6px rise | Shrinking gap (140 → 200 → 300) |
| Share button | Static | — | — | present and tappable from 0 | Never delayed (Hard rule 4) |

### What doesn't move, and why

1. Arrival card text and buttons: the sheet carries them; seen four times per walk, a stagger would make every arrival wait.
2. Finds row: part of the compact strip, it rides along.
3. Hint cards on open: they appear with their sheet; no per-card stagger.
4. Share button on the finish card: the thing the user is reaching for can't wait for a show.
5. Map route line: the map's own camera move is enough motion during a state change.

### Reduced motion

Sheet height changes jump; banner, photo, winner and toast keep their fades with no movement; the find flip becomes a crossfade between faces; all delays drop to 0.

### Feel check (to scrub on a recording)

- Arrival: does the banner leaving + sheet rising read as one handoff, or as two things?
- Finish: does winner → photo → stats read as a wave, and is Share usable on the first frame?
- Flip: does it start only once the photo is decoded (no blank back face)?

## 7. Constraints and open decisions

- Phone web (Next.js, plain CSS, no motion library), verify at 390×844. Sheet is the page scroll today (scroll-snap); state-driven heights may need the sheet to stop being free-scrolled while walking.
- Camera: `<input type="file" accept="image/*" capture="environment">`; photos kept on device (IndexedDB or object URLs + localStorage index), never uploaded.
- Never write test data to Supabase; test with unsaved walks.
- **Founder content (TODO(founder)):** "Order:" lines for Market to Harbor's 4 stops; 3–5 finds (name, one-line hint, point, optional why-it-matters, which leg).
- **Open, needs the founder:**
  - ~~Arrival: sheet rises into a card, or the progress strip morphs in place?~~ **Settled (`/ask-emil`, 2026-11-29): the sheet rises.** Arrival happens 4× per walk, which puts it in the "occasional" tier (drawer-style motion, 200–500ms). The rising sheet is one container entrance that carries its content and moves along the axis the strip already uses (spatial consistency). A morph in place changes width and height between two rich states, and choreograph says to sequence that (old content out, new in), which adds a visible wait on every arrival and needs measured-height animation in plain CSS. The strip can still say "Arrived" for the instant before the sheet moves.
  - ~~Arrival card layout~~ **Settled (`/prototype`, 2026-11-29): Postcard.** Picked over Ticket (compact, progress dots, ticket stub) and Verdict (pick-first). Top to bottom: full-width stop photo (210px, sheet's top corners), stop name at ~28px, "Order: …" or the stop note, "Best so far?" as full-width 48px buttons (pressed = route-blue tint + check), then a sticky bar with "Next: {stop}" + minutes and the primary **Walk to {next stop}**. Undo toast "Arrived at {stop} · Undo" sits near the top over the map. Covers ~570 of 844px, so the map is a backdrop while you're stopped. The prototype is in git history (commit "prototype: arrival card variants") for reference.
  - Finish card layout → `/prototype`, or build it straight from §4 (its order is already set).
