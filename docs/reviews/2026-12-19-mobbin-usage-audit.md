<!-- Written by the lead on 2026-12-19 at the founder's request. Every count below comes from the session transcripts themselves, not from the docs' own claims. The script that reads them is mobbin_gen.py in the session scratch folder. -->

# Mobbin usage audit: the Super Plan operation, 19 December 2026

**Scope:** every Mobbin call made since the Super Plan began, across two sessions.
- **Session 1** (05:03–17:19 UTC): the lead working alone, before the agent team existed.
- **Session 2** (from 16:05 UTC): the Sky programme and its five agents.

Two other sessions that day made no Mobbin calls and aren't part of the operation.

## 1. In short

**57 Mobbin calls in all:** 43 flow searches and 14 screen searches. No other Mobbin tool was used: no section search, no collections, no saves and no comments.

**Six pieces of work made them:**

| Session | Who | Work | Calls | Time (UTC) |
|---|---|---|---|---|
| 1 | Lead | Walking screen (phase 0) | 2 | 05:09 |
| 1 | Lead | One quick look at each of six journeys | 6 | 15:35 |
| 2 | Researcher | R7: persistence and analytics | 4 | 17:09 |
| 2 | Researcher | R2: photography and Google cost | 11 | 17:12–17:20 |
| 2 | Product designer | Durability and trust (decision 10) | 17 | 17:34–17:36 |
| 2 | Product designer | Walking bar (decision 14) | 17 | 19:03–19:05 |

**Nobody else used Mobbin.** In session 2 the lead made no Mobbin calls. Neither did the engineers, the critical reviewers, QA, the setup checks or the engineering audit.

**"Examined" means seen as a preview image.** A Mobbin result lists every screen of each flow with its link, but sends back only some of those screens as small preview images.
- Across all 57 calls, **529 of the 864 screens listed came back as images (61%)**.
- No agent opened a Mobbin page or a full-size screen any other way. The only other calls that mention mobbin.com were searches of transcripts.
- A flow counts as examined in full only when every one of its screens came back.

**The links are real.** All 105 Mobbin links in the team's five research and design docs match results returned to the agent that wrote the doc. None was invented, and none was borrowed from another agent.

**Eight journeys or requirements had no Mobbin research at all** (§4.11).

**Two Mobbin-informed changes are live,** both from session 1:
- the walking map's framing and the "Next turn" placement;
- "Next up" on Home.

Everything from session 2's Mobbin work is either a specification or built on a branch that isn't merged.

**Four claims overstated the research.** §5 corrects them.

## 2. How this was checked

**Calls.** I took every Mobbin tool call in both sessions' transcripts, and in their agents' transcripts, and matched each to its result by id. Three records with no timestamp are copies of real calls, and aren't counted.

**Screens seen.** These are the image blocks in each result.
- Session 1's results caption every image ("Flow 2: screen 5/9"), so §4 names the exact screens.
- Session 2's results don't caption them, so only the number per call is known, not which screens.
- The two researchers recorded "n of N seen" for each flow. Their figures add up exactly to the per-call image counts for every call I checked: 9–11, 13–15, 17, 19, 20 and 23.

**Links.** I compared every mobbin.com link in each doc with the ids returned to that doc's author.

**Decisions.** I checked each against git on every branch.
- **Live** means it's in the deployed build. That build's 37 files are byte-identical to a build of `b3b531f` (PROGRESS, "Deployed").
- **Built** means committed on a branch.
- **Specified** means written down only.

**What can't be checked:** how closely an agent looked at each image, and whether Mobbin's captures still match the apps today.

## 3. Kinds of evidence

| Kind | What it means here | How much |
|---|---|---|
| **Mobbin, seen** | A screen that came back as a preview image | 529 images from 57 calls |
| **Mobbin, listed only** | A screen named in a result but never sent as an image | 335 screens |
| **Web and papers** | WebSearch, WebFetch, Firecrawl and paper searches | R7 researcher: 60 web calls, 10 paper searches. R2 researcher: 60 web calls, 9 paper searches. Both designers and session 1's lead: none |
| **Prior knowledge** | A claim with no source anywhere in the transcript | Two examples follow the table |
| **Inference and hypothesis** | The docs' "Inferred" principles and [H] claims | Every principle in §4 is a reading of a handful of apps. None has been tried with people: there have been no outside testers yet (PROGRESS, "Real world") |

The two examples of prior knowledge:
- the walking-bar spec's Google Maps Android pill, which the spec itself labels;
- the critical reviewer's "a familiar platform pattern" for the fix branch's delete placement (re-check pass 3, line 137).

## 4. Journey by journey

For each journey, this section gives:
- who did the research;
- the calls, with each query and what came back;
- the screens seen;
- the links the docs cite;
- the principles taken;
- what they changed.

The appendix lists every call, with a link to every result.

### 4.1 Walking: following a walk on the street (R13, phase 0)

**Mobbin:** used, lightly: two calls by the lead in session 1, at 05:09 UTC.

| # | Tool | Query | What came back | Seen of listed |
|---|---|---|---|---|
| 1 | flows | turn-by-turn walking navigation in a maps app | AllTrails – On-trail directions (3); American Airlines – Getting directions (9); AllTrails – Turning on navigation settings (3); Google Maps – Get directions (13) | 14 of 28 |
| 2 | screens | navigation screen with turn instruction banner on top and route card at bottom | Google Maps; Apple Maps; Grab Driver; Transit; Grab; Bolt; Placify; Citizen | 8 of 8 |

**Screens seen** (from the captions):
- **Call 1:**
  - AllTrails "On-trail directions": all 3.
  - American Airlines "Getting directions": screens 1, 5 and 9 of 9.
  - AllTrails "Turning on navigation settings": all 3.
  - Google Maps "Get directions": screens 1, 4, 7, 10 and 13 of 13.
- **Call 2:** all 8 single screens.

Only the two short AllTrails flows were seen in full.

**Links.** The phase-0 review names the apps but gives no links, so these are everything the two calls returned:
  - AllTrails – On-trail directions (3 screens): <https://mobbin.com/flows/4a08ba2c-06e8-48b9-8d06-bd0d1eabf58e>
  - American Airlines – Getting directions (9 screens): <https://mobbin.com/flows/3be8e608-a96e-4bcf-ac81-cdc29e5b5b0f>
  - AllTrails – Turning on navigation settings (3 screens): <https://mobbin.com/flows/37984b12-29ef-4dc6-a1a0-605674c7e365>
  - Google Maps – Get directions (13 screens): <https://mobbin.com/flows/865170fa-de05-4af6-bab4-f2943e11bb13>
  - Google Maps (screen): <https://mobbin.com/screens/1659e89c-68be-4efb-8772-4f61ea23e78a>
  - Apple Maps (screen): <https://mobbin.com/screens/1a88868e-ac3a-438e-bca7-3669070e8a3f>
  - Grab Driver (screen): <https://mobbin.com/screens/a8f2e305-d713-4008-95e0-922cfd91bb56>
  - Transit (screen): <https://mobbin.com/screens/080aca36-cd60-4c77-ac7a-3d244a66d102>
  - Grab (screen): <https://mobbin.com/screens/699363da-045c-4dbb-80f3-4ed394f29195>
  - Bolt (screen): <https://mobbin.com/screens/cd1e3848-f572-4e48-9f0d-14cfd39a8aca>
  - Placify (screen): <https://mobbin.com/screens/659d057b-8b27-44f0-a7c6-c352a3465aa8>
  - Citizen (screen): <https://mobbin.com/screens/06924ec0-917d-492d-933c-4d351b9fefd8>

**Principles** (`docs/reviews/2026-12-19-phase0-baseline.md`):
- **Keep the destination in view.** While you walk, the current leg's destination stays in the part of the map nothing covers. Inferred from Google Maps, Apple Maps, Grab and Citizen's "Walk with me".
- **Put the next step in reach.** The Next control sits in the bottom sheet, as in American Airlines' indoor directions.

**What it changed: live.** Built in `92a7574`, which is part of the deployed `b3b531f`.
- The walking map frames the current turn plus the leg's destination, and each new stretch opens with the sheet lowered.
- With location off, "Next turn" moved into the bottom bar, between End and I'm here.

**Not Mobbin:**
- the Impeccable critique and detector passes on the same screen;
- the DESIGN.md rule that removed a "2 of 4" count.

### 4.2 A walk in progress anywhere in the app: the walking bar (R7, decision 14)

**Mobbin:** used, and this was the most focused research of the operation. The product designer made 17 calls in session 2, from 19:03 to 19:05 UTC.
- The designer did no web research.
- Its spec notes that the lead passed it no researcher notes.

| # | Tool | Query | What came back | Seen of listed |
|---|---|---|---|---|
| 41 | flows | navigation app leaving turn-by-turn navigation and returning to it | Apple Maps – Starting a navigation (6); Apple Maps – Ending route (2); Google Maps – Starting a navigation (4); AllTrails – Turning on navigation settings (3); Grab – Starting a navigation (5) | 14 of 20 |
| 42 | flows | music app mini player while browsing, expanding to now playing | DICE – Playing a track (3); Matter – Expanding audio player (3); YouTube Music – Album detail (5); Suno – Playing a song (3); SoundCloud – Library (3) | 15 of 17 |
| 43 | flows | fitness app recording a run in progress while browsing other tabs | Garmin Connect – Personal records (2); Oura – Tracking a live activity (indoor running) (15); Strava – Starting a record (6); Future Pro – Starting a workout (2); Any Distance – Live Activities (1) | 13 of 26 |
| 44 | flows | ride hailing app trip in progress, browsing the app while the ride is active | Grab – Ongoing ride (11); Freenow – Bookings (2); Gojek – Ongoing trip (7); Gojek – Ongoing trip (6); Freenow – Ongoing ride (7) | 15 of 33 |
| 45 | flows | food delivery app active order tracking banner shown on the home screen while browsing | sweetgreen – Home (2); DoorDash – Notifications (3); DoorDash – Home (22); Zomato – Dynamic Island (4); Honest Greens – Home (3) | 16 of 34 |
| 46 | flows | video call in progress minimized while using the rest of the app, returning to the call | TextNow – Hiding a call (2); Character AI – Switching to minimized screen (2); Skype – Change view settings (2); Skype – Holding a call (2); Gmail – Pinning a user (3) | 11 of 11 |
| 47 | screens (deep mode) | activity recording in progress banner shown while viewing another tab of a fitness app | Granola; Oura; WHOOP; Ladder; WHOOP | 5 of 5 |
| 48 | screens (deep mode) | Strava recording screen minimized, map tab with a bar to return to the recording | Strava; Strava; Strava; Strava; Strava; Strava; Strava; Strava; Strava; Strava | 10 of 10 |
| 49 | screens (deep mode) | Google Maps navigation in progress, browsing search results with a bar to resume navigation | Google Maps; Google Maps; Google Maps; Google Maps; Google Maps; Google Maps; Google Maps; Google Maps; Google Maps; Google Maps | 10 of 10 |
| 50 | screens (deep mode) | map app paused or ended route with a Resume route button | Dott; Strava; Check; Waymo; Slopes; AllTrails; Forest; Withings Health Mate; Oura; Any Distance | 10 of 10 |
| 51 | screens (deep mode) | confirmation dialog when starting a new workout or trip while another one is already in progress | Ultrahuman; Alan; Google Health (Fitbit); Nike Training Club; Manus; Snoonu; Shell; Toggl Track; Any Distance; WHOOP | 10 of 10 |
| 52 | screens (deep mode) | alert saying you already have an active booking or ride in progress, asking to replace it | Zocdoc; Redfin | 2 of 2 |
| 53 | screens (deep mode) | play this now dialog that will replace or clear the current queue in a music or podcast app | Finch; Deezer; Particle News; MasterClass | 4 of 4 |
| 54 | flows | web app with a call or huddle in progress shown in a persistent bar while browsing other pages | Dialpad – Activity (2); Skype – Showing a sidebar (2); Quo – Putting a call on hold (2); Slack – Joining a huddle (2); Telegram – Expanding a call (2) | 10 of 10 |
| 55 | screens (standard mode) | music app mini player bar docked above the tab bar showing the current track | Instagram; DICE; YouTube; YouTube Music; ClassPass; Suno; Facebook; Apple Music; Insight Timer; Brink | 10 of 10 |
| 56 | screens (deep mode) | tap to return to navigation banner at the top of the screen | HBX; 7-Eleven; Headway; Viator; Whatnot; Klook; IKEA; SSENSE | 8 of 8 |
| 57 | flows | hiking app recording a hike, minimizing the recording to browse trails, then returning | AllTrails – Completing a trail (8); AllTrails – Activity (2); komoot – Recording a route (11); AllTrails – Starting a trail activity (23) | 14 of 44 |

