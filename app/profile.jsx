"use client";

// Me: who you are here, and the city as you've walked it (app/your-boston.jsx), then your journeys, photographs, lists and
// what's next. Private to you: other people see only your own shares (the Feed). Settings is its own page.

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./icons";
import { ConfirmStep } from "./confirm-step";
import { openLayers, pressed } from "./layers";
import { UsageRow } from "./usage";
import { analytics, usageBuild } from "../lib/analytics.mjs";
import { walkStats } from "./walks";
import { sampleActivity } from "../lib/profile-store.mjs";
import { Inserter } from "../lib/ranking.mjs";
import { DEFAULT_PROFILE_AVATARS, avatarRefusal, isPresetAvatar, presetAvatarPath, validateProfileAvatar } from "../lib/profile-avatar.mjs";
import { RoutePicture } from "./your-map";
import { ComingUp, Photographs, YourBoston } from "./your-boston";
import { FINDS } from "../lib/walk-content.mjs";
import { endedAs, endedEarly, factsOf, legible } from "../lib/walk-record.mjs";
import { usePhotos } from "./use-photos";
import { canReplay } from "../lib/replay.mjs";
import { sharedWith } from "../lib/social.mjs";
import { ReplayButton } from "./replay-button";
import { PhotoSet } from "./photo-viewer";
import { worthRemembering, yourPhotos } from "../lib/your-boston.mjs";
import { earnedBadges } from "../lib/badges.mjs";
import { friendlyError } from "../lib/friendly-error.mjs";


// Your lists: collections you made, each a list of its walks. Never a goal: no sizes, no "x of y".
function YourLists({ lists = [], walks, onOpenWalk, onListToggle, onDeleteList }) {
  const [deleting, setDeleting] = useState(null);
  if (!lists.length) return null;
  const titleOf = id => walks.find(walk => walk.id === id)?.title ?? null;
  return <section className="your-lists" aria-labelledby="your-lists-title">
    <h2 id="your-lists-title">Your lists</h2>
    {lists.map(list => {
      const items = list.walkIds.map(id => ({ id, title: titleOf(id) })).filter(item => item.title);
      return <div key={list.id} className="your-list">
        <h3>{list.name}</h3>
        {items.length ? <ul>{items.map(item => <li key={item.id}>
          <button type="button" className="inline-link" onClick={() => onOpenWalk(item.id)}>{item.title}</button>
          <button type="button" className="your-list-remove" aria-label={`Take ${item.title} out of ${list.name}`} onClick={() => onListToggle(list.id, item.id)}>
            <Icon name="close" size={16}/></button>
        </li>)}</ul> : <p className="your-list-empty">Add walks from a walk’s page with Add to a list.</p>}
        {deleting === list.id
          ? <ConfirmStep text={`This deletes the list ${list.name}. Its walks stay where they are.`} action="Delete the list"
              onCancel={() => setDeleting(null)} onConfirm={() => { setDeleting(null); onDeleteList(list.id); }}/>
          : <button type="button" className="inline-link your-list-delete is-danger" onClick={() => setDeleting(list.id)}>Delete the list</button>}
      </div>;
    })}
  </section>;
}

// ---------- small pieces ----------

const badgeDay = iso => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

// Badges: only the ones you've earned, each a stamp with its day; tap one for what earned it. No locked ones, no count.
function Badges({ completions }) {
  const { found } = usePhotos();
  const [open, setOpen] = useState(null);
  const badges = useMemo(() => earnedBadges(completions, found), [completions, found]);
  if (!badges.length) return null;
  const chosen = badges.find(badge => badge.id === open);
  return <section className="badges" aria-labelledby="badges-title">
    <h2 id="badges-title">Badges</h2>
    <ul className="badge-grid">
      {badges.map(badge => <li key={badge.id}>
        <button type="button" className="badge" aria-expanded={open === badge.id} aria-controls="badge-why"
          onClick={() => setOpen(open === badge.id ? null : badge.id)}>
          <span className="badge-stamp"><Icon name={badge.icon} size={22}/></span>
          <span className="badge-name">{badge.name}</span>
        </button>
      </li>)}
    </ul>
    <p className="badge-why" id="badge-why" role="status">{chosen ? `${chosen.line}${chosen.title ? `: ${chosen.title}` : ""}, ${badgeDay(chosen.earnedAt)}.` : ""}</p>
  </section>;
}

