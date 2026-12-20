# Mobbin research for five journeys that had none: R3, R4, R5, R6, R10

19 December 2026 · routable-researcher · for the lead, the product designer and the engineer

**Why this exists.** The lead asked for it under decision 21, which the founder approved on 19 Dec. It follows the Mobbin audit (`docs/reviews/2026-12-19-mobbin-usage-audit.md` §4.11), which found no Mobbin research for these journeys.

**Repo state.**
- All reading was done on `feat/phase1-engagement` at `c29f050`. The code was last changed at `459e726`.
- This file is the only change.
- The per-call log, with notes on every screen, is in `/private/tmp/claude-501/s/177148314660/scratchpad/research-mobbin-b/calls.md`. It is in a scratch folder and may be cleared.

**Labels.**
- **[O]** Observed on a screen that came back as an image. The link is given.
- **[I]** My inference.
- **[W]** A web source. The URL is given.
- **[P]** Prior knowledge, not checked in this run.
- **[C]** Read in Routable's code at `c29f050`, with file and line.
- **[H]** What the finding suggests for Routable. It is a hypothesis for the designer, not a design.

**How screens are counted.**
- **"n of N seen"** compares the preview images that came back with the number of screens Mobbin lists for that flow.
- **Complete:** a flow is called complete only when every listed screen came back.
- **Screen searches** return every screen as an image, so every screen they return counts as seen.

**Quotes.** UI text is paraphrased. Only short control names are quoted, so that the screen can be identified.

---

## 1. Summary

| Journey | Mobbin calls | Flows: screens seen of listed | Screen searches: seen | Apps | The principle that matters most |
|---|---|---|---|---|---|
| **R3 Recommendations** | 6 (4 flow, 2 screen) | 16 flows, 44 of 61 (9 complete) | 21 of 21 | 33 | The label never claims more than its reason supports, and the reason never contradicts the status. Dismissing a pick says what changes, and it can be undone where it happened. |
| **R4 Opening hours** | 6 (3 flow, 3 screen) | 11 flows, 30 of 46 (7 complete) | 30 of 30 | 33 | State the status and its boundary in one phrase: open until 9, closing soon, opens at 10 tomorrow. A closed place gets two ways out beside it: the same place later, or a similar place now. None of the itinerary apps seen warns that a stop will be closed at the planned time. |
| **R5 Walking with** | 5 (2 flow, 3 screen) | 7 flows, 20 of 27 (3 complete) | 28 of 28 (1 repeat) | 29 | Company is context that the person can see and change, and the app says what it changes. Kids, a dog and step-free access are constraints, not company. The apps that handle them say when they filter. |
| **R6 Off route** | 6 (3 flow, 3 screen) | 12 flows (11 unique), 35 of 45 (6 complete) | 27 of 27 (3 repeats) | 19 | Mobbin has no live off-route screen for walking or hiking. What it does have:<br>• alert channels you opt into;<br>• a reroute button the person presses;<br>• "head back to the line" instead of rerouting;<br>• skip a stop, with the time recomputed;<br>• the activity kept when the route changes. |
| **R10 Noticing** | 6 (3 flow, 3 screen) | 10 flows, 31 of 58 (3 complete) | 24 of 24 | 27 | A prompt is an invitation that can be swapped or skipped at no cost. It is never a report of something the app did not see, and never a demand for proof. The one camera precedent shows its uncertainty. The walking-meditation precedent is chosen before the walk, not fired during it. |
| **Total** | **29** (15 flow, 14 screen) | **56 flow results, 160 of 237 screens** | **130** | | |

**Other lookups:**
- 2 web searches;
- 3 page fetches, all refused (HTTP 403);
- 1 PubMed search and 1 metadata fetch.

**Not used:** no paid tool other than Mobbin, no app server, no live Google, and no screenshot of Routable.

---

## 2. Decisions these findings support

