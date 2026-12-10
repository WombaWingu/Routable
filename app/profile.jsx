"use client";

// Profile ("You"): cover + identity, activity feed with route thumbnails, this month's walking,
// and your ranked list ("Which walk was better?").
// Walk activity and rankings live in this browser.

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./icons";
import { ConfirmStep } from "./confirm-step";
import { walkStats } from "./walks";
import { sampleActivity } from "../lib/profile-store.mjs";
import { Inserter } from "../lib/ranking.mjs";
import { loadGoogleMaps, mapPoint } from "../lib/google-maps.mjs";
import { MAP_STYLES, routeTheme } from "../lib/map-style.mjs";
import { useResolvedTheme } from "./theme";
import { DEFAULT_PROFILE_AVATARS, isPresetAvatar, presetAvatarPath, validateProfileAvatar } from "../lib/profile-avatar.mjs";
import { TopoArt } from "./topo-art";
import { HarborWater } from "./harbor-water";
import Lenis from "lenis";
import gsap from "gsap";
import { lineChipColors } from "./route-list";
import { FINDS } from "../lib/walk-content.mjs";
import { loadFound } from "../lib/finds.mjs";
import { albumWalks, loadWalkPhotos } from "../lib/stop-photos.mjs";


// ---------- small pieces ----------

// "Your Boston": the finds you've photographed on walks, grouped by neighborhood. Photos live on this device.
function YourBoston() {
  const [found, setFound] = useState({});
  const [walks, setWalks] = useState([]); // your photos on the way, a group per walk, newest walk first
  useEffect(() => { setFound(loadFound()); setWalks(albumWalks(loadWalkPhotos())); }, []);
  const groups = useMemo(() => {
    const byArea = new Map();
    for (const find of FINDS) if (found[find.id] && find.name) byArea.set(find.area, [...(byArea.get(find.area) ?? []), find]);
    return [...byArea];
  }, [found]);
  if (!groups.length && !walks.length) return null;
  return <section className="your-boston card-block" aria-labelledby="your-boston-title">
    <h2 id="your-boston-title">Your Boston</h2>
    {walks.map(walk => <div key={walk.id} className="your-boston-area">
      <h3>{walk.title} <span>{walk.shots.length} {walk.shots.length === 1 ? "photo" : "photos"}</span></h3>
      <ul>{walk.shots.map(shot => <li key={shot.at}>
        <img src={shot.photo} alt={shot.prompt ?? (shot.to ? `On the way to ${shot.to}` : "On the way")}/>
      </li>)}</ul>
    </div>)}
    {groups.map(([area, finds]) => <div key={area} className="your-boston-area">
      <h3>{area} <span>{finds.length} {finds.length === 1 ? "find" : "finds"}</span></h3>
      <ul>{finds.map(find => <li key={find.id}>
        <img src={found[find.id].photo} alt={find.name}/>
      </li>)}</ul>
    </div>)}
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

/** A non-interactive mini Google map showing the route in its real Boston context. */
export function RouteThumb({ path }) {
  const mapElement = useRef(null);
  const theme = useResolvedTheme();

  useEffect(() => {
    if (!mapElement.current || !path?.length) return;
    const ROUTE_THEME = routeTheme(theme);
    let disposed = false;
    let overlays = [];
    let map;

    const draw = async () => {
      try {
        const maps = await loadGoogleMaps();
        await maps.importLibrary("maps");
        if (disposed || !mapElement.current) return;

        map = new maps.Map(mapElement.current, {
          center: mapPoint(path[0]),
          zoom: 14,
          styles: MAP_STYLES[theme].walkOpen,
          disableDefaultUI: true,
          clickableIcons: false,
          gestureHandling: "none",
          keyboardShortcuts: false,
          backgroundColor: MAP_STYLES[theme].walkOpen[0].stylers[0].color, // the land color, so no flash before tiles
        });
        const bounds = new maps.LatLngBounds();
        const mapPath = path.map(point => {
          const position = mapPoint(point);
          bounds.extend(position);
          return position;
        });
        overlays = [
          new maps.Polyline({ map, path: mapPath, strokeColor: ROUTE_THEME.casing, strokeWeight: 7, strokeOpacity: 1 }),
          // a finished walk: the walked green, as on the overview map (every thumb here is a walk someone did)
          new maps.Polyline({ map, path: mapPath, strokeColor: ROUTE_THEME.walked, strokeWeight: 4, strokeOpacity: 1 }),
          // start and end dots: a fixed size on screen (a Circle is sized in meters and swallows short routes)
          ...[mapPath[0], mapPath.at(-1)].map(position => new maps.Marker({
            map, position, clickable: false,
            icon: { path: maps.SymbolPath.CIRCLE, scale: 6, fillColor: ROUTE_THEME.stop, fillOpacity: 1,
              strokeColor: ROUTE_THEME.stopRing, strokeOpacity: 1, strokeWeight: 2.5 },
          })),
        ];
        if (path.length === 1) map.setZoom(15);
        else map.fitBounds(bounds, 24);
        mapElement.current.dataset.loaded = "true";
      } catch {
        if (!disposed && mapElement.current) mapElement.current.dataset.error = "true";
      }
    };

    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      draw();
    }, { rootMargin: "240px" });
    observer.observe(mapElement.current);

    return () => {
      disposed = true;
      observer.disconnect();
      overlays.forEach(overlay => overlay.setMap(null));
      mapsCleanup(map);
    };
  }, [path, theme]);

  if (!path?.length) return <div className="route-thumb empty"/>;
  return <div ref={mapElement} className="route-thumb" aria-hidden="true"/>;
}

