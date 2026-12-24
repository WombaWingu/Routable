"use client";

// Filter bar for the walk list: search, category chips with counts, a grouped Filters panel,
// and removable chips for what's active. The page applies the same filters to the map.
// onChange takes an updater (f => next) so quick taps never overwrite each other.

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Count } from "./count";
import { Icon } from "./icons";
import { FILTERS_DONE } from "./map-math";
import { DUR, ghost, slide } from "./motion";
import { LINES } from "./route-list";
import { CATEGORIES, FILTER_GROUPS, activeChips, emptyFilters, panelCount, toggleOption } from "../lib/route-filters.mjs";

const lineColor = id => LINES.find(line => line.id === id)?.color;
const groups = ids => ids.map(id => FILTER_GROUPS.find(group => group.id === id));
// The two questions almost everyone asks first (how long, how much); the rest wait behind "More filters".
const MAIN = groups(["time", "cost"]);
const MORE = groups(["when", "line", "with"]);

export function RouteFilters({ filters, onChange, counts, optionCounts = {}, resultCount, onExpand, beside = null, placeholder = "Walks, places", onLeave,
  recents = [], onRemoveRecent, onClearRecents }) {
  const [searching, setSearching] = useState(false); // the field has focus: an empty field shows recent searches
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const bar = useRef(null), panel = useRef(null), toggle = useRef(null);
  /** The panel comes in and the list below makes room; or it fades where it stood and the list closes up. */
  function unfold(next) {
    if (next === open) return;
    const top = () => bar.current.getBoundingClientRect().top, was = top(), focus = document.activeElement;
    const below = [panel.current, bar.current].flatMap(from => { const all = []; for (let el = from; (el = el.nextElementSibling);) all.push(el); return all; });
    slide(below, () => {
      const gone = open && ghost(panel.current);
      flushSync(() => setOpen(next));
      if (!gone) return;
      if (focus === document.body || panel.current.contains(focus)) toggle.current.focus({ preventScroll: true });
      bar.current.scrollIntoView({ block: "nearest", behavior: "instant" }); // far down the panel, the walks would show from their sixth
      gone.style.top = `${gone.offsetTop - top() + was}px`; // what fades stays where it was
    }, { ms: next ? DUR.base : DUR.exit });
    if (!next) window.dispatchEvent(new Event(FILTERS_DONE));
  }
  /** What stands over the search goes with its first letter and comes back with the last. The field stays where it is: Chrome sees to
   *  that by itself, but in Safari it was out of sight until the second letter. If the page was still gliding up to it, the place it's
   *  going to has moved as well: it sets off anew. */
  function search(query) {
    const top = () => bar.current.getBoundingClientRect().top, was = top(), at = window.scrollY;
    flushSync(() => onChange(f => ({ ...f, query })));
    for (const scroller of [window, bar.current.closest(".bottom-sheet")]) if (Math.abs(top() - was) >= 1) scroller.scrollBy({ top: top() - was, behavior: "instant" });
    if (window.scrollY !== at && bar.current.contains(document.activeElement)) onExpand?.(true);
  }
  const morePicked = filters.categories.length + MORE.reduce((sum, group) => sum + filters[group.id].length, 0);
  const showMore = moreOpen || morePicked > 0; // a filter that's on never hides
  const chips = [...filters.categories.map(value => ({ group: "categories", value, label: value })), ...activeChips(filters)];
  const inPanel = panelCount(filters);

  const groupFieldset = group => <fieldset key={group.id}>
    <legend>{group.label}</legend>
    <div>
      {group.options.map(option => {
        const on = filters[group.id].includes(option);
        const count = optionCounts[group.id]?.[option];
        return <button key={option} type="button" className="chip chip-tag" aria-pressed={on}
          disabled={count === 0 && !on} onClick={() => onChange(f => toggleOption(f, group.id, option))}>
          {group.id === "line" && <span className="line-dot" style={{ background: lineColor(option) }}/>}
          {group.labels?.[option] ?? option}{count != null && <span className="chip-count"><Count>{count}</Count></span>}
        </button>;
      })}
    </div>
  </fieldset>;

  // Categories live in the panel, so the first screen shows search, Filters, then walks.
  const picked = inPanel + filters.categories.length;
  // Escape closes from the toggle too, not only from inside the panel
  return <div ref={bar} className="route-filter-bar" onKeyDown={event => { if (event.key === "Escape") unfold(false); }}>
    <div className="filter-top">
      <div className="filter-search">
        <Icon name="search" size={17}/>
        <input type="search" value={filters.query} placeholder={placeholder}
          aria-label={placeholder === "Walks, places" ? "Search walks and places" : placeholder} onFocus={() => { setSearching(true); onExpand?.(true); }}
          onBlur={event => { const field = event.currentTarget; if (filters.query) setSearching(false); else setTimeout(() => setSearching(document.activeElement === field), 200); if (!filters.query.trim()) onLeave?.(); }} onChange={event => search(event.target.value)}/>
        {/* whoever was typing goes on typing: the keys stay up. From a keyboard this button had the focus, and it's gone in a moment */}
        {filters.query && <button type="button" aria-label="Clear search" onMouseDown={event => event.preventDefault()}
          onClick={({ currentTarget }) => { if (currentTarget === document.activeElement) currentTarget.previousElementSibling.focus(); search(""); }}><Icon name="close" size={15}/></button>}
      </div>
      {beside}
      <button ref={toggle} type="button" className={`filter-toggle ${picked ? "active" : ""}`} aria-expanded={open} aria-controls="filter-panel"
        onClick={() => { if (!open) onExpand?.(); unfold(!open); }}>
        <Icon name="sliders" size={16}/>Filters{picked > 0 && <span className="filter-badge"><Count>{picked}</Count></span>}
      </button>
    </div>

    {/* the field's blur waits a moment (and mouse-down doesn't blur), so tapping a recent lands before the list hides. Not with something
        typed: picking a result empties the field, and this list would flash up over the answer */}
    {searching && !filters.query && recents.length > 0 && <section className="recent-searches" aria-label="Recent searches">
      <div className="recent-head"><span>Recent</span>
        <button type="button" className="inline-link" onMouseDown={event => event.preventDefault()} onClick={onClearRecents}>Clear</button></div>
      <ul>{recents.map(query => <li key={query}>
        <button type="button" className="recent-pick" onMouseDown={event => event.preventDefault()} onClick={() => search(query)}>
          <Icon name="search" size={15}/>{query}</button>
        <button type="button" className="recent-remove" aria-label={`Remove ${query} from recent searches`}
          onMouseDown={event => event.preventDefault()} onClick={() => onRemoveRecent?.(query)}><Icon name="close" size={14}/></button>
      </li>)}</ul>
    </section>}

    <div ref={panel} className="filter-panel" id="filter-panel" hidden={!open}>
      <div className="filter-panel-head">
        <strong>Find a walk</strong>
      </div>
      {MAIN.map(groupFieldset)}
      <button type="button" className="filter-more" aria-expanded={showMore} aria-controls="filter-more"
        onClick={() => setMoreOpen(value => !value)}>
        More filters{morePicked > 0 && <span className="filter-badge"><Count>{morePicked}</Count></span>}
        {morePicked === 0 && <Icon name={showMore ? "chevronUp" : "chevronDown"} size={15}/>}{/* locked open while one of its filters is on */}
      </button>
      <div id="filter-more" hidden={!showMore}>
        <fieldset>
          <legend>Category</legend>
          <div>
            {CATEGORIES.map(category => <button key={category} type="button" className="chip chip-tag" aria-pressed={filters.categories.includes(category)}
              disabled={!counts[category] && !filters.categories.includes(category)}
              onClick={() => onChange(f => toggleOption(f, "categories", category))}>
              {category}<span className="chip-count"><Count>{counts[category]}</Count></span>
            </button>)}
          </div>
        </fieldset>
        {MORE.map(groupFieldset)}
      </div>
      {/* pinned to the bottom while the panel is open (the nav steps aside), so it's never scrolled away */}
      <div className="filter-footer">
        {picked > 0 && <button type="button" className="clear-filters" onClick={() => onChange(f => ({ ...emptyFilters, query: f.query }))}>Clear all</button>}
        <button type="button" className="plan-primary filter-show" onClick={() => unfold(false)}>
          <Count>{resultCount === 0 ? "No walks match" : `Show ${resultCount} ${resultCount === 1 ? "walk" : "walks"}`}</Count>
        </button>
      </div>
    </div>

    {/* below the panel: picking a filter never pushes the chips you're tapping */}
    {chips.length > 0 && <div className="filter-actions">
      {chips.map(chip => <button key={`${chip.group}:${chip.value}`} type="button" className="active-chip"
        aria-label={`Remove filter ${chip.label}`} onClick={() => onChange(f => toggleOption(f, chip.group, chip.value))}>
        {chip.group === "line" && <span className="line-dot" style={{ background: lineColor(chip.value) }}/>}{chip.label}<Icon name="close" size={13}/>
      </button>)}
      <button type="button" className="clear-filters" onClick={() => onChange(f => ({ ...emptyFilters, query: f.query }))}>Clear all</button>
    </div>}
  </div>;
}
