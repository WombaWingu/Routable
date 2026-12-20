# Mobbin research: the analytics screens (R11), the fix branch's UI (R14) and sparse areas (R12)

19 December 2026 · routable-researcher, run A of decision 21 (run B writes `2026-12-19-mobbin-later-journeys.md`). The run was read-only: this file is the only change to any repo.

**Labels used throughout:**
- **[O]** observed on Mobbin, with its link;
- **[I]** inference, from Routable's code, spec or screenshots (file and line given) or from what was seen;
- **[P]** prior knowledge;
- **[H]** a hypothesis for the designer. These are principles to test, not screen designs.

No claim here comes from the web, so none is labelled **[W]**: Mobbin had material for every question. No web search was run and Firecrawl wasn't used.

**Seen versus listed.**
- `search_flows` returns evenly spaced previews, so most flows come back in part. "3 of 4" means three screens came back as images out of four listed.
- A flow is called **complete** only when every one of its screens came back.
- Previews are low resolution. Small text was read only where it was legible.
- Nothing below describes a screen that didn't come back.
- App copy is paraphrased, not quoted. Routable's own strings are quoted where the exact words matter.

## At a glance

| Journey | Calls | Flows seen (complete) | Screens seen of listed | Apps | The principle that matters most |
|---|---|---|---|---|---|
| **R11**: the analytics switch, its note, entering a tester code | 7 (6 iOS, 1 web) | 20 (10) | 82 of 94 | 43 | **The switch:** it sits with the person's other data controls, it says plainly what still happens once it's off, and its state matches the choice from the tap. **The code:** entering it is a quiet settings row, an error sits under the field and keeps what was typed, and success repeats the code back without claiming it was verified. |
| **R14**: the fix branch's UI against precedent | 8 (7 iOS, 1 web) | 23 (14) | 92 of 109 | 40 | X1 and P3-4 follow common practice. Where Routable differs is everything around the delete. In precedent, the record says when it happened, the confirm names what goes, and the person lands back where they started. Routable does none of the three. |
| **R12**: sparse areas | 7 (6 iOS, 1 web) | 9 (5) | 76 of 81 | 51 (39 on topic) | Name the place and the limit, and offer a way on that works now. Put a distance on anything suggested from further away. Never fill the gap with a popularity label the data can't support. |
| **Total** | **22** | **52 (29)** | **250 of 284** | | |

## What this supports

### Changes to the work in progress

**1. The fix branch (`fix/p0-integrity` at `f66ac51`).** These are small changes. Each is [I] from code, backed by [O] precedent in §R14.
- **a. Give the past walk its date.**
  - **The page:** a walk you took, opened from Profile, shows the walk's template, with no date (`app/plan-detail.jsx:328–345`). Only logged walks get the dated `ExcursionSummary` (`:156–165`).
  - **The confirm:** it says only "Remove this walk from your history?" (`:108`).
  - **The risk:** walking the same route twice is exactly the behaviour the north star counts. Someone who has done that can't tell which walk goes, and the removal can't be undone (decision 10).
- **b. Name what a logged walk's delete takes.** "Delete walk" on a logged walk removes its photos and shares too (`app/page.jsx:1430–1437`, decision 10). Its confirm doesn't say so (`app/plan-detail.jsx:107`).
- **c. Say the delete worked, and go back to where the person was.**
  - **Today:** both deletes end on the Map list with focus on "Find a walk" and no message (`app/page.jsx:1451–1455`, `1478–1481`; screenshot `fix-pass-4/shots/focus-after-delete-390-100.png`).
  - **Profile is closed:** a walk opened from Profile has already closed Profile (`openWalk`, `:1404`), and the page's "All walks" back link also goes to the Map list (`:2092`, `app/plan-detail.jsx:327`).

**2. On main and the fix branch alike: the popularity wording.** No new decision is needed for this; it only needs changing.
- **Where it appears:**
  - "Or one of the walks people like most:" (`app/route-list.jsx:262`);
  - "Popular walks instead" (`:342`);
  - the Map key's "A popular walk: lots of people finished it" (`app/map-key.jsx:9`).
- **What it rests on:** `completedUsers > 0` (`lib/popular.mjs:36–38`). A single completion by anyone counts, including test traffic, and any session can inflate it (R1.1, `PROGRESS.md:1166`).
- **A second fault:** when fewer than three walks qualify, "Popular walks instead" also heads walks that aren't popular at all (`app/page.jsx:2152`).
- **What already rules it out:**
  - DESIGN.md:69 ("Never say 'people' for a count that isn't people");
  - Super Plan line 74 ("never label route-occurrence counts as verified popularity").

**3. The analytics screens, when they're built.**
- **a. Placement.** The switch and the code row go where they can be reached with no walk history. The Profile footer that holds Download my walks and Delete my walk history only renders once there is history (`app/profile.jsx:618`). A new person, or a tester whose storage Safari cleared, wouldn't find either one there.
- **b. Four states for the switch, not two.** The client has three stored states: on, `"stopping"` (the last `analytics_off` still waiting to send) and off (`Routable-sync/lib/analytics.mjs:142`, `357`). A fourth state is implied: this device sends nothing at all. That covers a `Europe/*` time zone, any host other than production, and a build with the flag off (`:39–45`). In that case `switchOff()` stores off and sends no note (`:355`).
  - **What the copy may say:** the D4 sentence about one last note is true only when a note will actually go.
  - **Timing:** if the Profile switch ships before analytics is switched on, the switch can't claim a note at all.
- **c. Wording.** Neither the notice nor the switch says "anonymous": the spec says pseudonymous (analytics spec, line 316). The notice names the gateway logs (line 331).
- **d. The code row:**
  - teaches the format before any error;
  - refuses inline, keeps what was typed and says the stored code didn't change (spec line 245);
  - on success, repeats the code and says it's saved on this device, never that it's correct or verified, because the device can't check enrolment (spec lines 245, 298);
  - when analytics is off, or this device sends nothing, says the code won't be sent.

**4. R12 (later).**
- A walk offered from further away carries a distance or travel time from the chosen start, under a heading that stays true at any distance.
- A short list near the start (one or two walks) also offers to build a walk from places nearby. Today that offer appears only when the list is empty (`app/route-list.jsx:199–222`).

### Decisions that need the user (one line each)

- **Removing a walk from your history:** keep confirm-first (decision 10, "immediately"), or remove at once with an Undo, as Toggl Track, Medium and Google Photos do? Undo means holding the deletion marker for a few seconds (O6), which is a sync change.
- **Asking for walks in a sparse area:** such a request sends a place, which the analytics notice promises is never collected (spec line 315). Build it as its own explicit request outside analytics, or leave it out of the pilot?

### Questions only testers can answer

- What does "one last note with today's date" mean to them? Does it feel fair, or like being tracked after saying no? Precedent offers no reading either way: no app seen sends anything when you opt out.
- On a past walk, what do they expect Modify to do: edit that record, or make a new walk from it?
- After removing a walk, do they go back to check that it's gone?
- In a sparse area, do they choose a curated walk a T ride away, or a nearby walk marked "Not a Routable walk"?
- With their personal link lost, do they find the place in Profile to re-enter their code?

---

## R11: the analytics switch, its note, and entering a tester code

### What the screens must do

From the analytics spec (`Routable-sync/docs/designs/2026-12-19-p0-analytics-foundation.md`, read-only) and decisions 12, 15, 17 and 19:

- **Consent and the notice.** Consent is on by default. A one-line notice at first run names Supabase's gateway logs (IP and time). Profile has an off switch (decision 12; spec lines 630 and 331).
- **Switching off (D4).** The switch records one last `analytics_off`, then nothing. The person counts as "not observed", never as "not returning". The switch's copy must say that one last note with today's date is sent, and nothing after it. Switching back on resumes sending. (Spec lines 226–231.)
- **The tester code.** A tester can re-enter it in Profile (D3, decision 17). Entry accepts exactly `^[a-z]{10}$` after trimming and lowercasing. A near miss is refused and never replaces a stored code. Entry records `tester_code_entered` with `via: profile` (spec lines 244–246).
  - **Nothing on the device can check enrolment.** Typos surface in `analytics.unknown_codes` for the team (spec line 298).
  - **Sign-out clears the code** (`lib/analytics.mjs:346`).
  - **The look is the designer's:** "the designer decides how the entry looks" (spec line 248).
- **No CAPTCHA (D7).**

### Queries

| # | Tool, platform | Query | Came back | Result |
|---|---|---|---|---|
| 1 | flows, iOS | turning off sharing of usage analytics in privacy settings | 5 flows, 14 of 15 | hit |
| 2 | flows, iOS | first launch notice explaining the app collects usage analytics | 5 flows, 14 of 15 | hit |
| 3 | screens, iOS | small dismissible banner telling the user the app collects anonymous usage data, with a link to settings | 10 of 10 | mostly a miss: 8 consent walls |
| 4 | flows, iOS | entering an invite code to get access | 5 flows, 14 of 19 | hit |
| 5 | flows, iOS | redeeming a code from account settings with an invalid code error | 5 flows, 15 of 20 | hit; no success state seen |
| 6 | screens, iOS | confirmation that an invite or referral code was accepted | 7 of 7 | partial: 4 on topic |
| 7 | screens, web | account privacy settings page with a toggle to share product usage data | 8 of 8 | hit (7 on topic) |

