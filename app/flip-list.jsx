"use client";

// A list whose rows slide to their new places when the order changes: a row that joins drops in and glows for a moment,
// its neighbours make room, a row that leaves lets them close up. `order` is a string that changes with the order; each
// row carries data-key. `as="div"` holds several lists: a row that moves from one to another travels there (friends.jsx).
// Interrupting is fine: the next change starts from wherever the rows are by then.

import { Component } from "react";
import { DUR, EASE, reducedMotion } from "./motion";

export class FlipList extends Component {
  list = null;
  rows() { return this.list.querySelectorAll("[data-key]"); }
  tops() {
    const base = this.list.getBoundingClientRect().top; // against the list, so a scroll in between doesn't count
    return new Map([...this.rows()].map(row => [row.dataset.key, row.getBoundingClientRect().top - base]));
  }
  getSnapshotBeforeUpdate(before) { return before.order !== this.props.order && this.list ? this.tops() : null; }
  componentDidUpdate(_props, _state, before) {
    if (!before || !this.list) return;
    this.list.classList.remove("is-sorting"); // a drag that ends here hands its rows over
    for (const row of this.rows()) { row.style.transform = ""; for (const move of row.getAnimations()) move.cancel(); }
    const after = this.tops(), still = reducedMotion();
    for (const row of this.rows()) {
      const from = before.get(row.dataset.key), to = after.get(row.dataset.key);
      if (from === undefined) {
        row.animate([{ opacity: 0, ...(!still && { transform: "translateY(-10px) scale(.98)" }) }, { opacity: 1 }], { duration: DUR.moderate, easing: EASE.out });
        row.querySelector("[data-joins]")?.animate([{ backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-dark)" }, {}], { duration: 900, easing: EASE.inOut });
      } else if (!still && Math.abs(from - to) > 1) {
        row.animate([{ transform: `translateY(${from - to}px)` }, { transform: "none" }], { duration: DUR.base, easing: EASE.out });
      }
    }
  }
  render() {
    const { order: _order, listRef, as: List = "ol", children, ...rest } = this.props;
    return <List {...rest} ref={el => { this.list = el; if (listRef) listRef.current = el; }}>{children}</List>;
  }
}