**Screens seen:** 177 of the 264 listed. That is all 69 single screens, and 108 of the 195 screens in flows.
- Every screen came back for call 46 (minimised calls, 11 of 11) and call 54 (web huddles, 10 of 10).
- Elsewhere only some came back. For example, call 57's hiking-recording flows showed 14 of 44.

**Links the spec cites:**
  - Apple Music (screen): <https://mobbin.com/screens/c5710dec-38e5-42eb-aeaa-125ae7ae0251>
  - SoundCloud – Library (3 screens): <https://mobbin.com/flows/ddb2a5fb-4753-46f6-84ea-5ddc29d2d6dc>
  - YouTube Music – Album detail (5 screens): <https://mobbin.com/flows/1416252d-03b3-48b6-9e9e-d1d32949c441>
  - Matter – Expanding audio player (3 screens): <https://mobbin.com/flows/ec1a08a3-2813-403f-8396-ac4fc6184982>
  - DICE – Playing a track (3 screens): <https://mobbin.com/flows/002e3788-3115-48a2-a934-bcec24acb792>
  - Telegram – Expanding a call (2 screens): <https://mobbin.com/flows/c70e4f75-77b3-4756-843e-3b29fb69fd9e>
  - Slack – Joining a huddle (2 screens): <https://mobbin.com/flows/8ee67ff7-9b7b-4345-a50f-50614734a3f6>
  - TextNow – Hiding a call (2 screens): <https://mobbin.com/flows/7c8c3739-9bcb-4045-99bc-ea4a185db2bc>
  - Strava (screen): <https://mobbin.com/screens/5c5b3efb-7084-470a-8e0c-ea3d8ed43e01>
  - Granola (screen): <https://mobbin.com/screens/68a8fed7-ea39-426f-8353-f114d87780dd>
  - Check (screen): <https://mobbin.com/screens/921accff-ec10-4977-8a5e-064dda93727f>
  - WHOOP (screen): <https://mobbin.com/screens/73c1062e-4963-4669-bb1a-bd4260d1d32b>
  - WHOOP (screen): <https://mobbin.com/screens/bf2d79da-8dc8-4b5e-8ddb-fbb92de5e0c5>
  - Slopes (screen): <https://mobbin.com/screens/6354105c-39b0-46a8-878b-15ca9132f85a>
  - AllTrails – Completing a trail (8 screens): <https://mobbin.com/flows/0e8b3765-acf9-46a0-8c75-7ac38d7fe42e>
  - Oura – Tracking a live activity (indoor running) (15 screens): <https://mobbin.com/flows/1c79bf63-b426-405b-b0b0-4876ea1bed73>
  - Waymo (screen): <https://mobbin.com/screens/c7f8dfdf-8ab1-4ddf-877f-705e9b484c5d>
  - Grab – Ongoing ride (11 screens): <https://mobbin.com/flows/3fc0cd8d-c3ce-4278-9aa8-382ed973c14d>
  - Freenow – Bookings (2 screens): <https://mobbin.com/flows/238451d6-a19c-44ab-9acc-f20011091490>
  - sweetgreen – Home (2 screens): <https://mobbin.com/flows/0e1562be-c5a4-463a-af18-a77acb4d2198>
  - Apple Maps – Starting a navigation (6 screens): <https://mobbin.com/flows/e46bc17e-9672-47e5-8e5d-5afa4da152d4>
  - Apple Maps – Ending route (2 screens): <https://mobbin.com/flows/18d25f39-debe-491a-95d7-794f53f16869>
  - Google Maps – Starting a navigation (4 screens): <https://mobbin.com/flows/80af3693-182c-4d2f-8422-646bfd215c9b>
  - Zocdoc (screen): <https://mobbin.com/screens/3ae545ce-a65f-457d-b54d-a2fc387d9952>
  - Redfin (screen): <https://mobbin.com/screens/74703634-d0d1-4752-ab93-d82b1e2914cf>
  - Manus (screen): <https://mobbin.com/screens/8c9143cb-b3e4-4ef3-a781-0cda13f7fdce>
  - Nike Training Club (screen): <https://mobbin.com/screens/9c711b2a-2297-45ff-aa97-d656bc5246ce>
  - Ultrahuman (screen): <https://mobbin.com/screens/a9044340-ddfd-4557-9aaf-79b25901ed04>
  - Finch (screen): <https://mobbin.com/screens/347bc5f7-470f-467e-bccb-d9f92af4dc8e>
  - Alan (screen): <https://mobbin.com/screens/d236c89d-8760-4f6d-b992-d531256e09dd>

**Principles** (spec §3, which marks each as Observed or Inferred):

| Principle | From | Marked |
|---|---|---|
| The whole bar takes you back, docked above the tab bar | Music mini players | Observed |
| Something live gets its own colour, with End as a secondary control | Calls and huddles | Observed |
| One status line says where you are | Trips and orders | Observed |
| Replacing something names what ends and what's kept | Zocdoc, Redfin, Manus | Observed |
| No question-only "Are you sure?", and no guilt | Nike Training Club, Ultrahuman, Finch, Alan | Observed |
| End can sit on the indicator | Recording apps | Inferred |

**Prior knowledge, labelled by the designer:** Mobbin doesn't capture Google Maps' Android "return to navigation" pill. The spec says so.

**What it changed:** decision 14 ("Yes, walking bar"). It sets:
- the bar's placement;
- Resume on the whole bar;
- its own colour;
- End as a secondary control;
- one status line;
- a confirm that names the walk that ends.

**Status: specified only.** No branch has the bar yet.

**Related, done separately:** the R7 researcher saw Hevy's bar for a workout in progress (call 9). It recommended that a walk in progress be visible everywhere.

### 4.3 Ending a walk: finishing, ending early, being interrupted (R7)

**Mobbin:** used: 10 calls by three agents.
- the lead in session 1: call 7;
- the researcher: calls 9–12;
- the product designer: calls 24–26, 28 and 29.

| # | Tool | Query | What came back | Seen of listed |
|---|---|---|---|---|
| 7 | flows | Letterboxd logging a film to diary | Letterboxd – Adding a film to diary (10) | 4 of 10 |
| 9 | flows | fitness app ending an activity early and choosing to save or discard it | Hevy – Discarding a workout (2); Fitbit – End a workout (3); WHOOP – Discarding a workout (4); Ladder – Ending a workout (5); AllTrails – Deleting an activity (3) | 14 of 17 |
| 10 | flows | Strava saving a recorded activity after finishing | Strava – Completing an activity (14); Strava – Starting a record (6); Strava – Publishing an activity (10) | 12 of 30 |
| 11 | flows | reading tracker marking a book as did not finish | Blinkist – Marking a book as finished (4); Goodreads – Completing a book (4); Headway – Marking a book as finished (4) | 9 of 12 |
| 12 | flows | travel journal app ending a trip and reviewing the trip summary | Polarsteps – Trip detail (2); Trip.com – Travel log (2); pillowtalk – Analysis (4) | 7 of 8 |
| 24 | flows | Strava ending a recording early and saving or discarding the activity | Strava – Completing an activity (14); Strava – Recording settings (4); Strava – Cropping an activity (5); Strava – Starting a record (6) | 14 of 29 |
| 25 | flows | AllTrails stopping a hike recording and saving it | AllTrails – Completing a trail (8); AllTrails – Completing an activity (15); AllTrails – Downloading a trail (2); AllTrails – Starting a trail activity (23) | 15 of 48 |
| 26 | flows | Komoot finishing a tour early and saving the recorded tour | komoot – Saving a route (activity) (4); komoot – Recording a route (11); komoot – Saving a route (5) | 10 of 20 |
| 28 | flows | Apple Fitness ending a workout and the workout summary | Apple Fitness – Starting a workout (4); Apple Fitness – Completing a workout (3); Apple Fitness – Editing summary (4) | 9 of 11 |
| 29 | flows | Polarsteps ending a trip and the trip summary | Polarsteps – Trip detail (2); Polarsteps – Trip detail (Activity) (3); Polarsteps – Trip detail (Explore) (4) | 8 of 9 |

**Screens seen:** 102 of the 194 listed.
- **Call 7:** Letterboxd "Adding a film to diary": screens 1, 4, 7 and 10 of 10.
- **The researcher:** 42 of 67. Its per-flow figures add up to these counts.
- **The designer:** 56 of 117. For example, call 25's AllTrails flows showed 15 of 48 screens.

**Links the docs cite:**
- Journey research (Letterboxd):
  - Letterboxd – Adding a film to diary (10 screens): <https://mobbin.com/flows/8e45b2f5-0680-40de-8d2c-ff1015c03dae>
- Persistence research, §5:
  - Polarsteps – Trip detail (2 screens): <https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff>
  - Strava – Starting a record (6 screens): <https://mobbin.com/flows/e6356a85-1710-4b88-b329-e6d3df02d2b6>
  - Strava – Completing an activity (14 screens): <https://mobbin.com/flows/43164ca7-ef57-4eab-a081-8c12407234bc>
  - Strava – Publishing an activity (10 screens): <https://mobbin.com/flows/a5ac4455-5b84-443a-b0e3-4273865a507e>
  - Hevy – Discarding a workout (2 screens): <https://mobbin.com/flows/93017c0f-88bb-4d12-8cec-d68083fb6583>
  - WHOOP – Discarding a workout (4 screens): <https://mobbin.com/flows/519676a6-329e-484a-96e9-0d46a983f527>
  - AllTrails – Deleting an activity (3 screens): <https://mobbin.com/flows/3ce9fcd6-a043-4c11-8811-fab4def7f290>
  - Fitbit – End a workout (3 screens): <https://mobbin.com/flows/0d378bb1-4e8e-4203-81db-1bcd6316b596>
  - Ladder – Ending a workout (5 screens): <https://mobbin.com/flows/24b6a3d8-d598-4faf-90ce-77310dd9898b>
  - Goodreads – Completing a book (4 screens): <https://mobbin.com/flows/7cf5a788-1e2f-4e12-84ae-1c88346f0937>
  - Headway – Marking a book as finished (4 screens): <https://mobbin.com/flows/61bfbff8-9671-4614-8722-dff60f1ae18f>
  - Blinkist – Marking a book as finished (4 screens): <https://mobbin.com/flows/188ab660-3519-424b-a9fd-91c5755895bf>
