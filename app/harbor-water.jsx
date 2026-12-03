"use client";

// The Profile cover's harbor at night: Vanta's WAVES on three.js, slow and low-contrast under the topo lines. Loaded only
// when Profile opens (three is heavy), skipped under reduced motion or Save-Data, and when WebGL fails the cover's own
// lagoon gradient stays, so there's never an empty band. Vanta draws on requestAnimationFrame, which a hidden tab already pauses.

import { useEffect, useRef } from "react";

export function HarborWater() {
  const box = useRef(null);
  useEffect(() => {
    const reduce = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || navigator.connection?.saveData) return;
    let effect = null, cancelled = false;
    Promise.all([import("three"), import("vanta/dist/vanta.waves.min")]).then(([THREE, { default: WAVES }]) => {
      if (cancelled || !box.current) return;
      try {
        effect = WAVES({
          el: box.current, THREE, mouseControls: false, touchControls: false, gyroControls: false,
          color: 0x0a3440, shininess: 18, waveHeight: 9, waveSpeed: 0.35, zoom: 0.85, scale: 1, scaleMobile: 1,
        });
        box.current.dataset.ready = "true"; // fades in over the gradient
      } catch { effect = null; } // no WebGL: the gradient is the cover
    }).catch(() => {});
    return () => { cancelled = true; effect?.destroy(); };
  }, []);
  return <div ref={box} className="harbor-water" aria-hidden="true"/>;
}
