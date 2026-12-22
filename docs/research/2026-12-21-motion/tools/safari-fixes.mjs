// The mends of try-fixes.mjs in Safari on the iPhone simulator. Stands between Safari and the mock app under `npm run dev`:
// edits the app's script on its way (no app file changes) and adds a script that taps through it and says what was painted.
//   node tools/safari-fixes.mjs [port] [address of the mock app]     then open in the simulator's Safari:
//   /?mend=none    the app as it is          /?mend=carry,back,focus,close,start,grab,still    mended
//   /?mend=none&run=places    does everything you open and close bring you back to where you were? (also works in Chromium, but it clicks by
//                             script: there the list's place is only lost after a real tap, see try-fixes.mjs)
//   …&run=link&share=8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11    a friend's link, its walk made up here: is the walk's name on the screen?
//   …&run=hand                taps nothing: try the mended app yourself, in any browser. Its data is made up. For every tap it prints how far
//                             down the page is, each time that changes. Do this too: clicks made by script hid two faults
import { createServer, request } from "node:http";
import { connect } from "node:net";
import { FIXES, STYLES, mendScript } from "./try-fixes.mjs";
import { COMPLETIONS, SHARED } from "./seed.mjs";
const port = Number(process.argv[2] ?? 3042), app = new URL(process.argv[3] ?? "http://localhost:3037");
const wanted = url => (new URL(url ?? "/", "http://x").searchParams.get("mend") ?? "").split(",").filter(Boolean);
let hits = {}; // how often each edit was found, less how often it should be: all 0 at the end

