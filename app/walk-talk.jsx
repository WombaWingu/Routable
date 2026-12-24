"use client";

// Planning a walk together: what's in it, always in sight, over the conversation about it. A suggested place is a thing
// you can open, add or turn down, not a link; it joins the walk only when someone who may change the walk adds it.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ConfirmStep } from "./confirm-step";
import { Icon } from "./icons";
import { DUR } from "./motion";
import { PageSheet } from "./page-sheet";
import { AddStop } from "./plan-editor";
import { ReportReasons } from "./shared-walk";
import { TalkEnd } from "./talk-end";
import { RoutePicture } from "./your-map";
import { isRefused, lobbyError } from "../lib/lobby.mjs";
import { areaAt } from "../lib/area-shapes.mjs";
import { answered } from "../lib/save-outing.mjs";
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
  // your yes or no to a suggestion, by its message: { waits: "add" | "decline", had } while the server is being asked, { why } when it
  // didn't go through. It's kept here, so it still says so when you've closed the conversation meanwhile. late: it's decided all the same; calm: and that's good news.
  const [asked, setAsked] = useState({}), asking = useRef(new Set()); // asking: the same at once, for a second tap before the page is drawn again
  const askedNow = useRef(asked); askedNow.current = asked;
  const id = client && lobbyId ? lobbyId : null;
  const now = useRef(id); now.current = id;
  const ask = useRef(onAsk); ask.current = onAsk;

  const load = useCallback(() => !id ? null : loadTalk(client, id).then(found => { if (now.current === id) { setRows(found); setStatus("ready"); } return found; },
    () => { if (now.current === id) setStatus(old => old === "ready" ? old : "error"); }), [client, id]);
  useEffect(() => {
    const waiting = id ? kept("talk", id, me)?.items ?? [] : []; // from last time: what's recent goes now, the rest is yours to send
    setRows([]); setOutbox(waiting.map(item => ({ ...item, state: "failed", why: "Not sent yet." }))); setStatus("loading"); setSeen(id ? seenAt(id) : null);
    setAsked(old => Object.fromEntries(Object.entries(old).filter(([, { waits }]) => waits))); // why it didn't work last time is no news any more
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
    items: useMemo(() => conversation(rows, outbox), [rows, outbox]), asked, status, load, read, unread: unreadIn(rows, me, seen),
    say: ({ body = null, place = null }) => void post({ id: crypto.randomUUID(), author: me, body, place, status: place ? "suggested" : null, created_at: new Date().toISOString() }),
    again: post, forget: item => { dropItem("talk", id, me, item.id); setOutbox(old => old.filter(other => other.id !== item.id)); },
    remove: async item => { await removeMessage(client, item.id); await load(); },
    /** Your yes or no to a suggestion. had: its place is in the walk already. before(): your own last change goes out first. changed(row): the
     *  walk as it is after. Nothing counts as done before the server has said so. Answers the walk when it was done, null when it wasn't,
     *  and nothing when it's being asked already. */
    decide: async (item, add, { had, before, changed }) => {
      if (asking.current.has(item.id)) return;
      asking.current.add(item.id);
      const say = state => setAsked(({ [item.id]: _, ...old }) => state ? { ...old, [item.id]: state } : old);
      const sayAfterAll = yes => say({ why: `Your ${yes ? "yes" : "no"} got through after all.`, late: true, calm: true });
      const land = ({ applied, lobby }) => { // the card and the walk change together
        if (now.current !== id) return;
        changed(lobby);
        if (applied) { setRows(old => withRow(old, { ...item, status: add ? "added" : "declined", decided_by: me })); void load(); }
      };
      say({ waits: add ? "add" : "decline", had });
      let sent;
      try {
        await answered(before()); // each for so long: your yes or no may have got through, and then the next one hears of it
        sent = decidePlace(client, item.id, add);
        const { applied, lobby } = await answered(sent), row = applied ? null : (await answered(load()))?.find(row => row.id === item.id); // not done: who did?
        const yours = row?.decided_by === me, mine = applied || (yours && row.status === (add ? "added" : "declined")); // an answer that got lost still counted
        land({ applied, lobby });
        if (mine) say(null); else if (yours) sayAfterAll(!add); else say({ why: "Someone else had already decided that one.", late: true });
        return mine ? lobby : null;
      } catch (error) {
        say({ why: lobbyError(error) });
        sent?.then(answer => { if (answer.applied && askedNow.current[item.id]?.why) { land(answer); sayAfterAll(add); } }, () => {}); // only slow, and you haven't asked again
        if (isRefused(error)) ask.current?.(); // full by now, perhaps, or not yours to change any more
        return null;
      } finally { asking.current.delete(item.id); }
    },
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
export function WalkTalk({ client, talk, lobby, stops: all, people, me, canEdit, search, beforeDecide, onDecide, onPlace, onBlock = null, onClose }) {
  const [draft, putDraft] = useState(() => kept("talk", lobby.id, me)?.draft ?? ""), [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(null), [acting, setActing] = useState(null); // acting: { id, kind: "report" | "remove", why }
  const [notice, setNotice] = useState(""), [said, setSaid] = useState(""); // about a place you picked; and what became of a suggestion, to a screen reader
  const end = useRef(null), field = useRef(null), id = useId();
  const byId = useMemo(() => new Map(people.map(person => [person.user_id, person])), [people]);
  const joined = people.filter(person => person.status === "joined");
  const { items, read, asked } = talk;
  // A place you've said yes to is in the walk once its card says so too, whichever of the two is heard of first.
  const stops = useMemo(() => all.filter(stop => !items.some(({ id: message, status, place }) => status === "suggested" && place.placeId === stop.placeId && asked[message]?.waits === "add" && !asked[message].had)), [all, items, asked]);
  const setDraft = words => { putDraft(words); keepDraft("talk", lobby.id, me, words); }; // still here when you come back

  useEffect(() => { end.current.toEnd(); }, []); // the page is open by now: it opens on the newest words
  useEffect(() => { read(); }, [items, read]);

  const suggestButton = useRef(null); // what had the focus is gone (a picked place, a decided suggestion): it stays in this page
  useEffect(() => { if (document.activeElement === document.body) suggestButton.current?.focus({ preventScroll: true }); }, [items, picking, busy]);

  function submit(event) {
    event.preventDefault();
    if (!draft.trim()) return;
    talk.say({ body: draft.trim() });
    setDraft(""); setNotice("");
    field.current?.focus();
  }
  async function remove(item) {
    setBusy(item.id);
    try { await talk.remove(item); setActing(null); } catch (error) { setActing({ ...acting, why: lobbyError(error) }); } finally { setBusy(null); }
  }
  async function decide(item, add) {
    const { placeId, name } = item.place;
    setSaid(add ? "Adding." : "Declining."); setNotice("");
    const walk = await talk.decide(item, add, { had: stops.some(stop => stop.placeId === placeId), before: beforeDecide, changed: onDecide });
    if (walk === undefined) return; // asked already
    const n = add && walk ? walk.stops.findIndex(stop => stop.placeId === placeId) + 1 : 0;
    setSaid(n ? `${name} is stop ${n}.` : ""); // a refusal says itself, on the card
  }
  async function suggest(found) {
    setPicking(false); setNotice("");
    const slow = setTimeout(() => setNotice(`Looking up ${found.name}…`), DUR.moderate);
    try {
      const place = await search.resolve(found), there = stops.some(stop => stop.placeId === place.placeId);
      setNotice(there ? `${place.name} is already in the walk.` : "");
      if (!there) talk.say({ place });
    } catch { setNotice(`Couldn’t find ${found.name} on the map. Try again.`); } finally { clearTimeout(slow); }
  }

  return <PageSheet title={lobby.title} className="walk-talk" onClose={onClose} foot={<div className="talk-foot">
    {picking && <div className="talk-pick"><div className="talk-pick-head"><strong>Suggest a place</strong><button type="button" className="inline-link" onClick={() => setPicking(false)}>Cancel</button></div>
      <AddStop nearby={search.nearby} catalogPlaces={search.places} canSearchGoogle={search.canSearchGoogle} onAdd={suggest} onAddSearch={suggest}/></div>}
    <p className="talk-note" role="status">{notice}</p>
    <form className="comment-form" onSubmit={submit}>
      <button ref={suggestButton} type="button" className="talk-suggest" aria-expanded={picking} aria-label="Suggest a place" onClick={() => setPicking(open => !open)}><Icon name="arrive" size={20}/></button>
      <label className="sr-only" htmlFor={id}>Message</label>
      <textarea ref={field} id={id} rows={1} maxLength={500} value={draft} placeholder="Message" onChange={event => setDraft(event.target.value)}
        onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event); }}/>
      <button type="submit" className="send-button" aria-label="Send" disabled={!draft.trim()}><Icon name="send" size={20}/></button>
    </form></div>}>
    <section className="talk-plan" aria-label={`The walk so far, ${stops.length} ${stops.length === 1 ? "stop" : "stops"}`}>
      {stops.length ? <ol tabIndex={0} aria-label="Stops">{stops.map((stop, i) => <li key={stop.placeId ?? stop.name}><span className="stop-badge" aria-hidden="true">{i + 1}</span>{stop.name}</li>)}</ol>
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
          : item.place ? <Suggestion {...{ item, mine, canEdit, stops, onPlace }} who={mine ? "You" : nameOf(person)} by={item.decided_by === me ? "you" : nameOf(byId.get(item.decided_by))} asked={asked[item.id]} onDecide={add => decide(item, add)}/>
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
          : !item.removed && <ConfirmStep text="It goes for everyone on this walk." action="Remove message" busy={busy === item.id} onCancel={() => setActing(null)} onConfirm={() => remove(item)}>
            {acting.why && <p className="editor-error" role="alert">{acting.why}</p>}</ConfirmStep>)}
      </li>;
    })}</ol></div>
    <p className="sr-only" role="status">{said}</p>
    <TalkEnd ref={end} {...{ items, stops, asked, me }}/>
  </PageSheet>;
}

