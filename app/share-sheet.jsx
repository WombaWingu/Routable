"use client";

// Sharing a finished walk: who can see it (only you, until you choose otherwise), your words, one photo, and exactly
// what goes out. Row level security decides who sees what, not this file.

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./icons";
import { SheetHead } from "./sheet-head";
import { analytics } from "../lib/analytics.mjs";
import { sharePhotosOn, socialOn } from "../lib/features.mjs";
import { friendlyError } from "../lib/friendly-error.mjs";
import { shareLinkUrl, shareWalk } from "../lib/share-link.mjs";
import { cleanSharePhoto, clearSharePhoto, notSetUp, publishShare, setSharePhoto, shareProjection, unshare } from "../lib/social.mjs";
import { shotsFor } from "../lib/stop-photos.mjs";
import { usePhotos } from "./use-photos";

const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const WHO_SEES = { friends: "Friends will see", link: "Friends, and anyone with the link, will see (the link never says it’s you)", public: "Everyone with an ontheway account will see your name, username, picture," };

const AUDIENCES = [["me", "Only me", "It stays in Me."], ["friends", "Friends", "Friends see it in their Feed and on their map."],
  ["link", "Friends and anyone with the link", "The link opens the stops without an account. Stop sharing and it stops working."],
  ["public", "Everyone", "Anyone with an account can find it in Community, with your name on it."]];
/** Who can see it. "Everyone" is offered only where Community is open (or it's already shared that way). */
export function Audience({ value, onChange, community = false, current = null, only = ["me", "friends", "link", "public"] }) {
  const name = useId();
  return <fieldset className="share-audience">
    <legend>Who can see it</legend>
    {AUDIENCES.filter(([id]) => only.includes(id) && (id !== "public" || community || current === "public")).map(([id, label, hint]) =>
      <label key={id} className="share-option" data-on={value === id || undefined}>
        <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)}/>
        <span><strong>{label}</strong><small>{hint}</small></span>
      </label>)}
  </fieldset>;
}
export const CAPTION_MAX = 280;
export function Caption({ value, onChange }) {
  const id = useId();
  return <>
    <label className="share-title" htmlFor={id}>What made it worth walking <span>(optional)</span></label>
    <textarea id={id} className="share-title-input share-caption" rows={3} value={value} maxLength={CAPTION_MAX} onChange={event => onChange(event.target.value)}/>
    {value.length > CAPTION_MAX - 40 && <small className="share-what" role="status">{CAPTION_MAX - value.length} characters left</small>}
  </>;
}

