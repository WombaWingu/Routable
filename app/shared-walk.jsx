"use client";

// A walk someone shared, twice: as a card in the Feed, and as the page the card grows into. The card says who, where and
// why you'd want it too; everything you can do with it (walk it, watch it, its places, what people said) is on the page.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ConfirmStep, useQuestion } from "./confirm-step";
import { Count } from "./count";
import { avatarOf } from "./friends";
import { Icon } from "./icons";
import { DUR, ghost, move, reducedMotion, slide } from "./motion";
import { PageSheet } from "./page-sheet";
import { PhotoViewer } from "./photo-viewer";
import { Avatar } from "./profile";
import { ReplayButton } from "./replay-button";
import { duration, RouteSketch } from "./route-list";
import { Audience, Caption } from "./share-sheet";
import { RoutePicture } from "./your-map";
import { socialOn } from "../lib/features.mjs";
import { friendlyError } from "../lib/friendly-error.mjs";
import { isRefused } from "../lib/lobby.mjs";
import { addComment, loadComments, removeComment, report, sharedDay, sharerName, storyLine, updateShare } from "../lib/social.mjs";
import { dropItem, isFresh, keepDraft, keepItem, kept } from "../lib/unsent.mjs";

const TRY_AGAIN = "That didn’t go through. Try again.";
const nameOf = (share, me) => share.owner === me ? "You" : sharerName(share);
const factsOf = share => [`${share.stops.length} ${share.stops.length === 1 ? "stop" : "stops"}`, duration(share.minutes)].filter(Boolean).join(", ");

// harassment and private need the newer reports table (NEXT_PUBLIC_SOCIAL)
export const REASONS = [["spam", "Spam"], ["offensive", "Offensive"], ...(socialOn ? [["harassment", "Harassment"], ["private", "Someone’s private details"]] : []),
  ["unsafe", "Unsafe place"], ["other", "Something else"]];
/**
 * Why you're reporting it. onReport(reason) sends it; the answer replaces the reasons.
 * block: { name, text, run } where this is the only way to them: someone with nothing public has no page to block them from.
 */
export function ReportReasons({ onReport, onDone, block = null }) {
  const [state, setState] = useState("ask"); // ask | busy | sent | failed
  const [blocking, setBlocking] = useState(null); // null | "ask" | "busy" | "failed"
  const box = useRef(null), thanks = useRef(null), asksBlock = useRef(null);
  useQuestion(box, box);
  useEffect(() => { if (state === "sent" && document.activeElement === document.body) thanks.current.focus({ preventScroll: true }); }, [state]); // the reason you pressed is gone
  if (blocking) return <div className="share-report">
    <ConfirmStep text={block.text} action={`Block ${block.name}`} busy={blocking === "busy"} home={asksBlock} onCancel={() => setBlocking(null)}
      onConfirm={() => { setBlocking("busy"); block.run().then(onDone, () => setBlocking("failed")); }}/>
    {blocking === "failed" && <p className="editor-error" role="alert">{TRY_AGAIN}</p>}</div>;
  const blockThem = block && <button ref={asksBlock} type="button" className="inline-link" onClick={() => setBlocking("ask")}>Block {block.name}</button>;
  if (state === "sent") return <p ref={thanks} className="feed-status" role="status" tabIndex={-1}>Thanks. We’ll take a look. {blockThem}</p>;
  return <div ref={box} className="share-report" role="group" aria-label="Reason for the report" tabIndex={-1}
    onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onDone(); } }} /* as in ConfirmStep */>
    {REASONS.map(([reason, label]) => <button key={reason} type="button" className="chip" aria-disabled={state === "busy" || undefined}
      onClick={() => { if (state === "busy") return; setState("busy"); onReport(reason).then(() => setState("sent"), () => setState("failed")); }}>{label}</button>)}
    {blockThem}
    <button type="button" className="inline-link" onClick={onDone}>Cancel</button>
    {state === "failed" && <p className="editor-error" role="alert">{TRY_AGAIN}</p>}
  </div>;
}

