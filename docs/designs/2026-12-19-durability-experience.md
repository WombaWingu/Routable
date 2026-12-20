# Durability and trust: experience directions

**Date:** 2026-12-19 · **Role:** product design · **Status:** decided. The founder adopted all eight recommendations on 2026-12-19 ("Yes, all eight"). The lead accepted the four DESIGN.md changes in section 11; each is written into DESIGN.md with the code that implements it.
**Amended 19 Dec** by the walking-bar spec (`2026-12-19-walking-bar.md`, section 12) and the founder's decision 16 ("Yes, both"):
1. A walk that was on, reopened within 12 hours, reopens in the walk itself. The walk page with Resume walk / Start over stays for walks that were ended (9.1, step 4).
2. The End panel opened from the walking bar is titled "End {walk}".
3. "Walk ended at {stop}" names the last stop reached.
4. The sign-out check (2A) also names a walk that's on: "{walk} is on. Signing out ends it."

**Programme:** P0 wave 2, dev-cycle Step 3. This is the user-facing side of R1.7 and R1.8 (concurrency-safe persistence) and R7 (walks that end early), and it touches R9 (Your Boston) and R14 (finish-card load, small screens).
**Method:** the Design Arc method, run by hand, because Design Arc and SVG Lab aren't installed. Wireframes are HTML sheets. Concept mocks are HTML and CSS on the real Harbor tokens and the self-hosted Young Serif, rendered with headless Playwright. The impeccable critique ran as a degraded, delegated single-context run (section 10).
**Companion:** the engineer's `docs/designs/2026-12-19-p0-sync-foundation.md` did not exist when this was written. Record states below follow the research doc's §0 (`in_progress`, `completed`, `ended_early`, `logged`) and need aligning with whatever that spec names them.
**Illustrative data:** every figure, photo tile and person in the wireframes and mocks is made up for layout. Walk and stop names come from the app's own catalogue; the numbers attached to them do not.

Assets: `docs/designs/assets/durability-2026-12-19/`
- `current/`: today's app (84 screenshots)
- `directions/`: the alternatives (5 annotated sheets)
- `mocks/`: concept mock sources
- `renders/`: the recommended screens (55 renders, plus `pre-critique/`)

---

## 0. The decisions, on one page

| # | Decision | Recommendation | Why, in one line |
|---|---|---|---|
| 1 | A walk that ends early | **Keep it, and give it a real finish** (1A) | No loss and no extra choice. It honours "an incomplete itinerary is not an incomplete experience". |
| 2 | A walk ended before the first stop | **Leave it out of Your Boston unless it holds a photo or find, and say so before ending** | It doesn't clutter memories, and nothing made is ever lost. |
| 3 | Sign-out on a shared browser | **Clear this browser, after checking nothing would be lost** (2A) | The next person sees nothing. In the common case it's still one tap. |
| 4 | Guest signs into an account that already has walks | **Show what would move, then let them choose** (3B) | Safe on shared devices, and nothing is lost either way. |
| 5 | What "Delete my walk history" deletes | **Everything walked and saved, everywhere, now, and the confirmation says exactly that** (4A) | The promise becomes literally true. |
| 6 | A phone that was offline during a deletion | **Walks it had from before the deletion go too; a walk in progress stays** | Matches what the confirmation promised. |
| 7 | Saving and sync status | **Quiet unless it matters** (5A): one line at the finish, a tag on any walk not yet in the account | Calm on the street, honest where it counts. |
| 8 | Telling Safari guests about the 7-day rule | **One plain line at the finish and in Profile, with "Create an account to keep it"** | It's true, it's the guests' biggest risk, and it's the honest reason to sign up. |

The founder questions, one plain question each, are in section 12.

---

## 1. The moment and the problem

Routable's loop is Discover → Walk → Notice → Remember → Return. The north star is a second voluntary walk within 30 days. Every decision here sits on the **Remember** step. If a memory is lost or misfiled, the person doesn't return. In the founder's words, "a lost memory is not merely missing data".

There are five moments, each on a phone in the street or right after:

1. **Stopping early.** It's cold, it's late, the group wants dinner. They tap End after two of four stops. Does the hour they walked count?
2. **Leaving a shared device.** A family iPad, a hotel lobby computer, a friend's phone. They sign out. Does the next person see their walks?
3. **Becoming an account.** A guest has walked twice and signs up, or signs into an account that already has walks. Does anything get lost or mixed up?
4. **Erasing.** They want their history gone. Is it actually gone, everywhere, and does the confirmation tell the truth?
5. **Wondering whether it's kept.** Offline at the end of a walk, or a guest in Safari. Is the walk safe, and where is it?

---

## 2. Current state (evidence)

**How this was captured.** Headless Chromium (Playwright 1.66) ran against my own mock-Google dev server on :3103, at 390×844 and 320×568, light and dark, with reduced motion and service workers blocked. Every request to `supabase.co` was either aborted (guest journeys) or answered by an in-memory fake inside the test (signed-in journeys). No request reached the network and nothing touched production. The signed-in session is a locally generated fake token on localhost. Script: `/private/tmp/claude-501/s/177148314660/scratchpad/durability/capture-current.mjs`.

| # | Finding | Evidence (`current/`) | Kind |
|---|---|---|---|
| F1 | **Ending early keeps nothing.** After End, Profile shows This month at 0 mi, 0 min and 0 walks. Going home reopens the ended walk's 12-hour snapshot (Resume walk / Start over) and nothing else. | `walk-ended-*`, `home-after-ended-*`, `profile-after-ended-*` | Observed |
| F2 | **Planned figures are shown as walked.** Activity shows "Walking 43 min" for a walk the test finished in under a minute. 43 min is the walk page's "About 43 min getting between stops". The finish card's "2.2 mi" is the route's. | `profile-account-*`, `delete-confirm-account-*`, `home-after-ended-*` | Observed |
| F3 | **"Saving to your account…" never resolves** when the account can't be reached at the finish (QA D8). | `finish-account-unreachable-*` | Observed |
| F4 | **The next person sees your walks.** After a signed-in walker signs out, the next guest's Profile shows their neighborhoods, badges and walk, labelled "Saved in this browser only" (QA D4). | `after-signout-*`, `next-guest-profile-*`, `next-guest-activity-*` | Observed |
| F5 | **Delete promises more than it does.** The copy says it "removes your walk photos from Routable". Per the audit (§1.4), logged walks (`activities`, `activity_stops`, `activity_photos`) and their uploaded photo files stay, and Download omits logged walks. | `delete-confirm-*` (copy); server side per audit | Copy observed; server side from code reading (my backend was a fake) |
| F6 | **Dark-mode danger button is unreadable.** "Delete my walk history" is white on `#FF9A91`, which computes to 2.0:1 against WCAG's 4.5:1. The cause is `.confirm-step-actions .is-danger { color: var(--on-accent) }`, and `--on-accent` stays white in dark. `.activity-delete-button` has the same issue. | `delete-confirm-account-390-dark.png` | Observed and measured from tokens |
| F7 | **End asks with a question-shaped button.** "End walk?" says nothing about what will be kept. | `walk-end-ask-*` | Observed |
| F8 | **Guest copy contradicts itself.** The finish says "Saved on this phone…" and Profile says "Saved in this browser only…". | `finish-guest-*`, `profile-guest-*` | Observed |
| F9 | **The "Walk ended at …" toast truncates the stop name** at 390 ("Charles River Esplan…"). | `walk-ended-390-*` | Observed |
| F10 | Incidental: the "Location is off…" notice overlaps the "Walking route" key at 390 with location denied. Out of scope; passed on. | `walk-ended-390-light.png` | Observed |
| F11 | Incidental: a signed-in deep link to `/?walk=…` landed on the walk list instead of the walk in 3 of my first 4 runs. It may be an artifact of my fake backend; not investigated. | (script retries) | Observed, cause unknown |