/** A place someone thinks belongs in the walk. Dashed until it's decided; its stop number once it's in. asked: what became of your yes or no so far. */
function Suggestion({ item, who, by, mine, canEdit, stops, asked = {}, onDecide, onPlace }) {
  const at = stops.findIndex(stop => stop.placeId === item.place.placeId), here = useMemo(() => [item.place], [item.place]);
  const open = item.status === "suggested" && !item.state, area = areaAt(item.place.point), { waits, why, late, calm } = asked;
  // the one you pressed says it's asking, in its own place, and keeps the focus; the other can't be pressed meanwhile
  const choice = (kind, own, waiting, look) => <button type="button" className={look} disabled={Boolean(waits) && waits !== kind} aria-disabled={waits === kind || undefined} onClick={() => { if (!waits) onDecide(kind === "add"); }}>
    <span className="says"><span aria-hidden={waits === kind}>{own}</span><span aria-hidden={waits !== kind}>{waiting}</span></span></button>;
  return <article className="suggested" data-status={item.status}>
    <button type="button" className="suggested-place" onClick={() => onPlace(item.place)}>
      <span className="suggested-art" aria-hidden="true"><RoutePicture stops={here} w={96} h={96}/></span>
      <span><strong>{item.place.name}</strong><small>{item.status === "added" ? (at >= 0 ? `Stop ${at + 1}, added by ${by}` : `Added by ${by}`)
        : item.status === "declined" ? `Not this time, said ${by}` : `${who} suggested this`}{area && `, ${area}`}</small></span>
      {item.status === "added" ? <Icon name="check" size={20}/> : <Icon name="chevronRight" size={18}/>}
    </button>
    {item.body && <p>{item.body}</p>}
    {open && (canEdit ? <div className="suggested-do">{choice("add", "Add to the walk", "Adding…", "plan-primary")}{choice("decline", "Not this time", "Declining…", "plan-secondary")}</div>
      : <p className="suggested-wait">{mine ? "Waiting for someone who can change the walk." : "Someone who can change the walk decides."}</p>)}
    {why && (open || late) && <p className={calm ? "suggested-wait" : "editor-error"} role="alert">{why}</p>}
  </article>;
}
