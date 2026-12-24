// A stand-in for google.maps, for one purpose: to see what the app asks the live map to do. It draws lines and markers
// roughly where they'd be and logs every camera call and every line made or removed (window.__map). It copies none of
// Google's own animation, so nothing here says how the real map feels. No request ever leaves the machine.
// With window.__mapGlides it takes a view the way the real one was measured to (docs/research/2026-12-21-motion/evidence/live-map.txt,
// 23 Dec 2026): it says at once where it's going, draws it from the next frame on, and sets off from what it has drawn last, so a
// camera moved in the same step is forgotten; only moveCamera is there in one frame. Straight, in 240 ms: that's not Google's curve.
(() => {
  const log = window.__map = { calls: [], lines: 0, markers: 0, maps: [], get live() { return this.maps.filter(m => m.div.isConnected).sort((a, b) => b.items.size - a.items.size)[0]; } }; // the page can hold several maps: the one with the walks on it
  const note = (what, detail = "") => log.calls.push({ t: Math.round(performance.now()), what, detail });
  const num = v => typeof v === "function" ? v() : v;
  class LatLng { constructor(a, b) { if (typeof a === "object") { b = num(a.lng); a = num(a.lat); } this.a = a; this.b = b; } lat() { return this.a; } lng() { return this.b; } toJSON() { return { lat: this.a, lng: this.b }; } equals(o) { return o && o.lat() === this.a && o.lng() === this.b; } }
  const ll = p => p instanceof LatLng ? p : new LatLng(p);
  class LatLngBounds { constructor() { this.s = 90; this.n = -90; this.w = 180; this.e = -180; } toJSON() { return { south: this.s, north: this.n, west: this.w, east: this.e }; } extend(p) { p = ll(p); this.s = Math.min(this.s, p.lat()); this.n = Math.max(this.n, p.lat()); this.w = Math.min(this.w, p.lng()); this.e = Math.max(this.e, p.lng()); return this; } getNorthEast() { return new LatLng(this.n, this.e); } getSouthWest() { return new LatLng(this.s, this.w); } getCenter() { return new LatLng((this.s + this.n) / 2, (this.w + this.e) / 2); } contains(p) { p = ll(p); return p.lat() >= this.s && p.lat() <= this.n && p.lng() >= this.w && p.lng() <= this.e; } isEmpty() { return this.n < this.s; } }
  const world = (p, z) => { const s = 256 * 2 ** z, y = Math.sin(p.lat() * Math.PI / 180); return { x: (p.lng() + 180) / 360 * s, y: (.5 - Math.log((1 + y) / (1 - y)) / (4 * Math.PI)) * s }; };
  const unworld = ({ x, y }, z) => { const s = 256 * 2 ** z; return new LatLng(Math.atan(Math.sinh(Math.PI * (1 - 2 * y / s))) * 180 / Math.PI, x / s * 360 - 180); };
  class Events { constructor() { this.l = {}; } addListener(name, fn) { (this.l[name] ??= new Set()).add(fn); return { remove: () => this.l[name].delete(fn) }; } fire(name, arg) { for (const fn of [...(this.l[name] ?? [])]) fn(arg); } }
  class Map_ extends Events {
    constructor(div, o) { super(); this.div = div; this.z = this.drawnZ = o.zoom; this.c = this.drawn = ll(o.center); this.o = { ...o }; this.items = new Set();
      if (getComputedStyle(div).position === "static") div.style.position = "relative"; div.style.overflow = "hidden"; div.style.isolation = "isolate"; /* as the real one does: nothing of the map's own stands over our buttons */ this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); this.svg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;background:#E8EBE6"; this.panes = {};
      div.append(this.svg); for (const [i, k] of ["mapPane", "overlayLayer", "markerLayer", "overlayMouseTarget", "floatPane"].entries()) { const pane = this.panes[k] = document.createElement("div"); pane.style.cssText = `position:absolute;left:0;top:0;width:100%;z-index:${i + 1}`; div.append(pane); }
      // Google's name and credits, along the bottom edge, built as the real ones are: the name is an inline link in a box of its own, and they come a moment after the first tiles.
      const credit = () => window.__mapNoCredits || div.insertAdjacentHTML("beforeend", `<div class="gm-style" style="position:absolute;inset:0;z-index:9;pointer-events:none"><div style="margin:0 5px;z-index:1000000;position:absolute;left:0;bottom:0"><a href="https://maps.google.com/maps?z=15" style="display:inline;pointer-events:auto"><div style="width:66px;height:26px">Google</div></a></div><div class="gm-style-cc" style="position:absolute;right:0;bottom:0;width:110px;height:14px;font:10px/14px Arial">Map data</div></div>`);
      new ResizeObserver(() => this.draw()).observe(div); // a box of another size is centered anew at once, as by the real one: what's on the map moves by half the change
      // a tap on the bare map (an overlay's own taps stop at preventMapHitsFrom)
      div.addEventListener("click", event => { if (event.target.closest("a")) return; const box = div.getBoundingClientRect(), c = world(this.c, this.z); this.fire("click", { latLng: unworld({ x: c.x + event.clientX - box.x - box.width / 2, y: c.y + event.clientY - box.y - box.height / 2 }, this.z), stop() {} }); });
      log.maps.push(this); setTimeout(() => { this.fire("tilesloaded"); this.fire("idle"); setTimeout(credit, 250); }, 120); }
    getDiv() { return this.div; } getZoom() { return this.z; } getCenter() { return this.c; } getHeading() { return 0; } getTilt() { return 0; } getRenderingType() { return "RASTER"; }
    getBounds() { const r = this.div.getBoundingClientRect(), b = new LatLngBounds(), k = 360 / (256 * 2 ** this.z); return b.extend(new LatLng(this.c.lat() - r.height / 2 * k * .74, this.c.lng() - r.width / 2 * k)).extend(new LatLng(this.c.lat() + r.height / 2 * k * .74, this.c.lng() + r.width / 2 * k)); }
    setOptions(o) { Object.assign(this.o, o); }
    move(z, c, cuts = !window.__mapGlides) { const was = this.z; this.z = z; this.c = ll(c); cancelAnimationFrame(this.frame);
      const { drawnZ, drawn } = this, from = performance.now(), step = () => { const share = cuts ? 1 : Math.min(1, (performance.now() - from) / 240), way = (a, b) => a + (b - a) * share;
        this.drawnZ = way(drawnZ, z); this.drawn = new LatLng(way(drawn.a, this.c.a), way(drawn.b, this.c.b)); this.draw(); if (share < 1) this.frame = requestAnimationFrame(step); };
      if (window.__mapGlides) this.frame = requestAnimationFrame(step); else step();
      if (was !== z) this.fire("zoom_changed"); clearTimeout(this.t); this.t = setTimeout(() => this.fire("idle"), cuts ? 60 : 300); }
    setZoom(z) { note("setZoom", z); this.move(z, this.c); } setCenter(c) { note("setCenter"); this.move(this.z, c); } panTo(c) { note("panTo"); this.move(this.z, c); } panBy(x, y) { note("panBy", `${Math.round(x)},${Math.round(y)}`); const c = world(this.c, this.z); this.move(this.z, unworld({ x: c.x + x, y: c.y + y }, this.z)); }
    moveCamera(o) { note("moveCamera"); this.move(o.zoom ?? this.z, o.center ?? this.c, true); }
    fitBounds(b, p = 0) { note("fitBounds"); const r = this.div.getBoundingClientRect(), pad = typeof p === "number" ? { top: p, left: p, right: p, bottom: p } : p; let z = this.o.maxZoom ?? 20; for (; z > 3; z--) { const a = world(b.getSouthWest(), z), c = world(b.getNorthEast(), z); if (c.x - a.x <= r.width - pad.left - pad.right && a.y - c.y <= r.height - pad.top - pad.bottom) break; } this.move(z, (c => unworld({ x: c.x - (pad.left - pad.right) / 2, y: c.y - (pad.top - pad.bottom) / 2 }, z))(world(b.getCenter(), z))); }
    px(p) { const a = world(ll(p), this.drawnZ), c = world(this.drawn, this.drawnZ), r = this.div.getBoundingClientRect(); return { x: a.x - c.x + r.width / 2, y: a.y - c.y + r.height / 2 }; }
    draw() { for (const item of this.items) item.draw?.(); }
  }
  class Item extends Events { constructor(o = {}) { super(); this.o = { ...o }; if (o.map) this.setMap(o.map); } setMap(m) { if (this.m === m) return; this.m?.items.delete(this); this.gone?.(); this.m = m; if (m) { m.items.add(this); this.made?.(); this.draw?.(); } } getMap() { return this.m; } setOptions(o) { const { map, ...rest } = o; Object.assign(this.o, rest); if (map !== undefined) this.setMap(map); this.draw?.(); } set(k, v) { this.o[k] = v; this.draw?.(); } setVisible(v) { this.o.visible = v; this.draw?.(); } setZIndex(v) { this.o.zIndex = v; } }
  class Polyline extends Item {
    made() { log.lines++; note("line made"); this.el = document.createElementNS("http://www.w3.org/2000/svg", "polyline"); this.el.setAttribute("fill", "none"); this.el.setAttribute("stroke-linecap", "round"); this.el.setAttribute("stroke-linejoin", "round"); this.el.style.pointerEvents = this.o.clickable === false ? "none" : "stroke"; this.el.addEventListener("click", event => { event.stopPropagation(); this.fire("click", { stop() {} }); }); this.m.svg.append(this.el); }
    gone() { if (!this.el) return; note("line removed"); this.el.remove(); this.el = null; }
    setPath(p) { this.o.path = p; this.draw(); } getPath() { return this.o.path; }
    draw() { if (!this.el) return; this.el.setAttribute("points", (this.o.path ?? []).map(p => { const a = this.m.px(p); return `${a.x.toFixed(1)},${a.y.toFixed(1)}`; }).join(" ")); this.el.setAttribute("stroke", this.o.strokeColor ?? "#000"); this.el.setAttribute("stroke-width", this.o.strokeWeight ?? 3); this.el.setAttribute("stroke-opacity", this.o.strokeOpacity ?? 1);
      const [{ icon: dash, repeat } = {}] = this.o.icons ?? []; // a symbol along the line: the dashes of a walk being planned
      if (typeof dash?.path !== "string") return;
      for (const [name, value] of Object.entries({ stroke: dash.strokeColor, "stroke-opacity": dash.strokeOpacity, "stroke-width": dash.strokeWeight, "stroke-linecap": "butt", "stroke-dasharray": `${2 * dash.scale} ${parseFloat(repeat) - 2 * dash.scale}` })) this.el.setAttribute(name, value);
    }
  }
  class Circle extends Item { setCenter() {} setRadius() {} }
  class Marker extends Item {
    made() { log.markers++; note("marker made", this.o.title ?? ""); this.el = document.createElement("img"); this.el.style.cssText = "position:absolute;cursor:pointer"; this.el.addEventListener("click", e => { e.stopPropagation(); this.fire("click", { stop() {} }); }); this.m.panes.markerLayer.append(this.el); }
    gone() { if (!this.el) return; note("marker removed", this.o.title ?? ""); this.el.remove(); this.el = null; }
    setIcon(i) { note("setIcon", this.o.title ?? ""); this.o.icon = i; this.draw(); } setPosition(p) { this.o.position = p; this.draw(); } getPosition() { return ll(this.o.position); } setTitle(t) { this.o.title = t; } setLabel() {} setAnimation() {}
    draw() { if (!this.el) return; const i = this.o.icon ?? {}, at = this.m.px(this.o.position), s = i.scaledSize ?? { width: 26, height: 26 }, a = i.anchor ?? { x: s.width / 2, y: s.height / 2 }; this.el.title = this.o.title ?? ""; if (i.url && this.el.src !== i.url) this.el.src = i.url; this.el.style.left = `${at.x - a.x}px`; this.el.style.top = `${at.y - a.y}px`; this.el.style.width = `${s.width}px`; this.el.style.height = `${s.height}px`; this.el.style.zIndex = this.o.zIndex ?? 1; this.el.style.display = this.o.visible === false ? "none" : ""; }
  }
  class OverlayView extends Events { setMap(m) { if (this.m) { this.m.items.delete(this); this.onRemove?.(); } this.m = m; if (m) { m.items.add(this); this.onAdd?.(); this.draw?.(); } } getMap() { return this.m; } getPanes() { return this.m?.panes; } getProjection() { return this.m && { fromLatLngToDivPixel: p => this.m.px(p), fromLatLngToContainerPixel: p => this.m.px(p) }; } static preventMapHitsFrom(el) { for (const type of ["click", "dblclick"]) el.addEventListener(type, event => event.stopPropagation()); } static preventMapHitsAndGesturesFrom(el) { OverlayView.preventMapHitsFrom(el); } }
  class Size { constructor(w, h) { this.width = w; this.height = h; } } class Point { constructor(x, y) { this.x = x; this.y = y; } }
  class TransitLayer extends Item {}
  const event = { addListener: (o, n, f) => o.addListener(n, f), addListenerOnce: (o, n, f) => { const l = o.addListener(n, a => { l.remove(); f(a); }); return l; }, removeListener: l => l?.remove(), trigger: (o, n, a) => o.fire(n, a), clearInstanceListeners: o => { o.l = {}; } };
  const maps = { Map: Map_, Polyline, Marker, OverlayView, Circle, LatLng, LatLngBounds, Size, Point, TransitLayer, event, SymbolPath: { CIRCLE: 0 }, RenderingType: { VECTOR: "VECTOR", RASTER: "RASTER" }, async importLibrary(name) { return name === "places" || name === "routes" ? window.__mockLibraries[name] : maps; } };
  window.google = { maps };
  window.routableGoogleMapsReady?.();
})();