**What works and should stay.**
- The finish card is a real peak: a big Young Serif title, the favourite-stop choice, the roll, and a quiet "From here".
- `ConfirmStep` confirms in place, with the danger action first and Cancel focused, rather than in a modal.
- End already offers Resume for 12 hours on the same device.
- Profile's guest note is honest about browser-only storage.

---

## 3. Patterns from other products

Sources are Mobbin iOS and web journeys viewed on 19 Dec 2026 (complete flows unless marked). **Observed** means seen in the screens. **Inferred** means my reading of why.

> **Correction (lead, 19 Dec, Mobbin audit):** not complete flows. Mobbin sends back only some of each flow's screens as preview images. These 17 calls listed 299 screens and returned 183, so most flows here were seen in part. See `docs/reviews/2026-12-19-mobbin-usage-audit.md` §4.3, §4.5 and §5.

### Activities that end early or get interrupted
- **Strava, "Completing an activity"** ([flow](https://mobbin.com/flows/43164ca7-ef57-4eab-a081-8c12407234bc)). Observed: Pause leads to a save form with Resume. A 0.01 km, 10-second run is saved and listed with its real figures. **"Cropping an activity"** ([flow](https://mobbin.com/flows/c2eaae31-3f66-4e5c-869a-5cfb2d6589ab)) trims the start and end afterwards.
- **AllTrails, "Completing a trail"** ([flow](https://mobbin.com/flows/0e8b3765-acf9-46a0-8c75-7ac38d7fe42e)) and **"Completing an activity"** ([flow](https://mobbin.com/flows/f0eadf6b-c4ea-4851-91d8-51b6b076edf0)). Observed: Pause opens a "Finished with your activity?" sheet showing actual 0.1 km and 5 min, with "Yes, I'm done" and Resume. The recap is a separate record from the trail it's linked to.
- **Komoot, "Recording a route"** ([flow](https://mobbin.com/flows/3aff2952-74a2-43c4-b25e-ec9b49df9fce)). Observed: a 24-second, 0.37 mi hike is kept, private by default.
- **Apple Fitness, "Completing a workout"** ([flow](https://mobbin.com/flows/5c95a0fb-e7a1-4134-8235-086a37556fca)). Observed: a 1 min 33 s walk summary with real figures, zeros included, and no judgement.
- **Polarsteps, "Trip detail"** ([flow](https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff)). Observed: a trip stays "Now traveling" and the record exists from the start. Its stats use "2/2 days", which I reject because DESIGN.md forbids denominators.
- **Garmin** Save, Resume later or Discard, auto-saved after 30 min: the researcher's citation, *not observed* on Mobbin.
- **Principle taken (inferred):** a started activity is a record from the first second and is kept with honest figures, and Resume sits next to End.
- **Rejected:** a three-way Keep/Discard question at a tired moment (AllTrails' sheet is two-way and still adds a step), and denominators.

### Sync and saving status
- **Wispr Flow, "Syncing scratchpad"** ([flow](https://mobbin.com/flows/5b7f14fa-db13-45d7-a6d5-102f3c3a84a7)): a small glyph appears only while syncing.
- **Google Photos, "Photo detail"** ([flow](https://mobbin.com/flows/c890a78b-e72b-4dfe-8c18-f08b3f4b0f72)): per-item "Backed up" and "On device" details, plus a "Back up now" chip only on items not backed up. **"Check photos and videos"** ([flow](https://mobbin.com/flows/9b9d0344-6c4a-498d-9e31-5990a9a34046)) explains which items won't appear elsewhere.
- **Evernote, "Downloading a note"** ([flow](https://mobbin.com/flows/70b32ad0-f214-4e28-b355-c356ea431903)) and **Notion, "Offline pages"** ([flow](https://mobbin.com/flows/eeefa36e-c6ff-499b-bb28-16f361dd3125)): per-item availability.
- **Day One, "Syncing journals"** ([flow](https://mobbin.com/flows/60b219c3-3edd-4b1f-a7cc-d4e8d2cfbb6e)): "Last Sync" lives in settings, not on every screen.
- Single screens: Craft Diagnostics shows its upload queue; Garmin Connect says the event "will be available after you sync"; Qantas shows an internal error code (rejected).
- **Principle taken (inferred):** calm products say nothing when all is well, and mark the specific item that isn't safe yet.
- **Rejected:** a permanent status indicator, and error codes.

### Signing out on a shared device
- **Perplexity, "Logging out"** ([flow](https://mobbin.com/flows/63d41b93-0a32-485f-ac4b-c29e1d102488)). Observed: it clears this device and reassures that synced history returns on sign-in. It lands on a clean home.
- **Me+, "Logging out"** ([flow](https://mobbin.com/flows/c778057e-e767-46e9-b5c8-f9e34632f752)): removes data from the device, with a generic "Are you sure?".
- **ChatGPT web** ([flow](https://mobbin.com/flows/ead6593a-8b44-48b6-a236-2a98e2318655)): after logging out, a history-free welcome.
- **WhatsApp web** ([flow](https://mobbin.com/flows/5018e49c-6510-4e08-8bbf-f3d088443f25)): "Stay logged in on this browser" is decided at sign-in.
- **VSCO** ([flow](https://mobbin.com/flows/a0191f3e-111d-4966-af53-e94313ae680b)): sign out of all devices.
- **Headspace web** ([flow](https://mobbin.com/flows/f8feff54-8fae-454c-ad5b-566431bf52aa)): says what you lose access to.
- **Skype web** ([flow](https://mobbin.com/flows/4e180aaa-0655-40d3-9e2c-317cccf12554)): offers alternatives first, which I reject as friction.
- **Principle taken (inferred):** a trusted sign-out says what happens on this device and what stays safe in the account. The next person sees nothing.
- **Rejected:** asking every time, and retention dressed up as choice.

### Guest to account, and signing into an account that already has data
- **Vocabulary, "Logging in" / "Creating an account"** ([flow](https://mobbin.com/flows/e166caa3-064f-42f2-82f4-7e57204e45c4), [flow](https://mobbin.com/flows/5c34dd71-27fc-4b17-9fab-989eef154e69)): "Keep your data safe…", account as backup.
- **Duolingo, "Creating a profile"** ([flow](https://mobbin.com/flows/4511e153-c7d5-4b70-b37e-09cc798e49d9)): sign-up framed as not losing progress. I reject its exclamation marks and its contact-import step.
- **Mimo** ([flow](https://mobbin.com/flows/1e24aff9-29e8-4ca2-8a89-4ae78848f4ff)): a password set mid-use.
- **Mesh** ([flow](https://mobbin.com/flows/6b7e5469-515f-4895-83ce-58d5e0be1df8)): a "SAVING" chip.
- Merge single screens: Pinterest names exactly what moves and what is deleted before a merge. Crouton explains what resyncing associates.
- **Gap:** I found no complete device-to-account merge preview on Mobbin. 3B is designed from first principles plus Pinterest's "name the consequence".
- **Principle taken (inferred):** an account is offered as a way to keep what you already have, never as a gate.

### Deleting your data
- **SmartThings, "Reset app data"** ([flow](https://mobbin.com/flows/4ccc8eab-52b0-4fe5-b11d-8711c7dbc42a)): separates what goes from this phone from what stays in the account, and says you'll be signed out.
- **Brave, "Deleting a sync account"** ([flow](https://mobbin.com/flows/8c5abc1f-f888-45fd-b681-0aa19d24a280)): says what happens on other devices, and what doesn't.
- **IMDb, "Deleting history"** ([flow](https://mobbin.com/flows/559260d1-7b34-47a4-8cfd-1d9292d6ec23)): confirms with a banner.
- **Opera, "Clearing browser data"** ([flow](https://mobbin.com/flows/e7c4faa4-2811-4ada-b141-f7b34b5064f5)): categories and a time range.
- **Atoms** ([flow](https://mobbin.com/flows/fb371859-82d0-4029-a48f-b526aad39f4b)): "Log out" and "Delete account and data" kept apart.
- **Strava, "Deleting an activity"** ([flow](https://mobbin.com/flows/5532dad5-cf28-4609-acf8-6ca375cfb0b3)), plus Journal ([flow](https://mobbin.com/flows/486bb4cc-ea81-4e6a-9339-5dad1d208a67)), stoic ([flow](https://mobbin.com/flows/ea0f7668-072d-4205-a0cb-89f496352968)), Insight Timer ([flow](https://mobbin.com/flows/ad56a9e1-a8a1-437f-8a51-2e3e39e10f43)) and Me+ ([flow](https://mobbin.com/flows/1eb62e5d-4d0b-4433-a31d-1b6a0de414ab)): a generic "Are you sure?" that never says what is lost.
- **Principle taken:** scope the promise (this phone, the account, other devices), list what goes and what stays, and offer a way out first.
- **Rejected:** question-shaped, consequence-free confirmations.

**Platform fact, not observed here:** Safari deletes a site's script-writable storage after seven days of Safari use without interacting with the site. Home-screen web apps have their own counter ([WebKit, March 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/), cited in the research doc L7). This app has not been observed losing data this way.

---

## 4. Decision 1: a walk that ends early (and before the first stop)

**Moment.** Mid-walk, outdoors, one hand, often tired or cold. People want it to count without having to explain. Sheet: `directions/d1-ended-early.png`.

| Direction | Model | Trust | Privacy | Effort for the person | Honesty | Harbor fit | Eng. effort | Google cost |
|---|---|---|---|---|---|---|---|---|
| **1A Keep it and finish it** (recommended) | End states what will be kept, then the normal finish card is built from what happened | High: nothing lost; Resume for 12 h | Neutral | Lowest: the same two taps as today | High: real stops, real time | High: reuses the finish | M (record status, finish variant) | None |
| 1B Ask at the end | A Keep / Resume / Don't keep sheet | Medium: loss is one tap away | Neutral | Higher: a decision every time | High | Medium: modal-first | M | None |
| 1C Pause instead of end | The walk parks as Paused for 7 days, then closes | Medium | Neutral | Low now, a nagging open loop later | Medium: time spreads over days | Low: an unfinished-task feel, close to a denominator | L (new state everywhere) | None |
| 1D Only finished walks count (today) | Nothing kept | Low (F1) | Neutral | Low | Low | n/a | none | None |

**Why 1A wins.** It is the only direction with no loss, no new decision and no open loop. The precedents with the best reputations for this moment (Strava, Komoot, Apple Fitness) keep the activity and show real figures. 1B's question protects against clutter, but at the cost of loss on a mis-tap, and a killed tab still needs a default (which would be 1A anyway). 1C serves Return but makes Your Boston a to-do list. That conflicts with DESIGN.md's "say what you have, never what you're missing".

**Before the first stop.** Three options:
- (i) always keep, as Strava does;
- (ii) ask;
- (iii) keep only when something was made (a photo, a find or a note), and say so before ending.

I recommend **(iii)**. A walk with no stop and nothing made has no memory to lose, and keeping it would put "Esplanade Sunset Loop · 4 min" entries into a memory book. Anything made is always kept. The End step states the outcome first, so nothing is silent.

**DESIGN.md tension.** The research proposed "Walked 2 of 4 stops". That breaks "Progress has no denominators… never what you're missing". This spec uses **"2 stops"**, the reached stops by name, and "Ended at {stop}". The planned total exists only in analytics (`stops_total`), never on screen.

---

## 5. Decision 2: signing out on a shared browser

**Moment.** Done on someone else's device, or their own phone being handed on. They want no trace left. Sheet: `directions/d2-sign-out.png`.

| Direction | Trust | Privacy | Effort | Honesty | Harbor fit | Eng. effort |
|---|---|---|---|---|---|---|
| **2A Clear this browser, check first** (recommended) | High: nothing unsaved is cleared without consent | High: no walks at rest on the device | One tap when all is saved | High: names what would be lost | High: ConfirmStep in place | S–M (outbox flush, scoped clear, photo step) |
| 2B Keep it, locked to its owner | Medium | Low: walks and photos stay readable in browser storage | Lowest | Medium: "signed out but still here" | Medium | M (namespaced storage, quota) |
| 2C Ask every time | Medium | Depends on the answer | A question every time, hard to answer | Medium | Low: a question as the heading | S |
| 2D Offer it to the next account | Low | **Breach**: shows one person's walks to another | Low | Low | Low | S |

**Why 2A wins.** It fixes F4 for everyone. It asks only when there is something to lose, and it says exactly what (Perplexity and SmartThings show the reassuring version). 2B's only real advantage is keeping browser-only photos, and 2A handles that with a "Save 4 photos" step until photos sync (R2). 2D isn't a trade-off; it's the current leak. **What the next guest sees under 2A:** the welcome, then an empty Profile with the guest note. No name, badges, neighborhoods or walks.

---

## 6. Decision 3: a guest becomes an account

**New account.** No decision is needed. The anonymous user is upgraded in place (`auth.updateUser`), so the id, rows and photo paths stay, and photos from logged walks remain readable. The form says what comes along.

**Existing account with walks.** Sheet: `directions/d3-guest-to-account.png`.

| Direction | Trust | Privacy | Effort | Honesty | Eng. effort |
|---|---|---|---|---|---|
| 3A Merge automatically, then say so | Medium: Undo across synced phones is hard to make true | Low: a stranger's guest walks can land in your account | None | Medium | M |
| **3B Show what would move, then choose** (recommended) | High | High: nothing moves without consent | One step, only when there's guest history | High: a real preview | M (claim RPC exists in the audit design) |
| 3C Decide with a checkbox on the sign-in form | Medium | Low if on by default | None, and easy to miss | Low: no preview | S |
| 3D Don't merge now, offer later in Profile | Low: walks look lost | High | Two steps, later | Medium | M |

**Why 3B wins.** Signing in on a shared browser is precisely when a guest's walks might belong to someone else. A preview with names and dates lets the person recognise their own walks. "Leave them on this browser" destroys nothing: they stay with the browser's guest, and the step comes back at the next sign-in on this browser.

---

## 7. Decision 4: "Delete my walk history"

**Moment.** A deliberate fresh start or a privacy clean-up. It happens rarely and with high stakes, so precision beats brevity. Sheet: `directions/d4-delete-history.png`.

| Direction | Trust | Privacy | Effort | Honesty | Eng. effort |
|---|---|---|---|---|---|
| **4A Everything walked and saved, now, said precisely** (recommended) | High: the promise is literal | High | One decision | High | M (server delete of all tables and photo objects; export completeness) |
| 4B Choose categories | Medium: partial states confuse | High | Higher | Medium | L |
| 4C Delete with a 30-day restore | High for mistakes | Lower: kept 30 more days | One decision, plus a later restore | Must say "deleted for good on {date}" | L (scheduled job, restore path) |

**Why 4A wins.** Today's failure is a broken promise (F5), so the fix is to make the promise true, not to add choices. Per-walk delete already covers "just this one". 4C is kinder to mistakes but keeps data people asked to erase; the founder should choose between them knowingly (question 5). **Offline phones:** on reconnect, a phone applies the deletion to every walk that started before it, including ones that never synced. A walk in progress stays, because someone is walking it. A one-time line says what happened (section 9.4).

---

## 8. Decision 5: saving and sync status

**Moment.** Right after a walk ("is it kept?"), and otherwise almost never. Sheet: `directions/d5-sync-status.png`.

| Direction | Trust | Effort | Honesty | Harbor fit | Eng. effort |
|---|---|---|---|---|---|
| **5A Quiet unless it matters** (recommended) | High where it counts | None | High: per item, only when true | High: calm on the street | S–M |
| 5B Always-visible indicator | Medium: flicker reads as fragility | Ambient | High but noisy | Low: noise on a glance screen | M |
| 5C One status place in Profile | Medium: failures found late | Must go looking | Medium: the finish says "Saved" without nuance | Medium | S |

**Why 5A wins.** The finish card is where a walk becomes a memory, so that is where its status belongs. Everywhere else, only a walk that isn't safe yet gets marked (as Google Photos does per item), plus one Profile line with a way out. Guests get one honest line at the finish and in Profile (decision 8). No modal, no repeated nagging.

---

## 9. Specification of the recommended experience

Copy follows DESIGN.md:
- sentence case, no exclamation marks;
- headings are statements, never questions;
- buttons are a verb plus what you get;
- "walk", never "plan" or "outing";
- 16px sentences, nothing under 13px.

**Vocabulary rule (new, proposed in section 11):** guests' storage claims say **"this browser"**, because that is the true scope: clearing site data or Safari's cap removes it. A signed-in walk not yet in the account says **"this phone"**, the app's existing voice for "waiting to get online".

### 9.1 Walks that end early, end before the first stop, or get interrupted

**Flow.**
1. While walking, End opens an in-place panel above the bar. The panel states what will be kept; "Keep walking" is focused.
2. End walk:
   - ≥1 stop reached → the finish card (ended-early variant), and the record becomes `ended_early`.
   - 0 stops, but a photo, find or note exists → the finish card (set-out variant), `ended_early`.
   - 0 stops and nothing made → no finish card. The walk page returns with the existing toast and Resume. The record is not kept (`ended_early`, `kept: false`), and it's purged when the resume window ends.
3. From the finish card:
   - Resume walk (while the window is open) → back to the next unreached stop, on the same record.
   - Done or Share as today.
   - "Delete this walk" (muted) → in-place confirm.
4. Interrupted (tab killed, phone died) and reopened within 12 hours on the same device: the existing walk page with Resume walk / Start over. After 12 hours with no activity, the record auto-closes as `ended_early` at its last reached stop. It's kept under the same rules and appears in Your Boston without any notice. In-progress records never appear in Your Boston.

**Mocks:**
- `renders/end-confirm-{390,320}-{light,dark}.png`, `end-confirm-zero-*`, `end-confirm-zero-photos-*`
- `renders/finish-ended-early-*` (+ `-full`, `-zoom200`, `-saving`, `-offline`, `-failed`)
- `renders/your-boston-*`

**Honest statistics, the rules.**
- **Time** = ended_at − started_at for walked walks (actual time out, stops included). For logged walks, what the person entered. This replaces today's "Walking", which shows planned travel minutes (F2). The label becomes **Time**.
- **Stops** = stops actually reached (arrivals recorded). Never the planned count.
- **Distance**:
  - completed walks show the route distance, since the whole route was walked;
  - ended-early walks show **no distance**, because skipped stops or a T ride make the walked part unknowable, until a measured path exists;
  - logged walks show what was entered.
- **This month**: Distance sums only the distances shown; Time sums actual times; Walks counts every kept walk (completed, ended early, logged).
- **Your Boston**: neighborhoods, colours and finds count reached stops only.
- **Map sketch**: an ended-early walk draws only its walked legs, in `--walked`. Legs not walked are not drawn on the finish card or in Activity.

**States.**

| State | What the person sees |
|---|---|
| End panel, ≥1 stop | Title "End the walk here". Body names the reached stops and photos. Actions: End walk / Keep walking (focused). The bar's End is hidden while the panel is open. |
| End panel, 0 stops, nothing made | Body: "won't go to your Boston". Same actions. |
| End panel, 0 stops, a photo or find | Body: the photos go to your Boston with this walk. |
| Last stop reached | No End panel. "Finish the walk" as today; the record becomes `completed`. |
| Stops skipped (reached 1 and 3) | Reached stops are named; the title uses the last one reached (stop 3). |
| Finish, ended early | "You walked to {last reached stop}", "{n} stops · {time}", "From {walk}", save line, favourite-stop choice (reached stops only), roll, From here. |
| Finish, set out with nothing reached | "You set out on {walk}", "{time} · {n} photos", no favourite choice, roll. |
| Stop name unusable (raw coordinates hidden) | Title falls back to "You walked in {area}". |
| Long stop name / 200% text / 320 | Title uses `.is-long` (28px) and balanced wrapping, never truncated. Toasts wrap to two lines instead of an ellipsis (fixes F9). |
| Resume window open | "Resume walk" plus the note "You can pick it back up until {time} today" (or "tomorrow"). The two From-here walk suggestions move behind "More from here" so the end of the card stays calm. |
| Resume window closed | No Resume and no note. From here as today. |
| Resumed, then ended again | The same record is updated: one walk in Your Boston, never two. |
| Offline / failing / guest | Save line per 9.5. |
| Dark, reduced motion | Tokens only. Entrances fade without movement. |

**Copy.**

| Where | Text |
|---|---|
| End panel title | End the walk here |
| End panel, 1 stop | {Stop} goes to your Boston[, with your {n} photos]. |
| End panel, 2 stops | {Stop A} and {Stop B} go to your Boston[, with your {n} photos]. |
| End panel, 3+ stops | {Stop A}, {Stop B} and {k} other stops go to your Boston[, with your {n} photos]. |
| End panel, 0 stops, nothing made | You haven't reached a stop yet, so this walk won't go to your Boston. |
| End panel, 0 stops, photos | You haven't reached a stop yet. Your {n} photos go to your Boston with this walk. |
| End panel buttons | End walk · Keep walking |
| Toast after a 0-stop end | Walk ended before the first stop · Resume |
| Toast after any other end | Walk ended at {stop} · Resume (existing; wraps instead of truncating) |
| Finish title | You walked to {last reached stop} · fallback: You walked in {area} · set-out: You set out on {walk} |
| Facts line | {n} stop(s) · {time} (set-out: {time} · {n} photos) |
| Context line | From {walk} |
| Resume | Resume walk · You can pick it back up until {h:mm AM/PM} today / tomorrow. |
| From here link | Pick a day to walk it again (existing) |
| Quiet delete | Delete this walk |
| Delete-this-walk confirm | This deletes this walk and its {n} photos from your account and every phone you're signed in on. This can't be undone. · Delete walk · Cancel (guest: "from this browser") |
| Activity tag | Ended at {stop} · set-out: Ended before the first stop · existing: Logged by hand |

Words never used for walks: failed, missed, incomplete, abandoned, partial, "x of y", percentages.

**Accessibility.**
- The End panel is `role="group"`, `aria-labelledby` its title. Focus moves to "Keep walking" when it opens. Escape and "Keep walking" close it and return focus to End.
- The finish save line is `role="status"` and announces only its settled state (see 9.5).
- The resume note is tied to "Resume walk" with `aria-describedby`.
- The favourite-stop choices keep their numbered labels. The check badge is `aria-hidden`.
- All links and buttons are at least 44px high (`.inline-link` already is).
- At 200% zoom (`renders/finish-ended-early-390-light-zoom200.png`, `end-confirm-390-light-zoom200.png`) everything wraps with no truncation.

**Motion.**
- **End panel:** opens in place: rows `0fr→1fr` plus opacity, 200 ms `var(--ease-out)`. Closes in 150 ms. It's a CSS transition, so a re-tap can interrupt it. Reduced motion: opacity only, 120 ms.
- **Finish card:** the existing `finish-rise` (500 ms, `--ease-out`). Reduced motion: fade only.
- No celebratory motion beyond what a completed walk gets; an ended-early walk is a walk, not a consolation.

### 9.2 Sign-out (2A)

**Flow.**
1. Profile → Sign out. The button turns into "Signing out…" (disabled) while the outbox flushes, for up to 3 s.
2. Then one of:
   - (a) **Everything is in the account and no photos are kept only in this browser:** sign out (local scope). Clear every Routable key for this person from this browser: profile, walk session, photos, finds, outbox, caches. Theme and map-key preferences stay, and so do the usage-data switch and whether its first-launch line was seen (`rt2:analytics`, `rt2:analytics:told`), or someone's Off would turn back on. So does a usage-data erase the server hasn't confirmed (`rt2:analytics:forget`), or it would be forgotten. Land on the welcome with the toast. **No confirmation.**
   - (b) **Unsynced items:** a ConfirmStep (danger-soft) names the first walk and counts the rest. It has a "Try saving it again" link. Actions: "Sign out and remove it" (danger, first) and "Stay signed in" (focused).
   - (c) **Offline:** as (b), with the offline sentence.
   - (d) **Photos kept only in this browser** (until R2 decides photo sync): "Save {n} photos" (primary; Web Share with files, or a download), "Sign out without them" (danger), "Cancel". If (b) and (d) both apply, the walk sentence comes first and the photos sentence second.
3. **The next person:** the welcome, then an empty Profile with the guest note. Nothing of the previous person remains in storage or on screen.
4. **Signing back in:** walks download from the account. Profile shows "Getting your walks…" until they arrive.
5. **Other open tabs** of Routable in the same browser sign out and clear too, through the storage event.

**Mocks:**
- `renders/sign-out-{390,320}-{light,dark}.png`
- `sign-out-offline-*`, `sign-out-photos-*`
- `sign-out-signed-out-*` (what the next person sees)
- `sign-out-390-light-zoom200.png`

**Copy.**

| Where | Text |
|---|---|
| Busy | Signing out… |
| Unsynced, 1 walk | {Walk} hasn't reached your account yet, so signing out now would remove it from this browser. |
| Unsynced, more | {Walk} and {k} other walks haven't reached your account yet, so signing out now would remove them from this browser. (Other item types: "and {k} other changes".) |
| Offline | You're offline, so {Walk} hasn't reached your account yet. Signing out now would remove it from this browser. |
| Photos | {n} photos from your walks are kept only in this browser. Save them to your phone before you sign out. |
| Buttons | Sign out and remove it / them · Stay signed in · Try saving it again · Save {n} photos · Sign out without them · Cancel |
| After | Signed out. Your walks are in your account. (toast, `role="status"`, 4 s) |

**Accessibility.**
- Opening the step moves focus to the safe action.
- Danger fills use `--on-ink` text (fixes F6; 8.8:1 in dark, 6.6:1 in light).
- In stacked layouts, the 8px gap stays and every target is at least 44px.
- The toast is announced once.

**Motion.**
- The step appears in 180 ms (opacity plus a 4px rise, `--ease-out`). Reduced motion: opacity only.
- The welcome cross-fades in over 200 ms.

### 9.3 Guest to account

**New account (from a guest with history).**
- The create form shows a note above the button: "Your {2 walks}, {4 favorites} and {3 photos} come with you." Zero categories are left out; with no history there's no note.
- On success, the user is upgraded in place, and the toast says "Account created. Your walks are in it."
- If the email already has an account: "That email already has an account. Sign in, and you can add these walks to it." · Sign in → the existing-account flow below.

**Existing account (3B).**
1. Sign in succeeds.
2. If this browser holds guest history (walks, favourites, planned days, lists or taste), the auth card shows **"Walks from this browser"** before entering the app.
3. The list shows the 2 newest walks as "{date} · ended at {stop} / {n} stops · {n} photos", then "and {k} more walks", then "Also {n} favorites and {n} planned day" (zeros left out).
4. **Add them to my account** → claim (`redeem_guest_claim`) → toast "Added {n} walks to your account."
   - Merge rules: favourites union; planned days union (same walk and day collapse to one); lists with the same name merge their items; taste union; the account's ranking wins.
   - Photos kept only in this browser stay on this device, attached to their walks.
5. **Leave them on this browser** → they stay as this browser's guest history, hidden while signed in. The step returns at the next sign-in on this browser.
6. **Failure:** "Couldn't add them right now. They're still in this browser." · Try again · Leave them for now.
7. **Interrupted** (reload during the step): the step shows again on the next load, because guest history still exists. A claim is idempotent: the same claim token never moves rows twice.

**Mocks:** `renders/guest-claim-{390,320}-{light,dark}.png`, `guest-claim-new-390-light.png`, `guest-claim-390-light-zoom200.png`.

**Copy.**

| Where | Text |
|---|---|
| Heading | Walks from this browser |
| Lede | You walked these before you signed in. Add them to keep them with your other walks. |
| Buttons | Add them to my account · Leave them on this browser |
| Under the buttons | If you leave them, they stay in this browser, separate from your account. |

**Accessibility.**
- The heading is `h1` in the auth card. The list is a real `ul`.
- Focus goes to the heading on entry (so VoiceOver reads the context), then the primary button.
- At 320 the card scrolls and the list caps at 2 walks.

**Motion.**
- The step swaps content inside the existing auth card: outgoing fades in 120 ms, incoming takes 200 ms with an 8px rise. Reduced motion: fades only. No new sheet.

### 9.4 Delete my walk history (4A)

**Scope.**

Deleted (account):
- walk records of every status, with their stops;
- memories: photos, notes, finds, favourite-stop picks;
- logged walks (`activities`, `activity_stops`, `activity_photos`) and their files in `activity-photos`;
- walks shared with friends (`walk_shares` and their `share-photos` files);
- favourites, rankings, saved walks, planned days, lists, saved events, taste;
- `walk_events`.

Kept: the account, display name, username, avatar, friends, blocks, group memberships, and theme.

**Flow.**
1. Profile footer → "Delete my walk history" opens an in-place ConfirmStep. Focus goes to Cancel.
2. **Delete my walk history** → "Deleting…" (both buttons disabled) → one server call deletes the rows atomically.
3. Photo files become unreachable immediately, because no rows or URLs point at them. A server job removes the files, with retries.
4. On success: the step closes, Your Boston and Activity empty, and the status line shows.
5. On failure: nothing is deleted, the step stays open, and the error line shows.
6. **Download my walks first** downloads an export that includes logged walks and the photo list. Today it omits them (dependency).
7. **Other phones:** each phone learns of the reset (server time T) on its next sync.
   - It removes local walks, memories and photos from before T, including never-synced ones, and drops them from its outbox.
   - It keeps anything started after T, and any walk in progress at the time.
   - Profile then shows a one-time line.
8. **Guest:** clears this browser only, with the guest copy.

**Mocks:** `renders/delete-history-{390,320}-{light,dark}.png`, `-full`, `-guest`, `-done`, `-failed` (light and dark), `-zoom200`.

**Copy.**

| Where | Text |
|---|---|
| Account body | This deletes, from your account and every phone you're signed in on: every walk you finished, ended early or logged, with its photos · your favorites, rankings, saved walks, planned days and lists · walks you shared with friends. It also deletes the usage data sent about you so far. Your account, name and friends stay. Your camera roll isn't touched. A phone that's offline deletes them when it next connects. This can't be undone. |
| Guest body | This deletes everything Routable keeps in this browser: every walk you finished or ended early, with its photos · your favorites, rankings, saved walks, planned days and lists. It also deletes the usage data sent about you so far. Your camera roll isn't touched. This can't be undone. |
| Link | Download my walks first |
| Buttons | Delete my walk history (danger, first) · Cancel (focused) |
| Busy | Deleting… |
| Done (account / guest) | Your walk history is deleted from your account and this phone. / Your walk history is deleted from this browser. |
| Failure | Couldn't reach your account, so nothing was deleted. Try again. (existing) |
| Another phone, once | Your walk history was deleted on another device on {Dec 19}. |
| Empty Activity after | No walks yet. The ones you walk show up here. |

**Accessibility.**
- The step is `role="group"` with `aria-label="Delete my walk history"`. The failure line is `role="alert"`; the done line is `role="status"`.
- The list is a real `ul`. All text uses `--ink` on `--danger-soft` (≥4.5:1 in both themes).

**Motion.**
- The step appears in 180 ms, opacity plus a 4px rise. Reduced motion: opacity only.
- On deletion the list empties without animation, because it's a serious action.

### 9.5 Saving status and guest durability (5A, decision 8)

**Where status appears:**
- the finish card's save line, for every finish;
- a per-walk **On this phone only** tag in Activity, only for a signed-in walk that isn't in the account 2 s after finishing;
- one Profile footer line when any walk is waiting.

Nowhere else: no header glyph and no banner.

**Finish save line, per state.**

| State | Trigger | Text | Action |
|---|---|---|---|
| saving | Request in flight, ≤3 s after the finish | Saving to your account… | none |
| synced | Server confirmed | ✓ Saved to your Boston | none |
| offline | `navigator.onLine` false, or a network error | Saved on this phone. It goes to your account when you're back online. | none (retries on `online`) |
| failed | Online but failing after 3 attempts (about 1 s, 4 s, 10 s) | Saved on this phone. Couldn't reach your account yet. | Try again |
| rejected | The server refuses permanently (e.g. a validation or size error) | Saved on this phone only. It couldn't be saved to your account. | Download it |
| signed out underneath | 401, session expired | Saved on this phone. Sign in again to save it to your account. | Sign in |
| guest, Safari (iOS or macOS, in a tab) | `!userId` and Safari | Saved in this browser only. Safari can clear it after a week without a visit. | Create an account to keep it |
| guest, other browser | `!userId` | Saved in this browser only. Clearing this site's data removes it. | Create an account to keep it |
| guest, iOS home-screen app | `display-mode: standalone` | Saved on this phone only. | Create an account to keep it |

"Saving…" never lasts beyond 3 s. It always resolves into one of the other states, which fixes F3 and D8.

**Profile footer.**
- Signed in, all saved: "Saved to your account, so your walks are on every phone you sign in on." (existing)
- Walks waiting: "{1 walk is / n walks are} only on this phone so far. Routable tries again whenever you're online." · Save it now / Save them now
- Guest: as the guest rows above, with "Create an account to keep your walks".

**Mocks:**
- `renders/finish-ended-early-{saving,offline,failed}-390-light.png`, `finish-ended-early-failed-390-dark.png`
- `renders/finish-guest-*`, `finish-guest-other-390-light.png`
- `renders/your-boston-*`, `your-boston-guest-390-light.png`

**Accessibility.**
- The save line is `role="status"`. Announcements are debounced by 600 ms, so "Saving…" followed by "Saved" is announced once, as the settled state.
- Tags carry text and a glyph (`aria-hidden`), never colour alone.
- Warning-tag contrast: 5.4:1 light, 8.4:1 dark (computed from tokens).

**Motion.**
- Status text cross-fades in 150 ms (opacity only, in both modes). No spinners.
- The tag appears without animation.

---

## 10. Impeccable critique of the recommended key screens (unedited)

> ⚠️ DEGRADED: single-context (delegated read-only run)
>
> **Scope:** concept mocks of the recommended directions: finish-ended-early, end-confirm, your-boston, sign-out, guest-claim, delete-history and finish-guest, at 390×844 and 320×568, light and dark, plus 200% zoom. Surface mode: Operate. No PRODUCT.md exists, so this reviews against DESIGN.md as the incumbent system. Assessment A was recorded before any detector output.
>
> **Design Health Score**
>
> | # | Heuristic | Score | Key Issue |
> |---|-----------|-------|-----------|
> | 1 | Visibility of System Status | 3 | Every save state has its own line, and "Saving…" is bounded; the offline line doesn't say when it retries; the Profile line exists only on Profile |
> | 2 | Match System / Real World | 3 | Plain words ("You walked to…", "On this phone only"); "apart from your account" and the generic "Time" label are abstract |
> | 3 | User Control and Freedom | 3 | Resume window, Keep walking, Stay signed in, Cancel focused; "Add them to my account" has no undo beyond per-walk delete |
> | 4 | Consistency and Standards | 3 | Reuses ConfirmStep and the finish card; one card puts its two tags in different places; a red delete link ends a celebratory card while End is muted |
> | 5 | Error Prevention | 3 | Outcomes stated before End, sign-out and delete; at narrow widths the danger-first stacked order puts the filled destructive button first |
> | 6 | Recognition Rather Than Recall | 3 | The claim and End panel name things; the sign-out warning says "1 walk" without naming it |
> | 7 | Flexibility and Efficiency | 3 | One-tap sign-out when safe; the claim step only when needed |
> | 8 | Aesthetic and Minimalist Design | 3 | Calm Harbor surfaces; the ended-early card ends with five actions (Resume, Pick a day, Delete, Done, Share); the delete confirmation is long |
> | 9 | Error Recovery | 3 | Failure copy says what happened and what's safe; the permanent-rejection state isn't shown in the mocks |
> | 10 | Help and Documentation | 2 | No "why?" behind the Safari line or "On this phone only" |
> | **Total** | | **29/40** | **Good** |
>
> **Design Specificity Verdict**
>
> *LLM assessment:* Authored for Routable, not category-interchangeable.
> - The ended-early title names the place reached.
> - The map strip uses the product's own colour grammar: walked legs in `--walked`, the route in `--route`.
> - The guest line names the real platform risk (Safari), not a generic "data may be lost".
> - The claim step and the confirm steps are deliberately standard trust patterns. A missed opportunity is to show each claimed walk's route sketch, which would make recognition instant and feel like Routable.
>
> *Deterministic scan:* `impeccable detect --json` on the 7 mock HTML files and `harbor.css` found 9 findings:
> - `cream-palette` ×7 (every page's `rgb(248,247,242)` background);
> - `cramped-padding` ×2 (`.map-strip` in `end-confirm.html:13` and `finish-ended-early.html:12`).
>
> URL scans at `--viewport 390x844` of all 7 mocks found 8 findings:
> - `cream-palette` ×4 (end-confirm, your-boston, sign-out, delete-history);
> - `straggler` (advisory) ×3: "photos." in end-confirm, "browser." in sign-out, "account." in guest-claim;
> - `nested-cards` ×1 (guest-claim: the bordered list inside the auth card).
>
> On the findings:
> - The stragglers and the nested card are real, and Assessment A missed them.
> - `cream-palette` is a false positive in context: `--canvas #F8F7F2` is Harbor's documented cream.
> - `cramped-padding` on `.map-strip` is a false positive: it's a full-bleed illustration with no text.
>
> *Visual overlays:* not run (delegated, no live server or overlay).
>
> **Overall Impression.** The directions do the hard part right. Every risky moment states its outcome before the person commits, and an ended-early walk finishes like any walk. The single biggest opportunity is the end of the ended-early finish card. It closes on a red delete link and five actions, which undoes the peak the title builds.
>
> **What's Working**
> 1. The End panel tells you what will be kept before you commit. That turns an anxious moment into a known outcome, and the safe action has focus.
> 2. The ended-early finish names the place you reached, uses only real figures, and limits the favourite choice to stops actually visited. It's honest with no denominator.
> 3. Device-versus-account honesty is per item and appears only when true ("On this phone only"), rather than as an ambient indicator.
>
> **Priority Issues**
> - **[P1] Sign-out counts instead of naming.** *Why:* "1 walk hasn't reached your account" makes people recall which walk is at stake before choosing to lose it. *Fix:* name it ("Esplanade Sunset Loop hasn't reached…"), and name the first plus a count when there are several. *Suggested command:* /impeccable clarify
> - **[P1] The ended-early finish ends on a red "Delete this walk" and five actions.** *Why:* the peak-end rule; R14 already flags finish-card overload. *Fix:* make "Delete this walk" muted (red only inside its confirm), and while Resume is offered, move the two From-here walk suggestions behind "More from here". *Suggested command:* /impeccable distill
> - **[P2] Stacked danger-first order at 320 and 200%.** *Why:* the filled destructive button lands first in reading and thumb order. *Fix:* keep the house order (consistency), keep focus on the safe action, and keep the 8px gap and 44px targets. Revisit the house order if pilots mis-tap. *Suggested command:* /impeccable harden
> - **[P2] Activity tags are split around the stats.** *Why:* "how it ended" and "where it's kept" read as unrelated. *Fix:* one tag row under the title. *Suggested command:* /impeccable layout
> - **[P2] Guest claim at 320:** the second choice sits below the fold, "apart from your account" is abstract, and the bordered list nests a card in a card. *Fix:* cap the list at 2 plus "and N more", flatten it to hairline dividers, and say "they stay in this browser, separate from your account". *Suggested command:* /impeccable adapt
>
> **Persona Red Flags**
> - **Casey (distracted, one hand):** when ending a walk at 320, the bar's "End" and the panel's "End walk" are both visible, so there are two End controls. The panel actions sit mid-screen, above the thumb zone. The claim step must survive a reload mid-decision.
> - **Sam (screen reader, zoom):** focus lands on the safe actions, and status lines are `role="status"`. But "Saving…" then "Saved…" may be announced twice. The "Try now" link inside the Profile sentence was reset below a 44px target. At 200% the sign-out buttons wrap to two lines each but stay usable.
> - **Jordan (first-timer):** "this phone" and "this browser" both appear for the same idea across screens, so it's unclear whether they're different places.
>
> **Minor Observations**
> - The error line in the delete confirm inherits ink rather than danger (selector specificity), and the bullet list is muted while the paragraphs are ink.
> - Stat columns shift between cards when Distance is absent. That's honest, but scanning is slightly harder.
> - Three stragglers ("photos.", "browser.", "account.") need `text-wrap: pretty`.
> - The footer status line is left-aligned inside a centred footer.
>
> **Questions to Consider**
> - What if "Pick a day to walk the rest" (starting at the next unreached stop) became the ended-early card's main From-here action, making Return explicit?
> - Should "On this phone only" wait an hour before appearing, since most saves resolve in seconds?
> - Would one word for storage location be clearer than switching between "phone" and "browser"?
>
> **Run Notes:** single context; no sub-agent tool in this delegated run. Assessment A was written to the scratchpad before detector output. Detector: `impeccable detect --json` on files and on URLs (`--viewport 390x844`) served from 127.0.0.1:3104. No live overlay. The snapshot was not persisted, because `.impeccable/critique/` is outside this task's write ownership.
>
> Questions skipped: delegated run

**Changes made after the critique** (mocks re-rendered; the versions the critique reviewed are kept in `renders/pre-critique/`):
- The sign-out step names the walk.
- "Delete this walk" is muted.
- The Activity tags share one row.
- The claim list is flattened, its copy is clearer, and its lede is shorter.
- The delete error is in danger colour and the bullet list uses ink.
- "Try now" became a separate 44px "Save it now" control in the spec.
- Paragraphs use `text-wrap: pretty`.
- The bar's End is hidden while the End panel is open.

Not changed:
- `cream-palette` (brand) and `cramped-padding` (illustration) are false positives.
- The danger-first order stays (house convention), flagged for pilots.
- The phone/browser wording is now a rule rather than a merger (section 9 and 11).

---

## 11. Proposed DESIGN.md changes (each needs the lead's yes)

1. **Storage vocabulary.** "Where a guest's walks live, say 'this browser'. A signed-in walk waiting to sync is 'on this phone'." *Reason:* F8 shows the app already mixes them. Guests' risk is browser-scoped (clearing, Safari's cap); signed-in waiting is about connectivity.
2. **"Time", not "Walking", for elapsed time.** *Reason:* "Walking" today shows planned minutes (F2), and actual time includes time at stops.
3. **Danger fills use `--on-ink` for text.** *Reason:* F6. `--on-ink` is white in light (6.6:1 on `--danger`) and `#101820` in dark (8.8:1). This is a token use, not a new token.
4. **Ended-early language.** Add to the copy rules: "A walk that ends early is still a walk: name where it ended ('Ended at…'); never 'failed', 'missed', 'incomplete' or 'x of y'."

---

## 12. Decisions for the founder (one plain question each)

1. When someone ends a walk early, should Routable keep it automatically and give it a normal finish? **Recommended: yes**, rather than asking each time or leaving it paused.
2. If a walk ends before the first stop and nothing was made, should it be left out of Your Boston, and said so before ending? **Recommended: yes.** Anything with a photo or find is always kept.
3. When someone signs out, should Routable remove their walks from that browser, after first checking nothing unsaved would be lost? **Recommended: yes**, rather than keeping them locked on the device.
4. When a guest signs into an account that already has walks, should Routable show which walks would move and let them choose? **Recommended: yes**, rather than merging automatically.
5. Should "Delete my walk history" delete everything walked and saved (including logged walks, uploaded photos and walks shared with friends) immediately and for good? **Recommended: yes**, rather than holding it for 30 days with a restore option.
6. If a phone was offline during a deletion, should the walks it had from before the deletion be deleted when it reconnects, keeping only a walk in progress? **Recommended: yes.**
7. Should saving status stay quiet unless a walk isn't safely in the account yet? **Recommended: yes**, rather than an always-visible indicator.
8. Should guests using Safari be told plainly, once at each finish and in Profile, that Safari can clear their walks after a week without a visit? **Recommended: yes.**

---

## 13. Analytics events

No titles, place names, coordinates or emails go into analytics: only counts and enums. `stops_total` is the one place the planned count exists, and it's analytics-only.

| Event | When | Properties |
|---|---|---|
| `walk_end_opened` | End panel opens | `stops_reached`, `has_memories` |
| `walk_ended` | End walk or Finish | `status` (completed / ended_early), `stops_reached`, `stops_total`, `minutes`, `kept`, `reason` (user / timeout) |
| `walk_resume_offered` | Resume shown | `where` (finish / walk_page / reload) |
| `walk_resumed` | Resume tapped | `where`, `minutes_since_end` |
| `walk_deleted` | A single walk deleted | `where` (finish / activity), `status`, `had_photos` |
| `error_shown` | A save line enters a non-success state | `area: "sync"`, `kind` (offline / failed / rejected / auth), `where` (finish / profile) |
| `sync_recovered` | A waiting walk reaches the account | `after_seconds`, `attempts` |
| `signout_started` | Sign out tapped | `unsynced_items`, `browser_only_photos`, `online` |
| `signout_confirm_shown` | A ConfirmStep appears | `reason` (unsynced / offline / photos) |
| `signout_completed` | Signed out | `removed_items`, `removed_photos`, `confirmed` |
| `signout_cancelled` | Stay signed in or Cancel | `reason` |
| `guest_claim_shown` | Claim step appears | `walks`, `favorites`, `plans`, `photos` |
| `guest_claim_added` / `guest_claim_left` / `guest_claim_failed` | Choice or failure | `walks` |
| `account_created_from_guest` | Upgrade in place succeeds | `walks_kept`, `photos_kept` |
| `history_delete_opened` | Delete step opens | `scope` (account / browser) |
| `history_delete_download_tapped` | "Download my walks first" | `scope` |
| `history_deleted` / `history_delete_failed` | Result | `scope`, `walks`, `photos` / `kind` |
| `history_reset_applied` | Another phone applies a reset | `removed_local`, `kept_in_progress` |
| `prompt_shown` / `prompt_tapped` | Guest durability line shown / its link tapped | `prompt: "guest_durability"`, `where` (finish / profile), `browser` (safari / other / standalone) |

These feed the research doc's hypothesis 3 (honest durability labels lead people to choose accounts) and the north-star funnel.

---

## 14. Acceptance criteria

Test notes:
- e2e runs with Supabase routed to a local fake or a local stack, never production.
- `context.setOffline` simulates offline.
- A routed abort simulates a stuck outbox.
- `page.clock` covers the 12-hour window.
- `page.evaluate` inspects storage.
- QA's T-ids are referenced where they exist.

**Walks ending early (decision 1)**
- **AC-1** After 2 reached stops, End opens the panel naming both stops and the photo count. "Keep walking" has focus, and the bar's End is hidden. Escape closes it and returns focus to End.
- **AC-2** End walk shows "You walked to {stop 2}", "2 stops · {actual time}", "From {walk}". There is no distance, and the favourite choice lists only the 2 reached stops.
- **AC-3** The walk appears in Activity with "Ended at {stop}", Stops 2 and Time = actual, with no Distance. This month's Walks and Time include it; Distance doesn't.
- **AC-4** Resume walk is offered until the window closes. Resuming returns to stop 3. Ending again updates the same record: exactly one walk in Activity.
- **AC-5** 0 stops and nothing made: the panel says it won't go to your Boston. After End, Activity and This month are unchanged, and the toast offers Resume.
- **AC-6** 0 stops with a photo: kept as "You set out on {walk}", with no favourite choice and the roll shown.
- **AC-7** A tab closed mid-walk and reopened within 12 h offers Resume. Advanced past 12 h, the walk appears as ended early at its last reached stop (if kept by the rules), and in-progress walks never appear in Activity.
- **AC-8** No walk screen contains "of {n}", "%", "missed", "failed", "incomplete", "abandoned" or "partial". This is a string scan of the copy plus a visual check.

**Sign-out (decision 2)**
- **AC-9** All saved: Sign out is a single tap. The welcome shows with the toast. No Routable profile, walk-session, photo or finds keys remain for that user; theme stays. A new guest's Profile shows no walks, badges, neighborhoods or name. This is a regression test for D4 and F4.
- **AC-10** An unsaved walk: the step names it, "Stay signed in" has focus, "Stay signed in" keeps everything, and "Sign out and remove it" removes it from storage.
- **AC-11** Offline: the offline sentence shows, and nothing is removed without the danger action.
- **AC-12** Browser-only photos: "Save {n} photos" shares or downloads exactly those photos. "Sign out without them" removes them.
- **AC-13** A second open tab signs out and clears within 2 s of the first.

**Guest to account (decision 3)**
- **AC-14** New account from a guest: the note lists only non-zero categories. After creation the user id is unchanged, and every walk, favourite and photo is still present and readable (logged-walk photo URLs resolve).
- **AC-15** Existing account plus guest history: the claim step appears once per sign-in, with the 2 newest walks plus "and {k} more". Add moves everything (visible from a second device). Leave keeps it in this browser, hidden while signed in, and the step returns at the next sign-in.
- **AC-16** A sign-in with no guest history never shows the claim step. A double-tapped Add moves rows once.

**Delete (decision 4)**
- **AC-17** The account confirm shows the three groups and what stays, with Cancel focused. On success, against a local or staging database (never production):
  - zero rows for the user in walk records, memories, `activities`, `activity_stops`, `activity_photos`, `walk_shares`, `walk_events` and saved items;
  - zero storage objects under the user's prefix in `activity-photos` and `share-photos` within 10 minutes;
  - the empty Activity and the done line shown.
- **AC-18** On failure, row counts are unchanged, the failure line shows, and the step stays open.
- **AC-19** A second phone offline during the delete, on reconnect:
  - removes its walks from before the delete, including one never synced;
  - keeps one started after the delete, and a walk in progress;
  - shows the one-time line.
- **AC-20** The export from "Download my walks first" includes logged walks.

**Status (decisions 5 and 8)**
- **AC-21** "Saving to your account…" never shows longer than 3 s. Offline, failing, rejected and expired sessions each show their own line and action, as in 9.5.
- **AC-22** A signed-in walk not in the account after 2 s gets "On this phone only", and the Profile line appears. Both disappear on sync without a reload.
- **AC-23** A guest on Safari sees the Safari line, other browsers the generic line, and an iOS home-screen app the "this phone" line.

**Across everything**
- **AC-24** Every screen above passes at 320×568 and at 200% zoom: no truncated names, toasts wrap, targets ≥44px.
- **AC-25** Dark mode: every text and fill pair is ≥4.5:1, including danger fills (measured).
- **AC-26** Reduced motion: no translate or scale; opacity only.
- **AC-27** VoiceOver, on a physical device by a human: focus order and announcements as specified, with "Saving" then "Saved" announced once.

---

## 15. Privacy, sync and billing implications

- **Privacy:**
  - Sign-out clearing removes personal history at rest on shared devices.
  - The claim step shows guest walk titles only to someone using that same browser, who could already see them as its guest.
  - Analytics carry counts only.
  - Deleting everywhere, including shares, makes "delete" mean delete. A 30-day restore (4C) would need its own disclosure.
- **Sync (needs the engineer's foundation):**
  - per-item walk records born at Start;
  - an outbox with bounded retries and a `rejected` terminal state;
  - an idempotent guest claim plus upgrade-in-place for new accounts;
  - a history-reset marker on server time, which offline phones apply to items started before it, sparing in-progress walks;
  - a server-side delete covering logged walks, shares and storage objects;
  - an export that includes logged walks;
  - storage-event sign-out across tabs.
- **Billing:**
  - No new Google calls. Finishes, sketches and status reuse stored data.
  - Photo upload (which would remove the "Save {n} photos" step) is R2's decision and has storage cost.
  - Storage deletion jobs are Supabase-side.

## 16. Evidence index, commands and gaps

**Files:**
- `current/`: 21 states × 2 sizes × 2 themes
- `directions/d1…d5` (`.html` and `.png`)
- `mocks/` (7 pages, `harbor.css`, `mock.js`)
- `renders/` (55 renders) and `renders/pre-critique/` (9)

**Commands (all local):**
- `NEXT_DIST_DIR=.next-design npx next dev -p 3103` (mock Google)
- `python3 -m http.server 3104 --bind 127.0.0.1` (mocks)
- Playwright capture, render and direction scripts in `/private/tmp/claude-501/s/177148314660/scratchpad/durability/`
- `impeccable detect --json` on the mock files and on the URLs at `--viewport 390x844` (exit 2, meaning findings)

**Not checked:**
- a physical phone, Safari or WebKit, and VoiceOver (all Chromium);
- Safari's 7-day rule (a platform fact from WebKit, not observed);
- server behaviour, which is from code reading and the audit, because my backend was a local fake;
- sunlight legibility and one-handed reach, which need a human pilot on a phone;
- a merge-preview precedent (none on Mobbin).