const run = `(async () => {
  const mends = ${"MENDS"}, say = body => fetch("/say", { method: "POST", body: JSON.stringify(body) }), wait = ms => new Promise(done => setTimeout(done, ms));
  if (mends.includes("manual")) history.scrollRestoration = "manual"; // what the mend called back does, but alone, without those that bring back the page under a card or the editor: it loses your place there
  const noon = new Date(); do noon.setUTCDate(noon.getUTCDate() + 1); while (noon.getUTCDay() !== 6); noon.setUTCHours(17, 0, 0, 0); const shift = noon - Date.now(); // noon next Saturday, as in motion-recorder.mjs
  window.Date = new Proxy(Date, { construct: (Real, given) => given.length ? new Real(...given) : new Real(Real.now() + shift), get: (Real, key) => key === "now" ? () => Real.now() + shift : Reflect.get(Real, key) });
  localStorage.clear(); sessionStorage.clear(); // a walk left on by the last run would come back
  localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions: ${JSON.stringify(COMPLETIONS)}, ranking: [] }));
  addEventListener("error", e => say({ error: e.message }));
  if (location.search.includes("share=")) { const ask = window.fetch; window.fetch = (...a) => String(a[0]?.url ?? a[0]).includes("walk_share_by_link") ? Promise.resolve(new Response(JSON.stringify([${JSON.stringify(SHARED)}]), { headers: { "content-type": "application/json" } })) : ask(...a); }
  const until = async (test, ms = 15000) => { for (const t0 = performance.now(); performance.now() - t0 < ms; await wait(60)) { const found = test(); if (found) return found; } throw new Error("waited for " + test); };
  const one = s => document.querySelector(s), named = text => [...document.querySelectorAll("button")].find(b => b.offsetParent && b.textContent.trim() === text);
  const painted = async (see, act, ms = 900) => { const seen = [], t0 = performance.now(); let going = true; const step = () => { const after = new MessageChannel(); after.port1.onmessage = () => { const v = see(); if (v !== null && v !== seen.at(-1)) seen.push(v); if (going) requestAnimationFrame(step); }; after.port2.postMessage(0); }; requestAnimationFrame(step); await act(); await wait(ms); going = false; return seen; };
  RUN
})();`;
const RUNS = { link: `try {
    await until(() => one("#walk-title")); await wait(3000); const top = s => Math.round(one(s).getBoundingClientRect().top);
    await say({ safari: navigator.userAgent.match(/Version\\S+/)?.[0], screen: innerWidth + "x" + innerHeight, mends });
    await say({ "a friend's link": one("#walk-title").textContent, "top of the card": top(".bottom-sheet"), "of the walk's name": top("#walk-title"), "the page is scrolled": Math.round(scrollY), "the focus is on": document.activeElement.id || "nothing" }); await say({ done: true });
  } catch (error) { await say({ stopped: String(error) }); }`, hand: `await say({ ready: mends }); addEventListener("click", async event => {
    const what = event.target.closest("button, a")?.textContent.trim().slice(0, 40) || "a tap", t0 = performance.now(), seen = []; let last;
    while (performance.now() - t0 < 1400) { const y = Math.round(scrollY); if (y !== last) seen.push(y + " at " + Math.round(performance.now() - t0)); last = y; await new Promise(requestAnimationFrame); }
    say({ [what]: seen.join(", ") + " ms", "the focus is on": document.activeElement.id || document.activeElement.className || "nothing" }); }, true);`, places: `try {
    const tab = name => [...document.querySelectorAll('nav[aria-label="Primary navigation"] button')].find(b => b.textContent.trim() === name).click();
    await until(() => document.querySelectorAll(".route-card").length > 50 && !one(".opening:not([hidden])")?.checkVisibility({ opacityProperty: true, visibilityProperty: true })); await wait(1500);
    await say({ browser: navigator.userAgent.match(/Version\\S+|Chrome\\S+/)?.[0], screen: innerWidth + "x" + innerHeight, mends });
    const trip = async (name, start, go, back) => { await start(); await wait(900); const before = Math.round(scrollY); await go(); await wait(1500); const there = Math.round(scrollY); await back(); await wait(1500); const now = Math.round(scrollY); await say({ [name]: (Math.abs(now - before) <= 2 ? "same place" : "another place") + " (" + before + " → " + there + " → " + now + ")" }); };
    const list = () => { const c = document.querySelectorAll(".route-card")[35]; scrollBy(0, c.getBoundingClientRect().top - 300); };
    for (const name of ["Me", "Feed", "Settings"]) { await trip("list → " + name + " → Map tab", list, () => tab(name), () => tab("Map")); await trip("list → " + name + " → Back", list, () => tab(name), () => history.back()); }
    await trip("list → a walk → All walks", list, () => document.querySelectorAll(".route-card")[35].click(), () => one(".back-link").click());
    await trip("list → a walk → Back", list, () => document.querySelectorAll(".route-card")[35].click(), () => history.back());
    scrollTo(0, 0); await wait(500); document.querySelectorAll(".route-card")[1].click(); await until(() => named("Modify") ?? named("Start walk")); await wait(1500);
    const stops = () => one(".plan-stop button").scrollIntoView({ block: "center" }), card = async () => { one(".plan-stop button").click(); await until(() => one("dialog.place-profile[open]")); };
    await trip("walk → a stop's card → X", stops, card, () => one(".place-close").click()); await trip("walk → a stop's card → Back", stops, card, () => history.back());
    await trip("list → a walk, a stop's card → Back twice, 80 ms apart", async () => { one(".back-link").click(); await wait(1200); await list(); }, async () => { document.querySelectorAll(".route-card")[35].click(); await wait(1200); await card(); await wait(700); }, async () => { history.back(); await wait(80); history.back(); });
    scrollTo(0, 0); await wait(500); document.querySelectorAll(".route-card")[1].click(); await until(() => named("Modify") ?? named("Start walk")); await wait(1500);
    if (named("Modify")) { await trip("walk → Modify → Cancel", stops, () => named("Modify").click(), () => named("Cancel").click()); await trip("walk → Modify → Back", stops, () => named("Modify").click(), () => history.back()); }
    one(".back-link").click(); await until(() => one("input[type=search]")); await wait(1200); const top = () => Math.round(one(".bottom-sheet").getBoundingClientRect().top);
    for (const way of ["Cancel", "Back"]) { // a place found by its name, taken into a new walk, and out again: where the sheet is painted
      const field = one("input[type=search]"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, "Old North Church"); field.dispatchEvent(new Event("input", { bubbles: true }));
      (await until(() => [...document.querySelectorAll("#sheet button")].find(b => b.textContent.startsWith("Old North Church")))).click(); await until(() => one("dialog.place-profile[open]")); await wait(900);
      const before = top(), add = await painted(top, () => [...document.querySelectorAll(".place-actions button")].find(b => b.textContent.trim() === "Add to walk").click()), out = await painted(top, () => way === "Back" ? history.back() : named("Cancel").click());
      await say({ "the sheet with a place's card up": before, "Add to walk": add.join(" "), [way]: out.join(" ") });
    }
    await say({ done: true });
  } catch (error) { await say({ stopped: String(error) }); }`, opening: `try {
    Object.defineProperty(navigator, "userActivation", { value: { hasBeenActive: true } }); // clicks made by script don't count as touching the page
    await until(() => document.querySelectorAll(".route-card").length > 50 && !one(".opening:not([hidden])")?.checkVisibility({ opacityProperty: true, visibilityProperty: true })); await wait(1500);
    await say({ safari: navigator.userAgent.match(/Version\\S+/)?.[0], screen: innerWidth + "x" + innerHeight, mends });
    for (const n of [5, 36, 54]) {
      const card = () => document.querySelectorAll(".route-card")[n - 1]; scrollBy(0, card().getBoundingClientRect().top - 300); await wait(900); const before = Math.round(scrollY), at = Math.round(card().getBoundingClientRect().top);
      const name = await painted(() => { const t = one("#walk-title")?.getBoundingClientRect(); return t ? Math.round(t.top) : null; }, () => card().click()), focus = document.activeElement.id || "nothing";
      if (n === 5) {
        const stop = one(".plan-stop button"); stop.click(); await until(() => one("dialog.place-profile[open]")); await wait(900);
        const closing = await painted(() => { const d = one("dialog.place-profile"); return d ? Math.round(d.getBoundingClientRect().top) : "gone"; }, () => one(".place-close").click(), 600); await say({ "closing the place card": closing.join(" ") });
        stop.click(); await until(() => one("dialog.place-profile[open]")); await wait(900); await say({ "closing it with Back": (await painted(() => { const d = one("dialog.place-profile"); return d ? Math.round(d.getBoundingClientRect().top) : "gone"; }, () => history.back(), 700)).join(" ") });
      }
      history.back(); await until(() => card()); await wait(1200);
      await say({ ["opening walk " + n + ": top of its name"]: name.slice(0, 14).join(" "), "then the focus is on": focus, "and after Back on": document.activeElement === card() ? "its card" : "nothing", "Back": Math.abs(Math.round(scrollY) - before) <= 2 ? "same place" : "LOST: was at " + before + ", now " + Math.round(scrollY) + "; card was at " + at + " px, now " + Math.round(card().getBoundingClientRect().top) });
    }
    scrollTo(0, 0); await wait(500); document.querySelectorAll(".route-card")[1].click(); await until(() => named("Start walk")); await wait(1200);
    const leg = named("Options"); scrollBy(0, leg.getBoundingClientRect().top - 400); await wait(900); await say({ "scrolled down, a leg's Options tapped: top of that button": (await painted(() => Math.round(leg.getBoundingClientRect().top), () => leg.click())).join(" ") });
    leg.click(); await wait(600); scrollTo(0, 0); await wait(700);
    const top = () => Math.round(one(".bottom-sheet").getBoundingClientRect().top);
    await say({ "Start walk: top of the card": (await painted(top, () => named("Start walk").click())).join(" ") });
    await say({ "I’m here": (await painted(top, () => named("I’m here").click())).join(" ") }); await say({ done: true });
  } catch (error) { await say({ stopped: String(error) }); }` };