/** The ••• on a shared walk. Yours: stop sharing. Someone else's: report, remove a friend, block. Each asks first. */
function ShareMenu({ share, me, isFriend, actions, onReport }) {
  const [confirming, setConfirming] = useState(null); // { text, action, task }
  const [state, setState] = useState(""); // "" | busy | failed
  const box = useRef(null), name = nameOf(share, me);
  const ask = (text, action, task) => { setState(""); setConfirming({ text, action, task }); };
  return <details ref={box} className="share-more" onToggle={event => { if (!event.currentTarget.open) setConfirming(null); }}>
    <summary aria-label={`More for ${share.title}`}><span aria-hidden="true">•••</span></summary>
    <div className="share-menu">
      {confirming
        ? <><ConfirmStep text={confirming.text} action={confirming.action} busy={state === "busy"} onCancel={() => setConfirming(null)}
            onConfirm={() => { setState("busy"); confirming.task().then(() => { if (box.current) box.current.open = false; setState(""); }, () => setState("failed")); }}/>
          {state === "failed" && <p className="editor-error" role="alert">{TRY_AGAIN}</p>}</>
        : share.owner === me
        ? <button type="button" onClick={() => ask("Nobody else will see this walk any more. It stays in Me.", "Stop sharing", () => actions.unshare(share))}>Stop sharing</button>
        : <>
            <button type="button" onClick={() => { box.current.open = false; onReport(); }}>Report</button>
            {isFriend && <button type="button" onClick={() => ask("You’ll stop seeing each other’s shared walks.", `Remove ${name}`, () => actions.unfriend(share.owner))}>Remove friend</button>}
            <button type="button" className="is-danger" onClick={() => ask("You won’t see each other’s walks, and they can’t find or add you.", `Block ${name}`, () => actions.block(share.owner))}>Block</button>
          </>}
    </div>
  </details>;
}

const sentence = text => `${text[0].toUpperCase()}${text.slice(1)}.`;
/** The walk's picture: the photo with the route in its corner, else the route on the paper city. The same picture on the
 *  card and on the page, because it travels between them. */
function Picture({ share, photo, lazy = false }) { // lazy: a card in a long list, loaded as it comes near
  const [failed, setFailed] = useState(null); // the link that didn't load: a new one is tried
  if (!photo || failed === photo) return <RoutePicture stops={share.stops} w={400} h={300}/>;
  return <><img src={photo} alt="" loading={lazy ? "lazy" : undefined} decoding={lazy ? undefined : "sync"} onError={() => setFailed(photo)}
      ref={image => { if (!lazy && image?.complete && !image.naturalWidth) setFailed(photo); }}/>
    <span className="share-media-route"><RouteSketch walk={{ path: [], stops: share.stops }}/></span></>;
}

/** The walker steps off, left foot, right foot: how "I'd walk this" answers (app/styles.css says when). */
const Steps = () => <span className="share-steps"><Icon name="walk" size={18}/>
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <g><ellipse cx="7.6" cy="13.4" rx="2.7" ry="4.3" transform="rotate(-8 7.6 13.4)"/><ellipse cx="8.4" cy="20.2" rx="1.9" ry="1.7"/></g>
    <g><ellipse cx="16.4" cy="6.4" rx="2.7" ry="4.3" transform="rotate(8 16.4 6.4)"/><ellipse cx="15.6" cy="13.2" rx="1.9" ry="1.7"/></g>
  </svg></span>;

