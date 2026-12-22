# Usage data: ready, and off

**One question:** does ontheway help people find a walk, finish it, and remember it? If a number doesn't help answer that, we don't collect it. Time in the app and number of opens aren't measured.

Built and tested, **not live**: the code ships switched off (`NEXT_PUBLIC_ANALYTICS`), and its tables aren't in the database. Design: `docs/designs/2026-12-19-p0-analytics-foundation.md`. What we'll decide from it, fixed before any data: `docs/memos/go-no-go-measurement.md`.

Live today is only `walk_events`: one row when a walk starts and one when it's finished, by day. That alone can answer the 31 January question.

## What was checked on 22 December, against today's app

| Asked | Answer |
|---|---|
| Does it still fit the app, after the new Feed, Me and Settings? | Yes, once merged. Three things had moved and are fixed: Google's prices, map loads weren't counted, free photo lookups were |
| Can the same walk count twice? | No. Each has one id; a retry or reload is dropped by the database |
| Does our own testing get in? | Automated browsers and development builds send nothing. The team's accounts and browsers go on a list, **which must be filled in first** |
| Guest makes an account, or signs out? | A walk stays with whoever took it. Signing out removes the tester code, so the next person isn't counted as the tester |
| Can people say no? | Yes: a line the first time, and in Settings a switch with what's sent beside it. Someone in a European time zone sends nothing |
| Delete my walk history | Also deletes that person's usage data |
| Download my walks | Doesn't include it. Someone who asks for theirs is answered by hand: a gap to close before a public release |
| Can someone fake it? | Yes, partly: some events need no sign-in. Totals over everyone are only a hint; the ten testers' walks aren't open to that |

**Allowed but never sent:** 17 kinds of event have a place in the list and no code that sends them (such as opening the End panel, or why a walk was left). No figure needs them, so they weren't added. **When reading:** a walk that was left behind shows as a start with no end.

## Before switching it on

In this order. Every line needs the founder's yes.

1. Apply the change to the database ([deploy-and-rollback.md](../architecture/deploy-and-rollback.md)).
2. Fill the team's list. Make the testers' codes with `node scripts/tester-codes.mjs 12`; it prints codes and the line that saves them. Which code is whose stays on paper or in a private sheet.
3. Add this to the privacy policy, once approved. **The draft says today that there's no analytics, which would become untrue:**

   > **Usage data.** ontheway sends us what you do in the app, with the date: walks you open, make, start and finish, how long they take, what you save, share or delete, and errors. It carries an ID for your browser, your account if you sign in, and your code if you're a tester, so it isn't anonymous. It never includes your name, your location, the time of day, or your photos and notes. We use it only to see whether the app helps people walk. You can turn it off in Settings, and Delete my walk history deletes it. We delete it after 13 months.

   The words are Settings' own. The 13 months is what the clean-up function does, and **someone has to run it each month** (`select private.analytics_prune();`).

4. Set `NEXT_PUBLIC_ANALYTICS=on` and deploy.
5. Look at one day of events before the first tester starts.

**To stop:** take the switch out and deploy again, or at once, in the database:

```sql
revoke execute on function public.log_events(jsonb) from anon, authenticated;
```

## What it can't tell us

Ten people show that the loop works, or where it breaks. They don't show how many people come back. Say "4 of 10", never "40%".
