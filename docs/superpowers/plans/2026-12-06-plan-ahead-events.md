# Plan Ahead and Events Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pick a day and start time to see every walk's hours for that day, see events on that day (Ticketmaster, hand-picked, and your own), and plan what to do after any event.

**Architecture:** Pure date, holiday, event and import logic lives in small `lib/*.mjs` modules with `node --test` tests. `app/page.jsx` swaps its single `clock` for a chosen `when`, plus a separate `startWhen` for "Start here". Events come from a Supabase `events` table filled nightly by a GitHub Action, and from the person's own events kept in the device profile.

**Tech Stack:** Next.js 16 static export, React 19, Supabase (`@supabase/supabase-js`), Node 22 `node --test`, GitHub Actions, Ticketmaster Discovery API v2.

**Spec:** `docs/designs/plan-ahead-events.md`

## Global Constraints

- Work on a new branch `feat/plan-ahead` cut from `main` **after** `fix/walk-survives-reload` (which has uncommitted edits to `app/page.jsx`, `app/plan-detail.jsx` and others) has landed. Don't touch that branch.
- No new dependencies. Dates use `Intl.DateTimeFormat` with `timeZone: "America/New_York"`, as `bostonClock` in `lib/suggest.mjs` does.
- Day row: Today plus the next 13 days (14 in all). Default start time on another day: 12:00 pm. Time chip steps: 15 minutes.
- Labels on another day: "Good on Sat" / "Closes soon on Sat" / "A stop is closed on Sat". Today keeps "Good now" etc.
- Any day other than Today shows: "Usual hours. Check holidays before you go." A holiday (on any day, Today included) shows instead: "<Holiday>: many places close or keep short hours."
- Holidays: US federal holidays, Christmas Eve and New Year's Eve. Nothing else.
- Event with no end time: start + 2 hours for show, music, comedy, sports. Festival / all-day: the chosen start time on that day.
- Own events: on the device in the profile (`myEvents`), never sent anywhere. A past event drops out the day after.
- Events list: up to 3 events soonest first, then "See all N". No events: only a small "+ Add your event" line.
- Ticketmaster cards link as "Tickets on Ticketmaster". The Ticketmaster key never ships in the app.
- Event kinds: `show`, `music`, `comedy`, `sports`, `festival`, `other`. Window: next 30 days.
- Switch: `NEXT_PUBLIC_EVENTS=on` (only events and "Add your event"); the day picker has no switch.
- UI work: read `DESIGN.md` first and use the `impeccable` and `emil-design-eng` skills.

## Review Focus

1. **Daylight saving and phones outside Boston:** picking Sun 14 Mar 2027 at 12:00 pm must mean noon in Boston (16:00 UTC), whatever the phone's own time zone. Test in Task 1.
2. **Midnight while the app is open:** at 00:00 Boston time the row moves on a day; a picked day that's now in the past falls back to Today instead of showing a stale or missing chip. Test in Task 1 (`keepDay`).
3. **An event that ends after midnight:** a show 11:00 pm to 1:00 am plans from 1:00 am the next day, and the late-night line shows. Test in Task 4.
4. **Ticketmaster rows with a date or time still to be announced, or no venue location:** no date → skipped; date but no time → all day; no location → skipped. Never shown as a 12:00 am event. Test in Task 7.
5. **Old or broken profiles:** a profile saved before `myEvents` existed, or with a malformed event in it, loads with the bad entries dropped and the rest kept. Test in Task 4.

---

### Task 1: Days, times and holidays (`lib/plan-day.mjs`)

**Files:**
- Create: `lib/plan-day.mjs`
- Test: `lib/plan-day.test.mjs`

