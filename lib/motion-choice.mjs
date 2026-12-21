// "Less motion" from Settings, for someone whose phone isn't set to it. The stylesheet already has a reduced version of
// every movement behind `prefers-reduced-motion`; this makes those rules hold (or not) by the person's own choice, so
// there is one reduced version and not two. JavaScript motion asks app/motion.js › reducedMotion().

export const MOTION_KEY = "routable.motion.v1";
const REDUCE = /\(prefers-reduced-motion:\s*reduce\)/g, NORMAL = /\(prefers-reduced-motion:\s*no-preference\)/g;
/** The media query as it should read when motion is turned down: always true for "reduce", never for "no-preference". */
export const forcedMedia = text => text.replace(REDUCE, "(min-width: 0px)").replace(NORMAL, "(max-width: 0px)");

// Runs in <head>, so the opening (app/logo.jsx) is still from the first paint for someone who chose less motion.
export const MOTION_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(MOTION_KEY)})==="reduce")document.documentElement.dataset.motion="reduce"}catch(e){}`;

export function readMotion(storage = globalThis.localStorage) {
  try { return storage?.getItem(MOTION_KEY) === "reduce" ? "reduce" : "system"; } catch { return "system"; }
}

const originals = new Map(); // rule → its own media text
const each = (rules, visit) => { for (const rule of rules ?? []) { visit(rule); if (rule.cssRules) each(rule.cssRules, visit); } };

export function applyMotion(choice, doc = globalThis.document) {
  doc.documentElement.dataset.motion = choice;
  for (const [rule, text] of originals) rule.media.mediaText = text;
  originals.clear();
  if (choice !== "reduce") return;
  for (const sheet of doc.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; } // a stylesheet from elsewhere (Google's): not ours to change
    each(rules, rule => {
      const text = rule.media?.mediaText;
      if (!text?.includes("prefers-reduced-motion")) return;
      originals.set(rule, text);
      rule.media.mediaText = forcedMedia(text);
    });
  }
}
