"use client";

// Filter bar for the walk list: search, category chips with counts, a grouped Filters panel,
// and removable chips for what's active. The page applies the same filters to the map.
// onChange takes an updater (f => next) so quick taps never overwrite each other.

import { useState } from "react";
import { Icon } from "./icons";
import { LINES } from "./route-list";
import { CATEGORIES, FILTER_GROUPS, activeChips, anyActive, emptyFilters, panelCount, toggleOption } from "../lib/route-filters.mjs";

const lineColor = id => LINES.find(line => line.id === id)?.color;
const groups = ids => ids.map(id => FILTER_GROUPS.find(group => group.id === id));
// The two questions a group actually asks first; the rest wait behind "More filters".
const MAIN = groups(["with", "cost"]);
const MORE = groups(["when", "time", "line"]);

export function RouteFilters({ filters, onChange, counts, optionCounts = {}, resultCount }) {
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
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
          {group.labels?.[option] ?? option}{count != null && <span className="chip-count">{count}</span>}
        </button>;
      })}
    </div>
  </fieldset>;

  // Categories live in the panel, so the first screen shows search, Filters, then walks.
  const picked = inPanel + filters.categories.length;
  return <div className="route-filter-bar">
    <div className="filter-top">
      <div className="filter-search">
        <Icon name="search" size={17}/>
        <input type="search" value={filters.query} placeholder="Search walks, places, neighborhoods"
          aria-label="Search walks and places" onChange={event => onChange(f => ({ ...f, query: event.target.value }))}/>
        {filters.query && <button type="button" aria-label="Clear search" onClick={() => onChange(f => ({ ...f, query: "" }))}><Icon name="close" size={15}/></button>}
      </div>
      <button type="button" className={`filter-toggle ${picked ? "active" : ""}`} aria-expanded={open} aria-controls="filter-panel" onClick={() => setOpen(value => !value)}>
        <Icon name="sliders" size={16}/>Filters{picked > 0 && <span className="filter-badge">{picked}</span>}
      </button>
    </div>

    <div className="filter-panel" id="filter-panel" hidden={!open}>
      <div className="filter-panel-head">
        <strong>Find a walk</strong>
      </div>
      {MAIN.map(groupFieldset)}
      <button type="button" className="filter-more" aria-expanded={showMore} aria-controls="filter-more"
        onClick={() => setMoreOpen(value => !value)}>
        More filters{morePicked > 0 && <span className="filter-badge">{morePicked}</span>}
        {morePicked === 0 && <Icon name={showMore ? "chevronUp" : "chevronDown"} size={15}/>}{/* locked open while one of its filters is on */}
      </button>
      <div id="filter-more" hidden={!showMore}>
        <fieldset>
          <legend>Category</legend>
          <div>
            {CATEGORIES.map(category => <button key={category} type="button" className="chip chip-tag" aria-pressed={filters.categories.includes(category)}
              disabled={!counts[category] && !filters.categories.includes(category)}
              onClick={() => onChange(f => toggleOption(f, "categories", category))}>
              {category}<span className="chip-count">{counts[category]}</span>
            </button>)}
          </div>
        </fieldset>
        {MORE.map(groupFieldset)}
      </div>
      <button type="button" className="plan-primary filter-show" onClick={() => setOpen(false)}>
        {resultCount === 0 ? "No walks match" : `Show ${resultCount} ${resultCount === 1 ? "walk" : "walks"}`}
      </button>
    </div>

    {/* below the panel: picking a filter never pushes the chips you're tapping */}
    {anyActive(filters) && <div className="filter-actions">
      {chips.map(chip => <button key={`${chip.group}:${chip.value}`} type="button" className="active-chip"
        aria-label={`Remove filter ${chip.label}`} onClick={() => onChange(f => toggleOption(f, chip.group, chip.value))}>
        {chip.group === "line" && <span className="line-dot" style={{ background: lineColor(chip.value) }}/>}{chip.label}<Icon name="close" size={13}/>
      </button>)}
      <button type="button" className="clear-filters" onClick={() => onChange(emptyFilters)}>Clear all</button>
    </div>}
  </div>;
}