function mapsCleanup(map) {
  if (map && window.google?.maps?.event) window.google.maps.event.clearInstanceListeners(map);
}

export function ActivityPhotos({ paths, activityId, title }) {
  const [state, setState] = useState({ loading: Boolean(paths?.length || activityId), urls: [], error: "" });

  useEffect(() => {
    if (!paths?.length && !activityId) {
      setState({ loading: false, urls: [], error: "" });
      return;
    }
    let stale = false;
    import("../lib/supabase.mjs").then(async ({ supabase }) => {
      let photoPaths = paths ?? [];
      if (!photoPaths.length && activityId) {
        const { data: photos, error: lookupError } = await supabase.from("activity_photos")
          .select("storage_path").eq("activity_id", activityId);
        if (lookupError) throw lookupError;
        photoPaths = (photos ?? []).map(photo => photo.storage_path).filter(Boolean);
      }
      if (!photoPaths.length) {
        if (!stale) setState({ loading: false, urls: [], error: "" });
        return;
      }
      const { data, error } = await supabase.storage.from("activity-photos").createSignedUrls(photoPaths, 60 * 60);
      if (stale) return;
      if (error) setState({ loading: false, urls: [], error: "Photos couldn’t be loaded." });
      else setState({ loading: false, urls: (data ?? []).map(item => item.signedUrl).filter(Boolean), error: "" });
    }).catch(() => { if (!stale) setState({ loading: false, urls: [], error: "Photos couldn’t be loaded." }); });
    return () => { stale = true; };
  }, [paths, activityId]);

  if (state.loading) return <p className="activity-photo-status" role="status">Loading photos…</p>;
  if (state.error) return <p className="activity-photo-status error">{state.error}</p>;
  if (!state.urls.length) return null;
  return <div className={`activity-photos count-${Math.min(state.urls.length, 3)}`}>
    {state.urls.map((url, index) => <img key={url} src={url} alt={`${title} photo ${index + 1}`}/>)}
  </div>;
}

