"use client";

// The phone's compass for the walking banner. The heading changes about 60 times a second, so it never enters React
// state: it lives in refs, and a requestAnimationFrame loop turns the needle directly. Only the coarse status
// (waiting / live / ask / off) and the figure-8 hint re-render.

import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { deviceHeading, shortestDelta, smoothHeading } from "../lib/heading.mjs";

const ASK_AFTER_MS = 1000; // iOS: no events this long means permission hasn't been given yet
const GIVE_UP_MS = 2000;   // elsewhere: no compass on this device
let learnt = "waiting";    // what this phone answered last: the next leg starts from there, so its banner doesn't grow a second later

/** Listen to the compass while `enabled`. `bearing` (true degrees, or null) is where the needle should point. */
export function useCompass(enabled, bearing) {
  const needle = useRef(null);
  const target = useRef(bearing);
  target.current = bearing;
  const [status, setStatus] = useState(() => learnt);
  const [calibrate, setCalibrate] = useState(false);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    setStatus(learnt);
    let smooth = null, shown = null, live = false, frame = 0, last = 0;
    const screenAngle = () => globalThis.screen?.orientation?.angle ?? window.orientation ?? 0;

    function onEvent(event) {
      const heading = deviceHeading(event, screenAngle());
      if (heading == null) return;
      smooth = smoothHeading(smooth, heading);
      if (!live) { live = true; learnt = "waiting"; setStatus("live"); }
      const accuracy = event.webkitCompassAccuracy;
      setCalibrate(typeof accuracy === "number" && (accuracy < 0 || accuracy > 25)); // same value: React skips the render
    }
    function draw(now) {
      frame = requestAnimationFrame(draw);
      const dt = last ? Math.min(100, now - last) : 16.7;
      last = now;
      if (!smooth || target.current == null || !needle.current) return;
      const angle = target.current - smooth.heading;
      // ease toward the target so a new step swings the needle instead of snapping it; per millisecond, not per frame,
      // so a 120 Hz iPhone and a 60 Hz Android settle at the same speed
      shown = shown == null ? angle : shown + shortestDelta(shown, angle) * (1 - 0.75 ** (dt / 16.7));
      needle.current.style.transform = `rotate(${shown}deg)`;
    }

    // Android: only the absolute event is a compass. iOS has no such event; its deviceorientation carries webkitCompassHeading.
    const type = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(type, onEvent);
    frame = requestAnimationFrame(draw);
    const askable = typeof globalThis.DeviceOrientationEvent?.requestPermission === "function";
    const timer = setTimeout(() => { if (!live && learnt !== "off") setStatus(learnt = askable ? "ask" : "off"); }, askable ? ASK_AFTER_MS : GIVE_UP_MS);
    return () => {
      window.removeEventListener(type, onEvent);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [enabled]);

  // Must run straight from the tap: iOS refuses the prompt after an await.
  const request = useCallback(() => {
    const refused = () => setStatus(learnt = "off");
    DeviceOrientationEvent.requestPermission()
      .then(answer => { if (answer !== "granted") refused(); })
      .catch(refused);
  }, []);

  return { needle, status: enabled ? status : "off", calibrate, request };
}

export const CompassDial = forwardRef(function CompassDial({ needle, rough }, ref) {
  return <span ref={ref} className="compass" data-rough={rough || undefined} aria-hidden="true">
    <svg ref={needle} className="compass-needle" viewBox="0 0 88 88">
      <path d="M44 10 58 54 44 46 30 54Z"/>
    </svg>
  </span>;
});