1. **R3: fix "Right now" at night as a correctness bug, and correct the register.**
   - **What the code does** [C]. `minutesLeft` (`lib/discover.mjs:9-13`) counts the minutes until 9 pm *today* and never returns less than 60. Evaluated at `c29f050`:

     | Time | Result |
     |---|---|
     | 00:30 | 1230 |
     | 03:00 | 1080 |
     | 06:00 | 900 |
     | 12:00 | 540 |
     | 20:30 | 60 |
     | 23:00 | 60 |

     So after midnight it believes the whole day is ahead: at 3 am it thinks 18 hours of walking are left, and no walk is too long. From 8 pm to midnight, the floor keeps hour-long walks in.
   - **The register is wrong about this.** The R3 row says the floor applies between midnight and 6 am. In fact the floor applies from 8 pm to midnight, and after midnight there is no time limit at all.
   - **What survives at night** [C]. Walks whose stops have hours drop out at night, because those stops are "closed". Walks whose stops have no hours (parks, streets) count as "unknown" and stay in. The top one is labelled "Good for right now", with the reason "hours not listed, so check before you go" (`lib/discover.mjs:48,60,67`).
   - **Mobbin shows the same failure elsewhere** [O]:
     - Genie calls it the perfect time to visit three museums, each marked Closed ([flow](https://mobbin.com/flows/370af76d-8a6a-47cb-bfe7-fab2e05ddf8f)).
     - At 3:06 am, Snapchat lists restaurants that are all Closed, ranked by heart counts ([screen](https://mobbin.com/screens/86cb86a1-b065-4b07-b62d-f2e5869793de)).
   - **Who does what.** The fix is engineering. Whether to show nothing or a row for later is question Q1 for the founder.

2. **R3: give "Good for right now" only to a walk that is good now.**
   - [C] `take(ranked[0], "Good for right now")` gives the label to the top-ranked walk whatever its status (`lib/discover.mjs:67`).
   - [O] Places states its ranking rule once, in the sheet's header, and lets each pick's reason name the trade-off or the fit ([screen](https://mobbin.com/screens/951255c5-8a48-47c2-8502-61e04f8acfc8), [screen](https://mobbin.com/screens/9497c8c3-dbba-4abd-887c-1ae7500007ec)).
   - [O] Alta says plainly when a suggestion is a fallback ([screen](https://mobbin.com/screens/02f76d5b-303e-4e25-af07-ab557208c2c8)).
   - [H] Derive the label from the same status the reason uses. A walk with unknown hours gets a weaker label, or only its reason.

3. **R3: add Undo where "Not for me" is tapped.**
   - **What Routable does now** [C]:
     - "Not for me" (`app/route-list.jsx:112`) hides the walk at once, through `taste.notFor` (`app/page.jsx:2027`).
     - The only way back is Profile's "What Routable has learned", which un-hides every hidden walk at once (`app/profile.jsx:57-69`).
   - **What the precedents do** [O]. Every dismissal seen is confirmed where it happened and offers Undo there:
     - PayPal ([flow](https://mobbin.com/flows/a244084a-8c03-4119-a5ba-8d42336f4771));
     - Twitch ([flow](https://mobbin.com/flows/216251f2-92da-49ea-b394-ae760c0ef87b));
     - Instagram, whose hide lasts only "for a while" ([screen](https://mobbin.com/screens/b2c934be-3c3a-4c2a-9def-5540bed1db4e)).
   - **Routable already has the pattern** [C]:
     - skipping a stop ("Skipped … · Undo", `app/page.jsx:151-152, 1168-1191`);
     - arriving at a stop (`app/walk-moments.jsx:259-262`).
   - [H] Reuse that pattern for "Not for me". No DESIGN.md rule changes.

4. **R4: add the time boundary to the four hour words, as at the person's arrival.**
   - **What the code already does** [C]:
     - The words are fixed: Good now, Closes soon, A stop is closed, Hours unknown (`lib/availability.mjs:60`).
     - `stopStatus` already works out each stop's status at the time you'd arrive. It assumes 80 m a minute, a 1.3 detour factor and a 45-minute stay (`lib/availability.mjs:7-9, 11-17, 33`).
   - [I] No precedent seen works out a status at a future arrival time. The computation is ahead of the field; what is missing is the boundary and the way out.
   - **Precedents** [O]:
     - lululemon rows say "Closing soon" and "Opens at 10:00 am tomorrow" ([screen](https://mobbin.com/screens/0930fbca-7de3-43d1-9f96-5c45e9c08c66)).
     - Google Maps rows say Closed, then when it opens ([screen](https://mobbin.com/screens/cdf52403-8878-40f2-b7cc-126b574c8379)).
     - Apple Maps rows say "Open till" and a time ([screen](https://mobbin.com/screens/e47f2f0c-d839-4fc4-b378-5613feb3f1fd)).
     - CHOPT says it is closed and opens tomorrow at a given time ([screen](https://mobbin.com/screens/fdce8ba5-1af6-44df-bcad-6e23a644d6f6)).
   - **Anti-precedent** [O]. Instagram says only "Closed"; the one evening it opens is hidden in a table ([flow](https://mobbin.com/flows/841bc70c-ae67-4ccc-a31b-6bd05fe80347)).

5. **R4: a stop that will be closed when you arrive gets two ways out beside it.**
   - [O] Every food app that handles a closed place offers both "later" and "something similar now":
     - CHOPT ([screen](https://mobbin.com/screens/fdce8ba5-1af6-44df-bcad-6e23a644d6f6));
     - Grab ([screen](https://mobbin.com/screens/74d89bcf-3327-4d98-9903-db5d8103e89f));
     - Zomato ([screen](https://mobbin.com/screens/4e16b8b7-1ab9-4db9-9c0e-4d02c09425e2));
     - Uber Eats ([screen](https://mobbin.com/screens/e0f35c2d-a1be-4dd9-9aaf-61e727c876e9)).
   - [H] For a walk:
     - "later" means later in the same walk, or another day;
     - "similar now" means a nearby open stop of the same kind.
   - Candidates drawn from the catalogue cost nothing (§13).

6. **R5: keep the single "Walking with" chip, make it say what it changes, and settle what "Family" means.**
   - **"Family" means two things in the code** [C]:
     - `COMPANY_TAGS.family = ["Visiting family"]` (`lib/route-filters.mjs:43`): the Family choice favours walks for relatives in town.
     - `whatNowLine` words the Family pick as an easy one (`lib/what-now.mjs:18`). [I] That fits small children better than visiting relatives.
   - **Precedents treat children, pets and access as separate dimensions** [O]:
     - Vrbo: a children stepper, and a pets checkbox that says it filters ([screen](https://mobbin.com/screens/9fbab476-8372-4797-9da2-2314b4b8dc1a)).
     - Pangea: separate "With Kids", "With Family" and "With Pet" ([screen](https://mobbin.com/screens/527d4e35-0750-4dfa-ac9d-433c02dfb125)).
     - Google Maps: Children, Pets and Accessibility attributes in their own groups ([screen](https://mobbin.com/screens/7822e6d1-d8f2-405f-8a40-e2e1e730808f)), and a wheelchair-entrance chip beside "Open now" ([screen](https://mobbin.com/screens/cdf52403-8878-40f2-b7cc-126b574c8379)).
     - AllTrails: Kid-friendly and Dog-friendly chips ([flow](https://mobbin.com/flows/22b24924-3f91-481c-bff8-158db63ee4e2)).
   - **Context chips** [O]. GetYourGuide shows context as chips under the search, each opening its own picker ([screen](https://mobbin.com/screens/768809c1-cfb0-4b5a-a32f-39407afc0658)).
   - [H] Keep one chip, as DESIGN.md says, and say in words that it reorders. Settling "Family" is Q2; whether constraints may filter is Q3.

7. **R6: handle being off route in words, on screen, with three ways out the person chooses from, and no paid rerouting.**
   - **What Routable has today** [C]:
     - `wrongWay` exists (`lib/heading.mjs:114-119`), but only runs when the compass is on (`app/page.jsx:876`).
     - Its only output is a three-shake wiggle of the banner (`app/nav-banner.jsx:20`): no words, no way out.
     - Mock legs say only "Head toward the next stop" (`lib/google-mock.mjs:188`).
     - Skipping a stop already exists, with Undo.
     - DESIGN.md: no buzz is ever promised, and pocket navigation hands each leg to Apple Maps or Google Maps.
   - **Precedents** [O]:
     - AllTrails makes its alert channels separate opt-ins: a banner on the map, or a push notification ([flow](https://mobbin.com/flows/5216c8ea-4943-4678-8842-f17314e4b571)).
     - Lime gives the rider a "Reroute" button ([screen](https://mobbin.com/screens/a56e4246-f040-462e-9230-77507ef82d8e)).
     - Apple Maps and Google Maps remove a stop and recompute the time ([flow](https://mobbin.com/flows/cc8c1fde-e7d6-4a16-8132-5bc160877c2c), [flow](https://mobbin.com/flows/83b452f2-802e-4454-b63d-c429b8721f99)).
     - AllTrails switches route without ending the activity ([flow](https://mobbin.com/flows/3dcf4a58-082f-405c-aba5-2acea258ebda)).
   - **Detection** [H]. Measure distance from the leg's line, count only good fixes, and require the condition to last.
   - **Three ways out** [H]:
     - head back to the line;
     - skip to the next stop;
     - open this leg in Maps.
   - **Rerouting** [H]. Never call a paid routing API to reroute.

8. **R10: turn the cameo from a report into an invitation, and keep skipping free.**
   - **What the code does** [C]:
     - The cameo text says a colour "turned up on this stretch" (`app/walk-moments.jsx:121`). The colour is seeded per walk (`lib/prompts.mjs:81-84`), so the app never saw anything (M10).
     - Any photo taken while the cameo is up is saved as that colour (`app/plan-detail.jsx:297`).
     - Profile files that photo under the colour as "caught" (`lib/your-boston.mjs:1, 48-50`). So the archive repeats the claim.
   - **Who drifted.** The Super Plan's own copy idea is already an invitation ("A little something to notice today: blue."). The code drifted from the plan, not the plan from the evidence.
   - **Precedents** [O]:
     - AllTrails' plant scan shows each candidate's probability and pages through ten candidates instead of making one claim ([flow](https://mobbin.com/flows/44c47bb8-10ee-40cd-a119-436044ffe3d0)).
     - Google Lens hedges what it sees ([flow](https://mobbin.com/flows/bc240849-11c8-4457-a44f-7bf136243673)).
   - **Reject** [O]:
     - BeReal's countdown, "friends are waiting" and "Late" ([flow](https://mobbin.com/flows/205b4430-ff3f-4481-a89a-10ea3c006f13));
     - Jomo's photo as proof ([screen](https://mobbin.com/screens/062abce9-a40d-4d97-9aa6-f916e299b8d1)).

---

## 3. Open questions only the founder or real testers can answer

| # | Question | Who can answer |
|---|---|---|
| **Q1** | When nothing fits, at night or otherwise, should "Right now" show nothing, or a short row framed for later, such as tomorrow morning? DESIGN.md says it is "never shown when nothing fits", so a row for later would be a new rule. | Founder chooses. Five testers can say whether an empty space reads as broken. |
| **Q2** | Does "Family" mean relatives visiting, or children? The tag says the first and the wording implies the second. | Founder. A five-person label test settles how people read it. |
| **Q3** | May a constraint filter? DESIGN.md says "Walking with" ranks and is never a filter. A dog or a pushchair makes some stops impossible, not just less good. Should dog, kids or pushchair, and step-free be a separate filter, labelled as one, that keeps "unknown" visible the way hours do? | Founder, after the catalogue data audit in §13. |
| **Q4** | May the app reorder the stops of a curated walk to fit opening hours? A curated walk may tell its story in order. | Founder. |
| **Q5** | Is an on-screen off-route message enough when the phone is in a pocket and iPhone browsers can't buzz? | A street test only. |
| **Q6** | On a real Boston street, does a colour cameo feel like a gift or an interruption? Does it matter whether it is offered at the start of the walk or partway through? R10 has never been tried on a street. | Testers. |
| **Q7** | Does showing when the catalogue hours were checked change how far people trust "Good now"? | Testers. |

---

## 4. Current state in the code, and one correction to the register

| Journey | What the code does at `c29f050` [C] | Where |
|---|---|---|
| R3 | • The time-left values are in the decision 1 table.<br>• Closed walks and walks longer than the time left are dropped (constraints).<br>• The rest are scored: not done +4, good hours +2, company match +3, taste up to +3 (preferences).<br>• The top walk is labelled "Good for right now" whatever its status.<br>• "Not for me" hides for good; the only way back is "unhide all" in Profile.<br>• Taste ignores company. | `lib/discover.mjs:9-13, 46-75`; `app/route-list.jsx:112`; `app/page.jsx:2027`; `app/profile.jsx:57-69` |
| R4 | • Per-stop status at arrival: 80 m a minute, a 1.3 detour factor, 45-minute stays, "closes soon" within 45 minutes.<br>• No hours means "unknown", never "closed".<br>• The walk's status is its worst known stop.<br>• No boundary time in the words.<br>• No substitution. | `lib/availability.mjs:2, 7-9, 11-17, 39-46, 60` |
| R5 | • Four choices.<br>• Family's tag is "Visiting family".<br>• Ranking is a stable sort, plus +3 in the Right now score.<br>• The line describing the first stop changes wording by company. | `lib/route-filters.mjs:43-46`; `lib/discover.mjs:52, 56`; `lib/what-now.mjs:15-19` |
| R6 | • Wrong-way test: the next turn got more than 25 m further away over the last three fixes with accuracy of 35 m or better.<br>• It runs only with the compass on.<br>• Its only output is a wordless wiggle.<br>• Mock legs say only "head toward the next stop".<br>• Skip a stop with Undo exists.<br>• Pocket navigation hands each leg to Maps. | `lib/heading.mjs:11, 114-119`; `app/page.jsx:874-888`; `app/nav-banner.jsx:20`; `lib/google-mock.mjs:188`; `app/page.jsx:151-152, 1168-1191`; DESIGN.md (Walking) |
| R10 | • One seeded stretch and one seeded colour per walk.<br>• "Calm" means the next turn is 80 m or more away.<br>• It fires a minute into the calm stretch and can be dismissed.<br>• Any photo taken while it is up is saved with that colour.<br>• Profile counts these photos as colours "caught". | `lib/prompts.mjs:62, 81-84`; `app/page.jsx:1991`; `app/plan-detail.jsx:259-297, 356`; `app/walk-moments.jsx:121`; `lib/your-boston.mjs:1, 44-50` |

**The correction.**
- **The register says:** the R3 row in `PROGRESS.md` says `minutesLeft` floors at 60 between midnight and 6 am.
- **The code does:** it floors at 60 from 8 pm to midnight. From midnight to 9 pm it returns the minutes until 9 pm, which is 900 to 1260 between midnight and 6 am.
- **The effect is the same:** "Right now" offers walks at 3 am.
- **The fix is different:** it needs a notion of walkable hours, not just a lower floor.

---

## 5. R3: recommendations

### Queries

| # | Tool | Query | What came back | Seen |
|---|---|---|---|---|
| 1 | flows | recommendation that explains why it was suggested to you | Genie, Amazon Shopping, Mindvalley, Apple Books | 11 of 12 |
| 2 | flows | hiding a suggested item as not interested | Twitch, Shop, PayPal, Deepstash | 11 of 13 |
| 3 | screens | suggestions of places to go right now based on the time of day | 11 screens, 10 apps | 11 of 11 |
| 4 | flows | viewing why you are seeing a recommended post | X, TikTok, Reddit, Nextdoor. Mostly a miss. | 10 of 12 |
| 5 | screens | sheet explaining why this item was recommended to you | 10 screens | 10 of 10 |
| 6 | flows | finding things to do nearby tonight | Eventbrite ×2, StubHub, Agoda. A miss for time fit. | 12 of 24 |

### Flows seen

| App, flow | Seen | What the seen screens show |
|---|---|---|
| [Genie, Place recommendation](https://mobbin.com/flows/370af76d-8a6a-47cb-bfe7-fab2e05ddf8f) | 3 of 4 | A chat answer calls it the perfect time to visit, while all three museum cards say Closed. The text then admits they are closed for the night and offers tomorrow's hours or another kind of museum. The detail page has an hours block and a one-sentence "why you'll like it". |
| [Amazon Shopping, Generating book recommendations](https://mobbin.com/flows/3df60ae8-02eb-4ba5-aa6c-1e932c63bdd4) | 2 of 2, complete | "More like" a book the person owns, with chips to pivot by author or series. Results carry review counts. |
| [Mindvalley, Eve's recommendation](https://mobbin.com/flows/b65e7a6d-78df-400f-95e8-b4858118bcd6) | 3 of 3, complete | Each item has its own one-line reason above it. A link shows the goals the picks come from. A streak chip sits on the home screen. |
| [Apple Books, Liking a book](https://mobbin.com/flows/80ec8895-e79d-40b0-b380-51539e746483) | 3 of 3, complete | The item menu has Suggest More and Suggest Less. Choosing one shows a short confirmation of what will change. |
| [Twitch, Marking as not interested](https://mobbin.com/flows/216251f2-92da-49ea-b394-ae760c0ef87b) | 3 of 5 | A sheet asks whether the dismissal is about this channel, this category or something else. A toast confirms the removal and offers Undo. |
| [Shop, Marking an item as not interested](https://mobbin.com/flows/92d5376f-8c38-40cc-9522-31c2c5aa74db) | 3 of 3, complete | Long-press, then Not interested, then a sheet of reasons: don't like it, too expensive, fewer like this, less of this brand. The tile stays where it was, blurred. |
| [PayPal, Hiding a product](https://mobbin.com/flows/a244084a-8c03-4119-a5ba-8d42336f4771) | 2 of 2, complete | An × on each card. The card turns into a short message, in place, saying it will show less like this, with Undo. |
| [Deepstash, Marking an idea as not interested](https://mobbin.com/flows/1f45550c-c2ed-4088-861b-11c291f708c1) | 3 of 3, complete | The confirmation thanks you but doesn't say what changes. |
| [X, Content you see](https://mobbin.com/flows/3215c4af-2c52-456c-a3aa-650159b3837c) | 2 of 2, complete | A settings page for topics and interests. |
| [TikTok, Checking account status](https://mobbin.com/flows/7911c9ce-87f5-41a4-a9f3-f7cd40c85fff) | 3 of 5 | The creator side of being ineligible for recommendation. Not relevant. |
| [Reddit, History](https://mobbin.com/flows/b7627e30-6fd9-4a5e-9f1b-82b2e1a518d8) | 2 of 2, complete | Not relevant. |
| [Nextdoor, Filtering posts](https://mobbin.com/flows/b82c0a79-d438-4145-9d9e-84f788ca0304) | 3 of 3, complete | A feed-order chooser: For you, Recent, Nearby, Trending. A non-personal order is one tap away. |
| [Eventbrite, Searching](https://mobbin.com/flows/6b8d4f40-1f70-453a-aba1-67c3a9975f40) | 3 of 6 | City search; scarcity and promotion badges. |
| [StubHub, Explore](https://mobbin.com/flows/059ce6fd-8365-43b6-a8e4-edec9e2730df) | 3 of 7 | Recommended events; counts of venues and events on the map. |
| [Agoda, Searching activities](https://mobbin.com/flows/c5a59c2b-4c35-4caa-b816-0c596e9a683b) | 3 of 6 | "Booked N times" counts. |
| [Eventbrite, Home](https://mobbin.com/flows/17279684-0a5b-4f44-9040-3265b2fe90a5) | 3 of 5 | Guides by local people; scarcity badges. |

### Screens seen (calls 3 and 5)

| App | What it shows |
|---|---|
| [IKEA](https://mobbin.com/screens/c47636d5-62e8-48ed-ad0f-78ee0333be7a) | Open, with the closing time, in the header. A predicted-busyness chart by day, with a note that the predictions come from past visits and don't apply on public holidays. |
| [foodpanda](https://mobbin.com/screens/2c0099c7-9479-4661-a945-dd1ec9c41da2) | "Now open until" a time, then today's hours, then the week. |
| [Places](https://mobbin.com/screens/951255c5-8a48-47c2-8502-61e04f8acfc8) | The header states the ranking rule: best fits first, then a few nearby standouts. The pick's reason names a trade-off: a short trip to the next town for a more distinctive brunch. |
| [Places](https://mobbin.com/screens/9497c8c3-dbba-4abd-887c-1ae7500007ec) | The same sheet. This pick's reason names the fit: the best local match. |
| [MUBI GO](https://mobbin.com/screens/73b701ea-9de5-4202-b767-48b5f931ced0) | Showtimes with an explicit time-zone line. |
| [TikTok](https://mobbin.com/screens/48e6612e-d439-4995-a4a1-587be666ab0c) | Places with ratings and save counts. |
| [DoorDash](https://mobbin.com/screens/5db1907e-000a-49f3-99df-242a6c3f1c11) | An "Open now" chip among other chips. |
| [Hypelist](https://mobbin.com/screens/973d754b-c7ff-4348-a7c7-4564f5676176) | An "Open Now" chip on a map; each pick credited to the people who added it. |
| [happn](https://mobbin.com/screens/66b782f3-45de-4db6-8c64-b106effee0e6) | Spots ranked by user counts. |
| [Zesty](https://mobbin.com/screens/3f81cdcc-5281-4774-b00b-6b17cf8623e3) | A free-text "vibe" prompt that steers the picks. |
| [AllTrails](https://mobbin.com/screens/047edf38-31cd-4560-ba67-7e624d4e8602) | Popular times by day, with busyness in plain words, and weather by day. |
| [Superpower](https://mobbin.com/screens/4d1d2417-0aee-4822-9c84-2b034db19f3d) | A "why we recommend this" section tied to the person's own measured value. |
| [Lovi](https://mobbin.com/screens/49f3e8d8-e3bc-472d-bade-24b21a18445f) | A percentage "fit" gauge, then the factors in words. |
| [Neo Financial](https://mobbin.com/screens/b1293ff0-266d-4b98-9fa4-9b2b36bb9473) | "How is this calculated?" lists the inputs it assumed. |
| [Instagram](https://mobbin.com/screens/b2c934be-3c3a-4c2a-9def-5540bed1db4e) | A sheet with rows for why you're seeing the post, Interested, Not interested, Report. Behind it, a banner says a post is hidden from the feed for a while, with Undo. |
| [Netflix](https://mobbin.com/screens/6c5d8929-68e2-4abc-8535-94fd2068fa66) | Three levels of rating at the end of a title. |
| [Future Pro](https://mobbin.com/screens/d84e981b-669d-4ece-b380-95682e75e49e) | A top pick with a one-line reason. |
| [Grubhub](https://mobbin.com/screens/7694b83b-e152-4dbc-80c4-94b0925c4eb4) | Not relevant. |
| [foodpanda](https://mobbin.com/screens/d0c3d9ca-5d40-40e8-a775-0fdb583c03b2) | A badge explained in plain criteria. |
| [Alta](https://mobbin.com/screens/02f76d5b-303e-4e25-af07-ab557208c2c8) | Suggestions explained by the occasion and today's weather, with an honest note that the app filled gaps because the person's own items didn't cover the look. |
| [lululemon](https://mobbin.com/screens/408a7e22-d081-43dd-a731-fa9d47c77516) | "Inspired by" browsing or purchases, with the source named. |

### Principles

1. **Explanations come at two depths.**
   - [O] Reasons are short and given per item. Mindvalley, Neo Financial and Superpower also show the inputs behind them on request.
   - [I] So: a one-line reason on the card, with the inputs one tap away.
2. **Reasons name the fit or the trade-off.**
   - [O] The best reasons do this, not just name the category (Places).
   - [O] Places also states its ranking rule once, in the header.
3. **A reason must not contradict the status.**
   - [O] This was the clearest failure seen (Genie).
   - [I] The reason and the label have to come from the same state the status comes from.
4. **Context-aware reasons name the context.**
   - [O] Alta names the occasion and today's weather, and admits when it falls back.
5. **Dismissing happens in place, says what changes, and can be undone.**
   - [O] PayPal, Twitch and Instagram all do this.
   - [O] Some ask what the dismissal is about: this channel or this category (Twitch); a reason from a list (Shop).
   - [O] Instagram's hide lasts only for a while.
   - [O] A confirmation that doesn't say what changes leaves the person guessing (Deepstash).
6. **People can steer towards things as well as away.**
   - [O] Apple Books offers Suggest More and Suggest Less; Netflix has three levels.
7. **A non-personal order is one tap away.**
   - [O] Nextdoor offers Recent and Nearby.
   - [I] That lets a person check whether personalising is helping them.
8. **No precedent picks by time of day and day of week.**
   - [O] The time-related screens seen were hours (IKEA, foodpanda) and showtimes (MUBI GO).
   - [O] The event apps had dates but nothing for "tonight".

### What it suggests for Routable

- [H] **The label follows the status** (decision 2). **Night** is decision 1 and Q1.
- [H] **The reason names the time fit.** "Open when you'd get there" already exists. Where it matters, add the boundary, for example how long the last stop stays open after you'd arrive. This overlaps with R4.
- [H] **Dismissing gets Undo in place** (decision 3). Whether to split "not today" from "not for me" is original hypothesis 4 (§12).
- [H] **Inputs one tap from the reason.** Profile's "What Routable has learned" already holds the taste in words. A path from a Right now reason to that section would give the two depths without a new screen.
- [H] **Split constraints from preferences explicitly**, as the programme asks. The code already does it implicitly:
  - closed walks and walks too long for the time left are dropped (constraints);
  - company and taste only reorder (preferences).

  Name it in code and in the explanation. The night bug is a broken constraint.

### Reject

- **Popularity as a reason:** review counts (Amazon), save counts (TikTok), user counts (happn), "added by" (Hypelist). These break the DESIGN.md rule against using popularity as quality.
- **A fit percentage** (Lovi): a denominator.
- **A streak chip** (Mindvalley).
- **Scarcity badges and "booked N times"** (Eventbrite, Agoda).
- **Confirmations that don't say what changes** (Deepstash).

### Gaps

- No "why am I seeing this" screen came back. Only Instagram's row was seen, not what it opens.
- No precedent picks things by time of day or day of week (call 6 missed).

### Main finding in full: the label, the reason and the status must agree

- **Observed.** On 19 Dec 2026, Genie's place recommendation calls it the perfect time to visit three museums that its own cards mark Closed ([flow](https://mobbin.com/flows/370af76d-8a6a-47cb-bfe7-fab2e05ddf8f), 3 of 4 seen). Routable does the same in milder form [C]: at 3 am the top walk is labelled "Good for right now" while its reason says its hours aren't listed. Places and Alta show the opposite: a stated ranking rule, and reasons that name the fit, the trade-off or the fallback.
- **Why it may work.** An explanation is a promise the person can check. When it is checked and found false, it costs more trust than saying nothing [P: the literature on algorithm aversion, not checked in this run]. Reasons that name the trade-off let people judge for themselves.
- **How it applies.** In `discoverPicks`, derive the label from the walk's status. Fix `minutesLeft` so that it knows when walking hours are. Neither needs a design change.
- **What could go wrong:**
  - an empty Right now at night may look broken (Q1);
  - weaker labels may lower uptake;
  - more dismissal scopes add friction.
- **How to validate:**
  1. A unit test over all 168 hours of a week, checking that no walk labelled "Good for right now" has a status other than good. This is deterministic and cheap.
  2. A hallway test: show 5 people a night row and a day row.

  It is disconfirmed if testers read an honest empty state as an error more often than they read a night pick as wrong. In that case, a row framed for later beats an empty one.

---

## 6. R4: opening hours

### Queries

| # | Tool | Query | What came back | Seen |
|---|---|---|---|---|
| 7 | flows | checking a place's opening hours in a maps app | Bump, Instagram, Tabby, Grubhub | 9 of 9 (all 4 complete) |
| 8 | flows | trip itinerary warning that a place will be closed on the planned day | Airbnb ×2, Tripadvisor, Polarsteps. A miss for the warning. | 12 of 21 |
| 9 | screens | store is closed right now message offering similar places that are open | 10 screens, 9 apps | 10 of 10 |
| 10 | screens | filter for places open at a chosen day and time | Date and time pickers. A partial miss. | 10 of 10 |
| 11 | flows | Wanderlog viewing a place's opening hours inside a trip plan | 3 Wanderlog flows | 9 of 16 |
| 28 | screens | maps app search filter for opening hours: open now, open 24 hours or a custom day and time | "Open now" and "Open 24h" chips only. A miss for "open at". | 10 of 10 |

### Flows seen

| App, flow | Seen | What the seen screens show |
|---|---|---|
| [Bump, Opening hours](https://mobbin.com/flows/61373606-93b6-47d3-ace8-e20013580cca) | 2 of 2, complete | A pill says open until a time. Tapping it shows the week. The same sheet counts how many people added the place and ranks top visitors. |
| [Instagram, Place information](https://mobbin.com/flows/841bc70c-ae67-4ccc-a31b-6bd05fe80347) | 3 of 3, complete | Says only Closed. The table shows it opens on Saturday evenings only, and no summary says so. |
| [Tabby, Opening hours](https://mobbin.com/flows/f7a361e2-f84d-4577-8ee1-006af6f9274c) | 2 of 2, complete | Open, and when it closes, in one row. A line says the data comes from Google. The weekly table includes hours past midnight. |
| [Grubhub, Restaurant info](https://mobbin.com/flows/3e2c9bda-7710-44d9-b755-d550d8ae9177) | 2 of 2, complete | "Open now" with a Schedule button. Hours are listed separately for delivery and pickup. |
| [Airbnb, Removing from itinerary](https://mobbin.com/flows/934d3843-9c1c-4213-aebd-62706bd1f307) | 3 of 3, complete | The item menu offers Reschedule, Add time and Remove. The confirmation says who is affected. |
| [Airbnb, Adding a place to itinerary](https://mobbin.com/flows/59d1d5cd-2a48-430a-bc43-e37bc02b93d9) | 3 of 6 | No hours on the card when adding. A date chip afterwards. |
| [Tripadvisor, Itinerary](https://mobbin.com/flows/82548f5f-a59d-488f-a5aa-f77c2b30bb8d) | 3 of 3, complete | A duration per item; a count of saves added out of a total. |
| [Polarsteps, Adding a spot](https://mobbin.com/flows/a58f416c-7d65-44f0-bd41-44478a309a9d) | 3 of 9 | A museum planned for 2:37 to 4:37 am, with no warning visible. A "nights planned" count against a total. |
| [Wanderlog, Itinerary](https://mobbin.com/flows/88a3eab3-6cca-496f-a3cb-bca2011df206) | 3 of 4 | Each stop row starts with the planned day's hours, including open all day and hours past midnight. The walking time between stops is shown. Two time chips are out of order and nothing on the screens seen flags it. |
| [Wanderlog, Location detail](https://mobbin.com/flows/0151cdfa-6e3f-49c0-9702-221a685dd0cd) | 3 of 3, complete | The typical time spent at the place, and the planned day's hours with a control to show other days. |
| [Wanderlog, Article detail (plan)](https://mobbin.com/flows/87c2fdfd-a571-4c67-bd86-9f9dc2b463e6) | 3 of 9 | The same fields inside a guide; like and view counts. |

### Screens seen (calls 9, 10 and 28)

| App | What it shows |
|---|---|
| [Uber Eats](https://mobbin.com/screens/e0f35c2d-a1be-4dd9-9aaf-61e727c876e9) | Currently unavailable, with two ways on: similar stores (the first one Sponsored) and Schedule order. A "people reordered" count. |
| [Swiggy](https://mobbin.com/screens/c7e8c772-d38b-48de-904c-b6a8ea1da47a) | Closed, with a short explanation and similar places to order from. |
| [Grab](https://mobbin.com/screens/74d89bcf-3327-4d98-9903-db5d8103e89f) | Closed, with the earliest time you can order for. Two ways on: try another option, or order for later. |
| [Zomato](https://mobbin.com/screens/4e16b8b7-1ab9-4db9-9c0e-4d02c09425e2) | Closed right now, with the reason stated. Similar places open now; notify me; schedule for later. |
| [Starbucks](https://mobbin.com/screens/3fa274e6-fc89-4334-8712-1c5de82a5c4a) | Every store has a red Closed pill. No way on. |
| [Snapchat](https://mobbin.com/screens/ab25314c-b007-44e2-9c0f-68c14e45fe7c) | Closed and a distance; popular times; "you may also like". |
| [Natural AI](https://mobbin.com/screens/b1921cd3-3137-4c51-a25e-27fea0521fac) | Currently closed, and when it opens. |
| [Blank Street](https://mobbin.com/screens/708775bb-d150-4e8d-bbe3-8864c4c3c037) | The selected store is Closed. The nearest locations are listed right under it. |
| [CHOPT](https://mobbin.com/screens/fdce8ba5-1af6-44df-bcad-6e23a644d6f6) | Closed right now, opens tomorrow at a given time. Change location, or schedule an order, with a note explaining the scheduling. |
| [Snapchat](https://mobbin.com/screens/86cb86a1-b065-4b07-b62d-f2e5869793de) | At 3:06 am, a list of 30 restaurants, every one Closed, with heart counts. |
| [Fresha](https://mobbin.com/screens/ef4d88db-668c-4671-a51a-b581b98d0464) | Days you can't book are greyed out. |
| [Peerspace](https://mobbin.com/screens/8bd888b8-97d2-4b38-839b-9a01129e965f) | A calendar and a time range. |
| [Warby Parker](https://mobbin.com/screens/69b6baa5-99c9-4bbd-99af-2eb6b1476390) | Only times that work are offered. |
| [Airtasker](https://mobbin.com/screens/d4d71805-6a74-462d-aeab-17e9f785457c) | An "I'm flexible" option. Morning, midday, afternoon and evening bands, each with its hours. |
| [Partiful](https://mobbin.com/screens/dfa0eb63-b73b-4489-a1b5-e4143c2945da) | A time-zone row under the date and time. |
| [Preply](https://mobbin.com/screens/360edd8e-dfe1-4577-95be-75ad1d1f496a) | Time bands; the button carries a result count. |
| [Redfin](https://mobbin.com/screens/982f1ab4-f062-4de9-acbb-59245229e747) | A day picker and a time picker. |
| [Apple Maps](https://mobbin.com/screens/34b91f2e-489e-451f-8739-e5a771c4905b) | Leave at or Arrive by, then a date and a time. |
| [GetYourGuide](https://mobbin.com/screens/b5735008-2907-4cdb-b079-c57ddaba03bd) | Applied filters shown as removable chips, including a time-of-day band with its hours. A "booked N times" count. |
| [Google Maps](https://mobbin.com/screens/7f63785a-731e-41d9-aeda-34e79f1c8954) | A hotel dates picker. Not hours. |
| [Subway](https://mobbin.com/screens/63000a68-e4ab-4504-8a31-9651267fa851) | "Open Now" is one toggle among other attributes in a filter sheet. Each row shows the day's hours. |
| [Google Maps](https://mobbin.com/screens/cdf52403-8878-40f2-b7cc-126b574c8379) | "Open now" and "Wheelchair-accessible entrance" chips side by side. Rows say Closed and when it opens, or Open 24 hours. |
| [Starbucks](https://mobbin.com/screens/6137bdfc-9652-483d-b11e-15f10d0edcb2) | Distance and the day's hours in one line. A tag says when a service isn't available. |
| [Swarm](https://mobbin.com/screens/77513567-eedd-4652-aeba-3df891f2c7f6) | An "Open now" chip; numeric scores on the pins. |
| [Apple Maps](https://mobbin.com/screens/e47f2f0c-d839-4fc4-b378-5613feb3f1fd) | An "Open Now" chip. Every row says "Open till" a time, or open all day. |
| [corner](https://mobbin.com/screens/85cd09a0-af86-4ab8-9305-576288116ffa) | An "open now" chip beside an audience picker. |
| [My BMW](https://mobbin.com/screens/505872f1-a363-4688-8afb-56658c664d87) | "Open now" and "Open 24h" chips. |
| [lululemon](https://mobbin.com/screens/0930fbca-7de3-43d1-9f96-5c45e9c08c66) | Rows say "Closing soon", or when it opens tomorrow, with the distance. |
| [Ulta Beauty](https://mobbin.com/screens/d2d1115a-e603-4c23-be76-c3fa7a6e313e) | "Store hours: Closed", with no next opening. |
| [Grubhub](https://mobbin.com/screens/340aaeaf-9bbd-4d5b-8c1b-0d97db46b7a7) | An "Open Now" chip on a Boston map, next to a rating filter. |

### Principles

1. **Status and boundary come in one phrase.**
   - [O] Open until 9; Closing soon; Opens at 10 tomorrow; Open 24 hours.
   - [O] Seen in Bump, Tabby, foodpanda, IKEA, Apple Maps, lululemon, Google Maps, CHOPT, Grab and Natural AI.
2. **When closed, the next opening is named.**
   - [O] CHOPT, Grab, Google Maps, lululemon and Natural AI do this.
   - [O] Anti-precedents: Instagram, Ulta Beauty and the Starbucks map say Closed and stop.
3. **A closed place sits beside its ways out.**
   - [O] Later, or similar now: Uber Eats, Zomato, Grab, CHOPT, Swiggy, and Blank Street's nearest locations.
   - [O] Zomato also gives the reason.
4. **The planned day's hours lead each stop.**
   - [O] Wanderlog does this, along with the time people typically spend there.
   - [I] DESIGN.md forbids "people" for counts that aren't people, so Routable would say how long to allow, not how long people spend.
5. **Provenance and caveats are stated.**
   - [O] Tabby says the hours come from Google.
   - [O] IKEA says its predictions don't hold on public holidays.
6. **Hours past midnight are shown as such.**
   - [O] Tabby and Wanderlog do this.
   - [I] It matters for any arrival-time maths that crosses midnight.
7. **Time is chosen in named bands with their hours,** with "leave at" or "arrive by" and an explicit time zone.
   - [O] Airtasker, Preply, GetYourGuide, Apple Maps, Partiful and MUBI GO.
8. **"Open now" is a chip among other filters.**
   - [O] This was true in every map and store list seen.
   - [O] In two searches (calls 10 and 28), no filter for "open at a chosen time" came back.
   - [P] Google Maps has had an hours filter with a custom day and time; it wasn't seen in this run.
9. **No itinerary app seen warns about a stop closed at the planned time.**
   - [O] Polarsteps plans a museum for 2:37 am in silence.
   - [O] Airbnb shows no hours when you add a place.
   - [O] Wanderlog shows hours but flags nothing on the screens seen.

### What it suggests for Routable

- [H] **Each hour word carries its boundary, at the time you'd arrive** (decision 4). The four words stay.
- [H] **A stop that will be closed when you arrive gets two ways out beside it** (decision 5).
- [H] **The walk itself says when one stop will be closed at the planned time.** It names which stop, and when it opens. This is the gap none of the precedents fill, and the arrival-time maths already exists [C].
- [H] **Hours say where they came from and when they were checked** (DESIGN.md already requires it). Holidays need a caveat unless the data covers them [P: Google Places can carry special hours; not checked here].
- [H] **The filter needs counts and a no-results state, and unknown hours stay visibly unknown.** No precedent showed how unknown hours are filtered, so this rule comes from Routable's own design, not from Mobbin.
- [H] **The time choice for another day could use named bands with their hours**, instead of a bare clock. "Arrive by" belongs with the first stop that has hours.
- [H] **Stays are a fixed 45 minutes** (`VISIT_MIN`). If the catalogue has a typical stay for each stop, use it; if not, keep 45 and say so.

### Reject

- **Popularity on place sheets:** "people added it" and top visitors (Bump), reorder counts (Uber Eats), scores on pins (Swarm), heart counts (Snapchat).
- **A sponsored alternative presented as a suggestion** (Uber Eats).
- **Counts against a total:** saves added of a total (Tripadvisor), nights planned (Polarsteps).
- **"Booked N times"** (GetYourGuide).

### Gaps

- **No warning about a stop closed at the planned time** (calls 8 and 11).
- **No filter for "open at"** (calls 10 and 28).
- **Not seen:** how any app counts unknown hours under "Open now".

### Main finding in full: the status with its boundary, and two ways out

- **Observed.** On 19 Dec 2026, 8 of the 30 screens from R4's three screen searches put the status and its boundary in one phrase: Grab, Natural AI, CHOPT, Google Maps, Starbucks, Apple Maps, My BMW and lululemon. IKEA and foodpanda did the same in R3's call 3. CHOPT, Grab, Zomato and Uber Eats put a closed place next to "later" and "similar now". None of the four itinerary apps seen warns about a closed stop.
- **Why it may work.** A boundary turns a status into a plan: you can still make it, or you can come back at 10:30. A way out beside the problem avoids a dead end [I].
- **How it applies.** `lib/availability.mjs` already works out each stop's status when you'd arrive. What's missing:
  - the boundary in the words;
  - a line saying a stop will be closed at the planned time;
  - a way out.
- **What could go wrong:**
  - **Stale hours.** DESIGN.md already requires the checked date.
  - **The walk's story.** Swapping a stop may break a curated walk's story (Q4).
  - **Cost.** Alternatives fetched live from Google would be billed (§13).
  - **Holidays and hours past midnight** could give wrong answers.
- **How to validate:**
  1. Offline, run every catalogue walk through `availability.mjs` for each day of the week and for start times from 8 am to 8 pm. Count how often a stop is closed at arrival, and how many of those cases a reorder or a nearby swap would fix.
  2. Then give 5 testers a Sunday walk and see whether they notice and act on the line.

  It is disconfirmed if almost no walk ever hits a closed stop at plausible times. Then the effort belongs elsewhere.

---

## 7. R5: Walking with

### Queries

| # | Tool | Query | What came back | Seen |
|---|---|---|---|---|
| 12 | flows | choosing who you are traveling with when planning a trip | Invites to named people, not types of company. A miss. | 11 of 14 |
| 13 | screens | travel planner asking who is coming along: solo, partner, friends or family | 10 screens | 10 of 10 |
| 14 | screens | list of dog friendly or kid friendly places nearby | 8 screens (1 repeat of call 9) | 8 of 8 |
| 15 | flows | Spotify creating a Blend playlist with a friend | 3 Spotify flows | 9 of 13 |
| 16 | screens | date night ideas suggested for a couple | 10 screens | 10 of 10 |

### Flows seen

| App, flow | Seen | What the seen screens show |
|---|---|---|
| [Polarsteps, Adding a travel buddy](https://mobbin.com/flows/a0ec16bd-702e-486a-9413-c87786decdb2) | 3 of 4 | States what adding someone does: they see the trip and can add to it, and only the owner can delete it. A count against a maximum. |
| [Pangea, Comparing plans](https://mobbin.com/flows/b4b25719-adaa-43c9-b81f-9fb109fa4eb2) | 3 of 4 | Pick a friend to see where your plans overlap. |
| [Mindtrip, Invite a co-traveler](https://mobbin.com/flows/fd5f7680-f7ae-4e37-bf70-f2e0037c5cbb) | 2 of 2, complete | Invite by link; an owner role. |
| [Pangea, Adding a friend](https://mobbin.com/flows/2c441b9f-5914-4a4a-8817-b859557aad93) | 3 of 4 | Form rows for who, trip type and privacy, with the privacy consequence explained. |
| [Spotify, Creating a blend](https://mobbin.com/flows/e4d6f854-c2ca-43f7-abd0-0d43b841b4d4) | 3 of 7 | A mix named for both people that updates daily. Each track shows a small avatar of whose taste it came from. An upsell card. |
| [Spotify, Create a Blend](https://mobbin.com/flows/488a9ed1-ac3e-4e58-9ed7-03a658b2d1e7) | 3 of 3, complete | Before inviting, a note says what other people will see. |
| [Spotify, Leaving a Blend](https://mobbin.com/flows/cbbeb9ba-954c-4cdc-8963-699e0f29ec9b) | 3 of 3, complete | The menu includes keeping this playlist out of your taste profile, and leaving. |

### Screens seen (calls 13, 14 and 16)

| App | What it shows |
|---|---|
| [Agoda](https://mobbin.com/screens/b5fe9142-f158-4527-85e4-29c8840e2e21) | At onboarding, select all that apply: partner, family, friends, co-workers, yourself. Part of the profile. |
| [Tripadvisor](https://mobbin.com/screens/8b0823fb-5f4d-455c-bc5a-7ec4c50b799e) | A step in an AI itinerary wizard: choose one of solo, partner, friends or family. |
| [Natural AI](https://mobbin.com/screens/ac29b5a4-f994-402f-a266-a07f8525e355) | Add a traveller manually. |
| [Scoot](https://mobbin.com/screens/8bc536ad-cfe1-4fbe-a4da-0076864b7162) | Travel companions counted against a maximum. |
| [Cherrypick](https://mobbin.com/screens/47728060-c6a2-4e5f-8825-b0b074798ba3) | Steppers for adults, children and infants. |
| [GetYourGuide](https://mobbin.com/screens/768809c1-cfb0-4b5a-a32f-39407afc0658) | Context chips for date and number of travellers under the search, each opening its own picker. |
| [Skyscanner](https://mobbin.com/screens/1ee66f5b-cb3a-488b-a227-8383e2ccaa42) | Reviews split by traveller type: solo, couple, business, family, group. |
| [Vrbo](https://mobbin.com/screens/9fbab476-8372-4797-9da2-2314b4b8dc1a) | Adult and child steppers, and a pets checkbox whose label says only pet-friendly places will be shown. |
| [Finch](https://mobbin.com/screens/28c58dc6-b23d-4ed8-b3c2-fc1d8c4f5ee5) | States what a goal buddy will be able to see. |
| [Pangea](https://mobbin.com/screens/527d4e35-0750-4dfa-ac9d-433c02dfb125) | Identity chips at onboarding, with kids, with pet, with family, with partner and with friends kept separate. |
| [Zomato](https://mobbin.com/screens/4280a697-6c3d-4acd-985d-6517d9066693) | A pet-friendly collection. |
| [Snapchat](https://mobbin.com/screens/ccc2c284-f372-4ac9-9a73-7baa09940502) | Rows marked Closed, Open now or Closing soon, plus a "Family Friendly" chip and save counts. |
| [Shangri-La Circle](https://mobbin.com/screens/28e2e6a1-9567-4b72-9e1d-62f973e7674e) | Not relevant. |
| [Google Maps](https://mobbin.com/screens/7822e6d1-d8f2-405f-8a40-e2e1e730808f) | A park's attributes grouped as accessibility, amenities (toilets, picnic tables), children (good for kids, playground) and pets (dog park, dogs allowed), with a link to update the place. |
| [World of Hyatt](https://mobbin.com/screens/5ccffbd8-130a-4529-8a99-10e02ccf9725) | Family activities, with hours given in the prose. |
| [corner](https://mobbin.com/screens/0d0eb519-b1ec-469a-a939-5d6f3625604b) | Friends' saves on the map; "friends only" and "open now" chips. |
| [Bump](https://mobbin.com/screens/587ff3d3-2ac1-4ee4-9c44-9c8faad84632) | Visit counts. |
| [Hinge](https://mobbin.com/screens/cd7aeb49-8b9a-41ea-8a2b-6735c48c1b73) | Pick three date ideas, among them a walk, dessert and a museum, plus an optional timeframe. |
| [Tock](https://mobbin.com/screens/8187d061-20a5-4c24-90f2-8942efefcb44) | A seasonal collection. |
| [Co–Star](https://mobbin.com/screens/5f822834-bb51-4940-b7fe-49a79f8a0e73) | Ideas marked as what each partner wants; a paywall. |
| [Zesty](https://mobbin.com/screens/de944649-41cf-49a1-b7d5-e281390792eb) | Thumbs up and down, plus follow-up chips such as "opens late?" and "outdoor seating?". |
| [Swiggy](https://mobbin.com/screens/571174da-8457-4b79-8576-5525951e2387) | An urgency badge. |
| [Spotify](https://mobbin.com/screens/73a631b5-aa7d-4a73-ad82-849f74ae7177) | Says how often the list updates. |
| [OpenTable](https://mobbin.com/screens/17d5c53d-c25e-42fd-9dbf-9365d5c660c0) | Says the AI may make mistakes. A one-line reason, and only times you can actually book. |
| [Airbnb](https://mobbin.com/screens/b961fe67-3637-4f52-bbf5-56f79595571e) | A context pill with dates and guests; a "Popular" badge. |
| [Posh](https://mobbin.com/screens/5c20ce16-eee3-499b-be2d-3184297f8934) | A row reason saying it was inspired by your recent picks. |
| [Abode](https://mobbin.com/screens/cd83344d-39d1-4943-9243-bdf42621df43) | Not relevant. |

### Principles

1. **Two models were seen.**
   - [O] A single choice for one trip (Tripadvisor), or a multi-select identity in the profile (Agoda, Pangea).
   - [I] Choosing per walk is closer to "context". An identity set at onboarding is the questionnaire DESIGN.md and the programme reject.
2. **Context is visible and editable where the results are.**
   - [O] GetYourGuide's chips and Airbnb's pill do this.
3. **The app says what a choice does.**
   - [O] Vrbo says pets filter.
   - [O] Polarsteps, Spotify, Finch and Pangea say who will see what.
4. **Constraints are separate from company.**
   - [O] Vrbo (pets, children's ages), Cherrypick, Google Maps' attribute groups and wheelchair chip, and AllTrails' chips.
5. **Company changes the kind of thing suggested, not only the order.**
   - [O] Hinge's date ideas include a walk and dessert.
   - [O] Zesty's follow-ups are about the moment: open late, outdoor seating.
   - [O] OpenTable offers only times you can book.
6. **Shared taste is attributed and kept apart.**
   - [O] Spotify marks whose taste each track came from, and lets you keep a shared mix out of your own taste profile.

### What it suggests for Routable

- [H] **Keep one chip, say in words that it reorders, and settle "Family"** (decision 6, Q2).
  - If "Family" means kids, kid-relevant facts matter more than a tag. The facts: a playground, toilets, short legs between stops.
  - Treat those facts as constraints with an honest "unknown", not as a nicer ranking.
- [H] **Company is stored per walk, not in the profile.** A walk done with others shouldn't silently teach solo taste. [C] Taste currently ignores company (§12, original hypothesis 7).
- [H] **Constraints are handled separately and say when they filter**, if the founder allows it (Q3). Data and cost come first (§13).
- [H] **For a date, the walk's ending may matter more than its tag** (§12, original hypothesis 8). `whatNowLine` already words a date's first stop as dessert, a drink or a view [C].

### Reject

- **A wizard step or an identity set at onboarding** (Tripadvisor, Agoda, Pangea).
- **Counts against a maximum** (Scoot, Polarsteps).
- **A paywall on date ideas** (Co–Star).
- **"Popular"** (Airbnb), **urgency** (Swiggy), **visit counts** (Bump).
- **Friends' saves on the map as proof of quality** (corner).

### Gaps

- **No per-outing company choice** in a city, walking or nearby context changed the recommendations on any screen seen. The closest is Tripadvisor's wizard step.
- **Call 12** returned invites to named people.

### Main finding in full: company is context, and constraints are a different thing

- **Observed.** On 19 Dec 2026, the apps that handle children, pets or access all treat each as its own dimension: Vrbo, Pangea, Google Maps and AllTrails. Vrbo says in plain words that pets filter. Routable's one chip mixes two meanings of Family [C].
- **Why it may work.** Company shifts preferences, which are soft. Kids, a dog and step-free access change what is possible, which is hard. Mixing the two either hides walks that would work or shows walks that won't [I].
- **How it applies:**
  - the Walking with chip;
  - `COMPANY_TAGS` and `rankForCompany`;
  - the +3 company term in `discoverPicks`;
  - `whatNowLine`.
- **What could go wrong:**
  - **Data gaps.** Dog and step-free facts are unknown for most stops; a filter would mostly say "unknown".
  - **Privacy.** Storing "has kids" as a trait is a privacy risk.
  - **Clutter.** Constraints can grow into a form.
  - **Cost.** Google attributes may cost more (§13).
- **How to validate:**
  1. **Catalogue audit (cheap).** Count how many stops have kid, dog or step-free facts. If fewer than about 30% do, a constraint filter isn't worth building yet.
  2. **Label test.** Ask 5 people what "Family" means to them.

---

## 8. R6: off route

### Queries

| # | Tool | Query | What came back | Seen |
|---|---|---|---|---|
| 17 | flows | going off route during hike navigation | 4 AllTrails flows. A miss for the alert. | 11 of 12 |
| 18 | screens | navigation screen alerting that you are off route | 7 screens. No live alert. | 7 of 7 |
| 19 | flows | walking directions rerouting after a wrong turn | AllTrails ×2, Apple Maps, Placify | 12 of 14 |
| 20 | screens | turn-by-turn navigation banner showing rerouting or wrong turn | Normal turn banners. A miss. 3 repeats of the lead's session-1 screens. | 10 of 10 |
| 21 | flows | skipping a stop while following a multi-stop route | Apple Maps (a repeat), Google Maps ×3 | 12 of 19 |
| 29 | screens | hiking map showing your position away from the planned trail line during navigation | Maps and activity screens. No off-route state. | 10 of 10 |

### Flows seen

| App, flow | Seen | What the seen screens show |
|---|---|---|
| [AllTrails, Switching a route](https://mobbin.com/flows/3dcf4a58-082f-405c-aba5-2acea258ebda) | 3 of 4 | The menu of a paused activity includes switch route, navigation settings and GPS details. Switching keeps the activity running, and a "clear route" option exists. |
| [AllTrails, Navigate](https://mobbin.com/flows/22b24924-3f91-481c-bff8-158db63ee4e2) | 2 of 2, complete | Explore with Kid-friendly and Dog-friendly chips. The Navigate tab shows time, distance and remaining. |
| [AllTrails, Navigate](https://mobbin.com/flows/81f58b1a-86cb-4db1-8924-c654e80c1b74) | 3 of 3, complete | A route preview with distance, climb and time, then Download or Start. |
| [AllTrails, Navigate (Free)](https://mobbin.com/flows/f29e8fff-7885-4156-a7c7-e82e2e402f61) | 3 of 3, complete | Explains that Start keeps you on the route. |
| [AllTrails, Turning on alerts](https://mobbin.com/flows/5216c8ea-4943-4678-8842-f17314e4b571) | 3 of 3, complete | Wrong-turn alerts belong to the paid tier, with separate toggles for a banner on the map and a push notification. |
| [AllTrails, Updating alerts notifications](https://mobbin.com/flows/0341d512-5269-48af-bf52-3e3a947ee06b) | 3 of 3, complete | A paused activity with Resume and Finish; the toggles being changed. |
| [Apple Maps, Deleting a stop](https://mobbin.com/flows/cc8c1fde-e7d6-4a16-8132-5bc160877c2c) | 3 of 3, complete | Swipe to delete a stop; the route options and arrival times are worked out again. |
| [Placify, Reordering routes](https://mobbin.com/flows/6834ff6c-6c7b-47c4-b40e-855d9c254ec2) | 3 of 5 | Hold and drag to reorder; distance and time recomputed. |
| [Google Maps, Adding a stop](https://mobbin.com/flows/567ab5c5-b0c8-4b8d-bb3b-124a878d6cbe) | 3 of 7 | An editable list of stops with an × on each and the total trip time. |
| [Google Maps, Adding a stop](https://mobbin.com/flows/bbaabf92-6f06-47c2-901b-f7e816d48f0e) | 3 of 5 | Search along the route. Each candidate shows how many minutes its detour adds. |
| [Google Maps, Reordering destinations](https://mobbin.com/flows/83b452f2-802e-4454-b63d-c429b8721f99) | 3 of 4 | An × on each stop; the total is recomputed. |

### Screens seen (calls 18, 20 and 29)

| App | What it shows |
|---|---|
| [komoot](https://mobbin.com/screens/f8bc26da-f426-43ad-b584-794c365a4b56) | When a planned route leaves known paths, a choice: keep the original line (navigation may suffer) or snap to known paths (more reliable, less exact). Each option states its trade-off. |
| [komoot](https://mobbin.com/screens/b6b32589-9583-40ce-9dc9-8663b19c0586) | Alerts before the trip: where on the route guidance will be limited, and for how far. |
| [Gojek](https://mobbin.com/screens/f01a9739-fd60-484a-ae9e-acb2d4aeca46) | After the trip, a short report on whether live tracking was right. The options include an icon that jumped around and a route that was off. |
| [Strava](https://mobbin.com/screens/0da8fa91-b369-4b30-8b30-6e52298a514a) | A route builder says plainly when it can't route to a point. |
| [Oura](https://mobbin.com/screens/f6f2d90d-8779-4044-9820-57cd9209722a) | Explains in plain words why a workout has no route data. |
| [Lime](https://mobbin.com/screens/a56e4246-f040-462e-9230-77507ef82d8e) | A ride in progress with a "Reroute" button on the map that the rider presses. |
| [Setel](https://mobbin.com/screens/abb1bcc3-1e3e-4cfe-a523-a32871f760f1) | Not relevant. |
| [Apple Maps](https://mobbin.com/screens/5b99038d-ac51-4c30-a539-470bd53d4726) | A normal turn banner. |
| [Grab Driver](https://mobbin.com/screens/a8f2e305-d713-4008-95e0-922cfd91bb56) | Repeat. A normal turn banner. |
| [Google Maps](https://mobbin.com/screens/86e04d51-cdf4-4f8d-bded-6f70d4f2ecc5) | A "head" direction, then the next turn. |
| [Transit](https://mobbin.com/screens/af4d2b4f-4b4d-4640-885f-56ad354548be) | Steps describe each stretch: busy road or residential street. |
| [Grab](https://mobbin.com/screens/699363da-045c-4dbb-80f3-4ed394f29195) | Repeat. A turn banner with a skippable tip. |
| [My BMW](https://mobbin.com/screens/19fc1247-fb9d-46bb-906f-a4b664fd14af) | A trip summary with stops. |
| [Keeta](https://mobbin.com/screens/471fc40b-8597-4733-a51f-366a46cdd257) | A straight arc labelled with the distance between two points, drawn instead of a street route. |
| [Apple Maps](https://mobbin.com/screens/1a88868e-ac3a-438e-bca7-3669070e8a3f) | Repeat. A normal turn banner. |
| [Google Maps](https://mobbin.com/screens/62d0f6f4-27c5-4244-8bfb-b65d7bc994d8) | "Toward" a street, then the next turn. |
| [Google Maps](https://mobbin.com/screens/9f434dc8-43b2-408c-8968-a17483fcd66f) | The same, with a mic. |
| [komoot](https://mobbin.com/screens/e9781c6c-38ff-411e-bf70-250b54af3cb7) | A planned route drawn with solid and dotted stretches. [I] The dotted stretches may be the off-path ones; no legend was visible. |
| [AllTrails](https://mobbin.com/screens/9bdfdc8b-df34-4b03-b5f1-c9b8b3ccacf7) | An explore map. Not navigation. |
| [Rivian](https://mobbin.com/screens/db6fa36e-da01-46d5-8dcf-ea166869982f) | Not relevant. |
| [WHOOP](https://mobbin.com/screens/73c1062e-4963-4669-bb1a-bd4260d1d32b) | An activity map with no planned line. |
| [Runna](https://mobbin.com/screens/a9be85d2-3da4-4d34-b23f-15174fd848de) | GPS signal-strength bars shown before Start. |
| [Sunlitt](https://mobbin.com/screens/a47620a7-1014-4fda-95d0-e05d3cd93d8f) | Not relevant. |
| [Apple Maps](https://mobbin.com/screens/df5d8db9-24cd-4061-9dd4-71329416d216) | Building a custom route. Not off route. |
| [Oura](https://mobbin.com/screens/56fdddee-5ee8-4120-9232-26d920b584ed) | A recorded GPS track that zig-zags across building outlines: city GPS noise made visible. |
| [komoot](https://mobbin.com/screens/60277028-a982-462d-97e1-215221cae335) | Map layers and an elevation profile with a position marker. |
| [AllTrails](https://mobbin.com/screens/917b8dcf-2987-4652-be88-724bafc0c04e) | Navigation in progress: the position arrow sits inside a wide accuracy halo, and "Remaining" shows a dash. |

### From the web, because Mobbin had no live off-route state

**AllTrails help pages.**
- **Pages:**
  - [Wrong-turn alerts](https://support.alltrails.com/hc/en-us/articles/37213407013908-Wrong-turn-alerts);
  - [Turn-by-turn directions](https://support.alltrails.com/hc/en-us/articles/50085350563476-Turn-by-turn-directions).
- **Not opened.** Both pages refused the fetch (HTTP 403). The en-gb copy refused as well.
- **Source of the claims.** Everything below comes from search-result summaries, so it is unverified [W, snippet only]:
  - an alert comes after about 50 m off the trail;
  - it can show on the lock screen and a watch;
  - tapping it silences it while you stay off route, and it returns once you rejoin and leave again;
  - it belongs to the paid tiers;
  - safety alerts are not turned off by push settings;
  - turn-by-turn tells you that you're off the trail but does not reroute; you follow the line back.
- **Conflict.** A review snippet says the alert comes within several feet, which contradicts the 50 m figure.
- **Not worked around.** Firecrawl is a paid tool, so it was not used.

**PubMed** [W]. According to PubMed, Merry & Bettinger (2019, *PLoS One*) found that an iPhone 6's horizontal position error averaged about 7 to 13 m across urban settings ([doi:10.1371/journal.pone.0219890](https://doi.org/10.1371/journal.pone.0219890)). It covers one phone model, one city and one year; dense downtown blocks may be worse.

**Apple Maps.** A web search for Apple's off-route behaviour found nothing usable.

### Principles

1. **Alert channels are separate opt-ins.**
   - [O] AllTrails offers a banner on the map and a push notification as separate choices.
   - [O] It charges for them. Routable should reject the paywall: help when lost is a safety feature.
2. **Rerouting is something the person asks for, or doesn't happen at all.**
   - [O] Lime offers a reroute button.
   - [W, snippet] AllTrails' turn-by-turn doesn't reroute; you go back to the line.
   - [I] Neither makes automatic calls to a routing service.
3. **Skipping a stop removes it and recomputes the time.**
   - [O] Apple Maps and Google Maps.
4. **Changing the route doesn't end the activity.**
   - [O] AllTrails.
5. **Quality of guidance is said before the trip, and the trade-off is a choice.**
   - [O] komoot does both.
6. **The quality of the position fix is visible, and gaps are explained.**
   - [O] Runna shows signal bars, AllTrails shows an accuracy halo, and Oura explains missing data.
   - [O] Oura's own track shows how noisy city GPS is.
7. **A straight line with its distance works as a fallback visual.**
   - [O] Keeta.
8. **Asking afterwards whether tracking was right** is optional and low priority.
   - [O] Gojek.

### What it suggests for Routable

- [H] **Say it in words, on screen.** Anything beyond the screen is opt-in. No buzz is promised (DESIGN.md).
- [H] **Detect by distance from the leg's line, not only by "walking away from the turn".**
  - Count only fixes no vaguer than `ROUGH_FIX_M` (35 m).
  - Require the condition to hold for several fixes.
  - Start testing near 50 m: the AllTrails snippet suggests it, and a typical phone error of 7 to 13 m leaves a margin. Tune it by replaying recorded walks (§12, original hypothesis 2).
  - The check must not depend on the compass being on [C].
- [H] **Offer three ways out:**
  1. head back to the line, with an arrow and the straight-line distance (Keeta);
  2. skip to the next stop, reusing `skipStop` and its Undo [C];
  3. open this leg in Maps, reusing the pocket hand-off. Apple Maps or Google Maps then reroutes at no cost to Routable [P: map links need no API key or billing; the engineer should confirm].
- [H] **An "I meant to" choice** silences the message until the person is back on the line, as AllTrails does.
- [H] **Progress is kept.** Being off route never ends or resets the walk, and a skipped stop is never described as missed (DESIGN.md: no denominators).
- [H] **Low priority: warn before the walk** about a long leg or weak guidance, as komoot does.

### Reject

- **Off-route help behind a paywall** (AllTrails).
- **Automatic rerouting through a paid routing API.**
- **Push notifications by default.**
- **Promising a buzz.**

### Gaps

- **No live off-route state on Mobbin** after six calls (17, 18, 19, 20, 21, 29).
- **The AllTrails help pages could not be read** (403).
- **Apple Maps' off-route behaviour was not found.**
- **Three screens in call 20 and one flow in call 21 repeated** earlier results.

### Main finding in full: being off route is a choice to offer, not an error to flag

- **Observed.** On 19 Dec 2026, no off-route screen came back. The pieces that do exist:
  - opt-in channels (AllTrails);
  - a reroute the person presses (Lime);
  - skip with recompute (Apple Maps, Google Maps);
  - the activity kept on a route switch (AllTrails);
  - a warning before the trip (komoot);
  - visible fix quality (Runna, AllTrails).
- **Why it may work.** A city walker off the line is lost, detouring on purpose, or done with this stop [I]. Offering all three avoids guessing. City GPS noise means any alert must be gated by accuracy and by how long the condition lasts ([W] PubMed above; [O] Oura's track).
- **How it applies:**
  - `wrongWay` (compass only, wordless) [C];
  - `skipStop`, which already has Undo;
  - the pocket hand-off to Maps.
- **What could go wrong:**
  - false alarms among tall buildings;
  - reading the phone while crossing a street;
  - web push on iPhone needs the app installed to the home screen [P];
  - the cost of paid routing, if anyone takes the shortcut of calling it.
- **How to validate:**
  1. Replay 10 to 20 recorded team walks in Boston through the detector at several distance and persistence settings. The walks are recorded on the team's own phones, with consent, and kept local. Count false alarms per km.
  2. Then a street test with 3 people, each making one deliberate detour.

  It is disconfirmed if every setting that catches a real wrong turn within 150 m also gives more than one false alarm per walk.

---

## 9. R10: colour cameos and noticing

### Queries

| # | Tool | Query | What came back | Seen |
|---|---|---|---|---|
| 22 | flows | BeReal taking a photo after the daily notification | 3 BeReal flows | 9 of 13 |
| 23 | flows | identifying a plant or animal by pointing the camera at it | AllTrails, Google Lens ×2 | 9 of 21 |
| 24 | flows | guided mindful walk with prompts to notice your surroundings | stoic. ×3, Tolan | 13 of 24 |
| 25 | screens | journaling suggestion based on a recent walk, place visited or photo | 10 screens | 10 of 10 |
| 26 | screens | message card shown on screen during an active walk or run workout | Workout screens. No noticing prompt. | 10 of 10 |
| 27 | screens | photo challenge prompt asking you to capture something specific | 4 screens | 4 of 4 |

### Flows seen

| App, flow | Seen | What the seen screens show |
|---|---|---|
| [BeReal, Friends (home)](https://mobbin.com/flows/a53c1481-2ab1-4050-a9c1-ed3ec1710845) | 3 of 6 | A banner asks you to turn on notifications so you post on time. The feed is blurred until you post. Afterwards, a closing line tells you to get back to real life. |
| [BeReal, Dynamic Island](https://mobbin.com/flows/205b4430-ff3f-4481-a89a-10ea3c006f13) | 3 of 3, complete | A countdown. The expanded view adds warning icons and says your friends are waiting. After the window closes, a "Late" label. |
| [BeReal, Uploading a profile picture](https://mobbin.com/flows/dbb4c877-f199-4627-9934-d568aa401004) | 3 of 4 | Not relevant. |
| [AllTrails, Scanning a plant](https://mobbin.com/flows/44c47bb8-10ee-40cd-a119-436044ffe3d0) | 3 of 9 | A scan button on the trail map. Results give each candidate's probability (24%, 23%) and let you page through ten candidates. For an obvious sunflower, the top candidate is a different plant. |
| [Google, Google Lens](https://mobbin.com/flows/342610b6-f0af-4f0a-b680-d2459ee8b415) | 3 of 6 | Camera modes. Not relevant. |
| [Google, Searching Google (Google Lens)](https://mobbin.com/flows/bc240849-11c8-4457-a44f-7bf136243673) | 3 of 6 | An answer that hedges what the image appears to show; visual matches with thumbs up and down. |
| [stoic., Completing an exercise (walking meditation)](https://mobbin.com/flows/39c34c63-77e8-412b-8d8a-b7e58a223d1d) | 4 of 12 | Walking meditations as a category you choose before going. A reflection question. An audio session with a timer and 15-second skips. A numbered series. |
| [stoic., Walking meditation](https://mobbin.com/flows/aade9b8a-cb8f-4c2e-b3bb-6422b28b6b64) | 3 of 3, complete | Themed walks chosen before setting out: gratitude, decisions, and one that asks you not to focus on anything. |
| [Tolan, Prompts](https://mobbin.com/flows/78f260cf-c599-46d5-b996-8bd3a553ed83) | 3 of 6 | A prompt card with a close button above a character world; a badge counts the prompts waiting. |
| [stoic., Meditate](https://mobbin.com/flows/d4c1c0d6-b2c3-4076-a97e-a4e747139f8c) | 3 of 3, complete | Exercises browsed by time of day, and an unguided session with interval chimes. |

### Screens seen (calls 25, 26 and 27)

| App | What it shows |
|---|---|
| [How We Feel](https://mobbin.com/screens/d8e58142-43ac-49d4-a363-46cfe3428046) | A reflection prompt with two exits of equal weight: finish, or go deeper. |
| [Finch](https://mobbin.com/screens/f2812cba-fcbe-4442-b923-3f04070b625b) | A savouring prompt with two small concrete examples under it, which lowers the bar. Also an energy count. |
| [Headspace](https://mobbin.com/screens/7e7e9cd1-86d6-457f-b1ca-46e45ec8227c) | A chat check-in with thumbs. Marginal. |
| [Liven](https://mobbin.com/screens/669ac762-a281-48f5-a5a6-77306ff28a75) | A "suggest a question" control above the prompt. |
| [pillowtalk](https://mobbin.com/screens/8e846c17-2fcd-4906-8a40-630c8c6839e2) | A streak flame with week dots; the choice of typing or speaking. |
| [WHOOP](https://mobbin.com/screens/dd8e85ed-1535-4040-8cc0-9e9a34976288) | A yes/no checklist about yesterday. A form, not a gentle prompt. |
| [Paired](https://mobbin.com/screens/f9bac67c-388f-4401-a9f4-36c5b2250eff) | A suggestion card you can close, on a timeline whose entries can optionally have a place and photos. |
| [Calm](https://mobbin.com/screens/2d07dcbd-8188-48eb-9d04-68fc5f75a514) | Tells you you can refresh to find the right prompt for today. |
| [stoic.](https://mobbin.com/screens/95604d14-dea5-43f5-939f-189c1ece701f) | Prompt cards with share, write and refresh. |
| [Bond](https://mobbin.com/screens/1e24c65e-edee-4512-8623-ecbb73686c12) | A suggestion whose reason names a real past item of the person's; a memories count. |
| [Future Pro](https://mobbin.com/screens/7de377d1-5154-4ea1-b124-a7f96aa3717b) | A banner you can close, saying when the coach is unavailable and why. |
| [Life Reset](https://mobbin.com/screens/70b6bdaf-8e8f-4a73-a849-643af4cc1863) | At the end of a section, asks whether to repeat it, with a plain, neutral way to decline. |
| [Bevel](https://mobbin.com/screens/8804685c-da7a-481d-8eaa-d726115dff03) | A mid-workout menu: pause, reorder, data source, settings, discard. |
| [Gymshark](https://mobbin.com/screens/d4306cc7-2f80-4648-8635-e2c8f4abac3d) | Not relevant. |
| [Ladder](https://mobbin.com/screens/8971e5f3-9914-42cd-95bc-df9c3ac11581) | Teammates working out, with cheers. Social pressure. |
| [Google Health (Fitbit)](https://mobbin.com/screens/db9f6c48-cf28-40bb-92ee-fa1541ae8d8b) | Not relevant. |
| [Ultrahuman](https://mobbin.com/screens/5fad3d2c-5723-4f47-98e1-b72abc2fdf20) | During a walk, one status chip under the timer: a single calm line, not a card. |
| [Tempo](https://mobbin.com/screens/332bd7b7-3fac-4e2e-b5c6-eb00ecc4c0a6) | Not relevant. |
| [Runna](https://mobbin.com/screens/f2cf0281-e030-4637-a19c-996b689f0353) | During a run, a short card when a segment ends. The next segment is shown, and GPS bars are visible. |
| [WHOOP](https://mobbin.com/screens/1ab96197-e803-4dc5-87bc-dd96a54913eb) | Not relevant. |
| [Jomo](https://mobbin.com/screens/062abce9-a40d-4d97-9aa6-f916e299b8d1) | "Prove with a photo" to complete a habit. |
| [BFF](https://mobbin.com/screens/12c21fc3-d184-48c0-84f3-ed7b2868f8c3) | Photo prompts, each with its own ×, and one with a built-in escape (or the one you dream of). |
| [Hinge](https://mobbin.com/screens/32e6a226-d45d-4261-a508-ce4168ffa1e2) | A prompt added to a photo afterwards, with a claim that prompts get more likes. |
| [pliability](https://mobbin.com/screens/df180f34-d2f5-4f02-9fad-3e3921b0da70) | A camera pose guide that waits until you're ready. |

### Principles

1. **Don't claim what wasn't perceived.**
   - [O] AllTrails shows probabilities and alternatives; Google Lens hedges.
   - [C] Routable's cameo claims a sighting it never made.
2. **Noticing can be a kind of walk chosen beforehand, not an interruption.**
   - [O] stoic.
3. **Swapping or skipping a prompt is free.**
   - [O] Refresh in Calm and stoic., "suggest a question" in Liven, an × on each prompt in BFF, and close buttons in Paired and Tolan.
4. **The prompt lowers its own bar.**
   - [O] BFF builds in an escape; Finch gives small examples.
5. **Prompts are grounded in the person's real past.**
   - [O] Bond and Paired.
6. **Interruptions come at boundaries.**
   - [O] Runna's card comes when a segment ends.
   - [O] Life Reset asks at the end of a section, with a neutral way to decline.
   - [P] Research on interruptions suggests that interrupting at a breakpoint costs less (Iqbal and Bailey's work). Not checked in this run.
7. **The state shown during the activity is one calm line.**
   - [O] Ultrahuman.
8. **Close the loop, then let go.**
   - [O] BeReal's closing line is the one part of BeReal worth keeping.
9. **Looking at the phone lowers noticing.**
   - The earlier report cites Hyman et al. on phone use while walking ([doi](https://doi.org/10.1002/acp.1638)) and Diehl et al. 2016 on photos raising enjoyment ([doi](https://doi.org/10.1037/pspa0000055)). See `/Users/poklacki/bostonhacks/reports/Routable engagement and retention research.md`, around lines 144 and 195–196. Not checked again here.
   - [I] A prompt read once and then pocketed fits better than one that keeps eyes on the screen.

### What it suggests for Routable

- [H] **The cameo invites, and never reports** (decision 8). The Super Plan's copy idea is the model. Dismissing already exists (`onDismiss`, `app/plan-detail.jsx:356`) [C].
- [H] **The archive shows what the person saw.** Today any photo taken while the cameo is up is filed as that colour and "caught" [C]. Let the person confirm it, or read the colour from the photo on the phone (§12, original hypothesis 5).
- [H] **Timing: offer the colour at the start of the walk, or on arriving at or leaving a stop**, which are natural boundaries. Keep "never near a turn" (§12, original hypothesis 3).
- [H] **Safety.** "Calm" only checks the distance to the next turn [C]. It doesn't know about crossings [I]. Moments in a stop's garden or square are safer than moments on the pavement.

### Reject

- **BeReal's mechanics:** a countdown, "friends are waiting", a "Late" label, and nagging to turn on notifications.
- **A photo as proof** (Jomo).
- **Claims about outcomes** (Hinge).
- **Streaks and points** (pillowtalk, Finch).
- **Social pressure** (Ladder).

### Gaps

- **No noticing prompt during an activity on Mobbin** (calls 24 and 26).
- **No Seek or iNaturalist flows came back** (call 23).
- **No photo prompt during an activity** (call 27).

### Main finding in full: an invitation, not a report, and skipping costs nothing

- **Observed.** On 19 Dec 2026:
  - the one camera precedent shows its uncertainty (AllTrails, 3 of 9 seen);
  - the walking precedent is chosen up front (stoic., complete);
  - prompts can be swapped or closed (Calm, stoic., Liven, BFF, Paired, Tolan);
  - the clearest reject is BeReal's countdown flow (complete).
- **Why it may work.** A claim the person can disprove — "nothing blue turned up" — costs trust. An invitation keeps the choice with them. A boundary lowers the cost of interrupting [P].
- **How it applies:**
  - the cameo text in `app/walk-moments.jsx:121`;
  - the seeded colour in `lib/prompts.mjs`;
  - the shot's `cameo` field and Profile's colour strip.
- **What could go wrong:**
  - **No one notices it.** Invitations may simply be ignored. DESIGN.md wants the cameo rare and optional, so low uptake is acceptable, but it may not justify the code.
  - **Safety.** Taking photos while walking.
  - **Wrong colours.** Extracting colour from a photo may mislabel it.
- **How to validate.** A street test with 6 to 8 people, each walking twice in a counterbalanced order: once with the cameo offered at the start, once with it mid-stretch. Measure:
  - colour photos taken;
  - whether they recall the colour at the end;
  - how intrusive it felt, on a 1 to 5 scale.

  It is disconfirmed if the mid-stretch cameo clearly wins on noticing with the same intrusiveness.

---

## 10. Principles across the five journeys

1. **Say the boundary, not only the state.**
   - Time: until 9, opens at 10:30, closes soon.
   - Space: "+4 min" for a detour.
   - (R3, R4, R6)
2. **Every automatic decision can be seen and undone where it happened.**
   - Undo in place, Suggest Less, keeping something out of your taste, time-limited hides.
   - (R3, R5, R6)
3. **Uncertainty is shown, not hidden.**
   - A probability (AllTrails), "based on Google" (Tabby), a holiday caveat (IKEA), "may make mistakes" (OpenTable), weak guidance warned of (komoot), GPS gaps explained (Oura).
   - Routable's "Hours unknown" already follows this. The cameo breaks it.
4. **The way out sits next to the problem.**
   - Closed place: later, or similar now.
   - Off route: back, skip, or Maps.
   - Night: say so.
5. **Interruptions come at boundaries, are opted into channel by channel, and never use countdowns or social pressure.**

---

## 11. Patterns rejected (all journeys)

| Pattern | Seen in | Why rejected |
|---|---|---|
| Popularity as a reason or as quality | Amazon, TikTok, happn, Hypelist, Bump, Uber Eats, Snapchat, Swarm, Airbnb | DESIGN.md: no popularity as quality, and never "people" for counts that aren't people. |
| Scarcity and urgency | Eventbrite, Swiggy, BeReal's countdown | Manipulative. A walk has no stock. |
| Counts against a total, streaks, points, a fit percentage | Mindvalley, Polarsteps, Tripadvisor, Scoot, Lovi, pillowtalk, Finch | DESIGN.md: no denominators, streaks or percentages. |
| A sponsored item presented as a suggestion | Uber Eats | Fake neutrality. |
| Social pressure | BeReal ("friends are waiting"), Ladder | Pressure, not motivation. |
| A photo as proof | Jomo | Turns noticing into a test. |
| A paywall on safety | AllTrails wrong-turn alerts | Help when lost isn't a premium feature. |
| A wizard or an identity set at onboarding | Tripadvisor, Agoda, Pangea | The programme and DESIGN.md say no questionnaire. |
| Claims about outcomes | Hinge ("more likes") | False social proof. |
| A confirmation that doesn't say what changes | Deepstash | Leaves the person guessing. |
| "Closed" with no next opening | Instagram, Ulta Beauty, Starbucks | A dead end. |
| A reason that contradicts the status | Genie | Breaks trust. |

---

## 12. Original hypotheses, ranked by expected user value × confidence

These are hypotheses that come out of this research, not patterns copied from the apps.

| # | Hypothesis | Value | Confidence | Cheapest honest validation | Disconfirmed if |
|---|---|---|---|---|---|
| 1 | **Fit the hours by reordering (R4).** Many walks with "A stop is closed" could be made good just by changing the stop order or the start time. One tap to do that beats a warning. | High | Medium | Offline, with no users and no billed calls. Run every catalogue walk, for each day of the week and each hourly start from 8 am to 8 pm, through `availability.mjs`, trying each stop order. Count the closed cases fixed by (a) a reorder, (b) starting an hour earlier or later, (c) neither. | Fewer than 10% are fixed by a reorder. Then drop reordering and keep a swap and "another day". |
| 2 | **Off route is a choice (R6).** Most city detours are on purpose: a café, a nicer street. Three ways out, plus silence after "I meant to", serve walkers better than an automatic reroute. | High | Medium-low. There is no Mobbin precedent, and the share of deliberate detours is unknown. | Replay 10 to 20 recorded team walks, kept on the phone, through a line-distance detector at 35, 50 and 75 m, needing the condition on 2, 3 or 5 fixes in a row. Then 3 people on the street, each making one planned detour. | Every setting that catches a real wrong turn within 150 m also raises more than one false alarm per walk. |
| 3 | **Noticing chosen at the start (R10).** Offering the colour before the walk, or when arriving at the first stop, gets as much noticing as a card mid-stretch, with less intrusion. | Medium | Medium | 6 to 8 testers, two short walks each, in a counterbalanced order. Measure colour photos taken, recall of the colour, and intrusiveness on a 1 to 5 scale. | The mid-stretch card clearly wins on noticing with the same intrusiveness. |
| 4 | **Dismissals are about the moment (R3).** Most "no" to a Right now pick is about now (too far, too late, wrong company), not about the walk. So "not today" should be a separate choice from "not for me". | Medium | Medium | A 10-minute card test with 5 people: 6 picks in 3 situations. They dismiss what they would, and say why. | Most reasons are about the walk itself. Then keep the permanent hide and add only Undo. |
| 5 | **The archive shows what the person saw (R10).** Label cameo photos by the person's own confirmation, or by reading the colour from the photo on the phone, not by the seeded colour. | Medium-low | Medium | Run a simple main-colour extraction on 30 street photos taken for a colour, and compare it with two people's labels. | Agreement is under 70%. Then ask the person with one tap, or drop the label. |
| 6 | **A heads-up before the walk (R4, R6).** One line before starting names the walk's known risks: a stop closed at arrival, hours unknown, a long leg. | Low-medium | Medium | Count how many catalogue walks would show the line at common start times. | More than half would. Then it is noise. |
| 7 | **Company shouldn't teach solo taste (R5).** Taste learned from walks done with others ranks solo picks wrongly. | Medium | Low. There is no data yet. | [C] Already confirmed: taste ignores company. Once 20 or more accounts have walks with mixed company, compare their taste with and without those walks. | The categories don't differ by company. |
| 8 | **Company changes the ending (R5).** For a date, a walk that ends at an open stop for dessert, a drink or a view gets chosen more often than one that is merely tagged "Date". | Medium | Low | 5 couples, paired cards: the same walk with two different endings. | No preference. |

---

## 13. Privacy, sync and billing

- **R3.**
  - Explanations reuse signals Routable already has: company, taste and hours. Nothing new is collected.
  - A time-limited "not today" needs an expiry on each hidden entry. `taste.notFor` is profile data, so if profiles sync through Supabase, the stored shape changes and the sync work under review needs to know. Check with the lead before changing it, since the reviewers are in `Routable-sync`.
- **R4.**
  - Alternatives drawn from the walk catalogue, which is already loaded, cost nothing.
  - Alternatives from Google Places Nearby Search would be billed per call [P]. They would also have to go through `lib/api-budget.mjs`, the mock, and the dev pill.
  - Hours keep their checked date.
- **R5.**
  - Company stays per walk. Don't store "has kids" or "has a dog" as a trait of the person.
  - Kid and dog facts from Google Places [P: fields like `allowsDogs`, `goodForChildren`] may push the request into a more expensive tier. Check pricing before asking for them, and prefer facts in the catalogue.
- **R6.**
  - Detection runs on the phone, from location the walking screen already uses. Nothing new leaves the device.
  - No paid rerouting. Hand-off links to Maps need no API key [P, to confirm].
  - Replaying recorded walks to tune the detector uses the team's own walks, with consent, kept local. Raw tracks are not stored by default in production.
  - How off-route events would be counted belongs to the other researcher's analytics work.
- **R10.**
  - Reading the colour from a photo runs on the phone and needs no upload beyond the photo the person already saves.
  - If the `cameo` field's meaning changes from the seeded colour to the colour seen, old shots need either a migration or a note. `lib/your-boston.mjs:44-50` already handles older shots without the field.

---

## 14. Searches that missed

| Call | Asked for | Got instead |
|---|---|---|
| 4 | The "why am I seeing this" sheet | Settings (X), the creator side (TikTok), history (Reddit), a feed order (Nextdoor). Instagram's row turned up in call 5, but not where it leads. |
| 6 | Things to do tonight, picked for the time | Event marketplaces with dates and nothing for "tonight" |
| 8 | An itinerary warning that a place is closed on the planned day | Itineraries with no hours at all (Airbnb, Tripadvisor, Polarsteps) |
| 10 | A place filter for "open at a chosen day and time" | Booking date and time pickers |
| 12 | Choosing a type of company | Invites to specific people |
| 14 | Kid- or dog-friendly places | 7 new screens; one Snapchat repeat from call 9 |
| 17, 18, 20, 29 | A live off-route alert or rerouting state | Route building, settings, ordinary turn banners, activity maps. Call 20 repeated three screens from the lead's session 1 (Grab Driver, Apple Maps, Grab). |
| 21 | Skipping a stop during a route | Useful results, but the Apple Maps flow repeated call 19 |
| 23 | Seek- or iNaturalist-style identification | AllTrails plant scan (useful) and Google Lens (marginal) |
| 26 | A noticing prompt during a walk or run | Workout screens |
| 27 | A photo prompt during an activity | 4 screens, none of them during an activity |
| 28 | A custom day-and-time hours filter | Only "Open now" and "Open 24h" chips |

**Not attempted:**
- Apple Journal's suggestions;
- audio-guided runs: audio can't be seen in screenshots;
- a no-results state for filters, which overlaps the other researcher's sparse-areas work;
- R11, which was not in this brief.

---

## 15. Method and commands

**Mobbin.** 29 calls: 15 `search_flows` and 14 `search_screens` in deep mode. All were iOS, with output destination "doc", jpg images, and the same generic task intent, which contained no project or personal details.

**Other tools:**

| Tool | Use | Result |
|---|---|---|
| Web search | 2 searches: AllTrails wrong-turn alerts; Apple Maps off-route | The first gave summaries only; the second gave nothing usable. |
| Page fetch | 3 fetches of the AllTrails help pages | All refused with HTTP 403. |
| PubMed | 1 search and 1 metadata fetch | Merry & Bettinger 2019. |

**Local, read-only.**
- `grep` and `sed` over:
  - `lib/discover.mjs`, `lib/availability.mjs`, `lib/route-filters.mjs`;
  - `lib/heading.mjs`, `lib/prompts.mjs`, `lib/your-boston.mjs`, `lib/what-now.mjs`, `lib/google-mock.mjs`;
  - `app/page.jsx`, `app/nav-banner.jsx`, `app/walk-moments.jsx`, `app/plan-detail.jsx`, `app/route-list.jsx`, `app/profile.jsx`;
  - `DESIGN.md` and `PROGRESS.md`.
- One evaluation of a pure function, with no server and no network:

  ```
  node --input-type=module -e 'import { minutesLeft } from "./lib/discover.mjs"; …'
  → Sun 00:30 1230 · 03:00 1080 · 06:00 900 · 12:00 540 · 20:30 60 · 23:00 60
  ```

**Not used:** Firecrawl (it's a paid tool), the app server, live Google, and screenshots of Routable.