function dayLabel(iso) {
  const d = new Date(iso), now = new Date();
  const days = Math.floor((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString("en-US", { weekday: "long" });
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
const timeLabel = min => min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;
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
    <p className="rank-why">A few quick picks put your walks in order. Each walk on your Profile shows its place: #1 is your favorite.</p>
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

// ---------- page ----------
export function ProfilePage({ profile, walks, avatarPath, avatarUrl, canUploadAvatar, onClose, onSaveProfile,
  nameLoading, nameError, onSignOut, onExitGuest, savingOuting, onOpenWalk, onSample, onReset, onLogPast, sharedKeys = null, theme = "system", onTheme = null }) {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [draftAvatarPath, setDraftAvatarPath] = useState(avatarPath);
  const [clearing, setClearing] = useState(false);
  const clearButton = useRef(null);
  const [draftAvatarFile, setDraftAvatarFile] = useState(null);
  const [savingName, setSavingName] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [accountError, setAccountError] = useState("");
  const close = useRef(null);
  const { completions, ranking } = profile;

  useEffect(() => () => {
    if (draftAvatarFile?.preview) URL.revokeObjectURL(draftAvatarFile.preview);
  }, [draftAvatarFile]);

  useEffect(() => {
    const opener = document.activeElement; // focus goes back here when Profile closes
    close.current?.focus();
    const onKey = event => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.documentElement.classList.add("profile-open");
    return () => { document.removeEventListener("keydown", onKey); document.documentElement.classList.remove("profile-open"); opener?.focus?.(); };
  }, [onClose]);

  const months = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      const inMonth = completions.filter(c => { const t = new Date(c.completedAt); return t.getFullYear() === d.getFullYear() && t.getMonth() === d.getMonth(); });
      return { label: d.toLocaleDateString("en-US", { month: "short" }), miles: round1(inMonth.reduce((sum, c) => sum + c.miles, 0)), plans: inMonth.length, minutes: inMonth.reduce((sum, c) => sum + c.minutes, 0) };
    });
  }, [completions]);
  const thisMonth = months.at(-1);
  const maxMiles = Math.max(1, ...months.map(m => m.miles));

  async function saveName(event) {
    event.preventDefault();
    const name = draftName.trim();
    if (savingName || (onSignOut && !name)) return;
    setSavingName(true);
    setAccountError("");
    try {
      await onSaveProfile({ name, avatarPath: draftAvatarPath, avatarFile: draftAvatarFile?.file ?? null });
      setDraftAvatarFile(null);
      setEditing(false);
    } catch (error) {
      setAccountError(error?.message || "Couldn’t save your profile.");
    } finally {
      setSavingName(false);
    }
  }

  function beginEditing() {
    setDraftName(profile.name);
    setDraftAvatarPath(avatarPath);
    setDraftAvatarFile(null);
    setAccountError("");
    setEditing(true);
  }

  function choosePreset(id) {
    setDraftAvatarFile(null);
    setDraftAvatarPath(presetAvatarPath(id));
    setAccountError("");
  }

  function chooseUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      validateProfileAvatar(file);
      setDraftAvatarFile({ file, preview: URL.createObjectURL(file) });
      setDraftAvatarPath(null);
      setAccountError("");
    } catch (error) {
      setAccountError(error.message);
    }
  }

  function cancelEditing() {
    setDraftAvatarFile(null);
    setAccountError("");
    setEditing(false);
  }

  async function signOut() {
    setSigningOut(true);
    setAccountError("");
    try {
      await onSignOut();
    } catch (error) {
      setAccountError(error?.message || "Couldn’t sign out. Try again.");
    } finally {
      setSigningOut(false);
    }
  }

  // Desktop wheel and trackpad scroll eases through Profile's long column (Lenis, driven by GSAP's ticker); touch keeps
  // the phone's own scrolling, and reduced motion keeps the browser's.
  const page = useRef(null);
  useEffect(() => {
    if (!page.current || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ wrapper: page.current, content: page.current.querySelector(".profile-grid") ?? page.current, lerp: 0.12 }); // content: watched for growth
    const tick = time => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    return () => { gsap.ticker.remove(tick); lenis.destroy(); };
  }, []);

  return <div ref={page} className="profile-page" role="dialog" aria-modal="true" aria-labelledby="profile-name">
    <div className="profile-cover">
      <HarborWater/>
      <TopoArt/>
      <button ref={close} type="button" className="profile-back" onClick={onClose}><Icon name="arrowLeft" size={18}/>Map</button>
    </div>

    <div className="profile-grid">
      <section className="profile-id">
        <div className="profile-avatar"><Avatar name={profile.name} size={104} src={avatarUrl} contain={isPresetAvatar(avatarPath)}/></div>
        {editing
          ? <form className="name-form" onSubmit={saveName}>
              <div className="profile-name-heading">
                <input id="profile-name" className="profile-name-input" autoFocus required={Boolean(onSignOut)}
                  disabled={savingName || signingOut} value={draftName}
                  onChange={event => setDraftName(event.target.value)} maxLength={30} aria-label="Your name"/>
              </div>
              <fieldset className="profile-avatar-picker" disabled={savingName || signingOut}>
                <legend>Choose a profile picture</legend>
                <div className="profile-avatar-options">
                  {DEFAULT_PROFILE_AVATARS.map(option => {
                    const path = presetAvatarPath(option.id);
                    return <button key={option.id} type="button" className="profile-avatar-option"
                      aria-pressed={!draftAvatarFile && draftAvatarPath === path} aria-label={option.label}
                      onClick={() => choosePreset(option.id)}>
                      <img src={option.src} alt=""/>
                    </button>;
                  })}
                  <label className={`profile-avatar-option profile-avatar-upload${draftAvatarFile || (draftAvatarPath && !isPresetAvatar(draftAvatarPath)) ? " selected" : ""}`}>
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={chooseUpload}
                      disabled={!canUploadAvatar}/>
                    {draftAvatarFile?.preview || (draftAvatarPath && !isPresetAvatar(draftAvatarPath) ? avatarUrl : null)
                      ? <img src={draftAvatarFile?.preview ?? avatarUrl} alt="Custom profile preview"/>
                      : <span><strong>+</strong><small>{canUploadAvatar ? "Your photo" : "Sign in to upload"}</small></span>}
                  </label>
                </div>
              </fieldset>
              <div className="profile-account-actions">
                <button type="submit" className="plan-primary" disabled={savingName || signingOut || (onSignOut && !draftName.trim())}>{savingName ? "Saving…" : "Save profile"}</button>
                <button type="button" className="plan-secondary" disabled={savingName} onClick={cancelEditing}>Cancel</button>
              </div>
            </form>
          : <div className="profile-name-heading">
              <h1 id="profile-name">{profile.name}</h1>
              <button type="button" className="name-edit" disabled={nameLoading || signingOut}
                onClick={beginEditing} aria-label="Edit profile"><Icon name="pencil" size={15}/></button>
            </div>}
        {nameLoading && <p role="status">Loading your display name…</p>}
        {(accountError || nameError) && <p className="editor-error" role="alert">{accountError || nameError}</p>}
        <p className="profile-where">Boston, MA</p>
        <div className="profile-account-actions">
          {onSignOut
            ? <button type="button" className="plan-secondary" disabled={signingOut || savingName || savingOuting} onClick={signOut}>
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            : onExitGuest && <button type="button" className="plan-primary" disabled={savingOuting} onClick={onExitGuest}>Sign in or create an account</button>}
        </div>
        {onExitGuest && <p className="profile-guest-note">You’re a guest, so your walks are saved in this browser only. Clearing this site’s data removes them.</p>}
        {onTheme && <fieldset className="theme-choice">
          <legend>Appearance</legend>
          <div className="theme-segments">
            {[["system", "System"], ["light", "Light"], ["dark", "Dark"]].map(([value, label]) =>
              <button key={value} type="button" aria-pressed={theme === value} onClick={() => onTheme(value)}>{label}</button>)}
          </div>
        </fieldset>}
      </section>

      <YourBoston/>

      <section className="profile-month card-block" aria-labelledby="month-title">
        <h2 id="month-title">This month</h2>
        <div className="month-stats">
          <div><span>Distance</span><strong>{thisMonth.miles} mi</strong></div>
          <div><span>Time</span><strong>{timeLabel(thisMonth.minutes)}</strong></div>
          <div><span>Walks</span><strong>{thisMonth.plans}</strong></div>
        </div>
        <div className="month-chart" role="img" aria-label={`Miles walked per month: ${months.map(m => `${m.label} ${m.miles}`).join(", ")}`}>
          {months.map((m, i) => <div key={m.label} className="month-bar">
            <span className={i === months.length - 1 ? "now" : ""} style={{ height: `${Math.max(4, (m.miles / maxMiles) * 100)}%` }} title={`${m.miles} mi`}/>
            <small>{m.label}</small>
          </div>)}
        </div>
      </section>

      <section className="profile-feed" aria-labelledby="feed-title">
        <div className="feed-head">
          <h2 id="feed-title">Activity</h2>
          {onLogPast && <button type="button" className="plan-secondary feed-log" onClick={onLogPast}><Icon name="plus" size={16}/>Log a past walk</button>}
        </div>
        {completions.length === 0
          ? <div className="feed-empty">
              <Icon name="route" size={28}/>
              <strong>No walks finished yet</strong>
              <p>Pick a walk, tap “Start walk” and go. It’ll show up here with its route.</p>
              <div>
                <button type="button" className="plan-primary" onClick={onClose}>Find a walk</button>
                {/* demo helper: only in development builds */}
                {process.env.NODE_ENV !== "production" && <button type="button" className="plan-secondary" onClick={() => onSample(sampleActivity(walks, walkStats))}>Load sample activity</button>}
              </div>
            </div>
          : <ol className="feed-list">
              {completions.map(c => {
                const linkedWalk = walks.find(walk => walk.id === c.walkId);
                const tStation = c.tStation ?? linkedWalk?.tStation;
                const tLine = c.tLines?.[0] ?? linkedWalk?.tLines?.[0];
                return <li key={c.id}>
                {/* the title is the real button; its ::after stretches over the card, so screen readers keep the card's content */}
                <article className="activity activity-open">
                  <header>
                    {/* your own walks: no avatar on each one, so everything sits on one left edge */}
                    <div>
                      <small>{dayLabel(c.completedAt)} · {c.area}{c.category === "Logged excursion" && " · Logged by hand"}{sharedKeys && (sharedKeys.has(c.id) ? " · Shared with friends" : " · Only me")}</small>
                      <h3><button type="button" className="activity-link" onClick={() => onOpenWalk(c.walkId, c.id)}>{c.title}</button></h3>
                    </div>
                    {ranking.includes(c.walkId) && <span className="rank-badge">#{ranking.indexOf(c.walkId) + 1}</span>}
                  </header>
                  <div className="activity-stats">
                    <div><span>Distance</span><strong>{c.miles} mi</strong></div>
                    <div><span>Stops</span><strong>{c.stops}</strong></div>
                    <div><span>Time</span><strong>{timeLabel(c.minutes)}</strong></div>
                  </div>
                  {tStation && <span className="t-chip" style={lineChipColors(tLine)}>
                    <Icon name="train" size={14}/>{tStation}
                  </span>}
                  {(c.priceCategory || Number.isFinite(c.peopleWith)) && <div className="activity-details">
                    {c.priceCategory && <span>{c.priceCategory === "FREE" ? "Free" : c.priceCategory}</span>}
                    {Number.isFinite(c.peopleWith) && <span>{c.peopleWith === 0 ? "Solo" : `With ${c.peopleWith} ${c.peopleWith === 1 ? "person" : "people"}`}</span>}
                  </div>}
                  {c.comments && <p className="activity-comments">{c.comments}</p>}
                  <ActivityPhotos paths={c.photoPaths} activityId={c.activityId} title={c.title}/>
                  <div className="activity-map">
                    <RouteThumb path={c.path}/>
                  </div>
                </article>
              </li>})}
            </ol>}
      </section>

      {completions.length > 0 && (clearing
        ? <ConfirmStep text="This removes your activity and ranking from this browser. Your saved walks stay." action="Clear activity"
            home={clearButton} onCancel={() => setClearing(false)} onConfirm={() => { setClearing(false); onReset(); }}/>
        : <p className="profile-footer">
            Saved in this browser only.{" "}
            <button ref={clearButton} type="button" onClick={() => setClearing(true)}>Clear activity</button>
          </p>)}
    </div>
  </div>;
}
