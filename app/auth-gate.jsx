"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Logo, Opening, openingDrawn } from "./logo";
import { WelcomeScene } from "./welcome-scene";
import { hasAccountCopy, hasStoredProfile } from "../lib/profile-store.mjs";
import { friendlyAuthError } from "../lib/auth-errors.mjs";
import { normalUsername, usernameAvailable } from "../lib/social.mjs";
import { shareIdFromSearch, walkIdFromSearch } from "../lib/share-link.mjs";
import { analytics } from "../lib/analytics.mjs";
import { itemSyncOn } from "../lib/features.mjs";
import { keepGuestSession } from "../lib/guest-claim.mjs";
import { keepEdit, openEdit, sessionHere } from "../lib/own-storage.mjs";
import { useAppOpen } from "./usage";

const guestKey = "routable-guest-mode";
const leftKey = "routable-left"; // when someone last tapped Sign out in this browser: the other tabs hear the session end too
const homeScreen = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

function guestPreference(value) {
  try {
    if (value === true) localStorage.setItem(guestKey, "1");
    if (value === false) localStorage.setItem(guestKey, "0");
    return localStorage.getItem(guestKey);
  } catch {
    return null;
  }
}

const readLeft = () => { try { return localStorage.getItem(leftKey) ?? 0; } catch { return 0; } };