export function Avatar({ name, size = 40, src = null, contain = false }) {
  const initials = (name || "You").trim().split(/\s+/).slice(0, 2).map(word => word[0]?.toUpperCase()).join("") || "Y";
  const [failed, setFailed] = useState(null); // a picture that won't load (expired, or not shared with you) falls back to initials
  const img = useRef(null);
  useEffect(() => { // it can fail before React is listening (prerendered HTML): check once mounted
    if (img.current?.complete && !img.current.naturalWidth) setFailed(src);
  }, [src]);
  const image = src && failed !== src;
  return <span className={`avatar${image ? " avatar-image" : ""}${image && contain ? " contain" : ""}`}
    style={{ width: size, height: size, fontSize: size * 0.4 }} aria-hidden="true">
    {image ? <img ref={img} src={src} alt="" onError={() => setFailed(src)}/> : initials}
  </span>;
}

// A logged walk's uploaded photos, as short-lived signed links (also the replay's, app/journey-replay.jsx).
export async function loadActivityPhotoUrls(paths, activityId) {
  const { supabase } = await import("../lib/supabase.mjs");
  let photoPaths = paths ?? [];
  if (!photoPaths.length && activityId) {
    const { data: photos, error: lookupError } = await supabase.from("activity_photos")
      .select("storage_path").eq("activity_id", activityId);
    if (lookupError) throw lookupError;
    photoPaths = (photos ?? []).map(photo => photo.storage_path).filter(Boolean);
  }
  if (!photoPaths.length) return [];
  const { data, error } = await supabase.storage.from("activity-photos").createSignedUrls(photoPaths, 60 * 60);
  if (error) throw error;
  return (data ?? []).map(item => item.signedUrl).filter(Boolean);
}

export function ActivityPhotos({ paths, activityId, title }) {
  const [state, setState] = useState({ loading: Boolean(paths?.length || activityId), urls: [], error: "" });

  useEffect(() => {
    if (!paths?.length && !activityId) {
      setState({ loading: false, urls: [], error: "" });
      return;
    }
    let stale = false;
    loadActivityPhotoUrls(paths, activityId)
      .then(urls => { if (!stale) setState({ loading: false, urls, error: "" }); })
      .catch(() => { if (!stale) setState({ loading: false, urls: [], error: "Photos couldn’t be loaded." }); });
    return () => { stale = true; };
  }, [paths, activityId]);

  if (state.loading) return <p className="activity-photo-status" role="status">Loading photos…</p>;
  if (state.error) return <p className="activity-photo-status error">{state.error}</p>;
  if (!state.urls.length) return null;
  return <PhotoSet className={`activity-photos count-${Math.min(state.urls.length, 3)}`}
    photos={state.urls.map((src, index) => ({ src, alt: `${title} photo ${index + 1}` }))}/>;
}