- Durability spec, "Activities that end early or get interrupted":
  - Strava – Completing an activity (14 screens): <https://mobbin.com/flows/43164ca7-ef57-4eab-a081-8c12407234bc>
  - Strava – Cropping an activity (5 screens): <https://mobbin.com/flows/c2eaae31-3f66-4e5c-869a-5cfb2d6589ab>
  - AllTrails – Completing a trail (8 screens): <https://mobbin.com/flows/0e8b3765-acf9-46a0-8c75-7ac38d7fe42e>
  - AllTrails – Completing an activity (15 screens): <https://mobbin.com/flows/f0eadf6b-c4ea-4851-91d8-51b6b076edf0>
  - komoot – Recording a route (11 screens): <https://mobbin.com/flows/3aff2952-74a2-43c4-b25e-ec9b49df9fce>
  - Apple Fitness – Completing a workout (3 screens): <https://mobbin.com/flows/5c95a0fb-e7a1-4134-8235-086a37556fca>
  - Polarsteps – Trip detail (2 screens): <https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff>

**Principles**

From session 1 (observed): one sheet, one line of confirmation, and you're back where you were (Letterboxd).

From the researcher, whose doc marks claims [O] for observed and [H] for hypothesis:
- The record exists from the start (Polarsteps [O]).
- Saving has no minimum (Strava [O]).
- Progress is the stops reached, never a percentage (Goodreads, Headway [O]).
- Discarding names what is lost (WHOOP [O]).
- Rejected: Fitbit's minimum distance and Ladder's framing of an early end as a loss [O].
- Not from Mobbin: Garmin's "Resume Later" and 30-minute auto-save come from Garmin's manual on the web.

From the designer (inferred from Strava, AllTrails, komoot, Apple Fitness and Polarsteps): a started walk is a record from the first second. It keeps honest figures, and Resume sits next to End.

**What it changed:** items 1 and 2 of decision 10.
- A walk that ends early is kept and gets a real finish.
- A walk ended before the first stop stays out of Your Boston, unless it holds a photo or a find.

Status:
- **Built, data only, on the unmerged `feat/p0-sync`:** the `ended_early` status, and the rule that history keeps such walks unless they're discarded (`lib/items.mjs:77-78`).
- **Not built:** the finish screen for an early end.
- **Wording still open:** the researcher suggested "Walked 2 of 4 stops" and left the wording to the designer. The designer rejects counts against a total, as DESIGN.md does.

### 4.4 Logging a past walk (R7)

**Mobbin:** not searched for. No call asked how apps log an activity after the fact. Two results touched it in passing:
- Letterboxd's diary logging (call 7, 4 of 10 screens seen);
- Strava's manual activity, seen inside "Completing / Publishing an activity" (call 10).

**Principles** (both observed):
- Logging is one sheet, with optional fields and a quiet confirmation (Letterboxd).
- A manual entry has its own path, and private notes say who can see them (Strava).

**What it changed:** nothing that can be traced to Mobbin.
- "Log a past walk" existed before.
- The sync model's separate `logged` status follows the researcher's [H] recommendation.
- The fix branch's past-walk page (P3-4) was designed without Mobbin.

### 4.5 Saving, sync, signing out, accounts and deleting (R1.8, R1.9, decision 10)

**Mobbin:** used: 12 calls (27 and 30–40), by the product designer in session 2, from 17:34 to 17:36 UTC.
- The designer did no web research of its own.
- It labels its two non-Mobbin facts as the researcher's web citations. They are Garmin's auto-save, and Safari's rule that deletes a site's storage after 7 days.

| # | Tool | Query | What came back | Seen of listed |
|---|---|---|---|---|
| 27 | flows | Day One journal entry draft saved and syncing status | Day One – Syncing journals (5); Day One – Version history (3); Day One – Drawing a journal entry (5) | 9 of 13 |
| 30 | flows | notes app working offline and syncing changes when back online | Notion – Offline pages (3); Evernote – Downloading a note (2); Wispr Flow – Syncing scratchpad (2); Evernote – Downloading a notebook (4) | 10 of 11 |
| 31 | screens | offline banner saying changes will sync when you reconnect | LARQ; Qantas Airways; Alta; Beli; Sesame; Origin; Google Drive; Garmin Connect; Oura; Craft | 10 of 10 |
| 32 | flows | signing out and choosing whether to keep a copy of data on this device | Perplexity – Logging out (3); VSCO – Signing out of all devices (3); Vocabulary – Logging out (5); Me+ – Logging out (3); Vocabulary – Logging out (4) | 15 of 18 |
| 33 | flows | logging out of an app with a confirmation | Headspace – Logging out (3); Skype – Logging out (5); ChatGPT – Logging out (4); WhatsApp – Logging out (3) | 12 of 15 |
| 34 | flows | creating a profile to save progress made as a guest | Mimo – Creating an account (9); Duolingo – Creating a profile (16); Atoms – Account (7); Mesh – Creating a profile (5) | 14 of 37 |
| 35 | flows | signing in to an existing account when the device already has local data, merging or replacing it | Vocabulary – Logging in (5); SmartThings – Reset app data (3); Vocabulary – Creating an account (9); Brave Browser – Deleting a sync account (3) | 12 of 20 |
| 36 | screens | dialog asking whether to merge data on this device with the account or keep them separate | Pinterest; Mesh; Crouton | 3 of 3 |
| 37 | flows | deleting all your data or history with a confirmation that explains what is removed | IMDb – Deleting history (4); Opera – Clearing history (4); Trust Wallet – Deleting browsing data (3); My BMW – Deleting collected data (5); Opera – Clearing browser data (6) | 15 of 22 |
| 38 | flows | deleting a journal with all its entries and photos permanently | Journal – Deleting an entry (3); stoic. – Delete a journal (3); Insight Timer – Deleting a journal (5); Me+ – Deleting a journal (4) | 12 of 15 |
| 39 | flows | Strava deleting an activity | Strava – Deleting an activity (3); Strava – Deleting an event (4) | 6 of 7 |
| 40 | flows | photo backup status showing which photos are backed up and which are only on this device | Google Photos – Photo detail (3); Google Photos – Highlight information (4); Google Photos – Check photos and videos (4) | 9 of 11 |

**Screens seen:** 127 of the 182 listed.
- Every screen came back for call 31 (offline banners, 10 of 10) and call 36 (merge dialogs, 3 of 3).
- The guest-to-account flows (call 34) showed 14 of 37.

**Links the spec cites:**
  - Wispr Flow – Syncing scratchpad (2 screens): <https://mobbin.com/flows/5b7f14fa-db13-45d7-a6d5-102f3c3a84a7>
  - Google Photos – Photo detail (3 screens): <https://mobbin.com/flows/c890a78b-e72b-4dfe-8c18-f08b3f4b0f72>
  - Google Photos – Check photos and videos (4 screens): <https://mobbin.com/flows/9b9d0344-6c4a-498d-9e31-5990a9a34046>
  - Evernote – Downloading a note (2 screens): <https://mobbin.com/flows/70b32ad0-f214-4e28-b355-c356ea431903>
  - Notion – Offline pages (3 screens): <https://mobbin.com/flows/eeefa36e-c6ff-499b-bb28-16f361dd3125>
  - Day One – Syncing journals (5 screens): <https://mobbin.com/flows/60b219c3-3edd-4b1f-a7cc-d4e8d2cfbb6e>
  - Perplexity – Logging out (3 screens): <https://mobbin.com/flows/63d41b93-0a32-485f-ac4b-c29e1d102488>
  - Me+ – Logging out (3 screens): <https://mobbin.com/flows/c778057e-e767-46e9-b5c8-f9e34632f752>
  - ChatGPT – Logging out (4 screens): <https://mobbin.com/flows/ead6593a-8b44-48b6-a236-2a98e2318655>
  - WhatsApp – Logging out (3 screens): <https://mobbin.com/flows/5018e49c-6510-4e08-8bbf-f3d088443f25>
  - VSCO – Signing out of all devices (3 screens): <https://mobbin.com/flows/a0191f3e-111d-4966-af53-e94313ae680b>
  - Headspace – Logging out (3 screens): <https://mobbin.com/flows/f8feff54-8fae-454c-ad5b-566431bf52aa>
  - Skype – Logging out (5 screens): <https://mobbin.com/flows/4e180aaa-0655-40d3-9e2c-317cccf12554>
  - Vocabulary – Logging in (5 screens): <https://mobbin.com/flows/e166caa3-064f-42f2-82f4-7e57204e45c4>
  - Vocabulary – Logging out (5 screens): <https://mobbin.com/flows/5c34dd71-27fc-4b17-9fab-989eef154e69>
  - Duolingo – Creating a profile (16 screens): <https://mobbin.com/flows/4511e153-c7d5-4b70-b37e-09cc798e49d9>
  - Mimo – Creating an account (9 screens): <https://mobbin.com/flows/1e24aff9-29e8-4ca2-8a89-4ae78848f4ff>
  - Mesh – Creating a profile (5 screens): <https://mobbin.com/flows/6b7e5469-515f-4895-83ce-58d5e0be1df8>
  - SmartThings – Reset app data (3 screens): <https://mobbin.com/flows/4ccc8eab-52b0-4fe5-b11d-8711c7dbc42a>
  - Brave Browser – Deleting a sync account (3 screens): <https://mobbin.com/flows/8c5abc1f-f888-45fd-b681-0aa19d24a280>
  - IMDb – Deleting history (4 screens): <https://mobbin.com/flows/559260d1-7b34-47a4-8cfd-1d9292d6ec23>
  - Opera – Clearing browser data (6 screens): <https://mobbin.com/flows/e7c4faa4-2811-4ada-b141-f7b34b5064f5>
  - Atoms – Account (7 screens): <https://mobbin.com/flows/fb371859-82d0-4029-a48f-b526aad39f4b>
  - Strava – Deleting an activity (3 screens): <https://mobbin.com/flows/5532dad5-cf28-4609-acf8-6ca375cfb0b3>
  - Journal – Deleting an entry (3 screens): <https://mobbin.com/flows/486bb4cc-ea81-4e6a-9339-5dad1d208a67>
  - stoic. – Delete a journal (3 screens): <https://mobbin.com/flows/ea0f7668-072d-4205-a0cb-89f496352968>
  - Insight Timer – Deleting a journal (5 screens): <https://mobbin.com/flows/ad56a9e1-a8a1-437f-8a51-2e3e39e10f43>
  - Me+ – Deleting a journal (4 screens): <https://mobbin.com/flows/1eb62e5d-4d0b-4433-a31d-1b6a0de414ab>

**Principles** (durability spec §3, inferred):
- **Status:** say nothing when all is well, and mark the one item that isn't safe yet (Wispr Flow, Google Photos, Evernote, Notion, Day One).
- **Signing out:** say what happens on this device and what stays in the account. The next person sees nothing (Perplexity, Me+, ChatGPT, WhatsApp, Headspace).
- **Accounts:** an account is a way to keep what you already have, never a gate (Vocabulary, Duolingo, Mimo, Mesh).
- **Deleting:** scope the promise, and list what goes and what stays (SmartThings, Brave, IMDb, Opera). Strava and the journal apps are the counter-example: an "Are you sure?" that never says what is lost.
- **A gap the designer recorded:** Mobbin has no complete preview of merging a device's data into an account. That design (3B) comes from first principles plus a single Pinterest screen.

**What it changed:** all eight items of decision 10, as recommended ("Yes, all eight").

| Part | Status |
|---|---|
| Saving status | **Built** on the unmerged `fix/p0-integrity`: the finish card's "Saved on this phone. Still saving to your account…" (`app/walk-moments.jsx:188`) |
| What "Delete my walk history" deletes (4A), and a phone that was offline during it | **Built** as rules in the sync client on the unmerged `feat/p0-sync`. Not wired into the app |
| Sign-out on a shared browser (2A) | **Not built.** The app's sign-out is unchanged on every branch |
| Merge preview (3B) | **Not built.** P0 has no guest sync (PROGRESS, the note on decision 10) |
| Safari guests' 7-day line ("Create an account to keep it") | **Not built.** It's on no branch |