**Interfaces:**
- Produces:
  - `bostonDayKey(date: Date) -> string` — `"YYYY-MM-DD"` in Boston time.
  - `planDays(now: Date, count = 14) -> Array<{ key: string, label: string, isToday: boolean }>` — label `"Today"`, then `"Sat 12"`.
  - `keepDay(dayKey: string | null, now: Date) -> string | null` — null when dayKey is null, today, past, or beyond the 14 days.
  - `planWhen(dayKey: string | null, minutes: number, now: Date) -> Date` — `now` when dayKey is null; else that Boston day at `minutes` past midnight.
  - `holidayOn(dayKey: string) -> string | null` — e.g. `"Thanksgiving"`.
  - `hoursNote(dayKey: string | null, now: Date) -> string | null`
  - `dayWord(dayKey: string | null) -> string` — `"now"` or `"on Sat"`.
  - `DEFAULT_START_MIN = 720`, `TIME_STEP_MIN = 15`

- [ ] **Step 1: Write the failing tests**

```js
const sunMorning = new Date("2026-12-06T15:00:00Z");      // Sun 6 Dec, 10:00 Boston
const lateSat = new Date("2026-12-06T03:00:00Z");         // Sat 5 Dec, 22:00 Boston

test("days start today in Boston time", () => {
  assert.equal(bostonDayKey(lateSat), "2026-12-05");
  const days = planDays(sunMorning);
  assert.equal(days.length, 14);
  assert.deepEqual(days[0], { key: "2026-12-06", label: "Today", isToday: true });
  assert.deepEqual(days[6], { key: "2026-12-12", label: "Sat 12", isToday: false });
  assert.equal(days[13].key, "2026-12-19");
});

test("a picked day falls back to Today when it's past or out of range", () => {
  assert.equal(keepDay("2026-12-12", sunMorning), "2026-12-12");
  assert.equal(keepDay("2026-12-06", sunMorning), null);
  assert.equal(keepDay("2026-12-05", sunMorning), null);
  assert.equal(keepDay("2026-12-20", sunMorning), null);
  assert.equal(keepDay(null, sunMorning), null);
});

test("a picked day and time is that moment in Boston, across daylight saving", () => {
  assert.equal(planWhen(null, 720, sunMorning), sunMorning);
  assert.equal(planWhen("2026-12-13", 720, sunMorning).toISOString(), "2026-12-13T17:00:00.000Z");
  assert.equal(planWhen("2027-03-14", 720, sunMorning).toISOString(), "2027-03-14T16:00:00.000Z");
  assert.equal(planWhen("2026-12-13", 20 * 60 + 15, sunMorning).toISOString(), "2026-12-14T01:15:00.000Z");
});

test("holidays: federal ones plus Christmas Eve and New Year's Eve", () => {
  assert.equal(holidayOn("2026-11-26"), "Thanksgiving");
  assert.equal(holidayOn("2026-12-24"), "Christmas Eve");
  assert.equal(holidayOn("2026-12-25"), "Christmas");
  assert.equal(holidayOn("2026-12-31"), "New Year's Eve");
  assert.equal(holidayOn("2027-01-18"), "Martin Luther King Jr. Day");
  assert.equal(holidayOn("2027-07-05"), null); // observed days are not listed; the 4th itself is
  assert.equal(holidayOn("2027-07-04"), "Independence Day");
  assert.equal(holidayOn("2026-12-12"), null);
});

test("the hours note: usual hours on other days, the holiday by name on any day", () => {
  assert.equal(hoursNote(null, sunMorning), null);
  assert.equal(hoursNote("2026-12-12", sunMorning), "Usual hours. Check holidays before you go.");
  assert.equal(hoursNote("2026-12-24", sunMorning), "Christmas Eve: many places close or keep short hours.");
  assert.equal(hoursNote(null, new Date("2026-12-25T15:00:00Z")), "Christmas: many places close or keep short hours.");
  assert.equal(dayWord(null), "now");
  assert.equal(dayWord("2026-12-12"), "on Sat");
});
```

- [ ] **Step 2: Run, expect failure** — `node --test lib/plan-day.test.mjs` → FAIL, module not found.

