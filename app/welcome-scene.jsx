"use client";

// The sign-in's background: every Routable walk drawn on a dark harbor, the city tipped away from you like a street you
// haven't walked yet. One walk at a time lights up in route-glow, drawn stop to stop, then the view drifts to the next.
// three.js draws it, GSAP times it. Loaded after the card is up, never under Save-Data; reduced motion gets one still
// frame; without WebGL the harbor gradient stays, so there is never an empty band.

import { useEffect, useRef } from "react";

const SCALE = 150;          // scene units per degree of latitude: the city spans about 18 units
const MAX_DPR = 2;

export function WelcomeScene() {
  const box = useRef(null);
  useEffect(() => {
    if (navigator.connection?.saveData) return;
    const still = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let teardown = () => {}, cancelled = false;
    Promise.all([
      import("three"), import("three/examples/jsm/lines/Line2.js"), import("three/examples/jsm/lines/LineMaterial.js"),
      import("three/examples/jsm/lines/LineGeometry.js"), import("gsap"),
      fetch("/welcome-lines.json").then(response => response.ok ? response.json() : Promise.reject(new Error("no lines"))),
    ]).then(([THREE, { Line2 }, { LineMaterial }, { LineGeometry }, { default: gsap }, walks]) => {
      if (cancelled || !box.current || !walks.length) return;
      teardown = draw({ THREE, Line2, LineMaterial, LineGeometry, gsap, walks, el: box.current, still });
    }).catch(() => {}); // the gradient is the background
    return () => { cancelled = true; teardown(); };
  }, []);
  return <div ref={box} className="welcome-scene" aria-hidden="true"/>;
}