function dayLabel(iso) {
  const d = new Date(iso), now = new Date();
  const days = Math.floor((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString("en-US", { weekday: "long" });
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
// "Dec 12" (with the year when it isn't this year): which time you walked it, on its page and in its confirm
export function walkedOn(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
}
const round1 = n => Math.round(n * 10) / 10;

// ---------- "Which walk was better?" ----------
export function RankPrompt({ newId, ranking, titleOf, onDone }) {
  const others = useMemo(() => ranking.filter(id => id !== newId), [ranking, newId]);
  const inserter = useRef(null);
  const [asked, setAsked] = useState(0);
  const [skipped, setSkipped] = useState(false); // Not now: this walk stays unranked
  if (!inserter.current || inserter.current.key !== `${newId}|${others.join()}`) {
    inserter.current = { key: `${newId}|${others.join()}`, ins: new Inserter(others, newId) };
  }
  const { ins } = inserter.current;
  const total = Math.ceil(Math.log2(others.length + 1));

  const reported = useRef("");
  useEffect(() => {
    // first plan on the list, or the last answer placed it: report once per prompt
    if (ins.done && reported.current !== inserter.current.key) {
      reported.current = inserter.current.key;
      onDone(ins.result());
    }
  }, [ins, asked, onDone]);

  if (ins.done || skipped) return null;
  const against = ins.next();
  const answer = better => { ins.answer(better); setAsked(n => n + 1); };
  return <section className="rank-prompt" aria-labelledby={`rank-${newId}`}>
    <div className="rank-prompt-head">
      <strong id={`rank-${newId}`}>Compare two walks</strong>
      {total > 1 && <span>Question {Math.min(asked + 1, total)} of about {total}</span>}
    </div>
    <p className="rank-why">A few quick picks put your walks in order. Each journey in Me shows its place: #1 is your favorite.</p>
    <div className="rank-choices">
      <button type="button" onClick={() => answer(true)}>{titleOf(newId)}<small>the one you just did</small></button>
      <span className="rank-or">or</span>
      <button type="button" onClick={() => answer(false)}>{titleOf(against)}<small>{ranking.indexOf(against) === 0 ? "your favorite so far" : `your number ${ranking.indexOf(against) + 1}`}</small></button>
    </div>
    <div className="rank-footer">
      <button type="button" className="rank-tie" onClick={() => { ins.tie(); setAsked(n => n + 1); }}>Too close to call</button>
      <button type="button" className="rank-tie" onClick={() => setSkipped(true)}>Not now</button>
    </div>
  </section>;
}

// ---------- Me ----------
const FIRST = 8; // journeys on the page before "Earlier walks"
const facts = c => [factsOf(c),
  c.priceCategory && (c.priceCategory === "FREE" ? "free" : c.priceCategory),
  Number.isFinite(c.peopleWith) && (c.peopleWith === 0 ? "solo" : `with ${c.peopleWith} ${c.peopleWith === 1 ? "person" : "people"}`)].filter(Boolean).join(" · ");

/** One finished walk: its picture, its name, its day, and a way to live it again. */
function Journey({ item: c, walk, place, shared, onOpen, onReplay }) {
  return <article className="activity activity-open">
    <div className="activity-map"><RoutePicture path={c.path} stops={c.walked ?? walk?.stops}/></div>
    <header>
      <div>
        <small>{dayLabel(c.completedAt)} · {c.area}{c.category === "Logged excursion" && " · Logged by hand"}{endedEarly(c) && ` · ${endedAs(c)}`}{shared !== undefined && ` · ${shared ? sharedWith(shared) : "Only me"}`}</small>
        {/* the title is the real button; its ::after stretches over the card, so screen readers keep the card's content */}
        <h3><button type="button" className="activity-link" onClick={onOpen}>{c.title}</button></h3>
      </div>
      {place > 0 && <span className="rank-badge">#{place}</span>}
    </header>
    <p className="activity-facts">{facts(c)}</p>
    {c.comments && <p className="activity-comments">{c.comments}</p>}
    <ActivityPhotos paths={c.photoPaths} activityId={c.activityId} title={c.title}/>
    {onReplay && canReplay(c, walk) && <div className="activity-replay">
      <ReplayButton walk={{ path: c.path, stops: c.walked ?? walk?.stops ?? [] }} name={c.title} onReplay={onReplay}/>
    </div>}
  </article>;
}

export function MePage({ profile, walks, avatarPath, avatarUrl, canUploadAvatar, onClose, onSaveProfile, nameLoading, nameError,
  signedIn = false, settled = true, onExitGuest = null, savingOuting, onOpenWalk, onReplay = null, onSample, onLogPast, sharedAs = null, notice = null, onListToggle = null, onDeleteList = null, onChange, keeping = null, photoRemoval = null }) {
  const [editing, setEditing] = useState(false);
  const [everything, setEverything] = useState(false);
  const kept = usePhotos(); // finds and photos
  const page = useRef(null), heading = useRef(null), noticeLine = useRef(null);
  // live completions and logged past walks in one list, by the day they happened
  const completions = useMemo(() => legible(profile.completions).sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt))), [profile.completions]);
  const byId = useMemo(() => new Map(walks.map(walk => [walk.id, walk])), [walks]);
  const photos = useMemo(() => yourPhotos({ ...kept, finds: FINDS, titleOf: id => byId.get(id)?.title,
    stopOf: (id, name) => name && byId.get(id)?.stops?.find(stop => stop.name === name)?.point }).map(photo => ({ ...photo, remove: photoRemoval?.(photo) })), [kept, byId]); // eslint-disable-line react-hooks/exhaustive-deps -- the words are read when it's opened
  const hadPhotos = useRef(false);
  useEffect(() => { // the last one was deleted: its section went, and the focus with it
    if (hadPhotos.current && !photos.length && document.activeElement === document.body) heading.current?.focus();
    hadPhotos.current = photos.length > 0;
  }, [photos.length]);
  const remembered = useMemo(() => worthRemembering(completions, { ranking: profile.ranking, album: kept.album }), [completions, profile.ranking, kept.album]);
  const shown = everything ? completions : completions.slice(0, FIRST);
  usePageDialog({ first: () => noticeLine.current ?? heading.current, onClose }); // back from a delete: on the line that says what went

  return <div ref={page} className="profile-page me-page" role="dialog" aria-modal="true" aria-labelledby="profile-name">
    <div className="me">
      <div className="me-city">
        <header className="me-head">
          <Avatar name={profile.name} size={52} src={avatarUrl} contain={isPresetAvatar(avatarPath)}/>
          <h1 id="profile-name" ref={heading} tabIndex={-1}>{profile.name}</h1>
          {!editing && <button type="button" className="name-edit" disabled={nameLoading} onClick={() => setEditing(true)} aria-label="Edit profile"><Icon name="pencil" size={18}/></button>}
        </header>
        {editing && <EditProfile {...{ profile, avatarPath, avatarUrl, canUploadAvatar, onSaveProfile }} nameRequired={signedIn} onDone={() => setEditing(false)}/>}
        {nameLoading && <p role="status">Loading your display name…</p>}
        {nameError && <p className="editor-error" role="alert">{nameError}</p>}
        <YourBoston completions={completions} walks={walks} photos={photos} settled={settled} onOpenWalk={onOpenWalk} onFind={onClose} onChange={onChange}>
          {completions.length > 0 && <Months completions={completions}/>}
        </YourBoston>
        {onExitGuest && <div className="me-guest">
          <p>You’re a guest, so only this browser can open your walks. Clearing this site’s data loses them.</p>
          <button type="button" className="plan-secondary" disabled={savingOuting} onClick={onExitGuest}>Sign in or create an account</button>
        </div>}
      </div>

      <div className="me-kept">
        <Photographs photos={photos} inAccount={Boolean(keeping?.wanted())} unopened={keeping?.state().unopened}/>
        <section className="journeys" aria-labelledby="feed-title">
          <div className="me-head-row">
            <h2 id="feed-title">Journeys</h2>
            {onLogPast && <button type="button" className="plan-secondary feed-log" onClick={onLogPast}><Icon name="plus" size={16}/>Log a past walk</button>}
          </div>
          {/* after a delete from a walk you opened here: back here, and one quiet line says what went (research R14) */}
          {notice && <p ref={noticeLine} tabIndex={-1} className={`plan-notice ${notice.failed ? "is-failed" : ""}`} role={notice.failed ? "alert" : "status"}>{!notice.failed && <Icon name="check" size={16}/>}{notice.text}</p>}
          {completions.length === 0
            ? <div className="feed-empty">
                <p>A walk you finish is kept here with its route, its photographs and a replay.</p>
                {/* demo helper: only in development builds */}
                {process.env.NODE_ENV !== "production" && <button type="button" className="plan-secondary" onClick={() => onSample(sampleActivity(walks, walkStats))}>Load sample activity</button>}
              </div>
            : <>
              {remembered && <button type="button" className="remembered" onClick={() => onOpenWalk(remembered.completion.walkId, remembered.completion.id)}>
                <span className="walk-row-picture"><RoutePicture path={remembered.completion.path} stops={byId.get(remembered.completion.walkId)?.stops} w={104} h={104}/></span>
                <span><small>{remembered.why}</small><strong>{remembered.completion.title}</strong></span>
                <Icon name="arrow" size={18}/>
              </button>}
              <ol className="feed-list">{shown.map(c => <li key={c.id}>
                <Journey item={c} walk={byId.get(c.walkId)} place={profile.ranking.indexOf(c.walkId) + 1} shared={sharedAs?.(c.id)}
                  onOpen={() => onOpenWalk(c.walkId, c.id)} onReplay={onReplay ? () => onReplay(c.id) : null}/>
              </li>)}</ol>
              {completions.length > shown.length && <button type="button" className="plan-secondary feed-more" onClick={() => setEverything(true)}>Earlier walks</button>}
            </>}
        </section>
        <ComingUp profile={profile} walks={walks} onOpenWalk={onOpenWalk}/>
        {onListToggle && <YourLists lists={profile.lists} walks={walks} onOpenWalk={onOpenWalk} onListToggle={onListToggle} onDeleteList={onDeleteList}/>}
        <Badges completions={completions}/>
      </div>
    </div>
  </div>;
}

/** What the last six months of walking came to: routes' lengths, never measured steps. */
function Months({ completions }) {
  const months = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      const inMonth = completions.filter(c => { const t = new Date(c.completedAt); return t.getFullYear() === d.getFullYear() && t.getMonth() === d.getMonth(); });
      return { label: d.toLocaleDateString("en-US", { month: "short" }), miles: round1(inMonth.reduce((sum, c) => sum + (c.miles ?? 0), 0)), walks: inMonth.length };
    });
  }, [completions]);
  const most = Math.max(1, ...months.map(m => m.miles)), now = months.at(-1);
  return <section className="profile-month" aria-labelledby="month-title">
    <h3 id="month-title">By month</h3>
    <p>{now.walks ? `${now.walks} ${now.walks === 1 ? "walk" : "walks"} this month, ${now.miles} mi of routes.` : "No walks yet this month."}</p>
    {/* focusable, so the arrow keys can scroll it when large text makes it wider than the page */}
    <div className="month-chart" role="img" tabIndex={0} aria-label={`Miles of routes walked per month: ${months.map(m => `${m.label} ${m.miles}`).join(", ")}`}>
      {months.map((m, i) => <div key={m.label} className="month-bar">
        <span className={i === months.length - 1 ? "now" : ""} style={{ height: `${Math.max(4, (m.miles / most) * 100)}%` }} title={`${m.miles} mi`}/>
        <small>{m.label}</small>
      </div>)}
    </div>
  </section>;
}

