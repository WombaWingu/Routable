# ontheway

Called Routable until 20 Dec 2026. The app is live at https://ontheway.one. The old name stays only in names nobody reads (DESIGN.md › Copy); never rename the storage keys.

Before building or changing UI, read DESIGN.md.

Google Maps calls are billed. `npm run dev` and `npm test` use mock data (lib/google-mock.mjs) and the app's own map: no key, no SDK, no Google requests. Use `npm run dev:live` only when a change needs real Google, after telling the user why and which calls; it stops each call type at a small per-tab cap (lib/api-budget.mjs). Don't reload live pages for screenshots. In dev, the "Google mock" pill under the Map key (app/api-monitor.jsx) shows calls, estimated cost and any leak to Google, and switches the mock to fail (slow, empty, 403, 429, offline). Emergency switches: NEXT_PUBLIC_GOOGLE_DISCOVERY=off, NEXT_PUBLIC_GOOGLE_PHOTOS=off.

## Team and orchestration

The main session is the lead orchestrator for five project agents in `.claude/agents/`, all Opus 5.5: `routable-researcher` (max), `routable-product-designer` (max), `routable-engineer` (xhigh), `routable-critical-reviewer` (max, read-only), `routable-quality-engineer` (xhigh). Their shared rules are the `routable-team-charter` skill; the programme they work to is `docs/plan/2026-12-19-sky-programme.md` (with `docs/plan/Routable_Super_Plan.md`).

- Major work (new or reshaped journeys; schema, sync, privacy, cost or recommendation changes; P0–P2 items) goes through `/routable-dev-cycle`. Trivial code or copy changes don't.
- Read-only research, audits and reviews may run in parallel. One writer per set of files; parallel implementation gets its own worktree made from the current branch (`git worktree add ../Routable-<topic> -b <branch>`).
- Give the critical reviewer the requirement and the commit range, not the implementer's justification.
- Only the lead asks the user, and only after the user says yes does anything touch production: database changes, Auth settings, real accounts, deploys, pushes, live Google, paid tools. `.claude/hooks/team-guard.sh` blocks the obvious commands for agents.
- `PROGRESS.md` says where things stand now; keep it short and current. `DEVELOPMENT_LOG.md` is the history: one entry per substantial operation, newest first. Update both, and keep developed, deployed, observed in the real world and proven valuable to users apart. How it's built is in `docs/architecture/`; change the note in the same commit as the code.
