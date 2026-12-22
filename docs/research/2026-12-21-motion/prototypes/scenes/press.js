"use strict";
(() => {
const { walk, card, icon } = PARTS, { DUR, EASE } = LAB;

LAB.scene({
  id: "press", group: 1, title: "Every control answers",
  lead: "Press everything here. This is the smallest movement in the app and the one people feel most, because it happens on every single touch.",
  today: "Of 53 kinds of control pressed on nine screens, 28 do nothing at all, and the browser's own grey flash is switched off as well. All 54 walk cards are among them. On a slow phone, a tap on a card gives no sign until the page changes.",
  change: "One answer for everything: what you touch gets a little darker. By its size it also gives: buttons a little, small round ones more, cards less, rows and words not at all. It comes on under the finger and leaves a little slower. A button that has to wait says so in words.",
  tries: ["Press and hold each control. Compare the two phones.", "Press Save changes with the connection set to fail.", "Slide your finger off a control: it lets go."],
  options: [{ id: "net", name: "Connection", values: [["quick", "Quick"], ["slow", "Slow, 1.4 s"], ["fails", "Fails"]] }],
  versions: [
    { id: "today", name: "Today", note: "Buttons answer. Cards, chips, links and hearts don't." },
    { id: "answer", name: "Answered", pick: true, note: "Every control answers in its own size." },
    { id: "soft", name: "Springy", note: "Everything squeezes to 92% and bounces back. Toy-like next to a map." },
  ],
  compare: ["today", "answer"],
  demo: [["chip", undefined, 500], ["heart", undefined, 500], ["segment", "Community", 600], ["switch", undefined, 600], ["save", undefined, 1900]],
  spec: [["Buttons, chips, tabs", "scale .97 and 6% darker, 100 ms in, 160 ms out"], ["Small round buttons", "scale .94: 3% of 44 px can't be seen"], ["Cards", "scale .985"], ["Rows and words", "no scale, a 6% tint behind them"], ["At night", "surfaces lighten; lagoon buttons still darken, so their words stay readable"], ["Starting to scroll", "doesn't flash: the browser holds the press back by itself"], ["Segment", "the filled half slides, 160 ms"], ["Waiting", "words change at once: Saving, then Saved or Couldn't save"], ["Failure", "words and colour. No shaking"], ["Less motion", "nothing shrinks; the darker shade stays"]],
  settles: 1500, // the pretend server answers on a timer
  build(p) {
    const today = p.is === "today", soft = p.is === "soft", say = kind => today ? "" : kind, w = walk("market-to-harbor");
    p.put(`<div class="page kit"><button type="button" class="link" data-press="${say("link")}">${icon("arrowLeft", 17)}All walks</button>
      <div class="chips"><button type="button" class="fchip" data-do="chip" data-press="${say("chip")}" aria-pressed="false">Free</button><button type="button" class="fchip" data-press="${say("chip")}">Open now</button><button type="button" class="fchip" data-press="${say("chip")}">Under 1½ h</button></div>
      <ul class="cards">${card(w, say("card"), "none")}</ul>
      <div class="kit-row"><button type="button" class="round" data-press="${say("round")}" aria-label="Share">${icon("share", 19)}</button><button type="button" class="round heart" data-do="heart" data-press="${say("round")}" aria-pressed="false" aria-label="Save">${icon("heart", 21)}</button><button type="button" class="secondary" data-press="btn">Modify</button><button type="button" class="link" data-press="${say("link")}">Add to a list</button></div>
      <div class="segments" role="group" aria-label="Whose walks"><i class="thumb"></i><button type="button" data-do="segment:Friends" data-press="${say("link")}" aria-pressed="true">Friends</button><button type="button" data-do="segment:Community" data-press="${say("link")}" aria-pressed="false">Community</button></div>
      <button type="button" class="line-row" data-press="${say("row")}"><span><b>North End Evening</b><small>Walked Dec 14</small></span>${icon("chevronRight", 18)}</button>
      <button type="button" class="line-row" data-do="switch" data-press="${say("row")}" role="switch" aria-checked="false"><span><b>Less motion</b><small>Screens change without sliding</small></span><span class="switch"><i></i></span></button>
      <button type="button" class="primary kit-save" data-do="save" data-press="btn"><span class="face">Save changes</span></button><p class="sr" role="status"></p></div>`);
    const save = p.$(".kit-save"), thumb = p.$(".thumb"), knob = p.$(".switch i"), track = p.$(".switch"); let busy = 0; if (soft) p.root.dataset.soft = "";
    const face = (take, text, mark = "", at = 0) => { // the words change where they are
      const old = save.lastElementChild, next = LAB.html(`<span class="face">${mark}${text}</span>`); p.$("[role=status]").textContent = text; save.append(next);
      if (today) { old.remove(); return; }
      take.move(old, { opacity: 0 }, { at, for: DUR.answer, ease: "ease", name: "The words change" }).move(next, { opacity: 1 }, { from: { opacity: 0 }, at: at + 50, for: DUR.answer, ease: "ease", name: "The words change", calm: "fade" }).tidy(() => old.remove());
    };
    const toggle = (take, el, props) => { const on = el.getAttribute("aria-pressed") !== "true", change = () => el.setAttribute("aria-pressed", on); today ? change() : take.restyle(el, change, props, { name: "Colour" }); return on; };
    return { do: {
      chip() { toggle(p.start("chip"), p.$('[data-do="chip"]'), ["backgroundColor", "color", "borderColor"]); },
      heart() { const take = p.start("heart"), el = p.$(".heart"), path = el.querySelector("path"), on = el.getAttribute("aria-pressed") !== "true"; el.setAttribute("aria-pressed", on); const paint = () => { path.style.fill = on ? "var(--favorite)" : "transparent"; path.style.stroke = on ? "var(--favorite)" : ""; }; today ? paint() : take.restyle(path, paint, ["fill", "stroke"], { for: DUR.quick, name: "Colour" }); },
      segment(name) { const take = p.start("segment"), x = name === "Friends" ? 0 : 100; p.$$(".segments button").forEach(b => b.setAttribute("aria-pressed", b.textContent === name)); today ? (thumb.style.transform = `translateX(${x}%)`) : take.move(thumb, { transform: `translateX(${x}%)` }, { for: soft ? 420 : DUR.quick, ease: soft ? LAB.spring(.5, 0, 10) : EASE.inOut, name: "The filled half slides" }); },
      switch() { const take = p.start("switch"), row = p.$('[role="switch"]'), on = row.getAttribute("aria-checked") !== "true"; row.setAttribute("aria-checked", on); const change = () => track.classList.toggle("is-on", on); if (today) { change(); knob.style.transform = `translateX(${on ? 20 : 0}px)`; } else take.restyle(track, change, ["backgroundColor"], { for: DUR.quick, name: "The switch moves over" }).move(knob, { transform: `translateX(${on ? 20 : 0}px)` }, { for: DUR.quick, ease: EASE.inOut, name: "The switch moves over" }); },
      save() {
        if (busy) return; const net = p.option("net"), take = p.start("save"), token = ++busy, ms = { quick: 160, slow: 1400, fails: 700 }[net];
        const after = (delay, fn) => p.instant ? fn() : setTimeout(() => { if (busy === token && p.root.isConnected) { fn(); LAB.shell.timeline(); } }, delay / LAB.speed);
        if (net !== "quick" || today) after(net === "quick" ? 0 : 0, () => face(take, "Saving…"));
        after(ms, () => { const done = p.start("save"); net === "fails" ? (face(done, "Couldn't save. Try again"), today ? save.classList.add("is-bad") : done.restyle(save, () => save.classList.add("is-bad"), ["backgroundColor"], { name: "Colour" })) : face(done, "Saved", icon("check", 18, 2.2)); if (net === "fails") { busy = 0; return; } after(1100, () => { face(p.start("save"), "Save changes"); save.classList.remove("is-bad"); busy = 0; }); });
      },
    } };
  },
});
})();
