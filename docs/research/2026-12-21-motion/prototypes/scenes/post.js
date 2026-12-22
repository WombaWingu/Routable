"use strict";
(() => {
const { icon, art, badge, words } = PARTS, { DUR, EASE } = LAB;
const FOOT = '<g class="foot-l"><ellipse cx="7.6" cy="13.4" rx="2.7" ry="4.3" transform="rotate(-8 7.6 13.4)"/><ellipse cx="8.4" cy="20.2" rx="1.9" ry="1.7"/></g><g class="foot-r"><ellipse cx="16.4" cy="6.4" rx="2.7" ry="4.3" transform="rotate(8 16.4 6.4)"/><ellipse cx="15.6" cy="13.2" rx="1.9" ry="1.7"/></g>';
const HERO = 350, CARD = 232;

LAB.scene({
  id: "post", group: 3, title: "Opening a friend's walk",
  lead: "Scrolling the Feed should cost nothing, so nothing in it moves until you ask. When you open a walk, its picture and its name are the two things you were looking at, so those two come with you. And they go home when you leave.",
  today: "Opening is one of the best movements in the app: the picture grows into the page in 340 ms and the rest follows. Closing forgets all that and fades the page out in 150 ms. The reaction gets a tint and nothing else.",
  change: "Opening keeps the picture and lets the name travel too. Closing puts the picture back into its card, faster than it came. I'd walk this is answered with two footsteps, left then right.",
  tries: ["Open the post, then close it straight away.", "Tap I'd walk this on and off.", "Compare with a page that slides in from the side."],
  versions: [
    { id: "today", name: "Today", note: "A lovely way in, and a plain fade out." },
    { id: "carry", name: "There and back", pick: true, note: "Picture and name come with you, and the picture goes home." },
    { id: "slide", name: "Page slides over", note: "Familiar, but the picture is swapped for a copy of itself." },
  ],
  compare: ["today", "carry"],
  demo: [["walkthis", undefined, 900], ["open", undefined, 1100], ["close", undefined, 900], ["walkthis", undefined, 700]],
  spec: [["Picture", "from card to top of page, 340 ms, sheet curve"], ["Name", "with it, 28 to 36 px. If it needs another line on the page, it fades in instead"], ["The rest", "from 100 ms, one 160 ms fade, all together"], ["Closing", "picture home in 200 ms, everything else out in 100 ms"], ["Card scrolled out of sight", "no journey: the page fades out in 150 ms"], ["Feed", "same scroll place; cards never fade in again on a switch"], ["I'd walk this", "left foot, then right 100 ms later, 100 ms each; count's digit crosses"], ["Taking it back", "100 ms fade"], ["Less motion", "160 ms cross-fade both ways; footsteps simply there"]],
  build(p) {
    const today = p.is === "today", say = kind => today ? "" : kind, react = where => `<button type="button" class="react" data-do="walkthis" data-press="${say("chip")}" aria-pressed="false"><span class="react-mark">${icon("walk", 19)}<svg class="feet" width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">${FOOT}</svg></span>I'd walk this<span class="react-n">3</span></button>${where}`;
    p.put(`<div class="feedpage"><div class="plain"><h1>Feed</h1><div class="segments"><span class="is-on">Friends</span><span>Community</span></div><div class="who"><i>A</i><b>Ana</b><small>Dec 20, Back Bay</small></div></div>
      <button type="button" class="post-open" data-do="open" data-press="${say("link")}"><span class="post-art slot">${art("brownstones")}</span><h2 class="slot-name">Copley and Newbury</h2></button><p class="post-say">From Boston Public Library to Public Garden. 2 stops, about 45 min.</p><div class="post-do">${react(`<button type="button" class="link">${icon("talk", 19)}2</button><button type="button" class="link save-it">${icon("bookmark", 18)}Save</button>`)}</div></div>`);
    p.root.append(LAB.html(PARTS.tabbar("Feed")));
    const page = p.put(`<article class="openpost" hidden><div class="openpost-back"></div><div class="hero-pic"><div class="hero-in">${art("brownstones")}</div></div><button type="button" class="round openpost-close" data-do="close" data-press="round" aria-label="Back to the Feed">${icon("arrowLeft", 19)}</button><h1 class="hero-name">Copley and Newbury</h1><div class="hero-rest"><div class="who"><i>A</i><b>Ana</b><small>Dec 20, Back Bay, 2 stops, about 45 min</small></div><button type="button" class="primary" data-press="btn">${icon("walk", 18)}Walk this</button><p class="small-head">The walk</p><div class="stopline">${badge(1)}Boston Public Library</div><div class="stopline">${badge(2)}Public Garden</div></div></article>`);
    const pic = p.$(".hero-pic"), inner = p.$(".hero-in"), name = p.$(".hero-name"), rest = p.$(".hero-rest"), back = p.$(".openpost-back"), exit = p.$(".openpost-close"), slot = p.$(".slot"), slotName = p.$(".slot-name"); let open = false, liked = false;
    const home = () => { const a = p.box(slot), b = p.box(slotName), side = (HERO - a.h) / 2; return { pic: { transform: `translateY(${a.y + a.h / 2 - HERO / 2}px)`, clipPath: `inset(${side}px 16px ${side}px 16px round 18px)` }, inner: { transform: `scale(${a.h / HERO})` }, name: { transform: `translate(0px, ${b.y - (HERO + 22)}px) scale(.778)` } }; };
    const empty = on => { slot.style.visibility = slotName.style.visibility = on ? "hidden" : "visible"; }; // while they travel there is one picture and one name, not two
    const full = { pic: { transform: "translateY(0px)", clipPath: "inset(0px 0px 0px 0px round 0px)" }, inner: { transform: "scale(1)" }, name: { transform: "translate(0px, 0px) scale(1)" } };
    return { do: {
      open() {
        if (open) return; const take = p.start("open"), from = home(); open = true; page.hidden = false; page.inert = false; p.focus(exit); page.style.opacity = 1; page.style.transform = "none";
        if (p.is === "slide") { Object.assign(pic.style, full.pic); take.move(page, { transform: "translateX(0px)" }, { from: { transform: "translateX(390px)" }, for: 320, ease: EASE.drawer, name: "A page slides over", calm: "fade" }); return; }
        take.move(back, { opacity: 1 }, { from: { opacity: 0 }, for: DUR.answer, ease: "ease", name: "The Feed steps out" });
        take.move(pic, full.pic, { from: from.pic, for: DUR.large, ease: EASE.drawer, name: "The picture opens out", calm: "fade" }).move(inner, full.inner, { from: from.inner, for: DUR.large, ease: EASE.drawer, name: "The picture opens out" });
        if (today) { take.move(name, { opacity: 1, transform: "translateY(0px)" }, { from: { opacity: 0, transform: "translateY(12px)" }, at: 90, for: DUR.moderate, name: "The rest follows" }).move(rest, { opacity: 1, transform: "translateY(0px)" }, { from: { opacity: 0, transform: "translateY(12px)" }, at: 90, for: DUR.moderate, name: "The rest follows" }); take.move(exit, { opacity: 1 }, { from: { opacity: 0 }, at: 90, for: DUR.moderate, name: "The rest follows" }); return; }
        empty(true); take.move(name, { ...full.name, opacity: 1 }, { from: { ...from.name, opacity: 1 }, for: DUR.large, ease: EASE.drawer, name: "Its name comes too" });
        take.move(rest, { opacity: 1 }, { from: { opacity: 0 }, at: 100, for: DUR.quick, ease: "ease", name: "Everything else" }).move(exit, { opacity: 1 }, { from: { opacity: 0 }, at: 100, for: DUR.quick, ease: "ease", name: "Everything else" });
      },
      close() {
        if (!open) return; const take = p.start("close"), to = home(); open = false; page.inert = true; p.focus(p.$(".post-open")); const hide = () => { if (!open) page.hidden = true; };
        if (today) { take.move(page, { opacity: 0 }, { for: DUR.exit, ease: "ease", name: "The page fades" }).tidy(hide); return; }
        if (p.is === "slide") { take.move(page, { transform: "translateX(390px)" }, { for: DUR.base, ease: EASE.drawer, name: "The page slides away", calm: "fade" }).tidy(hide); return; }
        for (const el of [rest, exit]) take.move(el, { opacity: 0 }, { for: DUR.answer, ease: "ease", name: "Everything else goes first" });
        take.move(back, { opacity: 0 }, { at: 50, for: DUR.quick, ease: "ease", name: "The Feed is there again" }).move(pic, to.pic, { for: DUR.base, ease: EASE.drawer, name: "The picture goes home" }).move(inner, to.inner, { for: DUR.base, ease: EASE.drawer, name: "The picture goes home" }).move(name, to.name, { for: DUR.base, ease: EASE.drawer, name: "The picture goes home" });
        take.flip("home", 241, () => { page.style.opacity = 0; empty(false); }, () => { page.style.opacity = 1; empty(true); }).tidy(hide);
      },
      walkthis() {
        const take = p.start("walkthis"), el = p.$(".react"), feet = p.$$(".feet g"), man = p.$(".react .icon"); liked = !liked; const change = () => el.setAttribute("aria-pressed", liked), n = p.$(".react-n");
        if (today) { change(); n.textContent = liked ? 4 : 3; if (liked) take.move(n, { opacity: 1 }, { from: { opacity: 0 }, for: DUR.quick, ease: "ease", name: "The count fades in", calm: "keep" }).move(el, { opacity: 1 }, { from: { opacity: .6 }, for: DUR.base, name: "A tint comes up" }); return; }
        take.restyle(el, change, ["backgroundColor", "color"], { name: "It takes its colour" }); words(take, n, String(liked ? 4 : 3), { name: "The count's digit" });
        take.move(man, { opacity: liked ? 0 : 1 }, { for: DUR.answer, ease: "ease", name: liked ? "The walker steps off" : "The footsteps fade", calm: "keep" });
        feet.forEach((foot, i) => take.move(foot, { opacity: liked ? 1 : 0 }, { at: liked ? 50 + i * 100 : 0, for: DUR.answer, ease: "ease", name: liked ? (i ? "Right foot" : "Left foot") : "The footsteps fade", calm: "keep" }).move(foot, { transform: "translateY(0px) scale(1)" }, { from: { transform: "translateY(3px) scale(.8)" }, at: liked ? 50 + i * 100 : 0, for: liked ? DUR.answer : 1, name: liked ? (i ? "Right foot" : "Left foot") : "" }));
      },
    } };
  },
});
})();