/** "I'd walk this", comments and Save: what you can do without opening it. `why`: your last "I'd walk this" didn't save. */
function Actions({ share, me, saved, actions, onTalk, why = null }) {
  const others = share.reactions - (share.reacted ? 1 : 0), last = useRef(1);
  last.current = share.reactions || last.current; // with nobody left the number fades as it was, and its room stays: what's beside it holds still
  return <div className="share-quick">
    {socialOn && share.owner !== me && <button type="button" className="share-react" aria-pressed={share.reacted} onClick={() => actions.react(share)}>
      <Steps/>I’d walk this<span className="share-number" aria-hidden={!share.reactions}><Count>{last.current}</Count></span></button>}
    {socialOn && share.owner === me && others > 0 && <span className="share-count"><Icon name="walk" size={18}/>{others} would walk this</span>}
    {socialOn && onTalk && <button type="button" aria-label={share.comments ? `${share.comments} ${share.comments === 1 ? "comment" : "comments"}` : "Comment"} onClick={onTalk}>
      <Icon name="talk" size={18}/>{share.comments > 0 && share.comments}</button>}
    {share.owner !== me && <button type="button" className="share-save" aria-pressed={saved} aria-label={saved ? `Saved. Remove ${share.title} from your walks` : `Save ${share.title} for later`} onClick={() => actions.save(share)}>
      <Icon name="bookmark" size={18}/>{saved ? "Saved" : "Save"}</button>}
    {why && <p className="editor-error" role="alert">{why}</p>}
  </div>;
}

/** Whose walk it is, and the way to their page. */
function By({ share, me, avatars, actions, note }) {
  const name = nameOf(share, me);
  const inside = <><Avatar name={name} size={40} {...avatarOf(avatars, share.owner_profile?.avatar_path)}/><span><strong>{name}</strong><small>{note}</small></span></>;
  return socialOn ? <button type="button" className="share-by" onClick={() => actions.person(share.owner)}>{inside}</button> : <span className="share-by">{inside}</span>;
}

/** look "friends": the person first. "community": the place first, the person after. */
export function ShareCard({ share, me = null, look = "friends", photo = null, avatars = {}, saved = false, isFriend = false, why = null, actions }) {
  const [reporting, setReporting] = useState(false);
  const picture = useRef(null), name = useRef(null);
  const open = focus => actions.open(share, { picture: picture.current, name: name.current }, focus);
  const by = <By {...{ share, me, avatars, actions }} note={look === "friends" ? [sharedDay(share.shared_on), share.area].filter(Boolean).join(", ") : sharedDay(share.shared_on)}/>;
  const menu = <ShareMenu share={share} me={me} isFriend={isFriend} actions={actions} onReport={() => setReporting(true)}/>;
  return <article className={`share-card is-${look}`}>
    {look === "friends" && <header>{by}{menu}</header>}
    <button type="button" className="share-media" aria-label={`Open ${share.title}`} onClick={() => open()}><span ref={picture}><Picture share={share} photo={photo} lazy/></span></button>
    <div className="share-words">
      {look === "community" && <p className="share-place">{[share.area ?? "Boston", factsOf(share)].join(", ")}</p>}
      <h3><button type="button" ref={name} onClick={() => open()}>{share.title}</button></h3>
      {share.caption && <p className="share-caption-text">{share.caption}</p>}
      <p className="share-story">{storyLine(share.stops)}{look === "friends" && ` ${sentence(factsOf(share))}`}</p>
    </div>
    {share.held && <Held/>}
    {look === "community" && <footer>{by}{menu}</footer>}
    {reporting && <ReportReasons onDone={() => setReporting(false)} onReport={reason => actions.report(share, reason)}/>}
    <Actions {...{ share, me, saved, actions, why }} onTalk={() => open("talk")}/>
  </article>;
}
const Held = () => <p className="feed-status share-held" role="status">This walk was reported, so nobody else sees it for now.</p>;

