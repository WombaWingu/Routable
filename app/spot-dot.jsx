import { ICON_PATHS } from "../lib/map-style.mjs";

/** What sort of place it is, drawn in its pin and in its row: both maps, the list beside them. */
export const SpotDot = ({ spot, size = 14 }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d={ICON_PATHS[spot.icon] ?? ICON_PATHS.place}/></svg>;
