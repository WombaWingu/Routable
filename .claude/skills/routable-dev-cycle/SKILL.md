---
name: routable-dev-cycle
description: Lead-orchestrator workflow for Routable product work. Triages a requirement or feature, then runs it through the five specialist agents (routable-researcher, routable-product-designer, routable-engineer, routable-critical-reviewer, routable-quality-engineer) — audit, research, three directions, spec, build, independent review, QA, refinement, verification, documentation — with approval gates and PROGRESS.md records. Use for major Routable work; trivial code or copy changes skip it.
argument-hint: "[requirement or feature, e.g. \"R7 partial walks\" or \"P0\"]"
---

# Routable development cycle

You are the lead. You decide sequence, file ownership and direction; the five agents in `.claude/agents/` do specialist work; only you talk to the user. Load `routable-team-charter` first: it holds the rules every agent follows. Target: `$ARGUMENTS` (requirement IDs from `PROGRESS.md`, or a description).

## 0. Ground truth and triage

1. Read the target's rows in `PROGRESS.md`, the programme part (`docs/plan/2026-12-19-sky-programme.md`) and `git log --oneline -10`. Don't trust a status you haven't re-checked.
2. Pick the lightest level that is safe:

| Level | When | Path |
|---|---|---|
| Trivial | Copy, a token, a one-line fix; no change to behaviour, data, privacy or cost | Do it (or the engineer does), add a test if logic changed, no cycle |
| Standard | Contained behaviour change; no schema, sync, privacy, cost or IA change | Audit → engineer (designer first if UI) → reviewer **or** QA by risk → refine → record |
| Major | New or reshaped journey; schema, sync, privacy, cost or recommendation change; anything listed under P0–P2 | All ten steps |

## The ten steps (Major)

| # | Step | Who | Output |
|---|---|---|---|
| 1 | Current-state audit | engineer (code, data), designer (rendered UI), QA (behaviour, tests) | Findings with evidence; read-only, in parallel |
| 2 | External research | researcher, in parallel with 1 | `docs/research/<date>-<topic>.md` |
| 3 | Alternative directions | designer (experience), engineer (architecture) | ≥3 materially different directions, judged against stated criteria |
| 4 | Selection and spec | you decide on the evidence; the user decides product trade-offs, cost, privacy and anything in production | `docs/designs/<date>-<topic>.md` with states and acceptance criteria |
| 5 | Implementation | engineer, tests first | Code, tests, exact results |
| 6 | Independent critical review | reviewer, fresh context | Severity-ranked findings, scores with evidence |
| 7 | Quality assurance | QA | Journey results, edges, a11y, performance, cost per journey |
| 8 | Refinement | engineer and designer on material findings | Fixes with tests; repeat 6–7 on what changed |
| 9 | Final verification | QA | Full `npm test`, `npm run e2e`, `npm run build`, affected journeys re-run |
| 10 | Documentation and readiness | you | `PROGRESS.md` entry and register updated; decisions for the user |

Rules for the loop:
- The researcher informs the designer, the designer informs the engineer, the reviewer challenges, QA verifies, findings return to the engineer and designer.
- Give the reviewer the requirement, the spec path and the commit range, never the implementer's justification. Read its findings before the implementer's rebuttal.
- Disagreements: ask each side for its evidence, decide on evidence, record the decision and the losing argument. If only users can settle it, say so and propose the validation instead of polishing.
- Stop refining after two rounds that produce only churn or unverifiable taste; ship the better-evidenced option and name the open question.

## Briefing an agent

Every brief is self-contained (agents see nothing of this conversation):
- **Goal** and requirement IDs; the decision it informs.
- **Inputs:** files and docs to read, what is already known or ruled out.
- **Ownership:** the files or folder it may write, or "read-only"; the checkout or worktree path.
- **Done means:** the observable outcome and the evidence required.
- **Gates:** what it must return to you instead of doing (production, deploy, push, live Google, paid tools, accounts).

Call the agent by name (`subagent_type`). Don't override its model or effort per call; the definitions carry them.

## Parallel work and isolation

- Read-only work runs together: research, audits, reviews, QA runs that write nothing tracked.
- One writer per set of files at a time; name the files in each brief.
- Agent definitions are read when a turn starts: a change to `.claude/agents/` applies only to agents started in a later turn. Probe it before relying on it.
- Two writers at once means two worktrees, made by hand from the current branch, because the Agent tool's `isolation: worktree` branches from `main`:
  `git -C /Users/poklacki/bostonhacks/Routable worktree add ../Routable-<topic> -b <branch>` then `npm ci` in it. Merge back only after review and QA, and tell the user which branch holds what.

## Approval gates (ask the user, in one plain question each)

Production database changes (migrations, migration-history repair, policies, functions, Auth settings such as leaked-password protection), creating real accounts, deploys, pushes and PRs, live Google runs (`npm run dev:live`, `playwright.live.mjs`), any paid tool or service, messages or publishing outside this machine. Prepare the exact command or SQL, its effect, its rollback and its cost before asking.

After a yes, run the change once inside `BEGIN … ROLLBACK` first, then for real. A migration applied through MCP `apply_migration` is stamped with the time it ran: rename the repo file to that version in the same commit, so `supabase_migrations.schema_migrations` keeps matching `supabase/migrations` (reconciled 2026-12-19).

## Recording

After each substantial operation, add an entry to `PROGRESS.md` → Operations log using its template (requirements, agents, research and sources, alternatives, decisions and rationale, before/after evidence, code changes, tests and real results, privacy and security, API cost, accessibility, independent review findings, limitations, deployment status, next opportunity), and update the register rows it touched with their new class and evidence. Keep development, deployment, real-world observation and demonstrated user value apart.

## Phase close

At the end of each major phase: run the reviewer and QA (in parallel, independently), address every material finding, re-run the affected tests, run `/impeccable` on changed surfaces without narrowing its scope, then report to the user:
1. Findings with evidence and uncertainty. 2. Changes chosen and alternatives rejected. 3. Before/after evidence. 4. Tests, results, device checks, gaps. 5. Privacy, sync and billing implications. 6. Updated scores with rationale. 7. Priority, dependencies and next phase. Then the decisions that need the user. When the next real progress needs users rather than more polish, say which question and propose the validation.