/** The page a card grows into. `focus` "talk" starts at the comments: the picture is out of sight there, so none comes along. */
export function SharedWalkPage({ share, me, from, focus = null, photo = null, avatars = {}, saved, isFriend, why = null, community, client, actions, onClose }) {
  const [reporting, setReporting] = useState(false), [editing, setEditing] = useState(false), [viewing, setViewing] = useState(false);
  const talk = useRef(null), hero = useRef(null);
  const name = nameOf(share, me), mine = share.owner === me;
  useEffect(() => { if (focus === "talk") talk.current?.scrollIntoView({ block: "start" }); }, [focus]);
  return <PageSheet title={share.title} className="shared-walk" from={focus === "talk" ? null : from} onClose={onClose} heroLive={Boolean(photo)}
    hero={photo ? <button type="button" className="photo-open" ref={hero} aria-label="Open the photo" onClick={() => setViewing(true)}><Picture share={share} photo={photo}/></button> : <Picture share={share} photo={null}/>}
    action={<ShareMenu share={share} me={me} isFriend={isFriend} actions={{ ...actions, unshare: async item => { await actions.unshare(item); onClose(); }, block: async id => { await actions.block(id); onClose(); } }} onReport={() => setReporting(true)}/>}>
    <By {...{ share, me, avatars, actions }} note={[sharedDay(share.shared_on), share.area, factsOf(share)].filter(Boolean).join(", ")}/>
    {share.held && <Held/>}
    {reporting && <ReportReasons onDone={() => setReporting(false)} onReport={reason => actions.report(share, reason)}/>}
    {share.caption && !editing && <p className="shared-caption">{share.caption}</p>}
    {mine && socialOn && (editing ? <EditShare share={share} client={client} community={community} onSaved={actions.changed} onClose={() => setEditing(false)}/>
      : <p className="share-what">{{ public: "Everyone with an account can see this.", link: "Friends, and anyone with the link, can see this." }[share.audience] ?? "Friends can see this."}{" "}
        <button type="button" className="inline-link" onClick={() => setEditing(true)}>Edit</button></p>)}
    <div className="shared-do">
      <button type="button" className="plan-primary" onClick={() => actions.walkThis(share)}><Icon name="walk" size={18}/>{mine ? "Walk it again" : "Walk this"}</button>
      {actions.replay && share.stops.length > 1 && <ReplayButton walk={{ path: [], stops: share.stops }} onReplay={() => actions.replay(share, photo)} label="Replay the walk" name={share.title}/>}
    </div>
    <section aria-label="Stops">
      <h3>The walk</h3>
      <ol className="shared-stops">{share.stops.map((stop, i) => <li key={`${stop.placeId}:${i}`}>
        <button type="button" aria-label={`Open ${stop.name}`} onClick={() => actions.place(stop)}><span className="stop-badge" aria-hidden="true">{i + 1}</span><strong>{stop.name}</strong><Icon name="chevronRight" size={18}/></button></li>)}</ol>
    </section>
    <Actions {...{ share, me, saved, actions, why }}/>
    {socialOn && <section ref={talk} className={`share-talk ${focus === "talk" ? "is-first" : ""}`} aria-label="Comments"><Comments share={share} me={me} client={client} actions={actions} onCount={comments => actions.changed({ ...share, comments })}/></section>}
    {viewing && <PhotoViewer photos={[{ src: photo, alt: `A photo from ${mine ? "your" : `${name}’s`} walk, ${share.title}` }]} thumbs={() => [hero.current?.querySelector("img")]} onClose={() => { setViewing(false); hero.current?.focus({ preventScroll: true }); }}/>}
  </PageSheet>;
}

