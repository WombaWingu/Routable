"use client";

// Planning a walk together: what's in it, always in sight, over the conversation about it. A suggested place is a thing
// you can open, add or turn down, not a link; it joins the walk only when someone who may change the walk adds it.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ConfirmStep } from "./confirm-step";
import { Icon } from "./icons";
import { reducedMotion } from "./motion";
import { PageSheet } from "./page-sheet";
import { AddStop } from "./plan-editor";
import { ReportReasons } from "./shared-walk";
import { RoutePicture } from "./your-map";
import { isRefused, lobbyError } from "../lib/lobby.mjs";
import { areaAt } from "../lib/area-shapes.mjs";
import { report } from "../lib/social.mjs";
import { conversation, decidePlace, loadTalk, markSeen, removeMessage, seenAt, sendMessage, subscribeTalk, unreadIn, withRow } from "../lib/talk.mjs";
import { dropItem, isFresh, keepDraft, keepItem, kept } from "../lib/unsent.mjs";

const ASK_AGAIN_MS = 15_000; // when live changes aren't arriving
const nameOf = person => person?.display_name?.trim() || person?.username || "Someone who left";

/**
 * The conversation of one walk, for as long as it's being edited: what's said, what's on its way, what didn't make it.
 * onAsk(): look at the walk itself again too; it's called when live changes may have been missed, or you were refused.
 */
