# Release hardening: what was checked, fixed and left open

21 December 2026. Branch `feat/hardening`, from `f4515d1`. **Live since the evening of 21 December**, app and database, at the founder's word (PROGRESS, Op 84). The rest of this report is as it was written just before that, so "on this branch" and "not live" below mean then.

**The words used here.** *Verified*: a named test or a direct observation shows it. *Partially verified*: tested, with the gap named. *Not tested*: said plainly. *Deferred*: left out on purpose, with the reason. All testing used made-up people, a pretend Google and the real database rules running on this computer. No phone, no second real account and no walk outside was part of it.

## 1. Summary

The social features were in better shape than most first releases: who can see what was already decided by the database, not by the screens. The faults were in the cases between the cases: someone blocked, removed, reported or changing their mind while someone else was looking.

- **19 defects fixed**, 8 of them serious for someone's safety, privacy or control, plus some small ones. None was a way to read everyone's data.
- **An independent reviewer then found six significant faults, all in the new moderation work.** Those are fixed too, each with a test (section 10).
- **Moderation can now be done.** Before, reports went into a table nobody was looking at, and handling one meant writing SQL. Now there is a Reports page in Settings for the people you name, with a record of each decision and a way to undo it.
- **The Feed's lists load faster** at every size measured, and going back to it from a walk asks for nothing again. A walk's comments cost a little more, for safety (section 8).
- **The 17-step journey in your brief passes** on four separate phones, from the first friend request to a deleted account, with a direct database attempt behind each "can't".

**My recommendation:** put this version live, go through the same journey on two real phones, and only then invite friends and testers. **Keep Community closed until** this version is live, someone looks at reports every day, there is a contact address, and the guidelines are approved. It is open today, with nothing in it. The switch is yours; I didn't touch it. *You decided to keep it open (section 13).*

## 2. Where it started

| | At `f4515d1` |
|---|---|
| Unit and database tests | 756 of 756, none skipped |
| Browser tests | 493 of 493 (475 main, 18 social) |
| Production build | Passes |
| Live database, read only | Same rules as the code. 8 accounts, 11 guests, 5 shared walks (none public), no comments, no reports, Community on |

So the starting tests were all green while the defects below were there. Each fix began with a test that failed.

### What state each feature is in

| Feature | State |
|---|---|
| Finding, walking and finishing a walk; Me, Your Boston, replay | Implemented and verified with pretend Google. Not proven on a phone or outside |
| Friends, Friends feed, sharing with friends or by link, comments, "I'd walk this" | Implemented and verified on the real rules. Live in the older version |
| Community | Same. Live and open, empty |
| People's pages, blocking, reporting | Implemented and verified. Live in the older version |
| Planning together, conversation, suggested places | Implemented; partially verified: live updates between two real phones aren't covered by any test |
| Reports page, record of decisions | New on this branch, verified, not live |
| Deleting an account | Implemented and verified, including a lost connection halfway. Never run against the live site |
| Events on a day | Partial: you can add your own. City listings aren't connected; Ticketmaster needs approved access |
| Usage data | Implemented, switched off, waiting for your decision |
| Syncing between devices item by item | Written, not applied, waiting (`20261219190100`) |
| Terms, Privacy Policy, Guidelines | Drafts only. The pages don't exist |
| Personal recommendations | Yours; left alone |

## 3. Defects found

"High" means someone's safety, privacy or control was affected. "Medium" means the app said or did something untrue. "Low" is everything smaller.

### High