function EditShare({ share, client, community, onSaved, onClose }) {
  const [title, setTitle] = useState(share.title), [caption, setCaption] = useState(share.caption ?? ""), [audience, setAudience] = useState(share.audience ?? "friends");
  const [state, setState] = useState({ busy: false, error: "" });
  const id = useId();
  async function save(event) {
    event.preventDefault();
    setState({ busy: true, error: "" });
    try { await updateShare(client, share.id, { title, caption, audience }); onSaved({ ...share, title: title.trim(), caption: caption.trim() || null, audience }); onClose(); }
    catch (failure) { setState({ busy: false, error: friendlyError(failure, "Couldn’t save. Try again.") }); }
  }
  return <form className="shared-edit" onSubmit={save}>
    <label className="share-title" htmlFor={id}>Title</label>
    <input id={id} className="share-title-input" value={title} maxLength={80} required onChange={event => setTitle(event.target.value)}/>
    <Caption value={caption} onChange={setCaption}/>
    <Audience value={audience} onChange={setAudience} community={community} current={share.audience} only={["friends", "link", "public"]}/>
    {state.error && <p className="editor-error" role="alert">{state.error}</p>}
    <div className="share-sheet-actions"><button type="button" className="plan-secondary" onClick={onClose}>Cancel</button>
      <button type="submit" className="plan-primary" disabled={state.busy || !title.trim()}>{state.busy ? "Saving…" : "Save"}</button></div>
  </form>;
}