- [ ] **Step 3: Implement `lib/plan-day.mjs`.** Holidays are rules, not a table of dates: fixed dates (Jan 1, Jun 19 "Juneteenth", Jul 4, Nov 11 "Veterans Day", Dec 24, Dec 25, Dec 31) and nth-weekday rules (MLK 3rd Mon Jan, "Presidents' Day" 3rd Mon Feb, "Memorial Day" last Mon May, "Labor Day" 1st Mon Sep, "Columbus Day" 2nd Mon Oct, Thanksgiving 4th Thu Nov). `planWhen` finds Boston's UTC offset for that day by formatting a UTC noon of that date with `timeZoneName: "shortOffset"`.

- [ ] **Step 4: Run, expect pass** — `node --test lib/plan-day.test.mjs` → all pass.

- [ ] **Step 5: Commit** — `git add lib/plan-day.mjs lib/plan-day.test.mjs && git commit -m "feat: days, start times and holidays for planning ahead"`

---

### Task 2: Day-aware hours labels (`lib/availability.mjs`)

**Files:**
- Modify: `lib/availability.mjs` (add below `AVAILABILITY_LABEL`)
- Test: `lib/availability.test.mjs`

**Interfaces:**
- Consumes: `dayWord` from Task 1.
- Produces: `availabilityLabel(status: "good" | "closes-soon" | "closed" | "unknown", dayKey: string | null) -> string`. `AVAILABILITY_LABEL` stays as is.

- [ ] **Step 1: Write the failing test** `"labels name the picked day"`:
  `availabilityLabel("good", null) === "Good now"`, `availabilityLabel("good", "2026-12-12") === "Good on Sat"`, `availabilityLabel("closes-soon", "2026-12-12") === "Closes soon on Sat"`, `availabilityLabel("closed", "2026-12-12") === "A stop is closed on Sat"`, `availabilityLabel("closed", null) === "A stop is closed"`, `availabilityLabel("unknown", "2026-12-12") === "Hours unknown"`.
- [ ] **Step 2: Run, expect failure** — `node --test lib/availability.test.mjs`.
- [ ] **Step 3: Implement** — today returns `AVAILABILITY_LABEL[status]`; another day appends `" on Sat"` to good, closes-soon and closed.
- [ ] **Step 4: Run, expect pass**, then `npm test` (whole suite) passes.
- [ ] **Step 5: Commit** — `feat: hours labels name the day you're planning`

---

### Task 3: The day row, time chip and hours wired through the app

**Files:**
- Create: `app/day-row.jsx`
- Modify: `app/page.jsx` (~219–226 clock and availability, ~296 `firstStopClosed`, ~398 `thirds`, ~404 `startRoutes`, ~1509 `<PlanDetail>`, ~1576 `OpenNowChip`), `app/plan-detail.jsx` (~258 and `PlanHours` ~478), `app/route-list.jsx` (label at ~282, `OpenNowChip` label), `styles.css`

**Interfaces:**
- Consumes: Task 1 (`planDays`, `keepDay`, `planWhen`, `hoursNote`, `DEFAULT_START_MIN`, `TIME_STEP_MIN`), Task 2 (`availabilityLabel`).
- Produces in `app/page.jsx`: state `planDay: string | null` (null = Today), `planMinutes: number` (default 720), derived `when: Date = planWhen(planDay, planMinutes, clock)`, and state `startWhen: Date | null` (Task 5 sets it). `routesFromStart(start, suggestData, startWhen ?? when, company)` and `thirdStops(..., { company, when: startWhen ?? when })`.
- Produces: `<DayRow days planDay onDay minutes onMinutes note/>` in `app/day-row.jsx`. `PlanDetail` gets props `when: Date` and `planDay: string | null`.

