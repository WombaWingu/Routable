"use client";

// Someone else's page: their name and picture, how you stand, and the walks they've shared that you may see. It's built
// only from what the database hands to you (public.person_page), never from their history; Me has no public version.

import { useEffect, useRef, useState } from "react";
import { ConfirmStep } from "./confirm-step";
import { avatarOf } from "./friends";
import { PageSheet } from "./page-sheet";
import { Avatar } from "./profile";
import { ReportReasons } from "./shared-walk";
import { friendlyError } from "../lib/friendly-error.mjs";
import { personPage, relationship, report, sameAgain, sharedWalks } from "../lib/social.mjs";

const list = new Intl.ListFormat("en-US", { type: "conjunction" });

export function PersonPage({ id, me, client, social, avatars, wantAvatar, walks, onWalks, renderWalk, people, onClose }) {
  const [state, setState] = useState({ status: "loading", person: null, ids: [], next: null });
  const [asking, setAsking] = useState(null); // remove | block | report
  const [busy, setBusy] = useState(null), [error, setError] = useState(""); // busy: what the button you pressed says until the answer comes
  const [attempt, setAttempt] = useState(0);
  const had = useRef(0); // walks shown so far: coming back asks for as many
  had.current = state.ids.length;
  const stand = id === me ? "me" : relationship(social.friendships, me, id);
  useEffect(() => {
    let live = true;
    Promise.all([personPage(client, id), sameAgain(after => sharedWalks(client, "person", { which: id, after }), had.current)]).then(([person, { items, next }]) => {
      if (!live) return;
      if (person) wantAvatar(person.avatar_path);
      onWalks(items);
      setState({ status: person ? "ready" : "gone", person, ids: items.map(item => item.id), next });
    }).catch(() => { if (live) setState(old => old.person ? old : { ...old, status: "error" }); });
    return () => { live = false; };
  }, [client, id, stand, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // back after a while: they may have stopped sharing with you since
    const again = () => { if (document.visibilityState === "visible") setAttempt(n => n + 1); };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, []);

  const acts = useRef(null); // the button you pressed becomes another one: the focus stays in its place
  useEffect(() => { if (acts.current && document.activeElement === document.body) acts.current.querySelector("button")?.focus({ preventScroll: true }); }, [stand, busy]);
  async function run(task, word = true) {
    setBusy(word); setError("");
    try { await task(); setAsking(null); return true; } catch (failure) { setError(friendlyError(failure, "That didn’t go through. Try again.")); return false; } finally { setBusy(null); }
  }
  async function more() {
    const { items, next } = await sharedWalks(client, "person", { which: id, after: state.next });
    onWalks(items);
    setState(old => ({ ...old, ids: [...new Set([...old.ids, ...items.map(item => item.id)])], next }));
  }

  const { person } = state, name = person?.display_name || person?.username || "";
  const shown = state.ids.map(key => walks.get(key)).filter(Boolean);
  if (!person) return <PageSheet title={state.status === "loading" ? "Loading…" : "This page isn’t available"} onClose={onClose}>
    {state.status === "gone" && <p>They may have stopped sharing, or closed their account.</p>}
    {state.status === "error" && <p role="alert">Couldn’t load this page. <button type="button" className="inline-link" onClick={() => setAttempt(n => n + 1)}>Try again</button></p>}
  </PageSheet>;
  return <PageSheet title={name} className="person-page" onClose={onClose} lead={<Avatar name={name} size={88} {...avatarOf(avatars, person.avatar_path)}/>}>
    <p className="page-sheet-lede">{person.username && `@${person.username}`}{stand === "me" && ". This is what other people see."}</p>
    {shown.length > 0 && <p className="person-areas">{Number(person.walks) === 1 ? "One walk" : `${person.walks} walks`} shared{stand === "me" ? "" : " with you"}{person.areas.length > 0 && `, in ${list.format(person.areas)}`}.</p>}
    {stand !== "me" && <div className="person-do" ref={acts}>
      {stand === "none" && <button type="button" className="plan-primary" disabled={Boolean(busy)} onClick={() => run(() => people.add(id), "Adding…")}>{busy === "Adding…" ? busy : "Add friend"}</button>}
      {stand === "incoming" && <button type="button" className="plan-primary" disabled={Boolean(busy)} onClick={() => run(() => people.accept(id), "Accepting…")}>{busy === "Accepting…" ? busy : "Accept request"}</button>}
      {stand === "requested" && <button type="button" className="plan-secondary" disabled={Boolean(busy)} onClick={() => run(() => people.end(id), "Canceling…")}>{busy === "Canceling…" ? busy : "Cancel request"}</button>}
      {stand === "friends" && <button type="button" className="plan-secondary" disabled={Boolean(busy)} onClick={() => setAsking("remove")}>Remove friend</button>}
      <button type="button" className="plan-secondary" onClick={() => setAsking("report")}>Report</button>
      <button type="button" className="plan-secondary" onClick={() => setAsking("block")}>Block</button>
    </div>}
    {asking === "remove" && <ConfirmStep text="You’ll stop seeing each other’s shared walks." action={`Remove ${name}`} busy={Boolean(busy)} onCancel={() => setAsking(null)} onConfirm={() => run(() => people.end(id))}/>}
    {asking === "block" && <ConfirmStep text="You won’t see each other’s walks, and they can’t find or add you." action={`Block ${name}`} busy={Boolean(busy)} onCancel={() => setAsking(null)}
      onConfirm={async () => { if (await run(() => people.block(id))) onClose(); }}/>}
    {asking === "report" && <ReportReasons onDone={() => setAsking(null)} onReport={reason => report(client, { userId: id, reason })}/>}
    {error && <p className="editor-error" role="alert">{error}</p>}
    <section aria-label="Shared walks">
      {shown.length ? <ol className="feed-list">{shown.map(renderWalk)}</ol> : <p className="feed-status">{stand === "me" ? "You haven’t shared a walk yet." : `${name} hasn’t shared a walk with you yet.`}</p>}
      {state.next && <button type="button" className="plan-secondary feed-more" onClick={() => more().catch(() => setError("Couldn’t load more. Try again."))}>Show more</button>}
    </section>
  </PageSheet>;
}