None of it is live.

### 4.6 Discovery: finding a walk, filters and images (R2, R13)

**Mobbin:** used: 12 calls.
- the lead in session 1: call 3;
- the researcher: calls 13–23, alongside 60 web calls and 9 paper searches.

| # | Tool | Query | What came back | Seen of listed |
|---|---|---|---|---|
| 3 | flows | AllTrails filtering trails | AllTrails – Filtering trails (11); AllTrails – Filtering trails (15) | 9 of 26 |
| 13 | flows | AllTrails browsing trails list and opening a trail details page | AllTrails – Browse trails in an area (7); AllTrails – List detail (4); AllTrails – Trail detail (17) | 11 of 28 |
| 14 | flows | Komoot discovering a tour and viewing tour details with map and photos | komoot – View photos (3); komoot – Activity detail (4); komoot – Highlight detail (6) | 9 of 13 |
| 15 | flows | Airbnb searching stays and browsing listing results | Airbnb – Searching homes (17); Airbnb – Searching stays (12) | 9 of 29 |
| 16 | flows | Strava exploring suggested routes and opening a route | Strava – Tutorial (2); Strava – Choosing route (4) | 5 of 6 |
| 17 | flows | Apple Maps browsing guides and opening a city guide | Apple Maps – Guides detail (city) (5); Apple Maps – Guides (6) | 6 of 11 |
| 18 | flows | Atlas Obscura exploring places nearby and opening a place | Hypelist – Places (2); Hypelist – Exploring this area (2) | 4 of 4 |
| 19 | flows | Polarsteps viewing a trip with route map and photos | Polarsteps – Trip detail (2); Polarsteps – Trip detail (Activity) (3) | 5 of 5 |
| 20 | flows | Google Maps exploring places nearby and opening a place with photos | Google Maps – Explore (10); Google Maps – Photos (5) | 7 of 15 |
| 21 | screens (standard mode) | Atlas Obscura place listing cards | Google Maps; Superhuman Docs; Nike; Klook | 4 of 4 |
| 22 | screens (deep mode) | walking tour app list of self-guided walks with route map thumbnails | komoot; Booking.com; Placify; Trip.com; Strava; AllTrails | 6 of 6 |
| 23 | flows | Google Travel exploring things to do in a destination | GetYourGuide – Explore a place (10); Expedia – Things to do (3) | 7 of 13 |

**Screens seen:** 82 of the 160 listed.
- **Call 3:** the two AllTrails "Filtering trails" flows. Screens 1, 4, 8 and 11 of 11 came back, and 1, 5, 8, 12 and 15 of 15.
- **The researcher:** 73 of 134. Its per-flow figures add up exactly.
- **Searches that missed:** the searches for Atlas Obscura (calls 18 and 21) and Google Travel (call 23) returned other apps. The researcher's doc says so.

**Links the docs cite:**
- Journey research (AllTrails):
  - AllTrails – Filtering trails (11 screens): <https://mobbin.com/flows/be0ecd51-e871-4d45-87b8-5fd011db4de0>
  - AllTrails – Filtering trails (15 screens): <https://mobbin.com/flows/d890ab02-de8e-4041-aaf7-be1b95f2de09>
- R2 research, §7:
  - AllTrails – Browse trails in an area (7 screens): <https://mobbin.com/flows/61435636-1f67-422b-a253-e4071143a61d>
  - AllTrails – List detail (4 screens): <https://mobbin.com/flows/34de7860-6af6-4f03-88c8-5367aba88270>
  - AllTrails – Trail detail (17 screens): <https://mobbin.com/flows/b341bd84-4259-49d4-adc8-46f97a676117>
  - komoot – View photos (3 screens): <https://mobbin.com/flows/b6a7d04e-ea68-4b7f-b2ef-5e12ecbb6763>
  - komoot – Activity detail (4 screens): <https://mobbin.com/flows/882feedd-8b4b-40de-8794-376707ca8589>
  - komoot – Highlight detail (6 screens): <https://mobbin.com/flows/fd4a105c-4295-4c3e-86ee-260eab5b5e27>
  - Airbnb – Searching homes (17 screens): <https://mobbin.com/flows/23fbdb7f-bac4-484e-92ae-0267491d21cd>
  - Airbnb – Searching stays (12 screens): <https://mobbin.com/flows/1f33df0a-7fd5-4b98-8e59-75918018433c>
  - Apple Maps – Guides (6 screens): <https://mobbin.com/flows/5e2fd335-0312-4ec8-80bf-00c0835b4835>
  - Apple Maps – Guides detail (city) (5 screens): <https://mobbin.com/flows/982d3440-bd52-4f26-8f12-fc4bf9826508>
  - Google Maps – Explore (10 screens): <https://mobbin.com/flows/7d97a344-a0a7-4230-b8b5-abac6a21db31>
  - Google Maps – Photos (5 screens): <https://mobbin.com/flows/2ebeaae9-4e39-4f7d-ace4-4faa94f6b81a>
  - Polarsteps – Trip detail (2 screens): <https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff>
  - Polarsteps – Trip detail (Activity) (3 screens): <https://mobbin.com/flows/665521f0-49dc-4c22-8a57-627628942fd4>
  - Strava – Choosing route (4 screens): <https://mobbin.com/flows/bbfb965c-b239-4d63-b5ec-038a4b5d1214>
  - Strava (screen): <https://mobbin.com/screens/ab8982a1-490b-48ef-9b10-eacd5c43ba18>
  - GetYourGuide – Explore a place (10 screens): <https://mobbin.com/flows/d070551c-9d2f-43d4-a8c1-4ec15e72a1f5>
  - Expedia – Things to do (3 screens): <https://mobbin.com/flows/106e188f-eb3e-4f4e-aa53-0a29b062b812>

**Principles**

From session 1 (AllTrails, observed):
- The filter sheet's button carries the live count.
- Chosen filters become removable chips.
- Accessibility is a filter group.

From the researcher (F15, F16, F18 and F19, all observed):
- A photo paired with a small route inset (AllTrails, komoot).
- Large images for a few picks, and small images or none in long lists (Apple Guides, Airbnb).
- Honest dates on photos (Google Maps, komoot, AllTrails).
- Your own photo as the cover of a walk you've done (Polarsteps).

Not from Mobbin: F17, which loads images only when someone shows intent, rests on Airbnb's and Facebook's engineering write-ups.

**What it changed**
- **Session 1's AllTrails finding changed nothing.** Its "next" proposals were a live count on the button and removable chips, and both were already in the app (§5).
- **The researcher's findings feed decision 13** (images on the walk list, and Google's terms). That decision is still open, and nothing is built from them.

### 4.7 Planning: picking places and saving to a day

**Mobbin:** used: one call by the lead in session 1.

| # | Tool | Query | What came back | Seen of listed |
|---|---|---|---|---|
| 5 | flows | Wanderlog adding places to a trip itinerary | Wanderlog – Saving a location to list (3); Wanderlog – Adding a place (6) | 6 of 9 |

**Screens seen:** Wanderlog "Saving a location to list": all 3. "Adding a place": screens 1, 4 and 6 of 6.

**Links:**
  - Wanderlog – Saving a location to list (3 screens): <https://mobbin.com/flows/609c277f-7cba-45a8-83c3-9e26d0a921bc>
  - Wanderlog – Adding a place (6 screens): <https://mobbin.com/flows/23c441df-12a9-46ab-a60e-19b43fcc65dd>

**Principle** (observed): saving a place asks where it goes, a list or a day.

**What it changed:**
- It was the second precedent for "Next up" (§4.8).
- The planning section's own proposal, to call "popularity" what it measures, came from the plan's rules, not from Mobbin. It isn't built.

### 4.8 Return: "Next up" on Home

**Mobbin:** used: call 8, plus Wanderlog from call 5. Both are the lead's, in session 1.

| # | Tool | Query | What came back | Seen of listed |
|---|---|---|---|---|
| 8 | flows | Partiful event invite preview and RSVP | Partiful – Notification detail (3) | 3 of 3 |

**Screens seen:** Partiful "Notification detail": all 3.

**Links:**
  - Partiful – Notification detail (3 screens): <https://mobbin.com/flows/7d464237-d9cd-4546-a8b5-4663c03f75b9>

**Principle** (Partiful, observed): your dated plans lead Home, before anything trending.

**What it changed:** "Next up" above Find a walk. **Live:** it shipped in `b3b531f` (`lib/walk-days.mjs`, `e2e/next-up.spec.mjs`), which is the deployed build.

### 4.9 Friends feed (R8)

**Mobbin:** used, minimally: one call by the lead in session 1.

| # | Tool | Query | What came back | Seen of listed |
|---|---|---|---|---|
| 4 | flows | Beli friend activity feed saving a place | Beli – Liking a post (2); Beli – Feed (8) | 5 of 10 |

**Screens seen:** Beli "Liking a post": both screens. "Feed": screens 1, 5 and 8 of 8.

**Links:**
  - Beli – Feed (8 screens): <https://mobbin.com/flows/1f104d4c-33de-4d74-848d-0f7dc0a643c5>
  - Beli – Liking a post (2 screens): <https://mobbin.com/flows/24c989c0-b066-4f6e-b3f8-cd01b24b8eb1>

**Principle** (observed): each item names the friend, the place and who they went with, with a save button beside the social actions. Rejected: scores, like counts and leaderboards.

**What it changed:** nothing. Routable already had the save button. The review concluded the feed can't be judged until people have real friends on it.

### 4.10 Your Boston (R9)

**Mobbin:** used, minimally: one call by the lead in session 1. Polarsteps also came back in calls 12, 19 and 29, which were searching for other things.

| # | Tool | Query | What came back | Seen of listed |
|---|---|---|---|---|
| 6 | flows | Polarsteps trip review after travel | Polarsteps – Trip detail (2); Polarsteps – Marking a destination as visited (4) | 5 of 6 |

**Screens seen:** Polarsteps "Trip detail": both screens. "Marking a destination as visited": screens 1, 3 and 4 of 4.

**Links:**
  - Polarsteps – Trip detail (2 screens): <https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff>
  - Polarsteps – Marking a destination as visited (4 screens): <https://mobbin.com/flows/bea22d1a-d3a5-4aa4-9533-3fc4b41cf404>

**Principles** (observed):
- The archive is a map of the places actually reached (session 1).
- A trip's cover is the traveller's own photo (R2 research, F19).

**What it changed:** nothing yet. The review said "No change this round". F19 feeds decision 13, which is still open.

### 4.11 Journeys with no Mobbin research

No agent in either session ran a Mobbin search for these.

| Journey or requirement | Mobbin | Note |
|---|---|---|
| Recommendations (R3) | Not used | No research or design for it yet in this operation. Its register entry is the critical reviewer's finding |
| Opening hours (R4) | Not used | The fix branch changed Boston Common's hours (P3-2) from a cited City of Boston rule. That is data, not design |
| Walking With (R5) | Not used | No research or design yet. Its register entry is the reviewer's finding |
| Off-route handling (R6) | Not used | Still missing in the register |
| Colour cameos (R10) | Not used | No research or design yet. Its register entry is the reviewer's finding |
| The analytics switch, its note and the tester-code entry (R11) | Not used | The analytics design rests on the researcher's web and paper research. **These screens are due with the analytics wiring, right after the walking bar** |
| Catalogue integrity and sparse areas (R12) | Not used | Data and terms work, where Mobbin doesn't apply |
| The fix branch's UI changes (R14) | Not used | See below |

