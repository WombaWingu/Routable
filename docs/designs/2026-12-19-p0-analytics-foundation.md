# P0 analytics foundation: first-party usage events and censored metrics (R11)

*Implementation spec, wave 2, 19 December 2026. Author: engineer. Status: revised after the independent review (`docs/reviews/2026-12-19-p0-specs-review.md`), the decisions of 19 Dec (decision 12; the lead's O2; the founder's D2, D3 and D4 in decision 15), and again after the re-review (`docs/reviews/2026-12-19-p0-sync-rereview.md`, F24–F39 and O7) and decision 17 (pilot testers stay guests). 20 December: the client gained the six additions the screens need (§3, "What the screens need"), and the founder chose the short first-launch line (§6, §9). Later on 20 December: the fixes for the second review (`docs/reviews/2026-12-20-analytics-fixes-review.md` M-1, S-2, S-3, W-1 to W-8) and QA's N1 to N4 (`docs/reviews/2026-12-20-qa-analytics-fixes.md`), with the lead's definitions for W-2 and W-7 (§3, §7.1, §8). Then the fixes for the third review (`docs/reviews/2026-12-20-analytics-round3-review.md` V-1 to V-5) and QA's N5 to N8 and C1 (`docs/reviews/2026-12-21-qa-analytics-round3.md`). The SQL is built and tested on `feat/p0-sync` (`supabase/migrations/20261219190100_analytics_events.sql`). Nothing is applied or deployed.*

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
  - Browse-only visitors (no session) can log, but walk and memory events need a session, so nobody can invent walkers with the public key. Without one they come back `needs_session`, and the device keeps them until the guest session exists (re-review F27).
  - Daily caps: 1,000 events per install; 2,000 per account session and 300 per guest session; 10,000 for all visitors together (about 3 MB, re-review F35) and 30,000 for all guest sessions together (about 10 MB, re-check M2). What a cap stops comes back as `capped`, and the device keeps it.
  - An event may be at most 7 days late (decision 18), the views' grace for offline queues, so nobody can send a finished history at once (re-review F30).
  - Every count has a maximum, and every prop a metric reads has a list of allowed values (re-review F31).
- **Identity** is a random install id in localStorage. There is no fingerprinting. Signing in links the install to the account.
- **Dev and automated traffic** is never sent. Team devices are flagged and excluded in every view.
- **Metrics are views** in a schema the API doesn't expose:
  - each has a numerator, a denominator and a window
  - a window that hasn't closed is "not yet observed", never a failure
- **Retention:** raw events are kept 13 months.
- **Erasure:** "Delete my walk history" erases the person's analytics too (decision 12). `forget_my_analytics` records the erasure, so an event that arrives later from before it, or from its day on another browser, is ignored; the browser that asked keeps the rest of its day (re-review F28, F29). It takes the caller's `log_events` lock first (pass 5, P5-2), so a batch in flight from the same person on another tab or device either commits first and is erased with the rest, or waits and meets the erasure record [Postgres 17.12, `npm run test:pg17`: without the lock, 3 events in flight and 2 arriving survived; with it, 0]. *Known limit:* a visitor browser linked to the account is locked by its install, not the account, so it isn't serialized with the erasure.
- **Measurement, fixed before any data (decided 19 Dec):** the north star and its three variants; the 31 January gate, counted by tester code; switching analytics off counts as "not observed", never as "not returning" (§7.2). The north star and the gate each have an enrolled-tester line beside all traffic, and activation and social conversion count browsers (re-review F24, F30; decided, decision 18).

