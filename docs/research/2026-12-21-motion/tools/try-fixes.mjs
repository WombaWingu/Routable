// The small mends of phase 0 (and the carry of M1), tried on the running app. The app's script is edited on its way to the
// test browser, so no app file changes. Each is measured as the app is, then mended: painted frames, real taps.
// Needs `npm run dev`, whose script is readable, in both modes (see README).
// Usage: node try-fixes.mjs [mock app] [live-mode app with a made-up key] [folder for film strips]
// Once the mends are built in, its edits find nothing to change: AS_IS=1 node try-fixes.mjs … then measures the app as it is, to compare with the mended lines
import { atNoon, launch, openPage, film, strip, standInForGoogle } from "./motion-recorder.mjs";
import { COMPLETIONS, SHARED } from "./seed.mjs";

// Where the card will rest: its place less its own running shift. Both maps ask for its place, and would get the moving one.
const RESTS = `((el)=>el?.getBoundingClientRect().top - new DOMMatrix(getComputedStyle(el).transform).m42)`;
// An opening only leaves a mark. The page is put in its place in the same frame, before the name is measured and before anything is painted;
// scrollTop is for wide screens, where the panel scrolls and not the page
const OPENS = `markSheet(); listPlace.opened = {};`;
const NO_LATE_SCROLL = [[/\} else requestAnimationFrame\(\(\)=>requestAnimationFrame\(collapseSheet\)\);/, `} else { ${OPENS} }`],
  // the other changes of page worked out the new page's place from the one still showing: a suggestion and a friend's link (710, 787), back from
  // directions (1508), All walks with no place to go back to (1569), a walk deleted (1640), the editor (1752) and out of it (1832, 1946, 2207).
  // And nothing put a walk that comes back after a reload (1324) in its place
  [/(setView\("detail"\);\s*)collapseSheet\(\);/, `$1${OPENS}`, 2], [/(setDirFocus\(null\);\s*)collapseSheet\(\);/, `$1${OPENS}`],
  [/setSelectedWalkId\(saved\.walkId\);\s*setView\("detail"\);/, `$& ${OPENS}`],
  [/if \(!place\) return collapseSheet\(\);/, `if (!place) { ${OPENS} return; }`], [/collapseSheet\(\);(?=\s*(?:setDoneNote|refreshLobbies)\()/, OPENS, 2],
  [/(setView\("edit"\);\s*setSelected\(null\);\s*)collapseSheet\(\);/, `$1${OPENS}`], [/(setView\(editFrom === "edit" \? "detail" : editFrom\);\s*)collapseSheet\(\);/, `$1markSheet(); listPlace.opened = changed ? {} : listPlace.edited;`],
  [/setEditFrom\(view === "edit" \? editFrom : view\);/, `$& listPlace.edited = { y: window.scrollY, top: sheet.current?.scrollTop };`], // Cancel goes back to exactly where Modify was tapped. After a change it goes to the top of the page: its Undo lies on the map, and the card would cover it
  [/(setView\("detail"\);\s*setDraftPlaces\(\[\]\);\s*setEditHistory\(\[\]\);\s*)collapseSheet\(\);/, `$1${OPENS}`]];
