# P0 analytics foundation: first-party usage events and censored metrics (R11)

*Implementation spec, wave 2, 19 December 2026. Author: engineer. Status: revised after the independent review (`docs/reviews/2026-12-19-p0-specs-review.md`) and the decisions of 19 Dec (decision 12; the lead's O2; the founder's D2, D3 and D4 in decision 15). The SQL is built and tested on `feat/p0-sync` (`supabase/migrations/20261219190100_analytics_events.sql`). Nothing is applied or deployed.*

**Inputs:**
- `docs/research/2026-12-19-p0-persistence-and-analytics.md`: §6–§9 (the options, the foundation, the taxonomy and the metric definitions) and §14 (the founder's questions)
- the programme's R11
- the audit's §7 ("Analytics today")

**Companion:** `docs/designs/2026-12-19-p0-sync-foundation.md`. Analytics ships first (O2, decided 19 Dec) with its own flush; when the sync client lands, its loop calls the same flush, and its "Delete my walk history" includes this spec's erasure (decision 12).

**Also aligned with** the designer's `docs/designs/2026-12-19-durability-experience.md` §13. Every event listed there is in the allowlist and was accepted in PGlite (§7.1, §8).

**Evidence labels:** [PGlite], [prod-read], [code] and [design], as in the companion.

---

## 0. In one page

- **The table.** `public.analytics_events` is insert-only and separate from `walk_events`, which stays the person's own log for export. Each row is one raw fact:
  - an event name from an allowlist
  - a few token or integer props
  - the Boston day
  - an order within the app open
- **What a row never holds:** coordinates, IP, time of day or free text. **The database refuses them**; the app's good behaviour isn't relied on [PGlite].
- **The one way in is `log_events(events)`.** It takes a batch of up to 100 events from the device's queue:
  - The user id comes from the session, never from the request.
  - A retried event is ignored by `event_id`.
  - An invalid event, or one malformed field, is skipped and counted; the rest of the batch lands.
  - Browse-only visitors (no session) can log, but a walk's start and end need a session, so nobody can invent walkers with the public key.
  - Daily caps: 1,000 events per install, 2,000 per session, 100,000 for all visitors together. What a cap stops comes back as `capped`, and the device keeps it.
- **Identity** is a random install id in localStorage. There is no fingerprinting. Signing in links the install to the account.
- **Dev and automated traffic** is never sent. Team devices are flagged and excluded in every view.
- **Metrics are views** in a schema the API doesn't expose:
  - each has a numerator, a denominator and a window
  - a window that hasn't closed is "not yet observed", never a failure
- **Retention:** raw events are kept 13 months.
- **Erasure:** "Delete my walk history" erases the person's analytics too (decision 12). Events that arrive late from another device, dated on or before the reset day, are ignored.
- **Measurement, fixed before any data (decided 19 Dec):** the north star and its three variants; the 31 January gate, counted by tester code; switching analytics off counts as "not observed", never as "not returning" (§7.2).

**Validation [PGlite 0.3.16, Postgres 17.5]:** 45/45 across `analytics.test.mjs` (27), `attacks-analytics.test.mjs` (8) and `metrics.test.mjs` (10) (§8). **Decisions:** §9.

---

## 1. Decisions taken here

**1. Writes go through a `security definer` function, not a plain insert policy.**
- The research proposed an insert-only RLS policy and `insert … on conflict do nothing`.
- In PGlite that combination fails. Postgres applies the table's SELECT policies to the new row when `ON CONFLICT` is used, and an insert-only table has none: "new row violates row-level security policy for table analytics_events" [PGlite].
- Granting SELECT just to satisfy that would expose a read path.
- So the table has RLS on, no policies and no client grants. `log_events()` is the only way in, and it:
  - sets `user_id = auth.uid()` itself
  - dedupes on `event_id`
  - checks every event against the same constraints as a direct insert would
  - isolates bad events, so one bad event can't block the device's queue
- *Cost:* the Supabase security advisor may flag a definer function executable by `anon`. The reason is documented here and in the function's comment.

**2. One queue, its own flush first (O2).**
- The device keeps an append-only queue (`rt2:analytics:q`, per install, not per owner).
- Analytics ships before the sync client, so `lib/analytics.mjs` flushes the queue itself (§3). When the sync client lands, its loop calls the same `flush()` on its triggers, with the same backoff.
- `event_id` is kept across attempts.

**3. Browse-only visitors log with the `anon` role** (the research's option i). The alternatives were rejected:
- anonymous sessions for every visitor: database growth, and the limit of 30 per hour per IP
- a Worker endpoint: one more deploy surface

The flood guards (review F2, F3, F4):
- **Batches** of at most 100.
- **Daily caps:** 1,000 events per install; 2,000 per session (a guest or an account); 100,000 for all visitors together.
  - Each cap is counted once per call, not per row, so a full cap costs one count, not a trigger per event.
  - What a cap stops comes back as `capped`, which the device keeps, rather than `ignored`, which it treats as delivered.
- **Walk starts and ends need a session.** Without one, anyone with the publishable key could invent walkers and move the north star.

**4. The `event_id` is a UUIDv7 whose timestamp is midnight UTC of the event's Boston day.**
- RFC 9562 §6.1 says implementations "MAY alter the actual timestamp", so a day-truncated v7 is still a valid v7. Ids stay roughly time-ordered (by day) without carrying a time of day.
- A CHECK requires the first 48 bits to be a whole number of days. [PGlite: a full-millisecond v7 and a random v4 are both refused.] Postgres 17's `uuid_extract_timestamp` can't be used for this: it reads only version-1 UUIDs and returns null for v7 (review F23).
- 74 random bits remain, so ids don't collide within a day.
- Order within a day comes from `(session_id, seq)`.

**5. `install_id`, not `device_id`.** It is a random UUID per browser install, made on first run and kept in localStorage. It is never derived from the device (no user agent, canvas, fonts or IP). Clearing storage makes a new install, and that is accepted.

---

## 2. Schema (built: `supabase/migrations/20261219190100_analytics_events.sql`)

The migration in the repo is the source of truth. This section says what it does without copying it: the copy drifted (review F23).
- **Target:** production Postgres 17.12; it uses nothing newer than 17.
- **When:** it is applied in the same step as the companion's `profile_items` (O2; companion §11, step 4), because `log_events` reads the reset marker there (F7).
- **Version:** provisional; it is renamed to production's when applied.

**Grants and roles, reviewed:**

| Object | Runs as | Clients |
|---|---|---|
| `public.analytics_events` | — | no grants; RLS on with no policies |
| `public.log_events(jsonb)` | definer, `search_path ''` | EXECUTE for `anon` and `authenticated` |
| `public.analytics_installs` | — | `authenticated`: insert and select of their own rows (select so an upsert can ignore duplicates) |
| `public.forget_my_analytics(uuid)` | definer, `search_path ''` | EXECUTE for `anon` and `authenticated` |
| `private.analytics_event_ok`, `private.analytics_prune` | `search_path ''` | revoked from everyone (`private` isn't exposed, and `anon` has no USAGE on it [prod-read]) |
| schema `analytics`: tables, views and `analytics.window_outcome()` | views run as their owner | revoked from `public`, `anon` and `authenticated`. The founder reads through the SQL editor or MCP, as today |

**What the migration contains, in order:**
1. **`private.analytics_event_ok(name, props)`: the allowlist.**
   - Event names, and the prop keys each may carry (§7.1).
   - Values are booleans, whole numbers, or tokens matching `^[A-Za-z0-9_:.-]{1,64}$`, so free text and coordinates (decimals) can't get in.
   - **A string with 10 or more digits in a row is refused** (review F8): that is a `Date.now()` or Unix time, a time of day. UUIDs are set aside first; otherwise 1.6% of random UUIDs would be refused (measured over 200,000).
   - `analytics_off` takes no props (D4). `app_opened` and `walk_started` take an optional `condition` token (F16, §7.3).
   - **Rules per prop,** for the walking bar's events (walking-bar spec §14): a value must be one of the listed strings, or a whole number for `stops_reached` on the replace events. A title or stop name can't pass as a token there (§7.1).
2. **`public.analytics_events`.**
   - **Columns:** `event_id` (day-only v7, checked), `install_id`, `user_id` (foreign key, `on delete set null`), `session_id`, `seq`, `name`, `props`, `occurred_on` (not in the future), `received_on`, `app_version` (format checked), `internal`, and `tester` (optional, `^[a-z0-9]{6,12}$`, D3).
   - **Indexes:** `(install_id, received_on)`, `(user_id, received_on)`, `(name, occurred_on)`, and a partial `(received_on) where user_id is null` for the visitor cap.
   - RLS is on, with no policies and no client grants.
3. **`public.log_events(events)`.** For each batch of up to 100:
   - The caps are counted once per call (§1, decision 3).
   - **Each event in its own exception block** (review F10): its fields are converted there, so a fractional `seq` or a malformed day is that event's `invalid`.
   - **A walk's start and end need a session** (review F4).
   - **After a history reset,** events dated on or before the reset's Boston day are ignored (review F7), so a phone that queued them offline can't put them back.
   - `user_id` is the session's; `received_on` is the server's Boston day; a retried `event_id` is ignored.
   - It returns `{inserted, ignored, invalid, capped}`.
4. **`public.analytics_installs`,** with RLS: a person links and sees only their own installs.
5. **`public.forget_my_analytics(p_install)`** (§6).
6. **`private.analytics_prune()`:** raw events older than 13 months go.
7. **The `analytics` schema:**
   - **Team tables:** `team_users`, `team_installs`, `team_prompts` (person, day); `pilot_testers (code, joined_on)` with no names (D3); `tester_prompts (code, day)`, because the team knows a tester only by code (F13).
   - **Identity views:** `events_resolved` (§4) and `events_eligible` (§5).
   - **Building blocks:** `walk_sessions`, one row per walk session with its `walk_id`, start day, the day it ended, stops reached, outcome, tester code and cue; and `switched_off` (D4).
   - **`analytics.window_outcome()`:** the one censoring rule (§7.2).
   - **The metric views and `gate_2027_01_31`** (§7.2), each commented `v1 2026-12-19 (decided)`, and `metric_summary`.

---

## 3. The device (`lib/analytics.mjs`)

```js
// "YYYY-MM-DD" in Boston, from formatToParts, so no locale's date format is assumed (review, with F10).
const BOSTON = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
export function bostonDay(date = new Date()) {
  const p = Object.fromEntries(BOSTON.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** UUIDv7 whose timestamp is the day only (midnight UTC of the Boston day): RFC 9562 §6.1 allows altering it. */
export function dayEventId(dayKey) {
  const [y, m, d] = dayKey.split("-").map(Number);
  let ms = BigInt(Date.UTC(y, m - 1, d));
  const b = crypto.getRandomValues(new Uint8Array(16));
  for (let i = 5; i >= 0; i--) { b[i] = Number(ms & 0xffn); ms >>= 8n; }
  b[6] = 0x70 | (b[6] & 0x0f); b[8] = 0x80 | (b[8] & 0x3f);
  const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// Crawlers that run JavaScript but don't set navigator.webdriver (review F21). Read on the device, never sent.
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|embedly|preview/i;

/** Sent only from the production build, on the production host, by a person, outside Europe, unless switched off. */
export function analyticsAllowed({ env = process.env.NEXT_PUBLIC_ANALYTICS, nav = globalThis.navigator, loc = globalThis.location,
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone, consent } = {}) {
  return env === "on" && !nav?.webdriver && !BOT.test(nav?.userAgent ?? "")
    && loc?.hostname === "routable.boston-routable.workers.dev"
    && !zone?.startsWith("Europe/")                      // decision 12 (review F19)
    && consent !== "off";
}

/** ?internal=1 and ?tester=<code> are read once, stored, and removed from the address bar (review F19, D3). */
export function readLinkFlags(url = new URL(globalThis.location.href), store = globalThis.localStorage, history = globalThis.history) {
  const tester = url.searchParams.get("tester");
  if (url.searchParams.get("internal") === "1") store.setItem("rt2:internal", "1");
  if (tester && /^[a-z0-9]{6,12}$/.test(tester)) store.setItem("rt2:tester", tester);
  if (!url.searchParams.has("internal") && !url.searchParams.has("tester")) return;
  url.searchParams.delete("internal"); url.searchParams.delete("tester");
  history?.replaceState(history.state, "", url);       // a shared or bookmarked link can't enrol or exclude someone else
}
```

**Each event and its fields:**
- `track(name, props)` appends `{ event_id, install_id, session_id, seq, name, props, occurred_on, app_version, internal, tester }` to the queue, but only when `analyticsAllowed()`. Otherwise it is a no-op that costs nothing.
- `session_id`: a new UUID per app open (page load, or a return after 30 minutes hidden).
- `seq` counts up within the session.
- `app_version` is baked in at build time (`NEXT_PUBLIC_APP_VERSION`, from the package version and short commit).
- `internal` is true once the device has opened `?internal=1`, stored as `rt2:internal`.
- `tester` is the code from the tester's personal link (D3), stored as `rt2:tester`. A malformed code is never stored, and the database refuses one anyway.

**Walk ids that carry time (review F8):**
- Today's `preview:${Date.now()}` (`app/page.jsx:618`) and `custom:${Date.now()}` (`app/page.jsx:1815`) ids are sent as `preview:<alias>` and `custom:<alias>`.
- The alias is 8 random hex characters, kept per device in `rt2:aliases`, so one walk keeps one alias and "a different route" still works.
- New custom walks get `crypto.randomUUID()` ids, as `logged:` ids already do. The database refuses any 10-digit run that slips through.

**Prop checks on the device:** props are checked by the same rules as the database before they are queued (tokens `^[A-Za-z0-9_:.-]{1,64}$`, no 10-digit runs, integers, booleans). An event that would be refused is dropped with a console warning in development, so a bug shows up in tests rather than as `invalid` counts.

**Once per session:** events such as `walks_browsed` (once per surface per session) and `app_opened` keep a session flag.

**Flushing (its own loop until the sync client lands, O2):**
- `flush()` runs:
  - at app start
  - on `online`
  - on `visibilitychange`, both ways
  - every 30 s while the queue isn't empty
  - on `pagehide`, with `keepalive: true` through the Supabase client's `fetch`
- `rpc('log_events', { events })` sends at most 100 events per call. Network errors back off at 1, 4 and 10 s, then 30 s.
- **The result:** the first `inserted + ignored + invalid` events of the batch leave the queue. The last `capped` stay at the front and wait for the next Boston day, since the caps are daily.
- *shortcut:* the queue is capped at 2,000 events, and the oldest are dropped past that. Fine for a pilot; revisit if people browse offline for weeks.

**Switching off (D4, decided 19 Dec):**
- The Profile switch sends one last `analytics_off` (no props; the day is the event's own), flushes, then stores `rt2:analytics = off`. Nothing is sent after that.
- Every metric then counts the person as "not observed" from that day, never as "not returning" (§7.2).
- **The switch's copy must say so.** The words are the designer's. The content: one last note with today's date is sent so the person isn't counted as gone, and nothing after it.
- Switching back on resumes sending. The views keep treating the person as not observed from their first `analytics_off` (conservative).

**Erasure on the device (review F7):**
- **Before the sync client ships (O2),** today's "Delete my walk history" (`lib/profile-sync.mjs` `deleteHistory`) calls `forget_my_analytics(install)` after its own deletes and clears the queue. So decision 12 holds from the first day analytics is on.
- **After it ships,** `reset_walk_history` erases the person's analytics in its transaction, and the device clears the queue. A device that later applies a reset drops queued events dated on or before the reset day.
- **A guest with no session** calls `forget_my_analytics(install)`.

**Sign-out (D5)** first flushes the queue under the session that is still valid, inside the sign-out cycle's 5 s cap (companion §7.3). So the last walk's events, such as `walk_ended`, aren't lost when someone signs out right after a walk. It then drops only what couldn't be sent, because that would otherwise go under the next session, and clears `rt2:tester`.

**Linking an install:** on every sign-in with a permanent account, `from('analytics_installs').upsert({ install_id }, { ignoreDuplicates: true })`.

**`api_usage`:** sent on `pagehide` (or when the page is hidden) with the difference in `googleCalls()` counts since the last report. `lib/api-budget.mjs` is unchanged and **no Google call is added**.

---

## 4. Identity and the person behind the events

- **Browse-only visitor:** `user_id` null, counted by `install_id`.
- **Guest with an anonymous session** (made at walk start today): `user_id` = the anonymous uid. Their events stay the guest's, even if someone later signs in to an account on that browser (review F6). If they redeem a hand-over (companion §7.2), the events of the walks they chose move to the account in the same transaction; all of them when they bring every walk.
- **Account:** `user_id` = the account. Signing in inserts `(install_id, user_id)` into `analytics_installs`.

**Resolution** (`analytics.events_resolved`): one `person_id` per event, taking the first that applies:
1. the event's permanent account
2. for an event with no session at all, the one permanent account this install signed in to (review F6: a guest session's events are never adopted by an account)
3. the anonymous uid
4. the install

**On a shared browser,** an install linked to two accounts isn't attributed to either: its signed-out events stay install-level. That is the honest choice, and it is rare.

**The install id is the only key** (review F18). Anyone who knows an install id can erase that install's signed-out events with `forget_my_analytics`, and any account can link any install id to itself, which moves that install's signed-out events to the account in the metrics. Install ids never leave the device except in these calls, so that is accepted for the pilot.

**Tested [PGlite]:**
- A guest who claims their walks is one person with their account.
- A guest's walk on a browser where an account signed in stays the guest's.
- A claim of one walk moves only that walk's events.

---

## 5. Exclusion at the source, and eligibility in views

**Nothing is sent unless all six hold** (`analyticsAllowed`, §3):
1. **The build flag:** `NEXT_PUBLIC_ANALYTICS=on`, set only for the production deploy. Dev, preview and e2e builds don't set it.
2. **No automation:** `navigator.webdriver` is false. The WebDriver spec sets it to true under remote control, which covers Playwright.
3. **No known crawler** in the user agent (review F21). The user agent is read on the device and never sent.
4. **The production host:** `routable.boston-routable.workers.dev` (from `app/layout.jsx`'s `metadataBase`).
5. **Not a `Europe/*` time zone** (decision 12). The research suggests a lawyer check this before a public launch.
6. **The Profile switch** is not off (decision 12, D4).

**Team devices** send with `internal: true` after a one-time `?internal=1`, so the live pipeline stays testable. The device strips the parameter from the address bar, so a team link passed on can't silently exclude a tester (review F19).

**Pilot testers** open a personal `?tester=<code>` link once (D3). The code is stored, stripped from the address bar, and sent on every event. The code-to-person sheet stays with the team, outside the database.

**Every view reads `analytics.events_eligible`,** which removes:
- `internal` rows
- the installs listed in `analytics.team_installs`
- the accounts listed in `analytics.team_users`

Eligibility is decided in views; rows are never deleted to exclude them [PGlite: an internal device never appears].

---

## 6. Minimisation, retention and deletion

**Never collected:**
- coordinates, addresses or the place a person is at
- IP (there is no column)
- user agent (read on the device for the crawler check, never sent)
- time of day: no timestamp column, a day-only `event_id`, durations sent as differences in milliseconds measured on the device (`ms_since_open`, `ms_since_start`), and no string with a 10-digit run (review F8)
- free text: notes, names, comments and search strings
- walk titles

The database enforces the allowlist [PGlite]:
- an unknown event or prop is refused
- `"couldn't load my secret"` is refused (a space)
- `42.3601` is refused (not an integer)
- oversize props are refused
- future days are refused
- a malformed app version is refused

**Outside our table:** Supabase's API gateway logs keep the IP and time of every `log_events` call for the platform's own log retention (review F22). They aren't in our database or our metrics. The first-run notice must say so, rather than claiming "no IP".

**Retention:**
- `private.analytics_prune()` deletes raw events older than 13 months.
- `pg_cron` isn't installed [prod-read]. Either the lead runs `select private.analytics_prune();` monthly, or enabling `pg_cron` with a monthly job is approved (§9).
- Metric views recompute from raw events, so cohorts older than 13 months drop out. *shortcut: if the founder wants long-run totals, snapshot `analytics.metric_summary` monthly into a table; not built.*

**Deletion:**
- **`forget_my_analytics(install)`** deletes the caller's events, plus the signed-out events of this install and of every install the caller linked. Another person's signed-in events on a shared browser stay theirs [PGlite: deleted 4, left B's].
- **Browse-only visitors** can erase their install's events [PGlite].
- **With "Delete my walk history"** (decision 12): `reset_walk_history` calls it in its transaction (companion §8.1). Until the sync client ships, today's delete calls it (§3).
- **Late events after a reset** (review F7): `log_events` ignores events dated on or before the reset day, and the device clears its queue.
- **Account deletion** (none exists today): call `forget_my_analytics` first. The `on delete set null` foreign key is for Supabase's anonymous-user cleanup, so removing abandoned guests doesn't remove their installs' history from denominators.

---

## 7. Taxonomy, emit points and metrics

### 7.1 Events (research §8) and where the app emits them

| Event | Emitted in | Props (allowlisted) |
|---|---|---|
| `app_opened` | `app/page.jsx`, the first effect | `entry`: `direct`, `share_link` (`?share=`/`?walk=`), `invite` (`?lobby=`), `home_screen` (`display-mode: standalone`); `first_on_device`; `condition` (a pilot crossover arm, §7.3) |
| `walks_browsed` | `app/route-list.jsx`, `app/places-catalog.jsx`; once per surface per session | `surface`, `result_count`, `filters_on` |
| `walk_opened` | `openWalk(id, expand, completionId, origin)`, `app/page.jsx:1322` | `walk_id`, `source` (= `origin`), `rank` |
| `suggestions_shown` | the Right now, Near me and Pick a place surfaces (`lib/what-now.mjs` callers) | `surface`, `count` |
| `walk_created` | `app/plan-editor.jsx` save | `anchors`, `stops` |
| `walk_started` | `advance()` at the start, `app/page.jsx:1427–1431` | `walk_session` (= `walkRun.current.activityId`), `walk_id` (aliased for `preview:` and `custom:`, §3), `source_kind`, `origin`, `prompt` (the cue acted on, if any), `ms_since_open`, `condition` |
| `walk_end_opened` | the End panel opens (durability spec §9.1), on the walk or from the walking bar | `walk_session`, `stops_reached`, `has_memories`, `where` (`walk`, `bar`) |
| `walk_resume_offered` | session restore (1143–1164), the finish card | `walk_session`, `where` (`finish`, `walk_page`, `reload`) |
| `walk_resumed` | `resumeWalk` (1127), the finish card, and the walking bar's Resume | `walk_session`, `where` (`bar`, `list_card`, `link`, `reload`, `finish`, `walk_page`), `minutes_away` (`0_1`, `2_7`, `8_30`, `31_plus`) |
| `walk_ended` | the finish in `advance()`, `endWalk` (1122), the 12 h close, End or Finish on the bar, and a replace | `walk_session`, `status` (`completed`, `ended_early`), `stops_reached`, `stops_total`, `ms_since_start`, `minutes`, `kept`, `reason` (`user`, `timeout`, `replaced`), `where` (`walk`, `bar`; only when the person ended it) |
| `walk_left` | the walk view is left while the walk is on (walking-bar spec §9.7) | `walk_session`, `via` (`all_walks`, `back`, `tab`, `link`, `other`) |
| `walk_replace_asked`, `walk_replace_confirmed`, `walk_replace_cancelled` | the ask before another walk starts, and its answer (walking-bar spec §9.6) | `walk_session` (the walk that's on), `via` (`start`, `link`, `walk_this`, `lobby`, `profile`), `stops_reached` (a whole number) |
| `walk_restored` | a reload or reopen puts back a walk that was on, with no tap (walking-bar spec §9.5) | `walk_session`, `minutes_since_save` (`0_1`, `2_7`, `8_30`, `31_plus`), `landing` (`walk`, `link`) |
| `walk_deleted` | "Delete this walk" | `where`, `status`, `had_photos` |
| `walk_logged` | `app/log-page.jsx` save | `days_ago` (bucket), `has_photos` |
| `saved` | heart, list add, `saveForLater` (1445) | `what`, `where`, `walk_id` |
| `plan_saved` | `app/walk-day-sheet.jsx` | `days_ahead`, `walk_id` |
| `memory_created` | `lib/stop-photos.mjs` `withShot`, `lib/finds.mjs`, a note, the finish card pick | `kind`, `phase`, `walk_session` |
| `memory_viewed` | Profile album or a past walk opened | `surface`, `age_bucket` (`0_1`, `2_7`, `8_30`, `31_plus`) |
| `share_created`, `share_link_opened` | `lib/share-link.mjs` callers; page load with a share link | `kind`, `recipient_state` |
| `feed_opened` | `app/feed.jsx` open | none |
| `prompt_shown`, `prompt_acted` | any cue the app starts (finish suggestion, Next up, the guest durability line) | `prompt`, `where`, `browser` |
| `feedback_given` | the post-walk micro-question (when built) | `item`, `value` (1–5) |
| `api_usage` | `pagehide`, from `googleCalls()` | `nearby`, `details`, `photos`, `routes`, `autocomplete` |
| `error_shown` | `friendlyError` call sites; a save line entering a non-success state | `area` (`sync`, `auth`, `map`, `save`), `kind` (`offline`, `failed`, `rejected`, `auth`), `where` |
| `sync_recovered` | a waiting walk reaches the account | `after_seconds`, `attempts` |
| `signout_started`, `signout_confirm_shown`, `signout_completed`, `signout_cancelled` | the sign-out check (companion §7.3) | `unsynced_items`, `browser_only_photos`, `online`; `reason` (`unsynced`, `offline`, `photos`, and `walk_on` from the walking bar); `removed_items`, `removed_photos`, `confirmed` |
| `guest_claim_shown`, `guest_claim_added`, `guest_claim_left`, `guest_claim_failed` | the claim step (companion §7.2) | `walks`, `favorites`, `plans`, `photos` |
| `account_created_from_guest` | the upgrade in place succeeds | `walks_kept`, `photos_kept` |
| `history_delete_opened`, `history_delete_download_tapped`, `history_deleted`, `history_delete_failed` | "Delete my walk history" | `scope`, `walks`, `photos`, `kind` |
| `history_reset_applied` | another phone applies a reset | `removed_local`, `kept_in_progress` |
| `analytics_off` | the Profile switch, once, before sending stops (D4) | none: the event's day is the fact |

**Derived only, never logged:** eligible, first visit, first completion, second walk, voluntary, meaningful.

**Naming differences from the durability and walking-bar specs, resolved here so nothing is logged twice:**
- Durability's `prompt_tapped` is logged as the research's `prompt_acted`, because the cue classification reads one name.
- Durability's `walk_ended.reason` (`user` or `timeout`) takes the name; the research's optional after-walk "why" belongs in `feedback_given` if it is ever built. The walking bar adds `replaced`. A walk a sign-out ends is `user`: the person confirmed it.
- **`minutes_away` replaces durability's `minutes_since_end`** on `walk_resumed`. Both measure the time since the walk was last in front of the person (since it ended, or since they left it), and `where` says which. The bucket shape is `memory_viewed`'s `age_bucket`, in minutes.
- **`reload`, not the walking bar's `reopen`,** in `walk_resumed.where`. Durability's `walk_resume_offered` already uses `reload` for a fresh page load that finds the walk, and the app can't tell a reload from a reopen.
- **A replace end is `reason: replaced`, with no `where`.** The bar spec's `where: replace` would always equal it, and the ask's surface is on `walk_replace_confirmed.via`. `walk_replace_confirmed` and that `walk_ended` fire together: the first closes the ask (asked = confirmed + cancelled + dismissed), the second closes the walk's record.
- **Kept as new names:** `walk_restored` is automatic, while `walk_resumed` is a tap; folding them together would count reloads as people coming back. The replace events follow the `signout_*` pattern for a confirm step. `walk_left` has no existing equivalent.

### 7.2 Metric views (decided 19 Dec: decision 12, and D2–D4 in decision 15)

All views follow the same rules:
- They count **people** after exclusions.
- Days are Boston days. "Later day" means a later `occurred_on`.
- **One censoring rule,** `analytics.window_outcome(opened, success, days, off_on)`:
  - A window closes at *window + 2 days* after it opens. The 2 days are grace for events queued offline.
  - A success seen inside the window is `succeeded` once the window has closed, `succeeded_window_open` until then.
  - Someone who switched analytics off inside the window is `switched_off` (D4): not observed, never "not returning".
  - Otherwise it is `not_yet_observed` until the window closes, then `not_within_<n>_days`.
- `metric_summary` puts `succeeded` in the numerator, `succeeded` and `not_within_…` in the denominator, and everyone else in "not yet observed".

| View | Numerator | Denominator | Window (closes after) |
|---|---|---|---|
| `north_star_30d` (**the headline**, decision 12) | first completers whose **different walk session completed** on a **later day** within 30 days, the same route included, with any cue except `team` | first completers whose window has closed | 30 days (32) |
| `north_star_30d_different_route` | the same, but the second walk's `walk_id` differs from the first's | the same | 30 days (32) |
| `north_star_30d_self_only` | the same, but the second walk had no prompt of any kind (cue `self`) | the same | 30 days (32) |
| `north_star_30d_partial_2plus` | the same, but a walk ended early after 2+ stops also counts, as the first or the second | the same | 30 days (32) |
| `second_start_30d` | the same as the headline, with a *start* instead of a completion | the same | 30 days (32) |
| `activation_7d` | people whose first `walk_started` falls within 7 days of their first `app_opened` | people whose window has closed | 7 days (9) |
| `first_walk_completion` | first walk sessions completed within 12 h of their start (`ms_since_start`, measured on the device) | first walk sessions observed for 3+ days | 12 h (3 days, because there is no time of day) |
| `memory_retrieval_30d` | people who viewed a memory 8+ days old within 30 days of their first memory | people whose window has closed | 30 days (32) |
| `social_conversion_14d` | recipients who started a walk within 14 days of first opening a shared link | recipients whose window has closed | 14 days (16) |
| `recommendation_acceptance_weekly` | suggestion-sourced opens started in the same app open | suggestions shown | per Boston week |
| `decision_time_weekly` | median and range of `ms_since_open` at the first start of an app open | app opens with a start | per Boston week; no target |
| `api_spend_weekly` | estimated Google spend (prices must match `PRICE_USD` in `lib/api-budget.mjs`) | completed walks | per Boston week |
| `metric_summary` | numerator, denominator and not-yet-observed for each censored metric, a row each for the headline and its three variants, even at 0 | | |

**Every report shows the headline and its three variants together, never one instead of another** (decision 12), plus the gate below.

**The 31 January 2027 gate, `analytics.gate_2027_01_31`** (D2: the memo's definition, `docs/memos/go-no-go-measurement.md`):
- **Who counts:** enrolled testers, one unit per tester code (D3). A tester's phone and laptop count once, because both carry the code. All traffic is a second row, secondary.
- **Finished a walk:** a first completed walk by 31 January.
- **Started a different walk:** a later `walk_started` whose `walk_id` differs from the first's, on a later Boston day, by 31 January, with no team prompt within 7 days before it.
- **Shown as "of which", not removed:**
  - after a cue the person set up themselves (`origin` `today` or `from_here`, or a calendar event)
  - from a link or the feed (a social cue)
- **Also shown:** finishers still inside their 30 days, and finishers who switched off without a second start.
- **Columns:** `people` (enrolled), `finished_a_walk`, `started_a_different_walk`, `of_which_after_own_cue`, `of_which_from_link_or_feed`, `finishers_inside_30_days`, `finishers_switched_off`, and `reading`.
- **It is labelled "existence, not a rate":** counts with their denominators. Window-open cases are included, because on 31 January almost every tester is still inside their window.
- *Calendar events:* a start from a calendar reminder arrives with `origin` `saved` or `today` today. Until a calendar entry point sets its own `origin`, those count as "own cue" only through `today`. Recorded so the gap isn't mistaken for a result.

**Cues** (`analytics.walk_sessions.cue`):
- `team`: a dated entry within 7 days before the start, in `analytics.team_prompts` (by person) or in `analytics.tester_prompts` (by tester code, F13: the team doesn't know a guest tester's person id)
- `social`: origin `link` or `feed`
- `app`: a `prompt` on the start
- `self`: everything else

*Known limit (review F13): `self` is the class left over, so a cue the app forgets to record counts as `self` and inflates "self-prompted only". The emit points in §7.1 set `origin` and `prompt` on every start; an e2e check that each start surface sets one is part of the client build.*

**Partial walks** (`ended_early`) never count as a completion in the headline. A walk ended early and then resumed to completion counts once, as completed [PGlite: P11].

**Every view is versioned in its comment** (`v1 2026-12-19 (decided)`). Changing a definition means a new view version, not an edit to history.

**Not built (review F12), recorded so the gaps are known:**
- People in a `Europe/*` time zone while travelling stop sending without an `analytics_off`, so they can look like non-returners.
- Safari guests whose storage is cleared become a new install and a new person.
- People who erase their data leave no trace in either count; a dated tally (`analytics.erasures(day, n)`) wasn't built.
- No split by guest and account.

Each can be added as a new view version if the pilot shows it matters.

### 7.3 H1–H6: where each is measured (review F16)

The decision rules are the researcher's proposals (research §6 and §10), to be dated by the founder before the first tester. This table says only where each hypothesis is read. A crossover arm is the `condition` token on `app_opened` and `walk_started`, set by whichever mechanism runs the crossover (a build flag or the tester's link) and stored in `rt2:condition`. The client side of `condition` isn't built yet.

| Hypothesis | Events | Views, or a query | Offline protocol (not in analytics) |
|---|---|---|---|
| **H1** contextual discovery eases the first choice | `app_opened.condition` (`h1_list` or `h1_intent`), `walks_browsed`, `suggestions_shown`, `walk_opened.source`, `walk_started.ms_since_open` | `decision_time_weekly` and `recommendation_acceptance_weekly`, split by `condition` (a query; no view) | "explains why": the task interview |
| **H2** durable finish and archive raise voluntary revisits | `walk_ended`, `walk_end_opened`, `memory_viewed`, `sync_recovered`, `error_shown` (`area: sync`) | `north_star_30d` and its variants, `second_start_30d`, `memory_retrieval_30d`, the gate | recovery on a second device (the QA two-device protocol); "names the value later": interview |
| **H3** optional colour noticing adds richness without load | `walk_started.condition` (`h3_cameo_on` or `h3_cameo_off`), `memory_created` (`kind: cameo`), `prompt_shown`, `prompt_acted`, `feedback_given` | a crossover query by `condition` (no view) | immediate and delayed recall; self-reported interference |
| **H4** friends' reusable walks are actionable social proof | `feed_opened`, `share_created`, `share_link_opened`, `walk_opened.source` (`feed`, `link`), `saved`, `walk_started.origin` | `social_conversion_14d`; the gate's "from a link or the feed" | confidence, and feeling exposed: interview |
| **H5** user-chosen plans lower planning friction | `plan_saved` (`days_ahead`, `walk_id`), `walk_started` (`origin: saved` or `today`) | planned walk started by its day + 2 (a query; no view). Reminders aren't built | why a plan went stale: interview |
| **H6** visual craft raises confidence and delight | `error_shown`, `walk_started.ms_since_open` | `decision_time_weekly` only as a guard against slower tasks | paired, counterbalanced tasks: perceived quality, comprehension, errors. A positive rating is not retention evidence |

---

## 8. Validation [PGlite 0.3.16, Postgres 17.5]: 45/45

Run on the 19 repo migrations (as renamed to production's versions), then the companion's m1, then this m2. Every check passes.

**`analytics.test.mjs` (27):**
- **Applying:** m2 applies after m1, and applies again unchanged.
- **Writing:**
  - a browse-only visitor can log through `log_events()`, and a retried event is one row
  - `event_id` is a valid UUIDv7 whose first 48 bits are midnight UTC of the day; a full-millisecond v7 or a random v4 is refused
  - a signed-in event carries the session's user id, set by the database; a `user_id` in the request is ignored
  - direct table writes are refused ("permission denied for table analytics_events"), and neither visitors nor accounts can read or change events
  - minimisation is enforced: unknown event, unknown prop, free text, a decimal (coordinates), oversize props, a future day and a bad app version are all refused
  - the durability spec's events (its §13) are accepted with their props
  - one invalid event is skipped and counted while the valid one lands
  - a flood from one install is capped at 1,000 a day, and the rest come back `capped`
- **Identity and erasure:**
  - an account links only its own installs
  - forget deletes my events and this browser's pre-sign-in events; another person's events on the shared browser stay
  - a browse-only visitor can erase this install's events
  - deleting walk history also erases the person's analytics (decision 12)
- **Metrics:**
  - activation 7 d: a start 5 days after the first open succeeds, one 10 days after doesn't, and 3 days of follow-up is not yet observed
  - the north star per person matches the definitions across the synthetic timelines: windows, same day, day 35, partial, team prompts, open windows, a resumed walk
  - an internal device never appears
  - a guest who claims their walks into the account is one person
  - the north star summary is 3 / 8 with 2 not yet observed; activation is 2 / 3 with 1 not yet observed
  - first-walk completion uses the device-measured duration
  - memory retrieval and social conversion are each 1 / 2 with 1 not yet observed
  - the weekly views run; spend per completed walk uses the api-budget prices (10 details + 20 photos + 4 routes = $0.33)
- **Access and retention:** the metric views aren't reachable with client roles ("permission denied for schema analytics"); the prune runs.
- **The walking bar's events:** all 10 are accepted with their enums and counts. 13 values outside them are refused, among them `reopen`, the old `minutes_since_end`, raw minutes instead of a bucket, `where: replace`, and a stop name in `stops_reached`. The test failed first: 9 of the 10 were refused as unknown, and 4 bad values were accepted.

**`attacks-analytics.test.mjs` (8): the review's attacks, ported as tests.** Each failed at `8633480` and passes after its fix:

| Finding | Before the fix (`8633480`) | After |
|---|---|---|
| F10, one bad field | a `seq` of 1.5 failed the whole call | only that event is `invalid`; the rest land |
| F4(a), invented walkers | 5 invented people (anon key only) were inserted, 4 events each; the north star went from 0/0 to 5/5 | walk starts and ends without a session are refused; the north star doesn't move; a guest's real walk still lands |
| F8, time in walk ids | 3 leaking ids inserted (`preview:` and `custom:` with milliseconds, a 10-digit run) | refused; a `logged:<uuid>`, a UUID `walk_session` and `route-123456789` are accepted |
| F6, shared browser (S5) | the guest session's walk was credited to the account | it stays the guest's |
| F6, claim of one walk (S7) | all three of the guest's events moved to the account | only that walk's events move |
| F7, late events after a reset | 4 inserted | ignored; an event dated the next day is kept |
| F2, caps | per install `{ignored:1, inserted:1}` past the cap; a guest session had no cap | 1,000 per install and 2,000 per session, counted once per call; the rest `capped` |
| F3, the visitor cap | near the cap `{ignored:51, inserted:49}`; at the cap `{ignored:100}`, which the device treats as delivered; one per-row trigger; two calls took 1,333 ms | near the cap 50 inserted and 50 `capped`; at the cap 0 inserted and 100 `capped`; no per-row trigger; two calls at the cap took 27 ms (measured once while developing) |

**`metrics.test.mjs` (10): the decided definitions.**
- **F5:**
  - per person, the headline and its three variants as decided:
    - the same route again: 1 0 1 1
    - a different route: 1 1 1 1
    - a second walk after an app prompt: 1 1 0 1
    - a second walk ended early after 2 stops: 0 0 0 1
    - ended early after 1 stop: 0 0 0 0
  - `walk_sessions` carries `walk_id`
  - `metric_summary` has every variant
  - all 13 metric views are commented `v1 2026-12-19 (decided)`
- **D4:**
  - switched off inside the window is `switched_off`; a success before it stays a success; switching off after the window changes nothing
  - `metric_summary` counts the switched-off person as not observed (headline 4 / 7, 1 not observed)
- **D3:** a tester code is 6–12 lowercase letters or digits, on events and in `pilot_testers`; anything else is refused.
- **D2:**
  - **Enrolled testers:** 6 enrolled, 5 finished, 2 started a different walk on a later day without a team prompt, 1 of them after a day they picked; 4 still inside 30 days; 1 switched off.
  - **Counted once per tester:** one tester's different walk was started on their second device, and it counts for that tester, because both devices carry the code.
  - **Not counted:**
    - the same walk again
    - a team prompt logged by code removes that start
    - a start on 1 February is too late
    - an unenrolled code isn't a tester
  - **All traffic** is the secondary row: 5 different-walk starts, 1 from a shared link.
- **F16:** `app_opened` and `walk_started` carry a `condition` token; free text is still refused.

**Tests in the repo:**

| Test | Layer, runner |
|---|---|
| `supabase/tests/analytics.test.mjs` (27), `attacks-analytics.test.mjs` (8), `metrics.test.mjs` (10), harness `supabase/tests/pglite.mjs` | P, `npm test` |
| `lib/analytics.test.mjs` (with the client): a day-only id; the Boston day across midnight UTC from `formatToParts`; each gate of `analyticsAllowed` (build flag, webdriver, crawler, host, `Europe/`, switch); `readLinkFlags` stores and strips `internal` and `tester` and refuses a bad code; walk id aliases are stable per walk; the queue keeps `event_id` across retries and keeps `capped` events; `analytics_off` is the last event sent; device-side prop checks match the SQL allowlist (one fixture list, used by both tests) | U, `npm test` |
| `e2e/analytics.spec.mjs`: under Playwright (`navigator.webdriver`) and without the build flag, **zero** requests reach `log_events` | E, `npm run e2e` |

---

## 9. Decisions

**Decided 19 Dec, and built:**
1. **Consent** (decision 12): on, with a one-line notice at first run and an off switch in Profile. Pilot testers also sign a research consent. The notice mentions the API logs (§6, F22).
2. **EU time zones** (decision 12): a device in a `Europe/*` time zone sends nothing (§3). A lawyer check before any public launch.
3. **"Delete my walk history" erases analytics** (decision 12): built into `reset_walk_history`, and into today's delete until the sync client ships (§3).
4. **The north star** (decision 12): any completed walk on a later day within 30 days, the same route included, any cue but the team's, completed walks only. The three variants are reported alongside, never instead (§7.2).
5. **The 31 January gate** (D2): the memo's definition, `gate_2027_01_31`, reported next to the north star (§7.2).
6. **Tester codes** (D3): a personal `?tester=` link, `analytics.pilot_testers` with no names, and a gate that counts only enrolled codes.
7. **Switching off** (D4): one last `analytics_off`, then nothing, and "not observed" in every view.
8. **Analytics ships before the sync client** (O2, the lead).

**Still needing the user, one line each:**
1. **Retention:** run the prune by hand each month, or approve enabling `pg_cron` for it?
2. **Team lists:** insert the team's account ids and install ids into `analytics.team_users` and `analytics.team_installs` (a production write).
3. **Tester enrolment:** insert each tester's code into `analytics.pilot_testers` as they're enrolled (a production write, codes only).
4. **`walk_events`:** stop writing it once analytics is verified (also listed in the companion)?
5. **Deploy:** apply the migration with the companion's (its §11, step 4), then deploy with `NEXT_PUBLIC_ANALYTICS=on` for the production build only.

---

## 10. Rollout, effort and risks

**Rollout:**

| # | Step | Exact SQL or command | Approval |
|---|---|---|---|
| 1 | Dry run | `begin;` + the migration body + `select to_regclass('public.analytics_events') is not null, has_function_privilege('anon','public.log_events(jsonb)','execute'), not has_table_privilege('anon','public.analytics_events','insert');` + `rollback;` then `select to_regclass('public.analytics_events') is null as left_nothing;` | lead (`BEGIN … ROLLBACK`) |
| 2 | Apply, with the companion's migration in the same step (O2) | MCP `apply_migration`, `profile_items` then `analytics_events` (companion §11, step 4) | user |
| 3 | Team lists and testers | `insert into analytics.team_users (user_id) values (…) on conflict do nothing;`, the same for `analytics.team_installs`, and `insert into analytics.pilot_testers (code, joined_on) values ('<code>', '<day>') on conflict do nothing;` per tester | user |
| 4 | Deploy the analytics client, before the sync client (O2) | the production build with `NEXT_PUBLIC_ANALYTICS=on` (only there) | user |
| 5 | Verify, read-only | `select name, count(*) from public.analytics_events where received_on = (now() at time zone 'America/New_York')::date group by 1 order by 1;` and `select * from analytics.metric_summary;` | none |
| 6 | Monthly | `select private.analytics_prune();`, or the `pg_cron` job if approved | user (for `pg_cron`) |

**Rollback:**
- Before anything is logged: `drop schema analytics cascade; drop function public.log_events(jsonb), public.forget_my_analytics(uuid), private.analytics_event_ok(text, jsonb), private.analytics_prune(); drop table public.analytics_events, public.analytics_installs;` (the schema drop takes the views, the team and tester tables, and `analytics.window_outcome`). `reset_walk_history` and `redeem_guest_claim` check for these objects before using them, so the companion's migration keeps working without them.
- After events exist, this is destructive and needs approval.
- Turning analytics off without a schema change: unset the build flag and redeploy.

**Cost:**
- **Google:** none.
- **Storage:** a pilot person sends roughly 30–100 events on an active day, about 300 B each, so 10–30 KB a day.
- **Requests:** one RPC per flush.

**Effort:** about 2–3 days:
- the migration and suites: done (Op 11 and the review fixes)
- `lib/analytics.mjs` with its own flush, the link flags, aliases and its tests: 1
- the emit points, the Profile switch and today's delete calling `forget_my_analytics`: 1
- e2e and the rollout with the lead: 0.5

**Risks:**
1. **`anon` can call a definer function.** *Mitigation:* the allowlist, the caps counted once per call, batch limits, walk events only with a session, no reads, and an isolated insert. Supabase's advisor will likely flag it; the reason is documented. The visitor cap can still be filled by someone determined; real visitors' events then come back `capped` and wait on their devices for the next day, so nothing is lost silently.
2. **Small n.** Per the research, report each person's timeline and Wilson intervals, not percentages alone.
3. **Person resolution** undercounts people who clear storage and never sign in. Each such reset counts as a new person, which inflates the activation denominator. That is accepted for a pilot.
4. **Prices in `api_spend_weekly`** are copied from `lib/api-budget.mjs`. *Mitigation:* a unit test compares the two.
