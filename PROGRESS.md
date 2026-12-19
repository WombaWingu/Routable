# Routable progress register

The living record for the programme in [`docs/plan/2026-12-19-sky-programme.md`](docs/plan/2026-12-19-sky-programme.md) (requirement IDs below) and the [Super Plan](docs/plan/Routable_Super_Plan.md). The lead updates it after every substantial operation (`/routable-dev-cycle`, step 10).

**Classes:** Verified (fully implemented and verified) · Unverified (implemented, not proven) · Partial (gap named) · Missing · Deferred (on purpose, reason given). A row marked **claim** repeats an earlier report and has not been re-checked by the team yet.
**Evidence kinds:** unit · e2e (mock Google) · live Google · production DB (read-only or rolled back) · physical device · real walk · outside tester.
**Four separate claims:** developed · deployed · observed in the real world · shown to create user value.

## Where things stand (2026-12-19)

| | |
|---|---|
| Code | Branch `feat/phase1-engagement`, last product commit `b3b531f`; team setup on top (Op 1) |
| Tests | `npm test` 269/269 plus hook guard 2/2 (lead, 19 Dec). e2e 46/46 and build passing: **claim** (gap analysis) |
| Deployed | Cloudflare `f961c994` from `b3b531f`: **claim** (gap analysis), not re-checked |
| Real world | No physical-device walk, no real walk in Boston, no outside testers, no human pilot |
| User value | Not demonstrated yet. Production has 8 accounts and mostly development traffic |

## Register

| ID | Requirement | Status | Evidence and gap | Checked |
|---|---|---|---|---|
| T | Five-agent team, `/routable-dev-cycle`, CLAUDE.md, this register (Part I, VI) | Verified | Op 1 and Op 2: each agent, called by name, reported model `claude-opus-5-5`, its preloaded skills, no Agent tool, only its allowed connectors; the command guard blocked a push for all five; the SQL guard blocked a production `LOCK TABLE` from an agent before it reached the database (probe, Op 2), fails closed and passes 7/7 hook tests. Effort is set in each definition (Opus 5.5 accepts all five levels) but an agent can't report its own effort, so that part rests on configuration | lead, 19 Dec |
| R1.1 | RPC permissions hardening | Partial | Production advisors: `create_profile_for_new_user` (trigger function) is executable by `anon` and `authenticated`; its revoke migration `20261219120000` is written, **not applied**. Also anon-executable by design: `username_available` (sign-up), `walk_share_by_link` (share links). 11 more `security definer` RPCs for signed-in users (lobbies, `search_people`): intended API, but `search_path` pinning and `auth.uid()` checks not yet reviewed | lead, prod read-only, 19 Dec |
| R1.2 | Migration-history reconciliation | Partial | Production records 11 versions stamped at apply time (e.g. `20261219014557`); the repo has 17 files under other version numbers. 2 production-only entries (`walk_history_grants`, `walk_events_boston_day`) said to be folded into `20261218000000` (**claim**). A verified version map must come before any `migration repair` | lead, prod read-only, 19 Dec |
| R1.3 | Leaked-password protection | Missing | Advisor: disabled. A dashboard switch, yours to flip | lead, 19 Dec |
| R1.4 | Controlled test-account creation | Missing | No procedure; real accounts need your approval | — |
| R1.5 | Deployment-version verification | Unverified | **claim**: live = `f961c994` from `b3b531f` | — |
| R1.6 | Catalogue write permissions | Partial | Production policy `places` "Add places": INSERT for `authenticated` with `check (true)`; guests sign in anonymously, so any guest can write the shared catalogue | lead, prod read-only, 19 Dec |
| R1.7 | Concurrency-safe persistence | Partial | Read-merge-write sync (`lib/profile-sync.mjs`); simultaneous saves can still race (`shortcut:` at line 75). OCC vs server-side merge vs event log not yet compared | lead, code read, 19 Dec |
| R1.8 | Two devices, stale devices, tombstones, offline, guest migration, user isolation | Partial | RLS 23/23 on production with throwaway users (**claim**). Two-device behaviour only in unit tests (**claim**) | — |
| R2.1 | Discovery cost ($0.29 → ~$0.02) | Partial | **claim**: 12 Place Details + 12 Photos on first browse | — |
| R2.2 | Hybrid visual system (licensed photos, cartographic previews, illustration, on-demand photos, UGC) | Missing | — | — |
| R2.3 | API cost report per journey, reconciled with billing | Partial | **claim**: `e2e/budget.spec.mjs` covers discover, open walk, walk, feed, profile; planning, repeat visit and sharing not reported; no billing reconciliation | — |
| R2.4 | Production performance (bundle, cold/warm, map paint) | Partial | **claim**: 358 KB gz first-load JS, three.js 151 KB on the welcome scene; ~8 s to tiles on simulated slow 4G; no phone measurements | — |
| R3 | Recommendation system | Partial | **claim**: weights .35/.30/.20/.15; "popularity" counts curated routes a place appears in. No evaluation harness, no constraint/preference split | — |
| R4 | Opening hours and temporal intelligence | Partial | **claim**: open-on-arrival and unknown hours exist; missing "Closed at your planned time", an open-at-arrival filter with counts, and stop substitution | — |
| R5 | Walking With as contextual discovery | Partial | **claim**: ranks by company only; no time, neighbourhood or interests | — |
| R6 | Off-route handling | Missing | **claim** | — |
| R7 | Partial, interrupted and manual walks | Partial | **claim**: full finish, manual log and reload-resume exist; ending early saves nothing | — |
| R8 | Feed as a next-walk engine | Partial | **claim**: functional (requests, invite link, Try this walk, Save for later, labelled Explore); strategic value unproven | — |
| R9 | Your Boston and return | Partial | **claim**: history, log, export, delete, Next up; Profile hierarchy unchallenged | — |
| R10 | Colour cameos and noticing | Unverified | **claim**: optional, once a walk, on a calm leg; never tried on a street | — |
| R11 | Analytics and H1–H6 framework | Missing | **claim**: only `walk_events` (start/finish per day); browse-only visitors invisible; no dev-traffic exclusion | — |
| R12 | Catalogue integrity and sparse areas | Partial | See R1.6; sparse-area fallback exists (**claim**) | — |
| R13 | Design transformation across all journeys | Partial | Walking researched in depth; six journeys had a light Mobbin pass (19 Dec). Design Arc and SVG Lab are not installed here | lead, 19 Dec |
| R14 | Remaining usability defects | Partial | **claim**: see gap analysis §3 and readiness open items | — |
| V | Physical-device and real-world protocol; 10 outside testers | Missing | — | — |

