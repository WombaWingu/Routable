"use client";

// The end of a walk's conversation: it keeps the newest words in view, and moves what you did yourself. It looks at the page just
// before and just after every change, so it goes by what has become true, never by a tap (DESIGN.md › Motion). What you say rises
// out of the box you wrote it in. A suggestion you said yes to loses its dashed edge where it stands, while its picture leaves for
// the number it has in the walk now. What you take back, and the buttons of what you've decided, fade first, then the rest closes
// up. What the others say or decide is simply there, and what you're reading stays where it is.

import { Component } from "react";
import { DUR, EASE, ghost, move, reducedMotion } from "./motion";

const CHANGES = ".suggested-place small, .suggested-place > svg"; // who suggested or added it, and the mark: new where they stand, never the old ones and the new at once
const SLIDE = "slide", RISE = 8, NEAR = 120; // px from the end that still count as being there
const at = el => el.getBoundingClientRect();
const slide = (el, axis, by, delay = 0) => { if (Math.abs(by) > .5) el.animate([{ transform: `translate${axis}(${by}px)` }, {}], { id: SLIDE, delay, duration: DUR.base, easing: EASE.out, fill: "backwards" }); };
const settle = els => { for (const el of els) for (const run of el.getAnimations()) if (run.id === SLIDE) run.cancel(); };

/** items, stops: the conversation and the walk. asked: your yes or no to a suggestion, on its way or refused (useTalk, app/walk-talk.jsx). */
export class TalkEnd extends Component {
  el = null;
  flying = new Set(); // pictures on their way: { copy, number, home }

  /** Down to the newest words. The room that was kept free under them goes. */
  toEnd() { this.el.style.height = ""; this.el.scrollIntoView({ block: "end" }); }

  parts() {
    const page = this.el.closest("dialog"), strip = page.querySelector(".talk-plan ol"), rows = [...page.querySelectorAll(".talk > li:not([inert])")];
    return { page, box: page.querySelector(".page-sheet-scroll"), strip, stops: [...strip?.children ?? []], rows, all: [page.querySelector(".talk-who"), ...rows] };
  }

  getSnapshotBeforeUpdate(before) {
    const { items, stops, asked, me } = this.props;
    if (before.items === items && before.stops === stops && before.asked === asked) return null;
    const { page, box, rows, all, stops: chips } = this.parts(), was = new Map(before.items.map((item, i) => [item.id, { ...item, row: rows[i] }]));
    const answered = items.filter(item => before.asked[item.id]?.waits && was.has(item.id) && (item.status !== was.get(item.id).status || asked[item.id]?.why));
    const decided = answered.filter(({ id, status }) => status !== was.get(id).status);
    // the pictures that leave now: of a stop that has just joined because you said yes, and only from where you can see it
    const top = at(page.querySelector(".talk-plan")).bottom, foot = at(box).bottom, leaving = new Map(), yours = new Set();
    for (const stop of stops) {
      if (before.stops.some(old => old.placeId === stop.placeId)) continue;
      const item = items.find(({ id, place, status, decided_by }) => place?.placeId === stop.placeId && status === "added" && decided_by === me && before.asked[id]?.waits === "add");
      if (!item) continue;
      yours.add(stop.placeId);
      const art = was.get(item.id)?.row.querySelector(".suggested-art"), from = art && at(art);
      if (from && from.top > top - 8 && from.bottom < foot + 8 && !reducedMotion()) leaving.set(stop.placeId, { art, from });
    }
    const took = before.items.filter(({ id, author, removed }) => author === me && !removed && (items.find(item => item.id === id)?.removed ?? true)); // you took your own words back
    const under = id => { const row = was.get(id).row; return at(row.querySelector(".comment-foot")).top - at(row).top; }; // what stands under the card, in its own row
    const seen = { answered, decided, leaving, yours, took, feet: new Map(answered.map(({ id }) => [id, under(id)])), scrolled: box.scrollTop, left: box.scrollHeight - box.scrollTop - box.clientHeight,
      tops: new Map(all.map(el => [el, at(el).top])), chips: new Map(chips.map(el => [el, at(el).left])) };
    for (const { id } of decided) {
      const old = ghost(was.get(id).row.querySelector(".suggested")); // the dashed edge and the buttons, over what's coming
      for (const el of old.querySelectorAll(CHANGES)) el.style.visibility = "hidden";
      if ([...leaving.values()].some(({ art }) => was.get(id).row.contains(art))) old.querySelector(".suggested-art").style.visibility = "hidden";
    }
    if (!reducedMotion()) for (const { id } of took) { // they and the question go first, then the rest closes up
      const { row } = was.get(id);
      for (const el of items.some(item => item.id === id) ? row.querySelectorAll(":scope > :not(.talk-day, .talk-name)") : [row]) ghost(el);
    }
    return seen;
  }