function draw({ THREE, Line2, LineMaterial, LineGeometry, gsap, walks, el, still }) {
  const css = getComputedStyle(document.documentElement);
  const color = name => new THREE.Color(css.getPropertyValue(name).trim());
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch { return () => {}; } // no WebGL
  renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_DPR));
  el.appendChild(renderer.domElement);

  // ---------- the city: lat/lng onto a plane, north going away from you ----------
  const all = walks.flatMap(walk => walk.path);
  const lat0 = all.reduce((sum, p) => sum + p[0], 0) / all.length, lng0 = all.reduce((sum, p) => sum + p[1], 0) / all.length;
  const squash = Math.cos(lat0 * Math.PI / 180);
  const at = ([lat, lng]) => new THREE.Vector3((lng - lng0) * squash * SCALE, 0, -(lat - lat0) * SCALE);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(color("--harbor-night"), 12, 34); // the far side of the city fades into the harbor
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
  const disposables = [];
  const keep = thing => { disposables.push(thing); return thing; };

  // every walk, faint: the network you could take
  const network = keep(new THREE.LineBasicMaterial({ color: color("--accent-on-dark"), transparent: true, opacity: 0.42, fog: true }));
  for (const walk of walks) scene.add(new THREE.Line(keep(new THREE.BufferGeometry().setFromPoints(walk.path.map(at))), network));

  // every stop, a dot (a soft disc drawn once, used as the point sprite)
  const disc = document.createElement("canvas");
  disc.width = disc.height = 64;
  const ctx = disc.getContext("2d");
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, "rgba(255,255,255,1)"); glow.addColorStop(0.45, "rgba(255,255,255,.9)"); glow.addColorStop(0.6, "rgba(255,255,255,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 64, 64);
  const sprite = keep(new THREE.CanvasTexture(disc));
  const dots = keep(new THREE.PointsMaterial({ map: sprite, color: color("--accent-on-dark"), size: 6, sizeAttenuation: false,
    transparent: true, opacity: 0.7, depthWrite: false, fog: true }));
  scene.add(new THREE.Points(keep(new THREE.BufferGeometry().setFromPoints(walks.flatMap(walk => walk.stops.map(at)))), dots));

  // ---------- the walk being drawn ----------
  const lit = keep(new LineMaterial({ color: color("--route-glow").getHex(), linewidth: 3, transparent: true, opacity: 1, fog: false }));
  const litStops = keep(new THREE.PointsMaterial({ map: sprite, color: 0xffffff, size: 11, sizeAttenuation: false, transparent: true, depthWrite: false }));
  let line = null, stopPoints = null;
  function show(walk) {
    if (line) { scene.remove(line); line.geometry.dispose(); }
    if (stopPoints) { scene.remove(stopPoints); stopPoints.geometry.dispose(); }
    const points = walk.path.map(at);
    const geometry = new LineGeometry();
    geometry.setPositions(points.flatMap(p => [p.x, 0.02, p.z]));
    line = new Line2(geometry, lit);
    line.computeLineDistances();
    scene.add(line);
    // each stop lights when the line reaches its nearest path point
    const stops = walk.stops.map(at);
    const reach = stops.map(stop => points.reduce((best, p, index) => p.distanceToSquared(stop) < points[best].distanceToSquared(stop) ? index : best, 0));
    const order = stops.map((stop, index) => [reach[index], stop]).sort((a, b) => a[0] - b[0]);
    stopPoints = new THREE.Points(new THREE.BufferGeometry().setFromPoints(order.map(([, stop]) => stop.clone().setY(0.03))), litStops);
    scene.add(stopPoints);
    return { segments: points.length - 1, reach: order.map(([index]) => index), center: frame(points) };
  }
  function frame(points) {
    const bounds = new THREE.Box3().setFromPoints(points);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    // far enough back that the whole walk fits the narrower side of the view, with the city showing around it
    const narrow = Math.min(1, camera.aspect || 1);
    return { center, distance: THREE.MathUtils.clamp(Math.max(size.x, size.z) * 3.4 / narrow, 7, 16) };
  }

  // ---------- camera: tipped down at the walk, a slow drift around it ----------
  const view = { x: 0, z: 0, distance: 8, yaw: -0.2 };
  function place() {
    const pitch = 0.78; // about 45 degrees: a city you're about to walk into, not a map from above
    camera.position.set(view.x + Math.sin(view.yaw) * Math.cos(pitch) * view.distance, Math.sin(pitch) * view.distance,
      view.z + Math.cos(view.yaw) * Math.cos(pitch) * view.distance);
    camera.lookAt(view.x, 0, view.z);
  }
  function resize() {
    const { width, height } = el.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    lit.resolution.set(width, height);
    render();
  }
  const render = () => { place(); renderer.render(scene, camera); };
  const observer = new ResizeObserver(resize);
  observer.observe(el);

  // a varied order, the same on every visit: long walks first, so the opening one has some distance in it
  const order = walks.map((walk, index) => ({ walk, index, length: walk.path.length })).sort((a, b) => b.length - a.length)
    .filter((_, index) => index % 3 === 0).map(item => item.walk);
  let at0 = show(order[0]);
  Object.assign(view, { x: at0.center.center.x, z: at0.center.center.z, distance: at0.center.distance });
  resize();
  el.dataset.ready = "true"; // fades in over the gradient

  if (still) { // reduced motion: the first walk, drawn, and nothing moves
    render();
    return () => { observer.disconnect(); cleanup(); };
  }

  // ---------- the loop: draw a walk, hold, fade, glide to the next ----------
  const context = gsap.context(() => {});
  let turn = 0;
  function play(state) {
    const progress = { segments: 0 };
    line.geometry.instanceCount = 0;
    stopPoints.geometry.setDrawRange(0, 0);
    lit.opacity = 1; litStops.opacity = 1;
    const next = order[(turn + 1) % order.length];
    context.add(() => gsap.timeline()
      .to(progress, { segments: state.segments, duration: Math.min(5, 1.6 + state.segments * 0.05), ease: "power1.inOut",
        onUpdate() {
          line.geometry.instanceCount = Math.ceil(progress.segments);
          stopPoints.geometry.setDrawRange(0, state.reach.filter(index => index <= progress.segments + 0.5).length);
        } })
      .to([lit, litStops], { opacity: 0, duration: 0.9, ease: "power2.in", delay: 1.8 })
      .add(() => { turn = (turn + 1) % order.length; at0 = show(next); line.geometry.instanceCount = 0; stopPoints.geometry.setDrawRange(0, 0); })
      .to(view, { x: () => at0.center.center.x, z: () => at0.center.center.z, distance: () => at0.center.distance,
        duration: 2.6, ease: "sine.inOut" })
      .add(() => play(at0)));
  }
  play(at0);
  const drift = gsap.to(view, { yaw: 0.25, duration: 28, ease: "sine.inOut", yoyo: true, repeat: -1 });
  gsap.ticker.add(render);

  function cleanup() {
    renderer.dispose();
    renderer.domElement.remove();
    if (line) line.geometry.dispose();
    if (stopPoints) stopPoints.geometry.dispose();
    scene.traverse(object => { if (object.geometry && !disposables.includes(object.geometry)) object.geometry.dispose(); });
    disposables.forEach(thing => thing.dispose());
  }
  return () => { gsap.ticker.remove(render); drift.kill(); context.revert(); observer.disconnect(); cleanup(); };
}