**Apps (43):**
- **The switch and the notice:** eBay, Realtor.com, Pi, Tesla Robotaxi, Rainbow, Apple Watch, timespent, Kitchen Stories, Atoms, Google Gemini, Brave, KAYAK, Mixpanel, Mistral AI, Airbnb, Revolut, Claude.
- **Consent walls:** Wolt, Subway, Trainline, Too Good To Go, komoot, Skyscanner, SHEIN, Vinted.
- **Code entry and its outcome:** Places, Numo, KOHO, WHOOP, Abode, Apple Podcasts, Ahead, talabat, Afterpay, Co–Star, Wealthsimple, Runna, happn, Gojek.
- **Misses:** Gymshark, Rivian, Photoroom, Uxcel.

### Flows and screens seen

**The switch, in settings** (call 1, iOS flows; call 7, web screens)

| App | Link | Seen | What the seen screens show |
|---|---|---|---|
| eBay | https://mobbin.com/flows/7e90bb24-925d-4fda-96aa-0bd1a9bd3126 | 3 of 3, complete | **1.** A settings row for analytics. **2.** A page that is one long legal paragraph naming the vendor, with one toggle on. **3.** The same page with the toggle off. Nothing is said once it's off. |
| Realtor.com | https://mobbin.com/flows/5e9b90f1-db91-4420-8c42-9738db938200 | 3 of 4 | **1.** A More menu. **2.** A privacy page with two toggles; a sheet for one of them lists only what the person would lose, with opt-out and keep buttons. **3.** A red line at the top saying they've opted out and must relaunch, while both toggles still look on (low-res preview). 1 screen unseen. |
| Pi | https://mobbin.com/flows/3dad1b5c-9e39-4c6b-82c8-9b44355233c4 | 2 of 2, complete | **1.** One account page holding the data-usage checkboxes, download history and delete account. **2.** The same page with the boxes unchecked. No message. |
| Tesla Robotaxi | https://mobbin.com/flows/354590c4-3c65-4fd2-af12-c204323fb633 | 3 of 3, complete | **1.** A profile menu. **2.** A data-sharing page: one purpose line per toggle, plus a line that analytics are anonymous; toggles off. **3.** The same page, toggles on. |
| Rainbow | https://mobbin.com/flows/bb21162e-2151-43b8-b503-d93626a23bb0 | 3 of 3, complete | **1.** Settings. **2.** An analytics toggle, off, whose footnote says the data isn't tied to the account and that, when off, only crash diagnostics are still collected. **3.** The same toggle, on. |
| KAYAK (web) | https://mobbin.com/screens/5b805a6f-36c8-4189-a5a7-0484caaab638 | 1 of 1 | A usage card with a button to see your own usage data. Each sharing toggle has a written On or Off beside it. Delete account is last. |
| Mixpanel (web) | https://mobbin.com/screens/6510ae38-d5e2-4acf-9bd3-0e844aee9bb8 | 1 of 1 | A help-improve toggle with a two-sentence reason, beside request-data and delete-data buttons. |
| Mistral AI (web) | https://mobbin.com/screens/2a4510f6-8e14-4c0a-afbd-a6157293f528 | 1 of 1 | One toggle, with a line on what switching it off does. |
| Airbnb (web) | https://mobbin.com/screens/fb98988d-3bfe-48e3-8c33-0a41db9e4afc | 1 of 1 | Privacy toggles, each with one line and an example of what it means. |
| Pi (web) | https://mobbin.com/screens/7b2d15ac-b887-405a-8d98-147269647954 | 1 of 1 | The same grouping as on iOS: data toggles, download, delete. |
| Revolut (web) | https://mobbin.com/screens/92934ea5-3e8a-43d4-a194-dc9669a9fe49 | 1 of 1 | Privacy toggles described in the first person. |
| Claude (web) | https://mobbin.com/screens/cbdae8ff-ad61-4e7d-8ba6-767a5337c317 | 1 of 1 | Export data beside the help-improve and location-metadata toggles, each with one line. |

**The first-run notice** (call 2, iOS flows; call 3, iOS screens)

| App | Link | Seen | What the seen screens show |
|---|---|---|---|
| Apple Watch | https://mobbin.com/flows/3d1bd4c2-4cae-4cd4-a083-963a05516f30 | 3 of 3, complete | **1.** A setup step: one sentence, a learn-more link, and two equal buttons to share or not. **2–3.** The long explanation, reached only through the link. |
| timespent | https://mobbin.com/flows/893d1d21-b725-4f79-a5b5-aba18973d03e | 3 of 4 | **1.** Settings. **2.** A first-person letter saying what is and isn't collected, and that it's tied only to a device ID shown below. **3.** The ID with a copy button, a "don't send" toggle, and a note that the phone's own setting is separate. 1 screen unseen. |
| Kitchen Stories | https://mobbin.com/flows/d670b5db-f330-4417-8d16-04af024761dd | 3 of 3, complete | **1.** A profile list. **2.** A legal page. **3.** A yes/no question about anonymous data at the very bottom of the imprint. |
| Atoms | https://mobbin.com/flows/deafbf95-6618-4450-a25f-879bb3b7dd0e | 2 of 2, complete | **1.** A profile sheet with a suggestions toggle and delete account. **2.** The privacy policy, in a web view. |
| Google Gemini | https://mobbin.com/flows/b2b2c9b3-9d7a-4536-9a5c-3576b1045fe8 | 3 of 3, complete | **1.** Data and privacy settings. **2.** A privacy page. **3.** A usage-ID page that explains the ID and offers to reset it. |
| Brave | https://mobbin.com/screens/c84d68aa-4a54-4452-a539-fbb6d8a26b19 | 1 of 1 | A first-run card with an inline toggle already on, one line of purpose, where to change it later, a learn-more link and a single Continue. |
| Consent walls (8) | Wolt https://mobbin.com/screens/3998518b-9a78-45b0-8399-c3512f825df2 · Subway https://mobbin.com/screens/7d65648f-63c1-4fe6-9807-26406151cac2 · Trainline https://mobbin.com/screens/dab27b6c-2ca2-419b-8a57-ceaaa52daf15 · Too Good To Go https://mobbin.com/screens/da1dca54-9436-46b5-ac6a-30e5364151a9 · komoot https://mobbin.com/screens/7c4bdcb8-67c5-47e0-8e9a-3a48de280d83 · Skyscanner https://mobbin.com/screens/35395ca3-a4bd-4fe6-8e43-182fa5bfb4ef · SHEIN https://mobbin.com/screens/7563aa00-47f6-40d3-b7e7-b9cbdecd43c1 · Vinted https://mobbin.com/screens/6945face-1d43-4289-8212-02423bf3618c | 8 of 8 | Full screens or modals. One names more than a hundred partners (Trainline). Some pre-tick categories (Subway, SHEIN). Several make accept bigger than reject (Wolt, Trainline, Skyscanner, Vinted). komoot gives accept and refuse equal weight. |
| timespent | https://mobbin.com/screens/cf413274-a6c3-4a46-bb89-b05c65baebc2 | 1 of 1 | The same letter as in call 2. |

**Entering a code, and its errors** (calls 4 and 5, iOS flows)

| App | Link | Seen | What the seen screens show |
|---|---|---|---|
| Places | https://mobbin.com/flows/bf0f3d56-76ea-4605-92ed-9e50cd3afc67 | 2 of 2, complete | **1.** A heading asking whether you have an invite, a line on where invites come from, and enter or skip. **2.** Five boxes, one per character. |
| Numo | https://mobbin.com/flows/c150d0ea-2dae-45a2-8fdd-e5cd22ce7423 | 3 of 5 | **1.** A join-team page with an enter-code button. **2.** Entry, with a picture of the chat message the code arrives in, the code marked. **3.** After joining, a modal asking the person to promise to be active. 2 screens unseen. |
| KOHO | https://mobbin.com/flows/ee6907bf-41bf-466a-92d3-cee3e922a3be | 3 of 3, complete | **1.** A page whose help panel failed to load. **2.** Entry, with an example code as the placeholder and the button disabled. **3.** A code typed, the button enabled. |
| WHOOP | https://mobbin.com/flows/f1c6102e-f9d6-48ed-96c4-5109ae0b3ca9 | 3 of 5 | **1.** A teams page. **2.** Entry with one line of help. **3.** The field turns red with an invalid-code line and no next step. 2 screens unseen. |
| Abode | https://mobbin.com/flows/844af9dc-5327-4704-89f0-4d230768b828 | 3 of 4 | **1.** A group menu. **2.** Entry that names the group the code will join, before the person confirms. **3.** Inside the group. 1 screen unseen. |
| Apple Podcasts | https://mobbin.com/flows/72775750-58e2-4edb-90fc-5c2e095d224a | 3 of 4 | **1.** A redeem row in the account sheet. **2.** Entry, with a camera option. **3.** An alert that the code isn't valid; the code stays in the field behind it. 1 screen unseen. |
| Ahead | https://mobbin.com/flows/f4dd4539-fbda-4191-be3d-c8111ec74c8b | 3 of 4 | **1.** A redeem row in settings. **2.** The system's redeem sheet. **3.** An error banner with a try-another link. 1 screen unseen. |
| talabat | https://mobbin.com/flows/c3c4859e-112f-44c8-8af4-b0bb1aa8a298 | 3 of 4 | **1.** An account list. **2.** A voucher sheet. **3.** An inline red error under the field, a clear button, the code kept and the button disabled. 1 screen unseen. |
| Afterpay | https://mobbin.com/flows/3bb2b3cb-e3ec-4105-a90f-6d9691a4cbdd | 3 of 4 | **1.** Promos. **2.** An empty entry. **3.** An inline not-valid line under the code, which is kept. 1 screen unseen. |
| Co–Star | https://mobbin.com/flows/1d5982f8-e708-4aee-8b33-cad78414edb0 | 3 of 4 | **1.** A redeem row in the premium group in settings. **2.** The system sheet. **3.** An error banner with a try-another link. 1 screen unseen. |