  componentDidUpdate(before, _state, was) {
    if (!was) return;
    const { items, stops, me } = this.props, { page, box, strip, stops: chips, rows, all } = this.parts(), less = reducedMotion(), last = items.at(-1);
    const said = last?.author === me && !before.items.some(item => item.id === last.id), took = was.took.length > 0;
    const row = id => rows[items.findIndex(item => item.id === id)];

    if (items.length > before.items.length && (!before.items.length || said || was.left < NEAR)) this.toEnd();
    else { // the end may have moved up: the room that's missing is made under it (counted to the end itself: a picture that's still fading reaches further)
      const high = at(this.el).bottom - at(box).top + box.scrollTop + parseFloat(getComputedStyle(box).paddingBottom), short = was.scrolled + box.clientHeight - high;
      if (short > .5) this.el.style.height = `${this.el.offsetHeight + short}px`;
      if (Math.abs(box.scrollTop - was.scrolled) > .5) box.scrollTop = was.scrolled;
    }
    for (const { id } of was.answered) {
      row(id)?.querySelector("[role=alert]")?.scrollIntoView({ block: "nearest" });
      if (document.activeElement === document.body) row(id)?.querySelector(".suggested-place")?.focus({ preventScroll: true }); // the button you pressed is gone, the place isn't
    }
    if (was.yours.size && strip) strip.scrollLeft = strip.scrollWidth; // the one you want to see

    // everything is measured where it will rest, then set going; a change that isn't about it lets what's on its way go on
    const moves = !less && (said || took || was.answered.length > 0), late = took || was.decided.length ? DUR.stagger : 0, strung = chips.length !== was.chips.size || chips.some(el => !was.chips.has(el));
    const feet = [...was.feet].map(([id, old]) => [row(id)?.querySelector(".comment-foot"), old]).filter(([el]) => el);
    if (moves) settle([...all, ...feet.map(([el]) => el)]);
    if (strung) settle(chips);
    const closes = feet.map(([el, old]) => old - (at(el).top - at(el.closest("li")).top));
    const tops = all.map(at), lefts = chips.map(el => at(el).left), numbers = chips.map(el => el.querySelector(".stop-badge")), homes = new Map(numbers.map(el => [el, at(el)])), view = at(box), paper = at(page);
    if (moves) all.reduce((by, el, i) => {
      const old = was.tops.get(el), fresh = old === undefined;
      by = fresh ? Math.max(by, RISE) : old - tops[i].top; // what's new comes along with the row over it
      if (tops[i].bottom + Math.max(by, 0) < view.top || tops[i].top + Math.min(by, 0) > view.bottom) return by; // nobody sees it
      slide(el, "Y", by, late);
      if (fresh) el.animate([{ opacity: 0 }, {}], { duration: DUR.answer, easing: "ease" });
      return by;
    }, 0);
    if (moves) feet.forEach(([el], i) => slide(el, "Y", closes[i], late));
    // no card any more: its author took the idea back while you were deciding
    for (const { id } of was.decided) for (const el of row(id)?.querySelector(".suggested:not([inert])")?.querySelectorAll(CHANGES) ?? []) el.animate([{ opacity: 0 }, {}], { duration: DUR.quick, easing: "ease" });
    if (moves) for (const { id } of was.took) for (const el of row(id)?.querySelectorAll(".talk-removed, .comment-foot:not([inert])") ?? [])
      el.animate([{ opacity: 0 }, {}], { delay: DUR.stagger, duration: DUR.answer, easing: "ease", fill: "backwards" });
    if (!strung) return;
    chips.reduce((by, el, i) => { // one string: the new stop comes in behind the one before it
      const old = was.chips.get(el), leaves = was.leaving.get(stops[i]?.placeId), fresh = old === undefined;
      by = fresh ? by : old - lefts[i];
      if (was.yours.size && !less) slide(el, "X", by);
      if (fresh) el.animate([{ opacity: 0 }, {}], { duration: leaves ? DUR.answer : DUR.quick, easing: "ease" });
      if (leaves) this.fly(leaves, numbers[i], homes.get(numbers[i]), paper);
      return by;
    }, 0);
    for (const flight of this.flying) if (homes.has(flight.number)) this.aim(flight, homes.get(flight.number)); // one that's in the air when the numbers move on goes where its own is now
  }

  fly({ art, from }, number, home, paper) {
    const copy = art.cloneNode(true), flight = { copy, number, from };
    for (const named of copy.querySelectorAll("[id]")) named.removeAttribute("id");
    copy.classList.add("idea-flies");
    Object.assign(copy.style, { left: `${from.left - paper.left}px`, top: `${from.top - paper.top}px` });
    this.el.closest("dialog").append(copy);
    this.aim(flight, home);
    this.flying.add(flight);
    // there's one picture, never two: the card's own comes back once this one is away, and the number takes over from it where it lands
    art.animate([{ opacity: 0 }, {}], { delay: 140, duration: DUR.base, easing: "ease", fill: "backwards" });
    number.animate([{ opacity: 0 }, {}], { delay: DUR.large - DUR.answer, duration: DUR.answer, easing: "ease", fill: "backwards" });
    move(copy, { opacity: 0 }, { at: DUR.large - DUR.answer, ms: DUR.answer, ease: "ease" }).then(() => { copy.remove(); this.flying.delete(flight); });
  }
  aim(flight, home) {
    const { copy, from } = flight, to = `translate(${home.left - from.left}px, ${home.top - from.top}px) scale(${home.width / from.width})`;
    if (flight.to === to) return;
    move(copy, { transform: to, borderRadius: "50%" }, { from: { transform: "none", borderRadius: getComputedStyle(copy).borderRadius }, ms: flight.to ? DUR.base : DUR.large, ease: EASE.drawer });
    flight.to = to;
  }

  render() { return <span ref={el => { this.el = el; }} className="talk-end"/>; }
}
