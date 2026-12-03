// Turn buzzes, where the browser can buzz: Android vibrates with a pattern. iPhone Safari has no Vibration API (WebKit
// closed the request, Nov 2026), so iPhones get the dial's visual pulse only. An earlier version toggled a hidden iOS
// switch to fake a tap; that's undocumented and was dropped (docs/designs/compass-haptics.md says why).

import { BUZZ } from "../lib/heading.mjs";

const vibrates = () => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

/** Whether this phone can feel a cue at all. */
export const canBuzz = vibrates;

/** Play a cue by name ("heads-up", "ready", "left", "right", "ahead", "arrive", "wrong"); only the "look now" ones buzz.
 * Returns how it was sent: "vibrate" or "none". */
export function buzz(name) {
  if (!vibrates()) return "none";
  const pattern = BUZZ[name] ?? [];
  if (pattern.length) navigator.vibrate(pattern);
  return "vibrate";
}