| # | What happened | Now |
|---|---|---|
| H1 | You blocked someone, and their comments vanished for you but stayed on your walk for everyone else, where you could no longer see or remove them | A comment shows only while its author can see the walk |
| H2 | You made a public walk friends-only, and strangers' comments stayed on it; the strangers couldn't take their own words back | They go from view with the stranger. Your own words are always yours to delete |
| H3 | Someone deleted a reported walk, and the report turned into one about the person, losing what was reported. They could share the same walk again | The report keeps what was reported, and a walk that was hidden can't be shared again. They could still make a new one that says the same; the answer to that is to hold the person back |
| H4 | You took someone off a walk, and any other member could invite them straight back | Only the person who started the walk can |
| H5 | The live-update channel told any listener which account had left which walk | It carries a random number instead |
| H6 | In Community, the next walk lay over the open menu of the one above, so **Block couldn't be pressed** | The menu is on top |
| H7 | There was no way to handle a report without SQL, no record of who decided what, and accounts made a minute ago could hide anyone's walk | Section 6 |
| H8 | You couldn't block someone from their comment or message if they had no walk to open | Report or block is under everything a person writes |

### Medium

| # | What happened | Now |
|---|---|---|
| M1 | A walk its owner took down stayed in your Feed if you had scrolled past the first page | It goes from any page |
| M2 | A walk open on your phone stayed readable, with a comment box, after it was taken down | Its page says "This walk isn't available" |
| M3 | Two people asking each other at the same moment got an error | They become friends |
| M4 | Accepting a request that had been taken back looked as if it worked | It says so, and the request goes |
| M5 | One walk with a damaged route ended Community for everyone | That walk is skipped |
| M6 | Two quick taps on "Edit with friends" made two walks | One |
| M7 | Taking someone off a walk happened at the first tap | It asks first, and the list follows at once |
| M8 | Photos went blank after their link ran out | They get a new link |
| M9 | A friend request could take a minute to show after opening the Feed | It is there when the Feed opens |
| M10 | An invitation didn't show on coming back to the app | It does |
| M11 | Two reports arriving at the same moment didn't count each other, so a third report could fail to hide a walk | They wait for each other. Reproduced on a real Postgres server by taking the fix out |

### Low

In dark mode the stops on route thumbnails, the edge of message bubbles and the outline of a reported message were invisible, and words showed through the tab bar. The minute-by-minute check asked four questions where one was enough. The legal drafts described blocking and reporting wrongly. Blocking someone from their comment said it had failed when only the refresh had.

## 4. What was changed

- **Three database files:** `20261222024448_social_safety`, `20261222024546_moderation_workflow`, `20261222024601_feed_cost`. They delete nothing.
- **App:** Feed, friends, a person's page, a shared walk, a planned walk and its conversation, Settings, and the new Reports page. Same design, no redesign.
- **For you:** [looking after Community](../operations/community.md), a runbook. Every SQL command in it was run on a scratch copy, and one of the tests runs its "put everything back" line straight from the page.
- **Legal drafts** corrected to match the app. Still drafts.

**Order for going live:** the app first, then the three database files in number order (the last one fails if it goes before the first). The new app works with the old database and the old app with the new one. The one gap: a tab left open on the old version won't notice someone being taken off a walk until it's reopened.

## 5. Security and privacy

Who may do what, **tried rather than described**: each kind of account attempts each action against the real rules. It is a test now ([access-matrix.test.mjs](../../supabase/tests/access-matrix.test.mjs)), so a change that opens a door fails.

**A shared walk.** "Held back" is someone a moderator has stopped; a "guest" uses the app without an account.

| | owner | friend | stranger | blocked | moderator | held back | guest | signed out |
|---|---|---|---|---|---|---|---|---|
| Read the walks someone finished (their history) | yes | · | · | · | · | · | · | · |
| See a walk for friends | yes | yes | · | · | · | · | · | · |
| See its photo | yes | yes | · | · | · | · | · | · |
| Comment on it | yes | yes | · | · | · | · | · | · |
| See a walk for everyone | yes | yes | yes | · | yes | yes | · | · |
| See its photo | yes | yes | yes | · | yes | yes | · | · |
| Comment on it | yes | yes | yes | · | yes | · | · | · |
| Say "I'd walk this" | yes | yes | yes | · | yes | yes | · | · |
| Change who sees it | yes | · | · | · | · | · | · | · |
| Take it down | yes | · | · | · | · | · | · | · |
| Remove a friend's comment from it | yes | yes | · | · | · | · | · | · |
| Report it | · | yes | yes | · | yes | yes | · | · |
| Find the owner by username | · | yes | yes | · | yes | yes | · | · |
| Ask to be friends | · | · | yes | · | yes | · | · | · |
| Start planning a walk with friends | yes | yes | yes | yes | yes | · | · | · |
| Join a walk planned together by its link | yes | yes | yes | · | yes | · | yes | · |
| Read reports | · | · | · | · | yes | · | · | · |
| Decide a report | · | · | · | · | yes | · | · | · |
| Add yourself as a moderator | · | · | · | · | · | · | · | · |