export function AuthGate({ children }) {
  const [client, setClient] = useState(null);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);
  const [guestConfirmed, setGuestConfirmed] = useState(false);
  const [guestName, setGuestName] = useState(null);
  const [error, setError] = useState("");
  const [welcomeMode, setWelcomeMode] = useState(null); // "signin" when you leave guest mode from a Sign in button
  const [farewell, setFarewell] = useState(""); // said on the welcome screen after you sign out
  const [recovering, setRecovering] = useState(false); // opened from a reset-password email: set a new password first
  // The walk link this page opened with (?walk= or ?share=), read before any planner takes it off the address bar. A
  // stored session can remount the guest planner as the account's once it resolves (D1), so the link is handed to each
  // planner until the one for whoever the session answered ("guest" or the account's id) has opened it.
  const loadLink = useRef(null);
  const answeredFor = useRef(undefined); // undefined until the session's first answer
  const usedBy = useRef(new Set());
  const linkUsed = useRef(planner => {
    usedBy.current.add(planner);
    if (planner === answeredFor.current) loadLink.current = null;
  }).current;
  // What a guest has open (a page, a walk and how far along it they are, an edit): a session that answers late swaps the
  // planner, and the account's starts from it. The planner keeps it up to date, and drops it if it's another account's.
  const guestOpen = useRef({});
  // The account's session can end by itself (its refresh was refused: too long away, a password changed, an answer lost on
  // a weak signal). A walk that's on isn't interrupted for it: the planner stays until the walk is over, then asks.
  const accountOpen = useRef(null); // the account whose planner is up
  const walkOn = useRef(false);     // the planner says while a walk, or its finish card, is up
  const [sessionEnded, setSessionEnded] = useState(false);
  function sessionOver() {
    accountOpen.current = null;
    guestOpen.current = openEdit() ?? {}; // signed in again, the account has its edit back
    setSessionEnded(false);
    setFarewell("You’ve been signed out. Sign in again and your walks are where you left them.");
    setWelcomeMode("signin");
    guestPreference(false); // gone on without it while it was slow to answer: Welcome says what's happened, too
    setGuestConfirmed(false);
    setGuestName(null);
    setUser(null);
  }
  // back after 30 minutes away is a new app open (analytics spec §3, review S1): recorded like the page load's below
  const appOpen = useAppOpen();
  useEffect(() => {
    if (appOpen) analytics.trackOnce("app_opened", { first_on_device: false, entry: homeScreen() ? "home_screen" : "direct" });
  }, [appOpen]);

  useEffect(() => {
    let active = true;
    let subscription;
    const choice = guestPreference();
    let held = sessionHere(); // the account whose session hasn't answered yet; a refused one is gone from the browser by the time we hear
    // A shared walk link (?walk=) goes straight to the walk; signing in can wait until someone wants to save.
    const query = new URLSearchParams(window.location.search);
    const sharedWalk = query.has("walk") || query.has("share");
    const link = { walk: walkIdFromSearch(window.location.search), share: shareIdFromSearch(window.location.search) };
    if (window.history.state?.routable === true) guestOpen.current = openEdit() ?? {}; // the app's own page, loaded again: the edit it had open
    loadLink.current ??= link.walk || link.share ? link : null; // ??=: Strict Mode runs this twice
    setGuestConfirmed(choice === "1" || (choice === null && (hasStoredProfile() || sharedWalk)));

    // Usage data (lib/analytics.mjs), here rather than in the planner, which remounts once the session answers and would
    // count the app open twice (wiring plan, decision 5): the link's flags, then the app open, then what sends.
    const firstHere = analytics.installId() === null;
    analytics.readLinkFlags();
    analytics.trackOnce("app_opened", { first_on_device: firstHere,
      // a reload of a walk's page (an entry the app wrote: { routable: true }) isn't a link someone shared
      entry: query.has("lobby") ? "invite" : sharedWalk && history.state?.routable !== true ? "share_link" : homeScreen() ? "home_screen" : "direct" });
    analytics.start();

    const callbackError = new URLSearchParams(window.location.hash.slice(1)).get("error_description");
    if (callbackError) setError(friendlyAuthError(callbackError));

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
      setReady(true);
      return;
    }

    // Accounts slow or unreachable (a weak signal outdoors): stop waiting; the walks work without them.
    const slow = setTimeout(() => {
      if (!active) return;
      setError("Accounts are slow to answer right now. You can still see the walks.");
      setReady(true);
    }, 5000);

    import("../lib/supabase.mjs").then(({ supabase }) => {
      if (!active) return;
      setClient(supabase);
      subscription = supabase.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        clearTimeout(slow);
        setError(old => old.startsWith("Accounts are slow") ? "" : old); // answered after all
        if (event === "PASSWORD_RECOVERY") setRecovering(true);
        // every session it hears, a guest's and a token refresh included; a session that ends by itself keeps the tester
        // code: only a sign-out someone asks for clears it (decision 2)
        if (session?.user) analytics.signedIn(session.user.id, { permanent: !session.user.is_anonymous });
        const account = session?.user && !session.user.is_anonymous ? session.user : null;
        if (answeredFor.current === undefined) {
          answeredFor.current = account?.id ?? "guest";
          if (usedBy.current.has(answeredFor.current)) loadLink.current = null; // the planner that opened it stays
        }
        // (at load, only the copy of an account's walks still kept here says there was one; or that someone went on without it)
        const waitedFor = guestPreference() === "1" && held;
        held = null;
        if (!account && event === "SIGNED_OUT" && (accountOpen.current || waitedFor || (guestPreference() === "0" && hasAccountCopy()))) {
          const asked = Date.now() - Number(readLeft()) < 60_000; // here, or in another tab
          if (!asked && walkOn.current) { setSessionEnded(true); return; }
          if (!asked) { sessionOver(); setReady(true); return; }
          accountOpen.current = null;
          if (waitedFor) { guestPreference(false); setGuestConfirmed(false); }
          keepEdit(null); // signed out in another tab: nothing of the account stays in this one
        }
        if (account) {
          accountOpen.current = account.id;
          setSessionEnded(false);
          guestPreference(false);
          setGuestConfirmed(false);
          setGuestName(null);
          setError("");
        } else if (event === "INITIAL_SESSION" && choice === null && session?.user.is_anonymous) {
          setGuestConfirmed(true);
        }
        setUser(account);
        setReady(true);
      }).data.subscription;
    }).catch(() => {
      if (!active) return;
      clearTimeout(slow);
      setError("Accounts aren’t working right now. You can still browse and walk without one.");
      setReady(true);
    });

    return () => {
      active = false;
      clearTimeout(slow);
      subscription?.unsubscribe();
    };
  }, []);

  async function signOut({ said = "" } = {}) {
    analytics.track("signout_started", { online: navigator.onLine });
    await analytics.beforeAuthChange(); // what's waiting goes under the session that's still valid, 5 s at most (D5)
    setFarewell(said); // before the session goes: the welcome screen is up by the time signOut() answers
    try { localStorage.setItem(leftKey, String(Date.now())); } catch {}
    keepEdit(null);
    const { error: signOutError } = await client.auth.signOut({ scope: "local" });
    if (signOutError) throw signOutError;
    analytics.signedOut(); // keeps the switch, the line and an erase still owed; the tester code goes (decision 2)
    analytics.track("signout_completed");
  }

  function enterGuest(name = "") {
    setGuestName(name.trim());
    guestPreference(true);
    setGuestConfirmed(true);
  }

  function exitGuest() {
    // Keep the anonymous Supabase session so re-entry can reuse its saved outings.
    // Every way out of guest mode is a "Sign in" tap, so it lands on the form, not the welcome pitch.
    guestOpen.current = {}; // a sign-in someone asks for lands on the walks
    setWelcomeMode("signin");
    guestPreference(false);
    setGuestConfirmed(false);
    setGuestName(null);
  }

  // A returning guest goes straight in; the session check settles behind the walks.
  const waiting = !ready && !guestConfirmed && !(recovering && client);
  return <>
    {recovering && client ? <NewPassword client={client} onDone={() => setRecovering(false)}/>
      : waiting ? null
      : user || guestConfirmed ? children({ user, client, guestName: user ? null : guestName,
          onSignOut: user ? signOut : null, onExitGuest: user ? null : exitGuest, link: loadLink.current, onLinkUsed: linkUsed, guestOpen, walkOn, sessionEnded, onSessionOver: sessionOver })
      : <Welcome client={client} startupError={error} onGuest={enterGuest} initialMode={welcomeMode} farewell={farewell}/>}
    <Opening done={!waiting}/>
  </>;
}