- [ ] **Step 1: Wire `when`.** Replace `clock` with `when` in `availability`, `firstStopClosed`; pass `startWhen ?? when` to `thirds` and `startRoutes`; pass `when`/`planDay` to `PlanDetail`, which calls `walkAvailability(walk, when)`. Run `useEffect` on `clock` to `setPlanDay(day => keepDay(day, clock))` (Review Focus 2).
- [ ] **Step 2: Build `DayRow`** above the walk list: a sideways-scrolling row of `planDays(clock)` buttons with `aria-pressed`, and, when `planDay` is set, a time chip (a `<select>` of 15-minute steps, label "Starting 12:00 pm"). Under it, `hoursNote(planDay, clock)` as one quiet line when not null.
- [ ] **Step 3: Labels.** The list and `PlanHours` use `availabilityLabel(status, planDay)`; `PlanHours` copy says "when you'd get there on Sat" instead of "when you'd get there" on another day. The Open now chip reads "Open then" when `planDay` is set.
- [ ] **Step 4: Verify in the preview** (`preview_start`, project's dev config): pick the second Saturday, set 9:00 pm; a café walk shows "A stop is closed on Sat"; back to Today restores "Good now"; on 25 Dec (set the machine clock or temporarily pass a fixed `clock`) the Christmas line shows on Today. `npm test` passes. Screenshot the row.
- [ ] **Step 5: Commit** — `feat: plan a walk for another day and time`

---

### Task 4: Your own events and the end-time rule (`lib/my-events.mjs`)

**Files:**
- Create: `lib/my-events.mjs`
- Modify: `lib/profile-store.mjs` (`emptyProfile` gets `myEvents: []`; `loadProfile` runs `cleanMyEvents`)
- Test: `lib/my-events.test.mjs`

**Interfaces:**
- Consumes: `bostonDayKey`, `planWhen` from Task 1.
- Produces (an event, whatever its source):
  `{ id: string, source: "mine" | "ticketmaster" | "manual", name: string, kind: Kind, startsAt: string (ISO), endsAt: string | null, allDay: boolean, venueName: string, point: [lat, lng], placeId: string | null, url: string | null, priceNote: string | null }`
  - `makeMyEvent({ name, place: { name, point, placeId? }, dayKey, startMin, endMin? }, now: Date) -> Event` — throws `Error` with a user-facing message on a missing name (1–120 chars), place or time. `endMin` absent → no `endsAt` (the rule fills it).
  - `eventEnd(event: Event, when: Date) -> Date` — `endsAt`; else start + 2 h for show/music/comedy/sports/other; all-day or festival → `when`.
  - `eventsOnDay(events: Event[], dayKey: string) -> Event[]` — that Boston day, soonest first, all-day first.
  - `cleanMyEvents(list: unknown, now: Date) -> Event[]` — drops malformed entries and events whose day is before today.
  - `lateNight(end: Date) -> boolean` — Boston time 23:00 or later, or before 05:00.

- [ ] **Step 1: Write the failing tests**
  - `eventEnd` for a comedy show 20:00 with no end → 22:00 Boston; for 23:00–01:00 → `endsAt` (the next day); for an all-day festival → the `when` passed in.
  - `lateNight` true for 23:30 and 01:00 Boston, false for 22:59.
  - `eventsOnDay` puts an all-day festival before an 8 pm show and excludes the next day's event.
  - `makeMyEvent` with `name: ""` throws "Give your event a name."; with no place throws "Pick where it is."; a valid one has `source: "mine"` and an `id`.
  - `cleanMyEvents(undefined, now)` → `[]`; `cleanMyEvents([valid, { name: 5 }, yesterdays], now)` → `[valid]` (Review Focus 5).
- [ ] **Step 2: Run, expect failure** — `node --test lib/my-events.test.mjs`.
- [ ] **Step 3: Implement** `lib/my-events.mjs` and the two profile-store changes.
- [ ] **Step 4: Run, expect pass**; `npm test` passes.
- [ ] **Step 5: Commit** — `feat: your own events and when they end`

---

### Task 5: "On this day", Add your event, and Plan around it

**Files:**
- Create: `app/events-section.jsx`
- Modify: `lib/features.mjs` (`export const eventsOn = process.env.NEXT_PUBLIC_EVENTS === "on";`), `app/page.jsx`, `app/route-list.jsx` (`StartHere` accepts a `lead` already; add `note` for the late-night line), `styles.css`

**Interfaces:**
- Consumes: Task 1, Task 3 (`planDay`, `when`, `startWhen`, `setStart`), Task 4 (`Event`, `makeMyEvent`, `eventsOnDay`, `eventEnd`, `lateNight`), existing place search used by "Pick a place".
- Produces: `<EventsSection events dayKey onPlanAround onAdd onRemove/>`; in `page.jsx` `planAround(event: Event)` which calls `setStart({ name: event.venueName, point: event.point, placeId: event.placeId ?? undefined })` and `setStartWhen(eventEnd(event, when))`. `setStart(null)` also clears `startWhen`. Task 8 passes the merged list into the same `events` prop.

- [ ] **Step 1: Section and cards.** Shown when `eventsOn` and (`planDay` set or today has events). Up to 3 cards from `eventsOnDay(...)`, then "See all N". Card: kind icon, name, venue, time ("all day"), price note, "Yours" tag for `source: "mine"`, **Plan around it**. Empty day: only "+ Add your event".
- [ ] **Step 2: Add your event** sheet: name, place (the existing place search), day (defaults to `planDay` or today), start time, optional end time. Saves through `updateProfile(old => ({ myEvents: [...old.myEvents, event] }))`; errors from `makeMyEvent` show inline. Delete from the card's menu.
- [ ] **Step 3: Plan around it.** Calls `planAround`; StartHere lead becomes `After the show: ${whatNowLine(...)}` (`After the game` for sports, `After the festival` for festival, otherwise `After the show`). When `lateNight(startWhen)`: `note` = "Most places are closed by then. Here's what's open late." if routes exist, else "Most places are closed by then." The day row and time chip don't change.
- [ ] **Step 4: Verify in the preview** with `NEXT_PUBLIC_EVENTS=on`: add "Comedy night" at a North End place, Sat, 8:00 pm; the card shows on Sat with "Yours"; Plan around it shows suggestions from that place with the "After the show" lead; the walk list labels still say the time you chose; add one at 11:00 pm and see the late-night note; reload and the event is still there; it's gone after its day. Screenshot.
- [ ] **Step 5: Commit** — `feat: plan around an event`

---

### Task 6: The `events` table

**Files:**
- Create: `supabase/migrations/20261207000000_events.sql`, `supabase/verify-events.sql`, `seed/events.json` (hand-picked, may start with one real upcoming Boston festival)

**Interfaces:**
- Produces: table `public.events` with the columns in the spec §5 (`source` in `('ticketmaster','manual')`, `source_id text not null`, `unique (source, source_id)`, `kind` check with the six kinds, `point double precision[]` with `array_length(point, 1) = 2`, `hidden boolean not null default false`). `seed/events.json`: `[{ id (slug), name, kind, startsAt, endsAt?, allDay?, venueName, point, placeId?, url?, priceNote? }]`.

- [ ] **Step 1: Migration.** RLS on; `grant select on public.events to anon, authenticated`; one select policy: `not hidden and coalesce(ends_at, starts_at) >= now() - interval '1 day' and starts_at < now() + interval '30 days'`. No insert/update/delete grants for `anon`/`authenticated`.
- [ ] **Step 2: `verify-events.sql`** (same style as `verify-lobbies.sql`): as `anon`, a hidden row and a row 40 days out are invisible, a row tomorrow is visible; as `authenticated`, an insert fails with `insufficient_privilege`.
- [ ] **Step 3: Run it on the live project with the migration pasted in front, rolled back** (as `verify-lobbies.sql` was): expect only the final pass message. Don't apply the migration yet; that's the founder's call, with the lobbies one.
- [ ] **Step 4: Commit** — `feat: events table (not applied)`

---

### Task 7: Nightly Ticketmaster import

**Files:**
- Create: `lib/event-import.mjs`, `lib/event-import.test.mjs`, `scripts/import-events.mjs`, `.github/workflows/import-events.yml`

**Interfaces:**
- Consumes: Task 6 table and `seed/events.json`.
- Produces:
  - `kindOf(classifications: Array) -> Kind` — segment "Music" → music; genre "Comedy" → comedy; segment "Sports" → sports; segment "Arts & Theatre" → show; genre "Fairs & Festivals" → festival; else other.
  - `fromTicketmaster(e: object) -> Row | null` — Row has the table's column names. `dates.start.dateTBA` or no `localDate` → null; no `dateTime` (time TBA) → `all_day: true`, `starts_at` = that day 00:00 Boston; first venue without `location` → null; `price_note` = `From $${min}` when `priceRanges` has a min, else null; `url` = `e.url`.
  - `fromSeed(item: object) -> Row` — `source: "manual"`, `source_id: item.id`.
- Script: `node scripts/import-events.mjs` reads `TICKETMASTER_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; fetches `https://app.ticketmaster.com/discovery/v2/events.json` with `latlong=42.3601,-71.0589`, `radius=5`, `unit=miles`, `startDateTime` now, `endDateTime` +30 days, `size=200`, paging until done (stop at 10 pages); upserts on `source,source_id`; upserts the seed; deletes `ticketmaster` rows whose `source_id` wasn't returned this run.

- [ ] **Step 1: Write the failing tests** for `kindOf` (one per rule above) and `fromTicketmaster` (a full event → row with `source: "ticketmaster"`, `point: [lat, lng]` as numbers; `dateTBA` → null; time TBA → `all_day: true`; no venue location → null; `priceRanges: [{ min: 25 }]` → `"From $25"`) and `fromSeed`.
- [ ] **Step 2: Run, expect failure** — `node --test lib/event-import.test.mjs`.
- [ ] **Step 3: Implement** `lib/event-import.mjs`, then the script (thin: fetch, map, upsert, delete; exits non-zero on any Supabase error).
- [ ] **Step 4: Run, expect pass**; `npm test` passes. A dry run `node scripts/import-events.mjs --dry-run` with a real key prints the row count and the first 3 rows without writing (the founder supplies the key; skip if none).
- [ ] **Step 5: Workflow** — daily at 09:00 UTC (`cron: "0 9 * * *"`) plus `workflow_dispatch`; Node 22; `npm ci`; runs the script with the three repo secrets.
- [ ] **Step 6: Commit** — `feat: nightly Ticketmaster import`

---

### Task 8: Show the list in the app

**Files:**
- Create: `lib/events.mjs`, `lib/events.test.mjs`
- Modify: `app/page.jsx`, `app/events-section.jsx`

**Interfaces:**
- Consumes: Task 4 `Event`, Task 5 `EventsSection`, Task 6 table.
- Produces: `rowToEvent(row) -> Event` (pure, tested: snake_case → the Event shape, `source` kept); `loadEvents(client, dayKey: string) -> Promise<Event[]>` (rows whose `starts_at` falls on that Boston day, plus all-day rows that day).

- [ ] **Step 1: Failing test** for `rowToEvent` (a Ticketmaster row and a manual row map to `Event` with `startsAt`, `allDay`, `point`, `url`).
- [ ] **Step 2: Implement** `lib/events.mjs`; in `page.jsx` load events for the picked day (and today) when `eventsOn` and Supabase is set up; merge with `profile.myEvents` and pass to `EventsSection`. A failed load shows only your own events, no error card.
- [ ] **Step 3: Ticketmaster cards** link as "Tickets on Ticketmaster" (opens `url` in a new tab); manual cards link "More info" when `url` exists.
- [ ] **Step 4: Verify** against the live table only once the founder has applied the migration and run the import; until then, verify with a fixture list passed to `EventsSection` in the preview. `npm test` passes. Screenshot.
- [ ] **Step 5: Commit** — `feat: events on the day you're planning`