**After a code is accepted** (call 6, iOS screens)

| App | Link | What it shows |
|---|---|---|
| Wealthsimple | https://mobbin.com/screens/78e733d5-c704-4384-b214-fecd3f8c3e81 | A full screen confirming the code was added, and one sentence on what happens next and when. |
| Runna | https://mobbin.com/screens/49c24d61-a870-4481-bbac-f56a0f90d537 | A sheet over the profile confirming a code was added, with the code repeated in large type. |
| happn | https://mobbin.com/screens/5f1b4d98-fad2-4ee3-95e3-ea66b6977b67 | A full screen saying the code is correct. |
| Gojek | https://mobbin.com/screens/e4dcbd55-bf8a-4dfe-a369-c3e1baaa27cf | A sheet confirming the redemption and where to find what it gave, with a button to go there. |
| Misses | Gymshark https://mobbin.com/screens/fecf849f-f58d-4af5-a8eb-df46530ed771 · Rivian https://mobbin.com/screens/8edd2f15-c0fb-4d26-a2c0-ff89c736e7c2 · Photoroom https://mobbin.com/screens/ee769d4d-3008-4456-be09-89d9404b6331 | A refer-a-friend offer, a referrer's rewards page, and an invite-sent toast. |

### Principles

**Where the switch lives and what it says**
1. **[O] The usage switch sits with the person's other data controls**, beside export or download and delete: Pi (iOS and web), Mixpanel, Claude, KAYAK, Atoms. [I] Routable's equivalent is the Profile footer with Download my walks and Delete my walk history (`app/profile.jsx:626–631`).
2. **[O] The better switches say what still happens when they're off.**
   - Rainbow says crash diagnostics are still collected.
   - Mistral says what disabling does.
   - Airbnb gives a line per toggle.

   **[O] None of the switches seen said anything once switched off**, except Realtor.com, whose message contradicted the toggles shown.
   - **Why silence works elsewhere [I]:** in most apps nothing happens on switching off, so saying nothing is true.
   - **Why it can't here [I]:** Routable's D4 does send something, so silence would hide it.

**The first-run notice**

3. **[O] A first-run choice without a wall.**
   - Brave uses one card: on by default, one purpose line, where to change it later, one Continue.
   - Apple Watch asks with two equal buttons and puts the detail behind a link.
   - Eight of the ten screens in call 3 were the opposite: consent walls.

**The tester code**

4. **[O] Show the person the identifier their data is tied to.** timespent shows the device ID with a copy button; Gemini explains its usage ID. [I] For a tester, that identifier is the stored code.
5. **[O] Entering a code from settings is a quiet row**, not a card: Apple Podcasts, Ahead, Co–Star.
6. **[O] Errors appear where the code was typed, and keep it.**
   - talabat and Afterpay show an inline line under the kept code.
   - Apple Podcasts keeps the code behind its alert.
   - Ahead and Co–Star show a banner with a way to try again.
   - WHOOP's red field with no next step is the weakest seen.
7. **[O] The format is taught before any error:**
   - an example in the placeholder (KOHO);
   - a picture of the message the code arrives in (Numo);
   - a line on where invites come from (Places).
8. **[O] Success repeats the code and says what happens next:**
   - the code repeated (Runna);
   - what happens next (Wealthsimple);
   - where it went (Gojek).

   Abode resolves the code to a name before joining, which needs a server check.
9. **[I] Routable's device can check only the code's shape, never whether it's enrolled** (spec lines 245, 298). A success message can therefore only say the code is saved on this device, and it should repeat the code so the tester can check it themselves.
10. **[O] None of the 10 code-entry flows and screens seen showed a CAPTCHA**, which fits D7.
    - **[I] Why a CAPTCHA isn't needed here:** entry never asks a server anything, so there is nothing to guess against.
    - **[I] The cost of guessing a code:** an invented 10-letter code has about one chance in 1.4 × 10¹⁴ of matching an enrolled one, and the gate counts only enrolled codes.

### What it suggests for Routable [H]

- **H-R11-1. Placement.** Put the switch and the code row where someone with no walks can reach them.
  - **Why:** the footer renders only once there is history (`app/profile.jsx:618`). Yet the first-run notice will point to Profile before any walk exists, and a tester re-entering a code may have just lost their storage.
  - **With history:** keep them beside Download and Delete (principle 1).
- **H-R11-2. Design the switch's four states:**
  1. **on;**
  2. **off, last note waiting**, which the client stores as `"stopping"` (`lib/analytics.mjs:357`, so it survives a reload);
  3. **off;**
  4. **not sending from this device** (`:39–45`, `:355`).

  **Rules for the states:**
  - The switch reads off from the tap, so Realtor.com's contradiction can't happen.
  - The D4 sentence appears only in state 2, or before the tap when a note will actually go.
  - Switching back on during state 2 resumes sending, but the views still treat the person as not observed from that day (spec line 231). So the "on" copy can't promise a clean slate.
- **H-R11-3. Never call it anonymous.**
  - **What precedent says:** Tesla Robotaxi, Rainbow, Kitchen Stories and Brave all say anonymous, or that the data isn't tied to you.
  - **Why Routable can't:** Routable's spec says pseudonymous. A custom walk's id can be matched to its stops (spec line 316).
  - **What the notice can say:** that no location, time of day or name is sent, and that Supabase's logs keep IP and time.
- **H-R11-4. A first-run notice that doesn't block.** Decision 12 makes analytics on by default, so there is nothing to accept. What remains is the shape of Brave's card: one purpose line and where to switch it off, with nothing to answer.
  - **The open choice:** whether the switch also appears inline at first run, as Brave's does. That is the designer's choice to test.
- **H-R11-5. The code row.** It is a quiet row, and:
  - shows the stored code once there is one (principle 4);
  - teaches the shape and where the code comes from: ten letters, from the personal link the team sent (principle 7);
  - refuses inline, keeps the typed text and says the stored code is unchanged (spec line 245);
  - repeats the code on success, without "correct" or "verified" (principles 8–9);
  - says the code isn't being sent while analytics is off or the device sends nothing.
- **H-R11-6. Sign-out clears the code** (`lib/analytics.mjs:346`). This is low priority, because testers stay guests (decision 17). If a tester ever has an account, though, the sign-out check is the place to mention it.

### What to reject

- **Walls and pressure:**
  - consent walls, partner counts, and accept made bigger than reject (call 3);
  - an opt-out sheet that lists only losses (Realtor.com).
