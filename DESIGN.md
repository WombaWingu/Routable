# Routable design rules

Rules the founder has set for Routable's UI. Each one has its reason and the source. `lib/design-rules.test.mjs` enforces the ones that can be checked in code.

## Color

- **Walk routes, the bottom-nav **+** button and the app's accent use `--route` blue (`#4A90E2`, `--route-dark` `#2B6CC4` for small text), defined on `:root` in `app/styles.css` and mirrored by `ROUTE_THEME` in `lib/map-style.mjs`. No purple.**
  Why: blue is what ships and what the map styling matches. The older `design-qa.md` note asking for purple routes is superseded.
  <!-- 2026-11-29: corrected after the critique found the + already renders blue; leftover purple shadows removed -->
  <!-- 2026-11-29: conflict resolved, "write all and apply all of them" (keep blue) -->

## Tokens

- **Colors and font sizes come from the tokens on `:root` in `app/styles.css`. No raw hex colors or font sizes anywhere else in the stylesheet.**
  Why: round 3 found 113 hex colors and 52 font sizes, and the drift showed. A small set keeps every screen speaking the same language.
  <!-- 2026-11-29: UI round 3, Phase 1 (typeset + colorize) -->
- **Type scale: six steps, `--text-xs` 12 · `--text-sm` 14 · `--text-md` 16 · `--text-lg` 20 · `--text-xl` 28 · `--text-2xl` 40.** Fluid headings may `clamp()` between two steps.
- **Colors by role:** `--ink`, `--muted`, `--faint`, `--surface`, `--canvas`, `--sunk`, `--line`, `--line-strong`, the `--route` blues with `--accent-soft` / `--accent-line`, and `--success` / `--danger` / `--warning` with their `-soft` fills. Map and MBTA colors have their own tokens because the world fixes them.

## Type

- **Titles (`h1`, `h2`) use Young Serif, self-hosted from `public/fonts`, at its one weight (400). Body text stays on the phone's own face (`--font-body`).**
  Why: a warm North End bakery-window serif gives the titles Boston character; the system face keeps body text fast and readable on Android, where Avenir is missing.
  <!-- 2026-11-29: founder picked Young Serif over Fraunces and Bricolage Grotesque -->

## Motion

- **Presses scale to `0.97` over `160ms var(--ease-out)`. Entrances use `var(--ease-out)`, and bottom sheets use `var(--ease-drawer)`. Never use the built-in `ease`, `ease-in` or `ease-in-out` keywords on `transform`.**
  Why: the shared curves give instant feedback and keep the whole app feeling the same. The built-in keywords are too weak and made older presses feel sluggish.
  <!-- 2026-11-29: after /review-animations, "can you apply them" -->
- **Hover effects that move or restyle a surface go inside `@media (hover: hover) and (pointer: fine)`.**
  Why: on phones a tap triggers hover, and an ungated hover leaves the element stuck in its hover state.
- **Every movement has a `prefers-reduced-motion: reduce` variant that keeps fades and drops motion. That includes JS smooth scrolling (use `scrollBehavior()` in `app/page.jsx`).**
  Why: people who turn motion down still get the state changes, just without the movement.
- **Exits are faster than entrances** (e.g. the place card arrives in 200ms and leaves in 150ms; on phones 340ms in, 200ms out).
  Why: arriving is the moment the user watches, while leaving should get out of the way.

## Copy

- **User-visible text calls it a "walk", never a plan, excursion or outing. The primary action is "Start walk". Internal ids, variable names and stored category values may keep their old names.**
  Why: one name for one thing, so people never wonder whether a "plan" and a "walk" are different.
  <!-- 2026-11-29: design review, "the app says 'walk' everywhere instead of 'plan', 'excursion' or 'outing'"; "write all and apply all of them" -->