The fix branch's UI changes were:
- placing Start walk and Delete on a saved walk (X1);
- the toasts;
- the finish card's states;
- large-text wrapping;
- the past-walk page (P3-4).

They rest on the fix engineer's judgement, with the Impeccable and emil-design-eng skills. When the reviewer called the delete placement "a familiar platform pattern", that came from its own prior knowledge.

## 5. Corrections

1. **PROGRESS, R13: "Walking researched in depth".**
   - Mobbin's part in the walking research was two calls, with 22 of 36 screens seen.
   - The walking bar's 17 calls are about leaving a walk and coming back to it, not the street walk itself.
   - The row now says so.
2. **The durability spec, §3: "complete flows unless marked".**
   - The designer's 17 calls listed 299 screens, and 183 came back as images. Most flows were seen in part; for example, AllTrails showed 15 of 48 screens.
   - A dated correction now sits under that line.
3. **The journey research, Discovery: "the sheet doesn't show the result count".**
   - The Filters sheet's button has read "Show N walks" since 29 Nov (`5e3429f`).
   - Removable chips for the active filters date from the first commit.
   - Both "next" proposals were already built, so the AllTrails finding changed nothing.
   - A dated correction now sits under that section.
4. **The Super Plan's own Mobbin links are the founder's research, not the team's.**
   - The plan cites four Mobbin flows. Its fifth link is to an SVG Lab project.
   - The team opened one of the four, Strava's "Completing an activity", in call 24.
   - The other three were never opened in this operation, so nothing here vouches for them.

## 6. What this leaves

**What Mobbin informed:** two live changes, two founder decisions (10 and 14) and one decision still open (13). Most of session 2's Mobbin work is in specifications that aren't built yet.

**The largest gap:** R3–R6 and R10 have had no Mobbin research, and neither have R11's screens. The research protocol puts Mobbin before major UI work, and R11's switch, note and code entry are among the next screens to be built.

**The fix branch shows the cost of skipping it.** Its UI changes went ahead on judgement alone, and a reviewer approved one of them as "familiar" from memory.

## Appendix: every call and every result

Each result links to its flow or screen on Mobbin. "Seen" is the number of preview images the call returned.

