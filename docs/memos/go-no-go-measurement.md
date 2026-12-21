# Go/no-go measurement (31 January 2027)

The gate: by 31 January 2027, ten testers from outside the team finish a walk, and at least one of them starts a second, different walk without being prompted.

This is a **feasibility check, not a retention result**. Ten to thirty people can show that the loop works end to end and where it breaks. They cannot show a repeat rate, an A/B lift or product-market fit. Report counts with their denominators ("4 of 10"). Never report a bare percentage.

## Decided before any data (19 December 2026)

The founder fixed these rules before the first outside tester and before analytics was switched on, so they can't be tuned to the results. Sources: PROGRESS.md decisions 12 and 15; the reasons are in `docs/reviews/2026-12-19-p0-specs-review.md`, F5.

- **The gate above governs 31 January, as written:** a *start* of a *different* walk, on a later day, unprompted by the team.
- **The 30-day north star** (decision 12) is a different measure: a *completed* walk on a later day within 30 days of the first completion. The same route counts, and so do the app's own prompts; only the team's prompts are excluded.
- **Each is reported next to the other, never instead of it.** So are the variants: a different route only, self-prompted only, and partial walks with 2 or more stops.
- **Who counts.** Only enrolled testers count toward the gate. Each tester opens a personal link once, and their events carry that tester code. The table linking each code to a name stays in the tester sheet, never in the database. Numbers for all traffic are secondary.
- **Switching off.** Someone who switches analytics off sends one last "analytics off" note and nothing after it. From that day they count as *not observed*, not as *not returning*.
- **What the gate is.** On 31 January it is an existence check with counts and their denominators ("1 of 10"), not a rate: most testers' 30-day windows will still be open.
- **Testers stay guests** (decision 17). A tester's walks are found through the guests and accounts that have carried their code. Safari can clear a browser's storage after 7 days away, which loses the code, and an app added to the home screen may not have it at all. Walks made in such a browser count only once the tester re-enters the code in Profile or reopens their personal link (decision 19). If they never do, those walks are missing, and missing walks can only push the gate toward "no". Reported next to the gate: how many codes were re-entered in Profile, and how many people (guests and accounts) and how many browsers each code covers.
- **Which walks count for a tester** (decision 19). Every walk on or after their enrolment day, by any guest or account in the app that has carried their code. The enrolment day is the first day any of them carried it. This includes walks made after the code was lost, once it's typed back in, and walks after signing out and back in to the same account. Signing out clears the code from that browser, so a shared browser can't pass it to the next person: a new guest who walks there afterwards counts only once the code is entered again. Walks from before the enrolment day don't count, so a walk from before someone became a tester can't make their enrolment walk look like a return. Codes are random, 10 letters, so nobody can join a tester by guessing one. Each code is personal, and the tester sheet says so. (Wording made exact on 19 December, before any data: this said "browser" where the rule as decided and built counts guests and accounts; PROGRESS Op 27.)
- **Activation and social conversion count browsers, not people** (decision 18). Counting people split each guest into two identities, so both read about 0. Someone who uses two browsers counts twice.
- **The gate's breakdown** (after their own cue, from a link) counts a tester under every cue that led to a qualifying start (decision 18). The sub-counts can add up to more than the total, and are labelled that way.
- **Late events** (decision 18): an event may arrive up to 7 days after its day; later ones are dropped. A 30-day window's result is final from the 8th day after its last day. A late walk can almost only add a return, so a "yes" on 31 January stands, and a "no" becomes final on 8 February: a walk dated 31 January can still arrive on 7 February.

## What gets recorded

`walk_events` (migration `20261219014557_walk_history_and_events.sql`) gets one row when a walk starts and one when it finishes:

- `session_id`: one time through a walk. The start and the finish share it. `unique (session_id, kind)` means a reload, a retry or a double tap can't count twice.
- `walk_id`: the template walked (a catalogue slug, `custom:…`, `share:…`, `saved:…`).
- `on_date`: the day only. There is never a time of day, a position or a trace.
- `source`: `premade`, `custom` or `shared_copy`.
- `origin`: where the start came from. Values: `catalogue`, `suggestion` (Near me or Pick a place), `discover` (Right now), `from_here` (the finish card), `today` (a day you picked), `saved` (Profile), `feed` or `link` (a shared link).