/** Name and picture. */
function EditProfile({ profile, avatarPath, avatarUrl, canUploadAvatar, onSaveProfile, nameRequired, onDone }) {
  const [draftName, setDraftName] = useState(profile.name);
  const [draftAvatarPath, setDraftAvatarPath] = useState(avatarPath);
  const [draftAvatarFile, setDraftAvatarFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // a refusal shows under the form, which can run past the tab bar at 320: bring it into view, as Log a walk does (P3-9)
  const alert = useRef(null);
  useEffect(() => { if (error) alert.current?.scrollIntoView({ block: "nearest" }); }, [error]);
  useEffect(() => () => { if (draftAvatarFile?.preview) URL.revokeObjectURL(draftAvatarFile.preview); }, [draftAvatarFile]);

  async function save(event) {
    event.preventDefault();
    const name = draftName.trim();
    if (saving || (nameRequired && !name)) return;
    setSaving(true);
    setError("");
    try {
      await onSaveProfile({ name, avatarPath: draftAvatarPath, avatarFile: draftAvatarFile?.file ?? null });
      onDone();
    } catch (failure) {
      setError(friendlyError(failure, "Couldn’t save your profile."));
      setSaving(false);
    }
  }
  function chooseUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      validateProfileAvatar(file);
      setDraftAvatarFile({ file, preview: URL.createObjectURL(file), before: draftAvatarPath });
      setDraftAvatarPath(null);
      setError("");
    } catch (failure) {
      setError(failure.message);
    }
  }
  // the preview couldn't be drawn (a HEIC outside Safari, a broken file): refuse it now, back to the picture chosen before
  function refuseUpload() {
    setError(avatarRefusal(draftAvatarFile.file));
    setDraftAvatarPath(draftAvatarFile.before);
    setDraftAvatarFile(null);
  }
  const custom = draftAvatarPath && !isPresetAvatar(draftAvatarPath);

  return <form className="name-form" onSubmit={save}>
    <label className="name-field">Display name
      <input id="profile-name-input" className="profile-name-input" autoFocus required={nameRequired} disabled={saving} value={draftName}
        onChange={event => setDraftName(event.target.value)} maxLength={30} aria-label="Your name"/></label>
    <fieldset className="profile-avatar-picker" disabled={saving}>
      <legend>Choose a profile picture</legend>
      <div className="profile-avatar-options">
        {DEFAULT_PROFILE_AVATARS.map(option => {
          const path = presetAvatarPath(option.id);
          return <button key={option.id} type="button" className="profile-avatar-option" aria-pressed={!draftAvatarFile && draftAvatarPath === path} aria-label={option.label}
            onClick={() => { setDraftAvatarFile(null); setDraftAvatarPath(path); setError(""); }}><img src={option.src} alt=""/></button>;
        })}
        <label className={`profile-avatar-option profile-avatar-upload${draftAvatarFile || custom ? " selected" : ""}`}>
          {/* no HEIC: Chrome and Firefox can't open it; iOS is expected to hand over a JPEG when HEIC isn't asked for (not yet checked on a device) */}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseUpload} disabled={!canUploadAvatar}/>
          {draftAvatarFile?.preview || custom
            ? <img src={draftAvatarFile?.preview ?? avatarUrl} alt="Custom profile preview" onError={draftAvatarFile ? refuseUpload : undefined}/>
            : <span><strong>+</strong><small>{canUploadAvatar ? "Your photo" : "Sign in to upload"}</small></span>}
        </label>
      </div>
    </fieldset>
    {error && <p ref={alert} className="editor-error" role="alert">{error}</p>}
    <div className="profile-account-actions">
      <button type="submit" className="plan-primary" disabled={saving || (nameRequired && !draftName.trim())}>{saving ? "Saving…" : "Save profile"}</button>
      <button type="button" className="plan-secondary" disabled={saving} onClick={onDone}>Cancel</button>
    </div>
  </form>;
}

/** Me, Settings: a full page with the tab bar under it. Escape goes back to the map; focus starts on its heading and returns to the tab. */
export function usePageDialog({ first, onClose }) {
  useEffect(() => {
    const opener = pressed();
    first()?.focus({ preventScroll: true });
    const onKey = event => { if (event.key === "Escape" && !event.defaultPrevented && !openLayers() && !event.target.closest?.("dialog")) onClose(); }; // a question on the page has its own, and so has what's open over it
    document.addEventListener("keydown", onKey);
    document.documentElement.classList.add("profile-open");
    return () => { document.removeEventListener("keydown", onKey); document.documentElement.classList.remove("profile-open");
      // the button that opened the page can be gone (the first-launch line's): then the screen's heading
      (opener?.isConnected && opener !== document.body ? opener : document.querySelector("#walk-title, #what-now-title"))?.focus?.({ preventScroll: true });
    };
  }, [onClose]); // eslint-disable-line react-hooks/exhaustive-deps
}
