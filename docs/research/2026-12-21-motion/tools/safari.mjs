// Safari on an iPhone, without a cable: serves the lab and a built copy of the app to the iPhone simulator, with a small
// script added to each page that says what Safari really does. Nothing is written to the app, and nothing leaves this Mac.
//   node tools/safari.mjs <folder of the app, built with mock data> [port]
// Then open in the simulator's Safari:  /lab/check  every prototype, played, interrupted, with less motion, at night
//                                       /lab/       the lab itself
//                                       /           the app, logging where things are in every frame
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { COMPLETIONS } from "./seed.mjs";
const app = process.argv[2], port = Number(process.argv[3] ?? 3041), here = fileURLToPath(new URL("..", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".txt": "text/plain" };

/** In the lab: runs every version, a few at a time so it takes a minute, and posts what it found. */
const check = `addEventListener("load", async () => {
  await document.fonts.ready; const say = body => fetch("/say", { method: "POST", body: JSON.stringify(body) });
  addEventListener("error", e => say({ error: e.message, at: e.filename + ":" + e.lineno }));
  await say({ safari: navigator.userAgent, screen: [innerWidth, innerHeight], supports: { linear: CSS.supports("transition-timing-function", "linear(0, 1)"), startingStyle: "CSSStartingStyleRule" in window, viewTransition: "startViewTransition" in document, vibrate: "vibrate" in navigator, eventTiming: !!window.PerformanceObserver?.supportedEntryTypes?.includes("event") } });
  let runs = 0, bad = 0; const began = performance.now();
  for (const scene of LAB.scenes) for (const v of scene.versions) {
    const { runs: n, problems } = await CHECK.run(scene.id, v.id, { every: false }).catch(e => ({ runs: 0, problems: [String(e)] }));
    runs += n; if (problems.length) { bad += problems.length; await say({ version: scene.id + "/" + v.id, problems }); }
  }
  document.title = bad ? bad + " problems" : "nothing broke"; say({ done: true, runs, problems: bad, seconds: Math.round((performance.now() - began) / 1000) });
});`;

/** In the app: a guest with three walks, and one line for every frame in which something changed place. No listeners, so
 *  Safari treats the app's own touch handling exactly as it would without this. */
const watch = `(() => {
  if (location.search.includes("manual")) history.scrollRestoration = "manual"; // /?manual: does the browser's own scroll restoring move the list?
  if (!localStorage.getItem("routable-guest-mode")) { localStorage.setItem("routable-guest-mode", "1"); localStorage.setItem("routable-profile", JSON.stringify({ completions: ${JSON.stringify(COMPLETIONS)}, ranking: [] })); }
  const log = []; let last = "", sent = performance.now();
  const look = now => {
    const title = document.querySelector("#walk-title"), pressed = document.querySelector("button:active, a:active, label:active"), box = title?.getBoundingClientRect(), page = title?.closest(".plan-detail")?.children[2];
    const seen = { y: Math.round(scrollY), cards: document.querySelectorAll(".route-card").length, title: box ? Math.round(box.top) : null, size: box ? +(box.height / title.offsetHeight).toFixed(2) : null, rest: page ? +(+getComputedStyle(page).opacity).toFixed(2) : null,
      pressed: pressed ? (pressed.className || pressed.textContent.slice(0, 20)) + " " + getComputedStyle(pressed).transform : null };
    const text = JSON.stringify(seen); if (text !== last) { last = text; log.push({ t: Math.round(now), ...seen }); }
    if (log.length && now - sent > 1200) { sent = now; fetch("/say", { method: "POST", body: JSON.stringify({ frames: log.splice(0) }) }).catch(() => {}); }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const send = (type, body) => { res.writeHead(200, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
  if (path === "/say") { let body = ""; for await (const part of req) body += part; console.log(body); return send("text/plain", ""); }
  if (path === "/check.js") return send("text/javascript", check);
  if (path === "/in-page.js") return send("text/javascript", await readFile(join(here, "tools/in-page.js")));
  const lab = path.startsWith("/lab"), wanted = lab ? path.slice(4).replace(/^\/check$/, "/") : path, root = lab ? join(here, "prototypes") : app;
  for (const file of [join(root, wanted), join(root, `${wanted}.html`), join(root, wanted, "index.html")]) {
    try {
      let body = await readFile(file); const type = TYPES[extname(file)] ?? "application/octet-stream";
      if (extname(file) === ".html") body = String(body).replace(lab ? "</body>" : /<head[^>]*>/, tag => lab ? `${path === "/lab/check" ? '<script src="/in-page.js"></script><script src="/check.js"></script>' : ""}${tag}` : `${tag}<script>${watch}</script>`);
      return send(type, body);
    } catch {}
  }
  res.writeHead(404); res.end();
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