Guests write through the anonymous session the app already gives them, so guests count too. Rows are owner-only under RLS. Count them with the service role (SQL editor), never from the app.

## Who counts as "outside"

Before testing starts, list the team's own account ids in `team_ids` below. Also drop any session whose `walk_id` is a test or demo walk. Note each tester's first-walk date as they join.

## Definitions

- **Finished walk:** a `finished` row.
- **Second walk:** a `started` row whose `walk_id` differs from the person's first finished walk, on a later `on_date`.
- **Unprompted:** after the first walk, nobody on the team messaged, called or pushed the person about walking again. Write prompts down when they happen, in the tester sheet with the date. Dates carry no time of day, so any contact on the day of the first walk counts as a prompt. The message that sends a tester their personal link isn't a prompt, and it isn't written down (clarified 19 December 2026, before any data). Cues the person set up themselves don't break "unprompted", but report them separately:
  - a day they picked in the app (`origin = 'today'`);
  - a calendar event they added;
  - a finish-card suggestion (`origin = 'from_here'`).

  A shared link someone else sent them (`origin = 'link'`) is a social prompt: report it on its own line.
- **Observation window:** a 30-day repeat figure needs a full 30 days after each person's first walk. Report anyone with fewer days as "not yet observed", not as "didn't return".

## Queries

```sql
-- team accounts and test walks to leave out
with team_ids(id) as (values ('00000000-0000-0000-0000-000000000000'::uuid)),
ev as (
  select * from public.walk_events
  where user_id not in (select id from team_ids)
),
first_finish as (
  select distinct on (user_id) user_id, walk_id as first_walk, on_date as first_day
  from ev where kind = 'finished' order by user_id, on_date, created_at
),
second_start as (
  select distinct on (e.user_id) e.user_id, e.walk_id, e.on_date, e.origin
  from ev e join first_finish f using (user_id)
  where e.kind = 'started' and e.walk_id <> f.first_walk and e.on_date > f.first_day
  order by e.user_id, e.on_date, e.created_at
)
select
  (select count(*) from first_finish)                                   as finished_a_walk,
  (select count(*) from second_start)                                   as started_a_second,
  (select count(*) from second_start where origin is distinct from 'link') as second_not_from_a_link,
  (select count(*) from first_finish where first_day <= current_date - 30) as observed_30_days;
```

```sql
-- the funnel per person: starts, finishes, distinct walks, where starts came from
select user_id,
  count(*) filter (where kind = 'started')  as starts,
  count(*) filter (where kind = 'finished') as finishes,
  count(distinct walk_id) filter (where kind = 'finished') as distinct_walks,
  array_agg(distinct origin) filter (where kind = 'started') as origins,
  min(on_date) as first_day, max(on_date) as last_day
from public.walk_events
group by user_id order by first_day;
```

```sql
-- starts that never finished, by origin: where walks get abandoned
select origin, count(*) as started_not_finished
from public.walk_events s
where kind = 'started' and not exists (
  select 1 from public.walk_events f where f.session_id = s.session_id and f.kind = 'finished')
group by origin order by 2 desc;
```

## What to read from it

| Pattern | What to fix first |
|---|---|
| Few first starts | Relevance and availability of what's offered, and the friction before a walk starts. Seasonal features come later. |
| Starts without finishes | Navigation, route fit and the walk itself. The feed comes later. |
| Good finishes, no returns | Finish-to-next-walk links, picked days, Your Boston, invitations. |
| Links opened but not walked | The shared-link preview and guest entry. Never add contact uploads. |

Alongside the counts, use short interviews and diaries. Ask about enjoyment and felt obligation, for example "did Routable make you feel you had to go?". Watch in-walk phone time. Also record paid Google calls per flow, from the dev monitor in a test environment.
