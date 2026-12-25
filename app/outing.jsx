"use client";

// What today's walk is for, beside the suggestions it changes: three chips (time, cost, mood), and one row that opens what
// you like in general. Nothing is asked before there are walks to look at, and nothing here has to be answered.
// Today's choices live only while the app is open; what you like is kept with your walks (profile.preferences).

import { Component, useEffect, useRef } from "react";
import { Icon } from "./icons";
import { DUR, ghost, move } from "./motion";
import { PageSheet } from "./page-sheet";
import { learnedLine } from "../lib/for-you.mjs";
import { BUFFER_MIN, BUFFERS } from "../lib/my-events.mjs";
import { BUDGETS, cleanPreferences, HOURS, INTERESTS, likesLine, likesSay } from "../lib/outing.mjs";

const hours = minutes => `${minutes / 60} ${minutes === 60 ? "hour" : "hours"}`;
const costs = budget => budget === 0 ? "Free" : Number.isFinite(budget) ? `Up to $${budget}` : "Any cost";
const roughHours = minutes => { const n = Math.round(minutes / 30) / 2; return `About ${n} ${n === 1 ? "hour" : "hours"}`; };

/** One question in one chip: a native select, as "Walking with" is. `unset` says what holds while nobody has answered; `usual`, for one that always has an answer, is the one we gave. */
function Picker({ icon, label, unset = null, value, usual = null, options, onChange }) {
  const set = value !== null && value !== undefined && value !== usual;
  return <label className={`chip company-picker${set ? " is-set" : ""}`}>
    <Icon name={icon} size={16}/>
    <select aria-label={label} value={set || !unset ? String(value) : ""} onChange={event => onChange(options.find(([id]) => String(id) === event.target.value)?.[0] ?? null)}>
      {unset && <option value="">{unset}</option>}
      {options.map(([id, text]) => <option key={id} value={String(id)}>{text}</option>)}
    </select>
    <Icon name="chevronDown" size={14}/>
  </label>;
}

const EARLY = { 0: "When it starts", 15: "15 min early", 30: "30 min early", 45: "45 min early" };
/** For a walk that ends at an event: how long before it starts you'd be at the door. */
export const EarlyPicker = ({ value, onChange }) => <Picker icon="arrive" label="Be there" value={value} usual={BUFFER_MIN} options={BUFFERS.map(minutes => [minutes, EARLY[minutes]])} onChange={onChange}/>;

/** limits: what walks are held to right now ({ minutes, budget }), so an unanswered chip says our own limit, never "any". */
export function OutingPickers({ today, limits, onToday, children }) {
  return <div className="outing-pickers" role="group" aria-label="For this walk">
    {children}
    <Picker icon="clock" label="Time, start to finish" unset={roughHours(limits.minutes)} value={today.minutes} options={HOURS.map(minutes => [minutes, hours(minutes)])} onChange={minutes => onToday({ minutes })}/>
    <Picker icon="ticket" label="Cost for each person, roughly" unset={`About $${Math.ceil(limits.budget / 5) * 5}`} value={today.budget} options={BUDGETS.map(budget => [budget, costs(budget)])} onChange={budget => onToday({ budget })}/>
    <Picker icon="star" label="In the mood for" unset="Any mood" value={today.mood} options={INTERESTS.map(({ key, label }) => [key, label])} onChange={mood => onToday({ mood })}/>
    {today.walking && <button type="button" className="chip outing-once" onClick={() => onToday({ walking: null })}>Longer stretches<Icon name="close" size={14}/><span className="sr-only">Stop allowing them</span></button>}
  </div>;
}

/** Nothing fits: which limit is in the way, and the one change that would help, as a button. help: whatWouldHelp's. */
export function NothingFits({ help, name, onToday }) {
  const [text, action] = { minutes: ["in that time", `Make it ${hours(help.value)}`], budget: ["at that cost", help.value === Infinity ? "Allow any cost" : `Go up to $${help.value}`],
    walking: ["without a longer stretch on foot", "Allow longer stretches"], all: ["all of that", "Use the usual limits"] }[help.limit];
  return <div className="outing-none">
    <p>Nothing open near {name} fits {text}.</p>
    <button type="button" className="plan-secondary" onClick={() => onToday(help.limit === "all" ? { minutes: null, budget: null } : { [help.limit]: help.value })}>{action}</button>
  </div>;
}

/** A place you chose that its hours say is closed when you'd get there. It stays yours; the swap is only an offer. */
export function ShutStop({ shut, onSwap }) {
  return <div className="outing-shut">
    <p className="plan-hours is-closed" role="status"><Icon name="clock" size={15}/>{shut.name} is closed when you’d get there.</p>
    {shut.instead && <button type="button" className="plan-swap" onClick={() => onSwap(shut.index, shut.instead)}>Swap for {shut.instead.name}</button>}
  </div>;
}

const Interests = ({ picked, onPick, className = "", label = "Interests", box = null }) => <div ref={box} className={`likes-chips ${className}`} role="group" aria-label={label}>{INTERESTS.map(({ key, label }) =>
  <button key={key} type="button" className="chip" aria-pressed={picked.includes(key)} onClick={() => onPick(picked.includes(key) ? picked.filter(item => item !== key) : [...picked, key])}>{label}</button>)}</div>;

