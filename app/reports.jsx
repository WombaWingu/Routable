"use client";

// Reports, for the people who look after Community. Settings shows its row only to them, and the database refuses
// everyone else either way. It shows what was reported and why, never who reported it.

import { useCallback, useEffect, useRef, useState } from "react";
import { ConfirmStep } from "./confirm-step";
import { PageSheet } from "./page-sheet";
import { REASONS } from "./shared-walk";
import { friendlyError } from "../lib/friendly-error.mjs";
import { caseName, caseWords, decideReport, holdBack, openReports, reportCases } from "../lib/moderation.mjs";
import { sharedDay, sharePhotoUrls, storyLine } from "../lib/social.mjs";

const NOUN = { share: "walk", comment: "comment", message: "message" };
const reasonOf = id => (REASONS.find(([key]) => key === id)?.[1] ?? id).toLowerCase();
const dayOf = at => sharedDay(new Date(at).toLocaleDateString("en-CA"));

export function ReportsPage({ client, onCount, onClose }) {
  const [which, setWhich] = useState("open"), [cases, setCases] = useState(null), [photos, setPhotos] = useState({});
  const [error, setError] = useState(""), [said, setSaid] = useState("");
  const line = useRef(null), count = useRef(onCount);
  count.current = onCount;
  const load = useCallback(async () => {
    try {
      const found = await reportCases(client, which);
      setCases(found); setError("");
      openReports(client).then(n => count.current(n));
      const paths = found.flatMap(item => [item.content?.photo, item.now_says?.photo]).filter(Boolean);
      if (paths.length) setPhotos(await sharePhotoUrls(client, [...new Set(paths)]));
    } catch (failure) { setError(friendlyError(failure, "Couldn’t load the reports.")); }
  }, [client, which]);
  useEffect(() => { setCases(null); void load(); }, [load]);
  async function decided(task, text) { // what was pressed is gone with its case: the line that says so takes the focus
    await task();
    setSaid(text);
    await load();
    line.current?.focus({ preventScroll: true });
  }

  return <PageSheet title="Reports" className="reports-page" onClose={onClose}>
    <p className="page-sheet-lede">What people reported, and why. Who reported it isn’t shown.</p>
    <div className="theme-segments" role="group" aria-label="Which reports">
      {[["open", "Waiting"], ["decided", "Decided"]].map(([id, label]) => <button key={id} type="button" aria-pressed={which === id} onClick={() => { setWhich(id); setSaid(""); }}>{label}</button>)}</div>
    <p ref={line} tabIndex={-1} className="feed-note" role="status">{said}</p>
    {error && <p className="feed-status is-error" role="alert">{error} <button type="button" className="inline-link" onClick={load}>Try again</button></p>}
    {!cases && !error && <p className="feed-status" role="status">Loading…</p>}
    {cases?.length === 0 && <p>{which === "open" ? "Nothing is waiting." : "Nothing has been decided yet."}</p>}
    {cases?.length > 0 && <ol className="report-cases">{cases.map(item => <Case key={`${item.kind}:${item.target}:${item.last_at}`} {...{ item, photos, client, decided }}/>)}</ol>}
  </PageSheet>;
}

function Case({ item, photos, client, decided }) {
  const { title, where } = caseWords(item), who = caseName(item), noun = NOUN[item.kind];
  const [note, setNote] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [holding, setHolding] = useState(false);
  const hold = useRef(null);
  async function run(task, text) {
    setBusy(true); setError("");
    try { await decided(task, text); setHolding(false); } catch (failure) { setError(friendlyError(failure, "That didn’t go through. Try again.")); }
    finally { setBusy(false); } // holding someone back leaves the case itself here
  }
  const people = Number(item.reporters), open = item.action === null, before = Number(item.hidden_before);
  const letBack = () => run(() => holdBack(client, item, false, note), `${who} can post again.`);
  return <li>
    <h3>{title}</h3>
    {where && <p className="feed-status">{where}</p>}
    <Said content={item.content} photos={photos}/>
    <p className="feed-status">{people > 0 && `${people} ${people === 1 ? "person" : "people"} reported it: `}{(item.reasons ?? []).map(reasonOf).join(", ")}{item.reasons?.length > 0 && ". "}{dayOf(item.first_at)}.</p>
    {before > 0 && <p className="feed-status">{before === 1 ? "One other thing" : `${before} other things`} of theirs {before === 1 ? "was" : "were"} hidden before.</p>}
    {item.state === "gone" && <p className="feed-status">They’ve deleted it since.</p>}
    {item.state === "changed" && <><p className="feed-status">They’ve changed it since. It now says:</p><Said content={item.now_says} photos={photos}/></>}
    {!open && <p><strong>{item.kind === "person" ? (item.person_hidden ? "Held back" : "Let be") : item.action === "hidden by reports" ? "Hidden by reports, not looked at yet" : item.hidden ? "Hidden" : "Kept"}.</strong>{item.note && ` ${item.note}`}</p>}
    {open && item.hidden && item.kind !== "person" && <p><strong>Hidden until you decide.</strong></p>}
    <label className="report-note">Note, for the record<input value={note} maxLength={300} onChange={event => setNote(event.target.value)}/></label>
    <div className="report-do">
      {noun ? <>
        {(open || item.hidden) && <button type="button" className="plan-secondary" disabled={busy} onClick={() => run(() => decideReport(client, item, false, note), item.hidden ? `The ${noun} is back.` : `The ${noun} stays.`)}>{item.hidden ? "Put it back" : `Keep the ${noun}`}</button>}
        {(open || !item.hidden) && <button type="button" className="plan-secondary" disabled={busy} onClick={() => run(() => decideReport(client, item, true, note), `The ${noun} is hidden. It’s under Decided if you change your mind.`)}>{item.hidden ? "Keep it hidden" : `Hide the ${noun}`}</button>}
      </> : open && <button type="button" className="plan-secondary" disabled={busy} onClick={() => run(() => decideReport(client, item, false, note), "The report is closed.")}>Close the report</button>}
      {item.person_hidden ? <button type="button" className="inline-link" disabled={busy} onClick={letBack}>Let {who} post again</button>
        : <button ref={hold} type="button" className="inline-link" disabled={busy} aria-expanded={holding} onClick={() => setHolding(true)}>Hold {who} back</button>}
    </div>
    {holding && <ConfirmStep text="Nothing of theirs shows to anyone else, and they can’t share, comment, send messages or add people until you let them." action={`Hold ${who} back`} busy={busy} home={hold}
      onCancel={() => setHolding(false)} onConfirm={() => run(() => holdBack(client, item, true, note), `${who} is held back.`)}/>}
    {error && <p className="editor-error" role="alert">{error}</p>}
  </li>;
}

/** The words, places and photo as they were reported. */
function Said({ content, photos }) {
  if (!content) return null;
  const { title, caption, body, stops, place, photo, name, username } = content;
  return <blockquote>
    {title && <strong>{title}</strong>}{caption && <p>{caption}</p>}{body && <p>{body}</p>}
    {stops?.length > 0 && <p>{storyLine(stops)}</p>}{place?.name && <p>Suggested {place.name}</p>}
    {(name || username) && <p>{[name, username && `@${username}`].filter(Boolean).join(", ")}</p>}
    {photo && (photos[photo] ? <img src={photos[photo]} alt="The photo that was reported"/> : <p>Its photo isn’t there any more.</p>)}
  </blockquote>;
}
