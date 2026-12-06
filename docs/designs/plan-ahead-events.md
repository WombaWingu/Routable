# Design: Plan ahead (a date picker, opening hours for that day, and events)

Status: DRAFT, 2026-12-06
Asked for by: a family friend who saw the app ("plan a route in advance and see what's open and what events are on
that day").

## Why
Routable answers "what now?": a next stop a few minutes away, so nobody has to propose one out loud. Two kinds of
people have that same problem ahead of time:

1. **People who already have tickets.** They're going to a comedy show at 8. The night has a fixed start, but nothing
   before or after it. The event is the anchor; Routable plans what comes after.
2. **People looking at a specific day.** "What's on Saturday?" A festival or a show gives them a concrete plan to build
   a walk around.

Events are a nice extra that makes plans concrete. They are **not** the focus of the app; walks stay the main thing.

## Goals
- Pick a day (and a start time) and see every walk's "open / closes soon / closed" label for that day.
- See events on the chosen day: a list (Ticketmaster plus events the founder adds by hand) and events you add yourself.
- From any event, one tap to "Plan around it": suggestions for what to do after it, starting from its venue at the
  time it ends.

## Non-goals (this version)
- Buying tickets. Event cards link out to the ticket page.
- Planning what to do *before* an event (needs routing that ends at a place and a time; later).
- Reminders or notifications.
- Sharing your own events, or events inside group lobbies (the lobby's `plan_date` can pick this up later).
- Events outside Boston, Cambridge, Somerville and Brookline.

## Anti-goals (failure even if it works)
- Events crowding out walks: the events section takes over the screen or shows up when you didn't pick a day.
- A blank day that looks broken: when there are no events, the section isn't shown at all.
- Saying a place is open on Christmas because its usual Tuesday hours say so, with no warning.
- The Ticketmaster key ending up in the app's code, where anyone can read it.

## Constraints (from the code as it is)
- **Hosting:** a static export on Cloudflare (`wrangler.jsonc`, `output: "export"`), no server code. Anything that
  needs a secret runs elsewhere.
- **Opening hours:** each place stores Google's regular weekly hours only. `walkAvailability(walk, when)` and
  `stopStatus` in `lib/availability.mjs` already take any date and time; `isOpenAt` in `lib/suggest.mjs` works in
  Boston time. Holidays and one-off closures aren't in the data.
- **The clock:** `app/page.jsx` keeps one `clock` (`useState(() => new Date())`) that drives the walk list labels
  (line ~223), the first-stop-closed check (~296) and `thirdStops` (~398). `routesFromStart` (~404) is called with
  `when` undefined, so it always means "now". `app/plan-detail.jsx` (~258) calls `walkAvailability(walk)` with no time.
- **"Start here":** `routesFromStart(start, data, when, company)` in `lib/suggest-data.mjs` already turns a place
  (`{ name, point, placeId? }`) into next-stop suggestions. "Plan around it" reuses it with the venue as the start.
- **Your own walks** live in the profile (`customWalks` in `lib/profile-store.mjs`), on the device.
- **Feature switches** live in `lib/features.mjs`.
- **Ticketmaster Discovery API:** free, 5,000 calls a day and about 5 a second per key. The terms require their
  branding and a link back, and allow blocking apps that make calls not driven by users, so calls come from a nightly
  job, not from phones.

## Approaches considered (picked: A)
- **A. Ticketmaster import plus hand-picked (picked).** A nightly job pulls Boston events for the next 30 days into a
  Supabase `events` table. The founder adds festivals and free events to the same table. The key stays in the job's
  secrets. Covers comedy, concerts, theater and sports at real venues, plus whatever is added by hand. Cost: one
  scheduled job, and Ticketmaster's branding rules on cards.
- **B. Hand-picked only.** Simplest and fits the curated voice, but the list is only as full as it's kept, and
  festivals alone leave most days empty.
- **C. Call Ticketmaster live from the app.** Ruled out: the static site would expose the key, every date tap would
  spend the daily quota, and the terms allow blocking that pattern.

The founder picked A on 2026-12-06. Events people add themselves exist in every approach.

## The design

### 1. The day you're planning
- A row of days at the top of the walk list: **Today**, then the next 13 days (`Sat 13`, `Sun 14`, …), scrolling
  sideways. Today is selected by default, and with Today selected the app behaves exactly as now.
- Picking another day shows a **start time** chip next to it, default 12:00 pm, tappable to change (15-minute steps).
- The chosen day and time replace `clock` everywhere it's used for hours: the walk list labels, the walk page's hours
  line, the first-stop check, `thirdStops` and `routesFromStart`. Labels read "Good on Sat" / "Closes soon on Sat" /
  "A stop is closed on Sat" instead of "Good now".
- Every day other than Today shows one quiet line: "Usual hours. Check holidays before you go." (Call: no
  holiday-specific hours are fetched from Google, for any day; it would add a new field, a refresh job and paid
  Places calls for a nice extra.)
- On a US federal holiday or Christmas Eve/New Year's Eve (a short built-in list), the line names it instead:
  "Thanksgiving: many places close or keep short hours." This shows on **any** day in the row that is one, Today
  included; it's the one thing Today shows that it didn't before.
- The chosen day lasts until you go back to Today or close the app; it isn't saved.

```
 [Today] [Sat 13] [Sun 14] [Mon 15] [Tue 16] …        Starting 12:00 pm ▾
 ─────────────────────────────────────────────
 On Sat 13
  🎭 Comedy night · Laugh Boston · 8:00 pm           [Plan around it]
  🎪 Winter festival · Seaport · all day             [Plan around it]
  🎟 Your event: Celtics game · TD Garden · 7:30 pm  [Plan around it]
  + Add your event
 ─────────────────────────────────────────────
 Walks
  Cannoli Showdown · North End · Good on Sat
```

### 2. Events on that day
- An **"On <day>"** section above the walks, only when a day other than Today is picked **or** there are events today.
  It lists that day's events, soonest first: up to 3, then "See all N".
- Each card: what kind (show, music, comedy, sports, festival, other) as an icon, the name, the venue, the time ("all
  day" for festivals), price if known, and **Plan around it**. Ticketmaster cards carry "Tickets on Ticketmaster" as the
  link, following their branding guide. Hand-picked cards link to their own page if they have one.
- No events that day: the section is gone, apart from "+ Add your event" as a single small line.

### 3. Your own event
- **+ Add your event:** a name, a place (the app's existing place search), the day, a start time and an optional end
  time (default: 2 hours after start).
- Saved on the device with your walks (in the profile, next to `customWalks`), never sent anywhere. Shown on its day
  with a "Yours" tag, editable and deletable.
- A past event drops out of the list the day after.

### 4. Plan around it
- Tapping **Plan around it** sets the start to the event's venue (`{ name, point, placeId? }`) and the time to when the
  event ends (end time if known; otherwise start + 2 hours for shows, music, comedy and sports; festivals: the chosen
  start time on that day). It opens the existing "Start here" suggestions with a lead line like "After the show:
  dessert at Modern Pastry, 6 minutes away" (`whatNowLine`, with the event in front).
- The event's end time is used only for these suggestions (Call). The day row and time chip stay as the person set
  them, and the walk list labels don't move. So `app/page.jsx` keeps two times: the chosen day/time for the walk list
  and walk pages, and a separate `startWhen` for "Start here" (`routesFromStart`, `thirdStops`). `startWhen` is the
  event's end time after Plan around it, and the chosen day/time otherwise; clearing the start clears it.
- If the event ends after 11 pm and suggestions come back empty or all closed, say so: "Most places are closed by
  then. Here's what's open late," or nothing when nothing is.
- Building a walk from a suggestion works as now. The venue becomes stop 1. A Ticketmaster venue may have no Google
  `placeId`; the walk then saves on the device only, which the editor already explains.

### 5. The events table (Supabase)
```
events
  id uuid pk
  source text check in ('ticketmaster', 'manual')
  source_id text not null   -- Ticketmaster's event id, or the hand-picked event's slug from the JSON file
  name text (1–120)
  kind text check in ('show', 'music', 'comedy', 'sports', 'festival', 'other')
  starts_at timestamptz
  ends_at timestamptz null
  all_day boolean default false
  venue_name text
  point double precision[2] -- [lat, lng]
  place_id text null        -- Google place id when known
  url text null             -- ticket or info page
  image_url text null
  price_note text null      -- "From $25", "Free"
  hidden boolean default false -- the founder can hide a bad import without deleting it
  updated_at timestamptz
  unique (source, source_id)
```
- Everyone (signed in or not) can read rows that aren't hidden and end (or start, if no end) within the next 30 days.
  Nobody writes from the app.
- Hand-picked events live in a JSON file in the repo (like `plans.json`) and are upserted by the same import script,
  so adding one is a commit.

### 6. The nightly import
- `scripts/import-events.mjs`: fetches Ticketmaster Discovery events within about 8 km of downtown Boston for the next
  30 days, maps them to the table (segment/genre → `kind`, "Comedy" genre → comedy), upserts on `(source, source_id)`,
  upserts the hand-picked JSON, and deletes Ticketmaster rows that are past or no longer returned.
- Runs once a day from a GitHub Actions schedule in the Routable repo, with the Ticketmaster key and a Supabase
  service-role key as repository secrets. It can also be run by hand.
- Well inside the free quota (a few dozen calls a night).

### 7. Switch
`NEXT_PUBLIC_EVENTS=on` in `lib/features.mjs` shows the events section and "Add your event". The day picker ships
without a switch; it only changes which time the existing hours check uses.

## Build order
1. Day and time picker, wired through every place that reads `clock`, plus the holiday line. (Useful alone.)
2. Your own events on the device and Plan around it. (Covers the ticket-holder case with no outside service.)
3. `events` table, the import script, the hand-picked JSON and the GitHub Action.
4. The events list on the chosen day, Ticketmaster branding.

## Left to the builder
- The exact Ticketmaster query (radius vs. city/market id, page size) and the genre → `kind` mapping.
- How the date row and time chip look and move (read `DESIGN.md`, use the `impeccable` and `emil-design-eng` skills).
- Whether to resolve Ticketmaster venues to Google place ids during the import (helps saving walks; costs Places
  calls). Fine to skip at first.
- How existing "now" wording behaves on another day (the "Open now" filter becomes "Open then"; "Near me" stays
  as is, since it's about where you are).
- Tests: the day/time → `when` logic, the holiday list, the event-end-time rule and the import's mapping are pure and
  get `node --test` tests like the rest of `lib/`.
