// Makes every logo file and app icon from lib/brand.mjs: `node scripts/brand.mjs`. Uses the test browser to draw the PNGs.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { LOCKUP, LOCKUP_WIDE, MARK, MARK_BOX, MARK_WIDTH, WORD, WORD_BOX } from "../lib/brand.mjs";

const PUBLIC = new URL("../public/", import.meta.url);
// app/styles.css tokens: --accent, --ink and --canvas; --accent-on-dark and the dark --ink
const LAGOON = "#0A7F95", CREAM = "#F8F7F2";
const LOOKS = { light: [LAGOON, "#212320"], dark: ["#6FC3D3", "#F2F3EE"], black: ["#000000", "#000000"], white: ["#FFFFFF", "#FFFFFF"] };
const mark = (color, width = MARK_WIDTH) => `<path d="${MARK}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const word = (color, at = "") => `<path d="${WORD}" fill="${color}"${at && ` transform="${at}"`}/>`;
const svg = (box, body, name = "ontheway") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" role="img" aria-label="${name}">${body}</svg>\n`;

mkdirSync(new URL("brand/", PUBLIC), { recursive: true });
for (const [look, [line, ink]] of Object.entries(LOOKS)) {
  const files = {
    logo: svg(LOCKUP.box, mark(line) + word(ink, LOCKUP.word)),
    "logo-horizontal": svg(LOCKUP_WIDE.box, mark(line) + word(ink, LOCKUP_WIDE.word)),
    symbol: svg(MARK_BOX, mark(line)),
    wordmark: svg(WORD_BOX, word(ink)),
  };
  for (const [name, text] of Object.entries(files)) writeFileSync(new URL(`brand/${name}-${look}.svg`, PUBLIC), text);
}

/** The line on a Lagoon tile. Drawn a little thicker than the logo's, so it holds at the size of a tab or a home screen. */
const tile = ({ ground = LAGOON, line = CREAM, round = 0, size = .58, width = 25 } = {}) => svg("0 0 180 180",
  `${ground ? `<rect width="180" height="180" rx="${round}" fill="${ground}"/>` : ""}<g transform="translate(90 90) scale(${size}) translate(-122 -65.3)">${mark(line, width)}</g>`);
const icon = tile({ round: 39, size: .62, width: 27 });
writeFileSync(new URL("icon.svg", PUBLIC), icon);

const browser = await chromium.launch(), page = await browser.newPage();
const png = async (text, px) => {
  await page.setViewportSize({ width: px, height: px });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${px}px;height:${px}px}</style>${text}`);
  return page.screenshot({ omitBackground: true });
};
for (const [name, text, px] of [
  ["apple-touch-icon", tile(), 180], // square: the phone rounds it
  ["icon-192", icon, 192], ["icon-512", icon, 512],
  ["icon-maskable-512", tile({ size: .5 }), 512], // Android may crop to a circle: the line stays in the middle 80%
  ["icon-monochrome-512", tile({ ground: null, line: "#FFFFFF", size: .5 }), 512], // Android tints this one itself
]) writeFileSync(new URL(`${name}.png`, PUBLIC), await png(text, px));

// favicon.ico, for browsers and link previews that ask for it by name: one 32px PNG in an ICO wrapper
const small = await png(icon, 32), head = Buffer.alloc(22);
head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head[6] = head[7] = 32;
head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(small.length, 14); head.writeUInt32LE(22, 18);
writeFileSync(new URL("favicon.ico", PUBLIC), Buffer.concat([head, small]));
await browser.close();