/** "Share with friends": Only me (the default) or Friends, a title you can change, and exactly what goes out. */
export function ShareSheet({ client, me, walk, completion, sharedId, sharedPhoto = null, sharedAs = null, sharedCaption = null, community = false, username = null, onShared, onClose }) {
  const [audience, setAudience] = useState(!sharedId ? "me" : sharedAs ?? "friends");
  const [caption, setCaption] = useState(sharedCaption ?? "");
  const [copied, setCopied] = useState(sharedAs === "link" && sharedId ? shareLinkUrl(window.location.origin, sharedId) : null);
  const shared = audience !== "me"; // friends, or friends and anyone with the link
  // the photo friends see: none (the default), the one already shared, or a new pick (a photo from this walk or the phone)
  const [photo, setPhoto] = useState(sharedPhoto ? { kind: "keep" } : { kind: "none" });
  const { album } = usePhotos(), shots = sharePhotosOn ? shotsFor(album, walk.id).slice(-6).reverse() : [];
  const [title, setTitle] = useState(walk.title);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const projection = shareProjection({ walk, completion, title });
  const dropped = ((Array.isArray(completion?.walked) ? completion.walked : walk.stops)?.length ?? 0) - (projection?.stops.length ?? 0); // a skipped stop isn't "left out": it wasn't visited
  const box = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    box.current?.querySelector("input")?.focus();
    const onKey = event => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); opener?.focus?.(); };
  }, [onClose]);

  async function save(event) {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      if (shared) {
        const share = await publishShare(client, projection, audience, caption);
        if (!sharedId) analytics.track("share_created", { kind: audience }); // a new share, not a change to one
        let photoPath = share.photo_path ?? null;
        onShared(share.id, photoPath, audience, caption);
        if (audience === "link") {
          const url = shareLinkUrl(window.location.origin, share.id);
          const how = await shareWalk({ title: share.title, url, text: `${share.title}, a walk from ontheway` });
          setCopied(url);
          if (how === "failed") { setError("Shared. Copy the link below to send it."); return; }
        }
        if (sharePhotosOn) {
          try {
            if (photo.kind === "new") photoPath = await setSharePhoto(client, me, share, await cleanSharePhoto(photo.source));
            else if (photo.kind === "none" && photoPath) { await clearSharePhoto(client, share); photoPath = null; }
          } catch (failure) {
            onShared(share.id, photoPath, audience, caption);
            setError(`Shared without the new photo. ${offline() ? "You’re offline." : friendlyError(failure, "The upload didn’t go through.")} Try again.`);
            return;
          }
          onShared(share.id, photoPath, audience, caption);
        }
      } else { if (sharedId) await unshare(client, sharedId, sharedPhoto); onShared(null, null); }
      onClose();
    } catch (failure) {
      setError(notSetUp(failure) ? "Friends isn’t set up yet." : offline() ? "You’re offline. Try again when you’re back." : friendlyError(failure, "Couldn’t save. Try again."));
    } finally { setSaving(false); }
  }

  return <div className="share-sheet-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <form ref={box} className="share-sheet" role="dialog" aria-modal="true" aria-labelledby="share-sheet-title" onSubmit={save}>
      <SheetHead id="share-sheet-title" onClose={onClose}>Share this walk</SheetHead>
      <Audience value={audience} onChange={setAudience} community={community && Boolean(username)} current={sharedAs}/>
      {community && !username && <p className="share-what">To share with everyone, choose a username first: Feed, then Friends.</p>}
      {shared && (projection ? <>
        <label className="share-title" htmlFor="share-title-input">Title</label>
        <input id="share-title-input" className="share-title-input" value={title} maxLength={80} onChange={event => setTitle(event.target.value)}/>
        {socialOn && <Caption value={caption} onChange={setCaption}/>}
        <p className="share-what">{WHO_SEES[audience]} the title, {socialOn ? "your words, " : ""}these stops in order, about how long it took and the day{photo.kind === "none"
          ? ". Never your location, the time, who you were with or your photos."
          : ", plus the one photo below with its location and time removed. Never your location, the time or who you were with."}</p>
        {sharePhotosOn && <SharePhotoPicker shots={shots} photo={photo} setPhoto={setPhoto} hasShared={Boolean(sharedPhoto)}/>}
        <ol className="share-stops">{projection.stops.map((stop, index) => <li key={`${stop.placeId}:${index}`}>{stop.name}</li>)}</ol>
        {dropped > 0 && <p className="share-what">{dropped === 1 ? "1 stop isn’t a named place, so it’s left out." : `${dropped} stops aren’t named places, so they’re left out.`}</p>}
      </> : <p className="share-what">This walk has no named places to share, so it stays with you.</p>)}
      {copied && audience === "link" && <p className="share-link-row"><span>Link</span><input readOnly value={copied} aria-label="Link to this walk" onFocus={event => event.target.select()}/></p>}
      {error && <p className="editor-error" role="alert">{error}</p>}
      <div className="share-sheet-actions">
        <button type="button" className="plan-secondary" onClick={onClose}>Cancel</button>
        <button type="submit" className="plan-primary" disabled={saving || (shared && !projection)}>
          {saving ? "Saving…" : audience === "link" ? "Share the link" : audience === "public" ? (sharedAs === "public" ? "Update share" : "Share with everyone") : audience === "friends" ? (sharedId ? "Update share" : "Share with friends") : sharedId ? "Stop sharing" : "Done"}</button>
      </div>
    </form>
  </div>;
}

/** Pick at most one photo for a share: one from this walk, one from the phone, the one already shared, or none. */
export function SharePhotoPicker({ shots, photo, setPhoto, hasShared }) {
  const fileId = useId();
  const [preview, setPreview] = useState(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  function pickFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    setPhoto({ kind: "new", source: file, preview: url });
  }
  const picked = shot => photo.kind === "new" && photo.source === shot.photo;
  return <fieldset className="share-photo">
    <legend>Photo</legend>
    <div className="share-photo-row">
      <button type="button" className="share-photo-none" aria-pressed={photo.kind === "none"} onClick={() => setPhoto({ kind: "none" })}>No photo</button>
      {hasShared && <button type="button" className="share-photo-none" aria-pressed={photo.kind === "keep"} onClick={() => setPhoto({ kind: "keep" })}>Keep current</button>}
      {shots.map((shot, index) => <button key={shot.at + index} type="button" className="share-photo-pick" aria-pressed={picked(shot)}
        aria-label={`Share the photo ${shot.prompt ?? (shot.to ? `on the way to ${shot.to}` : "from this walk")}`}
        onClick={() => setPhoto({ kind: "new", source: shot.photo, preview: shot.photo })}><img src={shot.photo} alt=""/></button>)}
      {photo.kind === "new" && photo.preview === preview && <span className="share-photo-pick" aria-pressed="true"><img src={preview} alt="The photo you chose"/></span>}
      <label className="share-photo-add" htmlFor={fileId}><Icon name="image" size={18}/>Choose photo</label>
      <input id={fileId} className="sr-only" type="file" accept="image/*" onChange={pickFile}/>
    </div>
  </fieldset>;
}
