# Routable design rules

Rules the founder has set for Routable's UI. Each one has its reason and the source. `lib/design-rules.test.mjs` enforces the ones that can be checked in code.

## Color

- **Walk routes, the bottom-nav **+** button and the app's accent use `--route` blue (`#4A90E2`, `--route-dark` `#2B6CC4` for small text), defined on `:root` in `app/styles.css` and mirrored by `ROUTE_THEME` in `lib/map-style.mjs`. No purple.**
  Why: blue is what ships and what the map styling matches. The older `design-qa.md` note asking for purple routes is superseded.
  <!-- 2026-11-29: corrected after the critique found the + already renders blue; leftover purple shadows removed -->
  <!-- 2026-11-29: conflict resolved, "write all and apply all of them" (keep blue) -->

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