function Comments({ share, me, client, actions, onCount }) {
  const [rows, setRows] = useState(null), [error, setError] = useState("");
  const [draft, putDraft] = useState(() => kept("share", share.id, me)?.draft ?? ""), [acting, setActing] = useState(null); // { id, kind: "report" | "delete" }
  const count = useRef(onCount), form = useRef(null), id = useId();
  count.current = onCount;
  const page = () => form.current.closest(".page-sheet-scroll");
  /** Runs a change to what's said here with the box you write in where it is, as far as the page can scroll. */
  function hold(change) {
    const top = () => form.current.getBoundingClientRect().top, was = top();
    flushSync(change);
    if (was < innerHeight) page().scrollTop += top() - was;
  }
  /** A change of yours: the whole page glides to where it is after it. */
  const glide = (change, and = [], at = 0) => slide([...page().querySelectorAll(".page-sheet-hero, .page-sheet-body > :not(.share-talk), .share-talk > :not(.comments), .comments > li"), ...and], change, { at });
  /** Your comment goes: it fades where it was, then the rest closes up, and the focus goes to the one beside it. */
  function drop(row, change) {
    const gone = form.current && page().querySelector(`[data-key="${row.id}"]`), leave = () => { change(); setRows(old => old.filter(item => item.id !== row.id)); };
    if (!gone) return leave(); // the page was closed meanwhile, or it had gone already
    const beside = gone.nextElementSibling ?? gone.previousElementSibling;
    glide(() => flushSync(leave), reducedMotion() ? [] : [ghost(gone)], DUR.stagger);
    if (document.activeElement === document.body) (beside?.querySelector("button") ?? page().querySelector(".share-talk h3")).focus({ preventScroll: true });
  }
  const setDraft = words => { putDraft(words); keepDraft("share", share.id, me, words); }; // still here when you come back
  const load = useCallback(() => loadComments(client, share.id).then(found => {
    const show = () => { setError(""); setRows(old => [...found, ...(old ?? []).filter(row => row.state && !found.some(item => item.id === row.id))]); }; // yours on their way stay
    if (form.current?.parentElement.querySelector(".comments")) hold(show); else show(); // what others said meanwhile doesn't push the box away
    return found.length;
  }), [client, share.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const unsent = kept("share", share.id, me)?.items ?? []; // from last time: what's recent goes now, the rest is yours to send
    setRows(unsent.length ? unsent.map(row => ({ ...row, state: "failed", why: "Not sent yet." })) : null);
    load().catch(() => setError("Couldn’t load the comments."));
    const again = () => (kept("share", share.id, me)?.items ?? []).filter(row => isFresh(row)).forEach(row => void send(row));
    again();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(row) {
    setRows(old => [...(old ?? []).filter(item => item.id !== row.id), { ...row, state: "sending", why: "" }]);
    const { state, why, refused, ...words } = row;
    keepItem("share", share.id, me, words); // until it's there, or taken back
    try { await addComment(client, share.id, row.id, row.body); dropItem("share", share.id, me, row.id); setRows(old => old.map(item => item.id === row.id ? { ...item, state: null } : item)); count.current(await load()); }
    catch (failure) {
      if (isRefused(failure)) { dropItem("share", share.id, me, row.id); actions.lookAgain(share.id); } // no longer shared with you, perhaps
      setRows(old => old.map(item => item.id === row.id && item.state === "sending" ? { ...item, state: "failed", why: friendlyError(failure, "Didn’t send."), refused: failure?.code === "42501" } : item));
    }
  }
  function submit(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    const row = { id: crypto.randomUUID(), author: me, display_name: "You", body, created_at: new Date().toISOString() };
    glide(() => hold(() => { setDraft(""); void send(row); }));
    move(page().querySelector(`[data-key="${row.id}"]`), { transform: "none", opacity: 1 }, { from: { transform: "translateY(8px)", opacity: 0 }, at: DUR.stagger }); // your words rise out of the box, once the others have made room
  }
  async function remove(row) {
    try { await removeComment(client, row.id); drop(row, () => setActing(old => old?.id === row.id ? null : old)); count.current(await load()); }
    catch { setError(TRY_AGAIN); }
  }
  return <>
    <h3 tabIndex={-1}>Comments</h3>
    {!rows && !error && <p className="feed-status" role="status">Loading…</p>}
    {error && <p className="feed-status is-error" role="alert">{error} <button type="button" className="inline-link" onClick={() => load().catch(() => {})}>Try again</button></p>}
    {rows?.length > 0 && <ol className="comments">{rows.map(row => <li key={row.id} data-key={row.id} data-state={row.state || undefined}>
      <p><strong>{row.author === me ? "You" : row.display_name || row.username}</strong> {row.body}</p>
      <div className="comment-foot">
        {row.state === "sending" ? <small role="status">Sending…</small>
          : row.state === "failed" ? <><small className="is-failed" role="alert">{row.why}</small>{!row.refused && <button type="button" className="inline-link" onClick={() => send(row)}>Send again</button>}
            <button type="button" className="inline-link" onClick={() => { dropItem("share", share.id, me, row.id); drop(row, () => setDraft(row.body)); }}>Take it back</button></>
          : <><small>{sharedDay(new Date(row.created_at).toLocaleDateString("en-CA"))}{row.edited ? ", edited" : ""}</small>
            {row.author !== me && <button type="button" className="inline-link" onClick={() => setActing({ id: row.id, kind: "report" })}>Report or block</button>}
            {(row.author === me || share.owner === me) && <button type="button" className="inline-link" onClick={() => setActing({ id: row.id, kind: "delete" })}>Delete</button>}</>}
      </div>
      {acting?.id === row.id && (acting.kind === "report" ? <ReportReasons onDone={() => setActing(null)} onReport={reason => report(client, { userId: row.author, commentId: row.id, reason })}
          block={{ name: row.display_name || row.username, text: "You won’t see each other’s walks, and they can’t find or add you.", run: async () => { await actions.block(row.author); setRows(old => old.filter(item => item.author !== row.author)); load().then(n => count.current(n), () => {}); } }}/>
        : <ConfirmStep text="This comment goes for everyone." action="Delete comment" onCancel={() => setActing(null)} onConfirm={() => remove(row)}/>)}
    </li>)}</ol>}
    <form ref={form} className="comment-form" onSubmit={submit}>
      <label className="sr-only" htmlFor={id}>Add a comment</label>
      <textarea id={id} rows={1} value={draft} maxLength={500} placeholder={share.owner === me ? "Say something" : `Say something to ${sharerName(share)}`} onChange={event => setDraft(event.target.value)}
        onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event); }}/>
      <button type="submit" className="send-button" aria-label="Send" disabled={!draft.trim()}><Icon name="send" size={20}/></button>
    </form>
  </>;
}
