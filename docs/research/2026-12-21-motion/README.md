# Motion research, 21 and 22 December 2026

Research, prototypes and specifications for how ontheway moves. Nothing here ships: no file under `app/` or `lib/` was changed.

**Start with [report.md](report.md), and play the [prototypes](prototypes/index.html).** They open in a browser from the file: no server, no build, no network.

| Where | What |
| --- | --- |
| [report.md](report.md) | The report, Parts I to V: findings, directions, the recommendation, priorities, tests, and what we need decided |
| [decisions.md](decisions.md) | 151 interactions, one line each: what moves, what only answers, what stays still |
| [specifications.md](specifications.md) | How to build each of the 18 movements (Part III) |
| [inventory.md](inventory.md) | How the app moves today, measured, and the nine faults |
| [references.md](references.md) | Products and research we looked at, with links |
| [prototypes/](prototypes/index.html) | 15 scenes in 51 versions, today's behaviour beside the new |
| [storyboards/](storyboards/) | The same scenes, frame by frame |
| [evidence/](evidence/) | What we measured: logs, counts, frame strips |
| [tools/](tools/) | The scripts that made the evidence, the mends we tried, and three files meant for the app |

## For whoever builds it

- [tools/try-fixes.mjs](tools/try-fixes.mjs): phase 0's mends, as edits to the running app's script (`FIXES`) and stylesheet (`STYLES`). They look for the text React and Next serve at commit `ca8a302`; the [specifications](specifications.md) have the same code as it would stand in the source. What they did: [Chromium](evidence/try-fixes.txt), [Safari, frame by frame](evidence/safari-fixes.txt), [Safari, by hand](evidence/safari-by-hand.txt).
- [tools/phase-0.patch](tools/phase-0.patch): phase 0 as a patch for the version that's live since 22 December (`main` at `1c0a154`), built from the [specifications](specifications.md). [What it does](evidence/phase-0-newest.txt), beside today. On a new branch of `main`, in the repository's root: `git apply <this folder>/tools/phase-0.patch`. **It's in `feat/motion` since 22 December, with its tests** ([how it's built](../../architecture/motion.md)). It hasn't been on a real phone.
- [tools/press-recipe.css](tools/press-recipe.css): how every control answers (M4). Tried on the running app, [53 kinds of control](evidence/press-recipe.txt).
- [tools/motion-helper.mjs](tools/motion-helper.mjs): what `app/motion.js` gained on 22 December, as it was drafted. Its tests are `e2e/motion-helper.spec.mjs` now.
- [evidence/live-map.txt](evidence/live-map.txt): what Google's real map does with the calls we make, and what the look cost.
- [evidence/speed-after.txt](evidence/speed-after.txt): the finished work against the budgets of the report, beside the live version. The download is over its budget.

## Starting the app for the tools

A worktree has no `.env.local`, so these commands carry their settings. Nothing in them is a real key. From the worktree's root:

```bash
NEXT_PUBLIC_GOOGLE_MODE=mock NEXT_PUBLIC_SUPABASE_URL=https://e2e.supabase.invalid NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=e2e-fake-publishable-key NEXT_PUBLIC_LOBBIES=on NEXT_PUBLIC_SHARE_PHOTOS=on NEXT_PUBLIC_EVENTS=on NEXT_PUBLIC_SOCIAL=on NEXT_DIST_DIR=.next-review npm run dev -- -p 3037
```

Two tools look at the live map's code (`audit-live-map.mjs`, `try-fixes.mjs`). They need a second copy in live mode, with a made-up key. **Open it only through these tools**: they answer in Google's place, and in an ordinary browser the page would call Google.

```bash
NEXT_PUBLIC_GOOGLE_MODE=live NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=not-a-real-key NEXT_PUBLIC_SUPABASE_URL=https://e2e.supabase.invalid NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=e2e-fake-publishable-key NEXT_PUBLIC_LOBBIES=on NEXT_PUBLIC_SHARE_PHOTOS=on NEXT_PUBLIC_EVENTS=on NEXT_PUBLIC_SOCIAL=on NEXT_DIST_DIR=.next-design npm run dev -- -p 3038
```

`safari.mjs` serves a built copy instead. This makes one, in `.next-prod`:

