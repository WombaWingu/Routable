# From an application to an experience: what was built

21 December 2026. Live at [ontheway.one](https://ontheway.one) as `7e4962d`.

**In short:** the brief's three stages, the new logo and its opening, a cleaner Settings and the social features for friends are live. Community, where walks are shown to everyone, opened later the same day. Everything was tested with made-up data. Nobody has yet used the social features with two real accounts, and nothing here has been shown to bring people back.

![Settings, Me, another person's page, and a conversation on a planned walk](experience/screens.jpg)

*Test screens with made-up people: Settings, Me, another person's page, and a conversation on a planned walk.*

## What's live and what isn't

| | State |
|---|---|
| Map, finishing a walk, replay, Me, Your Boston, Settings, logo | Live |
| Sharing with friends or by link | Live |
| Comments, "I'd walk this", people's pages, talk on a planned walk, reports, blocking, deleting an account | Live since today, for people with an account |
| Community: walks shown to everyone with an account | Live, opened later the same day. Empty until someone shares a walk with everyone |
| Terms, Privacy Policy, Guidelines | **Not on the site.** Drafts in [docs/legal](../legal/README.md) need a lawyer and facts only you know |
| Usage data | **Off.** Nothing is sent |

## What was built

**Finding and walking**
- "Start here" cards no longer show black areas: each has its own drawing under the photo.
- The dark notches behind the sheet's rounded corners are gone.
- Lists slide when stops move, titles travel from card to page, and Back returns you to the same place.
- A finished walk is saved first, then drawn. Its replay plays only when you ask.

**Me and Your Boston**
- A hand-drawn map of the city that fills in as you walk. A neighborhood appears only once you have reached a stop inside it.
- Neighborhoods, months, photographs, journeys, saved walks and lists. **By month now comes right after Neighborhoods.**

**Settings**
- Nine headings became five panels: Account, Look and feel, Privacy and sharing, Your data, Help and about.
- Each choice sits on its own row, and longer explanations are one small note or their own page.

**Friends**
- Walks start private. You choose friends, a link or everyone, and can edit or take a walk down later.
- A shared walk opens into its stops, words, photo and replay, with comments and "I'd walk this".
- Another person's page holds only what they shared with you. There is no public version of Me.
- A walk planned together has a private conversation. Someone suggests a place, and a person who may edit adds it.

**Logo**
- City Thread draws itself in 1.8 seconds while the app loads, and steps aside as soon as the app is ready.

## How privacy is enforced

The database decides who sees what, not only the screens.

- A shared walk holds named places, rough minutes, the day, your words and one photo if you add it. It has no home, GPS position, route or time of day.
- Comments, messages, requests and reports have daily limits.
- Three separate people reporting the same walk, comment or message hides it until someone decides.
- Blocking ends every way the two people could see each other.
- Deleting an account removes the profile, walks, shares, comments, messages and friendships.

## What was checked

- **Automatic tests:** 756 unit and database tests, 475 browser tests and 18 social tests. Turning social on broke six browser tests, because their pretend server didn't know the new Feed. They were corrected and pass. The whole set was not run again in one go after that.
- **The real database:** 100 rules, functions and permissions match the tested copy. A rehearsal with six made-up people gave the expected answer to all 26 questions, then was undone. The counts of people, shares and friendships are unchanged.
- **The live site:** it runs this version with social on, and refuses anyone who isn't signed in.
- **Independent review:** one, before the social features went live. Its 12 findings, several of them ways round the social privacy rules, were fixed. One small point was left on purpose: a suggested place shows no Google photo, because each one is billed. Nobody independent has reviewed the fixes or today's changes.

One change touched existing data: the five walks already shared lost their time of day and kept their date.

## What nobody has checked

- Two real accounts on two phones: friend request, comment, message, report, deleting an account.
- Messages arriving at once. If the live connection fails, the app asks again every 15 seconds.
- A real walk in Boston, real photographs, and how it moves on a real phone.
- Google's own map under the new sheet, because opening it is billed.

## What needs you

1. **Someone to read reports.** Nobody is assigned. In Supabase, open the SQL editor and run `select * from private.moderation_queue;`. Until someone looks, only the three-report rule acts.
2. **A lawyer's reading of the three texts.** Community opened before that and before anyone was assigned to reports.
3. **A try with two phones**, for the list above.

## Undoing it

- **Only Community:** in the Supabase SQL editor, `update private.app_switches set is_on = false where name = 'community';`. Public walks are hidden from strangers at once, and nothing is deleted.
- **Only the social features:** set `NEXT_PUBLIC_SOCIAL=off` in `.env.production` and push to `main`. The database can stay as it is.
- **Everything from today:** `wrangler rollback 7db8b227-ffbe-40f4-811e-468c637e09e4`. The next push to `main` publishes again.

The full record is in [PROGRESS.md](../../PROGRESS.md), Ops 73 to 82.