## Decisions waiting on you

1. Apply the revoke for `create_profile_for_new_user` to production (migration `20261219120000`, already written).
2. Turn on leaked-password protection (Supabase dashboard → Auth).
3. Approve test accounts for the two-device sync check, once the QE has written the procedure.
4. Later, after the team brings a verified version map: repair the migration history.

## Next: P0 with the team

- **Wave 1, in parallel, read-only:** critical reviewer (independent baseline against the programme); quality engineer (suites, build, deploy version, cost per journey, two-device test plan); researcher (persistence concurrency models and privacy-safe analytics; then photo strategy and recommendations for P1); engineer (audit of sync, catalogue writes, RPCs, migration map).
- **Wave 2:** engineer's three persistence options and analytics design → your decisions where needed → build with tests.
- **Wave 3:** review and QA in parallel, refine, record here.

## Operations log

Template for each entry: requirements · agents · research and sources · alternatives · decisions and rationale · before/after evidence · code changes · tests and real results · privacy and security · API cost · accessibility · independent review · limitations · deployment status · next opportunity.

### Op 2 · 2026-12-19 · Agent runtime check and SQL guard

- **Requirements:** Part I (verify each agent's model, skills and connections).
- **Agents:** all five, one configuration check each.
- **Findings:** the agents became callable in this session at the next turn (not within seconds, as the docs say). Every agent reported `claude-opus-5-5`. Preloaded: the charter for all; impeccable and emil-design-eng for the designer. No agent has the Agent tool. The reviewer has no Write, Edit or NotebookEdit. Researcher and designer can't reach Supabase; the others can't reach `apply_migration`; nobody reaches Gmail, Chrome or PostHog; the designer alone reaches Figma. The command guard blocked `git push` for all five. The user's ponytail plugin also injects its rules into each agent at start.
- **Gap the agents raised:** production `execute_sql` stayed reachable for the engineer, reviewer and QA with only the written rule keeping it read-only. **Fix:** `.claude/hooks/sql-guard.mjs` (a `PreToolUse` hook on `mcp__.*__execute_sql`) blocks any statement that could write unless it is wrapped in `BEGIN … ROLLBACK` with no `COMMIT`. A bug found before wiring it in (it allowed everything when run through the parent folder's symlink) is fixed and tested. Known limit: a `SELECT` that calls a writing function still passes.
- **Tests:** `npm test` 269/269; hook tests 6/6.
- **Then (engineer's wave-1 probe):** the SQL hook did not fire. Its transcript shows 73 Bash hook events and none for `execute_sql`, so the hook was never loaded (as opposed to loaded and failing). **Cause:** agent definitions are read when a turn starts, and wave 1 was launched in the same turn as the hook edit, so wave 1 runs on the old definitions. **Fix and proof:** the guard now fails closed (unreadable input or a missing `query` is blocked; 7/7 hook tests). A probe agent started in a later turn was blocked: `PreToolUse:…execute_sql hook error: … Blocked for team agents`. The two wave-1 agents still running (reviewer, QA) were told to keep production SQL to plain SELECTs. No settings file was changed.
- **Rule learned:** an agent-file change applies only to agents started in a later turn, so re-probe before relying on it (now in `/routable-dev-cycle`).
- **Not verified:** effort levels at runtime (not observable from inside an agent).
- **Deployment:** none.

### Op 1 · 2026-12-19 · Team setup (Part I) and this register

- **Requirements:** Part I; Part VI (register).
- **Agents:** the lead only. The five agents could not be loaded in this session (below). Claude Code facts came from the docs via the `claude-code-guide` agent.
- **Sources:** code.claude.com docs for sub-agents, skills and model configuration, read 19 Dec.
- **Alternatives:**
  - *Where the agents live.* Only `Routable/.claude/` (versioned, but invisible to sessions started in the parent folder) or only the parent `.claude/` (unversioned, absent from worktrees). Chosen: canonical in `Routable/.claude/`, with `agents`, `hooks` and the two skills symlinked from `/Users/poklacki/bostonhacks/.claude/`.
  - *Tool access.* An allowlist names MCP servers by an ID that differs per environment and would fail closed silently. Chosen: a denylist (no nested agents, browsers, terminal, mail, calendar, drive, docs or artifacts publishing, PostHog, bulk Firecrawl, or production-changing Supabase tools; researcher and designer get no Supabase at all).
  - *Shared rules.* Repeating them in five files would drift. Chosen: one preloaded skill, `routable-team-charter`.
- **Decisions:** model pinned by full ID `claude-opus-5-5` (no alias drift); effort max for researcher, designer and reviewer, xhigh for engineer and QA; the reviewer has no Write or Edit; a `PreToolUse` hook (`.claude/hooks/team-guard.sh`) blocks deploys, pushes, production migration commands and live-Google runs; parallel builds use worktrees made by hand, because the Agent tool's `isolation: worktree` branches from `main`.
- **Evidence:** all five frontmatters parse (YAML check); hook guard test 2/2, now part of `npm test`; both skills hot-loaded in this session. **Agents not loaded:** the five, and a throwaway probe in `~/.claude/agents/`, all returned "Agent type not found" after 30+ seconds, so this desktop build reads agent definitions at session start only.
- **Files:** `.claude/agents/routable-{researcher,product-designer,engineer,critical-reviewer,quality-engineer}.md`, `.claude/skills/routable-{dev-cycle,team-charter}/SKILL.md`, `.claude/hooks/team-guard.{sh,test.mjs}`, `CLAUDE.md` (Team and orchestration), `package.json` (`test` also runs the hook test), `docs/plan/` (Super Plan copy and the programme brief), this file.
- **Tests:** `npm test` 269/269 and 2/2.
- **Privacy and security:** no production change. Production reads only: migration list, security advisors, `pg_policies` for three tables.
- **API cost:** none.
- **Accessibility:** not applicable.
- **Independent review:** none yet.
- **Limitations:** runtime model, effort and MCP check pending; whether the parent folder's symlinked `agents` folder is discovered is undocumented (fallback: start sessions in `Routable/`); the hook catches obvious command forms only; Design Arc and SVG Lab are unavailable, so the designer runs their method by hand.
- **Deployment:** none.
- **Next:** new session → agent check → P0 wave 1.