/**
 * The head of the first screen's three walks: whose they are and why, and the interests that change them where they stand.
 * saved: what you like, or what your hearts and walks say (withLearned in lib/for-you.mjs). open: the interests are out;
 * until something is known they always are. A learned like isn't shown as pressed: you didn't press it.
 */
export function PickedHead({ saved, open, onPick, onToggle, onPast }) {
  const { likes } = cleanPreferences(saved), known = likes.length > 0, learned = saved?.learned, chips = useRef(null);
  useEffect(() => { // the interests were on screen and aren't any more: you've moved on down the list
    if (!open) return;
    let seen = false;
    const watch = new IntersectionObserver(([{ isIntersecting }]) => { if (isIntersecting) seen = true; else if (seen) onPast(); });
    watch.observe(chips.current);
    return () => watch.disconnect();
  }, [open]);
  return <>
    <div className="picked-head">
      <div><h2 id="right-now-title" className="list-title" tabIndex={-1}>{known ? "Picked for you" : "What do you like?"}</h2>
        <p role="status">{learned ? learnedLine(learned) : known ? `For ${likesSay(likes)}` : "Pick some, and these walks change to fit."}</p></div>
      {known && <button type="button" className="inline-link" aria-label={open ? undefined : "Change what you like"} onClick={onToggle}>{open ? "Done" : "Change"}</button>}
    </div>
    {(open || !known) && <Interests box={chips} className="chip-scroll" label="What you like" picked={learned ? [] : likes} onPick={onPick}/>}
  </>;
}

/** The row under the suggestions. It says what you've picked, what was learned, or that nothing has been, and opens the page below. */
export function LikesRow({ saved, onOpen }) {
  return <button type="button" className="likes-row" onClick={onOpen}>
    <Icon name="heart" size={18}/><span><strong>What you like</strong><small>{saved?.learned ? learnedLine(saved.learned) : likesLine(saved) ?? "Nothing picked, so these are a mix"}</small></span><Icon name="chevronRight" size={18}/></button>;
}

const Segments = ({ legend, note, value, options, onChange }) => {
  const id = `likes-${legend.toLowerCase().replace(/\W+/g, "-")}`;
  return <div className="settings-choice" role="group" aria-labelledby={id} aria-describedby={`${id}-note`}>
    <span><strong id={id}>{legend}</strong><small id={`${id}-note`}>{note}</small></span>
    <div className="theme-segments">{options.map(([id, label]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{label}</button>)}</div>
  </div>;
};
const WALKING_NOTE = { short: "Up to 30 minutes in all, 12 at a time", usual: "Up to an hour in all, 20 minutes at a time", long: "Up to an hour and a half in all, 40 minutes at a time" };
const PACE_NOTE = { slow: "A quarter longer at each stop", usual: "The usual time at each stop", quick: "A quarter less at each stop, so more of them" };

/** What you like, changed as you tap; closing it is all there is to do. onChange gets the whole answer. */
export function LikesPage({ saved, signedIn, onChange, onClose }) {
  const { likes, walking, pace } = cleanPreferences(saved), set = change => onChange({ likes, walking, pace, ...change });
  return <PageSheet title="What you like" onClose={onClose}>
    <p className="page-sheet-lede">Walks picked for you lean toward these. What you don’t pick still turns up.</p>
    <Interests picked={likes} onPick={likes => set({ likes })}/>
    <div className="settings-rows">
      <Segments legend="Walking" note={WALKING_NOTE[walking]} value={walking} options={[["short", "Short"], ["usual", "Usual"], ["long", "Long"]]} onChange={walking => set({ walking })}/>
      <Segments legend="Pace" note={PACE_NOTE[pace]} value={pace} options={[["slow", "Slow"], ["usual", "Usual"], ["quick", "Quick"]]} onChange={pace => set({ pace })}/>
    </div>
    {/* stays while the page is open, so it can't vanish from under the finger or the focus */}
    <button type="button" className="inline-link likes-clear" disabled={!likesLine(saved)} onClick={() => onChange({ likes: [], walking: "usual", pace: "usual" })}>Clear all</button>
    <p className="settings-note">{signedIn ? "Kept in your account with your walks." : "Kept in this browser with your walks."} Nobody else sees it.</p>
  </PageSheet>;
}

/**
 * New suggestions take the old ones' place (motion.md M17): the old set fades where it stood while the new one fades in,
 * together. `set` names what's shown; nothing plays while it stays the same, or when it first arrives.
 */
export class Swap extends Component {
  box = null;
  getSnapshotBeforeUpdate(before) {
    if (before.set === this.props.set || !before.set || !this.box) return null;
    ghost(this.box);
    return true;
  }
  componentDidUpdate(_props, _state, swapped) { if (swapped && this.box) move(this.box, { opacity: 1 }, { from: { opacity: 0 }, ms: DUR.quick, ease: "ease" }); }
  render() { return <div className="outing-swap"><div ref={el => { this.box = el; }} aria-busy={this.props.busy || undefined}>{this.props.children}</div></div>; }
}
