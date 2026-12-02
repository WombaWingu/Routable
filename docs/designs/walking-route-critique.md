# Walking a route: step-by-step critique, photo prompts, and the arrival screen

Generated 2026-12-02 by /impeccable critique (two independent reviewers: a design review and a detector/browser pass),
with /design-taste-frontend as a secondary reference. Walked "Freedom Trail Lite" (5 stops) at 375×812 on the dev server,
and the finish card on `/dev/walk-moments`. Location was off, so the GPS "You're here" banner and the live compass were
judged from code. Nothing was written to Supabase (the last stop's "We're here · finish" was never tapped).

**Score: 22/40 (Acceptable).** The core idea is sound: the map leads while you walk, and the card leads when you stop.
Two moments let it down: arriving at a stop (the card takes over the screen and won't move) and the photos between stops
(they repeat, ignore the place, and go nowhere at the end).

---

## 1. Step by step

### Step 1: Walk page and "How a walk works"
- **P1** A 5-to-7-step manual (`walk-moments.jsx:30-39`, about 90 words) blocks the first Start walk. Outside a restaurant
  nobody reads it. Some steps don't match the walk: Buzz only exists once the compass is live, and "what to order there"
  shows up on a walk with no Order lines.
- **P2** The map opens at all-of-Boston, so the 5 stops are a cluster about 60px wide.
- **P2** The photo prompts use the device-wide `company` (`page.jsx:336`), not the walk's own "who it's for".

### Step 2: Walking a leg
- **P1** The sheet is about half the screen (404 of 812px). Opening "Stops · 2 of 5" makes it 652px, and with the banner
  expanded the map is left with a strip about 90px tall.
- **P1** After closing Stops, or after arriving, the map zooms out to city level (once to metro level). A 150px map at that
  zoom shows nothing.
- **P2** Banner steps like "Head south · for 20 ft" are robotic. The "Use compass" pill (142×36) and "Fewer details"
  (44×36) are under the 44px tap height.
- **P2** In the banner, "for 40 ft" is teal on navy at **4.35:1**, below the 4.5:1 AA level for normal text.
- **P2** Buzz shows "off" as struck-through text, which looks broken.
- **P3** The first leg has no banner (`page.jsx:236` needs `step > 0`), yet the big button already says "We're here".

### Step 3: The photo prompt between stops
- **P1 Repeats.** `promptFor` (`lib/prompts.mjs:47-52`) hashes into a 6-item list, so a 5-stop walk showed
  "The weirdest sign on this block" at stops 1 and 3, and "Recreate the pose of the nearest statue" at 2 and 4.
- **P1 Ignores the place.** It showed "Recreate the pose of the nearest statue" on the way to the Granary Burying
  Ground, a cemetery.
- **P1 Reads as a heading, not a dare.** The prompt is serif text in a grey `--sunk` box with a "Snap" pill under it
  (`styles.css:1623`). Nothing says "you two" or "the group", and nothing marks it done once you've taken the photo.
- **P1 The payoff is missing:**
  - The thumbnails are 36px, can't be tapped, and disappear when the stretch ends. The strip filters by
    `shot.to === here.name` (`plan-detail.jsx:307`).
  - The prompt isn't saved with the shot (`makeShot`, `lib/stop-photos.mjs`), so the photos can't be captioned at the end.
  - Shots are kept per walk, not per outing (`plan-detail.jsx:259`). "Walk it again" shows last time's photos.
  - Photos are shrunk to 480px (`plan-detail.jsx:261`), which is too small to keep.
  - Share sends text only (`share-link.mjs:41`). On Dec 13, 5 people's photos end up stuck on 5 phones.

### Step 4: "We're here" at a stop (the screen you can't move): **P0**
Confirmed in code and measured live:

| Stop | Sheet height | Map left on screen |
|---|---|---|
| 1 | 453px | 359px |
| 2 | 640px | 172px (21%) |
| 3 | 665px | 147px |
| 4 | 715px (hits the 88svh cap) | **97px** |

Why it won't move:
- `styles.css:1354-1357` hides `.sheet-handle`, pins `.bottom-sheet` with `position: fixed`, and allows up to
  `max-height: 88svh`.
- No drag handler is attached in walk mode, and the page doesn't scroll. Dragging the sheet only selects text.
- The turn banner is gone, and the Stops list and "?" aren't on the card.
- The only way back to directions is the 5-second Undo toast. After that you can only go forward or End.

It also gets worse the longer you walk: "Favorite so far?" adds one 48px button per visited stop
(`walk-moments.jsx:132-138`). That's why stop 4 leaves a 97px map.

Other issues on this screen:
- **P1** Boston Common's arrival photo is the inside of the visitor center gift shop, and it's the largest thing on the card.
- **P2** The photo area flashes grey while it loads.
- **P2** Next stops with names over 18 characters become "Walk to next stop" (`plan-detail.jsx:379`).

### Step 5: On to the next stop, the last stop, End and Resume
- **P1 The last stop gets no arrival.** `advance()` checks `step === last` before the `!arrived` branch
  (`page.jsx:1029`). So "We're here · finish" goes straight to saving and the finish card, with no postcard for the final
  stop and no Undo.
- **P1 The one tap that saves looks like every other tap.** "We're here · finish" looks like any other "We're here",
  in the same place, but it is the irreversible tap that writes to Supabase.
- **P2** On Resume, the "Location is off" notice comes back.

### Step 6: Finish card
- **P2** It opens with fitness-tracker numbers ("Stops 3 · 0.8 mi · 1 h 14 min · Finds 1/2"). "1/2" reads like a score.
- **P2** "Along the way" is a bare grid with no captions, and finds are unlabeled 52px squares.
- **P2** Long favorite-stop names run to 5 lines in the 28px serif (worst-case data).
- **P3** Nothing on it asks "where next?", which is the product's core question.

### Detector and browser evidence
- **Detector:** no findings in the four walk `.jsx` files. The URL scans flag only `cream-palette` (a deliberate
  `--paper` color) and `ai-color-palette` on the welcome screen. Both are judged false positives.
- **Live overlay:** it flags only the 10px Google Maps attribution, which isn't ours.
- **Console:** no errors.

### Persona red flags
- **A couple on a date:**
  - At every stop the phone comes out and stays out, because the card covers the street.
  - A playful prompt at a cemetery.
  - The ending is mileage and "1/2".
- **A group of 5 on Dec 13, each on their own phone:**
  - 5 different favorites.
  - 5 sets of photos that can't be combined.
  - Everyone sees the same repeated prompts.
  - Whoever taps finish first saves, and the others may tap it too.
  - At a stop, nobody can see where the next stop is.
- **First-timer:**
  - A wall of text before the walk starts.
  - Once the Undo toast is gone, nothing explains how to get the map back.

---

## 2. Research: what other apps do

**Photo prompts on a walk**
- **Scavenger-hunt walks (Let's Roam, Questo):** photo challenges arrive as part of the route, and Let's Roam gives
  points for the best photos. Their energy comes from doing it together as a team.
  [Let's Roam](https://apps.apple.com/app/id1338916789) · [Questo](https://apps.apple.com/us/app/questo-outdoor-escape-games/id1216630504)
- **BeReal:** one prompt with a short window and both cameras at once, so the photo shows you *and* what's in front of
  you. A CSCW study credits the random timing for unstaged photos, but also found it can turn competitive.
  [Kim et al., CSCW 2024](https://arxiv.org/html/2408.02883v1)
- **Lapse:** photos "develop" hours later and stay blurred until then, which turns the reveal into the event. It's built
  for friends, not followers. [TIME](https://time.com/6334440/lapse-photo-app-instagram/) · [App Store](https://apps.apple.com/app/id1636699256)
- **Color hunting:** a date format where you pick one color and photograph everything in it, and the reward is the grid
  at the end. [InsideHook](https://www.insidehook.com/internet/next-date-color-hunting/amp)
- **Strava:** one highlight photo replaces the map in the feed. The photo *is* the memory of the run.
  [DC Rainmaker](https://dcrainmaker.com/2023/02/strava-photos-crowdsourcing.html)

**Arriving somewhere**
- **Apple sheets (HIG):** a resizable sheet rests at medium (about half) and large heights, has a grabber you can drag
  or tap to cycle heights, and supports swipe to dismiss.
  [HIG: Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets) · [Detents](https://developer.apple.com/documentation/uikit/uisheetpresentationcontroller)
- **Non-modal sheets for maps:** eBay's system says a non-modal sheet (no scrim, map still usable) is the norm for map
  navigation. NN/g warns against hiding relevant background content.
  [eBay Playbook](https://playbook.ebay.com/design-system/components/bottom-sheet) · [NN/g](https://www.nngroup.com/articles/bottom-sheet/)
- **Android Auto "arrive at destination":** first an arrival message, then an automatic switch to a map-only view.
  The message is a moment, not a place you get stuck.
  [Android for Cars](https://developer.android.com/design/ui/cars/guides/app-types/arrive-at-destination)
- **Google Maps 2024-25:** moved most full screens to sheets that sit over the map, with close at the top right like
  Apple Maps. [9to5Google](https://9to5google.com/2025/03/07/google-maps-iphone-sheet-redesign/)
- **VoiceMap walking tours:** arrival is a GPS zone of about 21 m, and the stop's audio plays by itself, so you never
  look down. [VoiceMap docs](https://docs.voicemap.me/tour-publishers/choosing-locations/)
- **Citymapper:** "The best user interface is no user interface": one buzz to get off, plus a lock-screen trip card.
  [Citymapper](https://citymapper.com/i/2395/citymapper-in-your-ear)

**From /design-taste-frontend** (a marketing-site skill, so only a few rules carry over):
- Every control 44px tall.
- No caption that explains a picture (so captions should be the *prompt*, not a description).
- One main action per screen.
- Motion only where it means something.

---

## 3. Brainstorm: photos between stops

Ordered from cheapest to biggest.

1. **Fix the basics (small, do first)**
   - No repeats on a walk: shuffle the list once per walk and pick without replacement.
   - Save the prompt text with each shot.
   - Keep shots per outing (a `run` id), not per walk.
   - Keep a larger photo, at least 1280px.
2. **Make it a dare, not a heading.** Write the prompt in the second person for who you're with ("You two: the best
   window on this block"). Mark it done with a check once a photo is in, and keep the thumbnail, so the strip says
   "1 taken" instead of resetting.
3. **Place-aware prompts.** Give a stretch its own line when it has one: "The Greenway fountain, mid-splash" or "The
   bronze vegetables at Haymarket". Tag stops `quiet` (cemeteries, memorials) so playful prompts like the statue pose are
   never chosen there. Falls back to the company list. `TODO(founder)` for any written content.
4. **The roll develops at the end (Lapse).** Photos taken on the way show as a frosted count ("3 on the roll") and are
   revealed together on the finish card, each captioned with its dare. That gives the finish card a real peak (peak-end)
   and replaces the stats as the lead. No backend needed.
5. **Send the roll to the group chat.** The Web Share API with files (`navigator.share({ files })`) sends the actual
   photos, plus the walk link, into iMessage or WhatsApp. That's how 5 phones' photos end up in one place on Dec 13 with no
   accounts or storage. It needs a fallback to the current text share where file sharing isn't supported.
6. **One thread per walk (color hunt, optional).** At Start, offer "Hunt one color tonight?". Every stretch's prompt
   becomes "something red", and the finish card is a color grid. It's a whole mode, so it waits until 1-5 are proven.
7. **Avoid:** buzzing for prompts (Buzz means "look now" for directions only), points or scores (CSCW found it turns
   competitive), and timed windows (they push the phone back into people's hands).

## 4. Brainstorm: the "We're here" screen

The problem in one line: arriving should be a moment you can put away, and today it's a page you're stuck on.

**A. A sheet with heights (recommended).** Same as Apple Maps and Google Maps, and as this app's own sheet outside walks.
- Arrival opens at **half height** (photo, name, Order line, Next and Walk to).
- Drag down or tap the grabber to drop it to a **peek** (name plus "Walk to Y · 5 min").
- Drag up for the full postcard.
- The map frames *this stop plus the next one*, so the group can see where they're going before agreeing to.

Reuse the existing `.sheet-handle` and snap logic, which walk mode currently turns off (`styles.css:1354`), instead of
building new gesture code.

**B. Postcard, then the map (Android Auto).** The arrival card shows full height, then settles to the peek after a few
seconds or on the first map touch. It's calmer, but moving by itself can surprise someone mid-read, so tap-to-settle is
safer than a timer.

**C. Peek first.** Arrival is a one-line strip ("At Mike's Pastry · Next: Long Wharf, 9 min [Walk on]"), and tapping it
opens the postcard. It's the quietest option for a date, but it hides the photo and Order line that make arriving feel
like something.

**Whichever is chosen:**
- Move "Favorite so far?" to the finish card, asked once. It is what makes the card grow at every stop.
- Give the last stop its arrival card, then a separate **Finish the walk** button that looks different from "We're here"
  and has an Undo before it saves.
- Put a "Show the way" link on the card that goes back to the map and banner without the 5-second Undo race.
- Fill the photo area with the route sketch while the photo loads, instead of grey (the same move as the walk hero).

## 5. Suggested order
1. The arrival sheet (A, plus moving Favorite to the end and the last-stop arrival with a Finish button). This is the P0,
   and it's the moment everyone on Dec 13 sees at every stop.
2. Photo basics (no repeats, save prompt and per-outing, larger size) and the dare wording.
3. Develop-at-the-end on the finish card, plus sending the roll with Web Share.
4. Place-aware prompts and `quiet` stops (needs `TODO(founder)` lines).
5. Map framing (this leg / this stop plus the next) and the banner contrast and tap-height fixes.

## 6. Build status (2026-12-02)

Built and checked at 375×812 on the dev server. Nothing is committed or deployed. The finish card was checked on
`/dev/walk-moments`, because finishing a real walk saves to Supabase.

**Arrival screen**
- The walking card and the arrival card can now be dragged, or tapped by the handle, down to a slim strip and back up.
  You can drag by the handle, the arrival photo or the stop's name.
- The arrival card is capped at 72svh. "Favorite so far?" moved to the finish card.
- The map frames this stop and the next. It refits whenever the card changes height, and on short maps the margins
  shrink so it no longer zooms out to the whole city.
- The last stop gets its own arrival card, then a separate "Finish the walk" button.
- While the photo loads, the walk's sketch shows instead of grey.

**Photos**
- Prompts no longer repeat on a walk (a seeded shuffle), and are written as dares ("Everyone: …").
- Stretches to burying grounds and memorials get quiet dares. `STRETCH_PROMPTS` is the `TODO(founder)` spot for lines
  written for one stretch.
- A dare is marked done once a photo is taken, and photos go on "the roll", frosted until the finish card develops them,
  each captioned with its dare.
- Shots are kept per run.
- "Send N photos" shares the full-size photos through the phone's share sheet where it can send files.
- Color hunt (optional, on the walk page).

**Other**
- The "How a walk works" dialog no longer blocks the first Start walk; one-line hints appear in place instead.
- The finish card leads with the roll, then one quiet facts line and a "What now?" button.
- Banner distance contrast raised to 7:1, "Use compass" and the chevron are 44px tall, and Buzz off is no longer crossed
  out.
- The Undo toast waits while you're touching or focusing it.

**Not done**
- The Boston Common photo (Google's first photo is the visitor center gift shop).
- The location-off notice coming back on Resume.
- The green walked route (an earlier, deliberate commit).
- The full-size photos for sharing are kept in memory, so after a reload "Send" falls back to sharing the link.
