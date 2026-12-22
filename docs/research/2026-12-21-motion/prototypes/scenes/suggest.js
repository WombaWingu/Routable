"use strict";
(() => {
const { D, icon } = PARTS, { DUR, EASE } = LAB, spot = D.paper.areas["North End"].at;
const cut = (x, y, r = 34) => `<svg viewBox="${x - r} ${y - r} ${r * 2} ${r * 2}" class="cut" aria-hidden="true"><rect x="${x - r}" y="${y - r}" width="${r * 2}" height="${r * 2}" fill="var(--art-land)"/>${D.paper.land}${D.paper.streets}${D.paper.water}<circle cx="${x}" cy="${y}" r="4.6" fill="var(--art-cream)" stroke="var(--art-mint-deep)" stroke-width="2.6"/></svg>`;

LAB.scene({
  id: "suggest", group: 2, title: "A friend's idea joins the walk",
  lead: "The one moment where a conversation turns into a plan. You should see the idea leave the message and take its place in the walk. But only once it's true: someone else may have just decided, or the signal may be gone.",
  today: "Tapping Add to the walk greys out both buttons and says nothing until the server answers. Then the new stop appears in the strip at the top, two hundred pixels from where you're looking, with nothing to connect them. If it fails, a line of text appears under the conversation.",
  change: "The button says Adding at once. When the walk has really changed, the strip makes room and the suggestion's own picture travels up into it and becomes stop 3. If it fails, nothing travels: the button comes back and says why, right there.",
  tries: ["Set the connection to fail, and compare the recommended version with the hopeful one.", "Set it to slow and look away: is it clear that it's still going?", "Send the message in the box."],
  options: [{ id: "net", name: "Connection", values: [["quick", "Quick, 0.25 s"], ["slow", "Slow, 1.4 s"], ["fails", "Fails after 0.9 s"]] }],
  versions: [
    { id: "today", name: "Today", note: "Grey buttons, then a stop appears somewhere else." },
    { id: "travel", name: "Travels when it's true", pick: true, note: "Says Adding, waits for the yes, then the picture takes its place." },
    { id: "hopeful", name: "Travels at once", note: "Feels faster, but when it fails the stop has to come back out. It said something that wasn't so." },
  ],
  compare: ["today", "travel"],
  demo: [["add", undefined, 1500], ["send", undefined, 1500]],
  spec: [["Tapped", "button says Adding at once, words cross in 100 ms"], ["Until the answer", "nothing moves; both buttons wait"], ["Yes", "strip makes room, 200 ms; its place is there first"], ["The picture travels", "340 ms, sheet curve, 60 px square to 26 px number"], ["Its number", "takes over in the last 100 ms"], ["The card", "dashed edge turns solid, buttons go, 160 ms"], ["No", "button returns with the reason beside it, 100 ms. Nothing travels"], ["A message", "leaves the box at once and rises 8 px in 200 ms, marked Sending until it's sent"], ["Said aloud", "Adding. Then: Langone Park is stop 3."], ["Less motion", "no travel: the new stop and the solid card fade in together, 160 ms, and still only after the yes"]],
  build(p) {
    const today = p.is === "today", hopeful = p.is === "hopeful", net = () => p.option("net"), ms = () => ({ quick: 250, slow: 1400, fails: 900 })[net()], press = kind => today && kind !== "btn" ? "" : kind;
    p.put(`<div class="talkpage"><header><span class="round">${icon("arrowLeft", 19)}</span><h2>Saturday in the North End</h2></header><ol class="strip"><li><b class="badge"><span>1</span></b>Modern Pastry</li><li><b class="badge"><span>2</span></b>Old North Church</li></ol>
      <div class="talk"><p class="quiet">Only the 2 people on this walk can read this.</p><p class="day">Monday, Dec 21</p><p class="bubble">Ten o'clock?</p><p class="foot">10:20 AM, sent</p><b class="from">Ana</b>
      <article class="idea"><i class="edge dashed"></i><i class="edge solid"></i><div class="idea-top"><span class="idea-art">${cut(spot[0] + 8, spot[1] - 16)}</span><span class="idea-words"><b>Langone Park</b><small>Ana suggested this, North End</small></span><span class="idea-mark">${icon("chevronRight", 18)}</span></div>
      <div class="idea-do"><button type="button" class="primary" data-do="add" data-press="btn"><span class="face">Add to the walk</span></button><button type="button" class="secondary" data-press="btn">Not this time</button></div></article><p class="why" role="status"></p><div class="sent"></div></div>
      <div class="composer"><span class="round">${icon("arrive", 20)}</span><span class="box">Ten works for me</span><button type="button" class="round send" data-do="send" data-press="${press("round")}" aria-label="Send">${icon("send", 20)}</button></div></div>`);
    const strip = p.$(".strip"), art = p.$(".idea-art"), act = p.$(".idea-do"), add = act.firstElementChild, later = act.lastElementChild, why = p.$(".why"), said = p.$(".idea-words small"), mark = p.$(".idea-mark"); let state = "open";
    const face = text => { add.firstElementChild.textContent = text; }, wait = on => { if (today) add.disabled = on; else on ? add.setAttribute("aria-disabled", "true") : add.removeAttribute("aria-disabled"); later.disabled = on; add.classList.toggle("is-waiting", on && !today); later.style.opacity = on ? .45 : 1; if (today) add.style.opacity = on ? .45 : 1; };
    const slide = () => Math.max(0, strip.scrollWidth - 390);

    function take_place(take, at) { // the walk has changed: the strip first, then the picture explains where it went
      const from = p.box(art), pill = LAB.html(`<li><b class="badge"><span>3</span></b>Langone Park</li>`); strip.append(pill); const over = slide(), badge = pill.firstElementChild, to = p.box(badge); to.x -= p.box(strip).x + over; // where its number will be once the strip has made room
      const room = on => { pill.style.visibility = on ? "visible" : "hidden"; if (p.calm) strip.style.transform = `translateX(${on ? -over : 0}px)`; }; take.flip("room", at, () => room(true), () => room(false), { waits: true });
      if (!p.calm) take.move(strip, { transform: `translateX(${-over}px)` }, { at, for: today ? 300 : DUR.base, name: "The strip makes room", ease: today ? "ease" : EASE.out });
      if (today) { take.move(pill, { opacity: 1, transform: "scale(1)" }, { from: { opacity: 0, transform: "scale(.96)" }, at, for: DUR.moderate, name: "A stop appears in the strip", calm: "fade" }); return done(take, at); }
      take.move(pill, { opacity: 1 }, { from: { opacity: 0 }, at, for: DUR.answer, ease: "ease", name: "The strip makes room", calm: "keep" });
      if (p.calm) { done(take, at); return { pill }; }
      const k = to.w / 60, fly = p.put(`<span class="idea-art flying-art" style="left:${from.x}px;top:${from.y}px">${art.innerHTML}</span>`);
      take.flip("fly", at, () => { fly.style.visibility = "visible"; }, () => { fly.style.visibility = "hidden"; }, { waits: true });
      take.move(fly, { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${k})`, borderRadius: "30px" }, { from: { transform: "translate(0px, 0px) scale(1)", borderRadius: "12px" }, at, for: DUR.large, ease: EASE.drawer, name: "Its picture takes the place" });
      take.move(badge, { opacity: 1 }, { from: { opacity: 0 }, at: at + DUR.large - 100, for: DUR.answer, ease: "ease", name: "It becomes stop 3" }).move(fly, { opacity: 0 }, { from: { opacity: 1 }, at: at + DUR.large - 100, for: DUR.answer, ease: "ease", name: "It becomes stop 3" });
      take.draw("art", q => { art.style.opacity = q <= 0 ? 1 : Math.max(0, (q * DUR.large - 140) / DUR.base); }, { at, for: DUR.large, ease: "linear", name: "The card settles" }).tidy(() => fly.remove()); done(take, at); // in the card until it sets off, then there's one of it
      return { fly, pill };
    }
    function done(take, at) {
      take.flip("card", at, () => { said.textContent = "Stop 3, added by you"; mark.innerHTML = icon("check", 20); p.focus(p.$(".idea"), add); act.style.visibility = "hidden"; p.$(".idea").classList.add("is-in"); why.textContent = ""; }, () => { said.textContent = "Ana suggested this, North End"; mark.innerHTML = icon("chevronRight", 18); act.style.visibility = "visible"; p.$(".idea").classList.remove("is-in"); }, { waits: true });
      if (!today) take.move(p.$(".edge.dashed"), { opacity: 0 }, { at, for: DUR.quick, ease: "ease", name: "The card settles", calm: "keep" }).move(p.$(".edge.solid"), { opacity: 1 }, { from: { opacity: 0 }, at, for: DUR.quick, ease: "ease", name: "The card settles", calm: "keep" }); else { take.flip("edge", at, () => { p.$(".edge.dashed").style.opacity = 0; p.$(".edge.solid").style.opacity = 1; }, () => { p.$(".edge.dashed").style.opacity = 1; p.$(".edge.solid").style.opacity = 0; }, { waits: true }); }
    }
    const no = "Couldn't reach the walk. Try again when you're back online.";
    return { do: {
      add() {
        if (state !== "open") return; const take = p.start("add"), at = ms(), fails = net() === "fails"; state = fails ? "open" : "in"; why.textContent = ""; why.style.opacity = 1;
        if (hopeful) { const flown = take_place(take, 0); if (fails) { // it has to come back out
            const shown = [flown.pill]; take.flip("back", at, () => { shown.forEach(el => { el.style.visibility = "hidden"; }); strip.style.transform = "none"; said.textContent = "Ana suggested this, North End"; mark.innerHTML = icon("chevronRight", 18); act.style.visibility = "visible"; p.$(".edge.dashed").style.opacity = 1; p.$(".edge.solid").style.opacity = 0; why.textContent = no; p.$(".idea").classList.remove("is-in"); }, () => { why.textContent = ""; }, { waits: true });
            take.tidy(() => flown.pill.remove()); } return; }
        wait(true); if (!today) { face("Adding…"); take.move(add.firstElementChild, { opacity: 1 }, { from: { opacity: 0 }, for: DUR.answer, ease: "ease", name: "Adding", calm: "keep" }); }
        take.draw("asking", () => {}, { for: at, ease: "linear", name: "The server is asked", calm: "keep" });
        if (!fails) { take_place(take, at); return; }
        take.flip("no", at, () => { wait(false); face("Add to the walk"); why.textContent = no; why.classList.toggle("is-far", today); }, () => { wait(true); if (!today) face("Adding…"); why.textContent = ""; }, { waits: true });
        if (!today) take.move(why, { opacity: 1 }, { from: { opacity: 0 }, at, for: DUR.answer, ease: "ease", name: "It says why, next to the button", calm: "keep" });
      },
      send() {
        const box = p.$(".box"); if (!box.textContent) return; const take = p.start("send"), at = ms(), fails = net() === "fails", text = box.textContent; box.textContent = "";
        const note = p.$(".sent").appendChild(LAB.html(`<div class="mine"><p class="bubble">${text}</p><p class="foot"></p></div>`)), foot = note.lastElementChild;
        if (!today) take.move(note, { opacity: 1, transform: "translateY(0px)" }, { from: { opacity: 0, transform: "translateY(8px)" }, name: "The message rises from the box", calm: "fade" });
        take.draw("asking", () => {}, { for: at, ease: "linear", name: "The server is asked", calm: "keep" });
        take.flip("answer", at, () => { foot.innerHTML = fails ? `<span class="bad">It didn't go.</span> <u>Send again</u>` : "10:24 AM, sent"; note.classList.toggle("is-bad", fails); }, () => { foot.textContent = "Sending…"; note.classList.remove("is-bad"); }, { waits: true });
      },
    } };
  },
});
})();
