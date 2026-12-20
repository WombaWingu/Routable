// Light / dark appearance. The choice is "system", "light" or "dark", kept in this browser; the page carries the
// resolved one as <html data-theme>, which app/styles.css keys its dark tokens on and the map reads for its palette.

export const THEME_KEY = "routable.theme.v1";
export const THEME_CHOICES = ["system", "light", "dark"];
// the browser's own bars match the canvas behind the page
export const THEME_COLOR = Object.freeze({ light: "#F8F7F2", dark: "#101820" });

/** What to draw: the stored choice, or the system's when the choice is "system" or unreadable. */
export function resolveTheme(choice, systemDark) {
  if (choice === "light" || choice === "dark") return choice;
  return systemDark ? "dark" : "light";
}

export function readChoice(storage = globalThis.localStorage) {
  try {
    const saved = storage?.getItem(THEME_KEY);
    return THEME_CHOICES.includes(saved) ? saved : "system";
  } catch {
    return "system"; // storage blocked (private mode, sandboxed frame): follow the system
  }
}

/** Put a resolved theme on the page: the token switch, native form controls, and the browser's bar colour. */
export function applyTheme(theme, doc = globalThis.document) {
  const root = doc.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  for (const meta of doc.querySelectorAll('meta[name="theme-color"]')) {
    meta.removeAttribute("media"); // an explicit choice beats the light/dark pair Next renders
    meta.setAttribute("content", THEME_COLOR[theme]);
  }
}

// Runs in <head> before first paint so a dark page never flashes light. Self-contained: it can't import.
// Its theme-color goes first in <head>, so it wins over the light/dark pair Next renders: an iPhone colours its status
// bar from the page as it loads, so a Dark choice on a light phone otherwise kept a light bar.
export const THEME_SCRIPT = `(function(){try{var c=null;try{c=localStorage.getItem(${JSON.stringify(THEME_KEY)})}catch(e){}`
  + `var d=c==="dark"||(c!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);`
  + `var r=document.documentElement;r.dataset.theme=d?"dark":"light";r.style.colorScheme=d?"dark":"light";`
  + `var m=document.createElement("meta");m.name="theme-color";`
  + `m.content=d?${JSON.stringify(THEME_COLOR.dark)}:${JSON.stringify(THEME_COLOR.light)};document.head.prepend(m)}catch(e){}})()`;