function Welcome({ client, startupError, onGuest, initialMode = null, farewell = "" }) {
  const [mode, setMode] = useState(initialMode);
  const [drawn] = useState(openingDrawn); // the opening was cut short: this logo finishes the line
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(farewell);
  const creating = mode === "create";
  const alert = (error || startupError) && <p className="editor-error" role="alert">{error || startupError}</p>;

  const card = useRef(null);
  // Welcome hands over with the page at the top, so the planner rests its sheet at peek as on any first open; kept,
  // Welcome's scroll (long at 320 px with 200% text) opened the list hundreds of px down (review D2/C10). Instant.
  useLayoutEffect(() => () => window.scrollTo(0, 0), []);
  // opened straight on the form (from a guest's Sign in button): start in the email field
  useEffect(() => { if (initialMode) card.current?.querySelector("form input")?.focus(); }, [initialMode]);
  function choose(nextMode) {
    setError("");
    setConfirmation("");
    setMode(nextMode);
    // the tapped button goes away: put focus on the new form's first field, or back on the title, unless a field already
    // has it (a fast tap, or a password manager filling the form within that frame, would get its text in the wrong field)
    requestAnimationFrame(() => {
      if (card.current?.querySelector("form")?.contains(document.activeElement)) return;
      (card.current?.querySelector("form input") ?? card.current?.querySelector("h1"))?.focus();
    });
  }

  async function resetPassword(event) {
    const email = event.currentTarget.form?.elements.email.value.trim();
    if (!email) { setError("Enter your email above, then tap Reset password."); return; }
    if (!client) { setError("Accounts aren’t working right now. You can still browse and walk without one."); return; }
    setBusy(true);
    setError("");
    try {
      const { error: resetError } = await client.auth.resetPasswordForEmail(email, { redirectTo: new URL("/", window.location.origin).href });
      if (resetError) throw resetError;
      setConfirmation(`If ${email} has an account, a link to set a new password is on its way.`);
    } catch (resetError) {
      setError(friendlyAuthError(resetError));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!client) {
      setError("Accounts aren’t working right now. You can still browse and walk without one.");
      return;
    }

    const fields = new FormData(event.currentTarget);
    const email = fields.get("email").trim();
    const password = fields.get("password");
    const displayName = creating ? fields.get("name").trim() : "";
    const username = creating ? normalUsername(fields.get("username")) : null;
    if (creating && !displayName) {
      setError("Enter a display name.");
      return;
    }
    if (creating && !username) {
      setError("Pick a username: 3 to 20 lowercase letters, numbers or _.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      await analytics.beforeAuthChange(); // this browser's waiting usage data goes as a visitor's first, never the account's
      // the session a guest was given, whose rows come along once they say so (lib/guest-claim.mjs)
      if (itemSyncOn) keepGuestSession(localStorage, (await client.auth.getSession()).data?.session);
      if (creating) {
        if (await usernameAvailable(client, username) === false) {
          setError(`@${username} is taken. Try another username.`);
          return;
        }
        const { data, error: authError } = await client.auth.signUp({
          email, password,
          options: { data: { display_name: displayName, username }, emailRedirectTo: new URL("/", window.location.origin).href },
        });
        if (authError) throw authError;
        if (!data.session) {
          setMode(null);
          setConfirmation("Check your email for a confirmation link. Open the link to finish creating your account.");
        }
      } else {
        const { error: authError } = await client.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
      }
    } catch (authError) {
      setError(friendlyAuthError(authError));
    } finally {
      setBusy(false);
    }
  }

  return <main className="welcome">
    <WelcomeScene/>
    <section ref={card} className="welcome-card" aria-labelledby="welcome-title" data-enter>
      <Logo kind="wide" className="brand" draw={drawn}/>
      <h1 id="welcome-title" tabIndex={-1}>{creating ? "Create an account" : mode === "signin" ? "Sign in" : "Boston walks, ready to go"}</h1>
      {!mode && <p className="welcome-pitch">Two to five stops, from cannoli in the North End to bookshops in Harvard Square, with the route between them and the nearest T. No account needed.</p>}
      <>
        {!mode && alert}
        {confirmation && <p className="welcome-confirmation" role="status">{confirmation}</p>}
        {mode ? <form key={mode} onSubmit={submit}>
          <fieldset disabled={busy}>
            {creating && <label>Display name<input name="name" autoComplete="nickname" required maxLength={30}/></label>}
            {creating && <UsernameField client={client}/>}
            <label>Email<input name="email" type="email" autoComplete="email" required/></label>
            <label>Password<input name="password" type="password" autoComplete={creating ? "new-password" : "current-password"}
              minLength={creating ? 6 : undefined} aria-describedby={creating ? "password-hint" : undefined} required/></label>
            {creating && <small id="password-hint" className="welcome-hint">At least 6 characters.</small>}
            {alert}{/* right above the button you'll tap again */}
            <button type="submit" className="plan-primary">{busy ? "Please wait…" : creating ? "Create an account" : "Sign in"}</button>
            {!creating && <button type="button" className="welcome-link" onClick={resetPassword}>Reset password</button>}
            <button type="button" className="welcome-link" onClick={() => choose(creating ? "signin" : "create")}>{creating ? "Sign in instead" : "Create an account instead"}</button>
            <button type="button" className="welcome-link" onClick={() => choose(null)}>Back to welcome</button>
          </fieldset>
        </form> : <div className="welcome-actions">
          {/* guest first: walking needs no account; one is only for keeping walks on every device */}
          <button type="button" className="plan-primary" onClick={() => onGuest()}>See the walks</button>
          <button type="button" className="plan-secondary" onClick={() => choose("create")}>Create an account</button>
          <button type="button" className="welcome-link" onClick={() => choose("signin")}>Sign in</button>
        </div>}
      </>
    </section>
  </main>;
}

/** Sign-up's username: what friends search for. Checked as you type; it can't be changed later. */
function UsernameField({ client }) {
  const [value, setValue] = useState("");
  const [status, setStatus] = useState(null); // null | "checking" | "free" | "taken"
  const name = normalUsername(value);
  useEffect(() => {
    if (!name || !client) { setStatus(null); return; }
    let stale = false;
    setStatus("checking");
    const timer = setTimeout(() => usernameAvailable(client, name)
      .then(free => { if (!stale) setStatus(free === null ? null : free ? "free" : "taken"); }), 350);
    return () => { stale = true; clearTimeout(timer); };
  }, [client, name]);
  const hint = status === "taken" ? `@${name} is taken.` : status === "free" ? `@${name} is free.`
    : value && !name ? "Use 3 to 20 lowercase letters, numbers or _." : "Friends find you by this. It can’t be changed later.";
  return <label>Username
    <input name="username" value={value} onChange={event => setValue(event.target.value.toLowerCase().replace(/^@/, ""))} required
      minLength={3} maxLength={20} pattern="[a-z0-9_]{3,20}" autoComplete="username" autoCapitalize="none" spellCheck={false}
      aria-describedby="username-signup-hint" aria-invalid={status === "taken" || undefined}/>
    <small id="username-signup-hint" className="welcome-hint" data-status={status ?? undefined} aria-live="polite">{hint}</small>
  </label>;
}

/** Opened from the reset email: Supabase has signed you in for this one step; choose the new password. */
function NewPassword({ client, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error: updateError } = await client.auth.updateUser({ password: new FormData(event.currentTarget).get("password") });
      if (updateError) throw updateError;
      onDone();
    } catch (updateError) {
      setError(friendlyAuthError(updateError));
    } finally {
      setBusy(false);
    }
  }
  return <main className="welcome">
    <WelcomeScene/>
    <section className="welcome-card" aria-labelledby="welcome-title">
      <Logo kind="wide" className="brand"/>
      <h1 id="welcome-title">New password</h1>
      {error && <p className="editor-error" role="alert">{error}</p>}
      <form onSubmit={submit}><fieldset disabled={busy}>
        <label>New password<input name="password" type="password" autoComplete="new-password" minLength={6} required autoFocus/></label>
        <small className="welcome-hint">At least 6 characters.</small>
        <button type="submit" className="plan-primary">{busy ? "Saving…" : "Save password"}</button>
      </fieldset></form>
    </section>
  </main>;
}
