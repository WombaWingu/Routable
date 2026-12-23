"use client";

// A list whose rows slide to their new places when the order changes: a row that leaves fades where it stood, the others close up or
// make room, and a row that joins rises into it and glows for a moment. What stands round the list goes along: what's under it always,
// what's over it when the page gets too short for where you are and the browser pulls all of it down. `order` is a string that changes
// with the order; each row carries data-key, `lead` is the key of the one you moved. `as="div"` holds several lists: a row that moves
// from one to another travels there (friends.jsx). Interrupting is fine: the next change starts from wherever the rows are by then.

import { Component } from "react";
import { DUR, EASE, move, reducedMotion } from "./motion";

const SLIDE = "slide"; // the name of our own movements: a button by the list keeps its others

export class FlipList extends Component {
  list = null;
  /** The rows by key and what stands round the list, except a bar that keeps to the screen's edge. */
  parts() {
    const round = [...this.list.parentNode.children].filter(el => el !== this.list && getComputedStyle(el).position !== "sticky");
    return new Map([...[...this.list.querySelectorAll("[data-key]")].map(row => [row.dataset.key, row]), ...round.map(el => [el, el])]);
  }
  getSnapshotBeforeUpdate(before) {
    return before.order !== this.props.order && this.list ? new Map([...this.parts()].map(([key, el]) => [key, { el, box: el.getBoundingClientRect() }])) : null;
  }
  componentDidUpdate(_props, _state, before) {
    if (!before || !this.list) return;
    const parts = this.parts(), less = reducedMotion(), ms = this.list.classList.contains("is-sorting") ? DUR.quick : DUR.base; // let go, a row has less far to go
    this.list.classList.remove("is-sorting"); // a drag that ends here hands its rows over
    for (const [key, el] of parts) {
      for (const run of el.getAnimations()) if (key !== el || run.id === SLIDE) run.cancel();
      if (key !== el) el.style.transform = "";
    }
    const list = this.list.getBoundingClientRect(), after = new Map([...parts].map(([key, el]) => [key, el.getBoundingClientRect()]));
    for (const [key, el] of parts) {
      const was = before.get(key)?.box, now = after.get(key);
      if (was) { // a row by its foot: the first one has no walking time over it, and its card shouldn't jump for that
        const by = key === el ? was.top - now.top : was.bottom - now.bottom, over = key === this.props.lead ? { zIndex: 1 } : {};
        if (!less && now.height > was.height + 1) el.querySelector("[data-joins]")?.previousElementSibling?.animate({ opacity: [0, 1] }, { duration: DUR.quick, easing: "ease" }); // first no longer, it has one now
        if (!less && Math.abs(by) > .5) el.animate([{ transform: `translateY(${by}px)`, ...over }, { transform: "none", ...over }], { id: SLIDE, duration: ms, easing: EASE.out });
      } else if (key !== el) {
        el.animate([{ opacity: 0, ...(!less && { transform: "translateY(8px)" }) }, {}], less ? { duration: DUR.quick, easing: "ease" } : { duration: DUR.base, delay: DUR.stagger, easing: EASE.out, fill: "backwards" });
        if (!less) el.querySelector("[data-joins]")?.animate([{ backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-dark)" }, {}], { duration: DUR.moment, easing: EASE.inOut });
      }
    }
    if (!less) for (const [key, { el, box }] of before) if (key !== el && !parts.has(key)) { // React has let go of it: it's a picture now
      el.inert = true;
      el.setAttribute("aria-hidden", "true");
      el.removeAttribute("data-key");
      Object.assign(el.style, { position: "absolute", left: `${box.left - list.left}px`, top: `${box.top - list.top}px`, width: `${box.width}px`, transform: "none" });
      this.list.prepend(el); // under the ones that take its place
      move(el, { opacity: 0 }, { ms: DUR.answer, ease: "ease" }).then(() => el.remove());
    }
  }
  render() {
    const { order: _order, lead: _lead, listRef, as: List = "ol", children, ...rest } = this.props;
    return <List {...rest} ref={el => { this.list = el; if (listRef) listRef.current = el; }}>{children}</List>;
  }
}