**1.** Lead, session 1 · 05:09 UTC · `search_flows` (ios, limit 4) · "turn-by-turn walking navigation in a maps app" · seen 14 of 28
  - [AllTrails – On-trail directions (3 screens)](https://mobbin.com/flows/4a08ba2c-06e8-48b9-8d06-bd0d1eabf58e)
  - [American Airlines – Getting directions (9 screens)](https://mobbin.com/flows/3be8e608-a96e-4bcf-ac81-cdc29e5b5b0f)
  - [AllTrails – Turning on navigation settings (3 screens)](https://mobbin.com/flows/37984b12-29ef-4dc6-a1a0-605674c7e365)
  - [Google Maps – Get directions (13 screens)](https://mobbin.com/flows/865170fa-de05-4af6-bab4-f2943e11bb13)

**2.** Lead, session 1 · 05:09 UTC · `search_screens` (ios, limit 8) · "navigation screen with turn instruction banner on top and route card at bottom" · seen 8 of 8
  - [Google Maps (screen)](https://mobbin.com/screens/1659e89c-68be-4efb-8772-4f61ea23e78a)
  - [Apple Maps (screen)](https://mobbin.com/screens/1a88868e-ac3a-438e-bca7-3669070e8a3f)
  - [Grab Driver (screen)](https://mobbin.com/screens/a8f2e305-d713-4008-95e0-922cfd91bb56)
  - [Transit (screen)](https://mobbin.com/screens/080aca36-cd60-4c77-ac7a-3d244a66d102)
  - [Grab (screen)](https://mobbin.com/screens/699363da-045c-4dbb-80f3-4ed394f29195)
  - [Bolt (screen)](https://mobbin.com/screens/cd1e3848-f572-4e48-9f0d-14cfd39a8aca)
  - [Placify (screen)](https://mobbin.com/screens/659d057b-8b27-44f0-a7c6-c352a3465aa8)
  - [Citizen (screen)](https://mobbin.com/screens/06924ec0-917d-492d-933c-4d351b9fefd8)

**3.** Lead, session 1 · 15:35 UTC · `search_flows` (ios, limit 2) · "AllTrails filtering trails" · seen 9 of 26
  - [AllTrails – Filtering trails (11 screens)](https://mobbin.com/flows/be0ecd51-e871-4d45-87b8-5fd011db4de0)
  - [AllTrails – Filtering trails (15 screens)](https://mobbin.com/flows/d890ab02-de8e-4041-aaf7-be1b95f2de09)

**4.** Lead, session 1 · 15:35 UTC · `search_flows` (ios, limit 2) · "Beli friend activity feed saving a place" · seen 5 of 10
  - [Beli – Liking a post (2 screens)](https://mobbin.com/flows/24c989c0-b066-4f6e-b3f8-cd01b24b8eb1)
  - [Beli – Feed (8 screens)](https://mobbin.com/flows/1f104d4c-33de-4d74-848d-0f7dc0a643c5)

**5.** Lead, session 1 · 15:35 UTC · `search_flows` (ios, limit 2) · "Wanderlog adding places to a trip itinerary" · seen 6 of 9
  - [Wanderlog – Saving a location to list (3 screens)](https://mobbin.com/flows/609c277f-7cba-45a8-83c3-9e26d0a921bc)
  - [Wanderlog – Adding a place (6 screens)](https://mobbin.com/flows/23c441df-12a9-46ab-a60e-19b43fcc65dd)

**6.** Lead, session 1 · 15:35 UTC · `search_flows` (ios, limit 2) · "Polarsteps trip review after travel" · seen 5 of 6
  - [Polarsteps – Trip detail (2 screens)](https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff)
  - [Polarsteps – Marking a destination as visited (4 screens)](https://mobbin.com/flows/bea22d1a-d3a5-4aa4-9533-3fc4b41cf404)

**7.** Lead, session 1 · 15:35 UTC · `search_flows` (ios, limit 1) · "Letterboxd logging a film to diary" · seen 4 of 10
  - [Letterboxd – Adding a film to diary (10 screens)](https://mobbin.com/flows/8e45b2f5-0680-40de-8d2c-ff1015c03dae)

**8.** Lead, session 1 · 15:35 UTC · `search_flows` (ios, limit 1) · "Partiful event invite preview and RSVP" · seen 3 of 3
  - [Partiful – Notification detail (3 screens)](https://mobbin.com/flows/7d464237-d9cd-4546-a8b5-4663c03f75b9)

**9.** Researcher, R7 persistence and analytics · 17:09 UTC · `search_flows` (ios, limit 5) · "fitness app ending an activity early and choosing to save or discard it" · seen 14 of 17
  - [Hevy – Discarding a workout (2 screens)](https://mobbin.com/flows/93017c0f-88bb-4d12-8cec-d68083fb6583)
  - [Fitbit – End a workout (3 screens)](https://mobbin.com/flows/0d378bb1-4e8e-4203-81db-1bcd6316b596)
  - [WHOOP – Discarding a workout (4 screens)](https://mobbin.com/flows/519676a6-329e-484a-96e9-0d46a983f527)
  - [Ladder – Ending a workout (5 screens)](https://mobbin.com/flows/24b6a3d8-d598-4faf-90ce-77310dd9898b)
  - [AllTrails – Deleting an activity (3 screens)](https://mobbin.com/flows/3ce9fcd6-a043-4c11-8811-fab4def7f290)

**10.** Researcher, R7 persistence and analytics · 17:09 UTC · `search_flows` (ios, limit 3) · "Strava saving a recorded activity after finishing" · seen 12 of 30
  - [Strava – Completing an activity (14 screens)](https://mobbin.com/flows/43164ca7-ef57-4eab-a081-8c12407234bc)
  - [Strava – Starting a record (6 screens)](https://mobbin.com/flows/e6356a85-1710-4b88-b329-e6d3df02d2b6)
  - [Strava – Publishing an activity (10 screens)](https://mobbin.com/flows/a5ac4455-5b84-443a-b0e3-4273865a507e)

**11.** Researcher, R7 persistence and analytics · 17:09 UTC · `search_flows` (ios, limit 3) · "reading tracker marking a book as did not finish" · seen 9 of 12
  - [Blinkist – Marking a book as finished (4 screens)](https://mobbin.com/flows/188ab660-3519-424b-a9fd-91c5755895bf)
  - [Goodreads – Completing a book (4 screens)](https://mobbin.com/flows/7cf5a788-1e2f-4e12-84ae-1c88346f0937)
  - [Headway – Marking a book as finished (4 screens)](https://mobbin.com/flows/61bfbff8-9671-4614-8722-dff60f1ae18f)

**12.** Researcher, R7 persistence and analytics · 17:09 UTC · `search_flows` (ios, limit 3) · "travel journal app ending a trip and reviewing the trip summary" · seen 7 of 8
  - [Polarsteps – Trip detail (2 screens)](https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff)
  - [Trip.com – Travel log (2 screens)](https://mobbin.com/flows/c5048702-64b7-48d0-aa26-3c4d1621e25c)
  - [pillowtalk – Analysis (4 screens)](https://mobbin.com/flows/63813671-7935-44a3-b406-c334bf582448)

**13.** Researcher, R2 photography and cost · 17:12 UTC · `search_flows` (ios, limit 3) · "AllTrails browsing trails list and opening a trail details page" · seen 11 of 28
  - [AllTrails – Browse trails in an area (7 screens)](https://mobbin.com/flows/61435636-1f67-422b-a253-e4071143a61d)
  - [AllTrails – List detail (4 screens)](https://mobbin.com/flows/34de7860-6af6-4f03-88c8-5367aba88270)
  - [AllTrails – Trail detail (17 screens)](https://mobbin.com/flows/b341bd84-4259-49d4-adc8-46f97a676117)

**14.** Researcher, R2 photography and cost · 17:12 UTC · `search_flows` (ios, limit 3) · "Komoot discovering a tour and viewing tour details with map and photos" · seen 9 of 13
  - [komoot – View photos (3 screens)](https://mobbin.com/flows/b6a7d04e-ea68-4b7f-b2ef-5e12ecbb6763)
  - [komoot – Activity detail (4 screens)](https://mobbin.com/flows/882feedd-8b4b-40de-8794-376707ca8589)
  - [komoot – Highlight detail (6 screens)](https://mobbin.com/flows/fd4a105c-4295-4c3e-86ee-260eab5b5e27)

**15.** Researcher, R2 photography and cost · 17:13 UTC · `search_flows` (ios, limit 2) · "Airbnb searching stays and browsing listing results" · seen 9 of 29
  - [Airbnb – Searching homes (17 screens)](https://mobbin.com/flows/23fbdb7f-bac4-484e-92ae-0267491d21cd)
  - [Airbnb – Searching stays (12 screens)](https://mobbin.com/flows/1f33df0a-7fd5-4b98-8e59-75918018433c)

**16.** Researcher, R2 photography and cost · 17:13 UTC · `search_flows` (ios, limit 2) · "Strava exploring suggested routes and opening a route" · seen 5 of 6
  - [Strava – Tutorial (2 screens)](https://mobbin.com/flows/7a2b3b96-a58a-4c22-93f2-dba73fb80c2a)
  - [Strava – Choosing route (4 screens)](https://mobbin.com/flows/bbfb965c-b239-4d63-b5ec-038a4b5d1214)

**17.** Researcher, R2 photography and cost · 17:13 UTC · `search_flows` (ios, limit 2) · "Apple Maps browsing guides and opening a city guide" · seen 6 of 11
  - [Apple Maps – Guides detail (city) (5 screens)](https://mobbin.com/flows/982d3440-bd52-4f26-8f12-fc4bf9826508)
  - [Apple Maps – Guides (6 screens)](https://mobbin.com/flows/5e2fd335-0312-4ec8-80bf-00c0835b4835)

**18.** Researcher, R2 photography and cost · 17:13 UTC · `search_flows` (ios, limit 2) · "Atlas Obscura exploring places nearby and opening a place" · seen 4 of 4
  - [Hypelist – Places (2 screens)](https://mobbin.com/flows/cc7faffb-4aae-4572-9756-75089a1541fd)
  - [Hypelist – Exploring this area (2 screens)](https://mobbin.com/flows/6e5d8c8e-b240-4ef9-85ef-0fa346652568)

**19.** Researcher, R2 photography and cost · 17:13 UTC · `search_flows` (ios, limit 2) · "Polarsteps viewing a trip with route map and photos" · seen 5 of 5
  - [Polarsteps – Trip detail (2 screens)](https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff)
  - [Polarsteps – Trip detail (Activity) (3 screens)](https://mobbin.com/flows/665521f0-49dc-4c22-8a57-627628942fd4)

**20.** Researcher, R2 photography and cost · 17:13 UTC · `search_flows` (ios, limit 2) · "Google Maps exploring places nearby and opening a place with photos" · seen 7 of 15
  - [Google Maps – Explore (10 screens)](https://mobbin.com/flows/7d97a344-a0a7-4230-b8b5-abac6a21db31)
  - [Google Maps – Photos (5 screens)](https://mobbin.com/flows/2ebeaae9-4e39-4f7d-ace4-4faa94f6b81a)

**21.** Researcher, R2 photography and cost · 17:13 UTC · `search_screens` (web, limit 4, standard mode) · "Atlas Obscura place listing cards" · seen 4 of 4
  - [Google Maps (screen)](https://mobbin.com/screens/8a919cbd-40db-4d82-a024-52f87effff5b)
  - [Superhuman Docs (screen)](https://mobbin.com/screens/df1dfbff-41ec-422f-84b5-114520205506)
  - [Nike (screen)](https://mobbin.com/screens/8f6b5625-bc6e-42f5-9087-2389b5b97859)
  - [Klook (screen)](https://mobbin.com/screens/0c1c01d6-6bf4-43ab-a04c-82ac931db6da)

**22.** Researcher, R2 photography and cost · 17:13 UTC · `search_screens` (ios, limit 6, deep mode) · "walking tour app list of self-guided walks with route map thumbnails" · seen 6 of 6
  - [komoot (screen)](https://mobbin.com/screens/3d40376b-83e3-45f6-845e-adb4135b0b1b)
  - [Booking.com (screen)](https://mobbin.com/screens/598aa347-b8eb-407e-ae7c-caea643c36b1)
  - [Placify (screen)](https://mobbin.com/screens/9eb681bf-3cde-4beb-a00e-2ea5de07f0a2)
  - [Trip.com (screen)](https://mobbin.com/screens/53ea084b-fc1d-4dde-a402-3fe447e1f147)
  - [Strava (screen)](https://mobbin.com/screens/ab8982a1-490b-48ef-9b10-eacd5c43ba18)
  - [AllTrails (screen)](https://mobbin.com/screens/eb3e90db-2a68-4c23-9847-270743e7e71f)

**23.** Researcher, R2 photography and cost · 17:20 UTC · `search_flows` (web, limit 2) · "Google Travel exploring things to do in a destination" · seen 7 of 13
  - [GetYourGuide – Explore a place (10 screens)](https://mobbin.com/flows/d070551c-9d2f-43d4-a8c1-4ec15e72a1f5)
  - [Expedia – Things to do (3 screens)](https://mobbin.com/flows/106e188f-eb3e-4f4e-aa53-0a29b062b812)

**24.** Designer, durability and trust · 17:34 UTC · `search_flows` (ios, limit 4) · "Strava ending a recording early and saving or discarding the activity" · seen 14 of 29
  - [Strava – Completing an activity (14 screens)](https://mobbin.com/flows/43164ca7-ef57-4eab-a081-8c12407234bc)
  - [Strava – Recording settings (4 screens)](https://mobbin.com/flows/0ac003b0-7095-452f-8688-72a49dcada78)
  - [Strava – Cropping an activity (5 screens)](https://mobbin.com/flows/c2eaae31-3f66-4e5c-869a-5cfb2d6589ab)
  - [Strava – Starting a record (6 screens)](https://mobbin.com/flows/e6356a85-1710-4b88-b329-e6d3df02d2b6)

**25.** Designer, durability and trust · 17:34 UTC · `search_flows` (ios, limit 4) · "AllTrails stopping a hike recording and saving it" · seen 15 of 48
  - [AllTrails – Completing a trail (8 screens)](https://mobbin.com/flows/0e8b3765-acf9-46a0-8c75-7ac38d7fe42e)
  - [AllTrails – Completing an activity (15 screens)](https://mobbin.com/flows/f0eadf6b-c4ea-4851-91d8-51b6b076edf0)
  - [AllTrails – Downloading a trail (2 screens)](https://mobbin.com/flows/5199d7ab-b972-487a-817a-e893aaf2b394)
  - [AllTrails – Starting a trail activity (23 screens)](https://mobbin.com/flows/ec17a29b-52d1-4c71-a023-261bf73c00dd)

**26.** Designer, durability and trust · 17:35 UTC · `search_flows` (ios, limit 3) · "Komoot finishing a tour early and saving the recorded tour" · seen 10 of 20
  - [komoot – Saving a route (activity) (4 screens)](https://mobbin.com/flows/c7ca502f-2b35-4025-b449-dd0bbf517948)
  - [komoot – Recording a route (11 screens)](https://mobbin.com/flows/3aff2952-74a2-43c4-b25e-ec9b49df9fce)
  - [komoot – Saving a route (5 screens)](https://mobbin.com/flows/3f1dbe11-e695-463a-93e4-37b4ed437b14)

**27.** Designer, durability and trust · 17:35 UTC · `search_flows` (ios, limit 3) · "Day One journal entry draft saved and syncing status" · seen 9 of 13
  - [Day One – Syncing journals (5 screens)](https://mobbin.com/flows/60b219c3-3edd-4b1f-a7cc-d4e8d2cfbb6e)
  - [Day One – Version history (3 screens)](https://mobbin.com/flows/4667b13f-7c06-430f-9e86-0d9f039d3f04)
  - [Day One – Drawing a journal entry (5 screens)](https://mobbin.com/flows/cedd4c76-db7b-4f96-8775-f4ca57fe8761)

**28.** Designer, durability and trust · 17:35 UTC · `search_flows` (ios, limit 3) · "Apple Fitness ending a workout and the workout summary" · seen 9 of 11
  - [Apple Fitness – Starting a workout (4 screens)](https://mobbin.com/flows/f97300d4-50f0-496f-8258-de3c7c2d9218)
  - [Apple Fitness – Completing a workout (3 screens)](https://mobbin.com/flows/5c95a0fb-e7a1-4134-8235-086a37556fca)
  - [Apple Fitness – Editing summary (4 screens)](https://mobbin.com/flows/70a8e24c-74b8-4277-b462-c83338cfe532)

**29.** Designer, durability and trust · 17:35 UTC · `search_flows` (ios, limit 3) · "Polarsteps ending a trip and the trip summary" · seen 8 of 9
  - [Polarsteps – Trip detail (2 screens)](https://mobbin.com/flows/25b20d0f-4104-4317-870c-7101b0c0b2ff)
  - [Polarsteps – Trip detail (Activity) (3 screens)](https://mobbin.com/flows/665521f0-49dc-4c22-8a57-627628942fd4)
  - [Polarsteps – Trip detail (Explore) (4 screens)](https://mobbin.com/flows/ad4e283b-8a09-437e-9761-98be9c57b3e3)

**30.** Designer, durability and trust · 17:35 UTC · `search_flows` (ios, limit 4) · "notes app working offline and syncing changes when back online" · seen 10 of 11
  - [Notion – Offline pages (3 screens)](https://mobbin.com/flows/eeefa36e-c6ff-499b-bb28-16f361dd3125)
  - [Evernote – Downloading a note (2 screens)](https://mobbin.com/flows/70b32ad0-f214-4e28-b355-c356ea431903)
  - [Wispr Flow – Syncing scratchpad (2 screens)](https://mobbin.com/flows/5b7f14fa-db13-45d7-a6d5-102f3c3a84a7)
  - [Evernote – Downloading a notebook (4 screens)](https://mobbin.com/flows/41627c76-d72c-4b3d-bf0a-500cdc2decfa)

**31.** Designer, durability and trust · 17:35 UTC · `search_screens` (ios, limit 12) · "offline banner saying changes will sync when you reconnect" · seen 10 of 10
  - [LARQ (screen)](https://mobbin.com/screens/6b859147-a151-4dd4-b92e-9e8e5fd0ae81)
  - [Qantas Airways (screen)](https://mobbin.com/screens/18f77caf-19d5-4199-98b4-a36f34096d23)
  - [Alta (screen)](https://mobbin.com/screens/2b00c4b9-d2a6-4a6a-9d95-2aba49348be1)
  - [Beli (screen)](https://mobbin.com/screens/3993839e-f7e9-4043-b4ed-4aa9fad138f5)
  - [Sesame (screen)](https://mobbin.com/screens/2d85e6ae-5a90-44c0-9ceb-d0cff29fb561)
  - [Origin (screen)](https://mobbin.com/screens/eaacd411-4f46-461b-b813-2449697b3aaf)
  - [Google Drive (screen)](https://mobbin.com/screens/b6157ce0-25ef-4c08-9049-5d41b0d0adb4)
  - [Garmin Connect (screen)](https://mobbin.com/screens/ef8f87e9-58cf-4c11-a096-1466bfdf321f)
  - [Oura (screen)](https://mobbin.com/screens/effb9325-fdde-485f-8e3b-85bb744e8df3)
  - [Craft (screen)](https://mobbin.com/screens/209d65ed-3bb0-4e91-a13a-7cae838be9a1)

**32.** Designer, durability and trust · 17:35 UTC · `search_flows` (ios, limit 5) · "signing out and choosing whether to keep a copy of data on this device" · seen 15 of 18
  - [Perplexity – Logging out (3 screens)](https://mobbin.com/flows/63d41b93-0a32-485f-ac4b-c29e1d102488)
  - [VSCO – Signing out of all devices (3 screens)](https://mobbin.com/flows/a0191f3e-111d-4966-af53-e94313ae680b)
  - [Vocabulary – Logging out (5 screens)](https://mobbin.com/flows/5c34dd71-27fc-4b17-9fab-989eef154e69)
  - [Me+ – Logging out (3 screens)](https://mobbin.com/flows/c778057e-e767-46e9-b5c8-f9e34632f752)
  - [Vocabulary – Logging out (4 screens)](https://mobbin.com/flows/40a52b05-dcd5-47fa-aaa6-88cdc48ce008)

**33.** Designer, durability and trust · 17:35 UTC · `search_flows` (web, limit 4) · "logging out of an app with a confirmation" · seen 12 of 15
  - [Headspace – Logging out (3 screens)](https://mobbin.com/flows/f8feff54-8fae-454c-ad5b-566431bf52aa)
  - [Skype – Logging out (5 screens)](https://mobbin.com/flows/4e180aaa-0655-40d3-9e2c-317cccf12554)
  - [ChatGPT – Logging out (4 screens)](https://mobbin.com/flows/ead6593a-8b44-48b6-a236-2a98e2318655)
  - [WhatsApp – Logging out (3 screens)](https://mobbin.com/flows/5018e49c-6510-4e08-8bbf-f3d088443f25)

**34.** Designer, durability and trust · 17:35 UTC · `search_flows` (ios, limit 4) · "creating a profile to save progress made as a guest" · seen 14 of 37
  - [Mimo – Creating an account (9 screens)](https://mobbin.com/flows/1e24aff9-29e8-4ca2-8a89-4ae78848f4ff)
  - [Duolingo – Creating a profile (16 screens)](https://mobbin.com/flows/4511e153-c7d5-4b70-b37e-09cc798e49d9)
  - [Atoms – Account (7 screens)](https://mobbin.com/flows/fb371859-82d0-4029-a48f-b526aad39f4b)
  - [Mesh – Creating a profile (5 screens)](https://mobbin.com/flows/6b7e5469-515f-4895-83ce-58d5e0be1df8)

**35.** Designer, durability and trust · 17:35 UTC · `search_flows` (ios, limit 4) · "signing in to an existing account when the device already has local data, merging or replacing it" · seen 12 of 20
  - [Vocabulary – Logging in (5 screens)](https://mobbin.com/flows/e166caa3-064f-42f2-82f4-7e57204e45c4)
  - [SmartThings – Reset app data (3 screens)](https://mobbin.com/flows/4ccc8eab-52b0-4fe5-b11d-8711c7dbc42a)
  - [Vocabulary – Creating an account (9 screens)](https://mobbin.com/flows/4c02ae69-39ac-4f81-9b73-9289c7d7c5ac)
  - [Brave Browser – Deleting a sync account (3 screens)](https://mobbin.com/flows/8c5abc1f-f888-45fd-b681-0aa19d24a280)

**36.** Designer, durability and trust · 17:36 UTC · `search_screens` (ios, limit 12) · "dialog asking whether to merge data on this device with the account or keep them separate" · seen 3 of 3
  - [Pinterest (screen)](https://mobbin.com/screens/a8426b22-11e4-4673-bce0-bac94d0b5724)
  - [Mesh (screen)](https://mobbin.com/screens/eaa25492-5287-4746-bba8-5cd5e5efcc0c)
  - [Crouton (screen)](https://mobbin.com/screens/69c53af9-01ab-41c3-8d70-5c71f7b92488)

**37.** Designer, durability and trust · 17:36 UTC · `search_flows` (ios, limit 5) · "deleting all your data or history with a confirmation that explains what is removed" · seen 15 of 22
  - [IMDb – Deleting history (4 screens)](https://mobbin.com/flows/559260d1-7b34-47a4-8cfd-1d9292d6ec23)
  - [Opera – Clearing history (4 screens)](https://mobbin.com/flows/bcb4d93c-c7d4-42a4-ab42-00ec5dcd50e8)
  - [Trust Wallet – Deleting browsing data (3 screens)](https://mobbin.com/flows/57bdb180-d166-4775-8516-86f08729e107)
  - [My BMW – Deleting collected data (5 screens)](https://mobbin.com/flows/8b4669a4-565b-4348-aab3-454498b1889a)
  - [Opera – Clearing browser data (6 screens)](https://mobbin.com/flows/e7c4faa4-2811-4ada-b141-f7b34b5064f5)

**38.** Designer, durability and trust · 17:36 UTC · `search_flows` (ios, limit 4) · "deleting a journal with all its entries and photos permanently" · seen 12 of 15
  - [Journal – Deleting an entry (3 screens)](https://mobbin.com/flows/486bb4cc-ea81-4e6a-9339-5dad1d208a67)
  - [stoic. – Delete a journal (3 screens)](https://mobbin.com/flows/ea0f7668-072d-4205-a0cb-89f496352968)
  - [Insight Timer – Deleting a journal (5 screens)](https://mobbin.com/flows/ad56a9e1-a8a1-437f-8a51-2e3e39e10f43)
  - [Me+ – Deleting a journal (4 screens)](https://mobbin.com/flows/1eb62e5d-4d0b-4433-a31d-1b6a0de414ab)

**39.** Designer, durability and trust · 17:36 UTC · `search_flows` (ios, limit 2) · "Strava deleting an activity" · seen 6 of 7
  - [Strava – Deleting an activity (3 screens)](https://mobbin.com/flows/5532dad5-cf28-4609-acf8-6ca375cfb0b3)
  - [Strava – Deleting an event (4 screens)](https://mobbin.com/flows/12fc598f-4aa6-4ad3-a420-31d4d4d2c0f8)

**40.** Designer, durability and trust · 17:36 UTC · `search_flows` (ios, limit 3) · "photo backup status showing which photos are backed up and which are only on this device" · seen 9 of 11
  - [Google Photos – Photo detail (3 screens)](https://mobbin.com/flows/c890a78b-e72b-4dfe-8c18-f08b3f4b0f72)
  - [Google Photos – Highlight information (4 screens)](https://mobbin.com/flows/7fe12eb2-473c-4b42-957e-4575d9b3670b)
  - [Google Photos – Check photos and videos (4 screens)](https://mobbin.com/flows/9b9d0344-6c4a-498d-9e31-5990a9a34046)

**41.** Designer, walking bar · 19:03 UTC · `search_flows` (ios, limit 5) · "navigation app leaving turn-by-turn navigation and returning to it" · seen 14 of 20
  - [Apple Maps – Starting a navigation (6 screens)](https://mobbin.com/flows/e46bc17e-9672-47e5-8e5d-5afa4da152d4)
  - [Apple Maps – Ending route (2 screens)](https://mobbin.com/flows/18d25f39-debe-491a-95d7-794f53f16869)
  - [Google Maps – Starting a navigation (4 screens)](https://mobbin.com/flows/80af3693-182c-4d2f-8422-646bfd215c9b)
  - [AllTrails – Turning on navigation settings (3 screens)](https://mobbin.com/flows/37984b12-29ef-4dc6-a1a0-605674c7e365)
  - [Grab – Starting a navigation (5 screens)](https://mobbin.com/flows/10d3f530-d01b-48df-b255-208ad81ee0d7)

**42.** Designer, walking bar · 19:03 UTC · `search_flows` (ios, limit 5) · "music app mini player while browsing, expanding to now playing" · seen 15 of 17
  - [DICE – Playing a track (3 screens)](https://mobbin.com/flows/002e3788-3115-48a2-a934-bcec24acb792)
  - [Matter – Expanding audio player (3 screens)](https://mobbin.com/flows/ec1a08a3-2813-403f-8396-ac4fc6184982)
  - [YouTube Music – Album detail (5 screens)](https://mobbin.com/flows/1416252d-03b3-48b6-9e9e-d1d32949c441)
  - [Suno – Playing a song (3 screens)](https://mobbin.com/flows/745d565f-b879-460f-8145-582e609f89c7)
  - [SoundCloud – Library (3 screens)](https://mobbin.com/flows/ddb2a5fb-4753-46f6-84ea-5ddc29d2d6dc)

**43.** Designer, walking bar · 19:03 UTC · `search_flows` (ios, limit 5) · "fitness app recording a run in progress while browsing other tabs" · seen 13 of 26
  - [Garmin Connect – Personal records (2 screens)](https://mobbin.com/flows/f9c4e42c-0f53-4dde-bda9-087c4aaa3016)
  - [Oura – Tracking a live activity (indoor running) (15 screens)](https://mobbin.com/flows/1c79bf63-b426-405b-b0b0-4876ea1bed73)
  - [Strava – Starting a record (6 screens)](https://mobbin.com/flows/e6356a85-1710-4b88-b329-e6d3df02d2b6)
  - [Future Pro – Starting a workout (2 screens)](https://mobbin.com/flows/a2dd0d0d-3d50-4d64-979a-8820ef88063b)
  - [Any Distance – Live Activities (1 screens)](https://mobbin.com/flows/ff1e7ae8-35bd-423c-a79d-f5f892a53c10)

**44.** Designer, walking bar · 19:03 UTC · `search_flows` (ios, limit 5) · "ride hailing app trip in progress, browsing the app while the ride is active" · seen 15 of 33
  - [Grab – Ongoing ride (11 screens)](https://mobbin.com/flows/3fc0cd8d-c3ce-4278-9aa8-382ed973c14d)
  - [Freenow – Bookings (2 screens)](https://mobbin.com/flows/238451d6-a19c-44ab-9acc-f20011091490)
  - [Gojek – Ongoing trip (7 screens)](https://mobbin.com/flows/eee144a7-6bb4-479a-8190-9a9e98901421)
  - [Gojek – Ongoing trip (6 screens)](https://mobbin.com/flows/370f586b-d22b-4a92-8b3a-a0d2630d6418)
  - [Freenow – Ongoing ride (7 screens)](https://mobbin.com/flows/7d32319a-5c1e-40ee-bed0-5acc2947ef90)

**45.** Designer, walking bar · 19:03 UTC · `search_flows` (ios, limit 5) · "food delivery app active order tracking banner shown on the home screen while browsing" · seen 16 of 34
  - [sweetgreen – Home (2 screens)](https://mobbin.com/flows/0e1562be-c5a4-463a-af18-a77acb4d2198)
  - [DoorDash – Notifications (3 screens)](https://mobbin.com/flows/17ce7b75-2839-474e-a19c-d6f8243d2125)
  - [DoorDash – Home (22 screens)](https://mobbin.com/flows/3b71aedd-348a-4efb-b628-a6381308ab1b)
  - [Zomato – Dynamic Island (4 screens)](https://mobbin.com/flows/5e691f02-0229-439c-b8ee-6e07f0f37f01)
  - [Honest Greens – Home (3 screens)](https://mobbin.com/flows/6af4de9e-ecf6-4ed1-8318-9f0f26bf255d)

**46.** Designer, walking bar · 19:03 UTC · `search_flows` (ios, limit 5) · "video call in progress minimized while using the rest of the app, returning to the call" · seen 11 of 11
  - [TextNow – Hiding a call (2 screens)](https://mobbin.com/flows/7c8c3739-9bcb-4045-99bc-ea4a185db2bc)
  - [Character AI – Switching to minimized screen (2 screens)](https://mobbin.com/flows/e1990a2a-312f-4394-ac5d-58f1fc8ef5aa)
  - [Skype – Change view settings (2 screens)](https://mobbin.com/flows/d6cc5865-8b7e-4053-bb15-6634030cd688)
  - [Skype – Holding a call (2 screens)](https://mobbin.com/flows/1df7ee4a-19ad-44c3-bdb5-08f08f8cf0f1)
  - [Gmail – Pinning a user (3 screens)](https://mobbin.com/flows/2cc624a6-13cc-43d6-8d0c-b7b4a2a0d343)

**47.** Designer, walking bar · 19:03 UTC · `search_screens` (ios, limit 12, deep mode) · "activity recording in progress banner shown while viewing another tab of a fitness app" · seen 5 of 5
  - [Granola (screen)](https://mobbin.com/screens/68a8fed7-ea39-426f-8353-f114d87780dd)
  - [Oura (screen)](https://mobbin.com/screens/3328a9e4-f4a3-4f43-a0fc-7d029c884c85)
  - [WHOOP (screen)](https://mobbin.com/screens/73c1062e-4963-4669-bb1a-bd4260d1d32b)
  - [Ladder (screen)](https://mobbin.com/screens/5e2ec85e-10da-4556-9588-28342da7c884)
  - [WHOOP (screen)](https://mobbin.com/screens/7f1442d5-0366-44db-a271-9c6c146c8ae6)

**48.** Designer, walking bar · 19:03 UTC · `search_screens` (ios, limit 10, deep mode) · "Strava recording screen minimized, map tab with a bar to return to the recording" · seen 10 of 10
  - [Strava (screen)](https://mobbin.com/screens/5c5b3efb-7084-470a-8e0c-ea3d8ed43e01)
  - [Strava (screen)](https://mobbin.com/screens/b7b99144-79c6-4cb7-98c9-16bd699e937c)
  - [Strava (screen)](https://mobbin.com/screens/f8af89b7-6c19-4afd-9a87-2f8c53fe02e4)
  - [Strava (screen)](https://mobbin.com/screens/8a3f51b8-5eab-439a-bbbd-9f9595f9ea87)
  - [Strava (screen)](https://mobbin.com/screens/58a76500-8718-4c0b-af25-b97343325a3e)
  - [Strava (screen)](https://mobbin.com/screens/616b1ae8-492e-4133-b49f-af7f942873b4)
  - [Strava (screen)](https://mobbin.com/screens/c931d41f-7c0b-4e54-8324-51d9357ba042)
  - [Strava (screen)](https://mobbin.com/screens/233612ec-01d1-4cbf-80d5-a61354d5a968)
  - [Strava (screen)](https://mobbin.com/screens/87b6fc43-9486-431c-917b-65bb030431ff)
  - [Strava (screen)](https://mobbin.com/screens/84f408b3-a68a-4a64-a552-7892da6751f8)

**49.** Designer, walking bar · 19:04 UTC · `search_screens` (ios, limit 10, deep mode) · "Google Maps navigation in progress, browsing search results with a bar to resume navigation" · seen 10 of 10
  - [Google Maps (screen)](https://mobbin.com/screens/8aa3965b-49a8-423d-aa7e-b8fb5ae1f0a1)
  - [Google Maps (screen)](https://mobbin.com/screens/62d0f6f4-27c5-4244-8bfb-b65d7bc994d8)
  - [Google Maps (screen)](https://mobbin.com/screens/9f434dc8-43b2-408c-8968-a17483fcd66f)
  - [Google Maps (screen)](https://mobbin.com/screens/95ddb285-bccd-4532-b667-c61f4d3d3d30)
  - [Google Maps (screen)](https://mobbin.com/screens/49eefc10-51be-469f-aa3a-a20abed2e031)
  - [Google Maps (screen)](https://mobbin.com/screens/45a8a202-c6f4-419b-8b51-8049c621ef18)
  - [Google Maps (screen)](https://mobbin.com/screens/f4b5ad8f-9b0c-4966-8345-a63a25a93678)
  - [Google Maps (screen)](https://mobbin.com/screens/e55f5a72-03c2-4dbf-b6c5-10e9772afc53)
  - [Google Maps (screen)](https://mobbin.com/screens/06a40912-573a-4b83-9bc1-574155bd60d7)
  - [Google Maps (screen)](https://mobbin.com/screens/153973c2-ba13-4209-afff-3592a46b03e1)

**50.** Designer, walking bar · 19:04 UTC · `search_screens` (ios, limit 10, deep mode) · "map app paused or ended route with a Resume route button" · seen 10 of 10
  - [Dott (screen)](https://mobbin.com/screens/ac7899eb-de3d-4f38-941a-e930be29e7cd)
  - [Strava (screen)](https://mobbin.com/screens/49b4950c-d92c-4956-8afb-5ecd3982905d)
  - [Check (screen)](https://mobbin.com/screens/921accff-ec10-4977-8a5e-064dda93727f)
  - [Waymo (screen)](https://mobbin.com/screens/c7f8dfdf-8ab1-4ddf-877f-705e9b484c5d)
  - [Slopes (screen)](https://mobbin.com/screens/6354105c-39b0-46a8-878b-15ca9132f85a)
  - [AllTrails (screen)](https://mobbin.com/screens/2a157153-0afb-46e7-9c97-36002270312b)
  - [Forest (screen)](https://mobbin.com/screens/f0c2f7af-b70f-41a2-933a-523fe5e9bea9)
  - [Withings Health Mate (screen)](https://mobbin.com/screens/bf90f6c4-67fa-4d7b-8d18-9944b05c9e07)
  - [Oura (screen)](https://mobbin.com/screens/a9a0536b-e933-41d5-9215-05c9ead0b4fb)
  - [Any Distance (screen)](https://mobbin.com/screens/4fb24e3e-db0e-42b4-a586-7371ae40fffe)

**51.** Designer, walking bar · 19:04 UTC · `search_screens` (ios, limit 10, deep mode) · "confirmation dialog when starting a new workout or trip while another one is already in progress" · seen 10 of 10
  - [Ultrahuman (screen)](https://mobbin.com/screens/a9044340-ddfd-4557-9aaf-79b25901ed04)
  - [Alan (screen)](https://mobbin.com/screens/d236c89d-8760-4f6d-b992-d531256e09dd)
  - [Google Health (Fitbit) (screen)](https://mobbin.com/screens/c406c269-c33b-4f3e-becd-a060bc0c3d12)
  - [Nike Training Club (screen)](https://mobbin.com/screens/9c711b2a-2297-45ff-aa97-d656bc5246ce)
  - [Manus (screen)](https://mobbin.com/screens/8c9143cb-b3e4-4ef3-a781-0cda13f7fdce)
  - [Snoonu (screen)](https://mobbin.com/screens/a37e9c51-b101-418a-b7f0-9f83d6bd4b15)
  - [Shell (screen)](https://mobbin.com/screens/04aca9bc-a415-4bd3-bfc3-69c520152db8)
  - [Toggl Track (screen)](https://mobbin.com/screens/22c9ee8c-07eb-478d-bd5b-08c0135a3d2b)
  - [Any Distance (screen)](https://mobbin.com/screens/082fe461-ce58-41a3-b787-bf27004351d6)
  - [WHOOP (screen)](https://mobbin.com/screens/bf2d79da-8dc8-4b5e-8ddb-fbb92de5e0c5)

**52.** Designer, walking bar · 19:04 UTC · `search_screens` (ios, limit 10, deep mode) · "alert saying you already have an active booking or ride in progress, asking to replace it" · seen 2 of 2
  - [Zocdoc (screen)](https://mobbin.com/screens/3ae545ce-a65f-457d-b54d-a2fc387d9952)
  - [Redfin (screen)](https://mobbin.com/screens/74703634-d0d1-4752-ab93-d82b1e2914cf)

**53.** Designer, walking bar · 19:04 UTC · `search_screens` (ios, limit 8, deep mode) · "play this now dialog that will replace or clear the current queue in a music or podcast app" · seen 4 of 4
  - [Finch (screen)](https://mobbin.com/screens/347bc5f7-470f-467e-bccb-d9f92af4dc8e)
  - [Deezer (screen)](https://mobbin.com/screens/a16df590-a94f-4a32-9489-d8bcd02d3cae)
  - [Particle News (screen)](https://mobbin.com/screens/f34c0f63-138f-4123-8720-ecc252ec062a)
  - [MasterClass (screen)](https://mobbin.com/screens/41837af3-2ea2-4da9-b8bf-f246f6ce75a3)

**54.** Designer, walking bar · 19:04 UTC · `search_flows` (web, limit 5) · "web app with a call or huddle in progress shown in a persistent bar while browsing other pages" · seen 10 of 10
  - [Dialpad – Activity (2 screens)](https://mobbin.com/flows/d6afbaa3-b285-4eac-9093-3d3a03c7fed3)
  - [Skype – Showing a sidebar (2 screens)](https://mobbin.com/flows/c35d6489-00c4-454d-9989-22607b954ee7)
  - [Quo – Putting a call on hold (2 screens)](https://mobbin.com/flows/598ce1a6-9317-4784-805c-f2c961277032)
  - [Slack – Joining a huddle (2 screens)](https://mobbin.com/flows/8ee67ff7-9b7b-4345-a50f-50614734a3f6)
  - [Telegram – Expanding a call (2 screens)](https://mobbin.com/flows/c70e4f75-77b3-4756-843e-3b29fb69fd9e)

**55.** Designer, walking bar · 19:04 UTC · `search_screens` (ios, limit 10, standard mode) · "music app mini player bar docked above the tab bar showing the current track" · seen 10 of 10
  - [Instagram (screen)](https://mobbin.com/screens/e67b79bd-0071-4db1-b75a-00a441b33aa7)
  - [DICE (screen)](https://mobbin.com/screens/37fdd4a9-c38e-4026-9f19-f3b9ad527218)
  - [YouTube (screen)](https://mobbin.com/screens/7a623c9f-e5d0-42fc-9e60-d625604a3c7e)
  - [YouTube Music (screen)](https://mobbin.com/screens/f80e198f-4543-42c8-a13b-319739638d47)
  - [ClassPass (screen)](https://mobbin.com/screens/cd26b6ec-de0d-4234-90ac-0be4f33e146a)
  - [Suno (screen)](https://mobbin.com/screens/d490fe9a-8971-4bc1-859c-9bf15927ad07)
  - [Facebook (screen)](https://mobbin.com/screens/d690fd2f-c46f-486d-9342-1e966b562e60)
  - [Apple Music (screen)](https://mobbin.com/screens/c5710dec-38e5-42eb-aeaa-125ae7ae0251)
  - [Insight Timer (screen)](https://mobbin.com/screens/9abcb7ae-7f96-4469-8735-4c854f3f66b4)
  - [Brink (screen)](https://mobbin.com/screens/96c7725e-7e81-4c8e-aa2a-6fc7b701d619)

**56.** Designer, walking bar · 19:05 UTC · `search_screens` (ios, limit 8, deep mode) · "tap to return to navigation banner at the top of the screen" · seen 8 of 8
  - [HBX (screen)](https://mobbin.com/screens/f862f860-597a-418b-9ab2-2da48331c153)
  - [7-Eleven (screen)](https://mobbin.com/screens/c24e47ea-0c31-4a61-8dd0-8fdffda19816)
  - [Headway (screen)](https://mobbin.com/screens/9765e36e-f847-4358-8493-b953472951db)
  - [Viator (screen)](https://mobbin.com/screens/ba4d4ae8-7bca-4a3a-b806-dd24481bc827)
  - [Whatnot (screen)](https://mobbin.com/screens/38cd13ae-b1f9-43cd-acb8-22b0411c41d2)
  - [Klook (screen)](https://mobbin.com/screens/09c6de89-d14d-4019-8a67-3a7a487fac10)
  - [IKEA (screen)](https://mobbin.com/screens/25ec2986-f0b9-479f-af39-18dc4da8c878)
  - [SSENSE (screen)](https://mobbin.com/screens/5afe3366-1413-4c42-bb2a-8aacfd51007e)

**57.** Designer, walking bar · 19:05 UTC · `search_flows` (ios, limit 4) · "hiking app recording a hike, minimizing the recording to browse trails, then returning" · seen 14 of 44
  - [AllTrails – Completing a trail (8 screens)](https://mobbin.com/flows/0e8b3765-acf9-46a0-8c75-7ac38d7fe42e)
  - [AllTrails – Activity (2 screens)](https://mobbin.com/flows/8b9892a9-be6f-4e14-a51e-6d954205e2a3)
  - [komoot – Recording a route (11 screens)](https://mobbin.com/flows/3aff2952-74a2-43c4-b25e-ec9b49df9fce)
  - [AllTrails – Starting a trail activity (23 screens)](https://mobbin.com/flows/ec17a29b-52d1-4c71-a023-261bf73c00dd)