A friend can remove their own comment; nobody can remove another person's except on their own walk.

**A walk planned together.**

| | owner | may edit | may only suggest | guest by link | held back | invited | removed | blocked | stranger | moderator | signed out |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Open a walk planned together | yes | yes | yes | yes | yes | yes | · | · | · | · | · |
| Change its stops or name | yes | yes | · | yes | · | · | · | · | · | · | · |
| Read its conversation | yes | yes | yes | yes | yes | · | · | · | · | · | · |
| Write in it | yes | yes | yes | yes | · | · | · | · | · | · | · |
| Suggest a place | yes | yes | yes | yes | · | · | · | · | · | · | · |
| Add a suggested place | yes | yes | · | yes | · | · | · | · | · | · | · |
| Decide who may edit | yes | · | · | · | · | · | · | · | · | · | · |
| Accept an invitation to it | · | · | · | · | · | yes | · | · | · | · | · |
| Take someone off it | yes | · | · | · | · | · | · | · | · | · | · |

- **Someone held back** can't share, comment, write, add or accept friends, start or change a walk with friends, or join one by link. Strangers can't find them, their picture is hidden, and links they had posted stop working. What stays: their friends, and people already on a walk with them, still see their name; a friend can invite them, and then they can read that walk but not write; an "I'd walk this" from them counts, without a name.
- **Blocking** closes both directions at once: walks, photos, comments, messages, search, requests and invitations. On your planned walk the other person leaves; on theirs, you do. **Two exceptions, on purpose:** a walk shared *by link* still opens for anyone with the link, because a link asks for no account. And if you're both on a third person's walk you both stay on it, without seeing each other's messages.
- **Deleting an account** removes the profile, walks, shares, comments, messages, friendships, blocks, planned walks and files. If the connection drops halfway it says so and can be finished. Reports about the person go too.
- **Location:** a shared walk holds named places, rough minutes and the day. No home, no GPS position, no route and no time of day. Nothing shares by itself, and nobody can follow anyone.
- **Moderators** see only what was reported and never who reported it. From a conversation they see the reported message, not the conversation. Only you can make someone a moderator, from the database.

Not checked: Supabase's own Auth, Storage and Realtime services under attack, and leaked-password protection, which is off because it needs the paid plan.

## 6. Moderation and running it

| | Before | Now, on this branch |
|---|---|---|
| Seeing reports | SQL | Settings › Looking after Community › Reports |
| Deciding | SQL, no record | Keep, hide or put back, with a note; each one is recorded. If someone else decided first, your press is refused and you see how it stands |
| What was said | Only the latest report's copy | Every version that was reported, so editing buries nothing |
| A report about a moderator | Nothing stopped them deciding it | They don't see it and can't decide it |
| Stopping a person | SQL | Hold back (section 5). Undone the same way |
| Three reports hide something | Any three accounts, even new ones | Not accounts under a day old, not guests, not people whose reports are mostly dismissed. What you kept can't be hidden again unless it changes |

Still true: **nobody is told when a report arrives**, so someone has to look. If you are the only moderator, reports about you wait until you check with the SQL in the runbook. Three older accounts acting together can still hide a walk until you do.

## 7. How the social parts feel now