**Validation [PGlite 0.3.16, Postgres 17.5]:** every check in `supabase/tests/` that covers this migration, and on the device `lib/analytics.test.mjs` and `lib/on-screen.test.mjs`, run by `npm test`; the browser specs by `npm run e2e` (§8 names the files; how many each holds is in the run, not here). **Decisions:** §9.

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
- **Daily caps:** 1,000 events per install; 2,000 per account session; 300 per guest session (re-check M2, the lead's call: the spec's 10–30 KB a person is about 30–90 events, and 2,000 let one guest store about 0.7 MB a day, with a fresh allowance per guest and per day); 10,000 for all visitors together (re-review F35: about 3 MB a day, room for hundreds of real visitors); 30,000 for all guest sessions together (re-check M2: about 10 MB a day, whatever the number of guests). A guest is read from the JWT's `is_anonymous`, and each event records it (`guest_session`). At a cap, events wait on the device for the next Boston day, for at most 7 days (decision 18), so a full pool delays events, and a pool someone fills every day for 8 days would lose them. **One call at a time per caller** (pass 4, P4-9): `log_events` first takes a transaction advisory lock on the caller (the account or guest; a visitor by the batch's first install), because each call reads the caps once, and parallel calls from one guest could otherwise pass 300 by about 100 each. The shared pools can still overshoot: N calls from different callers at once can pass a pool by (N − 1) × min(what's left, 100), bounded by the database connections PostgREST holds. [PGlite: the lock is held, with the right key.] [Postgres 17.12, `npm run test:pg17` (F17): two calls from one guest at 250 insert 40 and 10, the second waiting for the first, 300 in all; 8 calls sent at once with 50 left in either pool went 350 over, the worst case.] **Pilot testers aren't pooled** (pass 4, P4-3, and Op 29, the lead's calls): events carrying an enrolled code skip both shared pools, the visitors' 10,000 (a tester's first link open has no session yet) and the guests' 30,000, and count against that code's own 3,000 a day instead, visitor and guest events together (about 1 MB; ten of a tester's guests at 300). Codes are 10 random letters, so a troll can't guess one, and a leaked code can't reopen the volume [PGlite: with the guest pool full, an enrolled tester's walk is inserted and a typo'd code's is capped; with the visitor pool full, an enrolled link open is inserted and a typo'd one capped; a code's 3,001st event of the day is capped, whether a visitor's or a guest's]. *Before:* one IP's free guest sessions (30 an hour by Supabase's default, not checked in production) could store about 549 MB a day, past the Free plan's 500 MB, where Supabase can make the database read-only for everyone.
  - Each cap is counted once per call, not per row, so a full cap costs one count, not a trigger per event.
  - What a cap stops comes back as `capped`, which the device keeps, rather than `ignored`, which it treats as delivered.
- **Walk and memory events need a session** (`walk_started`, `walk_ended`, `memory_created`, `memory_viewed`). Without one, anyone with the publishable key could invent walkers and move the north star. They come back `needs_session`, which the device keeps (re-review F27).
- **At most 7 days late** (re-review F30; decision 18): a free guest session can't send a whole finished history in one call. Seven days instead of two doesn't speed up forging: a made-up success still waits out its whole window before it counts (§10, risk 1).
- **Installs:** guests can't link installs, and an account links at most 20 (re-review F35).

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
- **When:** it reads nothing from the companion's `profile_items` (re-review F28, O5), so it can be applied on its own. The lead's call: it is applied once these fixes are reviewed, and analytics is switched on only after the O7 dry run passes; `profile_items` waits for the sync client (§10).
- **Version:** provisional; it is renamed to production's when applied.

**Grants and roles, reviewed:**

| Object | Runs as | Clients |
|---|---|---|
| `public.analytics_events` | — | no grants; RLS on with no policies |
| `public.log_events(jsonb)` | definer, `search_path ''` | EXECUTE for `anon` and `authenticated` |
| `public.analytics_installs` | — | `authenticated`: insert and select of their own rows (select so an upsert can ignore duplicates) |
| `public.forget_my_analytics(uuid)` | definer, `search_path ''` | EXECUTE for `anon` and `authenticated` |
| `private.analytics_erasures` | — | no grants; RLS on with no policies. Written and read only by the two definer functions above |
| `private.analytics_event_ok`, `private.analytics_prune`, `private.analytics_installs_cap` (trigger) | `search_path ''` | revoked from everyone (`private` isn't exposed, and `anon` has no USAGE on it [prod-read]) |
| schema `analytics`: tables, views and `analytics.window_outcome()` | views run as their owner | revoked from `public`, `anon` and `authenticated`. The founder reads through the SQL editor or MCP, as today |

**What the migration contains, in order:**
1. **`private.analytics_event_ok(name, props)`: the allowlist.**
   - Event names, and the prop keys each may carry (§7.1).
   - Values are booleans, whole numbers, or tokens matching `^[A-Za-z0-9_:.-]{1,64}$`, so free text and coordinates (decimals) can't get in.
   - **A string with 10 or more digits in a row is refused** (review F8): that is a `Date.now()` or Unix time, a time of day. UUIDs are set aside first; otherwise 1.6% of random UUIDs would be refused (measured over 200,000).
   - `analytics_off` takes no props (D4). `app_opened` and `walk_started` take an optional `condition` token (F16, §7.3).
   - **Rules per prop** (re-review F31; walking-bar spec §14): a value must be one of the listed strings, or a whole number from 0 to the listed maximum. Every count has a maximum, and every prop a metric reads has its values listed: `entry`, `origin`, `source_kind`, `prompt`, `status`, `age_bucket`, and the walking bar's (§7.1).
   - **Required props** (re-review F26): `walk_started` needs `walk_session`, `walk_id` and `origin`; `walk_ended` needs `walk_session` and `status`; `tester_code_entered` needs `via`.
2. **`public.analytics_events`.**
   - **Columns:** `event_id` (day-only v7, checked), `install_id`, `user_id` (foreign key, `on delete set null`), `session_id`, `seq`, `name`, `props`, `occurred_on` (from 7 days before `received_on` to 1 day after it, decision 18), `received_on`, `app_version` (format checked), `internal`, `tester` (optional, `^[a-z0-9]{6,12}$`, D3), and `had_session` (set by `log_events`; kept when a deleted guest's `user_id` goes null, re-review F32).
   - **Indexes:** `(install_id, received_on)`, `(user_id, received_on)`, `(name, occurred_on)`, and a partial `(received_on) where not had_session` for the visitor cap.
   - RLS is on, with no policies and no client grants.
3. **`public.log_events(events)`.** For each batch of up to 100:
   - The caps are counted once per call (§1, decision 3).
   - **Each event in its own exception block** (review F10): its fields are converted there, so a fractional `seq` or a malformed day is that event's `invalid`.
   - **Walk and memory events need a session** (review F4); without one they are `needs_session` (re-review F27).
   - **After an erasure** (`private.analytics_erasures`, written by `forget_my_analytics`): events dated before its Boston day are ignored, and so are events dated on that day from any browser but the one that asked (review F7; re-review F28, F29). For a visitor with no session, an account's or guest's erasure is looked up by the install that asked.
   - `user_id` is the session's; `had_session` is whether there was one; `received_on` is the server's Boston day; a retried `event_id` is ignored.
   - It returns `{inserted, ignored, invalid, capped, needs_session}`.
4. **`public.analytics_installs`,** with RLS: an account links and sees only its own installs; guests can't link (their events carry their own id); a row-level trigger stops an account at 20 installs, so one bulk insert can't get past it (re-review F35).
5. **`private.analytics_erasures` and `public.forget_my_analytics(p_install)`** (§6). One row per account or guest, updated on each erasure. A visitor with no session keeps no row (re-check M1, the lead's call): before, logging one event and erasing it added a row per request, without limit. A visitor's install is one browser, and that browser clears its own queue when it erases, so nothing from before is resent. *Known limit:* a visitor's event still in flight during the erasure, from another tab, can land; it carries no person.
6. **`private.analytics_prune()`:** raw events older than 13 months go, and erasure records after 14 days. The last event an erasure must refuse is dated the erasure day and arrives at most 7 days later, so 7 is the minimum; 14 keeps a full grace of margin, so a prune never meets that boundary, for one id and a day per erasure (decision 18).
7. **The `analytics` schema:**
   - **Team tables:** `team_users`, `team_installs`, `team_prompts` (person, day); `pilot_testers (code, joined_on)` with no names (D3), each code 10 random lowercase letters (`^[a-z]{10}$`, decision 19); `tester_prompts (code, day)`, because the team knows a tester only by code (F13).
   - **Identity views:** `events_resolved` (§4) and `events_eligible` (§5).
   - **Building blocks:** `walk_sessions`, one row per walk session with its install, `walk_id` (`saved:<id>` read as `share:<id>`), start day, the day it ended, stops reached, outcome, tester code and cue; `units`, who each population counts (enrolled testers by code, all traffic by person); and `switched_off` (D4).
   - **`analytics.window_outcome()`:** the one censoring rule (§7.2).
   - **The metric views and `gate_2027_01_31`** (§7.2), each commented `v1` and the day its definition was settled (`v1 2026-12-20 (decided)` for `recommendation_acceptance_weekly`, decision 28; `v1 2026-12-19 (decided)` for the rest), and `metric_summary`.

---

## 3. The device (`lib/analytics.mjs`)

**Built 19 and 20 Dec, and wired into the app on 20 Dec** (`app/auth-gate.jsx`, `app/usage.jsx`, `app/page.jsx`, `app/profile.jsx` and the list's components; e2e in `e2e/usage.spec.mjs`, `e2e/analytics.spec.mjs` and `e2e/analytics-review.spec.mjs`). Unit tests: `lib/analytics.test.mjs` against a fake `log_events`, and `lib/on-screen.test.mjs` for the on-screen rule (§7.1). Contract test: `supabase/tests/analytics-contract.test.mjs`, with every shape the device builds going through the real `log_events` in PGlite. The lists are `lib/analytics-allowlist.mjs`, and the contract test fails if they differ from the migration's.
- **`createAnalytics({ storage, send, erase, session, ensureSession, link, enabled, today, now, win, doc })`** builds one device's analytics. The defaults are the browser's, and `export const analytics` is the app's instance, the one the wiring uses. Its `ensureSession` is the walk start's own guest sign-in, `excursionSession` (`lib/log-excursion.mjs`), so the F27 retry runs in the app (pass 4, P4-6; it was `null` before).
- **Recording and flushing:** `track(name, props)`, `flush()`, and `start()` (it learns the session, adds the triggers and resolves to a stop function).
- **Tester code and link flags:** `readLinkFlags(url, history)` and `enterTesterCode(code)` (Profile, decision 17).
- **Around sign-in and sign-out:** `beforeAuthChange()` (the 5 s flush before a sign-in, sign-up, claim or sign-out), `signedIn(userId, { permanent })` on every auth change that has a session (sign-in, sign-up, claim, token refresh, an upgrade in place), with `permanent: !user.is_anonymous` always passed, and `signedOut()`.
- **Erasure:** `installId()` is the `p_install` every `reset_walk_history` and `forget_my_analytics` call passes (re-review L6). It only reads: `null` if this browser never recorded an event.
- **The switch:** `switchOff()` and `switchOn()`.
- **The screens:** `snapshot()`, `subscribe(fn)` and `markTold()`; and `forget()` for a delete (below, "What the screens need").
- **Owner:** each queued event keeps the session's user id, `null` for none, or `?` until the first session read. A flush reads the session and drops events owned by any other user. A walk or memory event with no owner becomes the guest's when a guest session is learned, and is dropped when an account's is (M3, below).
- **Erasure's queue** (pass 4, P4-2): `forgetQueued({ keepWalkSession, resetAt })` stops any flush from starting, waits for the batch in flight to land (the run sends no further batch while paused, pass 5, P5-6, so the kept walk's events wait for resume rather than going out and being erased), then drops the queue except the kept walk's events; with `resetAt` (a reset heard later) only events dated on or before its Boston day go. It resolves to `resume()`, which the caller runs once the server has answered, so nothing is sent in between. The sync client calls it as its `forgetAnalytics` hook: before `reset_walk_history` or `forget_my_analytics`, and when it applies a reset heard later [PGlite: a visitor's queued events and a batch in flight leave nothing behind; 2 come back without it].
- **Not built in this module:** the emit points, `app_opened` and `walks_browsed` once per session, `api_usage` on `pagehide`, and re-recording a kept walk's `walk_started` after the reset. These come with the wiring.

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
  if (tester && /^[a-z]{10}$/.test(tester)) store.setItem("rt2:tester", tester);   // CODE in lib/analytics.mjs (P4-7)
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
- `tester` is the code from the tester's personal link, or entered in Profile (D3, decision 17), stored as `rt2:tester`. A malformed code is never stored, and the database refuses one anyway.
- **Owner** (re-review F34): each event also keeps, on the device only, the session's user id when it was recorded (`null` for none). It is never sent; it decides under which session the event may go (below). A walk or memory event recorded with no session belongs to the guest session this browser's walk start creates (re-check M3, below).

**Walk ids, one per walk on every device (`analyticsWalkId(walk)`; review F8, re-review F26 and F39):** every `walk_id` the device sends goes through one function, so `walk_started` always has a valid one (the database requires it):
- only these go as they are, an allow-list (pass 4, P4-11): a catalogue walk's slug (`^[a-z0-9]+(-[a-z0-9]+)*$`; all 65 in `public/routes.json` match), and `logged:`, `custom:`, `share:` or `lobby:` followed by a UUID
- a friend's walk: `share:<share id>`, whether walked from the link (`share:`) or from the saved copy (`saved:`, `savedCopy` in `lib/social.mjs`). The views read `saved:` as `share:` too, for any older client
- anything else, whether or not the database would take it (an older `custom:${Date.now()}` still in a saved walk, `preview:<UUID>` from `openSuggestion` and `draft:<stop>|<stop>` from `draftWalk` in `app/page.jsx`, a single-place `draft:google:<place id>` that the database would take but that names a place, a bare place id, or longer than 64 characters): its prefix, then 16 letters `a`–`p` (4 bits each) from SHA-256 over the walk's stop ids in order, such as `custom:dpjamkce…`. Letters rather than hex: 16 hex digits contain a run of 10 digits about 3% of the time (re-check M4: 2.94% of 200,000), which the database refuses, and then that walk's `walk_started` would be refused on every device. Letters can't hold a digit, so the hash part can never be refused; tested over 200,000 stop lists on the device and 900 through the real `log_events`, all inserted. Every device that holds the walk computes the same id without storing anything, it carries no time, and the same stops in the same order are the same walk. It is pseudonymous, not secret: the stops can be recovered from a list of candidate places (P4-12, §6). It replaces the per-device random aliases, which made one older custom walk look "different" on two devices (re-review F39).
- **a suggested walk (`preview:`), keyed** (review W-7, the lead's decision, 20 Dec): Near me, Pick a place, Find stops after it, Build from here and Start with 2 stops start where the person is (for Pick a place, the place they said they are at now). So its hash covers a random per-install secret before the stops: `rt2:analytics:secret`, a UUID made on first use, kept in localStorage, never sent, and replaced whenever usage data is erased (`forgetQueued`, which "Delete my walk history" runs first). Once the app uses the sync client, a reset another phone made and this one hears later replaces it too, through the same `forgetQueued`; today's app doesn't hear those. **It's written only where the install id may be, and once the first-launch line was seen** (review V-3; `walkSecret` in `lib/analytics.mjs`): with usage data off, in a European time zone, on a build that doesn't send, or before the line, opening and starting a suggested walk keeps nothing new in this browser. The same walk on the same install keeps its id, so `north_star_30d_different_route` and the acceptance join still compare like with like; on another install, or after an erase, it is another id. A list of places can't give it back. There, and where storage refuses it, the page keeps one in memory for its life, so a walk's open and its start still share an id; once the line has been seen, that one is stored [unit: `lib/analytics.test.mjs` › W-7 and V-3; e2e: `e2e/usage.spec.mjs` › AC-14].
- new custom walks get `crypto.randomUUID()` ids, as `logged:` ids already do. The database refuses any 10-digit run that slips through.

**Prop checks on the device** (re-review F39): props are checked by the same rules as the database before they are queued (tokens `^[A-Za-z0-9_:.-]{1,64}$`, no 10-digit runs, whole numbers within each prop's maximum, the listed values, booleans; one fixture list shared with the SQL tests). The device also refuses a decimal or a clock time inside a token (`DEVICE_ONLY`: `\d\.\d` or `\d:\d\d`), which the database's token rule alone would let through. A coordinate or a time of day can't be sent as a string. The contract test checks that the device is never looser than `private.analytics_event_ok`, and stricter only there. A prop that would be refused is dropped from the event, not the whole event, with a console warning in development. Only a missing or refused *required* prop (§2) drops the event, which `analyticsWalkId` rules out for `walk_id`.

**Once per session:** events such as `walks_browsed` (once per surface per session) and `app_opened` keep a session flag.

**Flushing (its own loop until the sync client lands, O2):**
- `flush()` runs:
  - at app start
  - on `online`
  - on `visibilitychange`, both ways
  - every 30 s while the queue isn't empty
  - on `pagehide`, with `keepalive: true` through the Supabase client's `fetch`
- `rpc('log_events', { events })` sends at most 100 events per call, all with one owner: the current session's user id, or none. Network errors back off at 1, 4 and 10 s, then 30 s.
- **Walk and memory events wait for a session** (re-review F27; re-check M3): `walk_started`, `walk_ended`, `memory_created` and `memory_viewed` recorded with no session stay in the queue, and belong to the guest session this browser's walk start creates. They are re-stamped with that guest's user id when its sign-in succeeds (`signedIn` with `permanent: false`, or a flush that finds a guest session), then go under it like any guest event. If an account's session is learned first, they are dropped: they never go to an account, and never with the publishable key alone. A walk's start makes the guest session, as today; if that fails (offline, or the sign-in limit), the device retries it on `online` and on each flush trigger, with the same backoff, while the walk is on or such events are waiting, except while someone signs in (below).
- **The result:** of the batch, the last `capped` stay at the front and wait for the next Boston day, since the caps are daily. The rest leave the queue, except, when `needs_session` is above 0, the walk and memory events among them, which stay until there is a session. (The database applies the same four names, so the device knows which they were.)
- **Too old to send** (re-review F30; decision 18): an event dated more than 7 Boston days back is dropped from the queue before sending, with a console warning in development; the database would refuse it. *Known limit:* a phone offline for 8 days or more loses those days' events. The views' 7-day grace assumes that.
- *shortcut:* the queue is capped at 2,000 events, and the oldest are dropped past that. Fine for a pilot; revisit if people browse offline for weeks.

**Signing in** (re-review F34; F6's device part): before any sign-in, sign-up or claim, `flush()` runs under the current session (a guest's, or none), inside the same 5 s cap as sign-out. It never creates a guest (pass 4, P4-6): from `beforeAuthChange()` until `signedIn` or `signedOut`, or 60 s for a sign-in that failed without either, no guest sign-in is attempted, since the sign-in would replace it and leave the walk with an orphan guest. A walk waiting without an owner stays queued for the guest a later walk start or flush makes. Afterwards, events whose owner is another user id are dropped, never sent under the new session. A visitor's events with no owner (`app_opened`, browsing: anything but the four walk and memory events) may still go, with the publishable key only (a request without the session's token), so they stay a visitor's events and reach the account only through the install link. Walk and memory events with no owner are the guest's or dropped, as above. An upgrade in place keeps the guest's user id, so nothing is dropped.

**Switching off (D4, decided 19 Dec):**
- The Profile switch records one last `analytics_off` (no props; the day is the event's own) and stops recording anything else at once. It stores `rt2:analytics = off` only once `analytics_off` is delivered (`inserted` or `ignored`); until then the queue keeps flushing, offline included, on its usual triggers (re-review F39). Whatever was queued before the switch is dropped, not sent (pass 4, P4-1, the lead's call): after a walk in a dead zone that would be the whole walk. A batch already in flight still lands. So nothing else is sent after the switch, and nothing at all after `analytics_off` lands.
- Every metric then counts the person as "not observed" from that day, never as "not returning" (§7.2).
- **The switch's copy must say so.** The words are the designer's. The content: one last note with today's date is sent so the person isn't counted as gone, and nothing after it.
- **`stopping` with no `analytics_off` left in the queue is off.** The note can pass 7 days, go with a delete, or go at a sign-out; before, the switch then stayed on `stopping` for good.
- Switching back on resumes sending. The views keep treating the person as not observed from their first `analytics_off` (conservative).

**Erasure on the device (review F7):**
- **Before the sync client ships (O2),** today's "Delete my walk history" (`lib/profile-sync.mjs` `deleteHistory`) first runs `analytics.forgetQueued({ keepWalkSession })`, then its own deletes, then `analytics.forget()` (which asks `forget_my_analytics(install)`, and asks again if it isn't answered), then the `resume()` it was given, even when a step fails (P4-2's order; pass 7, P7-3). Clearing the queue last would let a batch in flight land after the erasure: 2 rows left, against 0 in this order [PGlite]. The database records the erasure itself (re-review F28), so decision 12 holds from the first day analytics is on, including for another device's queue.
- **After it ships,** the device first runs `analytics.forgetQueued({ keepWalkSession })` (P4-2: a batch already in flight lands before the server erases, rather than after), then `rpc('reset_walk_history', { p_install: analytics.installId() })`, always with `p_install` (re-check L6: without it, the asking browser's own events of that day are erased too), erases the person's analytics in its transaction, and the device clears the queue. A device that later applies a reset drops queued events dated on or before the reset day.
- **A guest, or a visitor with no session,** runs `forgetQueued()`, deletes the walks, then runs `analytics.forget()` (the sync client's `eraseAnalytics` hook). No erasure row is kept (re-check M1), so clearing the queue is what keeps its older events out.
- **A walk kept on through the reset** (decision 10; re-review F29): the erasure removed the `walk_started` already sent. The device that asked keeps that walk's unsent events and records its `walk_started` again (same `walk_session` and props, today's day, a new `event_id`). The database keeps the asking browser's events of that day, so the walk and its end count. Other browsers' events from that day are ignored.

**Sign-out (D5)** first flushes the queue under the session that is still valid, inside the sign-out cycle's 5 s cap (companion §7.3). So the last walk's events, such as `walk_ended`, aren't lost when someone signs out right after a walk. It then drops only what couldn't be sent, because that would otherwise go under the next session, and clears `rt2:tester`. A tester whose code was cleared can enter it again in Profile (below).

**Linking an install** (re-check L4): whenever the session's JWT is permanent, the first-launch line has been seen and no erase is owed (below), `from('analytics_installs').upsert({ install_id }, { ignoreDuplicates: true })`: on any auth change that passes `permanent: true` (an upgrade in place fires no sign-in, but its token refresh does), and at any flush whose session reads `is_anonymous` false. Once per user per page load; the upsert is idempotent anyway. A refusal (a JWT from before the upgrade, or an account's 21st browser) is retried at the next one: the link only helps attribution.

**A tester's code** (D3; decision 17, decided 19 Dec: pilot testers stay guests, with no accounts at enrolment; re-review F33):
- **From the personal link:** opening `?tester=<code>` stores the code (the same 10 lowercase letters, P4-7), as today, and records `tester_code_entered` with `via: link`. Reopening the link restores a lost code the same way.
- **From Profile:** a tester can enter their code again in Profile, for a home-screen app opened without the link (`app/manifest.js` `start_url` is `/`), or storage that Safari cleared after 7 days. The entry accepts exactly the enrolled shape, `^[a-z]{10}$` after trimming and lowercasing (pass 4, P4-7), so a near miss (9 or 11 letters, a digit, `pilot01`) is refused and never replaces a stored code. The events' own check stays wider (`^[a-z0-9]{6,12}$`). It stores the code as `rt2:tester`, reads it back, and only then records `tester_code_entered` with `via: profile`. From then on events carry it exactly like a code from the link.
- The count of `tester_code_entered` by `via` is pre-registered in the memo next to the gate, so the report says how often a code had to be re-entered.
- **Which walks count for a tester** (decision 19, founder, 19 Dec: "every walk"): every walk started on or after their enrolment day, by any guest or account that has carried their code (the rule as built, per person; the memo says "guests and accounts" since 19 Dec, pass 4, P4-8). The enrolment day is the first day any of them carried it, counting the personal link's opening, which a new tester's browser records just before its walk makes the guest. Signing out clears the code from that browser, so a new guest who walks there afterwards counts only once the code is entered again (P4-8: conservative, it can only push the gate toward "no"). So a walk after the code was lost counts once the code is typed back in (O7, T8), and so does a walk after signing out and back in (T3). A walk from before the enrolment day doesn't count, even from a guest or account that carries the code later, so a walk from before someone became a tester can't make their enrolment walk look like a return (T18). The views apply it as `analytics.units.counts_from`; all traffic has no floor.
- **Behaviour only:** the designer decides how the entry looks when it's built. Nothing is built now.

### What the screens need (20 December; screens spec §3.5)

The screens are specified in `docs/designs/2026-12-20-analytics-screens.md`.

1. **Nothing goes before the first-launch line was seen.** `markTold()` stores `rt2:analytics:told` and sends what was waiting. Until then events are recorded and wait on the device. Two places check it: `run()`, where batches leave (the send before a sign-in included), and `linkOnce()`, which ties this browser's id to an account by its own request. Tapping On or Off in Profile counts as seen.
2. **`stopping` with no note left is off** (above, "Switching off").
3. **Whether this browser sends at all, and why not.** `snapshot()` is one string, so React's `useSyncExternalStore` can compare it: `{ state, told, sends, europe, code }`. `sends` leaves the switch aside and includes a test write to storage. `europe` is true only when the time zone is the *only* reason nothing is sent.
4. **Changes are heard.** `subscribe(fn)` calls back after a change in this tab, and after a `storage` event from another. It can call when nothing changed: compare `snapshot()`.
5. **The code as storage holds it.** `enterTesterCode()` returns the code read back from storage, `false` for a malformed one, and `null` if the browser didn't keep it. Then the code held before is unchanged, and no event is recorded.
6. **An erase the server didn't confirm is asked again** (next section).

### An erase the server didn't confirm

`analytics.forget()` runs once the walks are gone. It writes what is owed to `rt2:analytics:forget` (a random id, who asked, the install id; never a token), then asks. The note goes only when the server has answered with its count. So no signal, a failing server or a tab closed halfway means it's asked again at the next start, on `online`, and on every flush, with the usual backoff.

**It is the person's request, not usage data,** so it goes even with the switch off, before the first-launch line was seen, from Europe, and on a build that doesn't send usage data (`NEXT_PUBLIC_ANALYTICS` not `on`), which may have sent some before (decision 28.1). The delete's confirm says "It also deletes the usage data sent about you so far." only on a build that sends it. A server without the function (PostgREST's 404 with code `PGRST202`, before m2 is applied) has nothing to erase: the note goes, with no retry and no "couldn't be deleted" line. Any other failure is asked again as below.

**Who it erases.** `forget_my_analytics` erases whoever the request's token names, plus this browser's events that carry no user. So a retry is only ever sent as the person who asked, with their own token. The device makes the request itself rather than through supabase-js: when a guest's token can't be refreshed, supabase-js sends the public key instead, and the server then reports success for a *visitor's* erase while the guest's own events stay [checked with the real library against a stub, 20 December].

**Until it is answered, nothing else goes** for the person who asked: no event, no account link. Otherwise the retry would take events from after the delete.

| Between the failed erase and the retry | What happens |
|---|---|
| Nothing: the same person, or a visitor | It is asked first, then usage data goes |
| **They sign out** | It is tried once more before the sign-out, within its 5 s. Still unanswered, it waits for that account's own session on this browser. Nobody else's session asks for it. This browser's signed-out events from before are erased meanwhile, once |
| **Another account signs in** | That account's events go and stay. The first account's erase keeps waiting |
| **A guest signs in to an account** | The guest's last token, held in memory only, still asks for the guest's own events until it expires (an hour by Supabase's default, not checked in production) or the page is closed. An account's token is never kept |
| **A guest becomes an account in place** | Same id, so it is still theirs |
| **A visitor's walk makes a guest** | Only this browser's signed-out events are erased; the guest's stay |
| **The session couldn't be read at the delete** (a guest offline with an expired token) | It belongs to the guest whose session comes back. If an account or nobody comes back, only this browser's signed-out events go: an account's delete needs its session, so an account found here didn't ask |
| **Storage refuses the note** | It is kept for as long as the page is open |

While an erase is owed to someone who isn't here, this browser's signed-out events wait too. They carry no user, so that person's erase would take them, and they may be someone else's.

**Limits, each the honest answer:**
- **The browser's storage is wiped:** the note goes, with the install id and any guest session. Nobody can name a visitor's or guest's events any more, so they stay until the 13-month prune. An account can delete again from any device where it has walks.
- **The account never comes back to this browser,** or **the guest's token has expired:** their own events stay on the server. The note stays in this browser, and no other device knows about it.
- **The retry takes more than the delete asked for, always of the same person's:** the function has no "before" date, so everything the person's id has on the server goes, events their other devices sent in between included. Its record carries the retry's day, so what they did here on the days in between is ignored too. Closing this needs a date argument on `forget_my_analytics`; it isn't worth holding the launch for.
- **Signed-out events held for someone who never comes back** are dropped after 7 days, so that browser's signed-out browsing isn't counted.

**Two rules for the wiring:**
- **Sign-out keeps `rt2:analytics:forget`,** beside `rt2:analytics` and `rt2:analytics:told`. Cleared, the erase is forgotten without a word. It holds the account's id, not a credential.
- **A guest's Add (companion §7.2) while that guest's erase is owed passes the chosen walk ids, never null.** Null moves all of the guest's events to the account, the ones meant to be erased included.

**`api_usage`:** sent on `pagehide` (or when the page is hidden) with the difference in `googleCalls()` counts since the last report. `lib/api-budget.mjs` is unchanged and **no Google call is added**.

---

## 4. Identity and the person behind the events

- **Browse-only visitor:** `user_id` null, counted by `install_id`.
- **Guest with an anonymous session** (made at walk start today): `user_id` = the anonymous uid. Their events stay the guest's, even if someone later signs in to an account on that browser (review F6). If they redeem a hand-over (companion §7.2), the events of the walks they chose move to the account in the same transaction; all of them when they bring every walk.
- **Account:** `user_id` = the account. Signing in inserts `(install_id, user_id)` into `analytics_installs`.

**Resolution** (`analytics.events_resolved`): one `person_id` per event, taking the first that applies:
1. the event's permanent account
2. for an event with no session at all (`had_session` false), the one permanent account this install signed in to (review F6: a guest session's events are never adopted by an account, and stay unadopted if the guest is later deleted, re-review F32)
3. the anonymous uid
4. the install

**On a shared browser,** an install linked to two accounts isn't attributed to either: its signed-out events stay install-level. That is the honest choice, and it is rare.

**The install id is the only key** (review F18). Anyone who knows an install id can erase that install's signed-out events with `forget_my_analytics`, and any account can link any install id to itself, which moves that install's signed-out events to the account in the metrics. Install ids never leave the device except in these calls, so that is accepted for the pilot.

**Tested [PGlite]:**
- A guest who claims their walks is one person with their account.
- A guest's walk on a browser where an account signed in stays the guest's.
- A claim of one walk moves only that walk's events.
- After an idle guest is deleted, its walks aren't credited to the account that signed in on the same browser (re-review F32). The anonymous-user cleanup (companion §11) was held until this was fixed.

**Person and browser.** A visitor opens the app without a session, and the walk makes them a guest, so until then the same person has two ids. Activation and social conversion are therefore counted per browser (install), which every event carries (re-review F24, O4; decided, decision 18). The north star, the gate and the rest count people.

---

## 5. Exclusion at the source, and eligibility in views

**Nothing is sent unless all seven hold** (the first six are `analyticsAllowed`, §3; an erase the person asked for is the exception, §3):
1. **The build flag:** `NEXT_PUBLIC_ANALYTICS=on`, set only for the production deploy. Dev, preview and e2e builds don't set it.
2. **No automation:** `navigator.webdriver` is false. The WebDriver spec sets it to true under remote control, which covers Playwright.
3. **No known crawler** in the user agent (review F21). The user agent is read on the device and never sent.
4. **The production host:** `routable.boston-routable.workers.dev` (from `app/layout.jsx`'s `metadataBase`).
5. **Not a `Europe/*` time zone** (decision 12). The research suggests a lawyer check this before a public launch.
6. **The Profile switch** is not off (decision 12, D4).
7. **The first-launch line has been seen** in this browser (20 December, §3). Until then events wait on the device.

**Team devices** send with `internal: true` after a one-time `?internal=1`, so the live pipeline stays testable. The device strips the parameter from the address bar, so a team link passed on can't silently exclude a tester (review F19).

**Pilot testers** open a personal `?tester=<code>` link once (D3). The code is stored, stripped from the address bar, and sent on every event; a tester can enter it again in Profile (decision 17, §3). The code-to-person sheet stays with the team, outside the database.

**The tester sheet** (the team's, never in the database):
- **Making codes:** `node scripts/tester-codes.mjs <n>` prints n codes of 10 random lowercase letters (about 47 bits, from `crypto.getRandomValues` without bias) and the `insert` for `analytics.pilot_testers`. The database refuses any other shape, so `pilot01` can't be enrolled. Each code is personal, and the sheet says so (decision 19).
- **Enrolling:** one row per tester: the code and the name. The code goes into `analytics.pilot_testers (code, joined_on)`, the lead's production write.
- **Watching the codes:** `analytics.gate_2027_01_31_codes` shows the people (accounts and guests) and browsers each code covers. The browser that opened the personal link before its walk made the guest is a browser, not a second person (pass 4, P4-4, the lead's call), so a tester with one phone reads 1 and 1. More than the tester's own devices means the code was passed on; the team decides whether that tester's row still stands.
- **Unknown codes** (P4-7): `analytics.unknown_codes` lists each code carried by events but not enrolled, with how many browsers carried it, and no names. A 10-letter code one letter off an enrolled one is a tester's typo: the team tells that tester, who re-enters it in Profile.
- **The personal link isn't a prompt.** The message that sends a tester their personal link isn't written down as a prompt (memo, "Unprompted", clarified 19 Dec).
- **Logging prompts:** whenever anyone on the team messages, calls or pushes a tester about walking again, write the date (no time) in the sheet the same day, then into `analytics.tester_prompts (code, prompted_on)`. For a non-tester the team knows by account, it goes into `analytics.team_prompts (person_id, prompted_on)`.
- **Dates carry no time of day,** so any contact on the day of the first walk counts as a prompt, and so does one on the day of the start. A contact before the first walk doesn't count, but write it down anyway: the views decide.

**Every view reads `analytics.events_eligible`,** which removes:
- `internal` rows
- the installs listed in `analytics.team_installs`
- the accounts listed in `analytics.team_users`

Eligibility is decided in views; rows are never deleted to exclude them [PGlite: an internal device never appears].

---

## 6. Minimisation, retention and deletion

**Never collected:**
- coordinates, addresses or the place a person is at
- *Pseudonymous, not anonymous* (pass 4, P4-12): a walk id names the walk, not where the person is, but a hashed custom walk's id can be matched to its stops by anyone holding a list of candidate places (the review recovered a 2-stop walk from 2,000 places in 2 s). So the team can tell which places a custom walk visited. The privacy notice must not say or imply otherwise; it can say that no location, time of day or name is sent. A suggested walk's id (`preview:`) is keyed by a secret that never leaves the browser (§3, review W-7), so it can't be matched: its first stop is often where the person is.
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

**Outside our table:** Supabase's API gateway logs keep the IP and time of every `log_events` call for the platform's own log retention (review F22). They aren't in our database or our metrics. **The sentence that says so sits beside the switch in Profile, not in the first-launch line** (the founder, 20 December: "Short wording"): "Supabase, which runs Routable’s database, logs the time and IP address of every request the app makes to it, with this on or off." The line is one tap from it, and neither place may claim "no IP".

**Daily check, read-only** (re-check M2; the lead runs it until decision 7's move to Pro):
- `select pg_size_pretty(pg_database_size(current_database())), (select count(*) from public.analytics_events where received_on = (now() at time zone 'America/New_York')::date) as events_today, (select count(*) from public.walk_events where (created_at at time zone 'America/New_York')::date = (now() at time zone 'America/New_York')::date) as walk_rows_today;`
- Normal is a few MB a day. The worst case analytics can add is about 13 MB a day plus 0.7 MB per account. `walk_events` isn't pooled: 200 rows (about 80 KB) per guest a day (see the decisions).
- **Above 20,000 `events_today`** (pass 4, P4-3): tell the founder. A full guest pool is about 6.5 MB, under the 25 MB line below, so the size alone wouldn't show someone filling it on purpose.
- **Above 250 MB, or 25 MB in a day:** tell the founder. The stop needs their yes: `revoke execute on function public.log_events(jsonb) from anon, authenticated;` stops all analytics writes at once (devices keep their queues; `grant` it back to resume).

**Retention:**
- `private.analytics_prune()` deletes raw events older than 13 months.
- `pg_cron` isn't installed [prod-read]. Either the lead runs `select private.analytics_prune();` monthly, or enabling `pg_cron` with a monthly job is approved (§9).
- Metric views recompute from raw events, so cohorts older than 13 months drop out. *shortcut: if the founder wants long-run totals, snapshot `analytics.metric_summary` monthly into a table; not built.*

**Deletion:**
- **`forget_my_analytics(install)`** deletes the caller's events, plus the signed-out events of this install and of every install the caller linked. Another person's signed-in events on a shared browser stay theirs [PGlite: deleted 4, left B's].
- **Browse-only visitors** can erase their install's events [PGlite].
- **With "Delete my walk history"** (decision 12): `reset_walk_history` calls it in its transaction (companion §8.1). Until the sync client ships, today's delete calls it (§3). If the server doesn't answer, the device asks again, only as the person who asked (§3, "An erase the server didn't confirm").
- **Late events after an erasure** (review F7; re-review F28, F29): `forget_my_analytics` records the erasure's day and the browser that asked, whichever path called it. `log_events` then ignores events dated before that day, and events dated that day from any other browser; the device clears its queue. The record is pruned after 14 days (§4, item 6).
- **Account deletion** (none exists today): call `forget_my_analytics` first. The `on delete set null` foreign key is for Supabase's anonymous-user cleanup, so removing abandoned guests doesn't remove their installs' history from denominators; `had_session` keeps those events from being adopted by an account (re-review F32).

---

## 7. Taxonomy, emit points and metrics

### 7.1 Events (research §8) and where the app emits them

| Event | Emitted in | Props (allowlisted) |
|---|---|---|
| `app_opened` | `app/auth-gate.jsx`, at the page load; again on a return after 30 minutes hidden, which is a new app open (`first_on_device` false; review S1, 20 Dec) | `entry`: `direct`, `share_link` (`?share=`/`?walk=`), `invite` (`?lobby=`), `home_screen` (`display-mode: standalone`); `first_on_device`; `condition` (a pilot crossover arm, §7.3) |
| `walks_browsed` | `app/route-list.jsx`; once per surface per app open, once any of its walk cards has been on screen (below; not Right now above them, review S-2) | `surface`, `result_count`, `filters_on` |
| `walk_opened` | `openWalk(id, expand, completionId, origin)` and, for a start's walks, `openSuggestion`, both in `app/page.jsx`; a friend's share link as it loads | `walk_id`, `source` (one of `origin`'s nine values, refused otherwise since review V-2; `made` for Start with 2 stops, review M-1), `rank` |
| `suggestions_shown` | every surface whose walks open as recommendations (decision 28, 20 Dec): `right_now` (Right now's picks, which open as `discover`); `near_me` and `pick_a_place` (the walks offered from that start: built from it, the three to try when none, or the third stops after a next one), and `after_event` (Find stops after it), once per start; `build_from_here` (the walk Build from here makes, `count` 1, as it opens). Once per surface per app open, once it is on screen or tapped (below) | `surface`, `count`, `via` (review V-1): `view` when the on-screen rule counted it, or it counts as it opens (`build_from_here`); `tap` when a tap counted it before the rule did. Whichever comes first is the one recorded |
| `walk_created` | `app/plan-editor.jsx` save | `anchors`, `stops` |
| `walk_started` | `advance()` at the start, `app/page.jsx` | `walk_session` (= `walkRun.current.activityId`), `walk_id` (aliased for `preview:` and `custom:`, §3), `source_kind`, `origin`, `prompt` (the cue acted on, if any: `next_up` when the walk opened from Next up, origin `today`; `finish_suggestion` from a finish's From here, origin `from_here`; none otherwise; review M1), `ms_since_open`, `condition` |
| `walk_end_opened` | the End panel opens (durability spec §9.1), on the walk or from the walking bar | `walk_session`, `stops_reached`, `has_memories`, `where` (`walk`, `bar`) |
| `walk_resume_offered` | session restore (the effect in `app/page.jsx` that reads the saved walk), the finish card | `walk_session`, `where` (`finish`, `walk_page`, `reload`) |
| `walk_resumed` | `resumeWalk`, the finish card, and the walking bar's Resume | `walk_session`, `where` (`bar`, `list_card`, `link`, `reload`, `finish`, `walk_page`), `minutes_away` (`0_1`, `2_7`, `8_30`, `31_plus`) |
| `walk_ended` | the finish in `advance()`, `endWalk`, the 12 h close, End or Finish on the bar, and a replace | `walk_session`, `status` (`completed`, `ended_early`), `stops_reached`, `stops_total`, `ms_since_start`, `minutes`, `kept`, `reason` (`user`, `timeout`, `replaced`), `where` (`walk`, `bar`; only when the person ended it) |
| `walk_left` | the walk view is left while the walk is on (walking-bar spec §9.7) | `walk_session`, `via` (`all_walks`, `back`, `tab`, `link`, `other`) |
| `walk_replace_asked`, `walk_replace_confirmed`, `walk_replace_cancelled` | the ask before another walk starts, and its answer (walking-bar spec §9.6) | `walk_session` (the walk that's on), `via` (`start`, `link`, `walk_this`, `lobby`, `profile`), `stops_reached` (a whole number) |
| `walk_restored` | a reload or reopen puts back a walk that was on, with no tap (walking-bar spec §9.5) | `walk_session`, `minutes_since_save` (`0_1`, `2_7`, `8_30`, `31_plus`), `landing` (`walk`, `link`) |
| `walk_deleted` | "Delete this walk" | `where`, `status`, `had_photos` |
| `walk_logged` | `app/log-page.jsx` save | `days_ago` (bucket), `has_photos` |
| `saved` | heart, list add, `saveForLater` | `what`, `where`, `walk_id` |
| `plan_saved` | `app/walk-day-sheet.jsx` | `days_ahead`, `walk_id` |
| `memory_created` | `lib/stop-photos.mjs` `withShot`, `lib/finds.mjs`, a note, the finish card pick | `kind`, `phase`, `walk_session` |
| `memory_viewed` | Profile album or a past walk opened | `surface`, `age_bucket` (`0_1`, `2_7`, `8_30`, `31_plus`), `walk_session` (the viewed memory's walk, so a claim of that walk moves the view with it; re-check L6) |
| `share_created`, `share_link_opened` | `lib/share-link.mjs` callers; page load with a share link | `kind`, `recipient_state` |
| `feed_opened` | `app/feed.jsx` open | none |
| `prompt_shown`, `prompt_acted` | any cue the app starts (finish suggestion, Next up, the guest durability line) | `prompt`, `where`, `browser` |
| `feedback_given` | the post-walk micro-question (when built) | `item`, `value` (1–5) |
| `api_usage` | `pagehide`, from `googleCalls()` (the billed kinds) | `maps`, `nearby`, `details`, `photos`, `routes`, `autocomplete` |
| `error_shown` | `friendlyError` call sites; a save line entering a non-success state | `area` (`sync`, `auth`, `map`, `save`), `kind` (`offline`, `failed`, `rejected`, `auth`), `where` |
| `sync_recovered` | a waiting walk reaches the account | `after_seconds`, `attempts` |
| `signout_started`, `signout_confirm_shown`, `signout_completed`, `signout_cancelled` | the sign-out check (companion §7.3) | `unsynced_items`, `browser_only_photos`, `online`; `reason` (`unsynced`, `offline`, `photos`, and `walk_on` from the walking bar); `removed_items`, `removed_photos`, `confirmed` |
| `guest_claim_shown`, `guest_claim_added`, `guest_claim_left`, `guest_claim_failed` | the claim step (companion §7.2) | `walks`, `favorites`, `plans`, `photos` |
| `account_created_from_guest` | the upgrade in place succeeds | `walks_kept`, `photos_kept` |
| `history_delete_opened`, `history_delete_download_tapped`, `history_deleted`, `history_delete_failed` | "Delete my walk history" | `scope`, `kind`. No walk or photo counts: how much someone deleted isn't the team's to know (decision 28.5). The open-to-delete funnel counts each completed delete (`history_deleted`) as an open too, since a delete erases its own `history_delete_opened` (review C1) |
| `history_reset_applied` | another phone applies a reset | `removed_local`, `kept_in_progress` |
| `tester_code_entered` | a tester code is stored, from the personal link or from Profile (decision 17, §3) | `via` (`link`, `profile`), required |
| `analytics_off` | the Profile switch, once, before sending stops (D4) | none: the event's day is the fact |

**On screen** (review M2; S-2, S-3, W-1 and W-2; V-1, V-4, V-5 and QA's C1, 20 Dec): `walks_browsed`, `suggestions_shown` (but `build_from_here`) and Next up's `prompt_shown` are recorded once their surface has been **shown: at least a third of its first card, or for the walk list of any of its cards, has been on screen, clear of the bars at the bottom, in a tab in front, under no page (Profile, the Feed, Log a past walk) and behind no place card, for one second without a break** (the lead's definition, 20 Dec; `watchOnScreen` in `lib/on-screen.mjs`, run by `useOnScreen` in `app/usage.jsx`).
- **Which card.** For suggestions and Next up, the surface's first `ul > li`; an empty surface is judged where its list would be. For `walks_browsed`, any walk card (not Right now above them): people scroll past the first one within its second and read the ones below, and that is browsing (C1, the lead's decision). One card has to hold the second: a fling that shows a new card every half second isn't browsing.
- **Why a third.** It keeps out a sliver above the tabs (14 px of a card's photos, or about a quarter of Right now's first pick at 390×844 under a Next up) and counts the Pick a place and Near me cards that rest 38–47% above the tabs at 390×664.
- **The bars.** The tab bar and a walk's bottom bar cut the screen only where they lie over the card. On a wide screen the sheet is a side panel with the tabs beside it, so nothing is cut there (V-4). They're measured again when the window changes size, and as a card comes into view or leaves it.
- **A fresh second** starts when the card leaves the view, the tab hides, or a page or place card opens or closes; the observer's latest report wins.
- **A tap** on the surface counts as seen at once: opening one of its walks, or "Not for me" on one of Right now's picks (V-5), counted before the pick goes. On `suggestions_shown` it is `via: tap`.

A walk link that paints the list for two frames records none of them. Each records again in a new app open if its surface is on screen then.

**Origin** (review S3 and D4, decision 28.3): set by the surface the walk is opened from, never "the walk opened before it" (P3-8). A walk made in the editor is `made`, whichever walk it was modified from, a friend's link included. One exception: the Feed's "Walk this" (your version of a friend's walk) keeps `feed` through the editor and its save, because its cue is the friend's post (H4, the gate's social row; the lead, 20 Dec), and again when that edit is cancelled and brought back with "Edits discarded" (the discarded draft keeps its origin; QA N4, the lead, 20 Dec). Any other way into the editor gives `made`. So does "Start with 2 stops" on a start's page: both stops are the person's and the three third stops were turned down, so it opens with `walk_opened` `source` `made`, not `suggestion` (review M-1). The origin is kept in the history entry the app writes, so a reload of the app's own walk address and Back or Forward onto a walk start with the origin it was opened with; a reload records no new `walk_opened` and no `share_link_opened`. A walk opened from Next up is `today`, also when its own page was the one before the list.

**Allowed values and maximums** (re-review F31; the migration's `rules` are the source of truth):
- **Values:** `entry` (`direct`, `share_link`, `invite`, `home_screen`); `origin` (`catalogue`, `suggestion`, `from_here`, `discover`, `saved`, `today`, `link`, `feed`, as `walk_events` allows, and `made`, a walk made in the editor, decision 28.3); `walk_opened.source`, the same nine (review V-2); `suggestions_shown.via` (`view`, `tap`); `source_kind` (`premade`, `custom`, `shared_copy`, as `walkSource` returns); `prompt` (`next_up`, `finish_suggestion`, `guest_durability`); `walk_ended.status` (`completed`, `ended_early`); `walk_deleted.status` (the four stored walk statuses); `age_bucket`; and the walking bar's.
- **Maximums:** Google calls in `api_usage` 1,000 each per report; `suggestions_shown.count` 50; stops 50; `rank` and `result_count` 1,000; `ms_since_open` 1 day; `ms_since_start` 2 days; `minutes` 2,880; `days_ahead` 400; `feedback_given.value` 5; item and photo counts 5,000 (the account cap). Every count is a whole number from 0.
- **Required:** `walk_started` needs `walk_session`, `walk_id` and `origin`; `walk_ended` needs `walk_session` and `status`; `tester_code_entered` needs `via`.
- **Session needed:** `walk_started`, `walk_ended`, `memory_created`, `memory_viewed` (§3).
- A new cue or origin means adding its value here and in the migration first; until then the event is refused as `invalid`, which a dev build shows.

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
- They count **people** after exclusions, except activation and social conversion, which count **browsers** (re-review F24, §4). The north star and the gate also have an **enrolled-tester** line, one unit per tester code (re-review F30).
- Days are Boston days. "Later day" means a later `occurred_on`.
- **One censoring rule,** `analytics.window_outcome(opened, success, days, off_on)`:
  - A window closes at *window + 8 days* after it opens: an event dated its last day can arrive up to 7 days later (decision 18's grace for events queued offline), so it is final from the 8th day after (re-check L1; *window + 7* closed it a day early). First-walk completion, whose 12 hours end by the next day, closes 9 days after the start.
  - A success seen inside the window is `succeeded` once the window has closed, `succeeded_window_open` until then.
  - Someone who switched analytics off inside the window is `switched_off` (D4): not observed, never "not returning".
  - Otherwise it is `not_yet_observed` until the window closes, then `not_within_<n>_days`.
- `metric_summary` puts `succeeded` in the numerator, `succeeded` and `not_within_…` in the denominator, and everyone else in "not yet observed".

| View | Numerator | Denominator | Window (closes after) |
|---|---|---|---|
| `north_star_30d` (**the headline**, decision 12) | first completers whose **different walk session completed** on a **later day** within 30 days, the same route included, not prompted by the team (`unit_prompts`) | first completers whose window has closed | 30 days (38) |
| `north_star_30d_different_route` | the same, but the second walk's `walk_id` differs from every walk completed on the first day (re-review F26) | the same | 30 days (38) |
| `north_star_30d_self_only` | the same, but the second walk had no prompt of any kind (cue `self`) | the same | 30 days (38) |
| `north_star_30d_partial_2plus` | the same, but a walk ended early after 2+ stops also counts, as the first or the second | the same | 30 days (38) |
| `second_start_30d` | the same as the headline, with a *start* instead of a completion | the same | 30 days (38) |
| `activation_7d` | browsers whose first `walk_started` falls within 7 days of their first `app_opened` | browsers whose window has closed | 7 days (15) |
| `first_walk_completion` | first walk sessions completed within 12 h of their start (`ms_since_start`, measured on the device) | first walk sessions observed for 9+ days | 12 h (9 days: there is no time of day, so it ends the next day, plus the 8-day close) |
| `memory_retrieval_30d` | people who viewed a memory 8+ days old within 30 days of their first memory | people whose window has closed | 30 days (38) |
| `social_conversion_14d` | recipients' browsers that started a walk within 14 days of first opening a shared link | browsers whose window has closed | 14 days (22) |
| `recommendation_acceptance_weekly` | opens from a recommendation (`walk_opened.source` `suggestion`, from Near me, Pick a place, Find stops after it and Build from here, or `discover`, from Right now; decision 28, 20 Dec) whose walk was started in the same app open, each walk once per app open. Start with 2 stops is `made` and never counts (review M-1). **Forgeable** | the sum of `suggestions_shown.count`: on every surface shown (at least a third of its first card on screen for a second, or a tap on it, §7.1; review W-2, the lead's definition), the picks it offered there. **It reads high where the layout hides the picks** (a small phone, or a Next up above them): there, people who only look add nothing to the denominator, and people who tap add the full count. `suggestions_shown.via` lets a reader leave those app opens out: drop every app open (`session_id`) that has a `suggestions_shown` with `via` `tap`, on both sides of the ratio (review V-1) | per Boston week |
| `decision_time_weekly` | median and range of `ms_since_open` at the first start of an app open | app opens with a start | per Boston week; no target |
| `api_spend_weekly` | estimated Google spend (prices must match `PRICE_USD` in `lib/api-budget.mjs`). **Forgeable** with the publishable key (§10, risk 5); spend is checked on Google's billing page | completed walks | per Boston week |
| `metric_summary` | numerator, denominator and not-yet-observed for each censored metric, with a `population`: the headline and its three variants have a row each for enrolled testers and for all traffic, even at 0; the rest are all traffic | | |

**Every report shows the headline and its three variants together, never one instead of another** (decision 12), plus the gate below.

**The 31 January 2027 gate, `analytics.gate_2027_01_31`** (D2: the memo's definition, `docs/memos/go-no-go-measurement.md`):
- **Who counts:** enrolled testers, one unit per tester code (D3). A tester's phone and laptop count once, because both carry the code. Their walks count from the enrolment day (decision 19, §3). All traffic is a second row, secondary and **forgeable** (§10, risk 5).
- **Finished a walk:** a first completed walk by 31 January.
- **Started a different walk:** a later `walk_started` whose `walk_id` differs from every walk completed on the first day (so two walks on day one can't be picked between by row order, re-review F26), on a later Boston day, by 31 January, unprompted: no team prompt dated from the first walk's day through the start's day, both days included (the memo's definition; H1, the lead's call, 19 Dec), by the person or by the tester's code, whether or not that start carried the code (re-review F25). Dates carry no time of day, so a contact on the first walk's day counts as a prompt. A prompt before the first walk doesn't; the message carrying the personal link isn't one.
- **One walk, one id:** a friend's walk walked from the link and later from the saved copy is the same walk (`share:<id>`), and every `walk_started` has a `walk_id` (re-review F26).
- **Shown as "of which", not removed** (a unit counts if any of its qualifying starts had the cue, so a tester counts under every cue they started from and the two counts can overlap; decision 18):
  - after a cue the person set up themselves (`origin` `today` or `from_here`, or a calendar event)
  - from a link or the feed (a social cue)
- **Beside it, pre-registered** (decision 17; re-check L3): on the gate itself, `codes_entered_from_link` and `codes_reentered_in_profile` (distinct codes, by 31 January); and `analytics.gate_2027_01_31_codes`, one row per enrolled code with its enrolment day, the people (accounts and guests, P4-4) and browsers it covers, and its entries from the link and in Profile (decision 19). A code covering more people than its tester has devices means someone else's walks count as the tester's. No names.
- **Also shown:** finishers still inside their 30 days, and finishers who switched off without a second start.
- **Columns:** `people` (enrolled), `finished_a_walk`, `started_a_different_walk`, `of_which_after_own_cue_can_overlap`, `of_which_from_link_or_feed_can_overlap`, `finishers_inside_30_days`, `finishers_switched_off`, `codes_entered_from_link`, `codes_reentered_in_profile`, and `reading`.
- **It is labelled "existence, not a rate":** counts with their denominators. Window-open cases are included, because on 31 January almost every tester is still inside their window. `reading` also says the two "of which" counts can overlap.
- **Final from 8 February 2027:** a start dated 31 January can arrive up to 7 days late, on 7 February (decision 18), so the rows can still grow until then; `reading` says so (re-check L1; it said 7 February, a day early).
- *Calendar events:* a start from a calendar reminder arrives with `origin` `saved` or `today` today. Until a calendar entry point sets its own `origin`, those count as "own cue" only through `today`. Recorded so the gap isn't mistaken for a result.

**Team prompts** (`analytics.unit_prompts`; re-check H1): every dated entry in `analytics.team_prompts` (by person) or `analytics.tester_prompts` (by tester code, F13: the team doesn't know a guest tester's person id) that reaches a unit: by person for any of its people, by code for any code they carried, from any device or session (re-review F25). A start is prompted when such an entry is dated from the unit's first walk day through the start's day, both included. Prompted starts never count as a return in the gate, the north star and its variants, or `second_start_30d`. It isn't a cue of the session, because it depends on the unit's first walk, which for a tester may be on another device. *(Before: a `team` cue for an entry within 7 days before the start, which missed a prompt 8+ days back and dropped a start after an onboarding message before the first walk.)*

**Cues** (`analytics.walk_sessions.cue`, how the start came about in the app):
- `social`: origin `link` or `feed`
- `app`: a `prompt` on the start
- `self`: everything else

*Known limit (review F13): `self` is the class left over, so a cue the app forgets to record counts as `self` and inflates "self-prompted only". The emit points in §7.1 set `origin` and `prompt` on every start; an e2e check that each start surface sets one is part of the client build.* Built (20 Dec): `e2e/analytics-review.spec.mjs` starts a walk from each surface (the list, Right now, Pick a place, Near me, Next up, From here, a walk in Profile, a walk link, a share link, the Feed's picks, the Feed's Walk this saved (`feed`) and cancelled before a Modify (`made`), the editor, and Next up followed by a list walk) and checks its `origin` and `prompt`; a walk made in the editor (`made`) is `self`.

**Partial walks** (`ended_early`) never count as a completion in the headline. A walk ended early and then resumed to completion counts once, as completed [PGlite: P11].

**Every view is versioned in its comment** (`v1` and the day its definition was settled: `v1 2026-12-20 (decided)` for `recommendation_acceptance_weekly`, decision 28; `v1 2026-12-19 (decided)` for the rest). Until m2 is applied a definition is edited in place; after, changing one means a new view version, not an edit to history.

**Not built (review F12), recorded so the gaps are known:**
- People in a `Europe/*` time zone while travelling stop sending without an `analytics_off`, so they can look like non-returners.
- Safari guests whose storage is cleared become a new install and a new person. A tester can re-enter their code in Profile (decision 17), which brings the new guest back into their unit; a non-tester can't be joined up.
- A person on two browsers counts twice in activation and social conversion (re-review F24).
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

## 8. Validation [PGlite 0.3.16, Postgres 17.5]

Run on the 19 repo migrations (as renamed to production's versions), then the companion's m1, then this m2; one check applies m2 without m1. Fixtures that seed history write each event as received on its own day (`seedEvents` in the harness), since `log_events` takes nothing more than 7 days late (decision 18).

**`analytics.test.mjs`:**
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
  - activation 7 d, per browser: a start 5 days after the first open succeeds, one 10 days after doesn't, a start 10 days ago is a success with its window still open (it closes at 15 days, decision 18 and re-check L1), and 3 days of follow-up is not yet observed
  - the north star per person matches the definitions across the synthetic timelines: windows, same day, day 35, partial, team prompts, open windows, a resumed walk
  - an internal device never appears
  - a guest who claims their walks into the account is one person
  - the north star summary is 3 / 8 with 2 not yet observed; activation is 1 / 2 with 2 not yet observed (2 / 3 with 1 under the 2-day grace)
  - first-walk completion uses the device-measured duration
  - memory retrieval and social conversion are each 1 / 2 with 1 not yet observed
  - the weekly views run; spend per completed walk uses the api-budget prices (10 details + 20 photos + 4 routes = $0.33)
- **Access and retention:** the metric views aren't reachable with client roles ("permission denied for schema analytics"); the prune runs.
- **The walking bar's events:** all 10 are accepted with their enums and counts. 13 values outside them are refused, among them `reopen`, the old `minutes_since_end`, raw minutes instead of a bucket, `where: replace`, and a stop name in `stops_reached`. The test failed first: 9 of the 10 were refused as unknown, and 4 bad values were accepted.

**`attacks-analytics.test.mjs`: the review's attacks, ported as tests.** Each failed at `8633480` and passes after its fix:

| Finding | Before the fix (`8633480`) | After |
|---|---|---|
| F10, one bad field | a `seq` of 1.5 failed the whole call | only that event is `invalid`; the rest land |
| F4(a), invented walkers | 5 invented people (anon key only) were inserted, 4 events each; the north star went from 0/0 to 5/5 | walk starts and ends without a session come back `needs_session` (since re-review F27; were `invalid`); the north star doesn't move; a guest's real walk still lands |
| F8, time in walk ids | 3 leaking ids inserted (`preview:` and `custom:` with milliseconds, a 10-digit run) | refused; a `logged:<uuid>`, a UUID `walk_session` and `route-123456789` are accepted |
| F6, shared browser (S5) | the guest session's walk was credited to the account | it stays the guest's |
| F6, claim of one walk (S7) | all three of the guest's events moved to the account | only that walk's events move |
| F7, late events after a reset | 4 inserted | ignored; an event dated the next day is kept |
| F2, caps | per install `{ignored:1, inserted:1}` past the cap; a guest session had no cap | 1,000 per install and 2,000 per session, counted once per call; the rest `capped` |
| F3, the visitor cap | near the cap `{ignored:51, inserted:49}`; at the cap `{ignored:100}`, which the device treats as delivered; one per-row trigger; two calls took 1,333 ms | near the cap (10,000 since re-review F35) 50 inserted and 50 `capped`; at the cap 0 inserted and 100 `capped`; no per-row trigger; two calls at the cap took 27 ms (measured once while developing) |

**`metrics.test.mjs`: the decided definitions.**
- **F5:**
  - per person, the headline and its three variants as decided:
    - the same route again: 1 0 1 1
    - a different route: 1 1 1 1
    - a second walk after an app prompt: 1 1 0 1
    - a second walk ended early after 2 stops: 0 0 0 1
    - ended early after 1 stop: 0 0 0 0
  - `walk_sessions` carries `walk_id`
  - `metric_summary` has every variant
  - all 13 metric views are commented `v1` and the day they were settled: `2026-12-20` for `recommendation_acceptance_weekly` (decision 28), `2026-12-19` for the rest (review W-6)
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

**`rereview.test.mjs`: the re-review's scenarios, ported as tests.** Each failed at `9895657` with the reviewer's numbers, but one, which guards the F37 fix (deleted rows stay bounded):

| Finding | Before the fix (`9895657`) | After |
|---|---|---|
| F24, one guest as two | activation 0/2, social conversion 0/1 | 2/2 and 1/1, per browser |
| F25, a team prompt by code | a codeless start after a code prompt was `self`; gate different-walk 1 | `team`; gate 0 |
| F26(a), link then saved copy | two ids; gate 1 different; different-route `succeeded_window_open` | one id (`share:`); gate 0; not a success |
| F26(b), a start without its id | accepted (also without `origin`; an end without `status`) | refused |
| F26(c), two walks on day one | identical timelines read `not_yet_observed` and `succeeded_window_open`; gate 1 | the same outcome for both; gate 0 |
| F27, a walk before its session | the start `invalid` (dropped); the completed walk missing from `walk_sessions` | `needs_session` (kept); lands with the session |
| F28, erasure during O2 | a late flush after `forget_my_analytics(install)` inserted 2 | ignored 2; and m2 works without m1 (was "relation public.profile_items does not exist") |
| F29, the reset's day | the walk kept on and a new walk that day ignored | they count; the other browser's same day is ignored, the next day kept; a visitor's erasure is kept per browser |
| F30, backdated guests | 5 guest sessions moved the north star 0/0 → 5/5; no population | refused; unchanged; a population on the variants and `metric_summary`; 7 days late accepted, 8 refused (decision 18; 2 and 3 before it) |
| F31, counts and values | spend $48,999,999.95 from one call; 13 bad values accepted; anon memory events accepted | all 13 refused; in-range values and `tester_code_entered` land; memory events need a session |
| F32, guest cleanup | the account adopted the deleted guest's walk (`succeeded`) | `not_within_30_days`; `had_session` recorded |
| F35, volume | a guest linked 10,000 installs in one statement; visitors capped at 100,000 | guests can't link; an account stops at 20 (a re-link still works); visitors at 10,000 |
| F37 (companion) | deleted rows counted toward 5,000 | they don't; a brought-back item does; 20,000 rows in all |

**`gate-dry-run.test.mjs`: O7, the gate on seeded tester timelines, expected rows written before the first run.** 18 codes (guest; account; sign-out and back in without the code; a second device; link then saved copy; two walks on day one; an offline start through `needs_session`; a code re-entered in Profile; a team prompt by code with a codeless start; own cue; from a link; switched off; never walked; re-check H1's case C, a prompt 3 days after the first walk and a start 10 days later; case E, a prompt only before the first walk; a prompt on the first walk's day; a prompt on the start's day; decision 19's walk before the personal link), a non-tester, a non-tester prompted by person (case D) and a team device:
- **Enrolled testers:** 18 enrolled, 17 finished, 8 started a different walk (7 after 31 January, when T7's start falls outside), 1 after their own cue, 1 from a link, 15 inside 30 days, 1 switched off.
- **All traffic:** 21 people, 21 finished, 9 different (8 after 31 January), 1 own cue, 1 link, 18 inside 30 days, 1 switched off.
- **Codes entered:** 18 from the link, 1 in Profile.
- **North star:** case D's prompted walk and T18's enrolment walk are no success in any variant; case E's unprompted walk is one in all four.
- **Re-check H1 and decision 19, expected rows written before the run:** the 7-day rule and no floor read 10 and 11 "started a different walk" (C, the first-day prompt, D and T18 counted; E dropped), and the north star read D and T18 as successes and E as none.
- The first 13 codes' rows matched on their first run. On the `9895657` migrations those timelines give 9 "started a different walk" (the saved copy and the codeless start after a code prompt counted), and the offline start is `invalid`.
- T7's second walk goes through `log_events` on the real day, so after 31 January it falls outside the gate; the expected rows account for that.
- Decision 18 changed no count here: the gate closes no window, so the 7-day grace doesn't enter it. Only the two "of which" column names changed.

**`decision-18.test.mjs`, each failing before the change:**
- a walk queued offline 7 days ago is accepted, 8 days ago refused
- `window_outcome` closes a 30-day window at 38 days and a 7-day one at 15 (re-check L1; were 37 and 14)
- first-walk completion: unfinished 8 days on is not yet observed, 9 days on not within 12 hours (re-check L1; were 7 and 8)
- after the prune, an event dated the erasure day from another browser and sent 7 days later is still ignored; records go after 14 days
- one tester counted once as a different walk and under both cues; the gate's columns and `reading` say the counts can overlap and are final from 8 February (re-check L1)

**The re-check (pass 3, `docs/reviews/2026-12-19-p0-sync-recheck.md`), each test failing before its fix:**

| Finding | Before | After |
|---|---|---|
| H1, "unprompted" | a prompt within 7 days before the start; O7 with cases C, D, E and two same-day cases read 10 and 11 different | any prompt from the first walk's day through the start's day; 8 and 9 (7 and 8 after 31 January) |
| M1, visitor erasure rows | 500 log-then-forget cycles with the anon key added 500 rows | 0 rows |
| M2, guest volume | 2,000 events per guest session, no pool; about 549 MB a day from one IP | 300 per guest session, 30,000 for all guests a day; a daily size check |
| M3, ownerless walks (device) | went under whatever session the next flush found, an account's included | the guest's that the walk start creates; dropped if an account comes first |
| M4, hash walk ids | 2.94% of hex hashes refused | letters `a`–`p`: 200,000 on the device and 900 through `log_events`, all accepted |
| M5, decision 19 | no floor: a walk before the personal link made the enrolment walk a return (T18) | walks count from the code's enrolment day |
| L1, closing day | a window final at +7 days, the gate on 7 February: a day early | +8 days, 8 February |
| L3, codes beside the gate | only a test queried them | two gate columns and `gate_2027_01_31_codes` |
| L4, upgrade in place | the browser linked only on a sign-in | on any permanent session, once, retried |
| L6, restore overshoot | 100 restores at 4,999 live gave 5,099 | 5,000 |
| L6, `memory_viewed` in a subset claim | stayed with the guest | moves with its walk (`walk_session`) |
| Codes | `pilot01` could be enrolled | 10 random letters, enforced |

**The second review's fixes (20 Dec), each test failing before its fix:**

| Finding | Test | Before | After |
|---|---|---|---|
| M-1, Start with 2 stops | `e2e/analytics-review.spec.mjs` F13, "Start with 2 stops" | origin `suggestion`, `walk_opened` `suggestion` | `made`, no `suggestion` open |
| S-2, the list | analytics-review "S-2 and W-2" (320×568) | `walks_browsed` at rest, the walk cards below the tabs | only once the first walk card is a third above the tabs for a second |
| S-3, the Log page | analytics-review "S-3" (390×844) | `suggestions_shown` under the Log page; Tab reached the list | nothing under it; 80 Tabs never reach the sheet or the map |
| W-1, the rule's edges | `lib/on-screen.test.mjs` | the first entry of a batch won; a page closing kept the old second; the tab bar measured once | the last entry; a fresh second; measured again on resize |
| W-2, slivers | `lib/on-screen.test.mjs`, analytics-review "S-2 and W-2" | any pixel counted | a third of the first card (0.08 and 0.25 not shown, 0.38 shown) |
| W-3, `made` after a reload | `lib/walk-session.test.mjs` | dropped | every listed origin kept |
| W-4, delete scope | analytics-review "W-4" | `history_delete_opened` `browser` for an account | `account` |
| W-5, off build | `e2e/analytics.spec.mjs` "W-5" | the Usage row said the delete takes usage data too | not on a build that sends none |
| W-6, view dates | `metrics.test.mjs` F5 | every view `v1 2026-12-19` | acceptance `v1 2026-12-20` |
| W-7, `preview:` ids | `lib/analytics.test.mjs` "W-7" | a hash of the stops alone | keyed with `rt2:analytics:secret`, replaced on erase |
| W-8 / N2, area chips | QA's N2 in `e2e/qa-analytics-fixes.spec.mjs` (its `test.fail` pin removed) | `aria-controls` named a missing panel | only while `#area-panel` exists |
| N1, same-millisecond tie | `supabase/tests/sync-contract.test.mjs` T5c, §8.2, P7-1 | 3 of 20 runs failed; with a 25 ms clock, 11 of 12 | 0 of 20; 0 of 12 |
| N3, failed erase, off build | `e2e/analytics.spec.mjs` "N3" | the done line added "Your usage data couldn’t be deleted…" | the done line alone; still retried |
| N4, Walk this brought back | QA's O9 (now asserts `feed`) | `made` | `feed` |

**The third review's and QA's fixes (V-1 to V-5; N5 to N8, C1), each test failing before its fix:**

| Finding | Test | Before | After |
|---|---|---|---|
| V-1, `via` | `e2e/analytics-review.spec.mjs` "V-1"; `rereview.test.mjs` F31; `metrics.test.mjs` "V-1" | no way to tell a surface that was seen from one only tapped | `view` or `tap`, first come; the view's comment says when acceptance reads high |
| V-2, `walk_opened.source` | `rereview.test.mjs` F31; `e2e/analytics-review.spec.mjs` F13 | any token accepted; a walk planned on its own page, then opened from Next up, recorded no open | the nine; that open is `today` |
| V-3, the key | `lib/analytics.test.mjs` "V-3"; `e2e/usage.spec.mjs` AC-14 | `rt2:analytics:secret` kept with usage data off, in Europe and before the line | no new key |
| V-4 / N8, the side panel | QA's N8 in `e2e/qa-analytics-round3.spec.mjs` (its `test.fail` pin removed) | a walk card in plain view at the panel's foot not shown | shown |
| C1, any walk card | `lib/on-screen.test.mjs` "C1"; `e2e/analytics-review.spec.mjs` "C1" | the first card only | any card, for a second of its own |
| V-5, a place card over the list | `lib/on-screen.test.mjs` "V-5"; `e2e/analytics-review.spec.mjs` "V-5" | the walks behind it counted | a fresh second once it closes |
| V-5, "Not for me" | `e2e/analytics-review.spec.mjs` "V-5" | the picks not counted, then one fewer | counted as they were, `via: tap` |
| V-5, same-millisecond tie | `supabase/tests/sync-contract.test.mjs` "an Add tapped after the delete still lands", with a 25 ms clock | failed now and then | passes |
| N5, the delete's confirm | QA's N5 (pin removed) | "from this browser" while it reset the account's history | says what the delete does |
| N6, "Edits discarded" | QA's N6 (pin removed); `e2e/save-delete.spec.mjs` | "No changes yet" | Save walk |
| N7, the Log page's place fields | QA's N7 (pin removed); `e2e/a11y.spec.mjs` "log a past walk" | `aria-expanded` on a text box | a labelled search field with a list of buttons under it, as the app's other place searches |

**Tests in the repo:**

| Test | Layer, runner |
|---|---|
| `supabase/tests/analytics.test.mjs`, `attacks-analytics.test.mjs`, `metrics.test.mjs`, `rereview.test.mjs`, `gate-dry-run.test.mjs`, `decision-18.test.mjs`, `recheck.test.mjs`, harness `supabase/tests/pglite.mjs` (`MIGRATION_ORDER=production` replays production's order: the cap before m1 and m2) | P, `npm test` |
| `scripts/tester-codes.test.mjs`: 20,000 codes, the format, no repeats, no letter favoured | U, `npm test` |
| `lib/analytics.test.mjs` (with the client): a day-only id; the Boston day across midnight UTC from `formatToParts`; each gate of `analyticsAllowed` (build flag, webdriver, crawler, host, `Europe/`, switch); `readLinkFlags` stores and strips `internal` and `tester`, refuses a bad code and records `tester_code_entered`; the Profile code entry checks the format; `analyticsWalkId` gives `share:` for a saved copy and the same id for one old custom or draft walk on two devices; a bad prop is dropped, not the event; the queue keeps `event_id` across retries, keeps `capped` events and the walk and memory events of a `needs_session` batch, holds walk and memory events without a session, drops events older than 7 days, and sends no event under another owner's session; `analytics_off` is kept until delivered and is the last event sent; device-side prop checks match the SQL allowlist (one fixture list, used by both tests). **Built:** as listed, with events older than 7 days dropped (decision 18), plus the backoff, batches of 100 with one owner, the sign-out flush within its cap, the offline guest sign-in retry (F27), the session-id rotation and the flush triggers; re-check M3 (an ownerless walk becomes the guest's, never an account's), M4 (200,000 hash ids, letters only), L4 (the link on a permanent session, once, retried) and L6 (`installId()`). **20 December:** the first-launch line, what the screens read, and the erase that wasn't confirmed, against a fake server that follows `forget_my_analytics`'s own rules about whose rows go; the key to a suggested walk's id (W-7, V-3) | U, `npm test` |
| `lib/on-screen.test.mjs`: the on-screen rule (§7.1), a third of a card for a second | U, `npm test` |
| `supabase/tests/analytics-contract.test.mjs`: the device's lists equal the migration's; every shape the device builds (all events, every listed value and maximum, every walk-id kind, `analytics_off` last) comes back `inserted` from the real `log_events`; a visitor's events go without a session; 900 hash walk ids all come back `inserted` (re-check M4); the device's prop check agrees with the database's | P, `npm test` |
| `e2e/analytics.spec.mjs`: under Playwright (`navigator.webdriver`) and without the build flag, **zero** requests reach `log_events` | E, `npm run e2e` |
| `e2e/usage.spec.mjs`, `e2e/analytics-review.spec.mjs` and QA's `e2e/qa-analytics-*.spec.mjs`: the app on a build that sends, opened by the live site's name on this machine, against a fake Supabase | E, `npm run e2e` |

---

## 9. Decisions

**Decided 19 Dec, and built:**
1. **Consent** (decision 12): on, with a one-line notice at first run and an off switch in Profile. Pilot testers also sign a research consent. **Short wording** (the founder, 20 December): the notice reads "Routable sends its team usage data, like which walks you finish. You can turn that off in Profile." It doesn't mention the API logs; that sentence sits beside the switch in Profile (§6, F22). Nothing is sent before the notice has been seen (§3).
2. **EU time zones** (decision 12): a device in a `Europe/*` time zone sends nothing (§3). A lawyer check before any public launch.
3. **"Delete my walk history" erases analytics** (decision 12): built into `reset_walk_history`, and into today's delete until the sync client ships (§3).
4. **The north star** (decision 12): any completed walk on a later day within 30 days, the same route included, any cue but the team's, completed walks only. The three variants are reported alongside, never instead (§7.2).
5. **The 31 January gate** (D2): the memo's definition, `gate_2027_01_31`, reported next to the north star (§7.2).
6. **Tester codes** (D3): a personal `?tester=` link, `analytics.pilot_testers` with no names, and a gate that counts only enrolled codes.
7. **Switching off** (D4): one last `analytics_off`, then nothing, and "not observed" in every view.
8. **Analytics ships before the sync client** (O2, the lead).
   - **The app stops writing `walk_events` once the analytics client ships** (the lead, 19 Dec): `walk_started` and `walk_ended` carry the same facts. Until then the table has a daily cap of 200 rows per person, counted by the server's insert time (`20261219232505_walk_events_daily_cap.sql`, live since 19 Dec; re-review F35). Existing rows stay the person's own log, for export and "Delete my walk history".
9. **Decision 18** (the founder, "Yes, all three"): activation and social conversion count browsers (§7.2); the gate counts a tester under every cue, and its columns say the counts can overlap; events may arrive up to 7 days late, so windows close at *window + 8 days* and the gate is final from 8 February 2027 (re-check L1 corrected *+ 7* and 7 February, each a day early), and erasure records are kept 14 days.
10. **Pilot testers stay guests** (decision 17): no accounts at enrolment; a tester can re-enter their code in Profile, and `tester_code_entered` counts how often (§3).
11. **The lead's calls on the re-review:** the visitor cap at pilot scale (10,000 a day); the anonymous-user cleanup held until F32 was fixed; m2 applied after these fixes, and analytics switched on only after O7 passes; m1 waits for the sync client.

**Still needing the user, one line each:**
1. **Retention:** run the prune by hand each month, or approve enabling `pg_cron` for it?
2. **Team lists:** insert the team's account ids and install ids into `analytics.team_users` and `analytics.team_installs` (a production write).
3. **Tester enrolment:** insert each tester's code into `analytics.pilot_testers` as they're enrolled (a production write, codes only).
4. **Deploy:** apply this migration (it no longer needs the companion's), then deploy with `NEXT_PUBLIC_ANALYTICS=on` for the production build only, once O7 has passed.

---

## 10. Rollout, effort and risks

**Rollout:**

| # | Step | Exact SQL or command | Approval |
|---|---|---|---|
| 1 | Dry run | `begin;` + the migration body **without its own `begin;` and `commit;`** (left in, the file's `commit;` applies it for real; pass 7, P7-3) + `select to_regclass('public.analytics_events') is not null, to_regclass('private.analytics_erasures') is not null, has_function_privilege('anon','public.log_events(jsonb)','execute'), not has_table_privilege('anon','public.analytics_events','insert'), not has_table_privilege('authenticated','private.analytics_erasures','select');` + `rollback;` then `select to_regclass('public.analytics_events') is null as left_nothing;` | lead (`BEGIN … ROLLBACK`) |
| 2 | Apply, on its own (it reads nothing from `profile_items`); the companion's `profile_items` follows with the sync client | MCP `apply_migration` for `analytics_events` (companion §11, step 4) | user |
| 3 | Team lists and testers | `insert into analytics.team_users (user_id) values (…) on conflict do nothing;`, the same for `analytics.team_installs`, and the `insert into analytics.pilot_testers` that `node scripts/tester-codes.mjs <n>` prints (10 random letters per code; the database refuses any other shape) | user |
| 4 | Deploy the analytics client, before the sync client (O2) | the production build with `NEXT_PUBLIC_ANALYTICS=on` (only there) | user |
| 5 | Verify, read-only | `select name, count(*) from public.analytics_events where received_on = (now() at time zone 'America/New_York')::date group by 1 order by 1;` and `select * from analytics.metric_summary;` | none |
| 6 | Monthly | `select private.analytics_prune();`, or the `pg_cron` job if approved | user (for `pg_cron`) |
| 7 | Daily, read-only, from step 2 | the size check in §6; above 20,000 `events_today` (P4-3), or 250 MB, or 25 MB in a day, the lead tells the founder (re-check M2, pass 5 P5-10) | none (the stop: user) |

**Rollback:**
- Before anything is logged: `drop schema analytics cascade; drop function public.log_events(jsonb), public.forget_my_analytics(uuid), private.analytics_prune(); drop table public.analytics_events, public.analytics_installs, private.analytics_erasures; drop function private.analytics_event_ok(text, jsonb), private.analytics_installs_cap();` (the tables go before the functions their CHECK and trigger use) (the schema drop takes the views, the team and tester tables, and `analytics.window_outcome`). `reset_walk_history` and `redeem_guest_claim` check for these objects before using them, so the companion's migration keeps working without them.
- After events exist, this is destructive and needs approval.
- Turning analytics off without a schema change: unset the build flag and redeploy.

**Cost:**
- **Google:** none.
- **Storage:** a pilot person sends roughly 30–100 events on an active day, about 300 B each, so 10–30 KB a day.
- **Requests:** one RPC per flush.

**Effort:** about 3–3.5 days:
- the migration and suites: done (Op 11 and the review fixes)
- `lib/analytics.mjs` with its own flush, the link flags and Profile code entry, `analyticsWalkId`, owners and its tests: 1.5
- the emit points, the Profile switch and today's delete calling `forget_my_analytics`: 1
- e2e and the rollout with the lead: 0.5

**Risks:**
1. **`anon` can call a definer function.** *Mitigation:* the allowlist with maximums and listed values, the caps counted once per call, batch limits, 7 days of backdating (decision 18; a made-up success still waits out its whole window, as with 2), walk and memory events only with a session, no reads, and an isolated insert. Supabase's advisor will likely flag it; the reason is documented. The visitor cap (10,000 a day, about 3 MB) can still be filled by someone determined; real visitors' events then come back `capped` and wait on their devices for the next day, so nothing is lost silently. Activation, social conversion and the all-traffic lines can still be inflated by someone patient with free guest sessions over weeks; the enrolled-tester lines can't, and they are what the gate reads (re-review F30).
2. **Small n.** Per the research, report each person's timeline and Wilson intervals, not percentages alone.
3. **Person resolution** undercounts people who clear storage and never sign in. Each such reset counts as a new person, which inflates the activation denominator. That is accepted for a pilot.
4. **Prices in `api_spend_weekly`** are copied from `lib/api-budget.mjs`. *Mitigation:* a unit test compares the two.
5. **Forgeable lines** (re-check L5, the lead's call): anyone with the publishable key can send the events that need no session. One call adds 100 `api_usage` events at their maximums (about $7,883 on `api_spend_weekly`; about $638,300 a day through the visitor pool), 100 `suggestions_shown` of 50, or 100 `app_opened`. So **`api_spend_weekly` and every all-traffic line** (the gate's second row, the north star's all-traffic rows, activation, social conversion, recommendation acceptance and decision time) **are labelled forgeable** wherever they are reported, and read as a lower bound on trouble, never as evidence. The label is in the database too (pass 4, P4-10): in the comments of `api_spend_weekly`, `activation_7d`, `social_conversion_14d`, `recommendation_acceptance_weekly`, `decision_time_weekly`, `north_star_30d` and `metric_summary`, and at the start of the gate's all-traffic `reading` [PGlite]. **Spend is checked on Google's billing page**, not here. The enrolled-tester line needs a code only the team enrols, and walk and memory events need a session.
6. **Small edges, written down** (re-check L6), each low:
   - **`reset_walk_history` without `p_install`** erases the asking browser's own events of that day too. The device always passes `analytics.installId()` (§3), so only another caller could hit it.
   - **Two resets on the same day from two browsers:** the second keeps only its own browser's events of that day, so the first browser's kept walk loses its end. *Accepted:* two "Delete my walk history" on one day from two devices is rare, and it loses one walk's end, never someone else's data.
   - **Two deleted guests on one browser** become one install "person" in the views (their events keep `had_session`, so no account adopts them, but they share the install). One person could read `succeeded` from two guests' walks. *Accepted* for the pilot: it needs two guests on one browser, both deleted; the cleanup (companion §11, step 12) is held.
   - **At exactly 200 `walk_events` rows for the day,** a retried duplicate raises the cap's error instead of being ignored. The app swallows `walk_events` errors (`lib/profile-sync.mjs`), and the table stops being written once the analytics client ships (§9, 8).
   - *Fixed:* restoring deleted items in one call stops at 5,000 live items (it could overshoot by 99; companion m1), and a `memory_viewed` carries its walk's `walk_session`, so a subset claim moves it with that walk.