- **Wording:**
  - "anonymous" (see H-R11-3);
  - a toggle phrased as a negative, where off means sending (timespent's "don't send" switch).
- **Burying it:** the question at the foot of a legal imprint (Kitchen Stories).
- **Around the code:**
  - a guilt prompt after joining (Numo);
  - a claim that the code is correct (happn).
- **Resetting the usage ID (Gemini):** for Routable, it would split one tester into two installs in the gate.

### Gaps

- **Switching off:**
  - no app seen sends a final note when you switch off, or shows a pending-off state;
  - none explains what an opt-out costs the app's own measurement, which is D4's reason.
- **The notice:** none seen is a non-blocking one-line notice at first run. Brave's is a full onboarding card.
- **Code entry:**
  - no success state for a code redeemed from settings (call 5 had none);
  - no code entry for a research pilot or beta specifically; redeem and referral codes are the nearest.

---

## R14: the fix branch's UI, checked against precedent

**What was checked:**
- **The code:** `fix/p0-integrity` at `f66ac51`, read-only.
- **The screenshots:**
  - `fix-pass-3/shots/X1-light-390-{top,end,confirm}.png`;
  - `fix-pass-4/shots/P3-4-after-390-100-{open,end,confirm}.png`, `focus-after-delete-390-100.png`, `K1-after-confirm-390-100.png` and `P3-10-after-desktop.png`;
  - `fix-pass-2/shots/f3-finish-unreachable-390-light.png` and `f9-toast-390-light.png`.

  All are under `/private/tmp/claude-501/s/177148314660/scratchpad/`. The brief named only `fix-pass-4`, but X1 was built in fix pass 3, and the finish and toast shots are from fix pass 2.

### Queries

| # | Tool, platform | Query | Came back | Result |
|---|---|---|---|---|
| 8 | flows, iOS | deleting a saved route from its detail page in a hiking or running app | 5 flows, 14 of 18 | hit |
| 9 | flows, iOS | doing a past activity again from your activity history | 5 flows, 15 of 20 | hit |
| 10 | flows, iOS | deleting a recorded activity from your history | 5 flows, 15 of 16 | hit |
| 11 | screens, iOS | toast confirming something was saved, with a button to view it | 10 of 10 | hit |
| 12 | screens, iOS | snackbar after deleting an item with an undo button | 8 of 8 | hit |
| 13 | screens, iOS | finished workout saved on the phone but waiting to upload because there is no connection | 8 of 8 | partial miss: sync pages, no finish screen |
| 14 | flows, web | deleting a saved trip from its page | 4 flows, 11 of 11 | hit, all complete |
| 15 | flows, iOS | starting a saved route from its detail page | 4 flows, 11 of 18 | hit |

**Apps (40):**
- **Saved and recorded items:** Strava, AllTrails, komoot, Apple Maps, Life Reset, Uber, Nike Training Club, Centr, Grab, Brainly, timespent, Runbuds, Apple Health, Tripadvisor, Expedia, PamPam.
- **Toasts and snackbars:** Etsy, Posh, Jobber, Meetup, Google, Binance, Matter, Gojek, Givingli, Google Maps, Medium, Google Photos, Starbucks, Toggl Track, alias, Instagram, Quo, CVS Health.
- **Saving and sync states:** Garmin Connect, Bevel, Oura, DICK'S Sporting Goods, stoic., Craft.

### Flows and screens seen

**Deleting a saved item from its page** (calls 8 and 14)

| App | Link | Seen | What the seen screens show |
|---|---|---|---|
| Strava | https://mobbin.com/flows/090a19d0-e976-48a0-bcd8-fafe519a8df6 | 2 of 3 | **1.** A route page scrolled to the end: segments with community completion counts, then a plain text delete link as the last thing on the page. **2.** A system sheet saying deleting erases it permanently. 1 screen unseen. |
| Strava | https://mobbin.com/flows/cbf25280-cc42-49e0-afff-0e7e6ff96bf0 | 4 of 4, complete | **1.** Maps with a saved button. **2.** Saved routes, 5 listed. **3.** A route page where Start is one of four equal icons, with the same sheet over it. **4.** The list, now 4, with no message. |
| AllTrails | https://mobbin.com/flows/1fe95fb9-2537-439b-83a4-3e33f4830a9a | 3 of 4 | **1.** A list page with a done-of-total count and a progress bar. **2.** An alert naming everyone the delete affects and saying it can't be undone. **3.** The lists page with a dark "deleted" toast above the tab bar, no Undo. 1 screen unseen. |
| komoot | https://mobbin.com/flows/51ff22a0-38a6-4aaa-97c9-9a3a91f4ab63 | 2 of 2, complete | **1.** A planner card with a red, filled remove button. **2.** The planner after the remove. |
| Apple Maps | https://mobbin.com/flows/ebe5794a-28e8-40e1-b8dd-a82246db5da2 | 3 of 5 | **1.** A guides list. **2.** Select mode with a trash button. **3.** One guide left. No confirm in what was seen; 2 screens unseen. |
| Tripadvisor (web) | https://mobbin.com/flows/53bd5e0c-d940-4520-a9ec-b1b9f57cfd5c | 3 of 3, complete | **1.** A place page marked saved. **2.** The save-to-trip panel. **3.** The trip with an empty state; the place's button back to save. |
| Expedia (web) | https://mobbin.com/flows/3376f00f-87e1-4d62-be1d-8519bcda5874 | 3 of 3, complete | **1.** Delete in the trip's menu. **2.** A dialog to keep or delete. **3.** A toast saying the trip was deleted. |
| PamPam (web) | https://mobbin.com/flows/b23cb202-3868-4b00-94ba-0ede15b69549 | 2 of 2, complete | **1.** Delete in a "..." menu, with no confirm. **2.** The spot gone. |
| Tripadvisor (web) | https://mobbin.com/flows/c10cc673-ab69-4bc4-9f99-14473080e8f8 | 3 of 3, complete | **1.** Delete at the end of the trip's edit modal. **2.** A confirm naming what goes with the trip and saying it can't be got back. **3.** The trips list without it. |

**Doing it again from history, and starting a saved route** (calls 9 and 15)

| App | Link | Seen | What the seen screens show |
|---|---|---|---|
| Life Reset | https://mobbin.com/flows/d1968c85-ffcf-474a-b233-c039865819c4 | 3 of 4 | **1.** Start a new session or open the history. **2.** A month calendar. **3.** A dated record listing what was done, with one primary action: repeat it. 1 screen unseen. |
| Uber | https://mobbin.com/flows/c8c8b75b-d49a-430a-9581-3bc669f3ce74 | 3 of 3, complete | **1.** Home with recent destinations. **2–3.** Past trips, each dated, with a rebook or reserve chip on the row itself. |
| Nike Training Club | https://mobbin.com/flows/2806bdb8-8801-4f20-9caf-0eaef364c2a7 | 3 of 3, complete | **1.** An empty history with a find-a-workout action. **2.** The history with totals. **3.** Dated rows. No repeat action in what was seen. |
| Centr | https://mobbin.com/flows/2aadd8e6-35fd-44c3-a192-e7d8d2e25a2b | 3 of 4 | **1.** A home page with a done-of-total programme count. **2.** An activity calendar. **3.** Rows with checks. 1 screen unseen. |
| Grab | https://mobbin.com/flows/f0887948-ebd5-4130-b1cd-1ab82b94e20b | 3 of 6 | **1.** Dated order rows, each with rate and reorder links. **2.** An empty tab. **3.** A deliveries list. 3 screens unseen. |
| AllTrails | https://mobbin.com/flows/acd73c19-4fdb-4e33-ba33-fbdb38acd71f | 2 of 2, complete | **1.** A recorded activity's page that leads with the route as walked, the trail it's linked to, the person's photos and a recap button. **2.** The trail page, with Download as the primary and Start as the secondary. |
| Strava | https://mobbin.com/flows/8f30d5b9-4812-4354-842a-02119a6a1761 | 2 of 2, complete | **1.** A route page with four equal actions, Start among them. **2.** The record screen with the route loaded. |
| Strava | https://mobbin.com/flows/2bd8d904-e79f-4f54-a04e-eee69e1e7358 | 4 of 10 | **1.** A route card. **2.** Panels on when most people complete the route. **3.** Community completion times and recent activities by named others. **4.** Segments with counts, then delete at the end. 6 screens unseen. |
| Strava | https://mobbin.com/flows/bbfb965c-b239-4d63-b5ec-038a4b5d1214 | 3 of 4 | **1.** The record screen. **2.** A route page with one wide use-this-route bar. **3.** The record screen with the route. 1 screen unseen. |

**Deleting a record from history** (call 10)

| App | Link | Seen | What the seen screens show |
|---|---|---|---|
| Brainly | https://mobbin.com/flows/3f1978aa-48b6-4938-807c-67894f834bfd | 3 of 3, complete | **1.** History rows, each with a menu. **2.** Remove, in red. **3.** The row gone. No confirm and no message. |
| timespent | https://mobbin.com/flows/f668b625-86b6-48f7-8fc8-87723e186a5e | 3 of 3, complete | **1.** A session record with date, time, duration and notes. **2.** The edit form, with delete as red text at the bottom. **3.** The day's list. No confirm seen. |
| Runbuds | https://mobbin.com/flows/e6a3cd49-3ae2-4c63-abce-9b95489c1822 | 3 of 3, complete | **1.** A run card's menu with view, share and delete. **2.** An alert saying it can't be undone. **3.** The list with updated totals, and no toast. |
| AllTrails | https://mobbin.com/flows/e72b35f7-3812-48a3-9bcc-fa0f2e45c28a | 3 of 3, complete | **1.** An activity page whose last item is a red delete link, above a sticky bar with Resume (primary) and Finish. **2.** An alert saying it erases the activity permanently. **3.** Back on the map with Start. |
| Apple Health | https://mobbin.com/flows/33718491-d419-47aa-b464-d692849f701c | 3 of 4 | **1.** Recorded data with Edit. **2.** A red delete on a row, plus delete all. **3.** No data. 1 screen unseen. |

**After a save** (call 11, iOS screens; all 10 seen)
- **Etsy** https://mobbin.com/screens/b53410bc-c9a5-4706-9c26-5b41e600a2f2: a banner naming where it was saved, with the item visible below.
- **Posh** https://mobbin.com/screens/ea969632-0fb4-4e09-b9ec-5d049dc07245: a success toast that names what was created.
- **Jobber** https://mobbin.com/screens/c45a3e14-b3a5-441d-a2b1-2534c437a7c4: a snackbar on the saved item's own page.
- **Meetup** https://mobbin.com/screens/9d3b8ee2-a20a-4ebb-99ca-b8c04eff8300: a pill over the item.
- **Google** https://mobbin.com/screens/9317f962-7cb3-410d-9a30-1fd94a6cf2d3: "saved", with an add-to-collection action.
- **Binance** https://mobbin.com/screens/001e2500-9c0e-4a7c-831c-95bca0ff6840: a centred HUD.
- **Matter** https://mobbin.com/screens/f687734e-8071-4afc-9402-e3ce35d16687: a full screen with three follow-ups.
- **Gojek** https://mobbin.com/screens/d943b320-4c93-491a-942e-73de6f413aba: a pill plus a celebration sheet.
- **Givingli** https://mobbin.com/screens/bb7cf519-de05-4792-9033-2c68b20687a9: confetti and an emissions statistic.
- **Google Maps** https://mobbin.com/screens/fda2fbca-ff6c-49ae-b5ef-a176e3585b1a: a message saying what the finished download means for you.

**After a delete, with Undo** (call 12, iOS screens; all 8 seen)
- Medium https://mobbin.com/screens/ed637f28-2d0d-40a6-bb79-b7fe7d8505e8
- Google Photos https://mobbin.com/screens/271108af-b336-489e-bac3-7b4639152cb4
- Starbucks https://mobbin.com/screens/61b33ba0-e230-45fe-aa76-00f98047abe4
- **Toggl Track** https://mobbin.com/screens/b5ffeb05-0af2-4644-b2d3-0f9c210bd8ee: this one is on a history list.
- alias https://mobbin.com/screens/5baf82cd-3ee5-4ef4-8b4e-58d4b9128758
- Instagram https://mobbin.com/screens/4d80c6a4-714c-4190-bd1e-69f1e8d070ac
- Quo https://mobbin.com/screens/28233f22-360a-456d-9973-ef2942fdf2fa
- CVS Health https://mobbin.com/screens/f8dca081-488d-4e7c-b79f-9f9281222c3a

In all eight, the item went with no confirm, and the message offered Undo.

**Saving and sync states** (call 13, iOS screens; all 8 seen)
- **Garmin Connect** https://mobbin.com/screens/276e8529-6666-4c64-af83-107313029a26: on its way, with when it will appear (after the watch syncs).
- **Bevel** https://mobbin.com/screens/29eb15ea-829a-4785-8d20-076e09a75d60: a warning that leaving will discard the workout.
- **Bevel** https://mobbin.com/screens/34314695-c7d4-4a85-88b8-30b464c8ff07: a sync sheet.
- **Oura** https://mobbin.com/screens/82896149-8f32-45cc-8ec3-952e87c3f801 and https://mobbin.com/screens/cef9fd57-d389-431f-986b-3b4623357459: a saving spinner over the stats.
- **DICK'S Sporting Goods** https://mobbin.com/screens/b1f93b3f-a98e-4f3f-ab5d-0ce8d984f891: last sync time, and a steps-of-goal count.
- **stoic.** https://mobbin.com/screens/9897c226-0dd6-4165-8ab5-04912fcefa20: a sync status page.
- **Craft** https://mobbin.com/screens/209d65ed-3bb0-4e91-a13a-7cae838be9a1: diagnostics.

### The fix branch against precedent

**1. A saved walk: Start walk leads its bar (X1)**
- **Routable now:** the sticky bar holds Modify and Start walk, Start walk filled (`X1-light-390-top`; `app/plan-detail.jsx:488–507`).
- **Common practice:**
  - [O] Strava puts Start as one of four equal icons (cbf25280, 8f30d5b9), but also has one wide use-this-route bar (bbfb965c).
  - [O] On AllTrails' trail page, Download is the primary and Start the secondary (acd73c19).
- **Verdict:** a single primary is common; Strava's equal row is the outlier.
- **Justified?** Yes. The north star is a second walk started, and DESIGN.md names Start walk as the primary action.

**2. Delete at the end of the page (X1)**
- **Routable now:** "Delete walk" comes after "How a walk works" (`X1-light-390-end`; `:465–467`).
- **Common practice:**
  - [O] Strava's delete link is the last thing on the route page (090a19d0).
  - [O] AllTrails' red delete is the last item, above a sticky bar (e72b35f7).
  - [O] Tripadvisor's delete sits at the end of the edit modal (c10cc673).
- **Verdict:** matches.
- **Justified?** Yes. This is the first precedent evidence for Op 28's "familiar pattern" call, which was made from memory.

**3. The confirm**
- **Routable now:** an inline `alertdialog` saying "Delete this walk? This can't be undone.", with Cancel focused and a red, filled Delete (`X1-light-390-confirm`, `K1-after-confirm-390-100`, `P3-10-after-desktop`; `:134–146`).
- **Common practice:**
  - [O] A modal alert or sheet that says it's permanent (Strava, AllTrails e72b35f7, Runbuds e6a3cd49), or a dialog (Tripadvisor, Expedia 3376f00f).
  - [O] Confirms name what goes: Tripadvisor names the items and notes; AllTrails names everyone affected (1fe95fb9).
- **Verdict:** it differs in two ways.
  - **Inline, not modal.** While confirming, the red Delete sits just above the filled Start walk, with no scrim between them (K1 and P3-10 screenshots).
  - **It names nothing beyond "this walk".**
- **Justified?** The inline form, yes: it keeps the page, and focus starts on Cancel. Watch for mis-taps in testing. Naming nothing, no: see b.

**4. A past walk: Modify, with "Walk it again" as the main action (P3-4)**
- **Routable now:** `P3-4-after-390-100-open`; `:506`.
- **Common practice:**
  - [O] Uber: rebook on each past trip (c8c8b75b).
  - [O] Grab: reorder on each order (f0887948).
  - [O] Life Reset: repeat this session is the dated record's one primary (d1968c85).
  - [O] Nike Training Club shows records with no repeat action (2806bdb8).
- **Verdict:** matches.
- **Justified?** Yes. DESIGN.md:82 says "The primary action is 'Start walk'"; "Walk it again" is a justified exception that DESIGN.md should record.

**5. What a past walk's page shows**
- **Routable now:** the template header, with no date of the walk (P3-4 shots; `:328–345`). Only logged walks get a dated summary (`:156–165`).
- **Common practice:** [O] a record leads with what was done:
  - AllTrails: the route as walked, the person's photos (acd73c19);
  - Life Reset: the date and what was done (d1968c85);
  - timespent: date, time, duration and notes (f668b625);
  - Uber and Grab rows carry the date.
- **Verdict:** differs.
- **Justified?** No: see a.

**6. "Remove from your history", quiet at the end**
- **Routable now:** outlined red text at the end of the page (`P3-4-after-390-100-end`).
- **Common practice:**
  - [O] AllTrails: the last item (e72b35f7);
  - [O] timespent: at the foot of the edit form (f668b625);
  - [O] Runbuds: in a menu (e6a3cd49);
  - [O] Brainly: in a popover (3f1978aa).
- **Verdict:** matches.
- **Justified?** Yes.

**7. After a delete**
- **Routable now:**
  - no message;
  - the Map list, with focus on "Find a walk" (`focus-after-delete-390-100`; `app/page.jsx:1451–1455`, `1478–1481`);
  - a walk removed from Profile doesn't go back to Profile (`:1404`, `:2092`).
- **Common practice:**
  - [O] Back on the parent list, with a short message: AllTrails' toast (1fe95fb9), Expedia (3376f00f).
  - [O] The parent list with no message: Strava cbf25280, Runbuds, Tripadvisor c10cc673. AllTrails e72b35f7 returns to the map.
  - [O] A snackbar with Undo: Toggl Track on a history list, and seven others.
- **Verdict:** differs on where the person lands. Practice on the message is split.
- **Justified?** No. The landing is not justified. A message is justified [I]: see the competing explanation below.

**8. Saving states on the finish card**
- **Routable now:** six states (`app/walk-moments.jsx:184–191`). The `f3` shot predates the word "yet" now in the failed line.
- **Common practice:**
  - [O] Garmin says when the activity will appear (276e8529).
  - [O] Oura shows a spinner (82896149).
  - [O] Bevel warns that leaving loses the workout (29eb15ea): reject.
- **Verdict:** better than anything seen. No finish screen seen says the walk is kept here and goes up later.
- **Justified?** Yes, but three nouns name the same thing [I]:
  - "this browser" (`:185`; `app/profile.jsx:531`);
  - "this phone" (`app/walk-moments.jsx:188–190`);
  - "this device … your other phones" (`app/page.jsx:1873`).

  On a desktop, "Saved on this phone" is false. DESIGN.md:83 gives the reason to fix it: one name for one thing.

**9. After a save**
- **Routable now:** an inline "Walk saved." on the walk's page (`app/page.jsx:1890`, `2108`).
- **Common practice:** [O] the person stays on the item, with a short confirmation: Jobber, Meetup, Etsy.
- **Verdict:** matches.
- **Justified?** Yes.

**10. The toasts: Arrived (Undo), Edits discarded, Walk ended (Resume)**
- **Routable now:**
  - a dark pill at the top, clear of the notch through `--top-safe`;
  - `role=status`;
  - stays 5 s, holds while hovered or focused, and leaves in 150 ms;
  - (`app/walk-moments.jsx:264–277`; `app/styles.css:1664–1667`).
- **Common practice:**
  - [O] A toast at the top (Etsy, Meetup, Medium, Posh) and one at the bottom above the tab bar (Jobber, AllTrails, Starbucks, Quo, Google) are both common.
  - [O] An action inside the toast is common (call 12).
- **Verdict:** matches.
- **Justified?** Yes. [P] One check: on touch there is no hover, and focus needs a screen reader. So a 5 s toast whose action exists nowhere else can fall foul of WCAG 2.2.1 (Timing Adjustable).
  - **Walk ended:** its Resume also sits in the bar (`f9-toast-390-light`), so it's covered.
  - **Arrived:** QA should check whether its Undo has another way.

#### Findings

**a. The past walk's page and confirm don't say which walk.** [I] (rows 3 and 5)
- **Removal is per walk taken.** `deleteSelectedActivity` removes one completion (`app/page.jsx:1445–1450`).
- **The page can't identify it.** Neither the page nor the confirm says which completion it is.
- **When it matters:** someone who walked Esplanade Sunset Loop twice, which the north star counts as success, can't tell which walk "Remove this walk from your history?" means.

**b. Confirms that name what goes.** [I] Precedent confirms name what goes and who else is affected.
- **A logged walk's delete** takes its photos and shares (decision 10). Its confirm should say so when it has them.
- **A saved walk's delete** keeps the walks taken on it (P3-1, `9362d24`). Saying so would answer the fear that history goes with it.

**c. Where a delete lands.** [I]
- **The competing explanation:** in Strava, Runbuds and Tripadvisor, silence works because the person watches the parent list lose the item.
- **Why it fails here:** Routable lands on a different list, the catalogue, where the removed walk's absence isn't visible. So silence there tells them nothing. Return to where the walk was opened, and say in one line that it's done.
- **The existing toast doesn't fit:** `ArrivalToast` always renders an action button (`app/walk-moments.jsx:264`, `276`). The inline `role=status` line used after a save (`app/page.jsx:2108`) is the pattern Routable already has.

**d. "Modify" on a past walk.** [I] On a record page, it may read as "edit this record", as timespent's edit does (f668b625). In Routable it creates a new walk from the template (`onFork([])`, `app/plan-detail.jsx:498`). This needs a tester check.

**e. "Get directions" on a past walk starts the walk.** [I, not run]
- **What happens:** with a past walk open, "Get directions to <first stop>" calls `advance()`, which starts the walk, the same as "Walk it again" (`app/page.jsx:2114–2119`, `1484–1537`). On a saved walk, the same button opens directions.
- **Not from the fix branch:** the behaviour dates from `5e3429f` (29 Nov). It's in the P3-4 journey, though, and should be confirmed in the app.

**f. DESIGN.md versus the confirm.** [O]+[I]
- **The rule:** DESIGN.md:78 says headings are never questions.
- **Practice:** every confirm seen asks one, including Strava, AllTrails, Runbuds, Tripadvisor and Expedia.
- **The rule's own reason:** a question makes you stop and answer. In a confirm, that is the point.
- **The fix:** DESIGN.md should say whether confirms are an exception. This is the designer's call.

**g. Logged walks put Delete in the same footer group as Modify, with no main action** (`app/plan-detail.jsx:459–462`, `488`). [I, from code; no screenshot] It's worth one look against X1's pattern.

### What it suggests for Routable [H]

- **H-R14-1. Lead the past walk with the record.** The page says when it was walked (date; the time of day isn't needed), and the removal confirm names that date.
- **H-R14-2. Every delete confirm names its scope:**
  - what goes: photos and shares;
  - what stays: the walks taken on a saved walk.
- **H-R14-3. After a delete, go back to where the walk was opened, with one `role=status` line saying what was removed.** For a walk from Profile, that is Profile's Activity, with focus on the line.
- **H-R14-4. One noun for where a walk is kept, across every saving line.** Which noun is the designer's choice.
- **H-R14-5. Label Modify on a past walk by its outcome**, if testers read it as editing history.

### What to reject

- **Counting against a total:** done-of-total counts and progress bars (AllTrails list, Centr, DICK'S Sporting Goods).
- **Popularity and other people's activity on a walk's page** (Strava 2bd8d904).
- **Celebrations after a save:** confetti, statistics, full-screen success (Givingli, Gojek, Matter).
- **Loss warnings on a finish screen** (Bevel).
- **Undo in place of the confirm,** unless the user changes decision 10 (see the decision list above).

### Gaps

- **Undo:** no fitness or walking app was seen using Undo for a recorded activity. Toggl Track is the only history record with Undo.
- **Offline finish:** no finish screen was seen in a kept-here, goes-up-later state (call 13).
- **Several AllTrails and Strava flows are partial:**
  - 2bd8d904: 6 of 10 screens unseen;
  - Grab: 3 of 6 unseen.
- **An AllTrails link this run can't use:** the Mobbin usage audit cites an AllTrails "Deleting an activity" flow (`3ce9fcd6…`). That flow didn't come back in any call here, so it isn't linked.

---

## R12: sparse areas

### Routable today (from code, not run)

**When no curated walk starts near the chosen start, `BuildFromHere` (`app/route-list.jsx:248–268`):**
1. **Names the place:** "Routable doesn't have a walk near {place} yet."
2. **Offers intent chips** that run a bounded, opt-in Google Places search of about 650 m. The result is labelled "Not a Routable walk", with a line saying hours and paths aren't checked (`app/page.jsx:557–570`).
3. **When too few places are found,** says "Not enough places nearby to make a walk." and links to Google Maps.
4. **Ends with** "Or one of the walks people like most:", listing title and area, with no distance from the start.

**When the list has walks:** the offer appears only when it has none (`app/route-list.jsx:199–222`).

**Search and filters:**
- **A search with no match** says "No walks match …", offers Clear search, then lists suggestions under "Popular walks instead" (`:335–347`).
- **Filters with no match** say "No walks match these filters." and offer Clear filters (`:348–349`).

The same strings are on main.

### Queries

| # | Tool, platform | Query | Came back | Result |
|---|---|---|---|---|
| 16 | flows, iOS | searching a map area that has no results and widening the search | 5 flows, 14 of 17 | partial: map-search mechanics, one empty state |
| 17 | screens, iOS | empty state when there are no results nearby, offering to expand the distance or look in a nearby area | 12 of 12 | hit |
| 18 | screens, iOS | we are not in your area yet, honest coverage message with a way to ask for your area | 10 of 10 | hit (9 on topic) |
| 19 | screens, iOS | search results with only a few matches, followed by a labelled section of results just outside the search area | 10 of 10 | miss |
| 20 | screens, iOS | no exact matches message with suggestions from nearby areas listed below it, travel or outdoors app | 10 of 10 | partial: Vrbo and Swarm useful |
| 21 | screens, iOS | location finder showing the nearest location with its distance when there is none close by | 10 of 10 | partial: distances, no empty message |
| 22 | flows, web | map and list search page where the visible map area has no results, then moving the map to find some | 4 flows, 10 of 12 | mostly a miss: one useful pattern |

**Apps on topic (39):**
- **Searching an area:** Turo, Nike, Redfin, Realtor.com, DoorDash.
- **Empty results:** Thrive Market, Google Drive, Rodeo, talabat, Fixtured, Tabby, Subway, OpenTable, Warby Parker, OpenPhone, Meetup.
- **Coverage:** Vivid, CHOPT, Airbnb, Glovo, MyDyson, World App, Chipotle, HelloFresh, Setel.
- **No match, and widening:** Vrbo, Swarm, Panera Bread, Ulta Beauty, Google Maps, TheFork, Satispay.
- **Nearest location:** Under Armour, Superpower, Crate & Barrel, DICK'S Sporting Goods, Everyday Rewards, Walmart.
- **Desktop:** KAYAK.

The 12 off-topic apps are listed under Misses.

### Flows and screens seen

**Searching an area** (call 16, iOS flows; call 22, web flows)

| App | Link | Seen | What the seen screens show |
|---|---|---|---|
| Turo | https://mobbin.com/flows/219e227c-8694-475e-9fbb-aa5a2c3eb243 | 3 of 3, complete | **1.** A Boston map with a search-this-area button, and a sheet saying the cars listed are in and around Boston. **2.** Loading. **3.** The smaller area's two results. |
| Nike | https://mobbin.com/flows/fdc8c411-b379-4572-a7af-402dc6f750dd | 3 of 4 | **1.** A nearby-stores map. **2.** Searching a typed city. **3.** Pins. 1 screen unseen. |
| Redfin | https://mobbin.com/flows/efa16286-f3c7-42bb-b74e-593124523e1e | 3 of 3, complete | **1.** Many results. **2.** A hand-drawn boundary. **3.** The results inside it, with Save search. |
| Realtor.com | https://mobbin.com/flows/d489230f-f626-4a7b-b1ac-eb866660e6f7 | 3 of 5 | **1.** A map zoomed out to another continent, with a small no-results pill and nothing else: no reason, no way on. **2.** A draw-to-search prompt. **3.** Results with a listing card. 2 screens unseen. |
| DoorDash | https://mobbin.com/flows/028c7d51-1947-4cf2-992b-acffd582a809 | 2 of 2, complete | **1.** A map with a search-this-area pill. **2.** New pins after the search. |
| KAYAK (web) | https://mobbin.com/flows/978b778e-566d-4a33-ae4b-85c107c26aef | 2 of 2, complete | **1.** A desktop list beside the map. **2.** After zooming in, a new map-area filter chip with an ×, and a smaller count. The map's limit becomes a visible, removable filter. |
| Airbnb (web) | https://mobbin.com/flows/6e27516b-8baa-4867-931f-81e37dfa7f0c | 2 of 2, complete | **1.** A desktop list beside the map. **2.** The map at full width, with show-list. No empty state. |
| Airbnb (web) | https://mobbin.com/flows/50e848a9-85f1-45db-8c48-66e6f82eb695 | 3 of 4 | **1.** A listing's map with a shaded circle and a line that the exact location comes after booking. **2.** Searching cafés on that map. **3.** A café card. 1 screen unseen. Not an empty state; an example of stating a limit. |

**Nothing here, and widening** (calls 17 and 20, iOS screens)

| App | Link | What it shows |
|---|---|---|
| Nike | https://mobbin.com/screens/ae98b830-bfb4-4bb6-99a1-eb12e0ddb99d | No stores found, naming the radius searched (50 km). No next step. |
| Warby Parker | https://mobbin.com/screens/abab1c91-96cf-4fe3-bff9-b53fc2d936e8 | None within 50 miles, with a suggestion to search another area; the search field and current-location option sit just above. |
| OpenTable | https://mobbin.com/screens/3f19a983-fff1-4867-9bd3-ab0d8cc77d1f | No restaurants found near a named town; try other parameters; a Map button. |
| Meetup | https://mobbin.com/screens/b010f489-55f3-44c2-ae25-33727141ae17 | A card on the map: nothing found; widen the map, or see the list. Also a search-this-area button. |
| Vrbo | https://mobbin.com/screens/e81c55eb-fd17-4a4c-9541-c649f264fcfd | **The nearly-empty case.** After the last result: no more for this search, then two ways to widen (change dates, or search nearby on the map). |
| Swarm | https://mobbin.com/screens/db6d909f-a077-4f7b-889e-cf7612451321 | Nothing matching; search more generally or widen the area; then add a new place yourself. |
| Google Drive | https://mobbin.com/screens/f9f86637-40e2-4126-a850-5106dc9cf02a | Active filters shown as chips with clear-all; nothing matching; a Clear filters button. |
| Tabby | https://mobbin.com/screens/4d0b4ce7-7950-4404-8f2f-e0ecd470b3ab | A filter chip showing 1 active; nothing matches the current filters; reset filters. |
| Subway | https://mobbin.com/screens/4f14de72-1aaf-4464-9692-3d99ab7c6d61 | No stores match the filters; try removing some. No button. |
| talabat | https://mobbin.com/screens/b2632831-b309-4156-bb83-8ec9e600be05 · https://mobbin.com/screens/a0c8879f-e287-4f37-944e-f55893a545a1 | No results for the query; check spelling or the applied filters. |
| Thrive Market | https://mobbin.com/screens/3e1f6d8b-6214-4eaf-9610-74802b1d606c · https://mobbin.com/screens/eb66bb56-f139-42a8-bb41-fda05ffa6c99 | No results, then a recommended row carrying star ratings and review counts. |
| Fixtured | https://mobbin.com/screens/b2e8f32f-45fe-4cb4-989f-d952cf255b40 | No results; try another term, or request what's missing (a Request button). |
| Panera Bread | https://mobbin.com/screens/71b8d787-e5ce-41a3-a78b-bbefea0dd8cd | A zoomed-out map with search-this-area; none in this area. No next step. |
| Ulta Beauty | https://mobbin.com/screens/64fd8d8a-b05f-4d34-94a4-cd8a15698d13 | Search-this-area; a note that services vary by location; no stores in this area. |
| Google Maps | https://mobbin.com/screens/aec57cb0-8e96-4e2d-8981-29f9c7a0120a | Filter chips; no results, adjust the filters. Meanwhile the map above still shows two hotels marked recently viewed. |
| TheFork | https://mobbin.com/screens/6346f12b-d187-4a54-b630-091e892a2793 | A filter count and clear-all; an exclamatory no-results line; start a new search. |
| Rodeo, OpenPhone, Satispay | https://mobbin.com/screens/a9e8425e-786f-4d05-9685-c6ac6638a781 · https://mobbin.com/screens/fb8f09cf-8acb-4292-808f-874cddaa6fa7 · https://mobbin.com/screens/656842a8-1f56-4ad9-b375-88eaed19175e · https://mobbin.com/screens/052a233c-8aa8-4385-bae5-b901b0394a9c | No results with no way on; OpenPhone shows place suggestions above; Satispay offers categories. |

**Being honest about coverage** (call 18, iOS screens)

| App | Link | What it shows |
|---|---|---|
| CHOPT | https://mobbin.com/screens/f922de7c-4af5-4343-8b5c-9c307def1161 | A sheet: no delivery to this address, "yet". The alternative that works now (pickup) is the primary button. |
| Glovo | https://mobbin.com/screens/18adc1d5-8454-4280-af3f-a10e4d49028f | A map callout: outside the delivery area, "not yet"; below, a search field. |
| Chipotle | https://mobbin.com/screens/1533443c-fcae-434e-972d-b74394344db2 | A map of Allston and Brighton; can't deliver to a named ZIP; try another address. |
| Setel | https://mobbin.com/screens/abb1bcc3-1e3e-4cfe-a523-a32871f760f1 | An inline red line: the pinned spot is outside coverage, with a link to check it; Continue disabled. |
| MyDyson | https://mobbin.com/screens/4162623c-1cdb-4970-8d46-35b84a6a84e2 | A line saying it's checking whether the place is served. |
| Airbnb | https://mobbin.com/screens/d9c33adb-66aa-4c43-a071-5736792ce7ea | None near a named city; sign up to be told; Notify me. |
| World App | https://mobbin.com/screens/f503b65f-809f-414f-98b2-bcf3361a9eb4 | Not in a named country; working on it; Notify me. |
| Vivid | https://mobbin.com/screens/f261fc05-8b8c-4956-b5f3-80217275a9eb | Not available in a named country; a name and email form, with an unticked marketing box; Notify me. |
| HelloFresh | https://mobbin.com/screens/25613948-0b65-4265-b0ad-7dd9368ad262 | Asks for a ZIP code before anything else, to check coverage. |

**Distance on what's offered** (call 21, iOS screens)

| App | Link | What it shows |
|---|---|---|
| Crate & Barrel | https://mobbin.com/screens/8db610b7-81fe-4469-a070-0f15df430a4b | The heading names the reference point ("nearest" a ZIP), which stays true at any distance. The results are about 8,700 miles away. |
| Under Armour | https://mobbin.com/screens/c685141d-baa9-4340-b2cb-ad26a27d9d70 | A "nearby" heading over stores 16 to 45 miles away. |
| DICK'S Sporting Goods | https://mobbin.com/screens/b0401b6e-ed06-4b44-b74c-db48d757cf36 | A "nearby" heading over 10 to 35 miles. |
| Warby Parker | https://mobbin.com/screens/54dd414b-0bde-4626-b95a-1b4faa9b4e27 | "Closest" locations about 8,700 miles away, sorted by distance with no cap. Probably an artefact of where the screens were captured. |
| Nike, Subway, Ulta Beauty, Everyday Rewards, Walmart, Superpower | https://mobbin.com/screens/fc2988a4-0fd6-47ef-9ef5-76bb384fd019 · https://mobbin.com/screens/0898102d-64a6-44cf-8f99-cd9d5010fbd8 · https://mobbin.com/screens/ff46a067-c517-4d6e-ba0f-08b9d8b3deff · https://mobbin.com/screens/4652bb6d-5ae4-4e0f-a5b9-7419b5ba704e · https://mobbin.com/screens/3eef4e1f-a470-4490-9e96-b3a0e6d6f0ba · https://mobbin.com/screens/62ea5afc-a8fe-470a-97cd-31274b8ada73 | A distance on every result, often with hours or open now. |

### Principles

**Saying what's there**
1. **[O] Name the place and the limit.**
   - OpenTable names the town; Chipotle names the ZIP.
   - Nike and Warby Parker name the radius.
   - Turo says the listed cars are in and around Boston.
   - Realtor.com's bare no-results pill, which names nothing, is the weakest seen.

   [I] Routable's BuildFromHere line already names the place and says "yet", as CHOPT and Glovo do. It matches.
2. **[O] Give a way on that works now, and make it the primary when it exists.**
   - CHOPT puts pickup first.
   - Swarm lets you add the missing place.
   - Vrbo gives two ways to widen.

   [I] Routable's build-from-here chips, and its handover to Google Maps when there are too few places, are this pattern. The "Not a Routable walk" label states the limit the way Airbnb's approximate-location line does.

**Widening**

3. **[O] Widening is something the person does, and it can be seen and undone:**
   - search this area (Meetup, DoorDash, Turo, Panera Bread, Ulta Beauty);
   - KAYAK's map-area chip, with an ×.

   [I] In Routable, each build-from-here run is a billed Places search. Precedent supports keeping it a tap, never something that fires when the map moves.
4. **[O] A short list says it's the end, and offers to widen** (Vrbo). [I] Routable offers build-from-here only for an empty list. A list with one weak walk hides the offer.
5. **[O] Filter-empty states show the active filters and offer to clear them** (Google Drive, Tabby, talabat). [I] Routable's "No walks match these filters." with Clear filters matches.

**What's offered from further away**

6. **[O] Anything offered from further away carries its distance** (every store locator in call 21).
   - A heading that names the reference point stays true at any distance (Crate & Barrel).
   - "Nearby" over results 16–45 miles away reads false (Under Armour, DICK'S Sporting Goods).
   - Sorting with no cap produces absurd suggestions (Warby Parker, Crate & Barrel).

   [I] Routable's fallback lists title and area only, with no distance from the start.
7. **[O] Empty states are often filled with popularity signals**, such as ratings and review counts (Thrive Market), trending rankings (SHEIN, call 19) and "popular" rows (Givingli). This is why "Popular walks instead" feels natural.
   - [I] Those apps have real volume behind the signal. Routable's counts one completion by anyone, can be forged (R1.1), and has so far come only from development traffic (R11 row, H4).
   - [I] "Like most" also claims a preference that completions don't measure.

**Asking for coverage**

8. **[O] Coverage requests exist:** a Request button (Fixtured), and Notify me (Airbnb, World App, Vivid).
   - [I] Notify me implies a channel. Routable's guests have no email, and DESIGN.md allows no default notifications.
   - [I] A request carries a place. That collides with the analytics spec's never-collected list, "the place a person is at" (line 315), unless it is a separate, explicit request that sends only the area the person names.

### What it suggests for Routable [H]

- **H-R12-1. The fallback names the closest curated walks and how far they are from the chosen start**, under a heading that stays true at any distance. For Boston, travel time by T or on foot matters more than miles.
  - **No billed call:** compute it on the device from catalogue coordinates.
  - **Replaces:** "walks people like most".
- **H-R12-2. Take popularity out of the empty states and the Map key until the count is real.** A real count needs R1.1 fixed and test traffic excluded. Even then, say "finished", never "like".
- **H-R12-3. When one or two walks start near the chosen place, end the list with the build-from-here offer** (Vrbo's pattern).
- **H-R12-4. If a coverage request is built, it is a separate, explicit tap** that sends only the area the person picked, says so on the button, promises no notification, and stays out of analytics. (This needs the user: see the decision list above.)
- **H-R12-5. Desktop.** If the list is ever limited to the map's view, show that limit as a removable chip (KAYAK).

### What to reject

- **Popularity in empty states:** popularity rows, ratings and "trending" lists (Thrive Market, SHEIN, Givingli).
- **False or useless distance labels:**
  - "nearby" for anything that isn't;
  - distance lists with no cap.
- **Empty states that go nowhere or shout:**
  - dead ends: Nike's radius line, Realtor.com's pill, Panera Bread;
  - exclamatory tone (TheFork, and Meetup's card).
- **Promises and gates:**
  - Notify me without a channel the person has chosen;
  - asking for a location before showing anything (HelloFresh's ZIP gate). Routable already works without one.

### Gaps

- **The closest precedent didn't come back.** No walking, tour or outdoor app returned a sparse-catalogue state; AllTrails and komoot never appeared for these queries.
- **One combined view wasn't found:** no screen pairs "none near you" with "the nearest is X away".
- **No coverage request was seen past its first screen.**
- **The web search (call 22) found no empty map area on desktop.**

---

## Misses

| Call | Looked for | What came back instead |
|---|---|---|
| 3 | a small dismissible analytics banner | 8 consent walls (Wolt, Subway, Trainline, Too Good To Go, komoot, Skyscanner, SHEIN, Vinted), Brave's first-run card (useful) and a repeat of timespent |
| 6 | a code accepted | 3 off topic: Gymshark (a refer offer), Rivian (a referrer's rewards), Photoroom (invite sent) |
| 7 | web usage-data settings | Uxcel https://mobbin.com/screens/fd8be349-828d-496e-ac2f-9af11aaae1e4 (team account toggles) |
| 13 | a finish screen saved on the phone, waiting to upload | sync and status pages (Garmin Connect, Bevel ×2, Oura ×2, DICK'S Sporting Goods, stoic., Craft) |
| 16 | a map area with no results | map-search mechanics; one no-results pill (Realtor.com) |
| 19 | a short list followed by a labelled outside-the-area section | 10 general search pages: Shelf https://mobbin.com/screens/0732d1f4-f61a-4ea0-b84e-6be1f8a48f63, Apple Wallet https://mobbin.com/screens/737a8e67-a695-4a54-be38-67bd65bf84f5, SoundCloud https://mobbin.com/screens/26173522-a2ee-4b3f-acd7-3384ef23dbc4, The Atlantic https://mobbin.com/screens/7eadbdbc-2f15-46e4-b3c7-f9affc8505b3, Mindvalley https://mobbin.com/screens/094e4688-683a-4f12-b19f-f4ea8910c590, SHEIN https://mobbin.com/screens/d9ce664e-ce16-4cbe-94e7-7829c4d49b1f, Givingli https://mobbin.com/screens/af2aa6db-4042-441f-993b-8d7e12da1708, Yazio https://mobbin.com/screens/59cde29e-2212-4ea8-9aad-66d3eb2ed794, Apple Health https://mobbin.com/screens/cd8919aa-c470-48b8-8716-54343395eab2, Believe https://mobbin.com/screens/d246b084-b192-4685-96b3-e6f14f9c17c1 |
| 18 | coverage honesty | Substack https://mobbin.com/screens/ee8b5500-113a-41bf-bf5f-2fc2c7cc9ff1 (a subscriber threshold, not coverage) |
| 20 | suggestions from nearby areas | plain no-results states; Vrbo and Swarm were useful |
| 21 | "none near you" plus the nearest one | store lists with distances, none with an empty message |
| 22 | an empty map area on desktop | Airbnb's list and map toggle, Mobbin's own browse pages https://mobbin.com/flows/232cf3c3-23b6-4f70-ab7c-dcf0fadf57cc (3 of 4), KAYAK's map-area chip (useful), Airbnb's approximate location |

## Where the plan, the code or this research may be wrong

**The plan and the earlier calls**
- **Op 28 accepted Delete-at-the-end from memory.** It was right: Strava and AllTrails put it there (R14 row 2).
- **Super Plan line 76 asks for a private coverage signal "after an explicit request".** As an analytics event, that collides with the spec's never-collected list. The two documents need reconciling before R12 builds it.
- **The spec's D4 copy rule is incomplete.** It mandates the one-last-note sentence, but the client sends no note when analytics isn't enabled on the device (`lib/analytics.mjs:355`).

**DESIGN.md**
- **"Never questions" for headings.** It conflicts with every confirm seen. Its own reasoning, that a question makes you stop and answer, argues for questions in confirms.
- **"The primary action is 'Start walk'".** P3-4's "Walk it again" is a good exception that should be written down.

**This research**
- **The undated past walk page** is inferred from code and the top and end screenshots. Middle screens weren't checked, and the app wasn't run.
- **Undo versus confirm.** The Undo examples are mostly lightweight items such as comments, notifications and saves. The fitness apps that delete recorded activities (Runbuds, AllTrails, Strava) confirm first. Precedent therefore supports keeping Routable's confirm for walks with photos.
- **R12 evidence is mostly retail and delivery.** It transfers on honesty and widening. It doesn't transfer on what a walker will travel for, which only testers can answer.

## Original hypotheses, ranked by user value × confidence

**1. A dated past walk, and a confirm that names the date, prevent removing the wrong walk.**
- **Score:** value 3 × confidence 3.
- **Why it's worth it:** walking a route twice is the success case, and removal is permanent.
- **Cheapest test:** seed two completions of one route and ask five testers to remove the older one.
- **Disconfirms it:** all five choose correctly and quickly without dates.

**2. The D4 sentence may read as sending data after being told not to.**
- **Score:** value 3 × confidence 2. No precedent either way; it blocks switching analytics on.
- **Cheapest test:** show five people the switch copy, then ask what happens when they switch off and whether that's fair.
- **Disconfirms it:** four or more explain it correctly and none objects.

**3. Landing where the walk was opened, with one line saying it's gone, ends the "did it work?" check.**
- **Score:** value 2 × confidence 3.
- **Cheapest test:** in the tester session, watch what people do after removing a walk.
- **Disconfirms it:** nobody goes back to check, even without the line.

**4. In a sparse area, the closest curated walks with their travel time get more starts than "walks people like most" or a generated walk.**
- **Score:** value 3 × confidence 2.
- **Cheapest test:** give five testers a Dorchester start and record which they choose and why.
- **Disconfirms it:** they pick the generated walk, or ignore travel time.
- **In the pilot:** compare `walk_started` by `origin`.

**5. "Modify" on a past walk is read as editing history.**
- **Score:** value 2 × confidence 2.
- **Cheapest test:** ask five testers what it will do.
- **Disconfirms it:** four or more say "a new walk from this one".

**6. A Profile row that repeats the stored code lets testers catch their own typos.**
- **Score:** value 2 × confidence 2. It protects the gate's count.
- **Cheapest test:** count `tester_code_entered` `via: profile` against rows in `analytics.unknown_codes` during the pilot.
- **Disconfirms it:** typo codes entered in Profile still appear.

**7. A short list that ends with the build offer gets more starts at the edges of coverage.**
- **Score:** value 2 × confidence 1.
- **Cheapest test:** a tester start with exactly one curated walk nearby.

**8. One noun for where a walk is kept removes "where is my walk?" doubt on desktop.**
- **Score:** value 1 × confidence 2.
- **Cheapest test:** a copy review and one desktop tester.

## Patterns rejected, with the reason

| Pattern | Reason |
|---|---|
| **Streaks, denominators, progress bars** (AllTrails list, Centr, DICK'S Sporting Goods) | DESIGN.md:64: a city isn't a checklist you can fail. |
| **False social proof and popularity as quality** (Strava's community panels, Thrive Market, SHEIN; Routable's own "lots of people finished it") | DESIGN.md:69; Super Plan line 74; the count can be forged (R1.1). |
| **Manipulative scarcity and pressure** (consent walls, accept bigger than reject, loss-only opt-out sheets, guilt prompts) | Consent must be free, and decision 12 has no wall. |
| **Infinite feeds as fallbacks** (recommended carousels in empty states) | An empty state should give a way on, not an endless list. |
| **Public by default** | Nothing seen here argued for it. Routable's shares stay off until chosen. |
| **"Anonymous" claims; "your code looks good"** | Both are untrue for Routable (pseudonymous ids; no enrolment check on the device). |

## For the lead: the charter's report

**Current state, with evidence**
- **Analytics UI:** none exists yet. The client and the spec are as cited.
- **The fix branch:** cited by file and line. The screenshots cited were viewed (three were downscaled copies in `/private/tmp/claude-501/s/177148314660/scratchpad/research-mobbin-a/shots/`).
- **R12:** read from code only.

**Before and after:** not applicable. This is research; nothing was built or run.

**Privacy, sync and billing**
- **Privacy:**
  - "anonymous" would misdescribe pseudonymous ids;
  - a coverage request sends a place;
  - showing the stored tester code carries little risk, since it's the person's own, on their own device.
- **Sync:** Undo would mean holding the deletion marker (O6) against decision 10.
- **Billing:**
  - build-from-here stays a tap;
  - distance for the fallback walks is computed on the device, so it needs no Directions call.

**Commands run**
- 22 Mobbin calls: 11 `search_flows` and 11 `search_screens`, as logged in the query tables above.
- Read-only `grep`, `sed`, `git log` and `git blame`:
  - in `Routable` (main at `c29f050`);
  - in `Routable-p0-fixes` (`fix/p0-integrity` at `f66ac51`);
  - in `Routable-sync` (`feat/p0-sync`).
- `sips` to downscale three screenshots into the scratch folder.
- No app server, no web search, no Firecrawl, no live Google. The call log is in `/private/tmp/claude-501/s/177148314660/scratchpad/research-mobbin-a/calls.md`.

**Priority and next step**
- **P1, before the closed beta:** findings a–c and the popularity wording (§What this supports, items 1–2).
- **P1, with the analytics UI:**
  - the four switch states, and placement outside the history-gated footer;
  - hypothesis 2 tested with five people before analytics is switched on.
- **P2:** H-R12-1 and H-R12-3, and the coverage-request decision.