const server = createServer((req, res) => {
  if (req.url === "/say") { let body = ""; req.on("data", part => { body += part; }).on("end", () => { console.log(body); if (body.includes('"done"')) console.log(`edits found ${Object.keys(hits).length}, wrong count ${JSON.stringify(Object.entries(hits).filter(([, n]) => n))}`); res.end(); }); return; }
  const mends = wanted(req.headers.referer ?? req.url), headers = { ...req.headers, host: app.host, "accept-encoding": "identity" };
  if (headers.origin) headers.origin = app.origin; if (headers.referer) headers.referer = headers.referer.replace(`localhost:${port}`, app.host);
  req.pipe(request({ host: app.hostname, port: app.port, path: req.url, method: req.method, headers }, answer => {
    const type = String(answer.headers["content-type"]), page = type.includes("text/html"), script = type.includes("javascript"), out = { ...answer.headers, "cache-control": "no-store" };
    if (!page && !script) { res.writeHead(answer.statusCode, out); return answer.pipe(res); }
    const parts = []; answer.on("data", part => parts.push(part)).on("end", () => {
      let text = Buffer.concat(parts).toString("utf8");
      if (script) text = mendScript(text, mends.filter(id => id in FIXES), hits);
      if (page) { hits = {}; const ids = wanted(req.url); text = text.replace(/<head[^>]*>/, tag => `${tag}<style>${ids.map(id => STYLES[id] ?? "").join("")}</style><script>${run.replace("RUN", () => RUNS[new URL(req.url, "http://x").searchParams.get("run") ?? "opening"]).replace("MENDS", JSON.stringify(ids))}</script>`); }
      delete out["content-length"]; delete out["transfer-encoding"]; delete out.etag; res.writeHead(answer.statusCode, out); res.end(text);
    });
  }).on("error", () => { res.writeHead(502); res.end(); }));
});
server.on("upgrade", (req, socket, head) => { // the dev server's own channel, passed straight through
  const up = connect(Number(app.port), app.hostname, () => { up.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries({ ...req.headers, host: app.host, origin: app.origin }).map(([k, v]) => `${k}: ${v}`).join("\r\n")}\r\n\r\n`); up.write(head); socket.pipe(up).pipe(socket); });
  for (const end of [up, socket]) end.on("error", () => { up.destroy(); socket.destroy(); });
});
server.listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