- Someone you're planning with, or who commented on your walk, can be reported or blocked from their own words.
- Coming back to the app shows requests, invitations and changes at once, and keeps your place.
- A dropped connection keeps what you were reading, says so, and Retry brings the rest. An unsent comment or message says it wasn't sent.
- Confirmation only where something is hard to undo: removing, blocking, holding back, deleting.
- No streaks, counters to chase, notifications or endless scroll were added. The Feed still shows 20 walks and stops until you ask for more.

## 8. Performance

Measured on this computer with 600 made-up accounts and 5,000 walks. Both columns come from one run, on the final code. The database here is slower than Supabase, so **compare the columns with each other, not with real life**.

| The question | Before | Now |
|---|---|---|
| First 20 walks in Community | 513 ms | 419 ms |
| First 20 from friends | 534 ms | 436 ms |
| Community, 1,000 walks down | 278 ms | 15 ms |
| 200 comments on one walk | 4 ms | 23 ms |

Comments cost more because each one is now checked against who may see it (H1). That is worth it at 200 comments, the most a walk shows.

- Opening Community with photos fetches 8 pictures instead of 20; the rest come as you scroll.
- Going back to the Feed from a walk asks for nothing. The check each minute asks 1 question instead of 4.
- No new Google requests anywhere.
- The app is about 3 kB larger to download, compressed (under 0.5%).

Not measured: a real phone, a real network, the real database under load.

## 9. Test results

| | Start | End |
|---|---|---|
| Unit and database | 756 | **795**, all pass, none skipped |
| Two people at the same moment, on a real Postgres 17 | 9 | **11**, all pass |
| Guards that stop agents touching production | 7 | 7, all pass |
| Main browser suite | 475 | **475**: 474 in the full run, and one timing check that failed there and then passed 12 times out of 12 (below) |
| Social browser suite | 18 | **43**, all pass |
| Production build | passes | passes |
| Accessibility (automatic WCAG A and AA checks, light and dark, 320 px wide) | pass | pass, with the Reports page added |
| Design detector | 2 notes | the same 2: the cream background and one gradient, both part of the brand |

**The 17 steps** are one test, [release-matrix.social.spec.mjs](../../e2e/release-matrix.social.spec.mjs). Every step is done in the app. One shortcut: Cy's own walk in step 15 is put in the database directly, to give Ana something to block Cy from.

**Expectations that changed, and why**
- *social.test.mjs:* one line makes the pretend reporters nine days old. Three accounts made the same minute used to be able to hide a walk; that was the fault (H7), so the test now uses older accounts.
- *talk.test.mjs:* the test for merging Feed pages was replaced, because the function it tested had the fault in M1.
- *feed-cost.test.mjs:* the owner of a hidden walk now sees the comments under it, so the rule it checks says so. That was a mistake of mine, found by the review.
- Tests written during this work were tightened after the review: the access table now fails if an attempt breaks instead of counting it as "no", and the last of the 17 steps checks what the moderator sees.
- No other expectation was changed or removed. The setup in *social.spec.mjs* moved to a shared file, word for word.
- **The one that failed in the full run** checks that no usage data is sent until its notice has been on screen for a second. It starts counting when the test notices the sentence, which on a busy computer can be late. Nothing in that code changed on this branch, and repeated on the same commit it passed every time. It's a fragile test worth fixing one day; I left it as it was.
- One older test can skip itself when a card isn't in view. It didn't.

**Failure and recovery, tested:** offline, slow and failed requests in the Feed, comments, messages, joint edits, moderation and account deletion; two tabs; a page reloaded while sending; two people adding the same place; an expired photo link; an account deleted elsewhere.

## 10. Independent review

One reviewer, separate from the work, given the brief and the commits but not my reasons. It ran the tests itself and wrote its own attacks. **No critical findings. Six significant ones, all reproduced, all fixed:**

