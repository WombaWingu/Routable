// Light / dark appearance. The choice is "system", "light" or "dark", kept in this browser; the page carries the
// resolved one as <html data-theme>, which app/styles.css keys its dark tokens on and the map reads for its palette.

export const THEME_KEY = "routable.theme.v1";
export const THEME_CHOICES = ["system", "light", "dark"];
// the browser's own bars match the Find a walk sheet (--surface), as the status-edge strip in app/styles.css does
export const THEME_COLOR = Object.freeze({ light: "#FFFFFF", dark: "#19242D" });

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
  for (const meta of doc.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute("content", THEME_COLOR[theme]);
}

// Runs in <head> before first paint so a dark page never flashes light. Self-contained: it can't import.
// It also writes the page's only theme-color (app/layout.jsx renders none): an iPhone colours its status bar from the
// page as it loads, and a light/dark pair in the HTML kept the bar light for a Dark choice on a light phone.
export const THEME_SCRIPT = `(function(){try{var c=null;try{c=localStorage.getItem(${JSON.stringify(THEME_KEY)})}catch(e){}`
  + `var d=c==="dark"||(c!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);`
  + `var r=document.documentElement;r.dataset.theme=d?"dark":"light";r.style.colorScheme=d?"dark":"light";`
  + `var m=document.createElement("meta");m.name="theme-color";`
  + `m.content=d?${JSON.stringify(THEME_COLOR.dark)}:${JSON.stringify(THEME_COLOR.light)};document.head.prepend(m)}catch(e){}})()`;
