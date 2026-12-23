"use client";

// Signed in, and this browser still holds walks from before: what they are, then add them or leave them (durability spec
// §9.3). An account with nothing in it yet takes them without being asked. Closing it asks again next time.

import { useEffect, useRef, useState } from "react";
import { PageSheet } from "./page-sheet";
import { walkedOn } from "./profile";

const some = (n, one, many) => n > 0 && `${n} ${n === 1 ? one : many}`;

export function ClaimStep({ claim, onAdded }) {
  const [closed, setClosed] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const started = useRef(false);
  async function add() {
    setBusy(true); setError("");
    const count = claim.walks.length + claim.more;
    try { await claim.add(); onAdded(count ? `Added ${some(count, "walk", "walks")} to your account.` : "Added what you saved here to your account."); }
    catch { setError("Couldn’t add them right now. They’re still in this browser."); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (!claim.emptyAccount || started.current) return;
    started.current = true;
    void add();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (closed || (claim.emptyAccount && !error)) return null;
  const { favourites, plans: days, photos, likes } = claim;
  const also = [some(favourites, "favorite", "favorites"), some(days, "planned day", "planned days"), some(photos, "photo", "photos"), likes && "what you like"].filter(Boolean);
  return <PageSheet title={claim.walks.length ? "Walks from this browser" : "Saved in this browser"} className="claim-step" onClose={() => setClosed(true)}>
    <p className="page-sheet-lede">{claim.walks.length ? "You walked these before you signed in. Add them to keep them with your other walks." : "You saved these before you signed in. Add them to keep them with the rest."}</p>
    <ul className="settings-facts">
      {claim.walks.map(walk => <li key={walk.id}>{[walk.title, walk.at && walkedOn(walk.at)].filter(Boolean).join(" · ")}</li>)}
      {claim.more > 0 && <li>{`and ${some(claim.more, "more walk", "more walks")}`}</li>}
      {also.length > 0 && <li>{`${claim.walks.length ? "Also " : ""}${also.join(", ").replace(/, ([^,]*)$/, " and $1")}`}</li>}
    </ul>
    {(error || claim.notice) && <p className="editor-error" role="alert">{error || claim.notice}</p>}
    <div className="share-sheet-actions">
      <button type="button" className="plan-secondary" disabled={busy} onClick={() => { claim.leave(); setClosed(true); }}>Leave them in this browser</button>
      <button type="button" className="plan-primary" disabled={busy} onClick={add}>{busy ? "Adding…" : "Add them to my account"}</button>
    </div>
    <p>If you leave them, they stay in this browser, separate from your account.</p>
  </PageSheet>;
}