const placed = travel => [/(\(0, [^\n]*\["useLayoutEffect"\]\))(\(\{\s*"Planner\.useLayoutEffect": \(\)=>\{\s*const from = titleFrom\.current)/, `$1(()=>{ const at = listPlace.opened; if (!at) return; listPlace.opened = null;
        const old = Math.max(0, sheetTopBefore.current ?? 0); scrollSheetTo(at.y ?? peekY(), true); sheet.current.scrollTop = at.top ?? 0; sheetTopBefore.current = sheetTopLast.current = null; ${travel}
        if (navigator.userActivation?.hasBeenActive) requestAnimationFrame(()=>document.querySelector("#walk-title")?.focus({ preventScroll: true })); });
    $1$2`];
// page.jsx 1240: on a walk's page a new height moves nothing. It replayed the difference from wherever the page was scrolled some time ago
// 1238, 1245: and it took a card still on its way for one at rest, so a second journey began with a jump
// 111-132: and that replay hid a flaw in `scrollSheetTo`: it took the end of an earlier scroll for its own, and could come to rest with the card up
const STEADY = [[/sheetTopLast\.current = top;/, `sheetTopLast.current = walkPhase ? top : null;`],
  [/const top = el\.getBoundingClientRect\(\)\.top;(\s*const before = sheetTopBefore\.current \?\? )sheetTopLast\.current;/, `const top = ${RESTS}(el), moving = el.getBoundingClientRect().top - top;$1(sheetTopLast.current == null ? null : sheetTopLast.current + moving);`],
  [/const move = el\.animate\(/, `for (const a of el.getAnimations()) a.cancel(); $&`],
  [/const move = \+\+sheetMove;/, `const move = ++sheetMove, start = window.scrollY;`], [/const land = \(\)=>\{/, `const land = (event)=>{ if (event && window.scrollY === start) return;`]];

/** Each mend: [what to find, what to put there, how many there are if not one]. The count must be exact. */
export const FIXES = {
  // M1a · page.jsx 1533, 1553: put the page in its place before measuring, and forget the list's own scrolled top, or the card flies in from there
  place: [...NO_LATE_SCROLL, ...STEADY, placed("")],
  // M1b · the same, and the card travels from the top edge you can see, in the name's own time and curve. Both maps frame for where it will rest.
  // On its way it is no resting place for the page: Safari would snap to where it is drawn, and take the page along (evidence/safari-by-hand.txt)
  carry: [...NO_LATE_SCROLL, ...STEADY, placed(`const rests = ${RESTS}(sheet.current), shift = rests < 0 ? 0 : old - rests; // a top edge above the screen has no way to show: back to where you were, at once
        if (shift && document.documentElement.dataset.motion !== "reduce" && !matchMedia("(prefers-reduced-motion: reduce)").matches) sheet.current.animate([{ transform: \`translateY(\${shift}px)\`, scrollSnapAlign: "none" }, { transform: "none", scrollSnapAlign: "none" }], { duration: 340, easing: "cubic-bezier(0.32, 0.72, 0, 1)" });`),
    [/(px\) scale\(\$\{scale\}\)`[\s\S]{0,400}?duration: )[^\n]*\["DUR"\]\.moderate/, `$1340`],
    [/document\.querySelector\("\.bottom-sheet"\)\?\.getBoundingClientRect\(\)\.top \?\? box\.bottom/, `(document.querySelector(".bottom-sheet") ? ${RESTS}(document.querySelector(".bottom-sheet")) : box.bottom)`],
    [/\.map\(\(el\)=>el\?\.getBoundingClientRect\(\)\.top\)\.filter\(\(top\)=>top != null\)/, `.filter(Boolean).map(${RESTS})`],
    // page.jsx 1571: turned back half-way, the list is simply there and doesn't finish the card's journey
    [/scrollSheetTo\(place\.y, true\);/, `$& for (const a of sheet.current?.getAnimations() ?? []) a.cancel();`]],
  steady: STEADY,
  // M21 · page.jsx 200, 1180: the card is folded or unfolded for a new stretch or stop while rendering, not by an effect one render later
  start: [[/setSheetPeek\(walkPhase === "walking"\);/, ``],
    [/const \[sheetPeek, setSheetPeek\] = ([^\n]*\["useState"\]\))\(false\);/, `$& const [foldedFor, setFoldedFor] = $1(null);`],
    [/const walkPhase = [^;]+;/, `$& const stage = \`\${walkPhase}:\${step}\`; if (foldedFor !== stage) { setFoldedFor(stage); setSheetPeek(walkPhase === "walking"); }`],
    // … and 1234: the map takes the walking card's height at once. Until then it used the whole page's, and had none itself
    [/if \(walkPhase\) window\.scrollTo\(0, 0\);/, `if (walkPhase) window.scrollTo(0, 0); if (walkPhase === "walking") el.parentElement.style.setProperty("--sheet-h", \`\${el.offsetHeight}px\`);`]],
  // M1 · page.jsx 2330: the app puts every page back itself: the list (backToList), a walk under its editor (`edited`), whatever lies under a place's
  // card (`from`, in close). The browser remembers a place for each too, often one the page never rested at, and scrolls there last, on top of the app
  back: [[/window\.addEventListener\("popstate", onPop\);/, `window.history.scrollRestoration = "manual"; $&`]],
  // M2 · place-profile.jsx: it leaves the way photo-viewer.jsx does: play the exit, then close. Safari on the iPhone runs no exit after close().
  // page.jsx 2445, 2535: a stop opened from the walk's list took the page up to the map. It's put back at that stop as the card starts to leave;
  // the browser did it too, but only once the card was gone, and Chromium then slipped to the nearest resting place
  // On its way out it is no layer any more (layers.js 16), so a second, quick Back leads to the list as it does today, and there it goes with its walk (1567)
  close: [[/dialog\.current\.close\(\);/, `leave();`, 4], [/("PlaceProfile\.useLayer": \(\)=>)dialog\.current\?\.close\(\)(\s*\}\["PlaceProfile\.useLayer"\])\)/, `$1leave()$2, !leaving)`],
    [/(const \[showHours, setShowHours\] = ([^\n]*\["useState"\]\))\(false\);)/, `$1 const [leaving, setLeaving] = $2(false);`],
    [/function useLayer\(close\) \{/, `function useLayer(close, open = true) {`], [/("useLayer\.useEffect": \(\)=>\{\s*)const layer = \{/, `$1if (!open) return; const layer = {`],
    [/(layer\s*\}\["useLayer\.useEffect"\]\)\)\s*\}\)\["useLayer\.useEffect"\];\s*\}\s*\}\["useLayer\.useEffect"\], \[)\]\)/, `$1open])`],
    [/const place = listPlace\.current;\s*changeRoute\(null\);\s*setView\("list"\);/, `$& setPlaceProfile(null);`],
    [/(className: "place-profile",\s*"aria-labelledby": "place-profile-name",)/, `$1 onSubmit: stay, onCancel: stay,`],
    [/function PlaceProfile\(\{ placeId,/, `function PlaceProfile({ onLeave, placeId,`],
    [/(return [^\n]*\("dialog", \{\s*ref: dialog,\s*className: "place-profile")/, `function leave() { const card = dialog.current; if (!card?.open || card.classList.contains("is-leaving")) return; card.classList.add("is-leaving"); setLeaving(true); onLeave?.(); Promise.allSettled(card.getAnimations().map((a)=>a.finished)).then(()=>card.close()); }
    const stay = (event)=>{ event.preventDefault(); leave(); };
    $1`],
    [/onSelectStop: \(index\)=>\{\s*selectStop\(index\);\s*collapseSheet\(\);/, `onSelectStop: (index)=>{ const from = window.scrollY; selectStop(index); setPlaceProfile((card)=>card && ({ ...card, from })); scrollSheetTo(peekY());`], // only the page: a wide screen's panel stays at that stop
    [/leave\(\);(\s*)onOpenWalk\?\.\(item\.id\);/, `onOpenWalk?.(item.id);$1leave();`], // as its neighbours do: first what was chosen, so it starts from the page as you see it
    [/(openPlace\(place\.placeId, \{[^}]*\}\);)(\s*setSearchedPlace\()/, `const from = window.scrollY; $1 setPlaceProfile((card)=>card && ({ ...card, from }));$2`],
    [/onClose: closePlace,/, `$& onLeave: ()=>{ if (placeProfile.from != null) scrollSheetTo(placeProfile.from, true); },`]],
  // M3 · google-boston-map.jsx 780, 834: the same walks on the same paths were framed already, so a heart, a finished walk or a theme only recolours.
  // The view to come back to is where the map last came to rest with the list on it: not a walk's directions, nor a list that a link left before it settled
  still: [[/const lastPalette = ([^\n]*)\["useRef"\]\)\(palette\);/, `$&\n    const framed = $1["useRef"])([]), putBack = $1["useRef"])(false), listShown = !activeWalkId && !directions;
      $1["useEffect"])(()=>{ if (!context || !listShown) return; const { map } = context; const idle = map.addListener("idle", ()=>{ browseView.current = { center: map.getCenter().toJSON(), zoom: map.getZoom() }; }); return ()=>idle.remove(); }, [context, listShown]);`],
    [/if \(recolorOnly\) \{/, `const last = framed.current, same = wasActive === activeWalkId && walks.length === last.length && walks.every((item, i)=>item.id === last[i].id && item.path === last[i].path && item.paths === last[i].paths); framed.current = walks; if (recolorOnly || same) {`],
    [/if \(enteringWalk && !recolorOnly\) \{[\s\S]*?\} : null;\s*\}/, ``],
    // … and 444: a view that was put back stays, until the list shows other walks. The new height threw it away
    [/else fitWalks\(context, walksRef\.current\);/, `else if (!putBack.current) fitWalks(context, walksRef.current);`],
    [/(map\.setZoom\(browseView\.current\.zoom\);\s*)browseView\.current = null;(\s*\} else \{\s*)(fitWalks\(context, walks\);)/, `$1putBack.current = true;$2putBack.current = false; if (listShown && walks.length) browseView.current = null; $3`]],
  // M1 · page.jsx 1524: the walk's name has the focus after every opening, not only from Me and the Feed. But not after a link or a reload:
  // nobody has touched the page yet, and the name would show the keyboard's ring
  // … and 724: chosen inside the place card, it can't have it while the card is still open, and nothing had it afterwards
  focus: [[/if \(showProfile \|\| showFeed\) requestAnimationFrame\(/, `if (navigator.userActivation?.hasBeenActive) requestAnimationFrame(`],
    [/setPlaceProfile\(null\);(?=\s*setSearchedPlace\(null\);)/, `$& requestAnimationFrame(()=>{ if (document.activeElement === document.body) (document.querySelector("#walk-title") ?? sheet.current)?.focus({ preventScroll: true }); });`]],
  // M5 · page.jsx 1191–1213: a card on its way is taken over where it is, and the flick is what the finger did in its last 80 ms
  grab: [[/const startY = event\.clientY, startT = performance\.now\(\), peek = sheetPeek;/, `const startY = event.clientY, peek = sheetPeek, held = new DOMMatrix(getComputedStyle(el).transform).m42, trail = [[performance.now(), startY]];
        for (const a of el.getAnimations()) a.cancel(); if (held) el.style.transform = \`translateY(\${held}px)\`;`],
    [/const shift = \(d\)=>[^\n]+/, `const shift = (d)=>{ const at = held + d; return peek ? d < 0 ? held + Math.max(-24, d * 0.2) : at > 0 ? at * 0.2 : at : at < 0 ? Math.max(-24, at * 0.2) : at; };`],
    [/dy = e\.clientY - startY;(\s*if \(!moved && Math\.abs\(dy\) < 6\) return;)/, `dy = e.clientY - startY; trail.push([performance.now(), e.clientY]); while (trail.length > 2 && trail[0][0] < performance.now() - 80) trail.shift();$1`],
    [/if \(!moved\) return; \/\/ a tap: the handle's own click toggles/, `if (!moved) { el.style.transform = ""; if (held) el.animate([{ transform: \`translateY(\${held}px)\` }, { transform: "none" }], { duration: 200, easing: "cubic-bezier(0.32, 0.72, 0, 1)" }); return; }`],
    [/const velocity = dy \/ Math\.max\(1, performance\.now\(\) - startT\);/, `const velocity = (e.clientY - trail[0][1]) / Math.max(1, performance.now() - trail[0][0]);`]],
};
/** The styles that go with them. In styles.css: `.is-leaving` joins the `:not([open])` rules, and the shadows go on line 1632. */
export const STYLES = {
  close: `.place-profile[open].is-leaving { opacity: 0; transform: scale(.97); transition: opacity var(--dur-exit) ease, transform var(--dur-exit) var(--ease-out); }
    .place-profile[open].is-leaving::backdrop { background-color: transparent; transition: background-color var(--dur-exit) ease; }
    @media (max-width: 600px) { .place-profile[open].is-leaving, .place-profile[open].is-leaving::backdrop { transition-duration: var(--dur-base); } .place-profile[open].is-leaving { opacity: 1; transform: translateY(100%); } }
    @media (prefers-reduced-motion: reduce) { .place-profile[open].is-leaving { opacity: 0; transform: none; transition-duration: var(--dur-exit); } }`,
  // a short card on its way down from where a tall one stood: more of itself below it, not bare ground. `grab` needs it too: caught early, it hangs there
  start: `@media (max-width: 899px) { .app[data-walk] .bottom-sheet { box-shadow: 0 120px var(--paper), 0 240px var(--paper), 0 360px var(--paper), 0 480px var(--paper), 0 -6px 24px rgb(40 34 32 / .15); } }`,
};
/** Applies mends to one script and keeps count in `hits`: 0 when each was found as often as it should be. */
export function mendScript(text, ids, hits) {
  if (!/function dragWalkSheet|"place-profile-name"/.test(text)) return text; // the planner; the maps and the place card
  for (const id of ids) for (const [find, put, times = 1] of FIXES[id]) {
    const key = `${id}: ${String(find).slice(0, 60)}`, every = new RegExp(find.source, "g");
    hits[key] = (hits[key] ?? -times) + (text.match(every)?.length ?? 0); text = text.replace(every, put);
  }
  return text;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , mock = "http://localhost:3037", live = "http://localhost:3038", dir] = process.argv, browser = await launch(), WALK = "/?walk=esplanade-sunset-loop";
  const ALL = "carry+back+focus+close+still+start+grab"; // several at once: joined with +
  const open = async (fix, url, { google = false, less = false, watch = null, without = null, ...options } = {}) => { const ids = fix?.split("+") ?? [], styles = ids.map(id => STYLES[id] ?? "").join("\n");
    const { page, context, refused } = await openPage(browser, { base: google ? live : mock, context: { deviceScaleFactor: 1.5, ...options }, setup: async page => {
      if (google) await standInForGoogle(page); await atNoon(page);
      if (without) await page.route(/\/routes\.json/, async route => { const answer = await route.fetch(); await route.fulfill({ response: answer, body: (await answer.text()).replace(new RegExp(`("name":\\s*"[^"]*${without}[^"]*"(?:(?!"name")[\\s\\S])*?"placeId":\\s*)"[^"]*"`, "g"), "$1null") }); });
      await page.addInitScript(([c, less]) => { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions: c, ranking: [] })); if (less) localStorage.setItem("routable.motion.v1", "reduce"); }, [COMPLETIONS, less]);
      if (watch) await page.addInitScript(see => { const look = eval(see), t0 = performance.now(); window.__seen = []; const step = () => { if (document.querySelector(".bottom-sheet")) window.__seen.push([Math.round(performance.now() - t0), look()]); requestAnimationFrame(step); }; requestAnimationFrame(step); }, `(${watch})`);
    } }), hits = {};
    page.setDefaultTimeout(8000); page.on("pageerror", error => console.log("  PAGE ERROR", error.message.slice(0, 160)));
    if (fix) await page.route(/\/_next\/static\/chunks\/.*\.js/, async route => { const answer = await route.fetch(); await route.fulfill({ response: answer, body: mendScript(await answer.text(), ids, hits) }); });
    if (styles) await page.route(/\.css(\?|$)/, async route => { const answer = await route.fetch(); await route.fulfill({ response: answer, body: `${await answer.text()}\n${styles}` }); });
    await page.goto(url); await page.locator(".opening").waitFor({ state: "hidden" }).catch(() => {});
    await page.addStyleTag({ content: ".api-monitor{display:none!important}" }); await page.waitForTimeout(google ? 2500 : 1200);
    const bad = Object.entries(hits).filter(([, n]) => n); if (fix && (bad.length || !Object.keys(hits).length)) throw new Error(`a mend wasn't found as often as it should be: ${JSON.stringify(bad)}`);
    if (refused.length) console.log(`  refused ${refused.length} requests to Google`);
    return { page, context };
  };
  /** What `see` returns on every painted frame: read after the frame's own layout and observers have run, as an eye would. `early` reads as the frame begins: reading later makes Chromium cut a smooth scroll short. */
  const painted = async (page, see, action, ms = 900, early = false) => {
    await page.evaluate(([see, ms, early]) => { const look = eval(see), t0 = performance.now(); window.__seen = [];
      const read = () => { window.__seen.push([Math.round(performance.now() - t0), look()]); if (performance.now() - t0 < ms) requestAnimationFrame(step); };
      const step = () => { if (early) return read(); const after = new MessageChannel(); after.port1.onmessage = read; after.port2.postMessage(0); };
      requestAnimationFrame(step); }, [`(${see})`, ms, early]);
    await action(); await page.waitForTimeout(ms + 100); return page.evaluate(() => window.__seen);
  };
  const runs = list => list.filter((v, i) => v !== list[i - 1]), button = (page, name) => page.getByRole("button", { name });
  const both = async (title, ids, run) => { if (process.env.ONLY && !new RegExp(process.env.ONLY).test(title)) return; console.log(`\n## ${title}`); for (const [id, line] of await Promise.all((process.env.AS_IS ? [null] : [null, ...ids]).map(async id => [id, await run(id)]))) console.log(`  ${(id === ALL ? "all" : id ?? (process.env.AS_IS ? "as is" : "today")).padEnd(6)} ${line}`); };
  const toCard = (page, nth) => page.evaluate(n => { const c = document.querySelectorAll(".route-card")[n].getBoundingClientRect(); scrollBy(0, c.top - 330); }, nth).then(() => page.waitForTimeout(600));
  const cardTop = `() => Math.round(document.querySelector(".bottom-sheet").getBoundingClientRect().top)`, restsAt = page => page.evaluate(`(${cardTop})()`);
  const handleAt = page => page.evaluate(() => { const b = document.querySelector(".sheet-handle").getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
  const picture = async (page, name, title, action, times) => { const shots = await film(page, action, 900); await strip(browser, shots, times, `${dir}/${name}.jpg`, { title, width: 200 }); };

  for (const nth of [1, 4, 35, 53]) await both(`Opening walk ${nth + 1} of 54: the top of its name, frame by frame (above 0 is off the screen)`, ["place", "carry"], async fix => {
    const { page, context } = await open(fix, "/"); await toCard(page, nth);
    const seen = (await painted(page, `() => { const t = document.querySelector("#walk-title")?.getBoundingClientRect(); return t ? Math.round(t.top) : null; }`, () => page.locator(".route-card").nth(nth).click())).filter(([, v]) => v !== null);
    await context.close(); const end = seen.at(-1)[1], last = seen.filter(([, v]) => v !== end).at(-1)?.[0] ?? seen[0][0];
    return `${runs(seen.map(r => r[1])).slice(0, 12).join(" ")} …; still after ${last - seen[0][0]} ms`; });
  const WIDE = { viewport: { width: 1180, height: 760 }, isMobile: false, hasTouch: false }, nameAt = `() => { const t = document.querySelector("#walk-title")?.getBoundingClientRect(); return t?.height ? Math.round(t.top) : null; }`;
  await both("Opening walk 20 on a wide screen, beside the map: the top of its name, and how far its panel is scrolled in the end", ["carry"], async fix => {
    const { page, context } = await open(fix, "/", WIDE), card = page.locator(".route-card").nth(19); await card.evaluate(c => c.scrollIntoView({ block: "center" })); await page.waitForTimeout(500);
    const seen = (await painted(page, nameAt, () => card.click())).filter(([, v]) => v !== null), end = await page.evaluate(() => Math.round(document.querySelector(".bottom-sheet").scrollTop)); await context.close(); return `${runs(seen.map(r => r[1])).join(" ")}; scrolled ${end}`; });
  const cardAt = `() => document.querySelector("#walk-title")?.getBoundingClientRect().height ? (${cardTop})() : null`, shown = seen => runs(seen.filter(([, v]) => v !== null).map(r => r[1])).join(" ");
  for (const [where, tab, rows] of [["Me", /^Me$/, ".feed-list li button"], ["the Feed", /^Feed/, ".routable-picks button"]]) await both(`Opening a walk from ${where}: the top of its card, and how far the page is scrolled in the end`, ["carry"], async fix => {
    const { page, context } = await open(fix, "/"); await page.locator(".bottom-nav button", { hasText: tab }).click(); await page.waitForTimeout(700); const row = page.locator(rows).first(); await row.evaluate(r => r.scrollIntoView({ block: "center" })); await page.waitForTimeout(600);
    const from = await page.evaluate(() => Math.round(scrollY)), seen = await painted(page, cardAt, () => row.click(), 1100), end = await page.evaluate(() => Math.round(scrollY)); await context.close(); return `the page was scrolled ${from}; ${shown(seen)}; scrolled ${end}`; });
  await both("A walk's link opened: the top of its card from the first frame on (part of it is still under the opening)", ["carry"], async fix => {
    const { page, context } = await open(fix, WALK, { watch: cardAt }); const seen = await page.evaluate(() => window.__seen); await context.close(); return shown(seen); });
  for (const [whose, options] of [["the phone's setting", { reducedMotion: "reduce" }], ["the app's own", { less: true }]]) await both(`Opening walk 5 with less motion, ${whose}: the top of its card`, ["carry"], async fix => {
    const { page, context } = await open(fix, "/", options); await toCard(page, 4); const seen = await painted(page, cardAt, () => page.locator(".route-card").nth(4).click()); await context.close(); return shown(seen); });
  await both("Four more ways to a walk's page: the top of its card in the end, of its name (above 0 is off the screen), what has the focus, and is there a ring", ["place", "carry"], async fix => { const said = [];
    for (const [how, url, act] of [["a suggestion near you", "/", async page => { await button(page, "Near me").click(); const first = page.locator(".start-here ul button").first(); await first.evaluate(b => b.scrollIntoView({ block: "center" })); await page.waitForTimeout(600); await first.click(); }],
      ["a friend's link", "/", async page => { await page.route(/walk_share_by_link/, route => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: route.request().method() === "OPTIONS" ? "" : JSON.stringify([SHARED]) })); await page.goto(`${new URL(page.url()).origin}/?share=${SHARED.id}`); await page.waitForTimeout(2500); }],
      ["a reload on the way", WALK, async page => { await button(page, "Start walk").click(); await page.waitForTimeout(900); await page.goto(`${new URL(page.url()).origin}/`); await page.waitForTimeout(2500); }],
      ["its directions, and back", WALK, async page => { await page.getByRole("button", { name: /^Get directions/ }).first().click(); await page.waitForTimeout(1200); await page.locator(".back-link").first().click(); }]]) {
      const { page, context } = await open(fix, url, { geolocation: { latitude: 42.3601, longitude: -71.0589 }, permissions: ["geolocation"] }); await act(page); await page.waitForTimeout(1500);
      said.push(`${how}: ${await page.evaluate(() => { const el = document.activeElement, top = s => Math.round(document.querySelector(s)?.getBoundingClientRect().top ?? NaN); return `${top(".bottom-sheet")}, ${top("#walk-title")}, ${el === document.body ? "nothing" : `${el.id || el.className}, ring ${getComputedStyle(el).outlineStyle}`}`; })}`); await context.close(); }
    return said.join("; "); });
  // By a tap at a point: the tool's own tap() scrolls first, and a fault may hide behind that
  const tapAt = async (page, what) => { const b = await what.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); }, cancel = page => page.locator("#sheet .plan-bar").getByRole("button", { name: "Cancel" });
  const found = async page => { await page.locator("input[type=search]").first().fill("Old North Church"); await page.waitForTimeout(1000); await tapAt(page, page.locator("button", { hasText: /^Old North Church/ }).first()); await page.locator("dialog.place-profile[open]").waitFor(); await page.waitForTimeout(900); };
  const says = async (page, act) => `${runs((await painted(page, cardTop, act, 1200)).map(r => r[1])).join(" ")} (scrolled ${await page.evaluate(() => Math.round(scrollY))})`;
  for (const [what, ...steps] of [["", "X"], ["Add to walk", "Add to walk", "Cancel"], ["Add to walk", "Add to walk", "Back"], ["Directions", "Directions", "their own Back"], ["Directions", "Directions", "Back"]])
    await both(`A place found by its name, then ${steps.join(", then ")}: the top of the sheet, frame by frame. The list, the editor and the directions all rest at 334; at 600 the list is folded to its bar`, [ALL], async fix => {
      const { page, context } = await open(fix, "/"), said = []; await found(page);
      for (const step of steps) said.push(`${step}: ${await says(page, () => step === "X" ? tapAt(page, page.locator(".place-close")) : step === "Back" ? page.goBack() : step === "Cancel" ? tapAt(page, cancel(page)) : step === "their own Back" ? tapAt(page, page.locator(".back-link").first()) : tapAt(page, page.locator(".place-actions button", { hasText: what })))}`);
      await context.close(); return said.join("; "); });
  // Its message lies on the map: is Undo there, or is the card on top of it?
  const undo = page => page.evaluate(() => { const b = document.querySelector(".arrival-toast button"), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) ? "yes" : "NO"; });
  for (const edit of [false, true]) await both(`A walk read down to its stops, Modify, ${edit ? "a stop taken out, " : ""}Cancel: the top of the sheet, frame by frame${edit ? ", and can Undo be tapped" : ""}`, [ALL], async fix => {
    const { page, context } = await open(fix, WALK), said = []; await page.evaluate(() => scrollTo({ top: 900, behavior: "instant" })); await page.waitForTimeout(800); said.push(`Modify: ${await says(page, () => tapAt(page, button(page, "Modify")))}`);
    if (edit) { await button(page, "Remove Public Garden").click(); await page.waitForTimeout(700); }
    said.push(`Cancel: ${await says(page, () => tapAt(page, cancel(page)))}`, ...(edit ? [await undo(page)] : [])); await context.close(); return said.join("; "); });
  await both("A walk of your own, deleted from far down its page: the top of the sheet, frame by frame, and what has the focus", [ALL], async fix => {
    const own = { ...SHARED, id: "custom:made-up", area: "Your walk", category: "Custom walk", symbol: "route", description: "", path: SHARED.stops.map(stop => stop.point), outingId: null }, { page, context } = await open(fix, "/"), gone = page.locator("button", { hasText: /^Delete/ });
    await page.addInitScript(([c, own]) => localStorage.setItem("routable-profile", JSON.stringify({ completions: c, ranking: [], customWalks: [own] })), [COMPLETIONS, own]); await page.goto(`${new URL(page.url()).origin}/?walk=${own.id}`); await page.waitForTimeout(2500);
    await gone.first().evaluate(b => b.scrollIntoView({ block: "center" })); await page.waitForTimeout(700); await tapAt(page, gone.first()); await page.waitForTimeout(500);
    const seen = await says(page, () => tapAt(page, gone.last())), focus = await page.evaluate(() => document.activeElement === document.body ? "nothing" : document.activeElement.id); await context.close(); return `${seen}; ${focus}`; });
  await both("Walk 36 opened and, 60 ms after it shows, Back, both by script: where its card in the list is (it was at 330)", ["carry"], async fix => {
    const { page, context } = await open(fix, "/"); await toCard(page, 35);
    const seen = await painted(page, `() => { const c = document.querySelectorAll(".route-card")[35]?.getBoundingClientRect(); return c?.height ? Math.round(c.top) : null; }`, () => page.evaluate(async () => { document.querySelectorAll(".route-card")[35].click(); while (!document.querySelector("#walk-title")) await new Promise(requestAnimationFrame); setTimeout(() => history.back(), 60); }), 1100);
    await context.close(); return runs(seen.slice(seen.findIndex(r => r[1] === null)).filter(([, v]) => v !== null).map(r => r[1])).join(" "); });
  // Taps, not clicks made by script: after those the browser is quicker than the app, and the fault doesn't show
  await both("Back on the list after walk 5, 10 and 36: how far down it was, and is", ["back"], async fix => { const said = [];
    for (const [how, leave] of [["All walks", page => page.locator(".back-link").first().tap()], ["Back", page => page.goBack()]]) { const at = [];
      for (const nth of [4, 9, 35]) { const { page, context } = await open(fix, "/"), down = () => page.evaluate(() => Math.round(scrollY)); await toCard(page, nth); const was = await down();
        await page.locator(".route-card").nth(nth).tap(); await page.waitForTimeout(1200); await leave(page); await page.waitForTimeout(1200); at.push(`${was} → ${await down()}`); await context.close(); }
      said.push(`${how}: ${at.join(", ")}`); }
    return said.join("; "); });
  await both("The same with All walks on a wide screen, where the panel scrolls: walk 20", ["back"], async fix => {
    const { page, context } = await open(fix, "/", WIDE), card = page.locator(".route-card").nth(19), down = () => page.evaluate(() => Math.round(document.querySelector(".bottom-sheet").scrollTop)); await card.evaluate(c => c.scrollIntoView({ block: "center" })); await page.waitForTimeout(500);
    const was = await down(); await card.click(); await page.waitForTimeout(1200); await page.locator(".back-link").first().click(); await page.waitForTimeout(1200); const now = await down(); await context.close(); return `${was} → ${now}`; });
  for (const [how, url] of [["the list", "/"], ["a link", WALK]]) await both(`A walk opened from ${how}, scrolled down to a leg's Options, and Options tapped: the top of that button (760 is off the screen)`, ["steady"], async fix => {
    const { page, context } = await open(fix, url); if (url === "/") { await page.locator(".route-card").first().click(); await page.waitForTimeout(1300); }
    const options = page.getByRole("button", { name: /^Options/ }).first(); await options.evaluate(o => { window.__tapped = o; scrollBy(0, o.getBoundingClientRect().top - 420); }); await page.waitForTimeout(800);
    const b = await options.boundingBox(), seen = await painted(page, `() => Math.round(window.__tapped.getBoundingClientRect().top)`, () => page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2), 700); await context.close(); return runs(seen.map(r => r[1])).join(" "); });
  await both("A walk opened from the list, Modify, a stop taken out, Cancel: the top of the card as each frame begins (0 is the top of the screen), and can Undo in the message be tapped", ["steady"], async fix => {
    const { page, context } = await open(fix, "/"); await page.locator('.route-card[data-walk="esplanade-sunset-loop"]').first().click(); await page.waitForTimeout(1200); await button(page, "Modify").click(); await page.waitForTimeout(1200); await button(page, "Remove Public Garden").click(); await page.waitForTimeout(700);
    const seen = await painted(page, cardTop, () => page.locator("#sheet .plan-bar").getByRole("button", { name: "Cancel" }).click(), 1200, true), there = await undo(page);
    await context.close(); return `${runs(seen.map(r => r[1])).join(" ")}; ${there}`; });
  await both("Opening walk 36 on the live map (Google replaced): every framing, as map height, room kept at the bottom, zoom", ["place", "carry"], async fix => {
    const { page, context } = await open(fix, "/", { google: true }); await toCard(page, 35);
    await page.evaluate(() => { const map = google.maps.Map.prototype, was = map.fitBounds; window.__fits = []; map.fitBounds = function (b, pad) { was.call(this, b, pad); window.__fits.push(`${this.div.clientHeight} ${pad.bottom} z${this.z}`); }; });
    await page.locator(".route-card").nth(35).click(); await page.waitForTimeout(1600); const fits = await page.evaluate(() => window.__fits); await context.close(); return fits.join(" → "); });

  await both("Opening walk 5, with a tap and with Enter: what has the focus, and is there a ring", ["focus"], async fix => { const said = [];
    for (const how of ["tap", "Enter"]) { const { page, context } = await open(fix, "/"), card = page.locator(".route-card").nth(4); await toCard(page, 4);
      if (how === "tap") await card.click(); else { await card.focus(); await page.keyboard.press("Enter"); } await page.waitForTimeout(900);
      said.push(`${how}: ${await page.evaluate(() => { const el = document.activeElement; return el === document.body ? "nothing" : `${el.id || el.className}, ring ${getComputedStyle(el).outlineStyle}`; })}`); await context.close(); }
    return said.join("; "); });
  await both("The camera on the live map (Google replaced): what is asked of it, and the zoom after", ["still", ALL], async fix => {
    const { page, context } = await open(fix, "/", { google: true }), said = [], heart = page.locator(".heart-button").first(); await toCard(page, 4);
    await page.evaluate(() => { const map = google.maps.Map.prototype; window.__asked = []; for (const name of ["fitBounds", "setZoom", "setCenter", "panTo", "panBy"]) { const was = map[name]; if (was) map[name] = function (...a) { window.__asked.push(name); return was.apply(this, a); }; } });
    const after = async (what, act) => { await page.evaluate(() => { window.__asked.length = 0; }); await act(); await page.waitForTimeout(1500); said.push(`${what}: ${await page.evaluate(() => `${window.__asked.join(" ") || "nothing"}, z${window.__map.live.z}`)}`); };
    await after("open", () => page.locator(".route-card").nth(4).click()); await after("save", () => heart.click()); await after("take it back", () => heart.click()); await after("back", () => page.goBack()); await after("open another", () => page.locator(".route-card").nth(5).click());
    await context.close(); return said.join("; "); });
  for (const via of ["", ", its directions looked at,"]) await both(`The map moved by hand, then a walk opened${via} and closed (Google replaced): what the map shows`, ["still"], async fix => {
    const { page, context } = await open(fix, "/", { google: true }), said = [], see = async (what, wait) => { await page.waitForTimeout(wait); said.push(`${what}: ${await page.evaluate(() => { const m = window.__map.live, c = m.getCenter(); return `z${m.z} at ${c.lat().toFixed(4)}`; })}`); };
    await see("first", 0); await page.evaluate(() => { const m = window.__map.live; m.setZoom(16); m.setCenter({ lat: 42.3655, lng: -71.0545 }); }); await see("moved", 300);
    await toCard(page, 4); await page.locator(".route-card").nth(4).click(); await see("in the walk", 1300);
    if (via) { await page.getByRole("button", { name: /^Get directions/ }).click(); await see("in the directions", 1300); await page.locator(".back-link").first().click(); await see("in the walk again", 1300); }
    await page.locator(".back-link").first().click(); await see("back", 60); await see("a second later", 1200); await context.close(); return said.join("; "); });
  await both("Other ways to the list (Google replaced): what the map shows", ["still"], async fix => { const said = [], see = page => page.evaluate(() => { const m = window.__map.live, c = m.getCenter(); return `z${m.z} at ${c.lat().toFixed(4)}`; });
    for (const [how, url, act] of [["the list opened", "/"], ["a walk's link, then All walks", WALK, page => page.locator(".back-link").first().tap()],
      ["the phone turned and back", "/", async page => { for (const [width, height] of [[760, 390], [390, 760]]) { await page.setViewportSize({ width, height }); await page.waitForTimeout(900); } }],
      ["a search without walks, the map moved to z16 at 42.3655, a walk opened from Me and closed", "/", async page => {
        await page.locator('input[type="search"]').first().fill("zzzz"); await page.waitForTimeout(900); await page.evaluate(() => { const m = window.__map.live; m.setZoom(16); m.setCenter({ lat: 42.3655, lng: -71.0545 }); }); await page.waitForTimeout(500);
        await page.locator('nav[aria-label="Primary navigation"] button', { hasText: /^Me$/ }).first().click(); await page.waitForTimeout(900); const row = page.locator(".feed-list li button").first(); await row.evaluate(b => b.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
        await row.click(); await page.waitForTimeout(1300); await page.locator(".back-link").first().click(); }]]) {
      const { page, context } = await open(fix, url, { google: true }); if (act) { await act(page); await page.waitForTimeout(1300); } said.push(`${how}: ${await see(page)}`); await context.close(); }
    return said.join("; "); });

  await both("Start walk: the top of the card", ["start"], async fix => {
    const { page, context } = await open(fix, WALK); const seen = await painted(page, cardTop, () => button(page, "Start walk").click(), 600); await context.close(); return runs(seen.map(r => r[1])).join(" "); });
  for (const [what, name] of [["Start walk", "Start walk"], ["then I'm here", "I’m here"]]) await both(`${what}, on the live map (Google replaced): its height, and its zoom`, ["start"], async fix => {
    const { page, context } = await open(fix, WALK, { google: true }); if (name !== "Start walk") { await button(page, "Start walk").click(); await page.waitForTimeout(1200); }
    const seen = await painted(page, `() => { const m = window.__map.live; return m ? [m.div.clientHeight, m.z] : [0, "–"]; }`, () => button(page, name).click(), 1100); await context.close();
    return `${runs(seen.map(r => r[1][0])).join(" → ")} px, zoom ${runs(seen.map(r => r[1][1])).join(" → ")}`; });
  await both("Start walk by script, 80 ms after a walk's page shows: the top of the card, frame by frame", [ALL], async fix => {
    const { page, context } = await open(fix, "/"); await toCard(page, 35);
    const seen = await painted(page, cardAt, () => page.evaluate(async () => { document.querySelectorAll(".route-card")[35].click(); while (!document.querySelector("#walk-title")) await new Promise(requestAnimationFrame); setTimeout(() => requestAnimationFrame(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Start walk").click()), 80); }), 1000); await context.close(); return shown(seen); });
  await both("The handle still works, at a stop and on the way", ["start"], async fix => {
    const { page, context } = await open(fix, WALK), at = [], tap = async what => { await what.click(); await page.waitForTimeout(700); at.push(await restsAt(page)); };
    const handle = page.locator(".sheet-handle"); for (const what of [button(page, "Start walk"), handle, handle, button(page, "I’m here"), handle, handle, button(page, /^Walk to /)]) await tap(what);
    await context.close(); return `start ${at[0]}, shown ${at[1]}, folded ${at[2]}; here ${at[3]}, folded ${at[4]}, shown ${at[5]}; next ${at[6]}`; });
  await both("Unfolded on the way, the walk ended, and started again: the top of the card, folded, unfolded, and after each start", ["start"], async fix => { const said = [];
    for (const again of ["Start over", "Resume walk"]) { const { page, context } = await open(fix, WALK), at = [], tap = async what => { await what.click(); await page.waitForTimeout(700); at.push(await restsAt(page)); };
      await tap(button(page, "Start walk")); await tap(page.locator(".sheet-handle")); await page.getByRole("button", { name: "End", exact: true }).click(); await page.waitForTimeout(400); await page.getByRole("button", { name: "End walk", exact: true }).click(); await page.waitForTimeout(900);
      if (!await button(page, again).count()) { await page.locator(".back-link").or(button(page, "Done")).first().click(); await page.waitForTimeout(900); await page.locator('.route-card[data-walk="esplanade-sunset-loop"]').first().click(); await page.waitForTimeout(1000); }
      await tap(button(page, again)); said.push(`${at[0]}, ${at[1]}, ${again}: ${at[2]}`); await context.close(); }
    return said.join("; "); });

  const toPlace = async (fix, options) => { const { page, context } = await open(fix, WALK, options); await page.locator(".plan-stop button").first().click(); await page.locator("dialog.place-profile[open]").waitFor(); await page.waitForTimeout(900); return { page, context }; };
  const cardGone = `() => { const d = document.querySelector("dialog.place-profile"); return d ? Math.round(d.getBoundingClientRect().top) + (getComputedStyle(d).opacity < 1 ? "/" + (+getComputedStyle(d).opacity).toFixed(1) : "") : "gone"; }`;
  for (const [how, act, options] of [["its button", page => page.getByRole("button", { name: "Close place" }).click()], ["Back", page => page.goBack()], ["Escape", page => page.keyboard.press("Escape")], ["a tap beside it", page => page.touchscreen.tap(195, 120)], ["its button, with less motion", page => page.getByRole("button", { name: "Close place" }).click(), { reducedMotion: "reduce" }],
    ["its button, with the app's own less motion", page => page.getByRole("button", { name: "Close place" }).click(), { less: true }],
    ["its button, on a wide screen", page => page.getByRole("button", { name: "Close place" }).click(), { viewport: { width: 1180, height: 760 }, isMobile: false, hasTouch: false }]])
    await both(`Closing the place card with ${how}: its top (760 is off the screen; after a slash, its opacity)`, ["close"], async fix => {
      const { page, context } = await toPlace(fix, options); const seen = await painted(page, cardGone, () => act(page), 600), left = await page.evaluate(() => location.search); await context.close(); return `${runs(seen.map(r => r[1])).join(" ")}; then at ${left}`; });
  // Opened from the list of stops, the page itself went up to the map: when is it back at that stop?
  for (const [how, act] of [["its button", page => page.getByRole("button", { name: "Close place" }).click()], ["Back", page => page.goBack()], ["Escape", page => page.keyboard.press("Escape")]])
    await both(`Closing it with ${how} after opening it from the list of stops: how far down the page is, and the card's top`, ["close", "back"], async fix => {
      const { page, context } = await open(fix, WALK); await page.evaluate(() => document.querySelector(".plan-stop button").scrollIntoView({ block: "center" })); await page.waitForTimeout(500); const was = await page.evaluate(() => Math.round(scrollY));
      await page.locator(".plan-stop button").first().click(); await page.locator("dialog.place-profile[open]").waitFor(); await page.waitForTimeout(1200);
      const seen = await painted(page, `() => Math.round(scrollY) + ":" + (${cardGone})()`, () => act(page), 700); await context.close(); return `was at ${was}; ${runs(seen.map(r => r[1])).join("  ")}`; });
  await both("A stop's card, then Back twice, by script and 80 ms apart: where you are, how far down (it was at the number in brackets), and what has the focus", ["close", ALL], async fix => {
    const { page, context } = await open(fix, "/"); await toCard(page, 4); const was = await page.evaluate(() => Math.round(scrollY)); await page.locator(".route-card").nth(4).click(); await page.waitForTimeout(900); await page.locator(".plan-stop button").first().click(); await page.locator("dialog.place-profile[open]").waitFor(); await page.waitForTimeout(700);
    await page.evaluate(() => { history.back(); setTimeout(() => history.back(), 80); }); await page.waitForTimeout(1500);
    const now = await page.evaluate(() => { const el = document.activeElement; return [document.querySelector("#walk-title") ? "THE WALK" : "the list", Math.round(scrollY), el === document.body ? "nothing" : el.id || el.className]; }); await context.close(); return `${now[0]}, ${now[1]} (${was}), ${now[2]}`; });
  await both("On a wide screen, the panel scrolled to the last stop, its card opened and closed: how far the panel is scrolled", ["close"], async fix => {
    const { page, context } = await open(fix, WALK, WIDE), at = [], down = async wait => { await page.waitForTimeout(wait); at.push(await page.evaluate(() => Math.round(document.querySelector(".bottom-sheet").scrollTop))); };
    const stop = page.locator(".plan-stop button").last(); await stop.scrollIntoViewIfNeeded(); await down(500); await stop.click(); await page.locator("dialog.place-profile[open]").waitFor(); await down(900); await page.getByRole("button", { name: "Close place" }).click(); await down(1200); await context.close(); return `${at[0]}, with the card ${at[1]}, closed ${at[2]}`; });
  await both("A stop that has no card (its place id taken away) tapped in the list, then another stop's card opened from its pin and closed: how far down the page is", ["close"], async fix => {
    const { page, context } = await open(fix, WALK, { without: "Hatch Shell" }), at = [], down = async () => { await page.waitForTimeout(1200); at.push(await page.evaluate(() => Math.round(scrollY))); };
    const row = page.locator(".plan-stop button", { hasText: "Hatch Shell" }); await row.evaluate(r => r.scrollIntoView({ block: "center" })); await down(); await row.click(); await down(); if (await page.locator("dialog.place-profile").count()) throw new Error("that stop has a card");
    await page.locator(".pin", { hasText: /^1$/ }).click(); await page.locator("dialog.place-profile[open]").waitFor(); await down(); await page.getByRole("button", { name: "Close place" }).click(); await down(); await context.close(); return `${at[0]}, tapped ${at[1]}, the other card ${at[2]}, closed ${at[3]}`; });
  await both("On the way, a stop's card opened from its pin and closed: its top, and whether anything else changed", ["close"], async fix => {
    const { page, context } = await open(fix, WALK), here = () => page.evaluate(`location.search + " " + Math.round(scrollY) + " " + (${cardTop})()`); await button(page, "Start walk").click(); await page.waitForTimeout(900); const was = await here();
    await page.locator(".pin", { hasText: /^2$/ }).click(); await page.locator("dialog.place-profile[open]").waitFor(); await page.waitForTimeout(900); const seen = await painted(page, cardGone, () => page.getByRole("button", { name: "Close place" }).click(), 600), now = await here(); await context.close();
    return `${runs(seen.map(r => r[1])).join(" ")}; ${now === was ? "nothing else changed" : `was ${was}, is ${now}`}`; });
  // The card's own buttons do something else in the moment they close it. With the mend it is still on its way out then, on top of what comes next
  for (const [name, what] of [["North End Evening", ".place-walks button"], ["Start here", ".place-actions button"], ["Add to walk", ".place-actions button"]]) await both(`A place found by its name, then ${name} in its card: where that leaves you${name === "North End Evening" ? ", the top of the walk's card on the way, and the list after All walks" : ""}`, ["close", ALL], async fix => {
    const { page, context } = await open(fix, "/"); await page.locator("input[type=search]").first().fill("Old North Church"); await page.waitForTimeout(1000); await page.locator("button", { hasText: /^Old North Church/ }).first().click(); await page.locator("dialog.place-profile[open]").waitFor(); await page.waitForTimeout(1000);
    const list = await page.evaluate(() => Math.round(scrollY)), seen = await painted(page, cardAt, () => page.locator(what, { hasText: name }).click(), 1300);
    const after = await page.evaluate(() => { const el = document.activeElement; return `"${document.querySelector(".bottom-sheet :is(h1, h2)")?.textContent ?? document.querySelector("#sheet").ariaLabel}" at ${location.search || "/"}, ${document.querySelector("dialog.place-profile") ? "THE CARD STILL THERE" : "the card gone"}, scrolled ${Math.round(scrollY)}, ${history.length} in the history, the focus on ${el === document.body ? "nothing" : el.id || el.className || el.tagName}`; });
    let back = ""; if (name === "North End Evening") { await page.locator(".back-link").first().click(); await page.waitForTimeout(1200); back = `; the list was at ${list}, is at ${await page.evaluate(() => Math.round(scrollY))}`; }
    await context.close(); return `${back ? `${shown(seen)}; ` : ""}${after}${back}`; });
  await both("Closing it and, by script, opening another one 60 ms later", ["close"], async fix => {
    const { page, context } = await toPlace(fix); await page.evaluate(() => { document.querySelector(".place-close").click(); setTimeout(() => document.querySelectorAll(".plan-stop button")[1].click(), 60); }); await page.waitForTimeout(900);
    const name = await page.evaluate(() => document.querySelector("dialog.place-profile[open] h2")?.textContent ?? "NOTHING OPEN"); await context.close(); return `open after 0.9 s: ${name}`; });

  await both("Catching the card on its way down: its top while the finger moves up 12 px a step, then lets go", ["grab"], async fix => {
    const { page, context } = await open(fix, WALK, { hasTouch: false, isMobile: false }); await button(page, "Start walk").click(); await page.waitForTimeout(900);
    await page.mouse.click(...await handleAt(page)); await page.waitForTimeout(800); await page.mouse.click(...await handleAt(page)); await page.waitForTimeout(70);
    const [x, y] = await handleAt(page); await page.mouse.move(x, y); await page.mouse.down(); const at = [await restsAt(page)];
    for (let i = 1; i <= 8; i++) { await page.mouse.move(x, y - i * 12); at.push(await restsAt(page)); } await page.mouse.up(); await page.waitForTimeout(600); const end = await restsAt(page); await context.close();
    return `caught at ${at[0]}, then ${at.slice(1).join(" ")}; rests at ${end}`; });
  await both("Catching it early, high above its place: is there paper below it, down to the edge of the screen?", ["grab", "start+grab"], async fix => {
    const { page, context } = await open(fix, WALK, { hasTouch: false, isMobile: false }); await button(page, "Start walk").click(); await page.waitForTimeout(900); await page.mouse.click(...await handleAt(page)); await page.waitForTimeout(800);
    await page.locator(".sheet-handle").evaluate(h => h.click()); const [x, y] = await handleAt(page); await page.mouse.move(x, y + 45); await page.mouse.down(); await page.waitForTimeout(400); const top = await restsAt(page);
    const shot = (await page.screenshot({ clip: { x: 8, y: 0, width: 1, height: 760 }, scale: "css" })).toString("base64"), bare = await page.evaluate(async ([shot, top]) => { const c = new OffscreenCanvas(1, 760).getContext("2d"); c.drawImage(await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob()), 0, 0);
      const at = y => [...c.getImageData(0, y, 1, 1).data].join(), paper = at(top + 60); let n = 0; for (let y = top + 60; y < 760; y += 1) if (at(y) !== paper) n += 1; return n; }, [shot, top]);
    await page.mouse.up(); await context.close(); return `caught at ${top}; ${bare} of the ${700 - top} px below are something else`; });
  await both("A long slow drag down, then a flick down in the last 50 ms: does the card fold?", ["grab"], async fix => {
    const { page, context } = await open(fix, WALK, { hasTouch: false, isMobile: false }); await button(page, "Start walk").click(); await page.waitForTimeout(700); await page.locator(".sheet-handle").click(); await page.waitForTimeout(800);
    const [x, y] = await handleAt(page); await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(x, y + i * 2); await page.waitForTimeout(60); } for (let i = 1; i <= 3; i++) { await page.mouse.move(x, y + 20 + i * 10); await page.waitForTimeout(14); } await page.mouse.up(); await page.waitForTimeout(600);
    const end = await restsAt(page); await context.close(); return end > 500 ? `folds (${end})` : `springs back (${end})`; });

  // They'd go out together, so they're tried together: one whole trip, on both maps
  for (const google of [false, true]) await both(`All of them at once, one trip${google ? " on the live map (Google replaced)" : ""}: the top of the card in each step, and where you are in the end`, [ALL], async fix => {
    const { page, context } = await open(fix, "/", { google }), said = []; await toCard(page, 35); const from = await page.evaluate(() => Math.round(scrollY));
    const step = async (what, act, see = cardTop, ms = 900) => said.push(`${what}: ${runs((await painted(page, see, act, ms)).map(r => r[1])).join(" ")}`);
    await step("open walk 36", () => page.locator(".route-card").nth(35).click(), `() => document.querySelector("#walk-title")?.getBoundingClientRect().height ? (${cardTop})() : "list"`);
    await page.locator(".plan-stop button").first().click(); await page.locator("dialog.place-profile[open]").waitFor(); await page.waitForTimeout(900); await step("close a stop's card", () => page.getByRole("button", { name: "Close place" }).click(), cardGone, 600);
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(600); await step("Start walk", () => button(page, "Start walk").click()); await step("I'm here", () => button(page, "I’m here").click());
    await page.getByRole("button", { name: "End", exact: true }).click(); await page.waitForTimeout(500); await step("End walk", () => page.getByRole("button", { name: "End walk", exact: true }).click());
    await page.locator(".back-link").or(button(page, "Done")).first().click(); await page.waitForTimeout(1200); const [now, focus] = await page.evaluate(() => [Math.round(scrollY), document.activeElement === document.querySelectorAll(".route-card")[35] ? "its card" : "nothing"]); await context.close();
    return `${said.join("\n         ")}\n         All walks: the list was at ${from}, is at ${now}; the focus is on ${focus}`; });

  if (dir && !process.env.AS_IS) {
    for (const [fix, name] of [[null, "Today"], ["place", "Put in its place first (M1a)"], ["carry", "Carried (M1b)"]]) { const { page, context } = await open(fix, "/"); await toCard(page, 35); await picture(page, `try-open-${fix ?? "today"}`, `${name}: opening the 36th walk`, () => page.locator(".route-card").nth(35).click(), [-1, 60, 80, 100, 130, 170, 220, 300, 420]); await context.close(); }
    for (const fix of [null, "start"]) { const { page, context } = await open(fix, WALK); await picture(page, `try-start-${fix ? "mended" : "today"}`, `${fix ? "Mended" : "Today"}: Start walk`, () => button(page, "Start walk").click(), [-1, 60, 80, 100, 120, 140, 170, 220, 320]); await context.close(); }
    for (const fix of [null, "close"]) { const { page, context } = await toPlace(fix); await picture(page, `try-close-${fix ? "mended" : "today"}`, `${fix ? "Mended" : "Today"}: closing the place card`, () => page.getByRole("button", { name: "Close place" }).click(), [-1, 40, 60, 80, 100, 130, 170, 220]); await context.close(); }
    const stills = []; for (const fix of [null, ALL]) { const { page, context } = await open(fix, "/"); await found(page);
      for (const [step, what] of [["Add to walk", page.locator(".place-actions button", { hasText: "Add to walk" })], ["then Cancel", cancel(page)]]) { await tapAt(page, what); await page.waitForTimeout(1300); stills.push({ at: stills.length * 100, label: `${fix ? "Mended" : "Today"}: ${step}`, data: (await page.screenshot({ type: "jpeg", quality: 82 })).toString("base64") }); } await context.close(); }
    await strip(browser, stills, stills.map(still => still.at), `${dir}/try-editor.jpg`, { title: "A place found by its name, added to a walk, and out again", width: 230 });
  }
  await browser.close();
}