| | What it found | Now |
|---|---|---|
| S1 | "Hold back" promised more than it did: the person could still join walks by link, rename one, post a link with a title of their choice, and be found | Closed in the database, on the tables themselves rather than screen by screen. The wording lists what stays |
| S2 | Someone writes a threat, edits it to something harmless, a second report comes in, and the moderator sees only the harmless words | Every reported version is shown and recorded |
| S3 | A moderator with an old page open silently undid a newer decision | Refused, and the page shows how it stands |
| S4 | The runbook's emergency switches named a file that your `.env.local` overrides, so they would have done nothing | Corrected, for both ways you deploy |
| S5 | The runbook's "put everything back" closed waiting reports as dismissed, so honest reporters would stop counting | It leaves them waiting |
| S6 | A moderator could decide a report about themselves | Refused, and not shown to them |

Its smaller points were fixed too, or are in section 12. Two of those were also faults I had introduced: a refresh could undo "Show more", and the owner of a hidden walk couldn't see or remove the comments under it. It did **not** check real phones, the live site, live updates between phones, or its own pass with a screen reader. It also did not see the fixes: those rest on the tests, 11 of them new since the review. I didn't ask for a second round; your brief says not to loop for a perfect score.

## 11. Commits

| Commit | What |
|---|---|
| `2487abe` | Close ways round the social rules |
| `6ab97a1` | Keep the Feed, friendships and planning true when things change underneath |
| `9c1df76` | Give the people who look after Community a way to do it |
| `ff3119f` | Make the Feed cost less, and fix four details that vanished in the dark |
| `d8e653d` | Walk the whole release through on four phones, and fix the three things it caught |
| `ed2c53d` | Someone held back can't reach new people either, and who may do what is a test |
| `6fe0696` | Test that a message survives a reload while it's on its way, and arrives once |
| `be8d79f` | Make holding someone back, deciding and the record do what they say (Gate 5) |

The commit after these adds this report and the entry in `PROGRESS.md`. All on `feat/hardening`, on this computer only.

## 12. What is still limited

- Live updates between phones are simulated by "coming back to the app". The real channel is untested with these changes.
- If deleting a photo's file fails when you stop sharing, the file stays in storage. Nobody else can open it.
- Search by username has no limit on how often one account may ask. Photo uploads per account have no limit either.
- After you decline a request, the same person can ask again, up to 40 requests a day in all. Blocking stops it.
- A request or invitation sent before someone was held back stays until it's answered.
- Coming back to the app after leaving it reads again every Feed page you had scrolled to. Fine at today's size.
- A guest you took off a walk by mistake can't be invited back unless they make an account.
- Someone removed for bad behaviour can make a new account with another email.
- Reports disappear with the account that was reported.
- Switching all social features off also hides "Delete my account". The runbook says to use the narrower switches.
- No age question is asked anywhere.

## 13. Decisions for you

1. ~~Community: close it for now, or keep it open?~~ **Decided 21 December: "Keep it open".** I had recommended closing it until the four conditions in the summary were met. Until this version is live, reports show only in the SQL editor: [what that asks of you](../operations/community.md#community-stays-open).
2. ~~Put this version live?~~ **Decided 21 December: "Put it live".** Done the same evening.
3. **Who looks at reports, and how often?** Two people if you can: nobody decides a report about themselves.
4. **A contact address** for privacy and safety messages.
5. **The legal drafts:** a lawyer, and the facts only you know.
6. **How long to keep reports and decisions.** No rule was invented.
7. **A minimum age,** and whether to ask for it.

## 14. Still to be tried in the real world

- The 17 steps on two real phones with two real accounts, one on mobile data.
- A conversation with both phones open: do messages arrive by themselves?
- Losing signal in the middle of a message, a photo and an account deletion.
- iPhone Safari: the keyboard over the comment box, the camera, the app returning after an hour in the background.
- VoiceOver on the Feed, a comment and Reports.
- A real walk in Boston, planned by two people and shared afterwards.
- The Feed on the real database with real distances.

## 15. What I'd do next

1. Put this version live, name a moderator, set the contact address. The live site already has these social features, with the faults in section 3.
2. Before inviting anyone: two phones, one evening, the 17 steps. It's the largest gap and the cheapest to close.
3. Tell the moderator when a report arrives. An email a day would do.
4. Limits on username search and photo uploads, before Community grows.
5. Then the legal pages.
