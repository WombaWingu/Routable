"use client";

// Settings: the account, how the app looks and moves, what's private, and what happens to your data. Everything a person
// can change is a control here; everything they can't is said in a plain sentence, never a dead switch.

import { useEffect, useMemo, useRef, useState } from "react";
import { ConfirmStep } from "./confirm-step";
import { savePhotos, signOutWords } from "../lib/sign-out.mjs";
import { Icon } from "./icons";
import { LikesPage } from "./outing";
import { PageSheet } from "./page-sheet";
import { usePageDialog } from "./profile";
import { UsageRow } from "./usage";
import { analytics, usageBuild } from "../lib/analytics.mjs";
import { tasteDetail } from "../lib/discover.mjs";
import { legalOn, livingCityOn, openPlaces, placesLayerOn, socialOn, supportEmail } from "../lib/features.mjs";
import { friendlyError } from "../lib/friendly-error.mjs";
import { keptLine } from "../lib/kept-photos.mjs";
import { likesLine } from "../lib/outing.mjs";
import { friendlyAuthError } from "../lib/auth-errors.mjs";
import { blockedPeople, unblockPerson } from "../lib/social.mjs";
import { openReports } from "../lib/moderation.mjs";
import { ReportsPage } from "./reports";

/** One panel of rows. `status` is what just happened there, `note` the plain fact under it. */
function Group({ title, note, status, children }) {
  const id = `settings-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return <section className="settings-group" aria-labelledby={id}><h2 id={id}>{title}</h2><div className="settings-rows">{children}</div>
    {status}{note && <p className="settings-note">{note}</p>}</section>;
}
/** A row. `note` is its current state, in words; the arrow is only on one that opens a page. */
const Row = ({ icon, label, note, onClick, href, opens = Boolean(href), danger = false, disabled = false }) => {
  const inner = <><Icon name={icon} size={20}/><span><strong>{label}</strong>{note && <small>{note}</small>}</span>{opens && <Icon name="chevronRight" size={18}/>}</>;
  return href ? <a className="settings-row" href={href}>{inner}</a>
    : <button type="button" className={`settings-row ${danger ? "is-danger" : ""}`} disabled={disabled} onClick={onClick}>{inner}</button>;
};
/** One choice of a few, side by side. */
function Choice({ legend, note, value, options, onChange }) {
  const id = `settings-choice-${legend.toLowerCase().replace(/\W+/g, "-")}`;
  return <div className="settings-choice" role="group" aria-labelledby={id} aria-describedby={note && `${id}-note`}>
    <span><strong id={id}>{legend}</strong>{note && <small id={`${id}-note`}>{note}</small>}</span>
    <div className="theme-segments">{options.map(([id, label]) =>
      <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{label}</button>)}</div>
  </div>;
}

function Password({ client, onClose }) {
  const [state, setState] = useState({ busy: false, error: "", done: false });
  async function save(event) {
    event.preventDefault();
    setState({ busy: true, error: "", done: false });
    const { error } = await client.auth.updateUser({ password: new FormData(event.currentTarget).get("password") }).catch(error => ({ error }));
    setState({ busy: false, error: error ? friendlyAuthError(error) : "", done: !error });
  }
  return <PageSheet title="Password" onClose={onClose}>
    {state.done ? <p className="page-sheet-lede" role="status">Your new password is saved.</p>
      : <form className="settings-form" onSubmit={save}>
        <label>New password<input name="password" type="password" autoComplete="new-password" minLength={6} required aria-describedby="new-password-hint"/></label>
        <small id="new-password-hint">At least 6 characters.</small>
        {state.error && <p className="editor-error" role="alert">{state.error}</p>}
        <button type="submit" className="plan-primary" disabled={state.busy}>{state.busy ? "Saving…" : "Save password"}</button>
      </form>}
  </PageSheet>;
}

/** The people you've blocked, each with a way back. */
function Blocked({ client, onChanged, onClose }) {
  const [people, setPeople] = useState(null), [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    blockedPeople(client).then(rows => live && setPeople(rows)).catch(() => live && setError("Couldn’t load your blocked list. Try again."));
    return () => { live = false; };
  }, [client]);
  async function unblock(id) {
    setError("");
    try { await unblockPerson(client, id); setPeople(rows => rows.filter(row => row.id !== id)); onChanged?.(); }
    catch (failure) { setError(friendlyError(failure, "Couldn’t unblock them. Try again.")); }
  }
  return <PageSheet title="Blocked people" onClose={onClose}>
    <p className="page-sheet-lede">Someone you block can’t find you, send you a request, or see anything you share. They aren’t told.</p>
    <p>{socialOn ? "To report or block someone, open the menu on their walk, or their page. For a comment or a message, it’s right under it." : "To report a walk or the person who shared it, open the menu on that walk in the Feed."}</p>
    {error && <p className="editor-error" role="alert">{error}</p>}
    {!people && !error && <p role="status">Loading…</p>}
    {people && !people.length && <p>You haven’t blocked anyone.</p>}
    {people?.length > 0 && <ul className="settings-people">{people.map(person => <li key={person.id}>
      <span>{person.name}</span><button type="button" className="plan-secondary" aria-label={`Unblock ${person.name}`} onClick={() => unblock(person.id)}>Unblock</button></li>)}</ul>}
  </PageSheet>;
}

// What ontheway has learned: the taste behind the walks picked for you, in words, each part forgettable. Nothing is
// inferred beyond walks you hearted or did, and nothing here is a profile of you. learned: tasteFrom's list (lib/for-you.mjs)
// with the recommender on; without it, the older kinds of walk behind "Right now".
function Learned({ profile, walks, learned, onForgetTaste, onUnhideAll, onClose }) {
  const detail = useMemo(() => learned ? learned.map(({ key, label, verb, title }) => ({ key, name: label, verb, title }))
    : [...tasteDetail(profile, new Map(walks.map(walk => [walk.id, walk])))].map(([key, item]) => ({ key, name: `${key} walks`, verb: item.hearts ? "hearted" : "walked", title: item.example })), [learned, profile, walks]);
  const hidden = profile.taste?.notFor ?? [];
  return <PageSheet title="What ontheway has learned" onClose={onClose}>
    <p className="page-sheet-lede">From walks you hearted or did. {!detail.length ? null : !learned ? "It picks “Right now” walks with it, and nothing else."
      : likesLine({ likes: profile.preferences?.likes }) ? "You’ve picked what you like yourself, so none of this is used." : "Until you pick what you like yourself, the first two choose your walks."}</p>
    {detail.length > 0 ? <ul className="learned-list">{detail.map(({ key, name, verb, title }) => <li key={key}>
      <span><strong>{name}</strong><small>Because you {verb} {title}</small></span>
      <button type="button" className="inline-link" onClick={() => onForgetTaste(key)}>Forget this</button>
    </li>)}</ul> : <p>Nothing yet.</p>}
    {hidden.length > 0 && <p className="learned-hidden">Some walks are hidden from {learned ? "the ones picked for you" : "Right now"}.
      <button type="button" className="inline-link" onClick={onUnhideAll}>Show them again</button></p>}
  </PageSheet>;
}

const LocationPage = ({ onClose }) => <PageSheet title="Your location" onClose={onClose}>
  <p className="page-sheet-lede">Your browser asks before ontheway can see where you are. You can say no and still use every walk.</p>
  <ul className="settings-facts">
    <li>While a page that needs it is open, it draws you on the map, moves the directions along, and finds walks and places near you.</li>
    <li>To give you directions from where you are, or places near you, that point goes to Google.</li>
    <li>No trace of where you went is recorded. A finished walk keeps its planned route and the stops you reached.</li>
    <li>A photo you take on the way keeps the spot it was taken, in this browser only.</li>
    <li>Nobody else can see where you are, friends included.</li>
  </ul>
  <p>To change your answer, use your browser’s settings for this site.</p>
</PageSheet>;

const photoCount = n => `${n} ${n === 1 ? "photo" : "photos"}`;
/** Photos taken on the way: kept in the account, or only in the browser that took them (docs/architecture/photos.md). */
function WalkPhotosPage({ keeping, onKeep, onClose }) {
  const state = keeping.state(), on = keeping.answer() === true, one = state.onlyThere === 1;
  const [asking, setAsking] = useState(false), [files, setFiles] = useState(null), [error, setError] = useState("");
  const choice = useRef(null);
  // the ones only the account has are fetched as soon as it's asked, so the save opens straight from the tap
  const fetchFiles = () => { setError(""); setFiles(null); keeping.files().then(setFiles, failure => setError(friendlyError(failure, "Couldn’t get those photos. Try again."))); };
  const pick = where => {
    if (where === "account") { setAsking(false); return onKeep(true); }
    if (!on || !state.kept) return onKeep(false);
    setAsking(true);
    if (state.onlyThere) fetchFiles();
  };
  const line = keptLine({ answer: on, ...state, offline: globalThis.navigator?.onLine === false });
  return <PageSheet title="Walk photos" onClose={onClose}>
    <p className="page-sheet-lede">The photos you take on the way, and your finds. Nobody else sees one unless you share it.</p>
    <div className="settings-rows walk-photos" ref={choice}>
      <Choice legend="Keep them" value={on ? "account" : "browser"} onChange={pick} options={[["account", "In my account"], ["browser", "In this browser"]]}/>
      {asking && <ConfirmStep home={choice} text={`This deletes ${photoCount(state.kept)} from your account. Each phone keeps the ones taken on it.${state.onlyThere ? ` ${one ? "One isn’t" : `${state.onlyThere} aren’t`} in this browser, so save ${one ? "it" : "them"} first.` : ""}`}
          action="Delete from my account" onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); onKeep(false); }}>
        {state.onlyThere > 0 && (error ? <p className="editor-error" role="alert">{error} <button type="button" className="inline-link" onClick={fetchFiles}>Try again</button></p>
          : <button type="button" className="plan-secondary" disabled={!files} onClick={() => savePhotos(files).catch(failure => setError(friendlyError(failure, "Couldn’t save your photos. Try again.")))}>
              {files ? `Save ${photoCount(files.length)}` : "Getting your photos…"}</button>)}
      </ConfirmStep>}
    </div>
    {on && <p className="finish-saved" role="status">{line.done && <Icon name="check" size={14}/>}<span>{line.done ? `${photoCount(state.kept)} in your account.` : line.text}</span>
      {line.again && <button type="button" className="inline-link" onClick={() => void keeping.run()}>Try again</button>}</p>}
    <ul className="settings-facts">
      <li>In your account, they’re on every phone you sign in on.</li>
      <li>Each keeps its time and the stops it was taken between. The exact spot stays in the browser that took it.</li>
      <li>Deleting a photo, its walk or your walk history deletes it from your account too.</li>
    </ul>
  </PageSheet>;
}

// Where your walks are now, as the finish card says of one walk (durability spec §9.5)
const KEPT = {
  synced: "Saved to your account, so your walks are on every phone you sign in on.",
  saving: "Saving to your account…",
  trying: "Still saving to your account. Your walks are in this browser meanwhile.",
  offline: "You’re offline. New walks stay in this browser and go to your account when you’re back online.",
  failed: "Couldn’t reach your account yet. Your walks are in this browser.",
  full: "This browser is out of room, so your latest walks aren’t kept yet.",
  rejected: "Your account couldn’t take everything. The rest is in this browser.",
  signed_out: "You’re signed out. Sign in again to save your walks to your account.",
};
const CREDITS = [
  ["Places, photos, opening hours, directions and the map", "Google Maps. Each photo names its photographer.", "https://maps.google.com/help/terms_maps/"],
  ["The map without Google", "© OpenStreetMap contributors, © CARTO", "https://www.openstreetmap.org/copyright"],
  ["T lines and stations", "Massachusetts Bay Transportation Authority schedule data", "https://www.mbta.com/developers"],
  ["Titles", "Young Serif, SIL Open Font License", "https://openfontlicense.org"],
  ["Icons", "Hugeicons, MIT License", "https://hugeicons.com"],
  ["Accounts and sync", "Supabase", "https://supabase.com"],
  ["Built with", "React, Next.js and three.js (MIT License), GSAP (Standard License)", "https://gsap.com/standard-license"],
  // the list public/places/boston.json, wherever it's served (docs/architecture/places.md); the text of its licences goes along with it
  ...(placesLayerOn || livingCityOn || openPlaces !== "off" ? [["Places nearby", "Overture Maps Foundation and Foursquare, changed by us (CDLA Permissive 2.0, Apache 2.0)", "/places/LICENSES.txt"],
    ["Parks, libraries and landmarks", "City of Boston, Analyze Boston (public domain)", "https://data.boston.gov"]] : []),
  ...(livingCityOn ? [["The shore, streets, parks and roofs of your Boston", "City of Boston, Analyze Boston (public domain)", "https://data.boston.gov/dataset/boston-buildings-with-roof-breaks"], // scripts/city/sources.json
    ["Its roofs past the city line", "MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS", "https://www.mass.gov/info-details/massgis-data-building-structures-2-d"]] : []),
];
const Credits = ({ onClose }) => <PageSheet title="Credits" onClose={onClose}>
  <p className="page-sheet-lede">The drawings of Boston were made for ontheway. These come from others:</p>
  <dl className="settings-credits">{CREDITS.map(([what, who, url]) => <div key={what}><dt>{what}</dt><dd><a href={url} target="_blank" rel="noreferrer">{who}</a></dd></div>)}</dl>
</PageSheet>;

export function SettingsPage({ client, email, signedIn, profile, walks, onClose, theme, onTheme, motion, onMotion, onSignOut, photosHere, onExitGuest, savingOuting, sharedCount = null,
  onOpenFeed, onDownload, onDeleteHistory, savedWhere, onRetrySave, onForgetTaste, onUnhideAll, onHowItWorks, onChangedPeople, onLikes = null, learned = null, onDeleteAccount = null, buzzOn = null, onBuzz, usageOpen = false, notice = null, keeping = null, onKeepPhotos = null }) {
  const page = useRef(null), heading = useRef(null), clearButton = useRef(null), noticeLine = useRef(null);
  const [open, setOpen] = useState(null); // password | blocked | learned | photos | location | credits | reports
  const [reports, setReports] = useState(null); // how many are waiting; null for everyone who doesn't look after Community
  useEffect(() => { if (socialOn && signedIn) openReports(client).then(setReports); }, [client, signedIn]);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState({}); // { account | data: text }
  const [clearing, setClearing] = useState(false), [leaving, setLeaving] = useState(false);
  const leaveButton = useRef(null), outButton = useRef(null);
  const [goodbye, setGoodbye] = useState(null); // what signing out now would take from this browser
  const bye = goodbye && signOutWords(goodbye);
  const signOut = asked => run("out", "account", async () => setGoodbye(await onSignOut(asked)), "Couldn’t sign out. Try again."); // asked: the question you've said yes to
  const [note, setNote] = useState("");
  usePageDialog({ first: () => (usageOpen && page.current?.querySelector(".usage > summary")) || heading.current, onClose });
  useEffect(() => { // opened from the first-launch line: the row at the top, its state sentence clear of the tabs
    const row = usageOpen ? page.current?.querySelector(".usage") : null;
    row?.scrollIntoView({ block: "start" });
    row?.querySelector(".usage-state")?.scrollIntoView({ block: "nearest" });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // a history delete's line appears where its button was, and that button had the focus: focus the line, so it's read.
  // A sentence joining it later is read by its status, and focus stays where it is.
  useEffect(() => { if (notice?.key) noticeLine.current?.focus(); }, [notice?.key]);
  const close = () => setOpen(null);
  const hasHistory = profile.completions.length > 0 || profile.customWalks?.length > 0 || profile.favorites?.length > 0;

  async function run(key, part, task, fallback) {
    setBusy(key); setError({}); setNote("");
    try { await task(); return true; } catch (failure) { setError({ [part]: friendlyError(failure, fallback) }); return false; } finally { setBusy(null); }
  }

  return <div ref={page} className="profile-page settings-page" role="dialog" aria-modal="true" aria-labelledby="settings-title">
    <div className="settings">
      <h1 id="settings-title" ref={heading} tabIndex={-1}>Settings</h1>
      <Group title="Account" status={error.account && <p className="editor-error" role="alert">{error.account}</p>}
        note={!signedIn && "You’re a guest, so only this browser can open your walks, and clearing this site’s data loses them. When you save, finish or log a walk, a record of it without your name also goes to our server."}>
        {signedIn ? <>
          {email && <div className="settings-row"><Icon name="person" size={20}/><span><strong>Signed in as</strong><small>{email}</small></span></div>}
          <Row opens icon="lock" label="Password" onClick={() => setOpen("password")}/>
          <Row icon="devices" label={busy === "others" ? "Signing out…" : "Sign out everywhere else"} note={note || "Keeps you signed in here"} disabled={Boolean(busy)}
            onClick={async () => { if (await run("others", "account", async () => { const { error } = await client.auth.signOut({ scope: "others" }); if (error) throw error; }, "Couldn’t sign out your other devices. Try again.")) setNote("Done. Only this browser is signed in."); }}/>
          {bye
            ? <ConfirmStep key={bye.text} text={bye.text} action={busy === "out" ? "Signing out…" : bye.action} stay={bye.stay} busy={Boolean(busy)} home={outButton} onCancel={busy === "out" ? null : () => setGoodbye(null)} onConfirm={() => signOut(goodbye)}>
                {bye.save && <button type="button" className="plan-secondary" disabled={Boolean(busy)} onClick={() => run("photos", "account", () => savePhotos(photosHere()), "Couldn’t save your photos. Try again.")}>{bye.save}</button>}
                {bye.again && <button type="button" className="inline-link" disabled={Boolean(busy)} onClick={() => signOut()}>{bye.again}</button>}
              </ConfirmStep>
            : <span ref={node => { outButton.current = node?.querySelector("button") ?? null; }}><Row icon="logout" label={busy === "out" ? "Signing out…" : "Sign out"} disabled={Boolean(busy) || savingOuting} onClick={() => signOut()}/></span>}
        </> : onExitGuest && <Row opens icon="person" label="Sign in or create an account" note="Keeps your walks on every phone you use" disabled={savingOuting} onClick={onExitGuest}/>}
      </Group>

      <Group title="Look and feel" note="ontheway sends no notifications.">
        <Choice legend="Color" value={theme} onChange={onTheme} options={[["system", "System"], ["light", "Light"], ["dark", "Dark"]]}/>
        <Choice legend="Motion" note="Less keeps the fades, drops the movement" value={motion} onChange={onMotion} options={[["system", "System"], ["reduce", "Less"]]}/>
        {buzzOn != null && <Choice legend="Buzz at turns" note="While you follow a walk" value={buzzOn ? "on" : "off"} options={[["on", "On"], ["off", "Off"]]}
          onChange={next => { if ((next === "on") !== buzzOn) onBuzz(); }}/>}
      </Group>

      <Group title="Privacy and sharing" note="A walk you finish is private. Other people see it only if you share it, and you can stop sharing whenever you like.">
        {sharedCount != null && onOpenFeed && <Row opens icon="share" label="Walks you’ve shared" note={sharedCount ? `${sharedCount} shared` : "None shared"} onClick={onOpenFeed}/>}
        {signedIn && <Row opens icon="block" label="Blocked people" note="And how to report someone" onClick={() => setOpen("blocked")}/>}
        <Row opens icon="arrive" label="Your location" note="When it’s used, and what’s kept" onClick={() => setOpen("location")}/>
        {onLikes && <Row opens icon="heart" label="What you like" note={likesLine(profile.preferences) ?? "Nothing picked"} onClick={() => setOpen("likes")}/>}
        <Row opens icon="sliders" label="What ontheway has learned" note="And how to make it forget" onClick={() => setOpen("learned")}/>
        <UsageRow openAtStart={usageOpen} signedIn={signedIn} hasHistory={hasHistory}/>
      </Group>

      <Group title="Your data" note={<>{!signedIn ? "Only this browser can open your walks." : KEPT[savedWhere] ?? KEPT.failed} {signedIn && ["failed", "full"].includes(savedWhere) && <button type="button" className="inline-link" onClick={onRetrySave}>Try again</button>}</>}
        status={<>
          {error.data && <p className="editor-error" role="alert">{error.data}</p>}
          {/* with a second sentence (the usage data's erase not confirmed) nothing is all done, so no check */}
          {notice && <p ref={noticeLine} tabIndex={-1} className={`plan-notice ${notice.owed ? "is-owed" : ""}`} role="status">
            {!notice.owed && <Icon name="check" size={16}/>}{notice.owed ? `${notice.text} ${notice.owed}` : notice.text}</p>}
        </>}>
        {keeping && <Row opens icon="image" label="Walk photos" note={keeping.answer() ? "Kept in your account" : "Only in this browser"} onClick={() => setOpen("photos")}/>}
        <Row icon="download" label="Download my walks" note="History, lists and plans, without photos" disabled={Boolean(busy)}
          onClick={() => run("download", "data", onDownload, "Couldn’t make the download. Try again.")}/>
        {hasHistory && (clearing
          ? <ConfirmStep text={`This deletes every finished walk, favorite, ranking, saved walk, list, event you added and planned day ${signedIn ? "from your account and this browser" : "from this browser"}, and removes your walk photos from ontheway (not from your camera roll). ${likesLine(profile.preferences) ? "What you like stays. " : ""}${signedIn ? "Walks you shared stop showing for everyone. " : ""}${usageBuild ? "It also deletes the usage data sent about you so far. " : ""}It can’t be undone.`}
              action="Delete my walk history" home={clearButton} onCancel={() => setClearing(false)}
              onConfirm={() => { setClearing(false); run("history", "data", onDeleteHistory, "Couldn’t delete your history. Try again."); }}/>
          : <span ref={node => { clearButton.current = node?.querySelector("button") ?? null; }}><Row danger icon="trash" label="Delete my walk history" disabled={Boolean(busy)} onClick={() => {
              analytics.track("history_delete_opened", { scope: signedIn ? "account" : "browser" });
              setClearing(true);
            }}/></span>)}
        {onDeleteAccount && (leaving
          ? <ConfirmStep text="Your account goes, with every walk, photo, comment, message and friendship in it, and anything you shared stops showing for everyone. Walks you started with friends end for them too. This browser’s copy goes as well. It can’t be undone. Download your walks first if you want them, and save any photos you want to keep: the download doesn’t have them."
              action={busy === "account" ? "Deleting…" : "Delete my account"} busy={busy === "account"} home={leaveButton} onCancel={() => setLeaving(false)}
              onConfirm={() => run("account", "data", onDeleteAccount, "Couldn’t delete your account. Try again.")}/>
          : <span ref={node => { leaveButton.current = node?.querySelector("button") ?? null; }}><Row danger icon="person" label="Delete my account" disabled={Boolean(busy)} onClick={() => setLeaving(true)}/></span>)}
      </Group>

      {reports != null && <Group title="Looking after Community">
        <Row opens icon="people" label="Reports" note={reports ? `${reports} waiting` : "Nothing waiting"} onClick={() => setOpen("reports")}/>
      </Group>}

      <Group title="Help and about">
        <Row opens icon="walk" label="How a walk works" onClick={onHowItWorks}/>
        {supportEmail && <Row icon="mail" label="Contact" note={supportEmail} href={`mailto:${supportEmail}`}/>}
        {legalOn && [["terms", "Terms of Service"], ["privacy", "Privacy Policy"], ["guidelines", "Community Guidelines"]].map(([page, label]) =>
          <Row key={page} icon="document" label={label} href={`/${page}`}/>)}
        <Row opens icon="info" label="Credits" note="Maps, data, type and code from others" onClick={() => setOpen("credits")}/>
      </Group>
    </div>
    {open === "password" && <Password client={client} onClose={close}/>}
    {open === "blocked" && <Blocked client={client} onClose={close} onChanged={onChangedPeople}/>}
    {open === "likes" && <LikesPage saved={profile.preferences} signedIn={signedIn} onChange={onLikes} onClose={close}/>}
    {open === "learned" && <Learned {...{ profile, walks, learned, onForgetTaste, onUnhideAll }} onClose={close}/>}
    {open === "photos" && <WalkPhotosPage keeping={keeping} onKeep={onKeepPhotos} onClose={close}/>}
    {open === "location" && <LocationPage onClose={close}/>}
    {open === "reports" && <ReportsPage client={client} onCount={setReports} onClose={close}/>}
    {open === "credits" && <Credits onClose={close}/>}
  </div>;
}
