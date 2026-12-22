// The page around the phones: which prototype and versions are on show, how fast time runs, and the time ruler.
"use strict";
(() => {
const $ = id => document.getElementById(id), GROUPS = ["The language", "Every day", "When a walk changes", "Once in a while"];
const mark = $("mark"); mark.setAttribute("viewBox", LABDATA.mark.box); mark.innerHTML = `<path d="${LABDATA.mark.d}" fill="none" stroke="#0A7F95" stroke-width="${LABDATA.mark.width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const groups = GROUPS.map((name, i) => [name, LAB.scenes.filter(s => s.group === i)]).filter(([, list]) => list.length);
$("rail").innerHTML = groups.map(([name, list]) => `<section><h2>${name}</h2><ul>${list.map(s => `<li><a href="#${s.id}">${s.title}</a></li>`).join("")}</ul></section>`).join("");
$("scene-select").innerHTML = groups.map(([name, list]) => `<optgroup label="${name}">${list.map(s => `<option value="${s.id}">${s.title}</option>`).join("")}</optgroup>`).join("");
$("feel").innerHTML = Object.entries(LAB.FEELS).map(([id, [name]]) => `<option value="${id}">${name}</option>`).join("");
$("speed").innerHTML = [[1, "1×"], [.5, "½"], [.25, "¼"], [.1, "⅒"]].map(([v, name]) => `<label><input type="radio" name="speed" value="${v}" ${v === 1 ? "checked" : ""}><span>${name}</span></label>`).join("");

const narrow = matchMedia("(max-width: 560px)");
function size() { // the phones fill what the window has left
  LAB.phoneHeight = narrow.matches ? Math.max(600, Math.min(760, Math.round((innerHeight - 120) / (innerWidth / 390)))) : 760;
  document.documentElement.style.setProperty("--phone-h", `${LAB.phoneHeight}px`);
  const count = LAB.phones.length || 2, wide = ($("phones").clientWidth || innerWidth) - 36 * (count - 1);
  document.documentElement.style.setProperty("--fit", narrow.matches ? innerWidth / 390 : Math.min(1, Math.max(.4, Math.min((innerHeight - 296) / 780, wide / count / 410))).toFixed(3));
}
let playhead = 0;
const shell = LAB.shell = {
  stage() {
    const { current: scene, phones } = LAB, one = narrow.matches;
    if (one) LAB.phones = phones.slice(0, 1);
    $("phones").replaceChildren(...LAB.phones.map((phone, i) => {
      const menu = [["Recommended", scene.versions.filter(v => v.pick)], ["To compare", scene.versions.filter(v => !v.pick)]].map(([name, list]) => `<optgroup label="${name}">${list.map(v => `<option value="${v.id}" ${v.id === phone.is ? "selected" : ""}>${v.name}</option>`).join("")}</optgroup>`).join("");
      const column = LAB.html(`<div class="column"><div class="version"><label><span class="sr-only">Version on phone ${i + 1}</span><select>${menu}</select></label></div><div class="fit"></div><p class="version-note">${phone.version.pick ? "<b>Recommended.</b> " : ""}${phone.version.note ?? ""}</p></div>`);
      column.querySelector(".fit").append(phone.el);
      column.querySelector("select").onchange = event => { const ids = LAB.phones.map(p => p.is); ids[i] = event.target.value; go(scene.id, ids); };
      return column;
    }));
    size(); shell.notes();
    document.querySelectorAll(".rail a").forEach(a => a.getAttribute("href") === `#${scene.id}` ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
    $("scene-select").value = scene.id; document.title = `${scene.title}, ontheway motion lab`;
  },
  notes() {
    const s = LAB.current;
    $("notes").innerHTML = `<h1>${s.title}</h1><p>${s.lead}</p>${s.today ? `<h2>Today</h2><p>${s.today}</p>` : ""}${s.change ? `<h2>What changes</h2><p>${s.change}</p>` : ""}
      ${s.options ? `<div class="options">${s.options.map(o => `<label>${o.name} <select data-option="${o.id}">${o.values.map(([v, name]) => `<option value="${v}" ${(LAB.options[o.id] ?? o.values[0][0]) === v ? "selected" : ""}>${name}</option>`).join("")}</select></label>`).join("")}</div>` : ""}
      ${s.tries ? `<h2>Try it</h2><ul>${s.tries.map(t => `<li>${t}</li>`).join("")}</ul>` : ""}${s.spec ? `<h2>The recommended version</h2><dl>${s.spec.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>` : ""}`;
    $("notes").querySelectorAll("[data-option]").forEach(el => el.onchange = () => { LAB.options[el.dataset.option] = el.value; LAB.fresh(); });
  },
  timeline() {
    const takes = LAB.phones.map(p => p.take), end = Math.max(200, ...takes.map(t => t?.total ?? 0)), ms = v => Math.round(v);
    $("scrub").max = Math.ceil(end); $("scrub").disabled = !takes.some(t => t?.total);
    $("tracks").replaceChildren(...LAB.phones.map((p, i) => {
      const take = takes[i], rows = take?.tracks.slice().sort((a, b) => a.at - b.at) ?? [];
      return LAB.html(`<section><h3>${p.version.name}</h3>${rows.length ? rows.map(r => `<div class="track"><span title="${r.name}">${r.name}</span><span class="lane"><i style="left:${r.at / end * 100}%;width:${r.for / end * 100}%"></i></span><span>${r.at ? `${ms(r.at)} to ${ms(r.at + r.for)}` : ms(r.for)} ms, ${r.ease}</span></div>`).join("") : `<p>${take ? "Nothing moves. The change is there at once." : "Tap something in the phone, or play the sequence."}</p>`}</section>`);
    }));
    cancelAnimationFrame(playhead);
    (function follow() {
      const now = Math.max(0, ...LAB.phones.map(p => p.take?.now ?? 0));
      if (document.activeElement !== $("scrub") || takes.some(t => t?.running)) { $("scrub").value = now; $("moment").textContent = `${Math.min(ms(now), ms(end))} ms`; }
      if (LAB.phones.some(p => p.take?.running)) playhead = requestAnimationFrame(follow);
    })();
  },
};
function go(id, versions) { LAB.demoRun = null; const show = versions ?? LAB.scenes.find(s => s.id === id)?.compare; try { history.replaceState(null, "", `#${id}${show ? `/${show.join("+")}` : ""}`); } catch {} /* a preview without an address of its own */ LAB.open(id, show); }
function route() { const [id, show] = location.hash.slice(1).split("/"), scene = LAB.scenes.find(s => s.id === id) ?? LAB.scenes.find(s => s.id === "language") ?? LAB.scenes[0]; go(scene.id, show ? show.split("+") : usual(scene)); }
const usual = scene => narrow.matches ? [(scene.versions.find(v => v.pick) ?? scene.versions[0]).id] : scene.compare; // a small screen has room for one phone
narrow.onchange = () => go(LAB.current.id, usual(LAB.current));

$("scene-select").onchange = event => { location.hash = event.target.value; };
$("speed").onchange = event => { LAB.speed = +event.target.value; LAB.phones.forEach(p => p.take?.pace(LAB.speed)); };
$("length").oninput = event => { LAB.length = event.target.value / 100; $("length-out").textContent = `${event.target.value}%`; };
$("feel").onchange = event => { LAB.feel = event.target.value; };
$("calm").setAttribute("aria-pressed", LAB.calm); // the reader's own setting, until they change it here
for (const id of ["calm", "night"]) $(id).onclick = event => { LAB[id] = !LAB[id]; event.currentTarget.setAttribute("aria-pressed", LAB[id]); LAB.fresh(); };
$("replay").onclick = () => { LAB.demoRun = null; LAB.replay(); };
$("demo").onclick = () => LAB.demo();
$("scrub").oninput = event => { LAB.demoRun = null; LAB.seek(+event.target.value); $("moment").textContent = `${event.target.value} ms`; };
addEventListener("hashchange", route); let resizing; addEventListener("resize", () => { clearTimeout(resizing); resizing = setTimeout(() => { const before = LAB.phoneHeight; size(); if (LAB.phoneHeight !== before) LAB.fresh(); }, 120); });
size(); route();
})();
