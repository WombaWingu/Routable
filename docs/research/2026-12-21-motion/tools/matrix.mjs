// The opportunity matrix of report.md (Part IV), with its scores, so a weight or a score can be changed and run again.
//   node tools/matrix.mjs          the table, in Markdown, best first, with how far each row moves when the weights change
// Scores are judgements from 1 to 5; what 1, 3 and 5 mean is written in the report. The last four count against a row.
const WHAT = ["often", "answers", "usable", "feeling", "ours", "buildable", "costs", "complex", "access", "irritates"];
const WEIGHTS = { // the first is the one used; the others only show how much the order depends on it
  used:         [1, 1, 2, 1, 1, 1, -1, -1, -1, -1],
  "all equal":  [1, 1, 1, 1, 1, 1, -1, -1, -1, -1],
  "feeling ×2": [1, 1, 2, 2, 2, 1, -1, -1, -1, -1],
  "cost ×2":    [1, 1, 2, 1, 1, 1, -2, -2, -2, -2],
};
const ROWS = [ // [what, spec or "" when we advise against it, scores in the order of WHAT]
  ["Every control answers", "M4", [5, 5, 4, 2, 2, 5, 1, 2, 1, 1]], // complex 1 → 2: its recipe replaces 87 rules
  ["Opening a walk and coming back", "M1", [5, 4, 5, 3, 3, 4, 2, 3, 2, 1]], // buildable 3 → 4: written and tried
  ["Choosing a place; the card stays", "M2", [5, 4, 5, 2, 3, 3, 1, 4, 2, 1]],
  ["Saving: the walk is rose at once, the map holds still", "M3", [3, 3, 5, 4, 4, 4, 1, 2, 1, 1]],
  ["The sheet can be caught", "M5", [3, 4, 4, 2, 1, 4, 1, 3, 1, 1]],
  ["Filters: colour, and only the numbers that changed", "M6", [5, 4, 3, 1, 1, 5, 1, 1, 1, 1]],
  ["Tabs answer on touch", "M7", [5, 4, 2, 1, 1, 5, 1, 1, 1, 1]],
  ["The line joins, bends, pulls straight, lets go of one stop", "M8", [3, 3, 5, 4, 5, 3, 2, 4, 1, 1]],
  ["A friend’s idea travels into the walk", "M10", [2, 3, 4, 5, 4, 4, 1, 3, 2, 1]],
  ["Arriving: the stretch turns green", "M11", [3, 2, 3, 3, 4, 4, 2, 2, 1, 2]],
  ["A friend’s walk: there and back", "M1", [4, 2, 3, 3, 2, 4, 1, 2, 1, 1]],
  ["Finish: one line performs", "M13", [2, 3, 4, 5, 5, 5, 1, 1, 1, 1]],
  ["A new neighborhood: your walk drawn once, its picture beside it", "M14", [1, 1, 2, 4, 4, 4, 1, 2, 1, 1]], // new: before the review this row was the inked streets below
  ["Your Boston is still on ordinary visits", "M14", [4, 2, 3, 2, 2, 5, 1, 1, 1, 1]],
  ["First save: the keepsake", "M3", [1, 1, 3, 4, 5, 4, 1, 2, 1, 1]],
  ["Search: the place you pick lands on the map", "M15", [4, 3, 3, 1, 2, 4, 1, 2, 1, 1]],
  ["Your start becomes stop 1", "M16", [3, 2, 4, 3, 4, 3, 1, 2, 1, 1]],
  ["New suggestions take the old ones’ place", "M17", [3, 3, 4, 2, 2, 4, 1, 2, 1, 1]],
  ["Pictures arrive over their sketch, once", "M18", [5, 3, 2, 2, 2, 5, 1, 1, 1, 1]],
  ["Sheets leave the way they came", "M19", [3, 2, 2, 1, 1, 5, 1, 1, 1, 1]],
  ["Setting off and arriving without the jump", "M21", [2, 2, 5, 3, 3, 4, 1, 2, 1, 1]], // usable 4 → 5, buildable 3 → 4, complex 3 → 2: a fault, mended in four small edits
  ["The small streets around a new walk, inked in", "", [1, 1, 2, 5, 5, 2, 2, 4, 1, 1]],
  ["Photos follow the finger from one to the next", "", [2, 3, 3, 2, 1, 3, 2, 3, 2, 1]],
  ["A mark that slides along the tab bar", "", [5, 2, 1, 2, 1, 4, 1, 2, 1, 3]],
  ["Lists that arrive one after another", "", [5, 1, 1, 2, 1, 5, 2, 1, 2, 5]],
  ["A thread from the pin to its card", "", [5, 2, 2, 3, 4, 3, 2, 3, 1, 4]],
  ["Numbers that count up", "", [4, 1, 1, 2, 1, 5, 1, 1, 2, 4]],
  ["Streets that light up as you go (Living city)", "", [5, 2, 1, 4, 4, 1, 5, 5, 4, 4]],
  ["The replay plays by itself after every walk", "", [2, 1, 1, 4, 3, 5, 3, 1, 3, 5]],
];
const score = (s, w) => s.reduce((sum, x, i) => sum + x * w[i], 0);
const places = Object.fromEntries(Object.entries(WEIGHTS).map(([name, w]) => { // the best place a tied row could claim
  const all = ROWS.map(r => score(r[2], w)); return [name, all.map(x => 1 + all.filter(y => y > x).length)]; }));
console.log(`| | Spec | ${WHAT.map(w => w[0].toUpperCase() + w.slice(1)).join(" | ")} | Score | Place if the weights change |\n| --- | --- | ${WHAT.map(() => "---:").join(" | ")} | ---: | --- |`);
ROWS.map((r, i) => ({ r, i, s: score(r[2], WEIGHTS.used) })).sort((a, b) => b.s - a.s).forEach(({ r, i, s }) => {
  const at = Object.values(places).map(p => p[i]), [lo, hi] = [Math.min(...at), Math.max(...at)];
  console.log(`| ${r[0]} | ${r[1] || "advised against"} | ${r[2].join(" | ")} | **${s}** | ${lo === hi ? lo : `${lo} to ${hi}`} |`); });
const top = name => new Set(ROWS.map((r, i) => i).filter(i => places[name][i] <= 8));
console.log("\nIn the first eight whatever the weights: " + ROWS.filter((r, i) => Object.keys(WEIGHTS).every(w => top(w).has(i))).map(r => r[0]).join("; "));
const worst = Math.min(...ROWS.filter(r => r[1]).map(r => score(r[2], WEIGHTS.used))), best = Math.max(...ROWS.filter(r => !r[1]).map(r => score(r[2], WEIGHTS.used)));
console.log(`Lowest recommended: ${worst}. Highest we advise against: ${best}.`);
