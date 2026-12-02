// Turn buzzes. Android vibrates with a pattern. iPhone Safari has no navigator.vibrate, but since iOS 18 toggling an
// `<input type="checkbox" switch>` plays one light system tap, so on iPhone each cue is a count of taps.
// shortcut: the switch tap is undocumented Safari behaviour and may need a recent touch; if Apple closes it, iPhone cues
// fall back to the dial's visual pulse only.

import { BUZZ, TAPS } from "../lib/heading.mjs";

const TAP_GAP_MS = 70; // close together, so three taps read as one burst: "look now"

const iosSwitch = () => typeof HTMLInputElement !== "undefined" && "switch" in HTMLInputElement.prototype;
const vibrates = () => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

/** Whether this phone can feel a cue at all. */
export const canBuzz = () => vibrates() || iosSwitch();

function tap() {
  const label = document.createElement("label");
  label.setAttribute("aria-hidden", "true");
  label.style.display = "none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  label.append(input);
  document.body.append(label);
  label.click();
  label.remove();
}

/** Play a cue by name ("heads-up", "ready", "left", "right", "ahead", "arrive", "wrong"); only the "look now" ones buzz.
 * Returns how it was sent: "vibrate", "ios-tap" or "none". */
export function buzz(name) {
  if (vibrates()) {
    const pattern = BUZZ[name] ?? [];
    if (pattern.length) navigator.vibrate(pattern);
    return "vibrate";
  }
  if (!iosSwitch()) return "none";
  const taps = TAPS[name] ?? 0;
  if (taps) tap(); // the first tap now, inside the tap that asked for it: Safari may drop ones started later
  for (let i = 1; i < taps; i++) setTimeout(tap, i * TAP_GAP_MS);
  return "ios-tap";
}