export function useTalk(client, lobbyId, me, onAsk) {
  const [rows, setRows] = useState([]), [outbox, setOutbox] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [seen, setSeen] = useState(null);
  const id = client && lobbyId ? lobbyId : null;
  const now = useRef(id); now.current = id;
  const ask = useRef(onAsk); ask.current = onAsk;

  const load = useCallback(() => !id ? null : loadTalk(client, id).then(found => { if (now.current === id) { setRows(found); setStatus("ready"); } },
    () => { if (now.current === id) setStatus(old => old === "ready" ? old : "error"); }), [client, id]);
  useEffect(() => {
    const waiting = id ? kept("talk", id, me)?.items ?? [] : []; // from last time: what's recent goes now, the rest is yours to send
    setRows([]); setOutbox(waiting.map(item => ({ ...item, state: "failed", why: "Not sent yet." }))); setStatus("loading"); setSeen(id ? seenAt(id) : null);
    if (!id) return;
    waiting.filter(item => isFresh(item)).forEach(item => void post(item));
    let live = false;
    void load();
    const visible = () => { if (document.visibilityState === "visible") { void load(); ask.current?.(); } };
    const timer = setInterval(() => { if (!live) visible(); }, ASK_AGAIN_MS);
    const stop = subscribeTalk(client, id, { onChange: row => setRows(old => withRow(old, row)), onUp: up => { live = up; if (up) void load(); } }); // again once live: nothing said in between is missed
    document.addEventListener("visibilitychange", visible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", visible); stop(); };
  }, [client, id, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const post = useCallback(async item => {
    setOutbox(old => [...old.filter(other => other.id !== item.id), { ...item, state: "sending", why: "" }]);
    const { state, why, refused: before, ...words } = item;
    keepItem("talk", id, me, words); // until it's there, or taken back
    try {
      const row = await sendMessage(client, id, item);
      dropItem("talk", id, me, item.id);
      if (now.current !== id) return;
      setRows(old => withRow(old, row)); // someone suggested that place first: theirs comes back, and yours isn't said twice
      setOutbox(old => old.filter(other => other.id !== item.id));
    } catch (error) {
      const refused = isRefused(error);
      if (refused) dropItem("talk", id, me, item.id);
      setOutbox(old => old.map(other => other.id === item.id ? { ...other, state: "failed", why: lobbyError(error), refused } : other));
      if (refused) ask.current?.(); // taken off the walk, perhaps, or it ended
    }
  }, [client, id, me]);
  const waiting = useRef(outbox); waiting.current = outbox;
  useEffect(() => { // back online: what didn't make it goes out by itself, unless it was refused
    const retry = () => waiting.current.filter(item => item.state === "failed" && !item.refused).forEach(post);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [post]);

  const read = useCallback(() => {
    const last = rows.at(-1)?.created_at;
    if (id && last && last !== seen) { markSeen(id, last); setSeen(last); }
  }, [id, rows, seen]);
  return {
    items: useMemo(() => conversation(rows, outbox), [rows, outbox]), status, load, read, unread: unreadIn(rows, me, seen),
    say: ({ body = null, place = null }) => void post({ id: crypto.randomUUID(), author: me, body, place, status: place ? "suggested" : null, created_at: new Date().toISOString() }),
    again: post, forget: item => { dropItem("talk", id, me, item.id); setOutbox(old => old.filter(other => other.id !== item.id)); },
    remove: async item => { await removeMessage(client, item.id); await load(); },
    decide: async (item, add) => { const result = await decidePlace(client, item.id, add); await load(); return result; },
  };
}

const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric" });
const dayOf = at => day.format(new Date(at));

/** The way in, from the walk being edited: the last thing said, and how much of it is new. */
export function TalkButton({ talk, people, me, onOpen }) {
  const last = talk.items.filter(item => !item.removed).at(-1);
  const who = last && (last.author === me ? "You" : nameOf(people.find(person => person.user_id === last.author)));
  return <button type="button" className="talk-open" onClick={onOpen}>
    <Icon name="talk" size={20}/>
    <span><strong>Conversation</strong><small>{!last ? "Agree on a time, suggest a place" : last.place ? `${who} suggested ${last.place.name}` : `${who}: ${last.body}`}</small></span>
    {talk.unread > 0 && <span className="nav-count" aria-label={`${talk.unread} new`}>{talk.unread}</span>}
    <Icon name="chevronRight" size={18}/>
  </button>;
}

/**
 * stops: the walk as it is now (it changes under the conversation). canEdit: may you change it, or only suggest?
 * onBlock(id): block someone from what they said (null for a guest, who has no account to do it with).
 * search: { nearby, places, canSearchGoogle, resolve(result) } for suggesting a place. beforeDecide(): your own last change goes out first. onDecide(row): the walk as it is after.
 */
export function WalkTalk({ client, talk, lobby, stops, people, me, canEdit, search, beforeDecide, onDecide, onPlace, onBlock = null, onClose }) {
  const [draft, putDraft] = useState(() => kept("talk", lobby.id, me)?.draft ?? ""), [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(null), [notice, setNotice] = useState(""), [acting, setActing] = useState(null); // { id, kind: "report" | "remove" }
  const end = useRef(null), field = useRef(null), id = useId();
  const byId = useMemo(() => new Map(people.map(person => [person.user_id, person])), [people]);
  const joined = people.filter(person => person.status === "joined");
  const { items, read } = talk;
  const setDraft = words => { putDraft(words); keepDraft("talk", lobby.id, me, words); }; // still here when you come back

  const strip = useRef(null), had = useRef(stops.length);
  useEffect(() => { // a stop that was just added is the one you want to see
    if (stops.length > had.current) strip.current?.scrollTo({ left: strip.current.scrollWidth, behavior: reducedMotion() ? "auto" : "smooth" });
    had.current = stops.length;
  }, [stops.length]);

  // the newest words stay in view, unless you've scrolled up to read; yours always bring you down
  const count = useRef(0);
  useEffect(() => {
    const box = end.current?.closest(".page-sheet-scroll"), last = items.at(-1);
    const near = box && box.scrollHeight - box.scrollTop - box.clientHeight < 220;
    if (items.length > count.current && (!count.current || near || last?.author === me)) end.current?.scrollIntoView({ block: "end" });
    count.current = items.length;
    read();
  }, [items, me, read]);

  const suggestButton = useRef(null); // what had the focus is gone (a picked place, a decided suggestion): it stays in this page
  useEffect(() => { if (document.activeElement === document.body) suggestButton.current?.focus({ preventScroll: true }); }, [items, picking, busy]);

  function submit(event) {
    event.preventDefault();
    if (!draft.trim()) return;
    talk.say({ body: draft.trim() });
    setDraft(""); setNotice("");
    field.current?.focus();
  }
  async function run(item, task) {
    setBusy(item.id); setNotice("");
    try { await task(); setActing(null); } catch (error) { setNotice(lobbyError(error)); } finally { setBusy(null); }
  }
  async function suggest(found) {
    setPicking(false); setNotice("");
    try {
      const place = await search.resolve(found);
      if (stops.some(stop => stop.placeId === place.placeId)) { setNotice(`${place.name} is already in the walk.`); return; }
      talk.say({ place });
    } catch { setNotice(`Couldn’t find ${found.name} on the map. Try again.`); }
  }

  return <PageSheet title={lobby.title} className="walk-talk" onClose={onClose} foot={<div className="talk-foot">
    {picking && <div className="talk-pick"><div className="talk-pick-head"><strong>Suggest a place</strong><button type="button" className="inline-link" onClick={() => setPicking(false)}>Cancel</button></div>
      <AddStop nearby={search.nearby} catalogPlaces={search.places} canSearchGoogle={search.canSearchGoogle} onAdd={suggest} onAddSearch={suggest}/></div>}
    <form className="comment-form" onSubmit={submit}>
      <button ref={suggestButton} type="button" className="talk-suggest" aria-expanded={picking} aria-label="Suggest a place" onClick={() => setPicking(open => !open)}><Icon name="arrive" size={20}/></button>
      <label className="sr-only" htmlFor={id}>Message</label>
      <textarea ref={field} id={id} rows={1} maxLength={500} value={draft} placeholder="Message" onChange={event => setDraft(event.target.value)}
        onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event); }}/>
      <button type="submit" className="send-button" aria-label="Send" disabled={!draft.trim()}><Icon name="send" size={20}/></button>
    </form></div>}>
    <section className="talk-plan" aria-label={`The walk so far, ${stops.length} ${stops.length === 1 ? "stop" : "stops"}`}>
      {stops.length ? <ol ref={strip} tabIndex={0} aria-label="Stops">{stops.map((stop, i) => <li key={stop.placeId ?? stop.name}><span className="stop-badge" aria-hidden="true">{i + 1}</span>{stop.name}</li>)}</ol>
        : <p>No stops yet.</p>}
    </section>
    <p className="talk-who">{joined.length > 1 ? `Only the ${joined.length} people on this walk can read this.` : "Nobody else has joined yet. They’ll see what you write here once they do."}</p>
    {talk.status === "loading" && <p className="feed-status" role="status">Loading…</p>}
    {talk.status === "error" && <p className="feed-status is-error" role="alert">Couldn’t load the conversation. <button type="button" className="inline-link" onClick={talk.load}>Try again</button></p>}
    <div role="log" aria-label="Conversation"><ol className="talk">{items.map((item, i) => {
      const before = items[i - 1], mine = item.author === me, person = byId.get(item.author);
      const newDay = !before || dayOf(before.created_at) !== dayOf(item.created_at);
      const follows = !newDay && before.author === item.author && !before.place && !item.place;
      return <li key={item.id} className={`${mine ? "is-mine" : ""} ${follows ? "follows" : ""}`} data-state={item.state}>
        {newDay && <p className="talk-day">{dayOf(item.created_at)}</p>}
        {!follows && !mine && <strong className="talk-name">{nameOf(person)}</strong>}
        {item.removed ? <p className="talk-removed">Message removed</p>
          : item.place ? <Suggestion {...{ item, mine, canEdit, stops, onPlace }} who={mine ? "You" : nameOf(person)} by={item.decided_by === me ? "you" : nameOf(byId.get(item.decided_by))} busy={busy === item.id}
              onDecide={add => run(item, async () => { await beforeDecide(); const result = await talk.decide(item, add); onDecide(result.lobby); if (!result.applied) setNotice("Someone else had already decided that one."); })}/>
          : <p className="talk-words">{item.body}</p>}
        <div className="comment-foot">
          {item.state === "sending" ? <small role="status">Sending…</small>
            : item.state === "failed" ? <><small className="is-failed" role="alert">{item.why}</small>{!item.refused && <button type="button" className="inline-link" onClick={() => talk.again(item)}>Send again</button>}
              <button type="button" className="inline-link" onClick={() => { if (item.body) setDraft(item.body); talk.forget(item); }}>{item.body ? "Take it back" : "Dismiss"}</button></>
            : <><small>{clock.format(new Date(item.created_at))}{mine && !item.removed && items.slice(i + 1).every(next => next.author !== me) && ", sent"}</small>
              {!item.removed && !(mine && item.status === "added") && <button type="button" className="inline-link" aria-label={mine ? "Remove this message" : `${onBlock ? "Report or block" : "Report"} ${nameOf(person)}’s message`} onClick={() => setActing({ id: item.id, kind: mine ? "remove" : "report" })}>{mine ? "Remove" : onBlock ? "Report or block" : "Report"}</button>}</>}
        </div>
        {acting?.id === item.id && (acting.kind === "report" ? <ReportReasons onDone={() => setActing(null)} onReport={reason => report(client, { userId: item.author, messageId: item.id, reason })}
            block={onBlock && { name: nameOf(person), text: lobby.owner === me ? "They’ll be taken off this walk, and can’t find or add you." : "You’ll leave this walk, and they can’t find or add you.",
              run: async () => { await onBlock(item.author); await talk.load(); } }}/>
          : <ConfirmStep text="It goes for everyone on this walk." action="Remove message" busy={busy === item.id} onCancel={() => setActing(null)} onConfirm={() => run(item, () => talk.remove(item))}/>)}
      </li>;
    })}</ol></div>
    <p className="feed-note" role="status">{notice}</p>
    <span ref={end} className="talk-end"/>
  </PageSheet>;
}

/** A place someone thinks belongs in the walk. Dashed until it's decided; its stop number once it's in. */
function Suggestion({ item, who, by, mine, canEdit, stops, busy, onDecide, onPlace }) {
  const at = stops.findIndex(stop => stop.placeId === item.place.placeId), here = useMemo(() => [item.place], [item.place]);
  const open = item.status === "suggested" && !item.state, area = areaAt(item.place.point);
  return <article className="suggested" data-status={item.status}>
    <button type="button" className="suggested-place" onClick={() => onPlace(item.place)}>
      <span className="suggested-art" aria-hidden="true"><RoutePicture stops={here} w={96} h={96}/></span>
      <span><strong>{item.place.name}</strong><small>{item.status === "added" ? (at >= 0 ? `Stop ${at + 1}, added by ${by}` : `Added by ${by}`)
        : item.status === "declined" ? `Not this time, said ${by}` : `${who} suggested this`}{area && `, ${area}`}</small></span>
      {item.status === "added" ? <Icon name="check" size={20}/> : <Icon name="chevronRight" size={18}/>}
    </button>
    {item.body && <p>{item.body}</p>}
    {open && (canEdit ? <div className="suggested-do">
      <button type="button" className="plan-primary" disabled={busy} onClick={() => onDecide(true)}>Add to the walk</button>
      <button type="button" className="plan-secondary" disabled={busy} onClick={() => onDecide(false)}>Not this time</button></div>
      : <p className="suggested-wait">{mine ? "Waiting for someone who can change the walk." : "Someone who can change the walk decides."}</p>)}
  </article>;
}