```bash
NEXT_PUBLIC_GOOGLE_MODE=mock NEXT_PUBLIC_SUPABASE_URL=https://e2e.supabase.invalid NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=e2e-fake-publishable-key NEXT_PUBLIC_LOBBIES=on NEXT_PUBLIC_SHARE_PHOTOS=on NEXT_PUBLIC_EVENTS=on NEXT_PUBLIC_SOCIAL=on NEXT_DIST_DIR=.next-prod npx next build
```

Use `localhost`, not `127.0.0.1`: in development the app only comes to life under the first.

## Running the tools

From this folder. They block and count anything addressed to Google; every run counted 0. Run at most two at a time. The order of the list, and whether a walk says "Start walk" or "Pick a day", depend on the time, so where that matters the tool sets the page's clock to noon on a Saturday.

| About today's app | What it answers | Takes |
| --- | --- | --- |
| `tools/audit.mjs` | What moves for a guest: trigger, property, time, curve | ~1 min |
| `tools/audit-social.mjs` | The same for the Feed, shared walks and the conversation, with made-up people | ~25 s |
| `tools/press-sweep.mjs [address] [out.json] [recipe.css] [less] [dark]` | Which controls answer a press, today or with a new stylesheet; by day or at night, with or without Less motion | ~10 s |
| `tools/where-focus-goes.mjs` | What has the keyboard's focus after each of 25 presses | ~40 s |
| `tools/audit-live-map.mjs` | What the app asks of Google's map: camera calls, lines made and removed. Uses `e2e/fake-google-map.js`, a local stand-in, never Google | ~30 s |
| `tools/latency.mjs <address> 4` | Touch to the next frame on a processor slowed 4×, on a production build | ~60 s |
| `tools/film-today.mjs` | The frame strips | ~20 s |
| `tools/sheet-grab.mjs` | What the walking sheet does when it's caught while it moves | ~5 s |
| `tools/place-card-exit.mjs` | Whether the place card's way out plays | ~5 s |
| `tools/second-place.mjs` | How many taps it takes to look at one place, then another | ~5 s |
| `tools/tab-on-touch.mjs` | Three ways for a tab to take its colour, tried on the running app | ~15 s |
| `tools/opening-walks.mjs [address]` | Opens every walk in the list: does its name stay on the screen, how long is the screen empty, when is everything still | ~4 min |
| `tools/map-tab.mjs [address] [today, mended or near]` | Deep in the list, then Map: where does the list come to rest? `mended` is phase 0, `near` adds the cure in M1 | ~2 min |
| `tools/press-when.mjs` | When Chromium shows a press for a finger | ~5 s |

| About the mends | What it does | Takes |
| --- | --- | --- |
| `tools/try-fixes.mjs [mock app] [live-mode app] [folder for strips]` | Each mend of phase 0, before and after, frame by frame; then all of them on one trip, on the mock map and on the live one. Once they're built in, `AS_IS=1` in front measures the app as it is. `ONLY="Start walk"` runs only the headings with those words | ~7 min |
| `tools/safari-fixes.mjs [port] [mock app]` | The same in Safari. It stands between the simulator and the mock app: open `/?mend=none` or `/?mend=carry,back,focus,close,start,grab,still` there. Add `&run=places` to go through fifteen ways there and back, `&run=link&share=…` for a friend's link (the address is in the file), or `&run=hand` to tap yourself: it prints where the page is after every tap | ~40 s each |

| About the lab, no app needed | What it does | Takes |
| --- | --- | --- |
| `tools/check-prototypes.mjs [scene …]` | Tries to break every version: interrupted, repeated, reversed, with Less motion, by keyboard. Also checks the lengths against the scale | ~20 s |
| `tools/storyboards.mjs [board …]` | Draws the storyboards | ~20 s |
| `tools/matrix.mjs` | Prints the opportunity matrix, and how the order changes with the weights | < 1 s |
| `tools/make-lab-data.mjs` | Takes walks, map and drawings from the app for the prototypes | < 1 s |
| `tools/safari.mjs <built app> [port]` | Serves the lab and a built app to the iPhone simulator, with a recorder. `/lab/check` runs the checks in Safari | – |

`in-page.js`, `motion-recorder.mjs` and `seed.mjs` are shared parts of the scripts above.
